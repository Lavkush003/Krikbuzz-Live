import { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { URL } from 'node:url';
import { db } from './db.js';
import { mapBallRow, getMatchById, computeMatchAnalytics } from './scoreboard.js';
import { Ball, ChatMessage, PredictionBucket, Scoreboard } from './types.js';

interface ClientEntry {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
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
        this.handleConnection(ws, reqUrl);
      });
    });
  }

  private handleConnection(ws: WebSocket, reqUrl: URL): void {
    const matchId = reqUrl.searchParams.get('matchId') || 'demo';
    const sinceRaw = reqUrl.searchParams.get('since');
    const since = sinceRaw !== null && !Number.isNaN(Number(sinceRaw)) ? Math.max(0, Math.floor(Number(sinceRaw))) : 0;

    const match = getMatchById(matchId);
    if (!match) {
      ws.send(JSON.stringify({ type: 'error', error: 'Match not found' }));
      ws.close(1008, 'Match not found');
      return;
    }

    const entry: ClientEntry = { ws, matchId, lastSentSeq: since };
    if (!this.rooms.has(matchId)) {
      this.rooms.set(matchId, new Set());
    }
    this.rooms.get(matchId)!.add(entry);

    // Send initial scoreboard snapshot
    const analytics = computeMatchAnalytics(match);
    this.safeSend(ws, {
      type: 'snapshot',
      match,
      scoreboard: analytics.scoreboard,
    });

    // Synchronously replay every missed ball with seq > since in ascending order before any live ball
    const missedRows = db
      .prepare('SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC')
      .all(matchId, since) as Parameters<typeof mapBallRow>[0][];

    for (const row of missedRows) {
      const ball = mapBallRow(row);
      if (ball.seq > entry.lastSentSeq) {
        this.safeSend(ws, {
          type: 'ball',
          seq: ball.seq,
          ball,
        });
        entry.lastSentSeq = ball.seq;
      }
    }

    ws.on('close', () => {
      this.rooms.get(matchId)?.delete(entry);
    });

    ws.on('error', () => {
      this.rooms.get(matchId)?.delete(entry);
    });
  }

  broadcastBall(matchId: string, ball: Ball, scoreboard: Scoreboard): void {
    const room = this.rooms.get(matchId);
    if (!room) return;
    for (const entry of room) {
      if (entry.ws.readyState === WebSocket.OPEN && ball.seq > entry.lastSentSeq) {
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
