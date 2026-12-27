import { ballsCol, matchesCol } from './db.js';
import {
  computeMatchAnalytics,
  formatOvers,
  getCurrentLoopBalls,
  getMatchById,
} from './scoreboard.js';
import { scoreCompletedOver } from './predictions.js';
import { generateBallCommentary } from './ai.js';
import { wsHub } from './wsHub.js';
import { Ball, ExtraType, Match, WicketType } from './types.js';

const SQUADS: Record<string, { batters: string[]; bowlers: string[] }> = {
  India: {
    batters: [
      'Rohit Sharma',
      'Yashasvi Jaiswal',
      'Virat Kohli',
      'Suryakumar Yadav',
      'Rishabh Pant',
      'Hardik Pandya',
      'Ravindra Jadeja',
      'Axar Patel',
      'Kuldeep Yadav',
      'Jasprit Bumrah',
      'Arshdeep Singh',
    ],
    bowlers: ['Jasprit Bumrah', 'Arshdeep Singh', 'Hardik Pandya', 'Kuldeep Yadav', 'Axar Patel'],
  },
  Australia: {
    batters: [
      'Travis Head',
      'Mitchell Marsh',
      'Glenn Maxwell',
      'Marcus Stoinis',
      'Tim David',
      'Josh Inglis',
      'Matthew Wade',
      'Pat Cummins',
      'Mitchell Starc',
      'Adam Zampa',
      'Josh Hazlewood',
    ],
    bowlers: ['Mitchell Starc', 'Pat Cummins', 'Josh Hazlewood', 'Adam Zampa', 'Glenn Maxwell'],
  },
};

export interface SimulateOverride {
  runs?: number;
  isWicket?: boolean;
  extraType?: ExtraType;
}

interface SimState {
  striker: string;
  nonStriker: string;
  bowler: string;
  legalBallsInInnings: number;
  wicketsInInnings: number;
  runsInInnings: number;
}

function deriveInningsState(match: Match, balls: Ball[]): SimState {
  const innBalls = balls.filter((b) => b.innings === match.currentInnings);
  const battingSquad = SQUADS[match.battingTeam]?.batters ?? SQUADS.India.batters;
  const bowlingSquad = SQUADS[match.bowlingTeam]?.bowlers ?? SQUADS.Australia.bowlers;

  if (innBalls.length === 0) {
    return {
      striker: battingSquad[0],
      nonStriker: battingSquad[1],
      bowler: bowlingSquad[0],
      legalBallsInInnings: 0,
      wicketsInInnings: 0,
      runsInInnings: 0,
    };
  }

  let striker = battingSquad[0];
  let nonStriker = battingSquad[1];
  const dismissed = new Set<string>();
  let legalBalls = 0;
  let wickets = 0;
  let runs = 0;

  for (const b of innBalls) {
    striker = b.batter;
    nonStriker = b.nonStriker;
    runs += b.runsTotal;
    if (b.isLegal) legalBalls += 1;

    if (b.isWicket) {
      wickets += 1;
      const outName = b.dismissedBatter || b.batter;
      dismissed.add(outName);
      const nextBatter = battingSquad.find((p) => p !== striker && p !== nonStriker && !dismissed.has(p));
      if (nextBatter) {
        if (outName === striker) striker = nextBatter;
        else nonStriker = nextBatter;
      }
    } else if (b.runsBatter % 2 === 1) {
      [striker, nonStriker] = [nonStriker, striker];
    }

    if (b.isLegal && legalBalls % 6 === 0) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  const currentOverIdx = Math.floor(legalBalls / 6);
  const bowler = bowlingSquad[currentOverIdx % bowlingSquad.length];

  return {
    striker,
    nonStriker,
    bowler,
    legalBallsInInnings: legalBalls,
    wicketsInInnings: wickets,
    runsInInnings: runs,
  };
}

function pickRandomOutcome(override?: SimulateOverride): {
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType;
} {
  if (override) {
    const extraType = override.extraType ?? null;
    const isLegal = extraType !== 'wide' && extraType !== 'noball';
    const isWicket = Boolean(override.isWicket);
    const runsVal = typeof override.runs === 'number' ? Math.max(0, Math.min(6, override.runs)) : 0;
    const runsExtras =
      extraType === 'wide' || extraType === 'noball'
        ? 1
        : extraType === 'bye' || extraType === 'legbye'
          ? runsVal
          : 0;
    const runsBatter = extraType === 'bye' || extraType === 'legbye' || extraType === 'wide' ? 0 : runsVal;
    return {
      runsBatter,
      runsExtras,
      extraType,
      isLegal,
      isWicket,
      wicketType: isWicket ? 'caught' : null,
    };
  }

  const r = Math.random();
  if (r < 0.28) {
    return { runsBatter: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.56) {
    return { runsBatter: 1, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.69) {
    return { runsBatter: 2, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.83) {
    return { runsBatter: 4, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.91) {
    return { runsBatter: 6, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.94) {
    return { runsBatter: 0, runsExtras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null };
  }
  if (r < 0.955) {
    return { runsBatter: 1, runsExtras: 1, extraType: 'noball', isLegal: false, isWicket: false, wicketType: null };
  }

  const wicketTypes: WicketType[] = ['caught', 'bowled', 'lbw', 'stumped', 'runout'];
  const wt = wicketTypes[Math.floor(Math.random() * wicketTypes.length)];
  return { runsBatter: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: true, wicketType: wt };
}

let completedPauseTicks = 0;
const matchLocks = new Map<string, Promise<{ ball: Ball | null; reset?: boolean }>>();

export function simulateStep(
  matchId: string,
  override?: SimulateOverride
): Promise<{ ball: Ball | null; reset?: boolean }> {
  const prev = matchLocks.get(matchId) ?? Promise.resolve({ ball: null });
  const next = prev
    .catch(() => ({ ball: null }))
    .then(() => runSimulateStep(matchId, override));
  matchLocks.set(matchId, next);
  return next;
}

async function runSimulateStep(
  matchId: string,
  override?: SimulateOverride
): Promise<{ ball: Ball | null; reset?: boolean }> {
  const match = await getMatchById(matchId);
  if (!match) return { ball: null };

  if (match.status === 'completed') {
    completedPauseTicks += 1;
    if (completedPauseTicks < 3 && !override) {
      return { ball: null };
    }
    completedPauseTicks = 0;
    const nextLoop = match.loopNum + 1;
    await matchesCol.updateOne(
      { id: matchId },
      {
        $set: {
          status: 'live',
          currentInnings: 1,
          battingTeam: match.teamA,
          bowlingTeam: match.teamB,
          target: null,
          resultText: null,
          loopNum: nextLoop,
          updatedAt: Date.now(),
        },
      }
    );

    const updatedMatch = (await getMatchById(matchId))!;
    const analytics = await computeMatchAnalytics(updatedMatch);
    wsHub.broadcastMatchReset(matchId, analytics.scoreboard);
    return { ball: null, reset: true };
  }

  const balls = await getCurrentLoopBalls(matchId, match.loopNum);
  const state = deriveInningsState(match, balls);
  const outcome = pickRandomOutcome(override);

  const overNum = Math.floor(state.legalBallsInInnings / 6) + 1;
  const ballInOver = (state.legalBallsInInnings % 6) + 1;
  const displayLegalBalls = outcome.isLegal ? state.legalBallsInInnings + 1 : state.legalBallsInInnings;
  const ballDisplay = outcome.isLegal
    ? `${Math.floor((displayLegalBalls - 1) / 6)}.${((displayLegalBalls - 1) % 6) + 1}`
    : formatOvers(state.legalBallsInInnings);

  const runsTotal = outcome.runsBatter + outcome.runsExtras;
  const seq = match.nextSeq;
  const now = Date.now();
  const dismissedBatter = outcome.isWicket ? state.striker : null;

  const ball: Ball = {
    id: seq,
    matchId,
    loopNum: match.loopNum,
    seq,
    innings: match.currentInnings,
    over: overNum,
    ballInOver,
    ballDisplay,
    batter: state.striker,
    nonStriker: state.nonStriker,
    bowler: state.bowler,
    runsBatter: outcome.runsBatter,
    runsExtras: outcome.runsExtras,
    runsTotal,
    extraType: outcome.extraType,
    isLegal: outcome.isLegal,
    isWicket: outcome.isWicket,
    wicketType: outcome.wicketType,
    dismissedBatter,
    commentary: null,
    createdAt: now,
  };

  await ballsCol.insertOne(ball);

  const newLegalBalls = state.legalBallsInInnings + (outcome.isLegal ? 1 : 0);
  const newWickets = state.wicketsInInnings + (outcome.isWicket ? 1 : 0);
  const newRuns = state.runsInInnings + runsTotal;

  if (outcome.isLegal && newLegalBalls % 6 === 0) {
    await scoreCompletedOver(matchId, match.loopNum, match.currentInnings, overNum);
  }

  const maxLegalBalls = match.maxOvers * 6;
  const inningsEnded =
    newWickets >= 10 ||
    newLegalBalls >= maxLegalBalls ||
    (match.currentInnings === 2 && match.target !== null && newRuns >= match.target);

  if (inningsEnded) {
    if (!(outcome.isLegal && newLegalBalls % 6 === 0)) {
      await scoreCompletedOver(matchId, match.loopNum, match.currentInnings, overNum);
    }

    if (match.currentInnings === 1) {
      const target = newRuns + 1;
      await matchesCol.updateOne(
        { id: matchId },
        {
          $set: {
            currentInnings: 2,
            battingTeam: match.teamB,
            bowlingTeam: match.teamA,
            target,
            nextSeq: seq + 1,
            updatedAt: now,
          },
        }
      );
    } else {
      const target = match.target ?? 0;
      let resultText = 'Match Tied!';
      if (newRuns >= target) {
        const wicketsLeft = 10 - newWickets;
        resultText = `${match.teamB} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
      } else if (newRuns < target - 1) {
        const margin = target - 1 - newRuns;
        resultText = `${match.teamA} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
      await matchesCol.updateOne(
        { id: matchId },
        {
          $set: {
            status: 'completed',
            resultText,
            nextSeq: seq + 1,
            updatedAt: now,
          },
        }
      );
    }
  } else {
    await matchesCol.updateOne({ id: matchId }, { $set: { nextSeq: seq + 1, updatedAt: now } });
  }

  const updatedMatch = (await getMatchById(matchId))!;
  const analytics = await computeMatchAnalytics(updatedMatch);

  wsHub.broadcastBall(matchId, ball, analytics.scoreboard);

  generateBallCommentary(ball, updatedMatch)
    .then(async (commentary) => {
      await ballsCol.updateOne({ matchId, seq: ball.seq }, { $set: { commentary } });
      wsHub.broadcastCommentary(matchId, ball.seq, ball.id, commentary);
    })
    .catch(() => {
      // Non-blocking
    });

  return { ball };
}

let simulatorTimer: NodeJS.Timeout | null = null;

export async function startDemoSimulator(intervalMs = 2500): Promise<void> {
  if (simulatorTimer) return;
  const demo = await getMatchById('demo');
  if (demo && (await getCurrentLoopBalls('demo', demo.loopNum)).length === 0) {
    await simulateStep('demo');
  }
  simulatorTimer = setInterval(() => {
    simulateStep('demo').catch((err) => {
      console.error('Simulator tick error:', err);
    });
  }, intervalMs);
}

export function stopDemoSimulator(): void {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
}
