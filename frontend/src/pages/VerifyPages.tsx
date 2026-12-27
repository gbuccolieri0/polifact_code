import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  ExternalLink,
  FileDown,
  FileText,
  History,
  Info,
  Loader2,
  Lock,
  MessageCircle,
  Play,
  Scale,
  Sparkles,
} from 'lucide-react';
import {
  POLITICIANS,
  VERDICT_META,
  VERIFICATIONS,
} from '../data/mockData';
import { useApp } from '../context/AppContext';
import { enrichPoliticianVotesLive, fetchPoliticianDetailLive } from '../services/api';
import { exportQaPdf, exportVerificationPdf } from '../utils/exportPdf';
import type { VoteVsWord } from '../types/polifact';
import { GlossaryTerm, ProfileAvatarButton, ReadingModeSwitch } from '../components/CommonUI';
import { FollowUpChat } from '../components/FollowUpChat';
import { AiFeedbackBar } from '../components/AiFeedbackBar';

export const VerifyHomePage: React.FC = () => {
  const {
    searchInput,
    setSearchInput,
    submitUniversalInput,
    openRealSampleReel,
    limitWarningVisible,
    limitWarningMessage,
    setLimitWarningVisible,
    openProfilePage,
    setActiveModal,
    isPaidPlan,
    isSimple,
    setReadingMode,
    topicsCatalog,
    customTopics,
    customUserCreatedTopics,
    activeHomeTopic,
    setActiveHomeTopic,
    openTopicDossier,
    openVerification,
    openPolitician,
    switchTab,
    verifications,
    qaHistory,
    showToast,
  } = useApp();

  const searchInputRef = useRef<HTMLInputElement>(null);

  const handlePasteFromClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        searchInputRef.current?.focus();
        showToast('Tocca il campo e scegli Incolla');
        return;
      }
      const clip = (await navigator.clipboard.readText()).trim();
      if (!clip) {
        showToast('Nessun testo negli appunti');
        return;
      }
      setSearchInput(clip);
      searchInputRef.current?.focus();
      showToast('Incollato! Tocca Verifica');
    } catch {
      searchInputRef.current?.focus();
      showToast('Tocca il campo e scegli Incolla');
    }
  };

  const feedItems = Object.values(verifications);
  const allTopics = { ...topicsCatalog, ...customUserCreatedTopics };
  const activeTopicsList = isPaidPlan
    ? customTopics.map((id) => allTopics[id]).filter(Boolean)
    : [];
  const selectedTopic = activeHomeTopic !== 'tutti' ? allTopics[activeHomeTopic] : null;

  const homeVotesSpotlight = [
    { pol: POLITICIANS.meloni, vote: POLITICIANS.meloni.votesVsWords[0] },
    { pol: POLITICIANS.conte, vote: POLITICIANS.conte.votesVsWords[0] },
    { pol: POLITICIANS.salvini, vote: POLITICIANS.salvini.votesVsWords[0] },
    { pol: POLITICIANS.schlein, vote: POLITICIANS.schlein.votesVsWords[0] },
  ].filter((x) => x.pol && x.vote);

  const handleTrySampleReel = () => {
    openRealSampleReel();
  };

  const handleTrySampleQuestion = () => {
    const q = 'Cosa è successo nell’anno di Conte?';
    setSearchInput(q);
    submitUniversalInput(q);
  };

  return (
    <div className="animate-view px-4 pt-4 pb-6">
      {/* Header essenziale */}
      <header className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl border border-hairline bg-[#FAF9F6] shadow-xs overflow-hidden flex items-center justify-center shrink-0">
            <img
              src="/icon-192.png?v=3"
              alt="VotoChiaro logo"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="brand-wordmark font-serif text-[22px] font-bold tracking-tight">
            <span className="text-slateInst">Voto</span>
            <span className="text-tealInst">Chiaro</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveModal({ type: 'history' })}
            aria-label="Cronologia domande e chat"
            title="Le tue domande e chat"
            className="relative w-9 h-9 rounded-full bg-white border border-hairline hover:border-slateInst/40 flex items-center justify-center text-slateInst shadow-xs transition shrink-0"
          >
            <History className="w-4 h-4" />
            {qaHistory.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-tealInst ring-2 ring-white" />
            )}
          </button>
          <ProfileAvatarButton />
        </div>
      </header>

      {/* PUNTO 1 — Hero immediato + Barra unica pulita + 2 esempi pronti */}
      <section className="mb-6">
        <h1 className="font-serif text-[25px] font-bold text-ink leading-[1.18] tracking-tight mb-2">
          Hai visto un video politico?
          <br />
          <span className="text-slateInst">Scopri se è vero.</span>
        </h1>
        <p className="text-[12.5px] text-muted mb-4">
          Dati ufficiali (ISTAT, INPS, MEF e leggi) spiegati in 30 secondi.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitUniversalInput();
          }}
        >
          <div className="flex items-center gap-1.5 bg-white border border-hairline focus-within:border-slateInst rounded-2xl p-2 pl-3.5 shadow-[0_3px_14px_rgba(17,24,39,0.06)] transition">
            <input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Incolla link Reel o fai una domanda..."
              className="w-full min-w-0 bg-transparent text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none py-1.5"
            />
            {!searchInput.trim() && (
              <button
                type="button"
                onClick={() => void handlePasteFromClipboard()}
                title="Incolla link dagli appunti"
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-paper hover:bg-hairline/50 border border-hairline text-[11.5px] font-semibold text-slateInst transition"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-tealInst" />
                <span>Incolla</span>
              </button>
            )}
            <button
              type="submit"
              className="shrink-0 inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-slateInst text-white text-[12.5px] font-semibold hover:bg-slateInst/90 transition"
            >
              Verifica
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>

        {/* 2 esempi cliccabili per capire l'app in 1 tap */}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleTrySampleReel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-hairline hover:border-slateInst/40 text-[11.5px] font-medium text-slateInst shadow-2xs transition"
          >
            <Play className="w-3 h-3 fill-slateInst text-slateInst" />
            Prova su un Reel vero
          </button>
          <button
            type="button"
            onClick={handleTrySampleQuestion}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-hairline hover:border-tealInst/40 text-[11.5px] font-medium text-tealInst shadow-2xs transition"
          >
            <MessageCircle className="w-3 h-3" />
            Cos’ha fatto il governo Conte?
          </button>
        </div>

        {limitWarningVisible && (
          <div className="animate-view mt-3 rounded-xl bg-[#FEF3C7]/70 border border-amber-300/80 p-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-[12px] font-semibold text-amber-950">
                  Hai raggiunto la tua quota per questo periodo
                </p>
                <p className="text-[11px] text-amber-900/90 mt-0.5 leading-snug">
                  {limitWarningMessage ||
                    'Si rinnova automaticamente (l’archivio Politici e Governi resta sempre aperto), oppure sblocca più capacità con una ricarica video o un piano.'}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal({ type: 'topup' })}
                    className="px-2.5 py-1 rounded-lg bg-tealInst text-white text-[11px] font-semibold"
                  >
                    Ricarica video
                  </button>
                  <button
                    type="button"
                    onClick={openProfilePage}
                    className="px-2.5 py-1 rounded-lg bg-slateInst text-white text-[11px] font-semibold"
                  >
                    Vedi Piani
                  </button>
                  <button
                    type="button"
                    onClick={() => setLimitWarningVisible(false)}
                    className="px-2 py-1 text-[11px] font-medium text-amber-900"
                  >
                    Chiudi
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* PUNTO 4 — Come funziona in 3 micro-step */}
      <section className="mb-6">
        <div className="grid grid-cols-3 gap-2">
          {[
            { n: '1', title: 'Incolla o chiedi', sub: 'Un Reel o un dubbio' },
            { n: '2', title: 'Controlliamo', sub: 'ISTAT, INPS e leggi' },
            { n: '3', title: 'Capisci subito', sub: 'Sintesi in 30 sec' },
          ].map((st) => (
            <div
              key={st.n}
              className="bg-white/75 rounded-xl border border-hairline/80 p-2.5 text-center"
            >
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-paper border border-hairline font-mono text-[10px] font-bold text-slateInst mb-1">
                {st.n}
              </span>
              <p className="text-[11px] font-semibold text-ink leading-tight">{st.title}</p>
              <p className="text-[10px] text-muted leading-tight mt-0.5">{st.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* BLOCCO IN EVIDENZA: Parole vs. Voti in Aula (il differenziatore di VotoChiaro) */}
      {homeVotesSpotlight.length > 0 && (
        <section className="mb-6">
          <div className="flex items-baseline justify-between mb-2.5">
            <div>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-tealInst">
                <Scale className="w-3 h-3" />
                Detto vs. Votato
              </span>
              <h2 className="font-serif text-[18px] font-semibold text-ink leading-tight">
                Parole vs. Voti in Aula
              </h2>
            </div>
            <button
              type="button"
              onClick={() => switchTab('politici', true)}
              className="text-[11.5px] font-semibold text-slateInst hover:underline shrink-0"
            >
              Tutti i politici →
            </button>
          </div>

          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 snap-x snap-mandatory">
            {homeVotesSpotlight.map(({ pol, vote }) => (
              <article
                key={`${pol.id}-${vote.topic}`}
                onClick={() => openPolitician(pol.id, 'voti')}
                className="snap-start shrink-0 w-[285px] bg-white rounded-2xl border border-hairline hover:border-slateInst/45 p-3.5 shadow-xs cursor-pointer transition flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-ink truncate">{pol.name}</p>
                      <p className="text-[10px] text-muted truncate">{vote.topic}</p>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        vote.alignment === 'Coerente' ? 'badge-confermato' : 'badge-impreciso'
                      }`}
                    >
                      {vote.alignment}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="bg-paper rounded-xl px-2.5 py-2 border border-hairline/80">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-muted mb-0.5">
                        Ha detto ({vote.saidDate.split('(')[0].trim()})
                      </p>
                      <p className="font-serif text-[11.5px] text-ink italic leading-snug line-clamp-2">
                        {vote.saidQuote}
                      </p>
                    </div>
                    <div className="bg-[#1E3A5F]/[0.05] rounded-xl px-2.5 py-2 border border-slateInst/15">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-slateInst mb-0.5">
                        Ha votato in Aula
                      </p>
                      <p className="text-[11.5px] font-semibold text-ink leading-snug line-clamp-2">
                        {vote.voteSimple}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] pt-1 border-t border-hairline/70">
                  <span className="font-mono text-muted truncate max-w-[180px]">
                    {vote.voteAct}
                  </span>
                  <span className="font-semibold text-slateInst shrink-0">Approfondisci →</span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Sezioni Tematiche Personalizzate (mantenute con lucchetti come richiesto) */}
      <section className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Le tue sezioni
            </span>
            {!isPaidPlan && (
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-1.5 py-0.5 rounded">
                Cittadino / Pro
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveModal({ type: 'topics' })}
            className="text-[11.5px] font-semibold text-slateInst hover:underline"
          >
            + Personalizza
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setActiveHomeTopic('tutti')}
            className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-semibold border transition ${
              activeHomeTopic === 'tutti'
                ? 'bg-slateInst text-white border-slateInst'
                : 'bg-white text-muted border-hairline'
            }`}
          >
            In evidenza
          </button>

          {isPaidPlan ? (
            activeTopicsList.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveHomeTopic(t.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-semibold border transition ${
                  activeHomeTopic === t.id
                    ? 'bg-tealInst text-white border-tealInst'
                    : 'bg-white text-ink border-hairline'
                }`}
              >
                {t.name}
              </button>
            ))
          ) : (
            <>
              {['Immigrazione', 'Manifestazioni'].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setActiveModal({ type: 'topics' })}
                  className="shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-medium border border-dashed border-slateInst/35 bg-white/70 text-slateInst flex items-center gap-1"
                >
                  <Lock className="w-3 h-3" />
                  {label}
                </button>
              ))}
            </>
          )}
        </div>

        {isPaidPlan && selectedTopic && (
          <div className="animate-view mt-3 bg-white rounded-2xl border border-tealInst/30 p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-tealInst">
                  Dossier • {selectedTopic.category}
                </span>
                <h3 className="font-serif text-[17.5px] font-bold text-ink leading-tight mt-0.5">
                  {selectedTopic.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadingMode(isSimple ? 'tech' : 'simple')}
                className="text-[10.5px] font-semibold text-slateInst bg-paper border border-hairline px-2 py-1 rounded-lg shrink-0"
              >
                {isSimple ? 'Mostra numeri' : 'In sintesi'}
              </button>
            </div>

            {isSimple ? (
              <p className="text-[12.5px] text-ink/90 leading-relaxed">
                {selectedTopic.simpleText}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {selectedTopic.metrics.slice(0, 2).map((m) => (
                  <div key={m.label} className="bg-paper rounded-xl border border-hairline p-2.5">
                    <p className="text-[10px] text-muted truncate">{m.label}</p>
                    <p className="font-mono text-[15px] font-bold text-slateInst num-tabular mt-0.5">
                      {m.value}
                    </p>
                    <p className="text-[10px] text-tealInst font-medium mt-0.5 truncate">
                      {m.delta}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {selectedTopic.latestLaws && selectedTopic.latestLaws[0] && (
              <div className="bg-paper rounded-xl border border-hairline/80 px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[9.5px] font-bold uppercase tracking-wider text-slateInst">
                    In evidenza in Parlamento
                  </p>
                  <p className="text-[12px] font-semibold text-ink truncate">
                    {selectedTopic.latestLaws[0].title}
                  </p>
                </div>
                <span className="text-[9.5px] font-semibold text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full shrink-0">
                  {selectedTopic.latestLaws[0].status || 'Attivo'}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => openTopicDossier(selectedTopic.id)}
              className="w-full py-2.5 px-3.5 rounded-xl bg-slateInst text-white text-[12px] font-semibold flex items-center justify-center gap-1.5"
            >
              Apri dossier completo (dati, leggi, governi e domande)
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* PUNTO 3 — Feed "Più verificati oggi" ultra-pulito (3 elementi per card) */}
      <section>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="font-serif text-[18px] font-semibold text-ink">Più verificati oggi</h2>
          <span className="text-[11px] text-muted">Tocca per leggere</span>
        </div>
        <div className="space-y-2.5">
          {feedItems.map((item) => {
            const vm = VERDICT_META[item.headlineVerdict];
            return (
              <article
                key={item.id}
                onClick={() => openVerification(item.id, false)}
                className="bg-white rounded-2xl border border-hairline px-4 py-3.5 flex items-center justify-between gap-3 hover:border-slateInst/40 active:scale-[0.99] transition cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[11.5px] font-semibold text-slateInst mb-0.5">
                    {item.politicianName}
                  </p>
                  <h3 className="font-serif text-[15.5px] font-semibold text-ink leading-snug mb-2">
                    {item.headlineQuestion}
                  </h3>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${vm.cls}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: vm.dot }} />
                      {vm.label}
                    </span>
                    <span className="text-[10.5px] text-muted">{item.claims.length} frasi</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-muted shrink-0" />
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export const VerifyLoadingPage: React.FC = () => {
  const { verifyStep, verifyStepLabel, verifyError, verifyOffTopic, switchTab, setSearchInput } = useApp();
  const [simStep, setSimStep] = useState(0);
  const steps = [
    'Acquisizione audio e frame chiave del video',
    'Riconoscimento di chi parla e trascrizione',
    'Controllo delle frasi sui documenti ufficiali',
    'Preparazione della sintesi chiara con fonti',
  ];

  const isLive = verifyStep > 0 || Boolean(verifyError) || Boolean(verifyOffTopic);
  const activeStep = isLive ? verifyStep : simStep;

  useEffect(() => {
    if (isLive) return;
    const timers = steps.map((_, idx) =>
      window.setTimeout(() => setSimStep(idx + 1), 420 * (idx + 1))
    );
    return () => timers.forEach(clearTimeout);
  }, [isLive]);

  if (verifyOffTopic) {
    return (
      <div className="animate-view px-5 pt-12 pb-8 flex flex-col justify-center min-h-[75%]">
        <div className="bg-white rounded-2xl border border-slateInst/25 p-5 shadow-sm space-y-3.5">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slateInst/10 text-slateInst flex items-center justify-center shrink-0 mt-0.5">
              <Info className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slateInst">
                Contenuto fuori tema
              </span>
              <h2 className="font-serif text-[17.5px] font-semibold text-ink leading-snug mt-0.5">
                Questo video non riguarda politica o dati civici
              </h2>
              <p className="text-[12.5px] text-muted mt-1.5 leading-relaxed">
                {verifyOffTopic.reason}
              </p>
            </div>
          </div>

          {verifyOffTopic.creditRefunded && (
            <div className="rounded-xl bg-tealInst/10 border border-tealInst/25 px-3 py-2 text-[11.5px] text-tealInst font-medium flex items-start gap-2">
              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                {verifyOffTopic.refundNote ||
                  'Il credito utilizzato per questa verifica è stato restituito automaticamente.'}
              </span>
            </div>
          )}

          <p className="text-[11px] text-muted bg-paper rounded-xl border border-hairline px-3 py-2 leading-relaxed">
            VotoChiaro verifica dichiarazioni su leggi, economia, pensioni (INPS), lavoro, sanità,
            immigrazione, istituzioni italiane ed europee.
          </p>

          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              switchTab('verifica', true);
            }}
            className="w-full py-2.5 rounded-xl bg-slateInst text-white text-[12.5px] font-semibold"
          >
            Torna alla Home e prova un altro link
          </button>
        </div>
      </div>
    );
  }

  if (verifyError) {
    return (
      <div className="animate-view px-5 pt-12 pb-8 flex flex-col justify-center min-h-[75%]">
        <div className="bg-white rounded-2xl border border-amber-300/80 p-5 shadow-sm space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-serif text-[17px] font-semibold text-ink">
                Video non analizzabile automaticamente
              </h2>
              <p className="text-[12.5px] text-muted mt-1 leading-relaxed">{verifyError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => switchTab('verifica', true)}
            className="w-full py-2.5 rounded-xl bg-slateInst text-white text-[12.5px] font-semibold"
          >
            Torna alla Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-view px-5 pt-12 pb-8 flex flex-col justify-center min-h-[75%]">
      <div className="bg-white rounded-2xl border border-hairline p-5 shadow-sm">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-full bg-slateInst/10 flex items-center justify-center">
            <span className="w-2.5 h-2.5 rounded-full bg-slateInst pulse-dot" />
          </div>
          <div>
            <h2 className="font-serif text-[17px] font-semibold text-ink">Verifica in corso…</h2>
            <p className="text-[11px] text-muted">
              {verifyStepLabel || 'Confronto con ISTAT, MEF e Normattiva'}
            </p>
          </div>
        </div>
        <div className="w-full h-1.5 bg-hairline rounded-full overflow-hidden mb-5">
          <div
            className="h-full bg-tealInst transition-all duration-300 rounded-full"
            style={{ width: `${Math.max(12, activeStep * 25)}%` }}
          />
        </div>
        <div className="space-y-3">
          {steps.map((s, idx) => {
            const done = activeStep > idx;
            return (
              <div
                key={s}
                className={`flex items-center gap-3 transition-opacity duration-300 ${
                  done ? 'opacity-100' : 'opacity-40'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-paper border border-hairline flex items-center justify-center shrink-0 text-[11px] font-mono text-muted">
                  {done ? <Check className="w-3.5 h-3.5 text-tealInst" /> : idx + 1}
                </span>
                <span className="text-[12.5px] font-medium text-ink">{s}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

function normalizeExternalVideoUrl(raw?: string): string | null {
  const s = (raw || '').trim();
  if (!s || s.includes('(Archiviato)') || s.includes('Cx92kL8pQ1a')) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (/^(www\.)?(instagram\.com|tiktok\.com|youtu\.be|youtube\.com|x\.com|twitter\.com)\//i.test(s)) {
    return `https://${s}`;
  }
  return null;
}

function extractYoutubeVideoId(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

export const VerificationResultPage: React.FC = () => {
  const {
    verifications,
    currentVerificationId,
    switchTab,
    canGoBack,
    backLabel,
    goBack,
    savedVerifications,
    toggleSaveVerification,
    openPolitician,
    openProfilePage,
    submitFollowUp,
    followUpLoading,
    isSimple,
    isProPlan,
    requestPlanOrPack,
    showToast,
    setReadingMode,
    setActiveModal,
  } = useApp();

  const item = verifications[currentVerificationId] || VERIFICATIONS[currentVerificationId];
  if (!item) return <VerifyHomePage />;
  const isSaved = savedVerifications.includes(item.id);
  const carouselRef = useRef<HTMLDivElement>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showYoutubeEmbed, setShowYoutubeEmbed] = useState(false);
  const [polVotes, setPolVotes] = useState<VoteVsWord[]>([]);
  const [loadingPolVotes, setLoadingPolVotes] = useState(false);
  const [enrichingPolVotes, setEnrichingPolVotes] = useState(false);

  const originalVideoUrl = normalizeExternalVideoUrl(item.sourceUrl);
  const youtubeId = extractYoutubeVideoId(originalVideoUrl);

  useEffect(() => {
    setSlideIdx(0);
    setShowTranscript(false);
    setShowYoutubeEmbed(false);
    setPolVotes([]);
    if (!item.politicianId) return;
    let cancelled = false;
    const localPol = POLITICIANS[item.politicianId];
    if (localPol?.votesVsWords?.length) {
      setPolVotes(localPol.votesVsWords);
    }
    setLoadingPolVotes(true);
    fetchPoliticianDetailLive(item.politicianId)
      .then((detail) => {
        if (!cancelled && detail.votesVsWords?.length) {
          setPolVotes(detail.votesVsWords);
        }
      })
      .catch(() => {
        // mantiene eventuale fallback locale
      })
      .finally(() => {
        if (!cancelled) setLoadingPolVotes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item.id, item.politicianId]);

  const handleEnrichVideoPoliticianVotes = () => {
    if (!item.politicianId || enrichingPolVotes) return;
    setEnrichingPolVotes(true);
    enrichPoliticianVotesLive(item.politicianId)
      .then((updated) => {
        setPolVotes(updated.votesVsWords || []);
      })
      .catch(() => {
        // silent fallback
      })
      .finally(() => setEnrichingPolVotes(false));
  };

  const total = item.claims.length;

  const goToSlide = (idx: number) => {
    const clamped = Math.max(0, Math.min(total - 1, idx));
    setSlideIdx(clamped);
    if (carouselRef.current) {
      carouselRef.current.scrollTo({
        left: clamped * carouselRef.current.clientWidth,
        behavior: 'smooth',
      });
    }
  };

  return (
    <div className="animate-view pb-6">
      <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-hairline px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => goBack(() => switchTab('verifica', true))}
          className="flex items-center gap-1 text-[13px] font-medium text-slateInst max-w-[115px]"
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
          <span className="truncate">{canGoBack && backLabel ? backLabel : 'Home'}</span>
        </button>
        <ReadingModeSwitch />
        <div className="flex items-center gap-2">
          <button
            type="button"
            title={isProPlan ? 'Esporta scheda in PDF' : 'Export PDF (Piano Pro)'}
            onClick={() => {
              if (!isProPlan) {
                requestPlanOrPack('pro', 'Piano Pro (Export PDF)', '€12,99/mese');
                return;
              }
              exportVerificationPdf(item, polVotes);
              showToast('Scheda PDF pronta: scegli "Salva come PDF"');
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-hairline hover:border-slateInst/40 text-[10.5px] font-semibold text-slateInst transition"
          >
            <FileDown className="w-3 h-3 text-tealInst" />
            <span>PDF</span>
            {!isProPlan && <Lock className="w-2.5 h-2.5 text-muted" />}
          </button>
          <button
            type="button"
            onClick={() => toggleSaveVerification(item.id)}
            className={`text-[12px] font-medium ${isSaved ? 'text-tealInst' : 'text-muted'}`}
          >
            {isSaved ? '★' : '☆'}
          </button>
        </div>
      </div>

      {/* Testata Video */}
      <div className="px-4 pt-3.5 pb-3">
        <div className="bg-white rounded-2xl border border-hairline overflow-hidden shadow-xs">
          <div className="bg-gradient-to-r from-[#1E3A5F] to-[#264A73] px-3.5 py-2.5 text-white flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="text-[10px] font-semibold bg-white/15 px-2 py-0.5 rounded-full">
                  {item.platform}
                </span>
                <span className="text-[10px] font-mono text-white/85">
                  {item.duration && item.duration !== '01:00' ? `${item.duration} • ` : ''}
                  {item.date}
                </span>
              </div>
              <p className="text-[12px] text-white/90 truncate">{item.thumbLabel}</p>
            </div>
            {originalVideoUrl ? (
              <a
                href={originalVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[10.5px] font-semibold transition"
              >
                <Play className="w-3 h-3 fill-white" />
                <span>Guarda originale</span>
                <ExternalLink className="w-2.5 h-2.5 opacity-85" />
              </a>
            ) : (
              <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0 ml-2">
                <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
              </div>
            )}
          </div>

          {youtubeId && (
            <div className="px-3.5 py-2 bg-[#1E3A5F]/[0.04] border-b border-hairline/70">
              <button
                type="button"
                onClick={() => setShowYoutubeEmbed((v) => !v)}
                className="text-[11px] font-semibold text-slateInst inline-flex items-center gap-1 hover:underline"
              >
                <Play className="w-3 h-3 fill-slateInst" />
                {showYoutubeEmbed ? 'Chiudi player YouTube' : 'Riproduci video YouTube qui'}
              </button>
              {showYoutubeEmbed && (
                <div className="mt-2 rounded-xl overflow-hidden border border-hairline aspect-video bg-black">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${youtubeId}`}
                    title={item.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}
            </div>
          )}

          <div className="px-3.5 py-2 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={!item.politicianId}
              onClick={() => item.politicianId && openPolitician(item.politicianId, 'voti')}
              className="text-[13px] font-semibold text-ink hover:text-slateInst flex items-center gap-1 disabled:hover:text-ink"
            >
              {item.politicianName}
              {item.politicianId && <ChevronRight className="w-3.5 h-3.5 text-muted" />}
            </button>
            <span className="text-[10px] text-tealInst font-medium truncate">
              {item.recognitionMethod}
            </span>
          </div>

          {/* Indicatore trasparente di copertura: audio integrale, parziale o solo metadati */}
          {item.coverageLabel && (
            <div className="px-3.5 py-1.5 bg-paper/80 border-t border-hairline/70 flex items-center gap-1.5 text-[10.5px]">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  item.analysisMode === 'audio_full'
                    ? 'bg-tealInst'
                    : item.analysisMode === 'audio_partial'
                    ? 'bg-amber-500'
                    : 'bg-slateInst/60'
                }`}
              />
              <span className="text-muted font-medium leading-tight">{item.coverageLabel}</span>
            </div>
          )}

          {/* Trascrizione estratta espandibile (prova trasparente anti-link-rot) */}
          {item.transcript && item.transcript.trim().length > 20 && (
            <div className="border-t border-hairline/70 bg-paper/50">
              <button
                type="button"
                onClick={() => setShowTranscript((v) => !v)}
                className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-slateInst hover:bg-paper transition"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-tealInst" />
                  {showTranscript
                    ? 'Nascondi trascrizione estratta'
                    : 'Leggi trascrizione estratta dal video'}
                </span>
                {showTranscript ? (
                  <ChevronUp className="w-3.5 h-3.5 text-muted" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-muted" />
                )}
              </button>
              {showTranscript && (
                <div className="px-3.5 pb-3 pt-0.5 space-y-1.5">
                  <p className="text-[11.5px] text-ink/90 leading-relaxed bg-white rounded-xl border border-hairline p-3 whitespace-pre-line">
                    {item.transcript}
                  </p>
                  <p className="text-[9.5px] text-muted">
                    Estratto automatico dall’audio del video conservato per trasparenza (anche se il
                    post originale venisse rimosso).
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Avviso trasparente se il video supera il limite di minuti del piano utente */}
        {item.truncatedByPlan && item.truncationNotice && (
          <div className="mt-2.5 rounded-2xl bg-[#FEF3C7]/75 border border-amber-300/90 p-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-[11.5px] font-semibold text-amber-950">
                  Video più lungo del limite del tuo piano
                </p>
                <p className="text-[11px] text-amber-900/95 mt-0.5 leading-snug">
                  {item.truncationNotice}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {item.planTierApplied === 'free' && (
                    <button
                      type="button"
                      onClick={() => setActiveModal({ type: 'topup' })}
                      className="px-2.5 py-1 rounded-lg bg-tealInst text-white text-[10.5px] font-semibold"
                    >
                      Ricarica video (6 min)
                    </button>
                  )}
                  {item.planTierApplied !== 'pro' && (
                    <button
                      type="button"
                      onClick={openProfilePage}
                      className="px-2.5 py-1 rounded-lg bg-slateInst text-white text-[10.5px] font-semibold"
                    >
                      Piani fino a 15 min
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controlli Carosello */}
      <div className="px-4 flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Frasi nel video
          </span>
          <span className="text-[11px] font-mono font-semibold text-slateInst bg-white border border-hairline px-2 py-0.5 rounded-full num-tabular">
            {slideIdx + 1} / {total}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={slideIdx === 0}
            onClick={() => goToSlide(slideIdx - 1)}
            className="w-7 h-7 rounded-full bg-white border border-hairline flex items-center justify-center text-ink disabled:opacity-35"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={slideIdx === total - 1}
            onClick={() => goToSlide(slideIdx + 1)}
            className="w-7 h-7 rounded-full bg-white border border-hairline flex items-center justify-center text-ink disabled:opacity-35"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Carosello Orizzontale Instagram-style */}
      <div
        ref={carouselRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const idx = Math.round(el.scrollLeft / el.clientWidth);
          if (idx !== slideIdx) setSlideIdx(idx);
        }}
        className="claims-carousel no-scrollbar"
      >
        {item.claims.map((claim, idx) => {
          const vm = VERDICT_META[claim.verdict];
          return (
            <div key={claim.index} className="claims-slide px-4">
              <div className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-[11px] font-semibold text-muted">
                    Frase {idx + 1} di {total}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${vm.cls}`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: vm.dot }} />
                    {vm.label}
                  </span>
                </div>

                <blockquote className="font-serif text-[16.5px] font-medium text-ink leading-snug mb-3">
                  {claim.quote}
                </blockquote>

                {isSimple ? (
                  <>
                    <div className="bg-paper rounded-xl border border-hairline p-3.5 mb-3 space-y-2.5">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-tealInst mb-1">
                          Il punto
                        </p>
                        <p className="text-[13px] text-ink leading-relaxed font-medium">
                          {claim.simpleExplanation}
                        </p>
                      </div>
                      <div className="pt-2.5 border-t border-hairline">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst mb-1">
                          Impatto concreto
                        </p>
                        <p className="text-[12.5px] text-muted leading-relaxed">
                          {claim.realLifeImpact}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReadingMode('tech')}
                      className="w-full mb-3 py-2 px-3 rounded-xl bg-[#1E3A5F]/[0.05] hover:bg-[#1E3A5F]/[0.1] border border-slateInst/15 text-[11.5px] font-semibold text-slateInst transition"
                    >
                      Esplora numeri e grafico →
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-[12.5px] text-muted leading-relaxed mb-3.5">
                      {claim.summary}{' '}
                      {claim.glossaryKeys?.map((k) => (
                        <span key={k} className="ml-1">
                          (<GlossaryTerm termKey={k} />)
                        </span>
                      ))}
                    </p>
                    <div className="bg-paper rounded-xl border border-hairline p-3 mb-3.5">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slateInst">
                          Dichiarato vs. Dato Ufficiale
                        </span>
                        <span className="text-[10px] font-medium text-muted">
                          {claim.source.entity}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 mb-3">
                        <div className="bg-white rounded-lg border border-hairline p-2.5">
                          <p className="text-[10px] text-muted font-medium">{claim.declaredLabel}</p>
                          <p className="font-mono text-[15px] font-semibold text-ink num-tabular mt-0.5">
                            {claim.declaredValue}
                          </p>
                          <p className="text-[10px] text-muted leading-tight mt-0.5">
                            {claim.declaredSub}
                          </p>
                        </div>
                        <div className="bg-white rounded-lg border border-tealInst/30 p-2.5">
                          <p className="text-[10px] text-tealInst font-semibold">
                            {claim.officialLabel}
                          </p>
                          <p className="font-mono text-[15px] font-semibold text-slateInst num-tabular mt-0.5">
                            {claim.officialValue}
                          </p>
                          <p className="text-[10px] text-muted leading-tight mt-0.5">
                            {claim.officialSub}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-16 text-[10px] text-muted shrink-0">Dichiarato</span>
                          <div className="flex-1 h-2 bg-hairline rounded-full overflow-hidden">
                            <div
                              className="h-full bg-slateInst/50 rounded-full"
                              style={{ width: `${claim.barDeclaredPct}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-16 text-[10px] font-semibold text-tealInst shrink-0">
                            Ufficiale
                          </span>
                          <div className="flex-1 h-2 bg-hairline rounded-full overflow-hidden">
                            <div
                              className="h-full bg-tealInst rounded-full"
                              style={{ width: `${claim.barOfficialPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveModal({ type: 'source', verificationId: item.id, claimIdx: idx })
                    }
                    className="py-2.5 px-3 rounded-xl border border-hairline bg-white hover:bg-paper text-[12px] font-semibold text-slateInst"
                  >
                    Vedi fonte
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveModal({ type: 'story', verificationId: item.id, claimIdx: idx })
                    }
                    className="py-2.5 px-3 rounded-xl bg-slateInst hover:bg-slateInst/90 text-[12px] font-semibold text-white"
                  >
                    Story 9:16
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pallini paginazione */}
      <div className="flex items-center justify-center gap-1.5 mt-3">
        {item.claims.map((c, idx) => (
          <button
            key={c.index}
            type="button"
            onClick={() => goToSlide(idx)}
            className={`h-2 rounded-full transition-all ${
              idx === slideIdx ? 'w-5 bg-slateInst' : 'w-2 bg-hairline'
            }`}
          />
        ))}
      </div>

      {/* Link reali alle fonti ufficiali consultate nel video */}
      {item.sourceLinks && item.sourceLinks.length > 0 && (
        <section className="mx-4 mt-4 bg-white rounded-2xl border border-hairline p-3.5 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-tealInst mb-2">
            Fonti ufficiali verificabili
          </p>
          <div className="flex flex-wrap gap-1.5">
            {item.sourceLinks.map((lnk) => (
              <a
                key={lnk.url}
                href={lnk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slateInst bg-paper hover:bg-slateInst/10 border border-hairline hover:border-slateInst/35 px-2.5 py-1 rounded-full transition max-w-full"
              >
                <span className="truncate max-w-[200px]">{lnk.title}</span>
                <ExternalLink className="w-3 h-3 shrink-0 text-tealInst" />
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Cross-check automatico "Parole vs. Voti in Aula" per il politico del video */}
      {item.politicianId && (
        <section className="mx-4 mt-4 bg-white rounded-2xl border border-slateInst/25 p-3.5 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-tealInst">
                <Scale className="w-3 h-3" />
                Cross-check Parlamento
              </span>
              <h3 className="font-serif text-[15.5px] font-bold text-ink leading-tight mt-0.5">
                Come vota {item.politicianName} in Aula
              </h3>
            </div>
            <button
              type="button"
              onClick={() => openPolitician(item.politicianId, 'voti')}
              className="text-[11px] font-semibold text-slateInst hover:underline shrink-0"
            >
              Tutti i voti →
            </button>
          </div>

          {polVotes.length > 0 ? (
            <div className="space-y-2">
              {polVotes.slice(0, 2).map((vw) => (
                <div
                  key={vw.topic}
                  className="bg-paper rounded-xl border border-hairline p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-slateInst">{vw.topic}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        vw.alignment === 'Coerente' ? 'badge-confermato' : 'badge-impreciso'
                      }`}
                    >
                      {vw.alignment}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-white rounded-lg p-2 border border-hairline">
                      <p className="text-[9px] uppercase font-bold text-muted mb-0.5">Ha detto</p>
                      <p className="font-serif text-[11px] text-ink italic leading-snug line-clamp-3">
                        {vw.saidQuote}
                      </p>
                    </div>
                    <div className="bg-white rounded-lg p-2 border border-slateInst/20">
                      <p className="text-[9px] uppercase font-bold text-slateInst mb-0.5">
                        Ha votato
                      </p>
                      <p className="text-[11px] font-semibold text-ink leading-snug line-clamp-3">
                        {vw.voteSimple}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] pt-1">
                    <span className="font-mono text-muted truncate">{vw.voteAct}</span>
                    {vw.sourceUrl && (
                      <a
                        href={vw.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-tealInst hover:underline shrink-0"
                      >
                        Atto ufficiale
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : loadingPolVotes ? (
            <div className="flex items-center gap-2 text-[11.5px] text-muted py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-slateInst" />
              Controllo archivio voti parlamentari…
            </div>
          ) : (
            <div className="bg-paper rounded-xl border border-hairline p-3 space-y-2">
              <p className="text-[11.5px] text-muted leading-snug">
                Vuoi confrontare le dichiarazioni di <strong>{item.politicianName}</strong> con i
                suoi voti reali registrati su Camera e Senato?
              </p>
              <button
                type="button"
                disabled={enrichingPolVotes}
                onClick={handleEnrichVideoPoliticianVotes}
                className="w-full py-2 px-3 rounded-xl bg-slateInst text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-70"
              >
                {enrichingPolVotes ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Ricerca atti su Camera e Senato…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Cerca confronti Parole vs. Voti
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Trasparenza EU AI Act (Art. 50) */}
      <div className="mx-4 mt-4 rounded-xl bg-paper border border-hairline px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] text-muted">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Info className="w-3.5 h-3.5 text-slateInst shrink-0" />
          <span className="truncate">
            Analisi generata da AI su documenti ufficiali (EU AI Act, Art. 50)
          </span>
        </span>
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'legal', initialTab: 'terms' })}
          className="text-tealInst font-semibold hover:underline shrink-0"
        >
          Info
        </button>
      </div>

      <AiFeedbackBar
        targetType="reel"
        targetId={item.id}
        question={item.title}
        className="mx-4 mt-2.5"
      />

      {/* Argomenti di approfondimento suggeriti per il video (identici alla pagina Q&A!) */}
      {(() => {
        const videoTopics =
          item.followUpTopics && item.followUpTopics.length > 0
            ? item.followUpTopics
            : item.claims
                .slice(0, 3)
                .map((c) => `Dettagli su: ${c.quote.replace(/[«»"]/g, '').slice(0, 52)}…`);
        if (videoTopics.length === 0) return null;
        return (
          <section className="px-4 mt-5 mb-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-tealInst mb-2">
              Su quale argomento vuoi approfondire?
            </p>
            <div className="flex flex-wrap gap-1.5">
              {videoTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  disabled={followUpLoading}
                  onClick={() => submitFollowUp('reel', item.id, `Approfondisci: ${topic}`)}
                  className="text-left text-[11.5px] font-medium text-slateInst bg-white hover:bg-[#1E3A5F]/[0.06] border border-slateInst/25 rounded-xl px-3 py-2 transition shadow-2xs disabled:opacity-60"
                >
                  {topic} →
                </button>
              ))}
            </div>
          </section>
        );
      })()}

      <FollowUpChat mode="reel" contextId={item.id} className="px-4 mt-2" />
    </div>
  );
};

export const QaResultPage: React.FC = () => {
  const {
    currentQa,
    qaFollowUps,
    switchTab,
    canGoBack,
    backLabel,
    goBack,
    handleDeepLink,
    submitFollowUp,
    followUpLoading,
    isProPlan,
    requestPlanOrPack,
    showToast,
    setActiveModal,
  } = useApp();
  if (!currentQa) return <VerifyHomePage />;

  return (
    <div className="animate-view pb-6">
      <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-hairline px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => goBack(() => switchTab('verifica', true))}
          className="flex items-center gap-1 text-[13px] font-medium text-slateInst max-w-[130px]"
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
          <span className="truncate">{canGoBack && backLabel ? backLabel : 'Nuova ricerca'}</span>
        </button>
        <span className="text-[12px] font-semibold text-ink">Risposta Breve</span>
        <button
          type="button"
          onClick={() => {
            if (!isProPlan) {
              requestPlanOrPack('pro', 'Piano Pro (Export PDF)', '€12,99/mese');
              return;
            }
            exportQaPdf(currentQa, qaFollowUps);
            showToast('Scheda PDF pronta: scegli "Salva come PDF"');
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-hairline hover:border-slateInst/40 text-[10.5px] font-semibold text-slateInst transition"
        >
          <FileDown className="w-3 h-3 text-tealInst" />
          <span>PDF</span>
          {!isProPlan && <Lock className="w-2.5 h-2.5 text-muted" />}
        </button>
      </div>

      <div className="px-4 pt-4">
        <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2.5 py-0.5 rounded-full mb-2">
          {currentQa.badge}
        </span>
        <h2 className="font-serif text-[20px] font-semibold text-ink leading-snug mb-3">
          «{currentQa.question}»
        </h2>

        {currentQa.intro && (
          <p className="text-[12.5px] text-muted leading-relaxed mb-3.5">{currentQa.intro}</p>
        )}

        <div className="bg-white rounded-2xl border border-hairline p-4 shadow-xs mb-4">
          <ul className="space-y-3">
            {currentQa.points.map((pt, i) => (
              <li key={i} className="flex gap-2.5 text-[13px] text-ink leading-relaxed">
                <span className="w-5 h-5 rounded-full bg-paper border border-hairline text-slateInst font-mono text-[10.5px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>

          {currentQa.sourceLinks && currentQa.sourceLinks.length > 0 ? (
            <div className="mt-3.5 pt-3 border-t border-hairline space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst block">
                Fonti ufficiali (clicca per aprire)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {currentQa.sourceLinks.map((lnk) => (
                  <a
                    key={lnk.url}
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slateInst bg-paper hover:bg-slateInst/10 border border-hairline hover:border-slateInst/40 px-2.5 py-1 rounded-full transition max-w-full"
                  >
                    <span className="truncate max-w-[210px]">{lnk.title}</span>
                    {lnk.domain && (
                      <span className="text-[9.5px] text-muted hidden sm:inline">
                        ({lnk.domain})
                      </span>
                    )}
                    <ExternalLink className="w-3 h-3 shrink-0 text-tealInst" />
                  </a>
                ))}
              </div>
            </div>
          ) : (
            currentQa.sourcesUsed &&
            currentQa.sourcesUsed.length > 0 && (
              <div className="mt-3.5 pt-3 border-t border-hairline flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted mr-0.5">
                  Fonti:
                </span>
                {currentQa.sourcesUsed.map((src) => (
                  <span
                    key={src}
                    className="text-[10px] font-medium text-slateInst bg-paper border border-hairline px-2 py-0.5 rounded-full"
                  >
                    {src}
                  </span>
                ))}
              </div>
            )
          )}
        </div>

        {/* Trasparenza EU AI Act (Art. 50) */}
        <div className="mb-2.5 rounded-xl bg-paper border border-hairline px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] text-muted">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Info className="w-3.5 h-3.5 text-slateInst shrink-0" />
            <span className="truncate">
              Analisi generata da AI su documenti ufficiali (EU AI Act, Art. 50)
            </span>
          </span>
          <button
            type="button"
            onClick={() => setActiveModal({ type: 'legal', initialTab: 'terms' })}
            className="text-tealInst font-semibold hover:underline shrink-0"
          >
            Info
          </button>
        </div>

        <AiFeedbackBar
          targetType="qa"
          targetId={currentQa.question.slice(0, 40)}
          question={currentQa.question}
          className="mb-4"
        />

        {currentQa.followUpTopics && currentQa.followUpTopics.length > 0 && (
          <section className="mb-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-tealInst mb-2">
              Su quale argomento vuoi approfondire?
            </p>
            <div className="flex flex-wrap gap-1.5">
              {currentQa.followUpTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  disabled={followUpLoading}
                  onClick={() => submitFollowUp('qa', 'current-qa', `Approfondisci: ${topic}`)}
                  className="text-left text-[11.5px] font-medium text-slateInst bg-white hover:bg-[#1E3A5F]/[0.06] border border-slateInst/25 rounded-xl px-3 py-2 transition shadow-2xs disabled:opacity-60"
                >
                  {topic} →
                </button>
              ))}
            </div>
          </section>
        )}

        <FollowUpChat mode="qa" contextId="current-qa" className="mb-5" />

        {currentQa.deepLinks.length > 0 && (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-2.5">
              Schede correlate nell’app
            </p>
            <div className="space-y-2.5">
              {currentQa.deepLinks.map((dl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleDeepLink(dl)}
                  className="w-full text-left bg-white hover:bg-paper border border-hairline hover:border-slateInst/50 rounded-xl p-3 flex items-center justify-between gap-3 shadow-xs transition"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-slateInst truncate">{dl.label}</p>
                    <p className="text-[11px] text-muted truncate">{dl.sub}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
