export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface InningsScore {
  innings: 1 | 2;
  battingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
}

export interface Scoreboard {
  matchId: string;
  status: 'upcoming' | 'live' | 'completed';
  currentInnings: 1 | 2;
  currentOver: number;
  startedOver: number;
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
  scoreboard?: Scoreboard;
  viewers?: number;
}

export interface Ball {
  id: number;
  matchId: string;
  loopNum: number;
  seq: number;
  innings: 1 | 2;
  over: number;
  ballInOver: number;
  ballDisplay: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsBatter: number;
  runsExtras: number;
  runsTotal: number;
  extraType: 'wide' | 'noball' | 'bye' | 'legbye' | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  commentary: string | null;
  createdAt: number;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface Prediction {
  id: string;
  matchId: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
  pointsAwarded: number | null;
  createdAt: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  totalPredictions: number;
  exactHits: number;
  closeHits: number;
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
