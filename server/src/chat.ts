import { Response } from 'express';
import crypto from 'node:crypto';
import { chatCol } from './db.js';
import { AuthenticatedRequest } from './auth.js';
import { getMatchById } from './scoreboard.js';
import { moderateChatMessage } from './ai.js';
import { wsHub } from './wsHub.js';
import { ChatMessage } from './types.js';

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;
const userTimestamps = new Map<string, number[]>();

export function checkChatRateLimit(
  userId: string,
  now = Date.now(),
  record = true
): { allowed: boolean; retryAfterMs: number } {
  const history = userTimestamps.get(userId) ?? [];
  const recent = history.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    const oldest = recent[0];
    const retryAfterMs = Math.max(100, RATE_LIMIT_WINDOW_MS - (now - oldest));
    userTimestamps.set(userId, recent);
    return { allowed: false, retryAfterMs };
  }
  if (record) {
    recent.push(now);
    userTimestamps.set(userId, recent);
  }
  return { allowed: true, retryAfterMs: 0 };
}

export async function handleGetChat(matchId: string, limit = 50): Promise<ChatMessage[]> {
  const rows = await chatCol
    .find({ matchId }, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  return rows.reverse();
}

export async function handlePostChat(req: AuthenticatedRequest, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const match = await getMatchById(matchId);
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const { text } = req.body ?? {};
  if (typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ error: 'Message text is required' });
    return;
  }

  const trimmed = text.trim();
  if (trimmed.length > 400) {
    res.status(400).json({ error: 'Message cannot exceed 400 characters' });
    return;
  }

  const user = req.user!;

  const rl = checkChatRateLimit(user.userId, Date.now(), false);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
    res.status(429).json({
      error: 'Rate limit exceeded: max 5 messages per 10 seconds',
      retryAfterMs: rl.retryAfterMs,
    });
    return;
  }

  const mod = await moderateChatMessage(trimmed);
  if (!mod.allowed) {
    res.status(422).json({
      error: mod.reason || 'Message blocked by moderation',
    });
    return;
  }

  checkChatRateLimit(user.userId, Date.now(), true);

  const message: ChatMessage = {
    id: crypto.randomUUID(),
    matchId,
    userId: user.userId,
    userName: user.name,
    userRole: user.role,
    text: trimmed,
    createdAt: Date.now(),
  };

  await chatCol.insertOne(message);

  wsHub.broadcastChat(matchId, message);
  res.status(201).json({ message });
}
