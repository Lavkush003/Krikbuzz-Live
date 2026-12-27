import {
  Ball,
  ChatMessage,
  LeaderboardEntry,
  Match,
  Prediction,
  PredictionBucket,
  Scoreboard,
  User,
} from './types';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  signup: (email: string, password: string, name: string) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getMatches: () => request<{ matches: Match[] }>('/api/matches'),

  getMatchDetail: (id: string) =>
    request<{ match: Match; scoreboard: Scoreboard; viewers: number }>(`/api/matches/${id}`),

  getBalls: (id: string, since = 0) =>
    request<{ balls: Ball[] }>(`/api/matches/${id}/balls?since=${since}`),

  createPrediction: (
    id: string,
    body: { innings: 1 | 2; over: number; bucket: PredictionBucket },
    token: string
  ) =>
    request<{ prediction: Prediction }>(
      `/api/matches/${id}/predictions`,
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  getMyPredictions: (id: string, token: string) =>
    request<{ predictions: Prediction[] }>(`/api/matches/${id}/predictions/me`, {}, token),

  getLeaderboard: (id: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${id}/leaderboard`),

  getChat: (id: string) => request<{ messages: ChatMessage[] }>(`/api/matches/${id}/chat`),

  postChat: (id: string, text: string, token: string) =>
    request<{ message: ChatMessage }>(
      `/api/matches/${id}/chat`,
      { method: 'POST', body: JSON.stringify({ text }) },
      token
    ),

  askMatch: (id: string, question: string) =>
    request<{ answer: string }>(`/api/matches/${id}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulateBall: (id: string, token: string) =>
    request<{ ball: Ball | null; reset: boolean; scoreboard: Scoreboard }>(
      `/api/matches/${id}/simulate`,
      { method: 'POST', body: JSON.stringify({}) },
      token
    ),
};
