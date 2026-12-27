import { Response } from 'express';
import crypto from 'node:crypto';
import { ballsCol, predictionsCol, usersCol } from './db.js';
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

export async function handleCreatePrediction(req: AuthenticatedRequest, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const userId = req.user!.userId;
  const { innings, over, bucket } = req.body ?? {};

  const match = await getMatchById(matchId);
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

  const analytics = await computeMatchAnalytics(match);
  if (innNum === match.currentInnings && overNum <= analytics.scoreboard.startedOver) {
    res.status(409).json({
      error: `Over ${overNum} has already started; predictions for this over are locked`,
    });
    return;
  }

  const existing = await predictionsCol.findOne(
    { matchId, loopNum: match.loopNum, userId, innings: innNum as 1 | 2, over: overNum },
    { projection: { _id: 1 } }
  );

  if (existing) {
    res.status(409).json({ error: 'You already submitted a prediction for this over' });
    return;
  }

  const prediction = {
    id: crypto.randomUUID(),
    matchId,
    loopNum: match.loopNum,
    userId,
    innings: innNum as 1 | 2,
    over: overNum,
    bucket: bucket as PredictionBucket,
    pointsAwarded: null,
    createdAt: Date.now(),
  };

  await predictionsCol.insertOne(prediction);
  res.status(201).json({ prediction });
}

export async function handleGetMyPredictions(req: AuthenticatedRequest, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const userId = req.user!.userId;
  const match = await getMatchById(matchId);
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const predictions = await predictionsCol
    .find({ matchId, loopNum: match.loopNum, userId }, { projection: { _id: 0 } })
    .sort({ innings: 1, over: 1 })
    .toArray();

  res.json({ predictions });
}

export async function scoreCompletedOver(
  matchId: string,
  loopNum: number,
  innings: 1 | 2,
  overNum: number
): Promise<void> {
  const overBalls = await ballsCol
    .find({ matchId, loopNum, innings, over: overNum }, { projection: { runsTotal: 1 } })
    .toArray();

  const totalRuns = overBalls.reduce((sum, b) => sum + b.runsTotal, 0);
  const actualBucket = getBucketForRuns(totalRuns);

  const preds = await predictionsCol
    .find({ matchId, loopNum, innings, over: overNum, pointsAwarded: null })
    .toArray();

  if (preds.length > 0) {
    await Promise.all(
      preds.map((p) =>
        predictionsCol.updateOne(
          { id: p.id },
          { $set: { pointsAwarded: calculatePoints(p.bucket, actualBucket) } }
        )
      )
    );
  }

  wsHub.broadcastPredictionScored(matchId, innings, overNum, totalRuns, actualBucket);
}

export async function handleGetLeaderboard(matchId: string) {
  const agg = await predictionsCol
    .aggregate<{
      _id: string;
      points: number;
      totalPredictions: number;
      exactHits: number;
      closeHits: number;
    }>([
      { $match: { matchId } },
      {
        $group: {
          _id: '$userId',
          points: { $sum: { $ifNull: ['$pointsAwarded', 0] } },
          totalPredictions: { $sum: 1 },
          exactHits: { $sum: { $cond: [{ $eq: ['$pointsAwarded', 10] }, 1, 0] } },
          closeHits: { $sum: { $cond: [{ $eq: ['$pointsAwarded', 3] }, 1, 0] } },
        },
      },
      { $sort: { points: -1, exactHits: -1, totalPredictions: 1 } },
    ])
    .toArray();

  if (agg.length === 0) return [];

  const userIds = agg.map((a) => a._id);
  const users = await usersCol
    .find({ id: { $in: userIds } }, { projection: { _id: 0, id: 1, name: 1 } })
    .toArray();
  const nameMap = new Map(users.map((u) => [u.id, u.name]));

  return agg.map((r, idx) => ({
    rank: idx + 1,
    userId: r._id,
    name: nameMap.get(r._id) || 'Fan',
    points: r.points,
    totalPredictions: r.totalPredictions,
    exactHits: r.exactHits,
    closeHits: r.closeHits,
  }));
}
