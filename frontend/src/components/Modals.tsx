import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import {
  CUSTOM_TOPICS_CATALOG,
  PRO_COMPARE_OPTIONS,
  TOPUP_PACKS,
  VERDICT_META,
  VERIFICATIONS,
} from '../data/mockData';
import { useApp } from '../context/AppContext';
import { ApiNotFoundError, buildProTopicLive } from '../services/api';
import {
  AppFeedbackModalContent,
  AuthModalContent,
  WaitlistModalContent,
} from './AuthAndFeedbackModals';
import { LegalModalContent, UsageModalContent } from './LegalAndUsageModals';
import { HistoryModalContent } from './HistoryModal';

export const ModalsRoot: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    showToast,
    isPaidPlan,
    isProPlan,
    selectPlan,
    customTopics,
    toggleCustomTopic,
    addProCustomTopic,
    buyTopupPack,
    extraVideoCredits,
    verifications,
  } = useApp();

  const [proTitle, setProTitle] = useState('');
  const [proCompare, setProCompare] = useState(PRO_COMPARE_OPTIONS[0]);
  const [proStatus, setProStatus] = useState<'idle' | 'searching' | 'not_found'>('idle');
  const [proError, setProError] = useState('');

  if (!activeModal) return null;

  const close = () => {
    setProStatus('idle');
    setProError('');
    setActiveModal(null);
  };

  if (activeModal.type === 'usage') {
    return (
      <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
        <div className="flex-1" onClick={close} />
        <div className="animate-sheet bg-white rounded-t-3xl border-t border-hairline p-5 pb-7 max-h-[88%] overflow-y-auto no-scrollbar shadow-2xl">
          <div className="w-10 h-1 bg-hairline rounded-full mx-auto mb-4" />
          <UsageModalContent onClose={close} />
        </div>
      </div>
    );
  }

  if (activeModal.type === 'history') {
    return (
      <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
        <div className="flex-1" onClick={close} />
        <div className="animate-sheet bg-white rounded-t-3xl border-t border-hairline p-5 pb-7 max-h-[90%] overflow-y-auto no-scrollbar shadow-2xl">
          <div className="w-10 h-1 bg-hairline rounded-full mx-auto mb-4" />
          <HistoryModalContent onClose={close} />
        </div>
      </div>
    );
  }

  if (activeModal.type === 'legal') {
    return (
      <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
        <div className="flex-1" onClick={close} />
        <div className="animate-sheet bg-white rounded-t-3xl border-t border-hairline p-5 pb-7 max-h-[90%] overflow-y-auto no-scrollbar shadow-2xl">
          <div className="w-10 h-1 bg-hairline rounded-full mx-auto mb-4" />
          <LegalModalContent initialTab={activeModal.initialTab} onClose={close} />
        </div>
      </div>
    );
  }

  if (activeModal.type === 'auth') {
    return (
      <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
        <div className="flex-1" onClick={close} />
        <div className="animate-sheet bg-white rounded-t-3xl border-t border-hairline p-5 pb-7 max-h-[90%] overflow-y-auto no-scrollbar shadow-2xl">
          <div className="w-10 h-1 bg-hairline rounded-full mx-auto mb-4" />
          <AuthModalContent
            initialMode={activeModal.initialMode}
            reason={activeModal.reason}
            onClose={close}
          />
        </div>
      </div>
    );
  }

  if (activeModal.type === 'feedback') {
    return (
      <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
        <div className="flex-1" onClick={close} />
        <div className="animate-sheet bg-white rounded-t-3xl border-t border-hairline p-5 pb-7 max-h-[90%] overflow-y-auto no-scrollbar shadow-2xl">
          <div className="w-10 h-1 bg-hairline rounded-full mx-auto mb-4" />
          <AppFeedbackModalContent onClose={close} />
        </div>
      </div>
    );
  }

  if (activeModal.type === 'waitlist') {
    return (
      <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
        <div className="flex-1" onClick={close} />
        <div className="animate-sheet bg-white rounded-t-3xl border-t border-hairline p-5 pb-7 max-h-[90%] overflow-y-auto no-scrollbar shadow-2xl">
          <div className="w-10 h-1 bg-hairline rounded-full mx-auto mb-4" />
          <WaitlistModalContent
            planId={activeModal.planId}
            label={activeModal.label}
            price={activeModal.price}
            onClose={close}
          />
        </div>
      </div>
    );
  }

  if (activeModal.type === 'source') {
    const vItem = verifications[activeModal.verificationId] || VERIFICATIONS[activeModal.verificationId];
    const s = vItem?.claims[activeModal.claimIdx]?.source;
    if (!s) return null;
    return (
      <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
        <div className="flex-1" onClick={close} />
        <div className="animate-sheet bg-white rounded-t-3xl border-t border-hairline p-5 pb-7 max-h-[82%] overflow-y-auto no-scrollbar shadow-2xl">
          <div className="w-10 h-1 bg-hairline rounded-full mx-auto mb-4" />
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
                Fonte Ufficiale
              </span>
              <h3 className="font-serif text-[19px] font-bold text-ink mt-1.5">{s.entity}</h3>
            </div>
            <button
              type="button"
              onClick={close}
              className="w-8 h-8 rounded-full bg-paper border border-hairline flex items-center justify-center text-muted"
            >
              ✕
            </button>
          </div>
          <div className="bg-paper rounded-xl border border-hairline p-3.5 space-y-2 mb-4 text-[12px]">
            <div>
              <span className="text-[10px] uppercase font-semibold text-muted block">Documento</span>
              <span className="font-semibold text-ink">{s.doc}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-hairline">
              <span>{s.date}</span>
              <span className="font-mono text-[11px] font-semibold text-slateInst">{s.code}</span>
            </div>
          </div>
          <blockquote className="border-l-2 border-tealInst pl-3 text-[12.5px] text-ink/90 leading-relaxed mb-5">
            «{s.excerpt}»
          </blockquote>
          <div className="space-y-2">
            {s.url && (
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-xl bg-tealInst hover:bg-tealInst/90 text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <span>Apri fonte ufficiale ({s.domain || s.entity})</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                const citation = `${s.entity} — ${s.doc} (${s.date}, ${s.code})${s.url ? ` — ${s.url}` : ''}`;
                void navigator.clipboard?.writeText(citation).catch(() => {});
                close();
                showToast('Citazione ufficiale copiata');
              }}
              className={`w-full py-3 rounded-xl text-[13px] font-semibold transition ${
                s.url
                  ? 'bg-paper border border-hairline text-slateInst hover:bg-hairline/40'
                  : 'bg-slateInst text-white'
              }`}
            >
              Copia citazione
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeModal.type === 'story') {
    const item = verifications[activeModal.verificationId] || VERIFICATIONS[activeModal.verificationId];
    const claim = item?.claims[activeModal.claimIdx];
    if (!item || !claim) return null;
    const vm = VERDICT_META[claim.verdict];

    return (
      <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
        <div className="flex-1" onClick={close} />
        <div className="animate-sheet bg-paper rounded-t-3xl border-t border-hairline p-4 pb-6 max-h-[92%] overflow-y-auto no-scrollbar shadow-2xl">
          <div className="flex items-center justify-between mb-3 px-1">
            <div>
              <h3 className="font-serif text-[17px] font-bold text-ink">Story 9:16</h3>
              <p className="text-[11px] text-muted">Chiara e pronta da condividere</p>
            </div>
            <button
              type="button"
              onClick={close}
              className="w-8 h-8 rounded-full bg-white border border-hairline flex items-center justify-center text-muted"
            >
              ✕
            </button>
          </div>
          <div className="mx-auto w-[258px] aspect-[9/16] bg-[#FAF9F6] rounded-2xl border-2 border-slateInst/20 shadow-lg p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-slateInst" />
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1.5">
                <div className="w-6 h-6 rounded-md border border-hairline overflow-hidden flex items-center justify-center bg-[#FAF9F6] shrink-0">
                  <img
                    src="/icon-192.png?v=3"
                    alt="VotoChiaro"
                    className="w-full h-full object-contain"
                  />
                </div>
                <span className="brand-wordmark font-serif font-bold text-[14.5px]">
                  <span className="text-slateInst">Voto</span>
                  <span className="text-tealInst">Chiaro</span>
                </span>
              </div>
              <span className="text-[9px] font-mono text-muted">{item.date}</span>
            </div>
            <div className="my-auto py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slateInst mb-1.5">
                {item.politicianName}
              </p>
              <blockquote className="font-serif text-[14px] font-semibold text-ink leading-snug mb-2.5">
                {claim.quote}
              </blockquote>
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold ${vm.cls} mb-2.5`}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: vm.dot }} />
                {vm.label}
              </div>
              <div className="bg-white rounded-xl border border-hairline p-2.5 text-[11px] text-ink leading-snug">
                <p className="text-[9px] font-bold uppercase text-tealInst mb-1">Il punto</p>
                <p>{claim.simpleExplanation}</p>
              </div>
            </div>
            <div className="pt-2 border-t border-hairline flex items-center justify-between text-[9px] text-muted">
              <span className="truncate pr-2">
                Fonte: <strong className="text-ink">{claim.source.entity}</strong>
              </span>
              <span className="font-mono text-slateInst">votochiaro.app</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 mt-4">
            <button
              type="button"
              onClick={() => {
                close();
                showToast('Card 9:16 salvata');
              }}
              className="py-2.5 rounded-xl bg-slateInst text-white text-[12.5px] font-semibold"
            >
              Scarica
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                showToast('Pronta da condividere');
              }}
              className="py-2.5 rounded-xl bg-white border border-hairline text-slateInst text-[12.5px] font-semibold"
            >
              Condividi
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeModal.type === 'topup') {
    return (
      <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
        <div className="flex-1" onClick={close} />
        <div className="animate-sheet bg-white rounded-t-3xl border-t border-hairline p-5 pb-7 shadow-2xl">
          <div className="w-10 h-1 bg-hairline rounded-full mx-auto mb-4" />
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
                Livello Cittadino • Senza abbonamento
              </span>
              <h3 className="font-serif text-[19px] font-bold text-ink mt-1.5">Ricarica pacchetto video</h3>
            </div>
            <button
              type="button"
              onClick={close}
              className="w-8 h-8 rounded-full bg-paper border border-hairline flex items-center justify-center text-muted"
            >
              ✕
            </button>
          </div>
          <p className="text-[12px] text-muted mb-4">
            Paga solo quando ti serve, senza rinnovo mensile. Ogni video ricaricato ha{' '}
            <strong className="text-ink">livello Cittadino (fino a 6 minuti di analisi e fino a 10 punti verificati)</strong> e non scade mai.
          </p>
          <div className="grid grid-cols-3 gap-2.5 mb-4">
            {TOPUP_PACKS.map((pk) => (
              <button
                key={pk.id}
                type="button"
                onClick={() => buyTopupPack(pk.videos, pk.price)}
                className={`bg-paper hover:bg-[#1E3A5F]/[0.06] border ${
                  pk.tag === 'Più scelto' ? 'border-tealInst' : 'border-hairline'
                } rounded-xl p-3 text-center transition`}
              >
                <span className="block text-[8.5px] font-bold uppercase text-tealInst mb-1">
                  {pk.tag || '\u00A0'}
                </span>
                <p className="font-mono text-[18px] font-bold text-ink leading-none">{pk.videos}</p>
                <p className="text-[10.5px] text-muted mt-0.5">video</p>
                <p className="mt-2.5 text-[12px] font-bold text-white bg-slateInst rounded-lg py-1.5">
                  {pk.price}
                </p>
              </button>
            ))}
          </div>
          <p className="text-center text-[10.5px] text-muted">
            Saldo attuale: <strong className="font-mono text-ink">{extraVideoCredits} video</strong>
          </p>
        </div>
      </div>
    );
  }

  // Modal Catalogo Sezioni + Builder PRO
  const categories = ['Società & Sicurezza', 'Welfare & Servizi', 'Economia & Territorio'];

  const handleRunProBuilder = (e: React.FormEvent) => {
    e.preventDefault();
    const title = proTitle.trim();
    if (title.length < 3) {
      setProStatus('not_found');
      setProError('Inserisci almeno 3 caratteri (es. "Stipendi medici").');
      return;
    }
    setProStatus('searching');
    setProError('');

    buildProTopicLive(title, proCompare)
      .then((newTopic) => {
        addProCustomTopic(newTopic);
        setProTitle('');
        setProStatus('idle');
      })
      .catch((err) => {
        if (err instanceof ApiNotFoundError) {
          setProStatus('not_found');
          setProError(
            err.message.replace(/^DATA_NOT_AVAILABLE:\s*/i, '') ||
              `Nessuna serie ufficiale trovata per "${title}" su ISTAT, Eurostat o MEF.`
          );
          return;
        }
        // Fallback offline locale se il backend non è raggiungibile
        if (/(calcio|oroscopo|ricette|gossip|meteo|cinema)/i.test(title)) {
          setProStatus('not_found');
          setProError(`Nessuna serie ufficiale trovata per "${title}" su ISTAT, Eurostat o MEF.`);
          return;
        }
        addProCustomTopic({
          id: `pro-${Date.now()}`,
          category: 'Sezione Pro',
          name: title,
          source: 'ISTAT • Eurostat • MEF',
          desc: `Confronto: ${proCompare}`,
          simpleText: `Dossier personalizzato per «${title}» con confronto su: ${proCompare}. Premi Aggiorna per caricare le ultime leggi e serie ufficiali.`,
          metrics: [
            { label: 'Base confronto', value: proCompare.split(' ').slice(0, 2).join(' '), delta: 'Attivo' },
          ],
          highlight: `Sezione Pro con confronto automatico su: ${proCompare}.`,
          keyQuestions: [
            `Quali sono i dati ufficiali più recenti su ${title} in Italia?`,
            `Come si posiziona l’Italia su ${title} rispetto a ${proCompare}?`,
          ],
        });
        setProTitle('');
        setProStatus('idle');
      });
  };

  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end bg-ink/45 backdrop-blur-[1.5px]">
      <div className="flex-1" onClick={close} />
      <div className="animate-sheet bg-white rounded-t-3xl border-t border-hairline p-5 pb-7 max-h-[88%] overflow-y-auto no-scrollbar shadow-2xl">
        <div className="w-10 h-1 bg-hairline rounded-full mx-auto mb-4" />
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
              Catalogo & Builder Sezioni
            </span>
            <h3 className="font-serif text-[19px] font-bold text-ink mt-1.5">Personalizza la tua Home</h3>
          </div>
          <button
            type="button"
            onClick={close}
            className="w-8 h-8 rounded-full bg-paper border border-hairline flex items-center justify-center text-muted"
          >
            ✕
          </button>
        </div>

        {!isPaidPlan && (
          <div className="bg-paper rounded-2xl border border-tealInst/30 p-3.5 mb-4">
            <p className="text-[12px] font-semibold text-ink mb-1">Sblocca le sezioni personalizzate</p>
            <p className="text-[11px] text-muted mb-2.5">
              Prova il catalogo completo (<strong>Cittadino</strong>) o il Builder su misura con confronto DB (
              <strong>Pro</strong>).
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => selectPlan('cittadino')}
                className="py-2 rounded-xl bg-tealInst text-white text-[11.5px] font-semibold"
              >
                Piano Cittadino
              </button>
              <button
                type="button"
                onClick={() => selectPlan('pro')}
                className="py-2 rounded-xl bg-slateInst text-white text-[11.5px] font-semibold"
              >
                Piano Pro
              </button>
            </div>
          </div>
        )}

        <div className={`space-y-4 mb-5 ${!isPaidPlan ? 'opacity-60 pointer-events-none' : ''}`}>
          {categories.map((cat) => {
            const items = Object.values(CUSTOM_TOPICS_CATALOG).filter((t) => t.category === cat);
            return (
              <div key={cat}>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-slateInst mb-2">{cat}</p>
                <div className="space-y-2">
                  {items.map((t) => {
                    const selected = customTopics.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleCustomTopic(t.id)}
                        className={`w-full text-left rounded-xl border ${
                          selected ? 'border-tealInst bg-[#0F766E]/[0.05]' : 'border-hairline bg-white'
                        } p-3 flex items-start justify-between gap-2.5 transition`}
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-bold text-ink">{t.name}</p>
                          <p className="text-[11px] text-muted mt-0.5">{t.desc}</p>
                          <p className="text-[9.5px] font-medium text-tealInst mt-1">Fonti: {t.source}</p>
                        </div>
                        <span
                          className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                            selected ? 'bg-tealInst text-white' : 'bg-paper border border-hairline text-muted'
                          }`}
                        >
                          {selected ? '✓' : '+'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Builder PRO */}
        <div className="pt-4 border-t border-hairline">
          <div className="flex items-center justify-between mb-1.5">
            <h4 className="font-serif text-[16.5px] font-bold text-ink">Crea la tua sezione (Builder Pro)</h4>
            <span
              className={`text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-full ${
                isProPlan ? 'bg-slateInst text-white' : 'bg-paper border border-hairline text-slateInst'
              }`}
            >
              Solo Pro
            </span>
          </div>
          <p className="text-[11.5px] text-muted mb-3">
            Scegli titolo e base di confronto: verifichiamo se i dati esistono nei DB ufficiali.
          </p>

          {!isProPlan ? (
            <button
              type="button"
              onClick={() => selectPlan('pro')}
              className="w-full py-2.5 rounded-xl bg-slateInst text-white text-[12px] font-semibold"
            >
              Richiedi Piano Pro (Beta)
            </button>
          ) : (
            <form
              onSubmit={handleRunProBuilder}
              className="bg-paper rounded-2xl border border-hairline p-3.5 space-y-3"
            >
              <div>
                <label className="block text-[10px] font-bold uppercase text-muted mb-1">
                  1. Titolo sezione
                </label>
                <input
                  type="text"
                  value={proTitle}
                  onChange={(e) => setProTitle(e.target.value)}
                  placeholder="Es. Stipendi medici, Affitti studenti..."
                  className="w-full bg-white border border-hairline rounded-xl px-3 py-2 text-[12.5px] text-ink focus:outline-none focus:border-slateInst"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-muted mb-1.5">
                  2. Confronta i dati con:
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {PRO_COMPARE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setProCompare(opt)}
                      className={`text-left text-[11px] font-medium px-2.5 py-2 rounded-xl border transition ${
                        proCompare === opt
                          ? 'bg-slateInst text-white border-slateInst'
                          : 'bg-white text-ink border-hairline'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
              {proStatus === 'searching' && (
                <p className="text-[11.5px] text-tealInst font-medium">
                  Verifica serie storiche su ISTAT, Eurostat e MEF…
                </p>
              )}
              {proStatus === 'not_found' && (
                <p className="rounded-xl bg-[#FEE2E2]/70 p-2.5 text-[11.5px] text-[#991B1B]">
                  <strong>Non disponibile nel DB:</strong> {proError}
                </p>
              )}
              <button
                type="submit"
                disabled={proStatus === 'searching'}
                className="w-full py-2.5 rounded-xl bg-tealInst text-white text-[12.5px] font-semibold disabled:opacity-50"
              >
                Verifica nel DB e crea
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
