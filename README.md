# Krikbuzz Live — Real-Time Cricket Match Centre with AI

A mobile-first, real-time cricket match centre featuring sub-second WebSocket ball-by-ball updates, ordered reconnect replay, over-by-over fan predictions with live leaderboard, rate-limited & AI-moderated fan chat, non-blocking AI commentary, and grounded "Ask the Match" Q&A.

## Tech Stack
- **Backend**: Node.js, Express, `ws` (native WebSockets), SQLite (`better-sqlite3` in WAL mode), TypeScript
- **Frontend**: React 18, Vite, Tailwind CSS v4, Lucide icons
- **AI**: Gemini / Groq / OpenRouter (via env keys) with deterministic grounded fallback

## Quick Start

### 1. Install dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 2. Build & Run (Single Server)
```bash
npm run build
npm start
```
The app and API/WebSocket server will run on `http://localhost:3001`.

### Development Mode (Hot Reload)
In two terminals:
```bash
npm run dev:server   # http://localhost:3001
npm run dev:client   # http://localhost:5173 (proxies /api and /ws to :3001)
```

## Demo Accounts
- **Fan**: `fan@krikbuzz.live` / `fan123`
- **Admin**: `admin@krikbuzz.live` / `admin123`

## API & WebSocket Contract
- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup` `{ email, password, name }` → `{ token, user }`
- `POST /api/auth/login` `{ email, password }` → `{ token, user }`
- `GET /api/matches`
- `GET /api/matches/:id/balls?since=<seq>` → `{ balls: [...] }`
- `WS /ws?matchId=<id>&since=<seq>` → ordered replay of missed balls (`seq > since`) followed by live `type: "ball"` frames
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`)
- `GET /api/matches/:id/leaderboard`
- `POST /api/matches/:id/chat` `{ text }` (5 msg / 10s rate limit → `429`; AI moderation → `422`)
- `POST /api/matches/:id/ask` `{ question }` → `{ answer }`
- `POST /api/matches/:id/simulate` (Admin only)
