import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ExternalLink, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface FollowUpChatProps {
  mode: 'reel' | 'qa';
  contextId: string;
  suggestions?: string[];
  className?: string;
}

export const FollowUpChat: React.FC<FollowUpChatProps> = ({
  mode,
  contextId,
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
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="font-serif text-[15.5px] font-bold text-ink">Continua il discorso</h3>
          {thread.length > 0 && (
            <span className="text-[10px] font-medium text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
              Contesto attivo
            </span>
          )}
        </div>

        {(thread.length > 0 || pendingFollowUpQuestion) && (
          <div className="space-y-2.5 mb-3">
            {thread.map((msg, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="ml-6 bg-slateInst text-white rounded-2xl rounded-tr-sm px-3 py-2 text-[12px] leading-snug">
                  {msg.q}
                </div>
                <div className="mr-3 bg-paper border border-hairline rounded-2xl rounded-tl-sm px-3 py-2.5 text-[12.5px] text-ink leading-relaxed">
                  <p>{msg.a}</p>
                  <div className="mt-1.5 pt-1.5 border-t border-hairline/70 space-y-1">
                    <p className="text-[10px] font-medium text-tealInst">Fonte: {msg.source}</p>
                    {msg.sourceLinks && msg.sourceLinks.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {msg.sourceLinks.map((lnk) => (
                          <a
                            key={lnk.url}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-slateInst bg-white hover:bg-slateInst/10 border border-hairline px-2 py-0.5 rounded-full transition max-w-full"
                          >
                            <span className="truncate max-w-[165px]">
                              {lnk.domain || lnk.title}
                            </span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0 text-tealInst" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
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
            placeholder={
              thread.length > 0
                ? 'Chiedi un altro dettaglio (costi, date, norme)...'
                : 'Scrivi una domanda su questo argomento...'
            }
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
