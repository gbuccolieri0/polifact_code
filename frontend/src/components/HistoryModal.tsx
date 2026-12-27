import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  History,
  Loader2,
  MessageCircle,
  Play,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

function formatRelativeItalianDate(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const now = new Date();
  const diffMs = now.getTime() - dt.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 2) return 'Adesso';
  if (diffMin < 60) return `${diffMin} min fa`;

  const sameDay =
    dt.getDate() === now.getDate() &&
    dt.getMonth() === now.getMonth() &&
    dt.getFullYear() === now.getFullYear();
  if (sameDay) {
    return `Oggi · ${dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    dt.getDate() === yesterday.getDate() &&
    dt.getMonth() === yesterday.getMonth() &&
    dt.getFullYear() === yesterday.getFullYear()
  ) {
    return 'Ieri';
  }

  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays < 7) return `${diffDays} giorni fa`;

  return dt.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });
}

export const HistoryModalContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const {
    isAuthenticated,
    qaHistory,
    qaHistoryLoading,
    refreshQaHistory,
    openHistoryThread,
    deleteHistoryThread,
    clearAllHistory,
    openAuthModal,
  } = useApp();

  const [filter, setFilter] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      void refreshQaHistory();
    }
  }, [isAuthenticated]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return qaHistory;
    return qaHistory.filter((item) => {
      if (item.question.toLowerCase().includes(q)) return true;
      return (item.followUps || []).some(
        (m) => m.q.toLowerCase().includes(q) || m.a.toLowerCase().includes(q)
      );
    });
  }, [qaHistory, filter]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slateInst bg-slateInst/10 px-2 py-0.5 rounded-full">
            <History className="w-3 h-3" />
            Cronologia
          </span>
          <h3 className="font-serif text-[20px] font-bold text-ink mt-1.5">
            Le tue domande & chat
          </h3>
          <p className="text-[11.5px] text-muted mt-0.5">
            Riapri una risposta passata per rileggerla o continuare il discorso.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full bg-paper border border-hairline flex items-center justify-center text-muted shrink-0"
        >
          ✕
        </button>
      </div>

      {!isAuthenticated && (
        <div className="rounded-xl bg-paper border border-hairline px-3 py-2.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-muted leading-snug">
            Salvata su questo dispositivo. Accedi gratis per ritrovarla anche da telefono o PC.
          </span>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="shrink-0 font-semibold text-tealInst hover:underline"
          >
            Accedi
          </button>
        </div>
      )}

      {qaHistory.length >= 4 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Cerca nelle tue domande..."
            className="w-full bg-paper border border-hairline focus:border-slateInst rounded-xl pl-8 pr-3 py-2 text-[12px] text-ink focus:outline-none"
          />
        </div>
      )}

      {qaHistoryLoading && qaHistory.length === 0 ? (
        <div className="py-8 flex items-center justify-center gap-2 text-[12px] text-muted">
          <Loader2 className="w-4 h-4 animate-spin text-slateInst" />
          Caricamento cronologia…
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-paper rounded-2xl border border-hairline p-5 text-center space-y-1.5">
          <p className="font-serif text-[15px] font-semibold text-ink">
            {filter.trim() ? 'Nessuna domanda trovata' : 'Nessuna conversazione salvata'}
          </p>
          <p className="text-[11.5px] text-muted leading-relaxed">
            {filter.trim()
              ? 'Prova con un’altra parola chiave.'
              : 'Ogni domanda fatta dalla barra in Home e ogni approfondimento di «Continua il discorso» apparirà qui automaticamente.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => {
            const followCount = item.followUps?.length || 0;
            const totalTurns = (item.mode === 'qa' ? 1 : 0) + followCount;
            const lastFollowUp = followCount > 0 ? item.followUps[followCount - 1] : null;
            return (
              <div
                key={item.id}
                onClick={() => openHistoryThread(item)}
                className="group bg-white hover:bg-paper/80 rounded-xl border border-hairline hover:border-slateInst/45 p-3 cursor-pointer transition shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span
                        className={`inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          item.mode === 'reel'
                            ? 'bg-slateInst/10 text-slateInst'
                            : 'bg-tealInst/10 text-tealInst'
                        }`}
                      >
                        {item.mode === 'reel' ? (
                          <Play className="w-2.5 h-2.5 fill-slateInst" />
                        ) : (
                          <MessageCircle className="w-2.5 h-2.5" />
                        )}
                        {item.mode === 'reel' ? 'Chat su Reel' : 'Domanda'}
                      </span>
                      <span className="text-[10px] text-muted">
                        {formatRelativeItalianDate(item.updatedAt || item.createdAt)}
                      </span>
                    </div>

                    <p className="font-serif text-[13.5px] font-semibold text-ink leading-snug line-clamp-2">
                      {item.question}
                    </p>

                    {lastFollowUp && (
                      <p className="text-[11px] text-muted mt-1 truncate">
                        Ultimo: «{lastFollowUp.q}»
                      </p>
                    )}

                    <div className="mt-1.5 flex items-center gap-2 text-[10.5px]">
                      <span className="font-medium text-tealInst">
                        {totalTurns === 1 ? '1 risposta' : `${totalTurns} messaggi`} • Riprendi
                      </span>
                      <ChevronRight className="w-3 h-3 text-tealInst" />
                    </div>
                  </div>

                  <button
                    type="button"
                    title="Elimina dalla cronologia"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteHistoryThread(item.id);
                    }}
                    className="p-1.5 rounded-lg text-muted/70 hover:text-red-600 hover:bg-red-50 transition shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {qaHistory.length > 0 && (
        <div className="pt-2 border-t border-hairline">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="w-full py-2 rounded-xl text-[11.5px] font-medium text-muted hover:text-red-600 hover:bg-red-50/60 transition"
            >
              Svuota tutta la cronologia
            </button>
          ) : (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-red-900">
                Eliminare tutte le {qaHistory.length} conversazioni?
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-hairline text-[11px] font-semibold text-ink"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    void clearAllHistory();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold"
                >
                  Svuota
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
