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
    return <div className="text-sm text-[#5E6C77] p-4 text-center">Loading predictions...</div>;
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
      <section className="rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-sm font-bold text-[#1E252B] flex items-center gap-2">
            <Target className="w-4 h-4 text-[#009270]" aria-hidden="true" />
            Predict Next Over
          </h3>
          <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded bg-[#ECEFF2] text-[#1E252B]">
            Inn {targetInnings} · Over {nextOver}
          </span>
        </div>

        <p className="text-xs text-[#5E6C77] mb-3">
          10 pts for exact bucket, 3 pts for adjacent bucket. Locks as soon as Over {nextOver} begins.
        </p>

        {error && (
          <div role="alert" className="mb-3 rounded-lg border border-[#D32F2F]/30 bg-red-50 px-3 py-2 text-xs text-[#D32F2F] font-medium">
            {error}
          </div>
        )}
        {successMsg && (
          <div role="status" className="mb-3 rounded-lg border border-[#009270]/30 bg-emerald-50 px-3 py-2 text-xs text-[#007A5E] font-medium">
            {successMsg}
          </div>
        )}

        {allOversStarted ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] p-3 text-xs text-[#5E6C77]">
            <Lock className="w-4 h-4 text-[#5E6C77] shrink-0" aria-hidden="true" />
            All overs in this innings have started. Wait for the next innings or match loop!
          </div>
        ) : existingForNext ? (
          <div className="flex items-center justify-between rounded-lg border border-[#009270]/30 bg-emerald-50/60 p-3 text-xs">
            <span className="flex items-center gap-2 text-[#007A5E] font-semibold">
              <CheckCircle2 className="w-4 h-4 text-[#009270]" aria-hidden="true" />
              Your pick for Over {nextOver}: <strong className="font-mono">{existingForNext.bucket}</strong>
            </span>
            <span className="text-[#5E6C77]">Awaiting over end</span>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => (
              <button
                key={b.value}
                type="button"
                disabled={submitting !== null}
                onClick={() => handlePredict(b.value)}
                className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] hover:border-[#009270] hover:bg-[#009270]/10 p-2.5 text-center transition disabled:opacity-50"
              >
                <div className="text-sm font-bold text-[#1E252B]">{b.label}</div>
                <div className="text-[11px] text-[#5E6C77]">{b.desc}</div>
              </button>
            ))}
          </div>
        )}

        {myPredictions.length > 0 && (
          <div className="mt-3 pt-3 border-t border-[#E2E8F0]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5E6C77] mb-2">
              Your Picks
            </div>
            <div className="flex flex-wrap gap-1.5">
              {myPredictions.slice(-6).map((p) => (
                <span
                  key={p.id}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono border ${
                    p.pointsAwarded === 10
                      ? 'border-[#009270]/40 bg-emerald-50 text-[#007A5E] font-semibold'
                      : p.pointsAwarded === 3
                        ? 'border-[#1976D2]/40 bg-blue-50 text-[#1976D2] font-semibold'
                        : p.pointsAwarded === 0
                          ? 'border-[#E2E8F0] bg-[#F4F6F8] text-[#5E6C77]'
                          : 'border-[#E2E8F0] bg-[#ECEFF2] text-[#1E252B]'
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
      <section className="rounded-lg border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#009270]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#1E252B]">Live Leaderboard</h3>
        </div>

        {leaderboard.length === 0 ? (
          <p className="text-xs text-[#5E6C77] text-center py-5 px-4">
            No predictions scored yet. Make the first pick above!
          </p>
        ) : (
          <div>
            <div className="grid grid-cols-12 bg-[#ECEFF2] px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5E6C77]">
              <div className="col-span-2">Rank</div>
              <div className="col-span-5">Fan</div>
              <div className="col-span-2 text-right">Exact</div>
              <div className="col-span-3 text-right">Pts</div>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {leaderboard.slice(0, 10).map((entry) => (
                <div
                  key={entry.userId}
                  className={`grid grid-cols-12 items-center px-4 py-2 text-xs ${
                    user?.id === entry.userId ? 'bg-[#009270]/10 font-semibold' : 'bg-white'
                  }`}
                >
                  <div className="col-span-2 font-mono font-bold text-[#1E252B]">#{entry.rank}</div>
                  <div className="col-span-5 font-medium text-[#1E252B] truncate">{entry.name}</div>
                  <div className="col-span-2 text-right font-mono text-[#5E6C77]">{entry.exactHits}</div>
                  <div className="col-span-3 text-right font-mono font-bold text-[#009270]">
                    {entry.points}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
