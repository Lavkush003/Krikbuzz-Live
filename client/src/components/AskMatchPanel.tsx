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
    <section className="rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#1E252B] flex items-center gap-2">
          <Bot className="w-4 h-4 text-[#009270]" aria-hidden="true" />
          Ask the Match AI
        </h3>
        <span className="text-[11px] font-medium text-[#5E6C77]">Grounded in live match data</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => ask(q)}
            className="text-[11px] rounded-full border border-[#E2E8F0] bg-[#F4F6F8] hover:border-[#009270] hover:text-[#007A5E] px-2.5 py-1 text-[#1E252B] font-medium transition"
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
          className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] px-3 py-2 text-xs text-[#1E252B] placeholder-[#5E6C77] focus:border-[#009270] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          aria-label="Ask the match"
          className="inline-flex items-center justify-center rounded-lg bg-[#009270] hover:bg-[#007A5E] disabled:opacity-50 px-3.5 py-2 text-white font-semibold transition"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-lg border border-[#D32F2F]/30 bg-red-50 px-3 py-2 text-xs text-[#D32F2F] font-medium">
          {error}
        </div>
      )}

      {loading && (
        <div className="text-xs font-medium text-[#009270] animate-pulse">Checking recorded match data...</div>
      )}

      <div className="space-y-2 max-h-[260px] overflow-y-auto">
        {history.length === 0 ? (
          <p className="text-xs text-[#5E6C77] text-center py-4">
            Ask any factual question about this match. Unrecorded questions will be politely declined.
          </p>
        ) : (
          history.map((item) => (
            <div key={item.id} className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] p-3 text-xs space-y-1">
              <div className="font-bold text-[#007A5E]">Q: {item.question}</div>
              <div className="text-[#1E252B] leading-relaxed">{item.answer}</div>
            </div>
          ))
        )}
      </div>
    </section>
  );
};
