import { Response } from 'express';
import crypto from 'node:crypto';
import { db } from './db.js';
import { AuthenticatedRequest } from './auth.js';
import { getMatchById } from './scoreboard.js';
import { moderateChatMessage } from './ai.js';
import { wsHub } from './wsHub.js';
import { ChatMessage, UserRole } from './types.js';

// Sliding-window rate limiter: max 5 messages per 10 seconds per user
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

export function handleGetChat(matchId: string, limit = 50): ChatMessage[] {
  const rows = db
    .prepare(
      `SELECT id, match_id, user_id, user_name, user_role, text, created_at
       FROM chat_messages
       WHERE match_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(matchId, limit) as Array<{
      id: string;
      match_id: string;
      user_id: string;
      user_name: string;
      user_role: UserRole;
      text: string;
      created_at: number;
    }>;

  return rows.reverse().map((r) => ({
    id: r.id,
    matchId: r.match_id,
    userId: r.user_id,
    userName: r.user_name,
    userRole: r.user_role,
    text: r.text,
    createdAt: r.created_at,
  }));
}

export async function handlePostChat(req: AuthenticatedRequest, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const match = getMatchById(matchId);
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

  // M5: Rate limit 5 messages per 10 seconds (check before moderation, record only if allowed)
  const rl = checkChatRateLimit(user.userId, Date.now(), false);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
    res.status(429).json({
      error: 'Rate limit exceeded: max 5 messages per 10 seconds',
      retryAfterMs: rl.retryAfterMs,
    });
    return;
  }

  // M5: AI moderation (blocks abuse with HTTP 422)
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

  db.prepare(
    `INSERT INTO chat_messages (id, match_id, user_id, user_name, user_role, text, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    message.id,
    message.matchId,
    message.userId,
    message.userName,
    message.userRole,
    message.text,
    message.createdAt
  );

  wsHub.broadcastChat(matchId, message);
  res.status(201).json({ message });
}
