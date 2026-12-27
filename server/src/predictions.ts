import { Response } from 'express';
import crypto from 'node:crypto';
import { db } from './db.js';
import { AuthenticatedRequest } from './auth.js';
import { computeMatchAnalytics, getMatchById } from './scoreboard.js';
import { PredictionBucket } from './types.js';
import { wsHub } from './wsHub.js';

const BUCKETS: PredictionBucket[] = ['0-5', '6-10', '11+'];

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePoints(predicted: PredictionBucket, actual: PredictionBucket): number {
  const pIdx = BUCKETS.indexOf(predicted);
  const aIdx = BUCKETS.indexOf(actual);
  if (pIdx === -1 || aIdx === -1) return 0;
  if (pIdx === aIdx) return 10;
  if (Math.abs(pIdx - aIdx) === 1) return 3;
  return 0;
}

export function handleCreatePrediction(req: AuthenticatedRequest, res: Response): void {
  const matchId = String(req.params.id);
  const userId = req.user!.userId;
  const { innings, over, bucket } = req.body ?? {};

  const match = getMatchById(matchId);
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const innNum = Number(innings);
  const overNum = Number(over);

  if (innNum !== 1 && innNum !== 2) {
    res.status(400).json({ error: 'innings must be 1 or 2' });
    return;
  }
  if (!Number.isInteger(overNum) || overNum < 1 || overNum > match.maxOvers) {
    res.status(400).json({ error: `over must be an integer between 1 and ${match.maxOvers}` });
    return;
  }
  if (!BUCKETS.includes(bucket)) {
    res.status(400).json({ error: 'bucket must be "0-5", "6-10", or "11+"' });
    return;
  }

  if (match.status === 'completed') {
    res.status(409).json({ error: 'Match is already completed; predictions are closed' });
    return;
  }

  if (innNum < match.currentInnings) {
    res.status(409).json({ error: `Innings ${innNum} is already completed` });
    return;
  }

  const analytics = computeMatchAnalytics(match);
  if (innNum === match.currentInnings && overNum <= analytics.scoreboard.startedOver) {
    res.status(409).json({
      error: `Over ${overNum} has already started; predictions for this over are locked`,
    });
    return;
  }

  const existing = db
    .prepare(
      'SELECT id FROM predictions WHERE match_id = ? AND loop_num = ? AND user_id = ? AND innings = ? AND over_num = ?'
    )
    .get(matchId, match.loopNum, userId, innNum, overNum);

  if (existing) {
    res.status(409).json({ error: 'You already submitted a prediction for this over' });
    return;
  }

  const id = crypto.randomUUID();
  const createdAt = Date.now();
  db.prepare(
    `INSERT INTO predictions (id, match_id, loop_num, user_id, innings, over_num, bucket, points_awarded, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`
  ).run(id, matchId, match.loopNum, userId, innNum, overNum, bucket, createdAt);

  res.status(201).json({
    prediction: {
      id,
      matchId,
      loopNum: match.loopNum,
      userId,
      innings: innNum,
      over: overNum,
      bucket,
      pointsAwarded: null,
      createdAt,
    },
  });
}

export function handleGetMyPredictions(req: AuthenticatedRequest, res: Response): void {
  const matchId = String(req.params.id);
  const userId = req.user!.userId;
  const match = getMatchById(matchId);
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const rows = db
    .prepare(
      `SELECT id, match_id, loop_num, user_id, innings, over_num, bucket, points_awarded, created_at
       FROM predictions
       WHERE match_id = ? AND loop_num = ? AND user_id = ?
       ORDER BY innings ASC, over_num ASC`
    )
    .all(matchId, match.loopNum, userId) as Array<{
      id: string;
      match_id: string;
      loop_num: number;
      user_id: string;
      innings: 1 | 2;
      over_num: number;
      bucket: PredictionBucket;
      points_awarded: number | null;
      created_at: number;
    }>;

  res.json({
    predictions: rows.map((r) => ({
      id: r.id,
      matchId: r.match_id,
      loopNum: r.loop_num,
      userId: r.user_id,
      innings: r.innings,
      over: r.over_num,
      bucket: r.bucket,
      pointsAwarded: r.points_awarded,
      createdAt: r.created_at,
    })),
  });
}

export function scoreCompletedOver(
  matchId: string,
  loopNum: number,
  innings: 1 | 2,
  overNum: number
): void {
  const row = db
    .prepare(
      'SELECT COALESCE(SUM(runs_total), 0) AS total_runs FROM balls WHERE match_id = ? AND loop_num = ? AND innings = ? AND over_num = ?'
    )
    .get(matchId, loopNum, innings, overNum) as { total_runs: number };

  const actualBucket = getBucketForRuns(row.total_runs);

  const preds = db
    .prepare(
      'SELECT id, bucket FROM predictions WHERE match_id = ? AND loop_num = ? AND innings = ? AND over_num = ? AND points_awarded IS NULL'
    )
    .all(matchId, loopNum, innings, overNum) as Array<{ id: string; bucket: PredictionBucket }>;

  if (preds.length > 0) {
    const updateStmt = db.prepare('UPDATE predictions SET points_awarded = ? WHERE id = ?');
    const tx = db.transaction(() => {
      for (const p of preds) {
        updateStmt.run(calculatePoints(p.bucket, actualBucket), p.id);
      }
    });
    tx();
  }

  wsHub.broadcastPredictionScored(matchId, innings, overNum, row.total_runs, actualBucket);
}

export function handleGetLeaderboard(matchId: string) {
  const rows = db
    .prepare(
      `SELECT
         u.id AS user_id,
         u.name AS name,
         COALESCE(SUM(COALESCE(p.points_awarded, 0)), 0) AS points,
         COUNT(p.id) AS total_predictions,
         SUM(CASE WHEN p.points_awarded = 10 THEN 1 ELSE 0 END) AS exact_hits,
         SUM(CASE WHEN p.points_awarded = 3 THEN 1 ELSE 0 END) AS close_hits
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = ?
       GROUP BY u.id, u.name
       ORDER BY points DESC, exact_hits DESC, total_predictions ASC`
    )
    .all(matchId) as Array<{
      user_id: string;
      name: string;
      points: number;
      total_predictions: number;
      exact_hits: number;
      close_hits: number;
    }>;

  return rows.map((r, idx) => ({
    rank: idx + 1,
    userId: r.user_id,
    name: r.name,
    points: r.points,
    totalPredictions: r.total_predictions,
    exactHits: r.exact_hits,
    closeHits: r.close_hits,
  }));
}
