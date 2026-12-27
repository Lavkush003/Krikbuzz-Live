import React from 'react';
import { Sparkles } from 'lucide-react';
import { Ball } from '../types';

interface Props {
  balls: Ball[];
  loading: boolean;
}

function getOutcomeBadge(ball: Ball): { label: string; cls: string } {
  if (ball.isWicket) return { label: 'W', cls: 'bg-rose-500 text-white' };
  if (ball.runsBatter === 6) return { label: '6', cls: 'bg-amber-500 text-slate-950 font-bold' };
  if (ball.runsBatter === 4) return { label: '4', cls: 'bg-emerald-500 text-slate-950 font-bold' };
  if (ball.extraType === 'wide') return { label: `${ball.runsTotal}wd`, cls: 'bg-sky-500/20 text-sky-300 border border-sky-500/40' };
  if (ball.extraType === 'noball') return { label: `${ball.runsTotal}nb`, cls: 'bg-sky-500/20 text-sky-300 border border-sky-500/40' };
  return { label: String(ball.runsTotal), cls: 'bg-slate-800 text-slate-200 border border-slate-700' };
}

export const BallFeed: React.FC<Props> = ({ balls, loading }) => {
  if (loading && balls.length === 0) {
    return (
      <div className="space-y-3" aria-label="Loading ball by ball feed">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 animate-pulse">
            <div className="h-4 w-32 bg-slate-800 rounded mb-2" />
            <div className="h-3 w-full bg-slate-800 rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (balls.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-400 text-sm">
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
            className={`rounded-xl border p-3.5 transition-colors ${
              ball.isWicket
                ? 'border-rose-500/30 bg-rose-950/15'
                : ball.runsBatter >= 4
                  ? 'border-emerald-500/25 bg-emerald-950/10'
                  : 'border-slate-800/90 bg-slate-900/60'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="flex flex-col items-center gap-1 shrink-0">
                <span className="font-mono text-xs font-semibold text-slate-400">{ball.ballDisplay}</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[34px] h-7 px-1.5 rounded-lg text-xs font-mono ${badge.cls}`}
                >
                  {badge.label}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-400 mb-1">
                  <span className="font-medium text-slate-200">
                    {ball.bowler} to {ball.batter}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Inn {ball.innings} · #{ball.seq}
                  </span>
                </div>

                {ball.commentary ? (
                  <p className="text-sm text-slate-200 leading-relaxed">{ball.commentary}</p>
                ) : (
                  <p className="text-xs text-slate-500 italic flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400 animate-pulse" aria-hidden="true" />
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
