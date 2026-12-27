import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Radio,
  Trophy,
  MessageSquare,
  Bot,
  LogIn,
  LogOut,
  Zap,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { api } from './api';
import {
  Ball,
  ChatMessage,
  LeaderboardEntry,
  Match,
  Prediction,
  Scoreboard,
  User,
} from './types';
import { ScoreboardCard } from './components/ScoreboardCard';
import { BallFeed } from './components/BallFeed';
import { PredictionsPanel } from './components/PredictionsPanel';
import { ChatPanel } from './components/ChatPanel';
import { AskMatchPanel } from './components/AskMatchPanel';
import { AuthModal } from './components/AuthModal';

type TabKey = 'feed' | 'predict' | 'chat' | 'ask';

const MATCH_ID = 'demo';

export default function App() {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const raw = localStorage.getItem('kb_user');
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('kb_token'));

  const [match, setMatch] = useState<Match | null>(null);
  const [scoreboard, setScoreboard] = useState<Scoreboard | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<Prediction[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');
  const [activeTab, setActiveTab] = useState<TabKey>('feed');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [simulating, setSimulating] = useState(false);

  const lastSeqRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const refreshLeaderboardAndPredictions = useCallback(async () => {
    try {
      const lb = await api.getLeaderboard(MATCH_ID);
      setLeaderboard(lb.leaderboard);
      if (token) {
        const preds = await api.getMyPredictions(MATCH_ID, token);
        setMyPredictions(preds.predictions);
      }
    } catch {
      // Ignore transient errors
    }
  }, [token]);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, chatRes, lbRes] = await Promise.all([
        api.getMatchDetail(MATCH_ID),
        api.getChat(MATCH_ID),
        api.getLeaderboard(MATCH_ID),
      ]);
      setMatch(detail.match);
      setScoreboard(detail.scoreboard);
      setChatMessages(chatRes.messages);
      setLeaderboard(lbRes.leaderboard);
    } catch (err) {
      setError((err as Error).message || 'Failed to load match data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    if (token) {
      api
        .getMyPredictions(MATCH_ID, token)
        .then((res) => setMyPredictions(res.predictions))
        .catch(() => {});
    } else {
      setMyPredictions([]);
    }
  }, [token]);

  // WebSocket connection with automatic reconnect & ordered since=<seq> replay
  useEffect(() => {
    let cancelled = false;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      setWsStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const apiUrl = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
      let wsBase: string;
      if (apiUrl) {
        wsBase = apiUrl.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
      } else {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsBase = `${proto}//${window.location.host}`;
      }
      const wsUrl = `${wsBase}/ws?matchId=${MATCH_ID}&since=${lastSeqRef.current}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setWsStatus('connected');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'snapshot') {
            if (data.match) setMatch(data.match);
            if (data.scoreboard) setScoreboard(data.scoreboard);
          } else if (data.type === 'ball' && data.ball) {
            const incomingBall = data.ball as Ball;
            if (incomingBall.seq > lastSeqRef.current) {
              lastSeqRef.current = incomingBall.seq;
            }
            setBalls((prev) => {
              if (prev.some((b) => b.seq === incomingBall.seq)) return prev;
              // Keep current loop balls cleanly
              const filtered = prev.filter((b) => b.loopNum === incomingBall.loopNum);
              return [...filtered, incomingBall];
            });
            if (data.scoreboard) {
              setScoreboard(data.scoreboard);
            } else {
              // During replay, refresh scoreboard snapshot once caught up
              api
                .getMatchDetail(MATCH_ID)
                .then((d) => {
                  setMatch(d.match);
                  setScoreboard(d.scoreboard);
                })
                .catch(() => {});
            }
          } else if (data.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) =>
                b.seq === data.seq ? { ...b, commentary: data.commentary } : b
              )
            );
          } else if (data.type === 'chat' && data.message) {
            const msg = data.message as ChatMessage;
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev.slice(-99), msg];
            });
          } else if (data.type === 'prediction_scored') {
            refreshLeaderboardAndPredictions();
          } else if (data.type === 'match_reset') {
            setBalls([]);
            if (data.scoreboard) setScoreboard(data.scoreboard);
            refreshLeaderboardAndPredictions();
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setWsStatus('reconnecting');
        attempt += 1;
        const delay = Math.min(5000, 800 * attempt);
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [refreshLeaderboardAndPredictions]);

  const handleAuthSuccess = (newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('kb_token', newToken);
    localStorage.setItem('kb_user', JSON.stringify(newUser));
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('kb_token');
    localStorage.removeItem('kb_user');
  };

  const handleAdminSimulate = async () => {
    if (!token || user?.role !== 'admin') return;
    setSimulating(true);
    try {
      await api.simulateBall(MATCH_ID, token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#1E252B] flex flex-col">
      {/* Top Navigation / Header Bar (#009270) */}
      <header className="sticky top-0 z-30 bg-[#009270] text-white shadow-sm">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-white text-[#009270] flex items-center justify-center font-black text-sm shadow-xs">
              KB
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white leading-none">
                Krikbuzz Live
              </h1>
              <p className="text-[11px] text-white/85 hidden sm:block">
                Real-Time Cricket Match Centre
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user?.role === 'admin' && (
              <button
                type="button"
                disabled={simulating}
                onClick={handleAdminSimulate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#007A5E] hover:bg-[#00664e] border border-white/20 px-3 py-1.5 text-xs font-semibold text-white transition disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Bowl Ball</span>
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-white bg-[#007A5E] px-2.5 py-1.5 rounded-lg">
                  {user.role === 'admin' && (
                    <ShieldCheck className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                  )}
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Log out"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#007A5E] hover:bg-[#00664e] px-3 py-1.5 text-xs font-semibold text-white transition"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Log out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-[#F4F6F8] px-3.5 py-1.5 text-xs font-bold text-[#009270] transition"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                Log in
              </button>
            )}
          </div>
        </div>

        {/* Secondary Sub-header / Match Strip (#007A5E) */}
        <div className="bg-[#007A5E] text-white/95 border-t border-white/10">
          <div className="max-w-6xl mx-auto px-4 py-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold truncate">
              {match?.title || 'India vs Australia · Live T10 Clash'}
            </span>
            <span className="hidden sm:inline text-white/80">
              {match?.venue || 'Wankhede Stadium, Mumbai'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-4 py-4 space-y-4 pb-20 lg:pb-6">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-[#D32F2F]/30 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#D32F2F] font-medium flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#D32F2F] shrink-0" aria-hidden="true" />
              {error}
            </span>
            <button
              type="button"
              onClick={loadInitialData}
              className="text-xs font-bold underline hover:opacity-80"
            >
              Retry
            </button>
          </div>
        )}

        <ScoreboardCard
          match={match}
          scoreboard={scoreboard}
          wsStatus={wsStatus}
          loading={loading}
        />

        {/* Desktop 2-col layout; Mobile tabbed layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left column: Ball-by-Ball Feed */}
          <div className={`lg:col-span-7 space-y-3 ${activeTab === 'feed' ? 'block' : 'hidden lg:block'}`}>
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold text-[#1E252B] flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#009270]" aria-hidden="true" />
                Ball-by-Ball Commentary
              </h2>
              <span className="text-xs text-[#5E6C77] font-mono">{balls.length} balls</span>
            </div>
            <BallFeed balls={balls} loading={loading} />
          </div>

          {/* Right column: Predict / Chat / Ask AI */}
          <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-24">
            {/* Desktop Tab Switcher */}
            <div
              role="tablist"
              aria-label="Match interactive panels"
              className="hidden lg:grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#ECEFF2] border border-[#E2E8F0]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'predict' || activeTab === 'feed'}
                onClick={() => setActiveTab('predict')}
                className={`py-2 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  activeTab === 'predict' || activeTab === 'feed'
                    ? 'bg-[#007A5E] text-white shadow-2xs'
                    : 'text-[#5E6C77] hover:text-[#1E252B]'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                Predict
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'chat'}
                onClick={() => setActiveTab('chat')}
                className={`py-2 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  activeTab === 'chat'
                    ? 'bg-[#007A5E] text-white shadow-2xs'
                    : 'text-[#5E6C77] hover:text-[#1E252B]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                Chat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ask'}
                onClick={() => setActiveTab('ask')}
                className={`py-2 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  activeTab === 'ask'
                    ? 'bg-[#007A5E] text-white shadow-2xs'
                    : 'text-[#5E6C77] hover:text-[#1E252B]'
                }`}
              >
                <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                Ask AI
              </button>
            </div>

            <div className={activeTab === 'predict' || activeTab === 'feed' ? 'hidden lg:block' : 'hidden'}>
              <PredictionsPanel
                match={match}
                scoreboard={scoreboard}
                user={user}
                token={token}
                myPredictions={myPredictions}
                leaderboard={leaderboard}
                onPredictionCreated={(p) => setMyPredictions((prev) => [...prev, p])}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            </div>

            {/* Mobile views for predict / chat / ask */}
            <div className={activeTab === 'predict' ? 'block lg:hidden' : 'hidden'}>
              <PredictionsPanel
                match={match}
                scoreboard={scoreboard}
                user={user}
                token={token}
                myPredictions={myPredictions}
                leaderboard={leaderboard}
                onPredictionCreated={(p) => setMyPredictions((prev) => [...prev, p])}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            </div>

            <div className={activeTab === 'chat' ? 'block' : 'hidden'}>
              <ChatPanel
                matchId={MATCH_ID}
                messages={chatMessages}
                user={user}
                token={token}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            </div>

            <div className={activeTab === 'ask' ? 'block' : 'hidden'}>
              <AskMatchPanel matchId={MATCH_ID} />
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile match navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#E2E8F0] bg-white shadow-lg"
      >
        <div role="tablist" className="grid grid-cols-4 h-14">
          {[
            { key: 'feed' as TabKey, label: 'Live', icon: Radio },
            { key: 'predict' as TabKey, label: 'Predict', icon: Trophy },
            { key: 'chat' as TabKey, label: 'Chat', icon: MessageSquare },
            { key: 'ask' as TabKey, label: 'Ask AI', icon: Bot },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
                activeTab === key ? 'text-[#009270]' : 'text-[#5E6C77] hover:text-[#1E252B]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}
