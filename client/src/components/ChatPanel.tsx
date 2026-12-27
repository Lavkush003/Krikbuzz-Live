import React, { useEffect, useRef, useState } from 'react';
import { Send, ShieldAlert, MessageSquare } from 'lucide-react';
import { api } from '../api';
import { ChatMessage, User } from '../types';

interface Props {
  matchId: string;
  messages: ChatMessage[];
  user: User | null;
  token: string | null;
  onRequireAuth: () => void;
}

export const ChatPanel: React.FC<Props> = ({ matchId, messages, user, token, onRequireAuth }) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !token) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setError(null);
    setSending(true);
    try {
      await api.postChat(matchId, trimmed, token);
      setText('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70 flex flex-col h-[460px]">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          Live Fan Chat
        </h3>
        <span className="text-[11px] text-slate-400">AI Moderated · 5 msg / 10s</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2" aria-live="polite">
        {messages.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-10">
            No messages yet. Start cheering for your team!
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-lg bg-slate-950/70 border border-slate-800/80 px-3 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="font-semibold text-emerald-300">
                  {m.userName}
                  {m.userRole === 'admin' && (
                    <span className="ml-1.5 px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                      MOD
                    </span>
                  )}
                </span>
                <span className="text-[10px] text-slate-500">
                  {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="text-slate-200 break-words">{m.text}</p>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="mx-3 mb-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="p-3 border-t border-slate-800 flex gap-2">
        <label htmlFor="chat-input" className="sr-only">
          Chat message
        </label>
        <input
          id="chat-input"
          type="text"
          maxLength={400}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'Say something nice...' : 'Log in to join fan chat...'}
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          aria-label="Send chat message"
          className="inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-3.5 py-2 text-slate-950 font-semibold transition"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
};
