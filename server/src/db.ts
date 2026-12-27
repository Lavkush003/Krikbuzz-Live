import { Collection, Db, MongoClient } from 'mongodb';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Ball, ChatMessage, Match, Prediction, User } from './types.js';

export interface UserDoc extends User {
  passwordHash: string;
}

export type MatchDoc = Match;
export type BallDoc = Ball;
export type PredictionDoc = Prediction;
export type ChatDoc = ChatMessage;

let client: MongoClient | null = null;
let database: Db | null = null;

export let usersCol: Collection<UserDoc>;
export let matchesCol: Collection<MatchDoc>;
export let ballsCol: Collection<BallDoc>;
export let predictionsCol: Collection<PredictionDoc>;
export let chatCol: Collection<ChatDoc>;

export async function initDb(): Promise<void> {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGO_URI environment variable is required');
  }

  const dbName = process.env.MONGO_DB_NAME || 'krikbuzz_live';
  client = new MongoClient(uri);
  await client.connect();
  database = client.db(dbName);

  usersCol = database.collection<UserDoc>('users');
  matchesCol = database.collection<MatchDoc>('matches');
  ballsCol = database.collection<BallDoc>('balls');
  predictionsCol = database.collection<PredictionDoc>('predictions');
  chatCol = database.collection<ChatDoc>('chat_messages');

  await Promise.all([
    usersCol.createIndex({ email: 1 }, { unique: true }),
    usersCol.createIndex({ id: 1 }, { unique: true }),
    matchesCol.createIndex({ id: 1 }, { unique: true }),
    ballsCol.createIndex({ matchId: 1, seq: 1 }, { unique: true }),
    ballsCol.createIndex({ matchId: 1, loopNum: 1, innings: 1, over: 1 }),
    predictionsCol.createIndex(
      { matchId: 1, loopNum: 1, userId: 1, innings: 1, over: 1 },
      { unique: true }
    ),
    predictionsCol.createIndex({ matchId: 1, userId: 1 }),
    chatCol.createIndex({ matchId: 1, createdAt: 1 }),
  ]);

  await seedInitialData();
}

export async function closeDb(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    database = null;
  }
}

async function seedInitialData(): Promise<void> {
  const now = Date.now();

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase();
  const adminPass = process.env.ADMIN_PASSWORD || 'admin123';
  const existingAdmin = await usersCol.findOne({ email: adminEmail });
  if (!existingAdmin) {
    await usersCol.insertOne({
      id: crypto.randomUUID(),
      email: adminEmail,
      passwordHash: bcrypt.hashSync(adminPass, 10),
      name: 'Match Referee (Admin)',
      role: 'admin',
      createdAt: now,
    });
  }

  const fanEmail = 'fan@krikbuzz.live';
  const existingFan = await usersCol.findOne({ email: fanEmail });
  if (!existingFan) {
    await usersCol.insertOne({
      id: crypto.randomUUID(),
      email: fanEmail,
      passwordHash: bcrypt.hashSync('fan123', 10),
      name: 'Aarav (Fan)',
      role: 'fan',
      createdAt: now,
    });
  }

  const existingDemo = await matchesCol.findOne({ id: 'demo' });
  if (!existingDemo) {
    await matchesCol.insertOne({
      id: 'demo',
      title: 'India vs Australia · Live T10 Clash',
      teamA: 'India',
      teamB: 'Australia',
      teamAShort: 'IND',
      teamBShort: 'AUS',
      venue: 'Wankhede Stadium, Mumbai',
      format: 'T10',
      maxOvers: 10,
      status: 'live',
      currentInnings: 1,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      target: null,
      resultText: null,
      loopNum: 1,
      nextSeq: 1,
      updatedAt: now,
    });
  }
}
