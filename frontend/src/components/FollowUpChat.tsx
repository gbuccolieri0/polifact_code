import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface FollowUpChatProps {
  mode: 'reel' | 'qa';
  contextId: string;
  suggestions: string[];
  className?: string;
}

export const FollowUpChat: React.FC<FollowUpChatProps> = ({
  mode,
  contextId,
  suggestions,
  className = '',
}) => {
  const {
    reelFollowUps,
    qaFollowUps,
    followUpLoading,
    pendingFollowUpQuestion,
    submitFollowUp,
  } = useApp();
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const thread = mode === 'reel' ? reelFollowUps[contextId] || [] : qaFollowUps;

  useEffect(() => {
    if (pendingFollowUpQuestion || thread.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [pendingFollowUpQuestion, thread.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || followUpLoading) return;
    submitFollowUp(mode, contextId, q);
    setInput('');
  };

  return (
    <section id={`followup-${mode}`} className={className}>
      <div className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs">
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="font-serif text-[16px] font-bold text-ink">Continua il discorso</h3>
          <span className="text-[10px] font-medium text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
            {thread.length > 0 ? 'Contesto attivo' : 'Fonti ufficiali'}
          </span>
        </div>
        <p className="text-[11.5px] text-muted mb-3">
          {thread.length > 0
            ? 'Puoi continuare a fare domande sullo stesso argomento (es. "quali sono i costi?").'
            : 'Vuoi un esempio concreto o approfondire un passaggio? Chiedi qui.'}
        </p>

        {thread.length > 0 || pendingFollowUpQuestion ? (
          <div className="space-y-2.5 mb-3">
            {thread.map((msg, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="ml-6 bg-slateInst text-white rounded-2xl rounded-tr-sm px-3 py-2 text-[12px] leading-snug">
                  {msg.q}
                </div>
                <div className="mr-3 bg-paper border border-hairline rounded-2xl rounded-tl-sm px-3 py-2.5 text-[12.5px] text-ink leading-relaxed">
                  <p>{msg.a}</p>
                  <p className="text-[10px] font-medium text-tealInst mt-1.5 pt-1 border-t border-hairline/70">
                    Fonte: {msg.source}
                  </p>
                </div>
              </div>
            ))}

            {pendingFollowUpQuestion && (
              <div className="space-y-1.5 animate-view">
                <div className="ml-6 bg-slateInst text-white rounded-2xl rounded-tr-sm px-3 py-2 text-[12px] leading-snug">
                  {pendingFollowUpQuestion}
                </div>
                <div className="mr-3 bg-paper border border-tealInst/30 rounded-2xl rounded-tl-sm px-3 py-2.5 text-[12px] text-tealInst font-medium flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  Consultazione fonti ufficiali in corso…
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                disabled={followUpLoading}
                onClick={() => submitFollowUp(mode, contextId, s)}
                className="text-left text-[11px] font-medium text-slateInst bg-paper hover:bg-[#1E3A5F]/[0.07] border border-hairline rounded-xl px-2.5 py-1.5 transition disabled:opacity-60"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 bg-paper border border-hairline focus-within:border-slateInst focus-within:bg-white rounded-xl px-2.5 py-1.5 transition"
        >
          <input
            type="text"
            value={input}
            disabled={followUpLoading}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Fai un’altra domanda per continuare..."
            className="w-full bg-transparent text-[12.5px] text-ink placeholder:text-muted/75 focus:outline-none py-1 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={followUpLoading}
            aria-label="Invia domanda"
            className="shrink-0 w-7 h-7 rounded-lg bg-slateInst text-white flex items-center justify-center hover:bg-slateInst/90 transition disabled:opacity-60"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>
        <div ref={bottomRef} />
      </div>
    </section>
  );
};
