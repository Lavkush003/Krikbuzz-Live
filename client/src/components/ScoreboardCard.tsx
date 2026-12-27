import React from 'react';
import { Activity, Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { Match, Scoreboard } from '../types';

interface Props {
  match: Match | null;
  scoreboard: Scoreboard | null;
  wsStatus: 'connecting' | 'connected' | 'reconnecting';
  loading: boolean;
}

function ballBadgeClass(badge: string): string {
  if (badge === 'W') return 'bg-rose-500/20 text-rose-300 border-rose-500/40 font-bold';
  if (badge === '6') return 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold';
  if (badge === '4') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-bold';
  if (badge.includes('wd') || badge.includes('nb'))
    return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  return 'bg-slate-800/80 text-slate-300 border-slate-700';
}

export const ScoreboardCard: React.FC<Props> = ({ match, scoreboard, wsStatus, loading }) => {
  if (loading && !scoreboard) {
    return (
      <section
        aria-label="Live scoreboard loading"
        className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5 animate-pulse"
      >
        <div className="h-4 w-40 bg-slate-800 rounded mb-4" />
        <div className="h-10 w-56 bg-slate-800 rounded mb-3" />
        <div className="h-4 w-full bg-slate-800 rounded" />
      </section>
    );
  }

  if (!match || !scoreboard) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 text-center text-slate-400">
        No live match data available.
      </section>
    );
  }

  const activeInnings = scoreboard.currentInnings === 2 && scoreboard.innings2 ? scoreboard.innings2 : scoreboard.innings1;
  const needRuns =
    scoreboard.target !== null && scoreboard.currentInnings === 2
      ? Math.max(0, scoreboard.target - activeInnings.runs)
      : null;
  const ballsRemaining = Math.max(0, match.maxOvers * 6 - activeInnings.legalBalls);

  return (
    <section
      aria-label="Live Scoreboard"
      aria-live="polite"
      className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-4 sm:p-5 shadow-xl shadow-black/30"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide uppercase ${
              scoreboard.status === 'live'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}
          >
            {scoreboard.status === 'live' && (
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            )}
            {scoreboard.status === 'live' ? 'LIVE' : scoreboard.status.toUpperCase()}
          </span>
          <span className="text-xs text-slate-400 truncate max-w-[200px] sm:max-w-none">
            {match.format} · {match.venue}
          </span>
        </div>

        <div
          className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border border-slate-800 bg-slate-950/70"
          title="WebSocket stream status"
        >
          {wsStatus === 'connected' ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-300 font-medium">Real-time</span>
            </>
          ) : wsStatus === 'reconnecting' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" aria-hidden="true" />
              <span className="text-amber-300 font-medium">Catching up...</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span className="text-slate-400">Connecting</span>
            </>
          )}
        </div>
      </div>

      {/* Main Score */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400 mb-1">
            Innings {scoreboard.currentInnings} of 2 · {activeInnings.battingTeam} Batting
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-4xl sm:text-5xl font-extrabold tracking-tight font-mono text-white">
              {activeInnings.runs}/{activeInnings.wickets}
            </span>
            <span className="text-base sm:text-lg font-mono text-slate-300">
              ({activeInnings.overs}/{match.maxOvers} ov)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-1.5">
            <span className="text-slate-400 mr-1.5">CRR</span>
            <span className="font-mono font-semibold text-emerald-300">
              {activeInnings.runRate.toFixed(2)}
            </span>
          </div>
          {scoreboard.innings2 && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-1.5">
              <span className="text-slate-400 mr-1.5">{scoreboard.innings1.battingTeam}</span>
              <span className="font-mono font-semibold text-slate-200">
                {scoreboard.innings1.runs}/{scoreboard.innings1.wickets} ({scoreboard.innings1.overs})
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Equation / Result */}
      {(needRuns !== null || scoreboard.resultText) && (
        <div className="mt-3 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs sm:text-sm text-emerald-200 font-medium flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          {scoreboard.resultText ? (
            <span>{scoreboard.resultText} (Next loop starting shortly...)</span>
          ) : (
            <span>
              {activeInnings.battingTeam} need <strong>{needRuns}</strong> run{needRuns === 1 ? '' : 's'} from{' '}
              <strong>{ballsRemaining}</strong> ball{ballsRemaining === 1 ? '' : 's'} (Target {scoreboard.target})
            </span>
          )}
        </div>
      )}

      {/* Crease Info */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3.5 text-xs">
        <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-slate-400 text-[11px]">Striker</div>
            <div className="font-semibold text-white">
              {scoreboard.striker ? `${scoreboard.striker.name}*` : '—'}
            </div>
          </div>
          {scoreboard.striker && (
            <div className="font-mono text-emerald-300 font-semibold">
              {scoreboard.striker.runs} <span className="text-slate-400 font-normal">({scoreboard.striker.balls})</span>
            </div>
          )}
        </div>

        <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-slate-400 text-[11px]">Non-Striker</div>
            <div className="font-medium text-slate-200">
              {scoreboard.nonStriker ? scoreboard.nonStriker.name : '—'}
            </div>
          </div>
          {scoreboard.nonStriker && (
            <div className="font-mono text-slate-300">
              {scoreboard.nonStriker.runs} <span className="text-slate-500">({scoreboard.nonStriker.balls})</span>
            </div>
          )}
        </div>

        <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-slate-400 text-[11px]">Bowler</div>
            <div className="font-medium text-slate-200">
              {scoreboard.bowler ? scoreboard.bowler.name : '—'}
            </div>
          </div>
          {scoreboard.bowler && (
            <div className="font-mono text-slate-300">
              {scoreboard.bowler.wickets}/{scoreboard.bowler.runs}{' '}
              <span className="text-slate-500">({scoreboard.bowler.overs})</span>
            </div>
          )}
        </div>
      </div>

      {/* Recent Balls */}
      {scoreboard.recentBalls.length > 0 && (
        <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="text-[11px] uppercase tracking-wider text-slate-500 mr-1 shrink-0">Recent</span>
          {scoreboard.recentBalls.map((badge, idx) => (
            <span
              key={idx}
              className={`inline-flex items-center justify-center min-w-[28px] h-7 px-1.5 rounded-lg border text-xs font-mono shrink-0 ${ballBadgeClass(
                badge
              )}`}
            >
              {badge}
            </span>
          ))}
        </div>
      )}
    </section>
  );
};
