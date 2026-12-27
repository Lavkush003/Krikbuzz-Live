import React, { useState } from 'react';
import { Trophy, Lock, CheckCircle2, Target } from 'lucide-react';
import { api } from '../api';
import { LeaderboardEntry, Match, Prediction, PredictionBucket, Scoreboard, User } from '../types';

interface Props {
  match: Match | null;
  scoreboard: Scoreboard | null;
  user: User | null;
  token: string | null;
  myPredictions: Prediction[];
  leaderboard: LeaderboardEntry[];
  onPredictionCreated: (p: Prediction) => void;
  onRequireAuth: () => void;
}

const BUCKETS: Array<{ value: PredictionBucket; label: string; desc: string }> = [
  { value: '0-5', label: '0–5 runs', desc: 'Tight over' },
  { value: '6-10', label: '6–10 runs', desc: 'Balanced' },
  { value: '11+', label: '11+ runs', desc: 'Big over' },
];

export const PredictionsPanel: React.FC<Props> = ({
  match,
  scoreboard,
  user,
  token,
  myPredictions,
  leaderboard,
  onPredictionCreated,
  onRequireAuth,
}) => {
  const [submitting, setSubmitting] = useState<PredictionBucket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!match || !scoreboard) {
    return <div className="text-sm text-slate-400 p-4 text-center">Loading predictions...</div>;
  }

  const nextOver = Math.min(match.maxOvers, scoreboard.startedOver + 1);
  const targetInnings = scoreboard.currentInnings;
  const allOversStarted = scoreboard.startedOver >= match.maxOvers || scoreboard.status === 'completed';

  const existingForNext = myPredictions.find(
    (p) => p.innings === targetInnings && p.over === nextOver
  );

  const handlePredict = async (bucket: PredictionBucket) => {
    if (!user || !token) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setSubmitting(bucket);
    try {
      const res = await api.createPrediction(
        match.id,
        { innings: targetInnings, over: nextOver, bucket },
        token
      );
      onPredictionCreated(res.prediction);
      setSuccessMsg(`Locked in ${bucket} runs for Inn ${targetInnings}, Over ${nextOver}!`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Predict Next Over */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Target className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            Predict Next Over
          </h3>
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
            Inn {targetInnings} · Over {nextOver}
          </span>
        </div>

        <p className="text-xs text-slate-400 mb-3">
          10 pts for exact bucket, 3 pts for adjacent bucket. Locks as soon as Over {nextOver} begins.
        </p>

        {error && (
          <div role="alert" className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
        {successMsg && (
          <div role="status" className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {successMsg}
          </div>
        )}

        {allOversStarted ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            <Lock className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            All overs in this innings have started. Wait for the next innings or match loop!
          </div>
        ) : existingForNext ? (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
            <span className="flex items-center gap-2 text-emerald-200 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              Your pick for Over {nextOver}: <strong className="font-mono">{existingForNext.bucket}</strong>
            </span>
            <span className="text-slate-400">Awaiting over end</span>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => (
              <button
                key={b.value}
                type="button"
                disabled={submitting !== null}
                onClick={() => handlePredict(b.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 hover:border-emerald-500/60 hover:bg-emerald-500/10 p-2.5 text-center transition disabled:opacity-50"
              >
                <div className="text-sm font-bold text-white">{b.label}</div>
                <div className="text-[11px] text-slate-400">{b.desc}</div>
              </button>
            ))}
          </div>
        )}

        {myPredictions.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-800/80">
            <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-2">Your Picks</div>
            <div className="flex flex-wrap gap-1.5">
              {myPredictions.slice(-6).map((p) => (
                <span
                  key={p.id}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono border ${
                    p.pointsAwarded === 10
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : p.pointsAwarded === 3
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        : p.pointsAwarded === 0
                          ? 'border-slate-700 bg-slate-900 text-slate-400'
                          : 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                  }`}
                >
                  I{p.innings}.O{p.over}: {p.bucket}
                  {p.pointsAwarded !== null ? ` (+${p.pointsAwarded})` : ''}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Live Leaderboard */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
          <Trophy className="w-4 h-4 text-amber-400" aria-hidden="true" />
          Live Leaderboard
        </h3>

        {leaderboard.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            No predictions scored yet. Make the first pick above!
          </p>
        ) : (
          <div className="space-y-1.5">
            {leaderboard.slice(0, 10).map((entry) => (
              <div
                key={entry.userId}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${
                  user?.id === entry.userId
                    ? 'bg-emerald-500/10 border border-emerald-500/30'
                    : 'bg-slate-950/60 border border-slate-800/70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-5 text-center font-mono font-bold ${
                      entry.rank === 1
                        ? 'text-amber-400'
                        : entry.rank === 2
                          ? 'text-slate-300'
                          : entry.rank === 3
                            ? 'text-amber-600'
                            : 'text-slate-500'
                    }`}
                  >
                    #{entry.rank}
                  </span>
                  <span className="font-medium text-slate-200 truncate">{entry.name}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-mono">
                  <span className="text-slate-500 text-[11px]">{entry.exactHits} exact</span>
                  <span className="font-bold text-emerald-300">{entry.points} pts</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
