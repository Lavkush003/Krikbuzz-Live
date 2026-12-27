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
  if (badge === 'W') return 'bg-[#D32F2F] text-white border-[#D32F2F] font-bold';
  if (badge === '6') return 'bg-[#1976D2] text-white border-[#1976D2] font-bold';
  if (badge === '4') return 'bg-[#009270] text-white border-[#009270] font-bold';
  if (badge.includes('wd') || badge.includes('nb'))
    return 'bg-[#ECEFF2] text-[#1E252B] border-[#CBD5E1] font-medium';
  return 'bg-[#F4F6F8] text-[#1E252B] border-[#E2E8F0] font-medium';
}

export const ScoreboardCard: React.FC<Props> = ({ match, scoreboard, wsStatus, loading }) => {
  if (loading && !scoreboard) {
    return (
      <section
        aria-label="Live scoreboard loading"
        className="rounded-lg border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-sm animate-pulse"
      >
        <div className="h-4 w-40 bg-[#ECEFF2] rounded mb-4" />
        <div className="h-10 w-56 bg-[#ECEFF2] rounded mb-3" />
        <div className="h-4 w-full bg-[#ECEFF2] rounded" />
      </section>
    );
  }

  if (!match || !scoreboard) {
    return (
      <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-sm text-center text-[#5E6C77]">
        No live match data available.
      </section>
    );
  }

  const activeInnings =
    scoreboard.currentInnings === 2 && scoreboard.innings2 ? scoreboard.innings2 : scoreboard.innings1;
  const needRuns =
    scoreboard.target !== null && scoreboard.currentInnings === 2
      ? Math.max(0, scoreboard.target - activeInnings.runs)
      : null;
  const ballsRemaining = Math.max(0, match.maxOvers * 6 - activeInnings.legalBalls);

  return (
    <section
      aria-label="Live Scoreboard"
      aria-live="polite"
      className="rounded-lg border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-sm"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-bold tracking-wide uppercase ${
              scoreboard.status === 'live'
                ? 'bg-[#D32F2F] text-white'
                : 'bg-[#ECEFF2] text-[#1E252B]'
            }`}
          >
            {scoreboard.status === 'live' && (
              <span className="h-2 w-2 rounded-full bg-white animate-ping" />
            )}
            {scoreboard.status === 'live' ? 'LIVE' : scoreboard.status.toUpperCase()}
          </span>
          <span className="text-xs text-[#5E6C77] truncate max-w-[200px] sm:max-w-none">
            {match.format} · {match.venue}
          </span>
        </div>

        <div
          className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded border border-[#E2E8F0] bg-[#F4F6F8]"
          title="WebSocket stream status"
        >
          {wsStatus === 'connected' ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-[#009270]" aria-hidden="true" />
              <span className="text-[#009270] font-semibold">Real-time</span>
            </>
          ) : wsStatus === 'reconnecting' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 text-[#D32F2F] animate-spin" aria-hidden="true" />
              <span className="text-[#D32F2F] font-semibold">Catching up...</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-[#5E6C77]" aria-hidden="true" />
              <span className="text-[#5E6C77]">Connecting</span>
            </>
          )}
        </div>
      </div>

      {/* Main Score */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#5E6C77] mb-1">
            Innings {scoreboard.currentInnings} of 2 · {activeInnings.battingTeam} Batting
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-4xl sm:text-5xl font-extrabold tracking-tight font-mono text-[#1E252B]">
              {activeInnings.runs}/{activeInnings.wickets}
            </span>
            <span className="text-base sm:text-lg font-mono text-[#5E6C77]">
              ({activeInnings.overs}/{match.maxOvers} ov)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
          <div className="bg-[#ECEFF2] border border-[#E2E8F0] rounded-lg px-3 py-1.5">
            <span className="text-[#5E6C77] mr-1.5 font-medium">CRR</span>
            <span className="font-mono font-bold text-[#1E252B]">
              {activeInnings.runRate.toFixed(2)}
            </span>
          </div>
          {scoreboard.innings2 && (
            <div className="bg-[#ECEFF2] border border-[#E2E8F0] rounded-lg px-3 py-1.5">
              <span className="text-[#5E6C77] mr-1.5 font-medium">{scoreboard.innings1.battingTeam}</span>
              <span className="font-mono font-bold text-[#1E252B]">
                {scoreboard.innings1.runs}/{scoreboard.innings1.wickets} ({scoreboard.innings1.overs})
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Equation / Result */}
      {(needRuns !== null || scoreboard.resultText) && (
        <div className="mt-3 px-3 py-2 rounded-lg bg-[#009270]/10 border border-[#009270]/25 text-xs sm:text-sm text-[#007A5E] font-semibold flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#009270] shrink-0" aria-hidden="true" />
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

      {/* Dense Crease Table */}
      <div className="mt-3.5 rounded-lg border border-[#E2E8F0] overflow-hidden">
        <div className="grid grid-cols-3 bg-[#ECEFF2] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5E6C77]">
          <div>Striker</div>
          <div>Non-Striker</div>
          <div>Bowler</div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] bg-white text-xs">
          <div className="px-3 py-2 flex items-center justify-between">
            <span className="font-semibold text-[#1E252B]">
              {scoreboard.striker ? `${scoreboard.striker.name}*` : '—'}
            </span>
            {scoreboard.striker && (
              <span className="font-mono font-bold text-[#009270]">
                {scoreboard.striker.runs}{' '}
                <span className="text-[#5E6C77] font-normal">({scoreboard.striker.balls})</span>
              </span>
            )}
          </div>

          <div className="px-3 py-2 flex items-center justify-between">
            <span className="font-medium text-[#1E252B]">
              {scoreboard.nonStriker ? scoreboard.nonStriker.name : '—'}
            </span>
            {scoreboard.nonStriker && (
              <span className="font-mono font-semibold text-[#1E252B]">
                {scoreboard.nonStriker.runs}{' '}
                <span className="text-[#5E6C77] font-normal">({scoreboard.nonStriker.balls})</span>
              </span>
            )}
          </div>

          <div className="px-3 py-2 flex items-center justify-between">
            <span className="font-medium text-[#1E252B]">
              {scoreboard.bowler ? scoreboard.bowler.name : '—'}
            </span>
            {scoreboard.bowler && (
              <span className="font-mono font-semibold text-[#1E252B]">
                {scoreboard.bowler.wickets}/{scoreboard.bowler.runs}{' '}
                <span className="text-[#5E6C77] font-normal">({scoreboard.bowler.overs})</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Recent Balls */}
      {scoreboard.recentBalls.length > 0 && (
        <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5E6C77] mr-1 shrink-0">
            Recent
          </span>
          {scoreboard.recentBalls.map((badge, idx) => (
            <span
              key={idx}
              className={`inline-flex items-center justify-center min-w-[28px] h-7 px-1.5 rounded border text-xs font-mono shrink-0 ${ballBadgeClass(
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
