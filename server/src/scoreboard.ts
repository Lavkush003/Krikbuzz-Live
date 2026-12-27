import { ballsCol, matchesCol } from './db.js';
import { Ball, InningsScore, Match, Scoreboard } from './types.js';

export async function getMatchById(matchId: string): Promise<Match | null> {
  const doc = await matchesCol.findOne({ id: matchId }, { projection: { _id: 0 } });
  return doc ?? null;
}

export async function getCurrentLoopBalls(matchId: string, loopNum: number): Promise<Ball[]> {
  return ballsCol
    .find({ matchId, loopNum }, { projection: { _id: 0 } })
    .sort({ seq: 1 })
    .toArray();
}

export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

export function computeInningsScore(balls: Ball[], innings: 1 | 2, battingTeam: string): InningsScore {
  const innBalls = balls.filter((b) => b.innings === innings);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  for (const b of innBalls) {
    runs += b.runsTotal;
    if (b.isWicket) wickets += 1;
    if (b.isLegal) legalBalls += 1;
  }
  const runRate = legalBalls > 0 ? Number(((runs * 6) / legalBalls).toFixed(2)) : 0;
  return {
    innings,
    battingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate,
  };
}

export interface BatterStat {
  name: string;
  innings: 1 | 2;
  team: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissal: string | null;
  strikeRate: number;
}

export interface BowlerStat {
  name: string;
  innings: 1 | 2;
  team: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
}

export interface MatchAnalytics {
  scoreboard: Scoreboard;
  batters: BatterStat[];
  bowlers: BowlerStat[];
  overSummaries: Array<{
    innings: 1 | 2;
    over: number;
    runs: number;
    wickets: number;
    balls: string[];
  }>;
  totalBalls: number;
}

export async function computeMatchAnalytics(match: Match): Promise<MatchAnalytics> {
  const balls = await getCurrentLoopBalls(match.id, match.loopNum);

  const inn1Team = match.teamA;
  const inn2Team = match.teamB;

  const innings1 = computeInningsScore(balls, 1, inn1Team);
  const hasInn2 = match.currentInnings === 2 || balls.some((b) => b.innings === 2);
  const innings2 = hasInn2 ? computeInningsScore(balls, 2, inn2Team) : null;

  const currentInnBalls = balls.filter((b) => b.innings === match.currentInnings);
  const currentScore = match.currentInnings === 2 && innings2 ? innings2 : innings1;
  const completedOvers = Math.floor(currentScore.legalBalls / 6);
  const startedOver = currentInnBalls.length > 0 ? Math.max(...currentInnBalls.map((b) => b.over)) : 0;
  const currentOver = startedOver > 0 ? startedOver : 1;

  const batterMap = new Map<string, BatterStat>();
  const bowlerMap = new Map<string, BowlerStat>();
  const overMap = new Map<string, { innings: 1 | 2; over: number; runs: number; wickets: number; balls: string[] }>();

  for (const b of balls) {
    const batTeam = b.innings === 1 ? inn1Team : inn2Team;
    const bowlTeam = b.innings === 1 ? inn2Team : inn1Team;

    const batKey = `${b.innings}:${b.batter}`;
    let bat = batterMap.get(batKey);
    if (!bat) {
      bat = {
        name: b.batter,
        innings: b.innings,
        team: batTeam,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: null,
        strikeRate: 0,
      };
      batterMap.set(batKey, bat);
    }
    bat.runs += b.runsBatter;
    if (b.extraType !== 'wide') {
      bat.balls += 1;
    }
    if (b.runsBatter === 4) bat.fours += 1;
    if (b.runsBatter === 6) bat.sixes += 1;
    bat.strikeRate = bat.balls > 0 ? Number(((bat.runs * 100) / bat.balls).toFixed(1)) : 0;

    const nsKey = `${b.innings}:${b.nonStriker}`;
    if (!batterMap.has(nsKey)) {
      batterMap.set(nsKey, {
        name: b.nonStriker,
        innings: b.innings,
        team: batTeam,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: null,
        strikeRate: 0,
      });
    }

    if (b.isWicket && b.dismissedBatter) {
      const disKey = `${b.innings}:${b.dismissedBatter}`;
      const dis = batterMap.get(disKey);
      if (dis) {
        dis.out = true;
        dis.dismissal = b.wicketType || 'out';
      }
    }

    const bowlKey = `${b.innings}:${b.bowler}`;
    let bowl = bowlerMap.get(bowlKey);
    if (!bowl) {
      bowl = {
        name: b.bowler,
        innings: b.innings,
        team: bowlTeam,
        legalBalls: 0,
        overs: '0.0',
        runs: 0,
        wickets: 0,
        economy: 0,
      };
      bowlerMap.set(bowlKey, bowl);
    }
    if (b.extraType !== 'bye' && b.extraType !== 'legbye') {
      bowl.runs += b.runsTotal;
    }
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.isWicket && b.wicketType !== 'runout') bowl.wickets += 1;
    bowl.overs = formatOvers(bowl.legalBalls);
    bowl.economy = bowl.legalBalls > 0 ? Number(((bowl.runs * 6) / bowl.legalBalls).toFixed(2)) : 0;

    const overKey = `${b.innings}:${b.over}`;
    let ov = overMap.get(overKey);
    if (!ov) {
      ov = { innings: b.innings, over: b.over, runs: 0, wickets: 0, balls: [] };
      overMap.set(overKey, ov);
    }
    ov.runs += b.runsTotal;
    if (b.isWicket) ov.wickets += 1;
    ov.balls.push(formatBallBadge(b));
  }

  const lastBall = currentInnBalls[currentInnBalls.length - 1];
  let strikerStat: Scoreboard['striker'] = null;
  let nonStrikerStat: Scoreboard['nonStriker'] = null;
  let bowlerStat: Scoreboard['bowler'] = null;

  if (lastBall) {
    const s = batterMap.get(`${match.currentInnings}:${lastBall.batter}`);
    const ns = batterMap.get(`${match.currentInnings}:${lastBall.nonStriker}`);
    const bw = bowlerMap.get(`${match.currentInnings}:${lastBall.bowler}`);
    if (s) strikerStat = { name: s.name, runs: s.runs, balls: s.balls, fours: s.fours, sixes: s.sixes };
    if (ns) nonStrikerStat = { name: ns.name, runs: ns.runs, balls: ns.balls, fours: ns.fours, sixes: ns.sixes };
    if (bw) bowlerStat = { name: bw.name, overs: bw.overs, runs: bw.runs, wickets: bw.wickets };
  }

  const recentBalls = currentInnBalls.slice(-12).map(formatBallBadge);

  return {
    scoreboard: {
      matchId: match.id,
      status: match.status,
      currentInnings: match.currentInnings,
      currentOver,
      startedOver,
      completedOvers,
      target: match.target,
      resultText: match.resultText,
      innings1,
      innings2,
      striker: strikerStat,
      nonStriker: nonStrikerStat,
      bowler: bowlerStat,
      recentBalls,
    },
    batters: Array.from(batterMap.values()),
    bowlers: Array.from(bowlerMap.values()),
    overSummaries: Array.from(overMap.values()),
    totalBalls: balls.length,
  };
}

export function formatBallBadge(b: Ball): string {
  if (b.isWicket) return 'W';
  if (b.extraType === 'wide') return b.runsTotal > 1 ? `${b.runsTotal}wd` : 'wd';
  if (b.extraType === 'noball') return b.runsBatter > 0 ? `${b.runsBatter}nb` : 'nb';
  if (b.extraType === 'bye') return `${b.runsExtras}b`;
  if (b.extraType === 'legbye') return `${b.runsExtras}lb`;
  return String(b.runsTotal);
}
