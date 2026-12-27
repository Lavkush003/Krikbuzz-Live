import './env.js';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { initDb, closeDb, matchesCol, ballsCol } from './db.js';
import { handleLogin, handleSignup, requireAdmin, requireAuth } from './auth.js';
import { computeMatchAnalytics, getMatchById } from './scoreboard.js';
import { handleCreatePrediction, handleGetLeaderboard, handleGetMyPredictions } from './predictions.js';
import { handleGetChat, handlePostChat } from './chat.js';
import { answerMatchQuestion } from './ai.js';
import { simulateStep, startDemoSimulator, stopDemoSimulator } from './simulator.js';
import { wsHub } from './wsHub.js';

const wrap =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

const app = express();
app.use(cors());
app.use(express.json());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Auth
app.post('/api/auth/signup', wrap(handleSignup));
app.post('/api/auth/login', wrap(handleLogin));
app.get('/api/auth/me', wrap(requireAuth), (req, res) => {
  res.json({ user: (req as unknown as { user: unknown }).user });
});

// Matches
app.get(
  '/api/matches',
  wrap(async (_req, res) => {
    const matchDocs = await matchesCol.find({}, { projection: { _id: 0 } }).sort({ updatedAt: -1 }).toArray();
    const matches = await Promise.all(
      matchDocs.map(async (match) => {
        const analytics = await computeMatchAnalytics(match);
        return {
          ...match,
          scoreboard: analytics.scoreboard,
          viewers: wsHub.getConnectedCount(match.id),
        };
      })
    );
    res.json({ matches });
  })
);

app.get(
  '/api/matches/:id',
  wrap(async (req, res) => {
    const match = await getMatchById(String(req.params.id));
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const analytics = await computeMatchAnalytics(match);
    res.json({
      match,
      scoreboard: analytics.scoreboard,
      batters: analytics.batters,
      bowlers: analytics.bowlers,
      overSummaries: analytics.overSummaries,
      viewers: wsHub.getConnectedCount(match.id),
    });
  })
);

app.get(
  '/api/matches/:id/balls',
  wrap(async (req, res) => {
    const matchId = String(req.params.id);
    const match = await getMatchById(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const sinceRaw = req.query.since;
    const since =
      sinceRaw !== undefined && !Number.isNaN(Number(sinceRaw))
        ? Math.max(0, Math.floor(Number(sinceRaw)))
        : 0;

    const balls = await ballsCol
      .find({ matchId, seq: { $gt: since } }, { projection: { _id: 0 } })
      .sort({ seq: 1 })
      .toArray();

    res.json({ balls });
  })
);

// Predictions & Leaderboard
app.post('/api/matches/:id/predictions', wrap(requireAuth), wrap(handleCreatePrediction));
app.get('/api/matches/:id/predictions/me', wrap(requireAuth), wrap(handleGetMyPredictions));

app.get(
  '/api/matches/:id/leaderboard',
  wrap(async (req, res) => {
    const matchId = String(req.params.id);
    const match = await getMatchById(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const leaderboard = await handleGetLeaderboard(matchId);
    res.json({ leaderboard });
  })
);

// Fan Chat
app.get(
  '/api/matches/:id/chat',
  wrap(async (req, res) => {
    const matchId = String(req.params.id);
    const match = await getMatchById(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const messages = await handleGetChat(matchId);
    res.json({ messages });
  })
);

app.post('/api/matches/:id/chat', wrap(requireAuth), wrap(handlePostChat));

// Ask the Match
app.post(
  '/api/matches/:id/ask',
  wrap(async (req, res) => {
    const matchId = String(req.params.id);
    const match = await getMatchById(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const { question } = req.body ?? {};
    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Question is required' });
      return;
    }
    const analytics = await computeMatchAnalytics(match);
    const answer = await answerMatchQuestion(question.trim(), match, analytics);
    res.json({ answer });
  })
);

// Admin-only Simulator trigger
app.post(
  '/api/matches/:id/simulate',
  wrap(requireAuth),
  requireAdmin,
  wrap(async (req, res) => {
    const matchId = String(req.params.id);
    const match = await getMatchById(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const override = req.body && Object.keys(req.body).length > 0 ? req.body : undefined;
    const result = await simulateStep(matchId, override);
    const updated = (await getMatchById(matchId))!;
    const analytics = await computeMatchAnalytics(updated);
    res.json({
      ball: result.ball,
      reset: Boolean(result.reset),
      scoreboard: analytics.scoreboard,
    });
  })
);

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

// Global error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = Number(process.env.PORT || 3001);
const server = http.createServer(app);
wsHub.attach(server);

async function bootstrap(): Promise<void> {
  await initDb();
  server.listen(PORT, () => {
    console.log(`Krikbuzz Live server connected to MongoDB and listening on http://localhost:${PORT}`);
    void startDemoSimulator(2500);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

process.on('SIGTERM', () => {
  stopDemoSimulator();
  void closeDb().finally(() => process.exit(0));
});
