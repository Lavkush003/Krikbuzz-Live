import React from 'react';
import { Sparkles } from 'lucide-react';
import { Ball } from '../types';

interface Props {
  balls: Ball[];
  loading: boolean;
}

function getOutcomeBadge(ball: Ball): { label: string; cls: string } {
  if (ball.isWicket) return { label: 'W', cls: 'bg-[#D32F2F] text-white font-bold' };
  if (ball.runsBatter === 6) return { label: '6', cls: 'bg-[#1976D2] text-white font-bold' };
  if (ball.runsBatter === 4) return { label: '4', cls: 'bg-[#009270] text-white font-bold' };
  if (ball.extraType === 'wide')
    return { label: `${ball.runsTotal}wd`, cls: 'bg-[#ECEFF2] text-[#1E252B] border border-[#CBD5E1]' };
  if (ball.extraType === 'noball')
    return { label: `${ball.runsTotal}nb`, cls: 'bg-[#ECEFF2] text-[#1E252B] border border-[#CBD5E1]' };
  return { label: String(ball.runsTotal), cls: 'bg-[#F4F6F8] text-[#1E252B] border border-[#E2E8F0]' };
}

export const BallFeed: React.FC<Props> = ({ balls, loading }) => {
  if (loading && balls.length === 0) {
    return (
      <div className="space-y-2.5" aria-label="Loading ball by ball feed">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 shadow-sm animate-pulse">
            <div className="h-4 w-32 bg-[#ECEFF2] rounded mb-2" />
            <div className="h-3 w-full bg-[#ECEFF2] rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (balls.length === 0) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 shadow-sm text-center text-[#5E6C77] text-sm">
        Waiting for the first delivery...
      </div>
    );
  }

  const ordered = [...balls].reverse();

  return (
    <div className="space-y-2.5" aria-label="Ball by ball commentary feed">
      {ordered.map((ball) => {
        const badge = getOutcomeBadge(ball);
        return (
          <article
            key={ball.seq}
            className={`rounded-lg border p-3.5 shadow-sm transition-colors ${
              ball.isWicket
                ? 'border-[#D32F2F]/40 bg-red-50/40'
                : ball.runsBatter === 6
                  ? 'border-[#1976D2]/30 bg-blue-50/30'
                  : ball.runsBatter === 4
                    ? 'border-[#009270]/30 bg-emerald-50/30'
                    : 'border-[#E2E8F0] bg-white'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="flex flex-col items-center gap-1 shrink-0">
                <span className="font-mono text-xs font-bold text-[#1E252B]">{ball.ballDisplay}</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[34px] h-7 px-1.5 rounded text-xs font-mono ${badge.cls}`}
                >
                  {badge.label}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs mb-1">
                  <span className="font-semibold text-[#1E252B]">
                    {ball.bowler} to {ball.batter}
                  </span>
                  <span className="font-mono text-[11px] text-[#5E6C77]">
                    Inn {ball.innings} · #{ball.seq}
                  </span>
                </div>

                {ball.commentary ? (
                  <p className="text-sm text-[#1E252B] leading-relaxed">{ball.commentary}</p>
                ) : (
                  <p className="text-xs text-[#5E6C77] italic flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#009270] animate-pulse" aria-hidden="true" />
                    Generating AI commentary...
                  </p>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};
