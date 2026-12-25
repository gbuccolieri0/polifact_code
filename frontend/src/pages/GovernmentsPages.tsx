import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileDown,
  FileText,
  Landmark,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Scale,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { GOV_ORDER } from '../data/mockData';
import { useApp } from '../context/AppContext';
import { enrichGovernmentLive, enrichOppositionPlanLive } from '../services/api';
import { exportGovernmentPdf } from '../utils/exportPdf';
import { GlossaryTerm, ProfileAvatarButton, ReadingModeSwitch } from '../components/CommonUI';

type GovDetailTab = 'panoramica' | 'economia' | 'leggi' | 'opposizione' | 'approfondisci';

function budgetStatusBadgeClass(status: string): string {
  const low = (status || '').toLowerCase();
  if (low.includes('proposta') || low.includes('discussione')) {
    return 'bg-slateInst text-white';
  }
  if (low.includes('modificat')) return 'badge-impreciso';
  return 'badge-confermato';
}

function extraLawBadgeClass(status: string): string {
  const low = (status || '').toLowerCase();
  if (low.includes('approvat')) return 'badge-confermato';
  if (low.includes('fermat') || low.includes('non approvat') || low.includes('respint')) {
    return 'badge-smentito';
  }
  if (low.includes('modificat')) return 'badge-impreciso';
  return 'bg-slateInst/10 text-slateInst border border-slateInst/20';
}

export const GovernmentDetailPage: React.FC = () => {
  const {
    governments,
    updateGovernment,
    oppositionPlans,
    updateOppositionPlan,
    backendConnected,
    selectedGovId,
    setSelectedGovId,
    setGoverniView,
    canGoBack,
    backLabel,
    previousNavTab,
    goBack,
    isSimple,
    isProPlan,
    requestPlanOrPack,
    setReadingMode,
    highlightLawId,
    clearHighlightLawId,
    openPolitician,
    submitUniversalInput,
    showToast,
  } = useApp();

  const gov = governments[selectedGovId] || governments.meloni;
  const [activeTab, setActiveTab] = useState<GovDetailTab>('panoramica');
  const [enrichingGov, setEnrichingGov] = useState(false);
  const [enrichingPartyId, setEnrichingPartyId] = useState<string | null>(null);
  const [selectedOppPartyId, setSelectedOppPartyId] = useState<string>('pd');
  const [customGovQuestion, setCustomGovQuestion] = useState('');

  const govOppositionList = Object.values(oppositionPlans).filter((p) =>
    p.govIds.includes(gov.id)
  );
  const displayedOppList =
    govOppositionList.length > 0 ? govOppositionList : Object.values(oppositionPlans).slice(0, 6);
  const activeOppPlan =
    displayedOppList.find((p) => p.id === selectedOppPartyId) || displayedOppList[0] || null;

  useEffect(() => {
    setCustomGovQuestion('');
    if (displayedOppList[0]) {
      setSelectedOppPartyId(displayedOppList[0].id);
    }
    if (!highlightLawId) {
      setActiveTab('panoramica');
    }
  }, [selectedGovId]);

  useEffect(() => {
    if (!highlightLawId) return;
    setActiveTab('leggi');
    const t = window.setTimeout(() => {
      const el = document.getElementById(`law-${highlightLawId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('deeplink-highlight');
      }
      clearHighlightLawId();
    }, 80);
    return () => window.clearTimeout(t);
  }, [highlightLawId, selectedGovId, clearHighlightLawId]);

  const handleEnrichGovLaws = (force = false) => {
    if (enrichingGov) return;
    setEnrichingGov(true);
    enrichGovernmentLive(gov.id, force)
      .then((updated) => {
        updateGovernment(updated);
        showToast(`Bilancio, leggi e proposte del ${gov.shortName} aggiornati`);
      })
      .catch(() => {
        showToast('Servizio momentaneamente non raggiungibile, riprova tra poco');
      })
      .finally(() => setEnrichingGov(false));
  };

  const handleEnrichOpposition = (partyId: string) => {
    if (enrichingPartyId) return;
    setEnrichingPartyId(partyId);
    enrichOppositionPlanLive(partyId, true)
      .then((updated) => {
        updateOppositionPlan(updated);
        showToast(`Piano politico ${updated.partyName} aggiornato da fonti parlamentari`);
      })
      .catch(() => {
        showToast('Impossibile aggiornare ora, riprova tra poco');
      })
      .finally(() => setEnrichingPartyId(null));
  };

  const budgetProposals = gov.budgetProposals || [];
  const extraLaws = gov.extraLaws || [];
  const blockedProposals = gov.blockedProposals || [];
  const totalLawsCount =
    gov.laws.length + budgetProposals.length + extraLaws.length + blockedProposals.length;
  const keyMinisters = gov.keyMinisters || [];
  const keyEvents = gov.keyEvents || [];
  const deepDiveQuestions = gov.deepDiveQuestions || [];

  const govTabs: { id: GovDetailTab; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'panoramica', label: 'Panoramica', icon: <Landmark className="w-3.5 h-3.5" /> },
    { id: 'economia', label: 'Economia', count: gov.metrics.length, icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'leggi', label: 'Leggi e bilancio', count: totalLawsCount, icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'opposizione', label: 'Opposizione', count: displayedOppList.length, icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'approfondisci', label: 'Approfondisci', icon: <Compass className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="animate-view pb-8">
      {canGoBack && previousNavTab && previousNavTab !== 'governi' && backLabel && (
        <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-hairline px-4 py-2.5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => goBack()}
            className="flex items-center gap-1 text-[12.5px] font-semibold text-slateInst"
          >
            <ChevronLeft className="w-4 h-4" />
            Torna a {backLabel}
          </button>
          <span className="text-[10.5px] text-muted">{gov.fullName}</span>
        </div>
      )}
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h1 className="font-serif text-[22px] font-bold text-ink leading-tight flex items-center gap-2">
              Governi
              {backendConnected && (
                <span className="text-[9.5px] font-sans font-semibold text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
                  Eurostat live
                </span>
              )}
            </h1>
            <p className="text-[11.5px] text-muted">
              Squadra, dati economici, leggi approvate e proposte ferme.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGoverniView('compare')}
              className="px-3 py-2 rounded-xl bg-slateInst text-white text-[11.5px] font-semibold shadow-xs"
            >
              Confronta
            </button>
            <ProfileAvatarButton />
          </div>
        </div>

        {/* Timeline Governi */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
          {GOV_ORDER.map((id) => {
            const gItem = governments[id];
            const active = id === gov.id;
            const startY = gItem.dates.split('–')[0].trim().slice(-4);
            const endY = gItem.dates.includes('carica')
              ? 'oggi'
              : gItem.dates.split('–')[1].trim().slice(-4);
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedGovId(id)}
                className={`shrink-0 px-3.5 py-2 rounded-xl border text-left transition ${
                  active
                    ? 'bg-slateInst text-white border-slateInst shadow-xs'
                    : 'bg-white text-ink border-hairline'
                }`}
              >
                <p className="text-[12.5px] font-semibold leading-none">{gItem.shortName}</p>
                <p className={`text-[9.5px] mt-1 ${active ? 'text-white/80' : 'text-muted'}`}>
                  {startY}–{endY}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-4 space-y-3 mt-1">
        {/* Hero Card Governo */}
        <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h2 className="font-serif text-[19px] font-bold text-ink">{gov.fullName}</h2>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!isProPlan) {
                    requestPlanOrPack('pro', 'Piano Pro (Export PDF)', '€12,99/mese');
                    return;
                  }
                  exportGovernmentPdf(gov);
                  showToast('Scheda Governo PDF pronta: scegli "Salva come PDF"');
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-paper border border-hairline hover:border-slateInst/40 text-[10.5px] font-semibold text-slateInst transition"
              >
                <FileDown className="w-3 h-3 text-tealInst" />
                <span>PDF</span>
                {!isProPlan && <Lock className="w-2.5 h-2.5 text-muted" />}
              </button>
              <span className="text-[10.5px] font-mono font-semibold text-slateInst bg-paper border border-hairline px-2 py-0.5 rounded-lg">
                {gov.days}
              </span>
            </div>
          </div>
          <p className="text-[12px] text-muted">{gov.dates}</p>
          <p className="text-[11.5px] text-ink/85 mt-1">
            <strong className="font-semibold">Partiti:</strong> {gov.coalition}
          </p>

          <div className="mt-3 pt-3 border-t border-hairline">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted mb-1.5">
              Contesto del periodo
            </p>
            <div className="flex flex-wrap gap-1.5">
              {gov.contextPills.map((pill) => (
                <span
                  key={pill}
                  className="text-[10.5px] font-medium text-slateInst bg-[#1E3A5F]/[0.06] border border-slateInst/15 px-2.5 py-0.5 rounded-full"
                >
                  {pill}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 4 Tab Tematici (stessa logica della sezione Politici) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {govTabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11.5px] font-semibold border whitespace-nowrap transition shrink-0 ${
                  active
                    ? 'bg-slateInst text-white border-slateInst shadow-xs'
                    : 'bg-white text-muted border-hairline hover:border-slateInst/40'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-paper text-muted'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: PANORAMICA, SQUADRA E CRONOLOGIA */}
        {activeTab === 'panoramica' && (
          <div className="space-y-4">
            <section className="bg-white rounded-2xl border border-tealInst/30 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-[17px] font-bold text-ink">In 30 secondi</h3>
                <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
                  L’essenziale
                </span>
              </div>
              <div className="space-y-2.5 text-[12.5px] leading-relaxed">
                <div className="bg-paper rounded-xl p-3 border border-hairline">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst mb-0.5">
                    1. In che situazione ha governato
                  </p>
                  <p className="text-ink">{gov.simpleSummary.situation}</p>
                </div>
                <div className="bg-paper rounded-xl p-3 border border-hairline">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst mb-0.5">
                    2. Cosa ha fatto per i cittadini
                  </p>
                  <p className="text-ink">{gov.simpleSummary.citizens}</p>
                </div>
                <div className="bg-paper rounded-xl p-3 border border-hairline">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst mb-0.5">
                    3. Come sono andati prezzi e conti
                  </p>
                  <p className="text-ink">{gov.simpleSummary.economy}</p>
                </div>
              </div>
            </section>

            {/* Squadra di Governo (Ministri chiave collegati ai 621 Politici) */}
            {keyMinisters.length > 0 && (
              <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="font-serif text-[16px] font-semibold text-ink flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-slateInst" />
                    Ministri chiave
                  </h3>
                  <span className="text-[10px] text-muted">Tocca per aprire la scheda</span>
                </div>
                <div className="space-y-2">
                  {keyMinisters.map((m) => (
                    <button
                      key={`${m.role}-${m.name}`}
                      type="button"
                      onClick={() => {
                        if (m.politicianId) {
                          openPolitician(m.politicianId);
                        } else {
                          submitUniversalInput(
                            `Qual è stato il ruolo e l'operato di ${m.name} come ${m.role} nel ${gov.fullName}?`
                          );
                        }
                      }}
                      className="w-full text-left bg-paper hover:bg-[#1E3A5F]/[0.05] rounded-xl border border-hairline/90 px-3 py-2.5 flex items-center justify-between gap-2 transition"
                    >
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slateInst">
                          {m.role}
                        </p>
                        <p className="text-[13px] font-semibold text-ink truncate">{m.name}</p>
                        <p className="text-[10.5px] text-muted">{m.party}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`text-[9.5px] font-semibold px-2 py-0.5 rounded-full ${
                            m.politicianId
                              ? 'bg-tealInst/10 text-tealInst'
                              : 'bg-white border border-hairline text-muted'
                          }`}
                        >
                          {m.politicianId ? 'Scheda' : 'Chiedi'}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-muted" />
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Cronologia tappe chiave */}
            {keyEvents.length > 0 && (
              <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
                <h3 className="font-serif text-[16px] font-semibold text-ink flex items-center gap-1.5 mb-3">
                  <Calendar className="w-4 h-4 text-slateInst" />
                  Tappe chiave del mandato
                </h3>
                <div className="relative pl-5 space-y-3.5 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-hairline">
                  {keyEvents.map((ev, idx) => (
                    <div key={`${ev.date}-${idx}`} className="relative">
                      <span className="absolute -left-5 top-1.5 w-3.5 h-3.5 rounded-full bg-paper border-2 border-slateInst/60" />
                      <p className="text-[10.5px] font-mono font-semibold text-tealInst">
                        {ev.date}
                      </p>
                      <p className="text-[13px] font-semibold text-ink leading-snug">{ev.title}</p>
                      <p className="text-[11.5px] text-muted leading-relaxed mt-0.5">
                        {ev.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: ECONOMIA E DATI (ITALIA VS AREA EURO) */}
        {activeTab === 'economia' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between bg-white rounded-xl border border-hairline px-3 py-2">
              <span className="text-[11px] font-medium text-muted">Modalità lettura:</span>
              <ReadingModeSwitch />
            </div>

            {isSimple ? (
              <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs space-y-2.5">
                <h3 className="font-serif text-[16.5px] font-semibold text-ink">
                  Conti e costo della vita in sintesi
                </h3>
                {(
                  [
                    { k: 'prezzi', label: 'Costo della vita e prezzi' },
                    { k: 'lavoro', label: 'Occupazione e lavoro' },
                    { k: 'conti', label: 'Conti dello Stato' },
                    { k: 'debito', label: 'Debito pubblico' },
                  ] as const
                ).map((row) => (
                  <div key={row.k} className="bg-paper rounded-xl border border-hairline p-3">
                    <p className="text-[10.5px] font-bold uppercase tracking-wide text-slateInst mb-0.5">
                      {row.label}
                    </p>
                    <p className="text-[12.5px] text-ink leading-relaxed">
                      {gov.simpleCompare[row.k]}
                    </p>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setReadingMode('tech')}
                  className="w-full py-2.5 rounded-xl bg-[#1E3A5F]/[0.07] text-[12px] font-semibold text-slateInst"
                >
                  Mostra i grafici esatti Italia vs. Media Area Euro →
                </button>
              </section>
            ) : (
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-serif text-[16.5px] font-semibold text-ink">
                    Ingresso vs. Uscita
                  </h3>
                  <div className="flex items-center gap-2.5 text-[10.5px]">
                    <span className="flex items-center gap-1 font-semibold text-slateInst">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slateInst inline-block" />
                      Italia
                    </span>
                    <span className="flex items-center gap-1 font-medium text-tealInst">
                      <span className="w-2.5 h-2.5 rounded-xs bg-tealInst inline-block" />
                      Area Euro
                    </span>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {gov.metrics.map((m) => {
                    const itDelta = +(m.itOut - m.itIn).toFixed(1);
                    const euDelta = +(m.euOut - m.euIn).toFixed(1);
                    const fmt = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
                    const maxAbs = Math.max(
                      Math.abs(m.itIn),
                      Math.abs(m.itOut),
                      Math.abs(m.euIn),
                      Math.abs(m.euOut),
                      10
                    );
                    const itBarW = Math.min(
                      100,
                      Math.max(10, Math.round((Math.abs(m.itOut) / maxAbs) * 100))
                    );
                    const euBarW = Math.min(
                      100,
                      Math.max(10, Math.round((Math.abs(m.euOut) / maxAbs) * 100))
                    );

                    return (
                      <div
                        key={m.key}
                        className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[13px] font-semibold text-ink">
                            {m.glossary ? (
                              <GlossaryTerm termKey={m.glossary} label={m.label} />
                            ) : (
                              m.label
                            )}
                          </span>
                          <span className="text-[10px] text-muted">{m.source}</span>
                        </div>
                        <div className="space-y-2.5">
                          <div>
                            <div className="flex items-center justify-between text-[11.5px] mb-1">
                              <span className="font-semibold text-slateInst">Italia</span>
                              <div className="font-mono num-tabular flex items-center gap-1.5">
                                <span className="text-muted text-[11px]">
                                  {m.itIn}
                                  {m.unit} →
                                </span>
                                <span className="font-semibold text-ink">
                                  {m.itOut}
                                  {m.unit}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-paper border border-hairline font-semibold text-slateInst">
                                  {fmt(itDelta)}
                                </span>
                              </div>
                            </div>
                            <div className="h-2 bg-paper border border-hairline/70 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-slateInst rounded-full"
                                style={{ width: `${itBarW}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            <div className="flex items-center justify-between text-[11.5px] mb-1">
                              <span className="font-medium text-tealInst">Media Area Euro</span>
                              <div className="font-mono num-tabular flex items-center gap-1.5">
                                <span className="text-muted text-[11px]">
                                  {m.euIn}
                                  {m.unit} →
                                </span>
                                <span className="font-semibold text-ink">
                                  {m.euOut}
                                  {m.unit}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-paper border border-hairline font-medium text-tealInst">
                                  {fmt(euDelta)}
                                </span>
                              </div>
                            </div>
                            <div className="h-2 bg-paper border border-hairline/70 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-tealInst rounded-full"
                                style={{ width: `${euBarW}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <button
              type="button"
              onClick={() => setGoverniView('compare')}
              className="w-full py-2.5 px-4 rounded-xl bg-slateInst text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs"
            >
              <Scale className="w-4 h-4" />
              Confronta {gov.shortName} con un altro governo
            </button>
          </div>
        )}

        {/* TAB 3: LEGGI, PROPOSTE DI BILANCIO E RIFORME */}
        {activeTab === 'leggi' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-white rounded-xl border border-hairline px-3 py-2">
              <span className="text-[11px] font-medium text-muted">Dettaglio schede legge:</span>
              <ReadingModeSwitch />
            </div>

            {/* Manovre e Proposte di Bilancio */}
            {budgetProposals.length > 0 && (
              <section>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="font-serif text-[16.5px] font-semibold text-ink flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-slateInst" />
                    Leggi e Proposte di Bilancio
                  </h3>
                  <button
                    type="button"
                    disabled={enrichingGov}
                    onClick={() => handleEnrichGovLaws(true)}
                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slateInst bg-white border border-hairline px-2 py-1 rounded-lg hover:border-slateInst/40 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${enrichingGov ? 'animate-spin' : ''}`} />
                    Aggiorna
                  </button>
                </div>
                <div className="space-y-2.5">
                  {budgetProposals.map((bp, idx) => (
                    <article
                      key={`${bp.title}-${idx}`}
                      className="bg-white rounded-2xl border border-slateInst/25 p-4 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-mono font-bold text-slateInst bg-paper border border-hairline px-2 py-0.5 rounded">
                            Manovra {bp.year}
                          </span>
                          {bp.size && (
                            <span className="text-[10px] font-mono font-semibold text-tealInst bg-tealInst/10 px-2 py-0.5 rounded">
                              {bp.size}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${budgetStatusBadgeClass(
                            bp.status
                          )}`}
                        >
                          {bp.status}
                        </span>
                      </div>
                      <h4 className="font-serif text-[15px] font-bold text-ink leading-snug">
                        {bp.title}
                      </h4>
                      <p className="text-[12px] text-muted leading-relaxed mt-1">{bp.summary}</p>
                      {bp.keyMeasures && bp.keyMeasures.length > 0 && (
                        <ul className="mt-2.5 pt-2.5 border-t border-hairline/70 space-y-1.5">
                          {bp.keyMeasures.map((m, i) => (
                            <li
                              key={i}
                              className="text-[11.5px] text-ink/90 flex items-start gap-2 leading-snug"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-tealInst mt-1.5 shrink-0" />
                              <span>{m}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Leggi Bandiera curate */}
            <section>
              <h3 className="font-serif text-[16.5px] font-semibold text-ink mb-2">
                {isSimple ? 'Leggi principali: cosa cambia per te' : 'Leggi Bandiera (MEF vs. Effettivo)'}
              </h3>
              <div className="space-y-3">
                {gov.laws.map((law) => (
                  <article
                    key={law.id}
                    id={`law-${law.id}`}
                    className="bg-white rounded-2xl border border-hairline p-4 shadow-xs transition-all"
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="min-w-0">
                        {law.area && (
                          <span className="inline-block text-[9.5px] font-bold uppercase tracking-wider text-slateInst bg-slateInst/5 border border-slateInst/15 px-2 py-0.5 rounded mb-1">
                            {law.area}
                          </span>
                        )}
                        <h4 className="text-[14px] font-bold text-ink leading-snug">{law.title}</h4>
                      </div>
                      <span
                        className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${law.statusCls}`}
                      >
                        {law.status}
                      </span>
                    </div>

                    {isSimple ? (
                      <>
                        <div className="space-y-2 text-[12px] bg-paper rounded-xl border border-hairline p-3 mb-2.5">
                          <p>
                            <strong className="text-slateInst">Chi riguarda:</strong> {law.forYouWho}
                          </p>
                          <p>
                            <strong className="text-tealInst">Cosa cambia in pratica:</strong>{' '}
                            {law.forYouChange}
                          </p>
                          <p>
                            <strong className="text-muted">Chi resta fuori:</strong> {law.forYouOut}
                          </p>
                        </div>
                        <p className="text-[11.5px] text-muted leading-relaxed">{law.costAnalogy}</p>
                      </>
                    ) : (
                      <>
                        <p className="text-[12px] text-muted leading-relaxed mb-3">
                          {law.objective}
                        </p>
                        <div className="bg-paper rounded-xl border border-hairline p-2.5 mb-2.5 space-y-2">
                          <div>
                            <div className="flex justify-between text-[10.5px] mb-1">
                              <span className="text-muted">
                                Costo stimato <GlossaryTerm termKey="relazione-mef" label="MEF" />
                              </span>
                              <span className="font-mono font-semibold text-ink num-tabular">
                                {law.estimatedCost}
                              </span>
                            </div>
                            <div className="h-2 bg-hairline rounded-full overflow-hidden">
                              <div
                                className="h-full bg-slateInst/60 rounded-full"
                                style={{ width: `${law.estPct}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between text-[10.5px] mb-1">
                              <span className="font-semibold text-tealInst">Costo effettivo</span>
                              <span className="font-mono font-semibold text-slateInst num-tabular">
                                {law.actualCost}
                              </span>
                            </div>
                            <div className="h-2 bg-hairline rounded-full overflow-hidden">
                              <div
                                className="h-full bg-tealInst rounded-full"
                                style={{ width: `${law.actPct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <p className="text-[11px] text-muted">
                          <strong className="text-ink">
                            <GlossaryTerm termKey="decreto-attuativo" label="Attuazione" />:
                          </strong>{' '}
                          {law.decretiNote}
                        </p>
                      </>
                    )}
                  </article>
                ))}
              </div>
            </section>

            {/* Arricchimento On-Demand: altre leggi multi-tema & proposte ferme/non passate */}
            {extraLaws.length > 0 || blockedProposals.length > 0 ? (
              <div className="space-y-4">
                {gov.legislativeSummary && (
                  <div className="bg-slateInst/5 border border-slateInst/15 rounded-2xl p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst mb-1">
                      Quadro legislativo completo
                    </p>
                    <p className="text-[12px] text-ink leading-relaxed">
                      {gov.legislativeSummary}
                    </p>
                  </div>
                )}

                {extraLaws.length > 0 && (
                  <section>
                    <h4 className="font-serif text-[15.5px] font-semibold text-ink mb-2">
                      Altre leggi approvate (Sanità, Giustizia, Immigrazione, Scuola…)
                    </h4>
                    <div className="space-y-2.5">
                      {extraLaws.map((el, idx) => (
                        <article
                          key={`${el.title}-${idx}`}
                          className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <span className="text-[9.5px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded">
                              {el.area} • {el.year}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${extraLawBadgeClass(
                                el.status
                              )}`}
                            >
                              {el.status}
                            </span>
                          </div>
                          <h5 className="text-[13.5px] font-bold text-ink leading-snug mt-1">
                            {el.title}
                          </h5>
                          <p className="text-[12px] text-muted leading-relaxed mt-1">{el.summary}</p>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                {blockedProposals.length > 0 && (
                  <section>
                    <h4 className="font-serif text-[15.5px] font-semibold text-ink mb-2">
                      Proposte ferme, stralciate o non approvate
                    </h4>
                    <div className="space-y-2.5">
                      {blockedProposals.map((bp, idx) => (
                        <article
                          key={`${bp.title}-${idx}`}
                          className="bg-white rounded-2xl border border-amber-200/90 p-3.5 shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <span className="text-[9.5px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                              {bp.area} • {bp.year}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${extraLawBadgeClass(
                                bp.status
                              )}`}
                            >
                              {bp.status}
                            </span>
                          </div>
                          <h5 className="text-[13.5px] font-bold text-ink leading-snug mt-1">
                            {bp.title}
                          </h5>
                          <p className="text-[12px] text-muted leading-relaxed mt-1">{bp.summary}</p>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                <p className="text-[10.5px] text-muted px-1">
                  Fonti:{' '}
                  {(gov.enrichedSources && gov.enrichedSources.length > 0
                    ? gov.enrichedSources.join(' • ')
                    : 'Normattiva • Camera • Senato • Governo.it')}
                  {gov.enrichedUpdatedAt ? ` (aggiornato il ${gov.enrichedUpdatedAt})` : ''}
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-hairline p-4 text-center space-y-2.5 shadow-xs">
                <FileText className="w-6 h-6 text-slateInst/80 mx-auto" />
                <div>
                  <h4 className="font-serif text-[15px] font-semibold text-ink">
                    Esplora leggi su altri temi e proposte non passate
                  </h4>
                  <p className="text-[12px] text-muted mt-1 leading-relaxed">
                    Carica da Normattiva, Camera e Senato le riforme su <strong>sanità, giustizia,
                    immigrazione, scuola</strong> e i disegni di legge fermi o non approvati del{' '}
                    <strong>{gov.fullName}</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={enrichingGov}
                  onClick={() => handleEnrichGovLaws(false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-slateInst text-white text-[12px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {enrichingGov ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Consultazione Normattiva e Parlamento…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Carica altre leggi e proposte ferme
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: OPPOSIZIONE & PIANI POLITICI */}
        {activeTab === 'opposizione' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst mb-1">
                Piani politici & Contromanovre
              </p>
              <p className="text-[12px] text-muted leading-relaxed">
                Cosa propongono in Parlamento e nei loro programmi depositati i partiti di
                opposizione rispetto al <strong className="text-ink">{gov.fullName}</strong>.
              </p>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-3 pb-0.5">
                {displayedOppList.map((party) => {
                  const selected = activeOppPlan?.id === party.id;
                  return (
                    <button
                      key={party.id}
                      type="button"
                      onClick={() => setSelectedOppPartyId(party.id)}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-semibold border transition ${
                        selected
                          ? 'bg-tealInst text-white border-tealInst shadow-xs'
                          : 'bg-paper text-ink border-hairline hover:border-slateInst/40'
                      }`}
                    >
                      {party.shortName}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeOppPlan && (
              <div className="space-y-3.5">
                {/* Testata Partito & Leader */}
                <section className="bg-white rounded-2xl border border-tealInst/30 p-4 shadow-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-serif text-[18px] font-bold text-ink leading-tight">
                        {activeOppPlan.partyName}
                      </h3>
                      <p className="text-[11.5px] text-muted mt-0.5">
                        Leader / Rappresentante:{' '}
                        <strong className="text-ink">{activeOppPlan.leader}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={enrichingPartyId === activeOppPlan.id}
                      onClick={() => handleEnrichOpposition(activeOppPlan.id)}
                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slateInst bg-paper border border-hairline px-2.5 py-1.5 rounded-lg hover:border-slateInst/40 disabled:opacity-60 shrink-0"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${
                          enrichingPartyId === activeOppPlan.id ? 'animate-spin' : ''
                        }`}
                      />
                      {enrichingPartyId === activeOppPlan.id ? 'Aggiorno…' : 'Aggiorna'}
                    </button>
                  </div>

                  <p className="text-[12.5px] text-ink/90 leading-relaxed mt-3">
                    {activeOppPlan.planSummary}
                  </p>

                  {activeOppPlan.leaderPoliticianId && (
                    <button
                      type="button"
                      onClick={() => openPolitician(activeOppPlan.leaderPoliticianId!)}
                      className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-semibold text-slateInst hover:underline"
                    >
                      Apri scheda parlamentare di {activeOppPlan.leader.split('&')[0].trim()}
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </section>

                {/* Contromanovra / Proposte sulla Legge di Bilancio */}
                {activeOppPlan.counterBudget && (
                  <section className="bg-white rounded-2xl border border-slateInst/25 p-4 shadow-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst flex items-center gap-1.5 mb-1.5">
                      <Wallet className="w-3.5 h-3.5" />
                      Proposte su Legge di Bilancio / Contromanovra
                    </p>
                    <p className="text-[12.5px] text-ink leading-relaxed">
                      {activeOppPlan.counterBudget}
                    </p>
                  </section>
                )}

                {/* Proposte del Piano Politico per argomento */}
                <section>
                  <h4 className="font-serif text-[16px] font-semibold text-ink mb-2">
                    Proposte principali nel piano ({activeOppPlan.proposals.length})
                  </h4>
                  {activeOppPlan.proposals.length > 0 ? (
                    <div className="space-y-2.5">
                      {activeOppPlan.proposals.map((prop, idx) => (
                        <article
                          key={`${prop.title}-${idx}`}
                          className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                            <span className="text-[9.5px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded">
                              {prop.area}
                            </span>
                            {prop.actRef && (
                              <span className="text-[10px] font-mono text-muted">
                                {prop.actRef}
                              </span>
                            )}
                          </div>
                          <h5 className="text-[13.5px] font-bold text-ink leading-snug">
                            {prop.title}
                          </h5>
                          <p className="text-[12px] text-muted leading-relaxed mt-1">
                            {prop.summary}
                          </p>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-white rounded-2xl border border-hairline p-4 text-center">
                      <p className="text-[12px] text-muted">
                        Nessun documento programmatico ufficiale caricato per questo partito.
                      </p>
                    </div>
                  )}
                </section>

                {/* Fonti + CTA domanda sul piano */}
                <div className="bg-paper rounded-2xl border border-hairline p-3.5 space-y-2.5">
                  <p className="text-[10.5px] text-muted">
                    Fonti:{' '}
                    {(activeOppPlan.sourcesUsed && activeOppPlan.sourcesUsed.length > 0
                      ? activeOppPlan.sourcesUsed.join(' • ')
                      : 'Camera • Senato • Programma Min. Interno')}
                    {activeOppPlan.updatedAt ? ` (agg. ${activeOppPlan.updatedAt})` : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      submitUniversalInput(
                        `Quali sono le proposte principali del piano politico di ${activeOppPlan.partyName} su fisco, lavoro e sanità rispetto al ${gov.fullName}?`
                      )
                    }
                    className="w-full py-2.5 px-3.5 rounded-xl bg-slateInst text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Chiedi a VotoChiaro sul piano di {activeOppPlan.partyName}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: APPROFONDISCI (CHIP MULTI-TEMA + DOMANDA SPECIFICA) */}
        {activeTab === 'approfondisci' && (
          <div className="space-y-4">
            <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
              <h3 className="font-serif text-[16px] font-semibold text-ink mb-1">
                Temi più chiesti sul {gov.fullName}
              </h3>
              <p className="text-[11.5px] text-muted mb-3">
                Tocca un argomento per ottenere una risposta verificata su fonti ufficiali.
              </p>
              <div className="space-y-2">
                {deepDiveQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => submitUniversalInput(q)}
                    className="w-full text-left bg-paper hover:bg-[#1E3A5F]/[0.06] border border-hairline rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 transition"
                  >
                    <span className="text-[12.5px] font-medium text-ink leading-snug">{q}</span>
                    <ArrowRight className="w-4 h-4 text-slateInst shrink-0" />
                  </button>
                ))}
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-tealInst/30 p-4 shadow-xs">
              <h4 className="font-serif text-[15.5px] font-semibold text-ink flex items-center gap-1.5 mb-1">
                <MessageSquare className="w-4 h-4 text-tealInst" />
                Hai un’altra domanda sul {gov.fullName}?
              </h4>
              <p className="text-[11.5px] text-muted mb-3">
                Chiedi su qualsiasi ambito (scuola, sanità, pensioni, politica estera, leggi proposte…).
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = customGovQuestion.trim();
                  if (!clean) return;
                  submitUniversalInput(`Sul ${gov.fullName}: ${clean}`);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={customGovQuestion}
                  onChange={(e) => setCustomGovQuestion(e.target.value)}
                  placeholder={`Es. Cosa ha fatto il ${gov.shortName} su...`}
                  className="flex-1 bg-paper border border-hairline focus:border-slateInst rounded-xl px-3 py-2 text-[12.5px] text-ink focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-slateInst text-white text-[12px] font-semibold shrink-0"
                >
                  Chiedi
                </button>
              </form>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export const GovernmentComparePage: React.FC = () => {
  const {
    governments,
    compareGovA,
    setCompareGovA,
    compareGovB,
    setCompareGovB,
    setGoverniView,
    canGoBack,
    backLabel,
    goBack,
    isSimple,
  } = useApp();

  const govA = governments[compareGovA];
  const govB = governments[compareGovB];

  return (
    <div className="animate-view pb-6">
      <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-hairline px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => goBack(() => setGoverniView('detail'))}
          className="flex items-center gap-1 text-[13px] font-medium text-slateInst"
        >
          <ChevronLeft className="w-4 h-4" />
          {canGoBack && backLabel ? backLabel : 'Governi'}
        </button>
        <ReadingModeSwitch />
      </div>

      <div className="px-4 pt-4">
        <div className="grid grid-cols-2 gap-2.5 mb-4">
          <div className="bg-white rounded-xl border border-slateInst/30 p-2.5">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slateInst mb-1">
              Governo A
            </label>
            <select
              value={compareGovA}
              onChange={(e) => setCompareGovA(e.target.value)}
              className="w-full bg-paper border border-hairline rounded-lg px-2 py-1.5 text-[12.5px] font-semibold text-ink"
            >
              {GOV_ORDER.map((id) => (
                <option key={id} value={id}>
                  {governments[id].shortName}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-muted mt-1.5">{govA.dates}</p>
          </div>

          <div className="bg-white rounded-xl border border-tealInst/35 p-2.5">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-tealInst mb-1">
              Governo B
            </label>
            <select
              value={compareGovB}
              onChange={(e) => setCompareGovB(e.target.value)}
              className="w-full bg-paper border border-hairline rounded-lg px-2 py-1.5 text-[12.5px] font-semibold text-ink"
            >
              {GOV_ORDER.map((id) => (
                <option key={id} value={id}>
                  {governments[id].shortName}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-muted mt-1.5">{govB.dates}</p>
          </div>
        </div>

        {isSimple ? (
          <>
            <h3 className="font-serif text-[17px] font-semibold text-ink mb-2.5">
              In sintesi: cosa è successo
            </h3>
            <div className="space-y-2.5 mb-5">
              {(
                [
                  { k: 'prezzi', label: 'Costo della vita' },
                  { k: 'lavoro', label: 'Lavoro' },
                  { k: 'conti', label: 'Conti dello Stato' },
                  { k: 'debito', label: 'Debito pubblico' },
                ] as const
              ).map((row) => (
                <div
                  key={row.k}
                  className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs"
                >
                  <p className="text-[12px] font-bold text-ink mb-2">{row.label}</p>
                  <div className="grid grid-cols-2 gap-2.5 text-[11.5px] leading-snug">
                    <div className="bg-paper rounded-xl p-2.5 border border-slateInst/20">
                      <p className="text-[10px] font-bold text-slateInst mb-1">{govA.shortName}</p>
                      <p className="text-ink">{govA.simpleCompare[row.k]}</p>
                    </div>
                    <div className="bg-paper rounded-xl p-2.5 border border-tealInst/25">
                      <p className="text-[10px] font-bold text-tealInst mb-1">{govB.shortName}</p>
                      <p className="text-ink">{govB.simpleCompare[row.k]}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <h3 className="font-serif text-[17px] font-semibold text-ink mb-2.5">
              Variazione nel mandato (Italia vs. UE)
            </h3>
            <div className="space-y-2.5 mb-5">
              {govA.metrics.map((mA, idx) => {
                const mB = govB.metrics[idx];
                const dA = +(mA.itOut - mA.itIn).toFixed(1);
                const dB = +(mB.itOut - mB.itIn).toFixed(1);
                const fmt = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
                return (
                  <div
                    key={mA.key}
                    className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs"
                  >
                    <p className="text-[12.5px] font-semibold text-ink mb-2.5">
                      {mA.glossary ? (
                        <GlossaryTerm termKey={mA.glossary} label={mA.label} />
                      ) : (
                        mA.label
                      )}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-paper rounded-xl p-2.5 border border-slateInst/20">
                        <p className="text-[10px] font-bold text-slateInst">{govA.shortName}</p>
                        <p className="font-mono text-[15px] font-bold text-ink num-tabular">
                          {fmt(dA)}{' '}
                          <span className="text-[10px] font-normal text-muted">{mA.unit}</span>
                        </p>
                        <p className="text-[10px] text-muted num-tabular">
                          {mA.itIn} → {mA.itOut}
                        </p>
                      </div>
                      <div className="bg-paper rounded-xl p-2.5 border border-tealInst/25">
                        <p className="text-[10px] font-bold text-tealInst">{govB.shortName}</p>
                        <p className="font-mono text-[15px] font-bold text-ink num-tabular">
                          {fmt(dB)}{' '}
                          <span className="text-[10px] font-normal text-muted">{mB.unit}</span>
                        </p>
                        <p className="text-[10px] text-muted num-tabular">
                          {mB.itIn} → {mB.itOut}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <h3 className="font-serif text-[17px] font-semibold text-ink mb-2">
          Chi ha emanato e cambiato cosa
        </h3>
        <div className="space-y-4">
          {[
            {
              gov: govA,
              color: 'text-slateInst',
              border: 'border-slateInst/25',
              pillBg: 'bg-[#1E3A5F]/[0.08]',
            },
            {
              gov: govB,
              color: 'text-tealInst',
              border: 'border-tealInst/30',
              pillBg: 'bg-[#0F766E]/[0.08]',
            },
          ].map(({ gov, color, border, pillBg }) => (
            <div key={gov.id}>
              <p className={`text-[11px] font-bold uppercase tracking-wider ${color} mb-2`}>
                Atti del {gov.fullName}
              </p>
              <div className="space-y-2">
                {gov.laws.map((l) => (
                  <div key={l.id} className={`bg-white rounded-xl border ${border} p-3`}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className={`text-[10px] font-bold ${color} ${pillBg} px-2 py-0.5 rounded`}>
                        {gov.shortName} • {l.actionType}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${l.statusCls}`}
                      >
                        {l.status}
                      </span>
                    </div>
                    <p className="text-[13px] font-bold text-ink">{l.title}</p>
                    <p className="text-[11.5px] text-muted mt-1 leading-relaxed">
                      {l.changeSummary}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
