import { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { URL } from 'node:url';
import { ballsCol } from './db.js';
import { getMatchById, computeMatchAnalytics } from './scoreboard.js';
import { Ball, ChatMessage, PredictionBucket, Scoreboard } from './types.js';

interface ClientEntry {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  replaying: boolean;
  liveQueue: Array<{ ball: Ball; scoreboard: Scoreboard }>;
}

class WsHub {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, Set<ClientEntry>>();

  attach(server: HttpServer): void {
    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname !== '/ws') {
        socket.destroy();
        return;
      }

      this.wss?.handleUpgrade(request, socket, head, (ws) => {
        void this.handleConnection(ws, reqUrl);
      });
    });
  }

  private async handleConnection(ws: WebSocket, reqUrl: URL): Promise<void> {
    const matchId = reqUrl.searchParams.get('matchId') || 'demo';
    const sinceRaw = reqUrl.searchParams.get('since');
    const since =
      sinceRaw !== null && !Number.isNaN(Number(sinceRaw))
        ? Math.max(0, Math.floor(Number(sinceRaw)))
        : 0;

    const match = await getMatchById(matchId);
    if (!match) {
      ws.send(JSON.stringify({ type: 'error', error: 'Match not found' }));
      ws.close(1008, 'Match not found');
      return;
    }

    const entry: ClientEntry = {
      ws,
      matchId,
      lastSentSeq: since,
      replaying: true,
      liveQueue: [],
    };
    if (!this.rooms.has(matchId)) {
      this.rooms.set(matchId, new Set());
    }
    this.rooms.get(matchId)!.add(entry);

    ws.on('close', () => {
      this.rooms.get(matchId)?.delete(entry);
    });

    ws.on('error', () => {
      this.rooms.get(matchId)?.delete(entry);
    });

    try {
      const analytics = await computeMatchAnalytics(match);
      this.safeSend(ws, {
        type: 'snapshot',
        match,
        scoreboard: analytics.scoreboard,
      });

      const missedBalls = await ballsCol
        .find({ matchId, seq: { $gt: since } }, { projection: { _id: 0 } })
        .sort({ seq: 1 })
        .toArray();

      for (const ball of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (ball.seq > entry.lastSentSeq) {
          this.safeSend(ws, {
            type: 'ball',
            seq: ball.seq,
            ball,
          });
          entry.lastSentSeq = ball.seq;
        }
      }

      // Flush any live balls that arrived while MongoDB replay was in flight
      for (const queued of entry.liveQueue) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (queued.ball.seq > entry.lastSentSeq) {
          this.safeSend(ws, {
            type: 'ball',
            seq: queued.ball.seq,
            ball: queued.ball,
            scoreboard: queued.scoreboard,
          });
          entry.lastSentSeq = queued.ball.seq;
        }
      }
      entry.liveQueue = [];
      entry.replaying = false;
    } catch {
      entry.replaying = false;
    }
  }

  broadcastBall(matchId: string, ball: Ball, scoreboard: Scoreboard): void {
    const room = this.rooms.get(matchId);
    if (!room) return;
    for (const entry of room) {
      if (entry.ws.readyState !== WebSocket.OPEN) continue;
      if (entry.replaying) {
        entry.liveQueue.push({ ball, scoreboard });
      } else if (ball.seq > entry.lastSentSeq) {
        this.safeSend(entry.ws, {
          type: 'ball',
          seq: ball.seq,
          ball,
          scoreboard,
        });
        entry.lastSentSeq = ball.seq;
      }
    }
  }

  broadcastCommentary(matchId: string, seq: number, ballId: number, commentary: string): void {
    this.broadcastRaw(matchId, {
      type: 'commentary',
      seq,
      ballId,
      commentary,
    });
  }

  broadcastChat(matchId: string, message: ChatMessage): void {
    this.broadcastRaw(matchId, {
      type: 'chat',
      message,
    });
  }

  broadcastPredictionScored(
    matchId: string,
    innings: 1 | 2,
    over: number,
    runs: number,
    actualBucket: PredictionBucket
  ): void {
    this.broadcastRaw(matchId, {
      type: 'prediction_scored',
      innings,
      over,
      runs,
      actualBucket,
    });
  }

  broadcastMatchReset(matchId: string, scoreboard: Scoreboard): void {
    this.broadcastRaw(matchId, {
      type: 'match_reset',
      scoreboard,
    });
  }

  private broadcastRaw(matchId: string, payload: unknown): void {
    const room = this.rooms.get(matchId);
    if (!room) return;
    const msg = JSON.stringify(payload);
    for (const entry of room) {
      if (entry.ws.readyState === WebSocket.OPEN) {
        entry.ws.send(msg);
      }
    }
  }

  private safeSend(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  getConnectedCount(matchId: string): number {
    return this.rooms.get(matchId)?.size ?? 0;
  }
}

export const wsHub = new WsHub();
