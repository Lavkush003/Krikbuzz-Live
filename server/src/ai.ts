import { Ball, Match } from './types.js';
import { MatchAnalytics } from './scoreboard.js';

function getKeys() {
  return {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
    GROQ_API_KEY: process.env.GROQ_API_KEY || '',
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || '',
  };
}

async function callLLM(systemPrompt: string, userPrompt: string, timeoutMs = 4000): Promise<string | null> {
  const { GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY } = getKeys();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (GEMINI_API_KEY) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 180 },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      }
    }

    if (GROQ_API_KEY) {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.3,
          max_tokens: 180,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    }

    if (OPENROUTER_API_KEY) {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: 'google/gemini-2.0-flash-001',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.3,
          max_tokens: 180,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    }
  } catch {
    // Fall back silently to deterministic local logic
  } finally {
    clearTimeout(timer);
  }

  return null;
}

function deterministicCommentary(ball: Ball): string {
  const { batter, bowler, runsBatter, runsTotal, extraType, isWicket, wicketType, ballDisplay } = ball;
  if (isWicket) {
    const how =
      wicketType === 'bowled'
        ? 'clean bowled! Timber!'
        : wicketType === 'caught'
          ? 'edged and taken cleanly!'
          : wicketType === 'lbw'
            ? 'trapped plumb in front, up goes the finger!'
            : wicketType === 'stumped'
              ? 'beaten in flight and stumped in a flash!'
              : 'huge mix-up and run out!';
    return `${ballDisplay} — WICKET! ${bowler} strikes, ${batter} is ${how}`;
  }
  if (extraType === 'wide') {
    return `${ballDisplay} — Wide down the leg side by ${bowler}, ${runsTotal} extra${runsTotal > 1 ? 's' : ''} added.`;
  }
  if (extraType === 'noball') {
    return `${ballDisplay} — No ball! ${bowler} oversteps, ${runsTotal} run${runsTotal > 1 ? 's' : ''} to the total.`;
  }
  if (runsBatter === 6) {
    return `${ballDisplay} — MAXIMUM! ${batter} launches ${bowler} high and handsome over the ropes for SIX!`;
  }
  if (runsBatter === 4) {
    return `${ballDisplay} — FOUR! Crisp timing from ${batter}, racing away past the infield off ${bowler}.`;
  }
  if (runsTotal === 0) {
    return `${ballDisplay} — Dot ball! Tight line from ${bowler}, ${batter} defends solidly.`;
  }
  if (runsTotal === 1) {
    return `${ballDisplay} — ${batter} nudges ${bowler} into the gap for a quick single.`;
  }
  return `${ballDisplay} — ${batter} works ${bowler} away nicely for ${runsTotal} runs.`;
}

export async function generateBallCommentary(ball: Ball, match: Match): Promise<string> {
  const ballFact = {
    match: match.title,
    innings: ball.innings,
    ball: ball.ballDisplay,
    bowler: ball.bowler,
    batter: ball.batter,
    runsBatter: ball.runsBatter,
    runsExtras: ball.runsExtras,
    runsTotal: ball.runsTotal,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
  };

  const aiLine = await callLLM(
    'You are a crisp, energetic cricket commentator. Write exactly ONE short sentence of commentary using ONLY the ball JSON provided. Do not invent match scores or facts not in the JSON.',
    JSON.stringify(ballFact),
    2500
  );

  return aiLine ? aiLine.replace(/\s+/g, ' ').trim() : deterministicCommentary(ball);
}

const ABUSE_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|fucker|shit|bitch|asshole|bastard|dick|cunt|whore|slut|retard|faggot|nigger|chutiya|madarchod|behenchod|bhosdike|randi|harami|kutta|kamina)\b/i,
  /\b(kill\s+yourself|kys|die\s+in\s+hell|go\s+die|i\s+will\s+kill\s+you)\b/i,
];

export async function moderateChatMessage(text: string): Promise<{ allowed: boolean; reason?: string }> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { allowed: false, reason: 'Message cannot be empty' };
  }

  for (const pattern of ABUSE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { allowed: false, reason: 'Message blocked by AI moderation for abusive or toxic language.' };
    }
  }

  const { GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY } = getKeys();
  if (GEMINI_API_KEY || GROQ_API_KEY || OPENROUTER_API_KEY) {
    const verdict = await callLLM(
      'You are a strict chat moderator for a sports fan chat. Reply ONLY with "BLOCK" if the message contains profanity, hate speech, harassment, threats, slurs, or severe toxicity; otherwise reply ONLY with "ALLOW".',
      trimmed,
      2500
    );
    if (verdict && verdict.toUpperCase().startsWith('BLOCK')) {
      return { allowed: false, reason: 'Message blocked by AI moderation for abusive or toxic content.' };
    }
  }

  return { allowed: true };
}

function deterministicAnswer(question: string, match: Match, analytics: MatchAnalytics): string {
  const q = question.toLowerCase();
  const { scoreboard, batters, bowlers, overSummaries, totalBalls } = analytics;

  if (totalBalls === 0) {
    return 'No balls have been bowled yet in this match, so there are no match stats to report yet.';
  }

  // Explicitly refuse questions outside match data
  const outOfScopeKeywords = [
    'weather',
    'rain',
    'temperature',
    'ticket',
    'price',
    'salary',
    'net worth',
    'wife',
    'age',
    'birthday',
    'tomorrow',
    'next match',
    'who will win',
    'predict who',
    'betting',
    'odds',
    'umpire',
    'crowd',
    'attendance',
    'ipl',
    'world cup',
    'bitcoin',
    'stock',
  ];
  if (outOfScopeKeywords.some((kw) => q.includes(kw))) {
    return 'I cannot answer that because the recorded match data only contains live ball-by-ball deliveries, scores, batter/bowler stats, and venue details.';
  }

  // Top scorer / most runs
  if (q.includes('top scorer') || q.includes('most runs') || q.includes('highest scorer') || q.includes('leading run')) {
    const sorted = [...batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
    const top = sorted[0];
    if (!top) return 'No batter statistics are recorded yet.';
    return `The top scorer so far is ${top.name} (${top.team}) with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}).`;
  }

  // Top wicket taker / best bowler
  if (q.includes('wicket') && (q.includes('most') || q.includes('top') || q.includes('leading') || q.includes('best'))) {
    const sorted = [...bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);
    const top = sorted[0];
    if (!top) return 'No bowler statistics are recorded yet.';
    return `The leading wicket-taker is ${top.name} (${top.team}) with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runs} runs in ${top.overs} overs (Econ ${top.economy}).`;
  }

  // Current score / scoreboard / run rate / target
  if (q.includes('score') || q.includes('run rate') || q.includes('target') || q.includes('overs') || q.includes('status')) {
    const inn1 = `${scoreboard.innings1.battingTeam}: ${scoreboard.innings1.runs}/${scoreboard.innings1.wickets} (${scoreboard.innings1.overs} ov, RR ${scoreboard.innings1.runRate})`;
    const inn2 = scoreboard.innings2
      ? ` | ${scoreboard.innings2.battingTeam}: ${scoreboard.innings2.runs}/${scoreboard.innings2.wickets} (${scoreboard.innings2.overs} ov, RR ${scoreboard.innings2.runRate})`
      : '';
    const targetPart = scoreboard.target ? ` | Target: ${scoreboard.target}` : '';
    const resultPart = scoreboard.resultText ? ` | Result: ${scoreboard.resultText}` : '';
    return `${match.title} — ${inn1}${inn2}${targetPart}${resultPart}.`;
  }

  // Sixes / fours
  if (q.includes('six') || q.includes('6s') || q.includes('four') || q.includes('4s') || q.includes('boundar')) {
    const totalSixes = batters.reduce((s, b) => s + b.sixes, 0);
    const totalFours = batters.reduce((s, b) => s + b.fours, 0);
    const topSix = [...batters].sort((a, b) => b.sixes - a.sixes)[0];
    return `There have been ${totalSixes} sixes and ${totalFours} fours hit so far.${topSix && topSix.sixes > 0 ? ` ${topSix.name} has hit the most sixes (${topSix.sixes}).` : ''}`;
  }

  // Striker / batting now / bowler now
  if (q.includes('batting') || q.includes('crease') || q.includes('striker') || q.includes('bowling')) {
    const parts: string[] = [];
    if (scoreboard.striker) parts.push(`Striker: ${scoreboard.striker.name} (${scoreboard.striker.runs}* off ${scoreboard.striker.balls})`);
    if (scoreboard.nonStriker) parts.push(`Non-striker: ${scoreboard.nonStriker.name} (${scoreboard.nonStriker.runs}* off ${scoreboard.nonStriker.balls})`);
    if (scoreboard.bowler) parts.push(`Bowler: ${scoreboard.bowler.name} (${scoreboard.bowler.wickets}/${scoreboard.bowler.runs} in ${scoreboard.bowler.overs} ov)`);
    return parts.length > 0 ? parts.join(' | ') : 'No active batters or bowlers recorded yet.';
  }

  // Venue / teams
  if (q.includes('venue') || q.includes('where') || q.includes('stadium')) {
    return `${match.title} is being played at ${match.venue}.`;
  }

  // Specific player lookup
  const matchedBatter = batters.find((b) => q.includes(b.name.toLowerCase()));
  if (matchedBatter) {
    return `${matchedBatter.name} (${matchedBatter.team}, Innings ${matchedBatter.innings}) has scored ${matchedBatter.runs} runs off ${matchedBatter.balls} balls (${matchedBatter.fours}x4, ${matchedBatter.sixes}x6, SR ${matchedBatter.strikeRate})${matchedBatter.out ? `, out (${matchedBatter.dismissal})` : ', not out'}.`;
  }

  const matchedBowler = bowlers.find((b) => q.includes(b.name.toLowerCase()));
  if (matchedBowler) {
    return `${matchedBowler.name} (${matchedBowler.team}, Innings ${matchedBowler.innings}) has bowled ${matchedBowler.overs} overs, conceding ${matchedBowler.runs} runs and taking ${matchedBowler.wickets} wicket${matchedBowler.wickets === 1 ? '' : 's'} (Econ ${matchedBowler.economy}).`;
  }

  // Last over
  if (q.includes('last over') || q.includes('previous over')) {
    const lastOv = overSummaries[overSummaries.length - 1];
    if (!lastOv) return 'No overs have been recorded yet.';
    return `Innings ${lastOv.innings}, Over ${lastOv.over}: ${lastOv.runs} runs, ${lastOv.wickets} wicket(s) (${lastOv.balls.join(' ')}).`;
  }

  return 'I cannot answer that from the recorded match data. Try asking about the current score, top scorer, leading wicket-taker, active batters, boundaries, or a specific player in this match.';
}

export async function answerMatchQuestion(
  question: string,
  match: Match,
  analytics: MatchAnalytics
): Promise<string> {
  const groundedData = {
    match: {
      id: match.id,
      title: match.title,
      venue: match.venue,
      format: match.format,
      maxOvers: match.maxOvers,
      status: match.status,
    },
    scoreboard: analytics.scoreboard,
    batters: analytics.batters,
    bowlers: analytics.bowlers,
    overSummaries: analytics.overSummaries,
    totalBallsRecorded: analytics.totalBalls,
  };

  const aiAnswer = await callLLM(
    `You are "Ask the Match", a factual cricket assistant for Krikbuzz Live.
STRICT RULES:
1. Answer ONLY using the JSON match data provided below.
2. NEVER invent, guess, or extrapolate any number, player, or fact not present in the JSON.
3. If the JSON data cannot answer the question (e.g., weather, future predictions, external trivia, unrecorded details), clearly refuse and explain that the recorded match data does not contain that information.
4. Keep answers concise (1-3 sentences).

MATCH DATA:
${JSON.stringify(groundedData)}`,
    question,
    4500
  );

  return aiAnswer || deterministicAnswer(question, match, analytics);
}
