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
    <section className="rounded-lg border border-[#E2E8F0] bg-white shadow-sm flex flex-col h-[460px]">
      <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#ECEFF2]/60 flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#1E252B] flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#009270]" aria-hidden="true" />
          Live Fan Chat
        </h3>
        <span className="text-[11px] font-medium text-[#5E6C77]">AI Moderated · 5 msg / 10s</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-[#F4F6F8]/60" aria-live="polite">
        {messages.length === 0 ? (
          <div className="text-xs text-[#5E6C77] text-center py-10">
            No messages yet. Start cheering for your team!
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-lg bg-white border border-[#E2E8F0] px-3 py-2 text-xs shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="font-bold text-[#007A5E]">
                  {m.userName}
                  {m.userRole === 'admin' && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#1976D2] text-white text-[10px] font-semibold">
                      MOD
                    </span>
                  )}
                </span>
                <span className="text-[10px] text-[#5E6C77]">
                  {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="text-[#1E252B] break-words">{m.text}</p>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="mx-3 mt-2 rounded-lg border border-[#D32F2F]/30 bg-red-50 px-3 py-2 text-xs text-[#D32F2F] font-medium flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 text-[#D32F2F] shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="p-3 border-t border-[#E2E8F0] bg-white flex gap-2">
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
          className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] px-3 py-2 text-xs text-[#1E252B] placeholder-[#5E6C77] focus:border-[#009270] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          aria-label="Send chat message"
          className="inline-flex items-center justify-center rounded-lg bg-[#009270] hover:bg-[#007A5E] disabled:opacity-50 px-3.5 py-2 text-white font-semibold transition"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
};
