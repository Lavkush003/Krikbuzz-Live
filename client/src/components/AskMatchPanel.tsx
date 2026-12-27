import React, { useState } from 'react';
import { Bot, Send } from 'lucide-react';
import { api } from '../api';

interface Props {
  matchId: string;
}

interface QAItem {
  id: string;
  question: string;
  answer: string;
}

const SUGGESTED = [
  'Who is the top scorer?',
  'Who has the most wickets?',
  'What is the current score?',
  'What is the weather at the stadium?',
];

export const AskMatchPanel: React.FC<Props> = ({ matchId }) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QAItem[]>([]);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.askMatch(matchId, trimmed);
      setHistory((prev) => [
        { id: `${Date.now()}`, question: trimmed, answer: res.answer },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Bot className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          Ask the Match AI
        </h3>
        <span className="text-[11px] text-slate-400">Grounded in live match data</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => ask(q)}
            className="text-[11px] rounded-full border border-slate-700 bg-slate-950 hover:border-emerald-500/50 hover:text-emerald-300 px-2.5 py-1 text-slate-300 transition"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex gap-2"
      >
        <label htmlFor="ask-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about scorers, wickets, overs, boundaries..."
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          aria-label="Ask the match"
          className="inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-3.5 py-2 text-slate-950 font-semibold transition"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading && (
        <div className="text-xs text-emerald-300 animate-pulse">Checking recorded match data...</div>
      )}

      <div className="space-y-2 max-h-[260px] overflow-y-auto">
        {history.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">
            Ask any factual question about this match. Unrecorded questions will be politely declined.
          </p>
        ) : (
          history.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5">
              <div className="font-medium text-emerald-300">Q: {item.question}</div>
              <div className="text-slate-200 leading-relaxed">{item.answer}</div>
            </div>
          ))
        )}
      </div>
    </section>
  );
};
