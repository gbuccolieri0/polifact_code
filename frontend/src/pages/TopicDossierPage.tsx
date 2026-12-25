import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileDown,
  FileText,
  Landmark,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { VERDICT_META, VERIFICATIONS } from '../data/mockData';
import { useApp } from '../context/AppContext';
import { enrichTopicLive } from '../services/api';
import { exportTopicPdf } from '../utils/exportPdf';
import { ReadingModeSwitch } from '../components/CommonUI';

type DossierTab = 'dati' | 'leggi' | 'governi' | 'domande';

function lawStatusCls(status?: string): string {
  const low = (status || '').toLowerCase();
  if (low.includes('vigore')) return 'badge-confermato';
  if (low.includes('sospes')) return 'badge-smentito';
  if (low.includes('modificat')) return 'badge-impreciso';
  return 'bg-slateInst/10 text-slateInst border border-slateInst/20';
}

export const TopicDossierPage: React.FC = () => {
  const {
    currentTopicId,
    topicsCatalog,
    customUserCreatedTopics,
    updateTopicDossier,
    closeTopicDossier,
    canGoBack,
    backLabel,
    goBack,
    isSimple,
    isProPlan,
    requestPlanOrPack,
    handleDeepLink,
    openVerification,
    submitUniversalInput,
    showToast,
  } = useApp();

  const allTopics = { ...topicsCatalog, ...customUserCreatedTopics };
  const topic = currentTopicId ? allTopics[currentTopicId] : null;

  const [activeTab, setActiveTab] = useState<DossierTab>('dati');
  const [refreshing, setRefreshing] = useState(false);
  const [topicQuestion, setTopicQuestion] = useState('');

  useEffect(() => {
    setActiveTab('dati');
    setTopicQuestion('');
  }, [currentTopicId]);

  if (!topic) {
    closeTopicDossier();
    return null;
  }

  const metrics = topic.metrics || [];
  const latestLaws = topic.latestLaws || [];
  const govTimeline = topic.governmentsTimeline || [];
  const keyQuestions = topic.keyQuestions || [];
  const relatedVerifications = (topic.relatedVerificationIds || [])
    .map((id) => VERIFICATIONS[id])
    .filter(Boolean);

  const handleRefreshDossier = () => {
    if (refreshing) return;
    setRefreshing(true);
    enrichTopicLive(topic.id)
      .then((updated) => {
        updateTopicDossier(updated);
        showToast(`Dossier "${topic.name}" aggiornato da fonti ufficiali`);
      })
      .catch(() => {
        showToast('Impossibile aggiornare ora, riprova tra poco');
      })
      .finally(() => setRefreshing(false));
  };

  const tabs: { id: DossierTab; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'dati', label: 'Dati e trend', count: metrics.length || undefined, icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'leggi', label: 'Leggi in corso', count: latestLaws.length || undefined, icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'governi', label: 'I Governi', count: govTimeline.length || undefined, icon: <Landmark className="w-3.5 h-3.5" /> },
    { id: 'domande', label: 'Domande', count: keyQuestions.length || undefined, icon: <MessageSquare className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="animate-view pb-8">
      {/* Top sticky bar */}
      <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-hairline px-4 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => goBack(closeTopicDossier)}
          className="flex items-center gap-1 text-[13px] font-medium text-slateInst shrink-0 max-w-[110px]"
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
          <span className="truncate">{canGoBack && backLabel ? backLabel : 'Home'}</span>
        </button>
        <ReadingModeSwitch />
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!isProPlan) {
                requestPlanOrPack('pro', 'Piano Pro (Export PDF)', '€12,99/mese');
                return;
              }
              exportTopicPdf(topic);
              showToast('Dossier PDF pronto: scegli "Salva come PDF"');
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-hairline text-[10.5px] font-semibold text-slateInst hover:border-slateInst/40"
          >
            <FileDown className="w-3 h-3 text-tealInst" />
            <span>PDF</span>
            {!isProPlan && <Lock className="w-2.5 h-2.5 text-muted" />}
          </button>
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefreshDossier}
            title="Aggiorna novità ufficiali"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-hairline text-[10.5px] font-semibold text-slateInst hover:border-slateInst/40 disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="px-4 pt-4 space-y-3">
        {/* Hero Dossier */}
        <section className="bg-white rounded-2xl border border-tealInst/30 p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
              Dossier • {topic.category}
            </span>
            {topic.updatedAt && (
              <span className="text-[10px] font-mono text-muted">Agg. {topic.updatedAt}</span>
            )}
          </div>
          <h1 className="font-serif text-[21px] font-bold text-ink leading-tight mt-1.5">
            {topic.name}
          </h1>
          <p className="text-[12px] text-muted mt-1 leading-relaxed">{topic.desc}</p>
          <div className="mt-2.5 pt-2.5 border-t border-hairline/70 flex items-center justify-between gap-2 flex-wrap">
            <p className="text-[10.5px] font-medium text-slateInst">
              Fonti ufficiali: {topic.source}
            </p>
            {topic.sourceUrl && (
              <a
                href={topic.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-tealInst hover:underline shrink-0"
              >
                Apri portale dati
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </section>

        {/* 4 Tab Tematici del Dossier */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {tabs.map((t) => {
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

        {/* TAB 1: DATI E TREND */}
        {activeTab === 'dati' && (
          <div className="space-y-3.5">
            <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs space-y-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-tealInst">
                {isSimple ? 'Il quadro oggi' : 'Sintesi tecnica e fonti'}
              </p>
              <p className="text-[13px] text-ink leading-relaxed">
                {isSimple ? topic.simpleText : topic.highlight || topic.simpleText}
              </p>
              {topic.trendNote && (
                <div className="bg-paper rounded-xl border border-hairline p-3 flex items-start gap-2">
                  <TrendingUp className="w-4 h-4 text-slateInst shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slateInst mb-0.5">
                      Andamento e confronto UE
                    </p>
                    <p className="text-[12px] text-muted leading-relaxed">{topic.trendNote}</p>
                  </div>
                </div>
              )}
            </section>

            {metrics.length > 0 && (
              <section>
                <h3 className="font-serif text-[16px] font-semibold text-ink mb-2">
                  Indicatori chiave ufficiali
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {metrics.map((m, idx) => (
                    <div
                      key={`${m.label}-${idx}`}
                      className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs"
                    >
                      <p className="text-[10.5px] text-muted leading-snug">{m.label}</p>
                      <p className="font-mono text-[17px] font-bold text-slateInst num-tabular mt-1 leading-tight">
                        {m.value}
                      </p>
                      <p className="text-[10.5px] text-tealInst font-medium mt-1 leading-snug">
                        {m.delta}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('leggi')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#1E3A5F]/[0.07] text-[12px] font-semibold text-slateInst flex items-center justify-center gap-1.5"
            >
              Vedi le leggi vigenti e i decreti in discussione ({latestLaws.length})
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* TAB 2: LEGGI E NOVITÀ IN CORSO */}
        {activeTab === 'leggi' && (
          <div className="space-y-3">
            {latestLaws.length > 0 ? (
              latestLaws.map((law, idx) => (
                <article
                  key={`${law.title}-${idx}`}
                  className="bg-white rounded-2xl border border-hairline p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <h4 className="font-serif text-[15px] font-bold text-ink leading-snug">
                      {law.title}
                    </h4>
                    {law.status && (
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${lawStatusCls(
                          law.status
                        )}`}
                      >
                        {law.status}
                      </span>
                    )}
                  </div>
                  {law.year && (
                    <p className="text-[10.5px] font-mono text-muted mb-1.5">Anno: {law.year}</p>
                  )}
                  <p className="text-[12.5px] text-muted leading-relaxed">{law.summary}</p>
                </article>
              ))
            ) : (
              <div className="bg-white rounded-2xl border border-hairline p-5 text-center space-y-2">
                <p className="text-[12.5px] text-muted">
                  Nessun decreto caricato ancora per questa sezione.
                </p>
              </div>
            )}

            {/* Pulsante aggiornamento live 14gg */}
            <div className="bg-paper rounded-2xl border border-hairline p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-ink">
                  Vuoi controllare le ultime novità di Parlamento e Normattiva?
                </p>
                <p className="text-[11px] text-muted mt-0.5">
                  Aggiorna dati e DDL in corso (salvati per tutti per 14 giorni).
                </p>
              </div>
              <button
                type="button"
                disabled={refreshing}
                onClick={handleRefreshDossier}
                className="px-3 py-2 rounded-xl bg-slateInst text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
              >
                {refreshing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {refreshing ? 'Carico…' : 'Aggiorna'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: COSA HANNO FATTO I GOVERNI SU QUESTO TEMA */}
        {activeTab === 'governi' && (
          <div className="space-y-3">
            <p className="text-[12px] text-muted px-0.5 leading-relaxed">
              Come hanno affrontato il tema <strong className="text-ink">{topic.name}</strong> gli
              ultimi governi italiani. Tocca un governo per aprire la sua scheda completa.
            </p>
            {govTimeline.length > 0 ? (
              <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-px before:bg-hairline">
                {govTimeline.map((item, idx) => (
                  <div key={`${item.govName}-${idx}`} className="relative">
                    <span
                      className={`absolute -left-5 top-4 w-3.5 h-3.5 rounded-full border-2 ${
                        idx === govTimeline.length - 1
                          ? 'bg-tealInst border-white ring-2 ring-tealInst/30'
                          : 'bg-paper border-slateInst/50'
                      }`}
                    />
                    <button
                      type="button"
                      disabled={!item.govId}
                      onClick={() =>
                        item.govId &&
                        handleDeepLink({
                          type: 'gov',
                          govId: item.govId,
                          label: item.govName,
                          sub: item.period,
                        })
                      }
                      className={`w-full text-left bg-white rounded-2xl border border-hairline p-3.5 shadow-xs transition ${
                        item.govId ? 'hover:border-slateInst/40 cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div>
                          <span className="text-[13.5px] font-bold text-ink">{item.govName}</span>
                          <span className="text-[10.5px] font-mono text-muted ml-2">
                            {item.period}
                          </span>
                        </div>
                        {item.govId && <ChevronRight className="w-4 h-4 text-slateInst shrink-0" />}
                      </div>
                      <p className="text-[12px] text-muted leading-relaxed">{item.action}</p>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-hairline p-5 text-center">
                <p className="text-[12px] text-muted mb-3">
                  Premi Aggiorna per ricostruire cosa ha fatto ogni governo su {topic.name}.
                </p>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={handleRefreshDossier}
                  className="px-4 py-2 rounded-xl bg-slateInst text-white text-[12px] font-semibold"
                >
                  {refreshing ? 'Aggiornamento…' : 'Carica cronologia Governi'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: VERIFICHE E DOMANDE SUL TEMA */}
        {activeTab === 'domande' && (
          <div className="space-y-4">
            {relatedVerifications.length > 0 && (
              <section>
                <h3 className="font-serif text-[16px] font-semibold text-ink mb-2">
                  Video verificati su questo tema
                </h3>
                <div className="space-y-2">
                  {relatedVerifications.map((v) => {
                    const vm = VERDICT_META[v.headlineVerdict];
                    return (
                      <article
                        key={v.id}
                        onClick={() => openVerification(v.id, false)}
                        className="bg-white rounded-2xl border border-hairline p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:border-slateInst/40"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-slateInst">
                            {v.politicianName}
                          </p>
                          <p className="font-serif text-[14px] font-semibold text-ink leading-snug mt-0.5">
                            {v.headlineQuestion}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${vm.cls}`}
                          >
                            {vm.label}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {keyQuestions.length > 0 && (
              <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
                <h3 className="font-serif text-[16px] font-semibold text-ink mb-1">
                  Domande frequenti su {topic.name}
                </h3>
                <p className="text-[11.5px] text-muted mb-3">
                  Tocca una domanda per ricevere subito i dati ufficiali verificati.
                </p>
                <div className="space-y-2">
                  {keyQuestions.map((q) => (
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
            )}

            <section className="bg-white rounded-2xl border border-tealInst/30 p-4 shadow-xs">
              <h4 className="font-serif text-[15.5px] font-semibold text-ink mb-1">
                Fai una domanda specifica su {topic.name}
              </h4>
              <p className="text-[11.5px] text-muted mb-3">
                Cerchiamo prima nei dati ufficiali archiviati, poi su Parlamento, ISTAT e Normattiva.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = topicQuestion.trim();
                  if (!clean) return;
                  submitUniversalInput(`Su ${topic.name}: ${clean}`);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={topicQuestion}
                  onChange={(e) => setTopicQuestion(e.target.value)}
                  placeholder={`Chiedi su ${topic.name.toLowerCase()}...`}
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
