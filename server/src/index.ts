import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { initDb, db } from './db.js';
import { handleLogin, handleSignup, requireAdmin, requireAuth } from './auth.js';
import { computeMatchAnalytics, getMatchById, mapBallRow, mapMatchRow } from './scoreboard.js';
import { handleCreatePrediction, handleGetLeaderboard, handleGetMyPredictions } from './predictions.js';
import { handleGetChat, handlePostChat } from './chat.js';
import { answerMatchQuestion } from './ai.js';
import { simulateStep, startDemoSimulator } from './simulator.js';
import { wsHub } from './wsHub.js';

initDb();

const app = express();
app.use(cors());
app.use(express.json());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Auth
app.post('/api/auth/signup', handleSignup);
app.post('/api/auth/login', handleLogin);
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: (req as unknown as { user: unknown }).user });
});

// Matches
app.get('/api/matches', (_req, res) => {
  const rows = db.prepare('SELECT * FROM matches ORDER BY updated_at DESC').all() as Parameters<
    typeof mapMatchRow
  >[0][];
  const matches = rows.map((row) => {
    const match = mapMatchRow(row);
    const analytics = computeMatchAnalytics(match);
    return {
      ...match,
      scoreboard: analytics.scoreboard,
      viewers: wsHub.getConnectedCount(match.id),
    };
  });
  res.json({ matches });
});

app.get('/api/matches/:id', (req, res) => {
  const match = getMatchById(String(req.params.id));
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  const analytics = computeMatchAnalytics(match);
  res.json({
    match,
    scoreboard: analytics.scoreboard,
    batters: analytics.batters,
    bowlers: analytics.bowlers,
    overSummaries: analytics.overSummaries,
    viewers: wsHub.getConnectedCount(match.id),
  });
});

app.get('/api/matches/:id/balls', (req, res) => {
  const matchId = String(req.params.id);
  const match = getMatchById(matchId);
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  const sinceRaw = req.query.since;
  const since =
    sinceRaw !== undefined && !Number.isNaN(Number(sinceRaw))
      ? Math.max(0, Math.floor(Number(sinceRaw)))
      : 0;

  const rows = db
    .prepare('SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC')
    .all(matchId, since) as Parameters<typeof mapBallRow>[0][];

  res.json({ balls: rows.map(mapBallRow) });
});

// Predictions & Leaderboard
app.post('/api/matches/:id/predictions', requireAuth, handleCreatePrediction);
app.get('/api/matches/:id/predictions/me', requireAuth, handleGetMyPredictions);

app.get('/api/matches/:id/leaderboard', (req, res) => {
  const matchId = String(req.params.id);
  const match = getMatchById(matchId);
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  const leaderboard = handleGetLeaderboard(matchId);
  res.json({ leaderboard });
});

// Fan Chat
app.get('/api/matches/:id/chat', (req, res) => {
  const matchId = String(req.params.id);
  const match = getMatchById(matchId);
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  res.json({ messages: handleGetChat(matchId) });
});

app.post('/api/matches/:id/chat', requireAuth, (req, res) => {
  void handlePostChat(req, res);
});

// Ask the Match
app.post('/api/matches/:id/ask', async (req, res) => {
  const matchId = String(req.params.id);
  const match = getMatchById(matchId);
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  const { question } = req.body ?? {};
  if (typeof question !== 'string' || !question.trim()) {
    res.status(400).json({ error: 'Question is required' });
    return;
  }
  const analytics = computeMatchAnalytics(match);
  const answer = await answerMatchQuestion(question.trim(), match, analytics);
  res.json({ answer });
});

// Admin-only Simulator trigger
app.post('/api/matches/:id/simulate', requireAuth, requireAdmin, (req, res) => {
  const matchId = String(req.params.id);
  const match = getMatchById(matchId);
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  const override = req.body && Object.keys(req.body).length > 0 ? req.body : undefined;
  const result = simulateStep(matchId, override);
  const updated = getMatchById(matchId)!;
  const analytics = computeMatchAnalytics(updated);
  res.json({
    ball: result.ball,
    reset: Boolean(result.reset),
    scoreboard: analytics.scoreboard,
  });
});

// Serve built React frontend in production if present
const clientDistPath = path.resolve(process.cwd(), '../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3001);
const server = http.createServer(app);
wsHub.attach(server);

server.listen(PORT, () => {
  console.log(`Krikbuzz Live server listening on http://localhost:${PORT}`);
  startDemoSimulator(2500);
});
