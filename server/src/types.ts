export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: number;
}

export interface Match {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  venue: string;
  format: string;
  maxOvers: number;
  status: 'upcoming' | 'live' | 'completed';
  currentInnings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  target: number | null;
  resultText: string | null;
  loopNum: number;
  nextSeq: number;
  updatedAt: number;
}

export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null;
export type WicketType = 'bowled' | 'caught' | 'lbw' | 'runout' | 'stumped' | null;

export interface Ball {
  id: number;
  matchId: string;
  loopNum: number;
  seq: number;
  innings: 1 | 2;
  over: number; // 1-indexed over number (1..maxOvers)
  ballInOver: number; // 1..6 legal ball number in this over
  ballDisplay: string; // e.g. "0.1", "0.6", "1.1"
  batter: string;
  nonStriker: string;
  bowler: string;
  runsBatter: number;
  runsExtras: number;
  runsTotal: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType;
  dismissedBatter: string | null;
  commentary: string | null;
  createdAt: number;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface Prediction {
  id: string;
  matchId: string;
  loopNum: number;
  userId: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
  pointsAwarded: number | null;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: number;
}

export interface InningsScore {
  innings: 1 | 2;
  battingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string; // e.g. "3.4"
  runRate: number;
}

export interface Scoreboard {
  matchId: string;
  status: 'upcoming' | 'live' | 'completed';
  currentInnings: 1 | 2;
  currentOver: number; // 1-indexed over currently in progress (or last completed)
  startedOver: number; // highest over number that has had >= 1 ball bowled in current innings
  completedOvers: number;
  target: number | null;
  resultText: string | null;
  innings1: InningsScore;
  innings2: InningsScore | null;
  striker: { name: string; runs: number; balls: number; fours: number; sixes: number } | null;
  nonStriker: { name: string; runs: number; balls: number; fours: number; sixes: number } | null;
  bowler: { name: string; overs: string; runs: number; wickets: number } | null;
  recentBalls: string[];
}
