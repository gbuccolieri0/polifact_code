import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  GitBranch,
  GraduationCap,
  Landmark,
  Loader2,
  MessageSquare,
  RefreshCw,
  Scale,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { POLITICIANS, VERDICT_META } from '../data/mockData';
import { useApp } from '../context/AppContext';
import {
  enrichPoliticianLive,
  enrichPoliticianVotesLive,
  fetchPoliticianDetailLive,
  fetchPoliticiansLive,
} from '../services/api';
import type {
  InstitutionalRole,
  Politician,
  PoliticianDetailTab,
  PoliticianListItem,
} from '../types/polifact';
import { GlossaryTerm, ProfileAvatarButton, ReadingModeSwitch } from '../components/CommonUI';

type DetailTopicTab = PoliticianDetailTab;

const PoliticianAvatar: React.FC<{
  name: string;
  initials: string;
  photoUrl?: string | null;
  size?: 'md' | 'lg';
}> = ({ name, initials, photoUrl, size = 'md' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const dim = size === 'lg' ? 'w-14 h-14 text-[19px]' : 'w-12 h-12 text-[15px]';

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`${dim} rounded-full object-cover bg-paper border border-hairline shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-full bg-paper border border-hairline flex items-center justify-center font-serif font-bold text-slateInst shrink-0`}
    >
      {initials}
    </div>
  );
};

function capitalizeFirst(s: string): string {
  const clean = (s || '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function dedupeRoles(roles: InstitutionalRole[]): InstitutionalRole[] {
  const seen = new Set<string>();
  const out: InstitutionalRole[] = [];
  for (const r of roles) {
    const key = `${(r.role || '').toLowerCase()}|${r.from || ''}|${r.to || ''}`;
    if (!seen.has(key) && r.role) {
      seen.add(key);
      out.push(r);
    }
  }
  return out;
}

function billStatusBadgeClass(status?: string): string {
  const low = (status || '').toLowerCase();
  if (low.includes('approvat')) return 'badge-confermato';
  if (low.includes('respint')) return 'badge-smentito';
  if (low.includes('modificat')) return 'badge-impreciso';
  return 'bg-slateInst/10 text-slateInst border border-slateInst/20';
}

export const PoliticiansListPage: React.FC = () => {
  const {
    followedPoliticians,
    openPolitician,
    rememberPoliticians,
    submitUniversalInput,
  } = useApp();

  const [query, setQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState<'Tutti' | 'Governo' | 'Opposizione'>('Tutti');
  const [chamberFilter, setChamberFilter] = useState<'Tutte' | 'Camera' | 'Senato'>('Tutte');
  const [onlyWithVotes, setOnlyWithVotes] = useState<boolean>(false);

  const localFallbackList = useMemo<PoliticianListItem[]>(
    () =>
      Object.values(POLITICIANS).map((p) => ({
        id: p.id,
        name: p.name,
        initials: p.initials,
        role: p.role,
        party: p.party,
        area: p.area,
        votesCount: p.votesVsWords.length,
        verificationsCount: p.verificationsCount,
      })),
    []
  );

  const [items, setItems] = useState<PoliticianListItem[]>(localFallbackList);
  const [totalInDb, setTotalInDb] = useState<number>(localFallbackList.length);
  const [matchedCount, setMatchedCount] = useState<number>(localFallbackList.length);
  const [loading, setLoading] = useState<boolean>(true);
  const [usingLiveDb, setUsingLiveDb] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetchPoliticiansLive({
        q: query,
        area: areaFilter,
        chamber: chamberFilter,
        has_votes: onlyWithVotes,
        limit: 40,
      })
        .then((res) => {
          if (cancelled) return;
          setItems(res.items);
          setTotalInDb(res.total);
          setMatchedCount(res.matched);
          setUsingLiveDb(true);
          rememberPoliticians(res.items);
        })
        .catch(() => {
          if (cancelled) return;
          const qLow = query.trim().toLowerCase();
          const filteredLocal = localFallbackList.filter((p) => {
            const matchArea = areaFilter === 'Tutti' || p.area === areaFilter;
            const matchVotes = !onlyWithVotes || (p.votesCount || 0) > 0;
            const matchQ =
              !qLow ||
              p.name.toLowerCase().includes(qLow) ||
              p.party.toLowerCase().includes(qLow) ||
              p.role.toLowerCase().includes(qLow);
            return matchArea && matchVotes && matchQ;
          });
          setItems(filteredLocal);
          setTotalInDb(localFallbackList.length);
          setMatchedCount(filteredLocal.length);
          setUsingLiveDb(false);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, query ? 220 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, areaFilter, chamberFilter, onlyWithVotes, localFallbackList]);

  return (
    <div className="animate-view px-4 pt-4 pb-6">
      <header className="flex items-center justify-between mb-4">
        <div>
          <h1 className="font-serif text-[22px] font-bold text-ink leading-tight">Politici</h1>
          <p className="text-[12px] text-muted mt-0.5">
            {usingLiveDb
              ? `${totalInDb} parlamentari XIX Legislatura • Storia, leggi e voti.`
              : 'Storia di partito, leggi proposte e voti in Aula.'}
          </p>
        </div>
        <ProfileAvatarButton />
      </header>

      <div className="flex items-center gap-2 bg-white border border-hairline focus-within:border-slateInst rounded-xl px-3 py-2.5 mb-3 shadow-xs">
        <Search className="w-4 h-4 text-muted shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            usingLiveDb
              ? `Cerca tra ${totalInDb} deputati e senatori, partiti o ruoli...`
              : 'Cerca per nome, carica o partito...'
          }
          className="w-full bg-transparent text-[13px] text-ink focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="text-[11px] text-muted hover:text-ink px-1"
          >
            ✕
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 mb-2 flex-wrap">
        {(['Tutti', 'Governo', 'Opposizione'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setAreaFilter(f)}
            className={`px-3 py-1.5 rounded-full text-[11.5px] font-medium border transition ${
              areaFilter === f
                ? 'bg-slateInst text-white border-slateInst'
                : 'bg-white text-muted border-hairline'
            }`}
          >
            {f}
          </button>
        ))}

        <span className="w-px h-4 bg-hairline mx-0.5" />

        {(['Tutte', 'Camera', 'Senato'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setChamberFilter(c)}
            className={`px-2.5 py-1.5 rounded-full text-[11.5px] font-medium border transition ${
              chamberFilter === c
                ? 'bg-tealInst text-white border-tealInst'
                : 'bg-white text-muted border-hairline'
            }`}
          >
            {c === 'Tutte' ? 'Camera + Senato' : c}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setOnlyWithVotes((v) => !v)}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11.5px] font-semibold border transition ${
            onlyWithVotes
              ? 'bg-slateInst text-white border-slateInst'
              : 'bg-white text-slateInst border-slateInst/30 hover:bg-slateInst/5'
          }`}
        >
          <Scale className="w-3 h-3" />
          Parole vs. Voti
        </button>
      </div>

      <div className="flex items-center justify-between text-[11px] text-muted mb-3 px-0.5">
        <span>
          {loading
            ? 'Ricerca in corso…'
            : matchedCount > items.length
            ? `Mostrati ${items.length} di ${matchedCount} parlamentari (usa la ricerca per filtrare)`
            : `${matchedCount} ${matchedCount === 1 ? 'parlamentare trovato' : 'parlamentari trovati'}`}
        </span>
        {usingLiveDb && (
          <span className="text-[10px] font-medium text-tealInst">Open Data XIX Leg.</span>
        )}
      </div>

      <div className="space-y-2.5">
        {items.map((p) => {
          const followed = followedPoliticians.includes(p.id);
          return (
            <article
              key={p.id}
              onClick={() => openPolitician(p.id)}
              className="bg-white rounded-2xl border border-hairline p-3.5 flex items-center gap-3 shadow-xs hover:border-slateInst/40 transition cursor-pointer"
            >
              <PoliticianAvatar name={p.name} initials={p.initials} photoUrl={p.photoUrl} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[14px] font-semibold text-ink truncate">{p.name}</h3>
                  {followed && (
                    <span className="text-[9.5px] font-semibold text-tealInst bg-tealInst/10 px-1.5 py-0.5 rounded shrink-0">
                      Seguito
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-muted truncate">{p.role}</p>
                <div className="flex items-center flex-wrap gap-1.5 mt-1.5">
                  <span className="text-[10.5px] font-medium text-ink/85 bg-paper border border-hairline px-2 py-0.5 rounded-md truncate max-w-[165px]">
                    {p.party}
                  </span>
                  {p.chamber && (
                    <span className="text-[10px] font-medium text-slateInst bg-slateInst/5 border border-slateInst/15 px-1.5 py-0.5 rounded-md">
                      {p.chamber}
                    </span>
                  )}
                  {p.changedParty && (p.partyCount || 0) > 1 && (
                    <span className="text-[10px] font-medium text-amber-800 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded-md">
                      {p.partyCount} partiti
                    </span>
                  )}
                  {(p.votesCount || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-tealInst bg-tealInst/10 border border-tealInst/20 px-1.5 py-0.5 rounded-md">
                      <Scale className="w-2.5 h-2.5" />
                      {p.votesCount} Parole vs. Voti
                    </span>
                  )}
                  {p.verificationsCount > 0 && (
                    <span className="text-[10px] text-muted">{p.verificationsCount} verifiche</span>
                  )}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted shrink-0" />
            </article>
          );
        })}

        {!loading && items.length === 0 && (
          <div className="bg-white rounded-2xl border border-hairline p-5 text-center space-y-3">
            <p className="text-[13px] text-muted">
              Nessun parlamentare della XIX Legislatura trovato per «{query}».
            </p>
            {query.trim().length >= 3 && (
              <button
                type="button"
                onClick={() => submitUniversalInput(`Chi è e cosa ha fatto ${query.trim()}?`)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slateInst text-white text-[12px] font-semibold"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Chiedi a VotoChiaro su «{query.trim()}»
              </button>
            )}
          </div>
        )}

        {!loading && items.length > 0 && query.trim().length >= 3 && (
          <div className="bg-paper rounded-xl border border-hairline p-3 flex items-center justify-between gap-2">
            <p className="text-[11.5px] text-muted">
              Vuoi una sintesi completa su «{query.trim()}»?
            </p>
            <button
              type="button"
              onClick={() => submitUniversalInput(`Cosa ha fatto in politica ${query.trim()}?`)}
              className="text-[11.5px] font-semibold text-slateInst shrink-0 inline-flex items-center gap-1"
            >
              Chiedi a VotoChiaro <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const PoliticianDetailPage: React.FC = () => {
  const {
    currentPoliticianId,
    politicianInitialTab,
    setPoliticiView,
    canGoBack,
    backLabel,
    goBack,
    followedPoliticians,
    toggleFollowPolitician,
    isSimple,
    openVerification,
    politicianDirectoryCache,
    rememberPoliticians,
    oppositionPlans,
    submitUniversalInput,
    switchTab,
    showToast,
  } = useApp();

  const [politician, setPolitician] = useState<Politician | null>(() =>
    currentPoliticianId && POLITICIANS[currentPoliticianId]
      ? POLITICIANS[currentPoliticianId]
      : null
  );
  const [loadingDetail, setLoadingDetail] = useState<boolean>(true);
  const [activeTopic, setActiveTopic] = useState<DetailTopicTab>(politicianInitialTab || 'voti');
  const [showAllRoles, setShowAllRoles] = useState<boolean>(false);
  const [enrichingBills, setEnrichingBills] = useState<boolean>(false);
  const [enrichingVotes, setEnrichingVotes] = useState<boolean>(false);

  useEffect(() => {
    if (!currentPoliticianId) return;
    let cancelled = false;
    setActiveTopic(politicianInitialTab || 'voti');
    setShowAllRoles(false);

    // Mostra subito anteprima locale o dalla cache lista mentre carica il documento completo
    const local = POLITICIANS[currentPoliticianId];
    const cached = politicianDirectoryCache[currentPoliticianId];
    if (local) {
      setPolitician(local);
    } else if (cached) {
      setPolitician({
        id: cached.id,
        name: cached.name,
        initials: cached.initials,
        role: cached.role,
        party: cached.party,
        area: cached.area,
        chamber: cached.chamber,
        photoUrl: cached.photoUrl,
        changedParty: cached.changedParty,
        legislature: 'XIX Legislatura (2022–oggi)',
        verificationsCount: cached.verificationsCount,
        votesVsWords: [],
        history: [],
      });
    } else {
      setPolitician(null);
    }

    setLoadingDetail(true);
    fetchPoliticianDetailLive(currentPoliticianId)
      .then((liveDoc) => {
        if (cancelled) return;
        setPolitician(liveDoc);
        rememberPoliticians([
          {
            id: liveDoc.id,
            name: liveDoc.name,
            initials: liveDoc.initials,
            role: liveDoc.role,
            party: liveDoc.party,
            area: liveDoc.area,
            chamber: liveDoc.chamber,
            photoUrl: liveDoc.photoUrl,
            changedParty: liveDoc.changedParty,
            partyCount: liveDoc.partyHistory?.length || 0,
            verificationsCount: liveDoc.verificationsCount,
          },
        ]);
      })
      .catch(() => {
        // Mantiene eventuale fallback locale già caricato
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentPoliticianId, politicianInitialTab]);

  if (!currentPoliticianId) {
    return <PoliticiansListPage />;
  }

  if (!politician && loadingDetail) {
    return (
      <div className="animate-view px-4 pt-12 pb-8 text-center space-y-3">
        <Loader2 className="w-6 h-6 animate-spin text-slateInst mx-auto" />
        <p className="text-[13px] text-muted">Caricamento scheda parlamentare…</p>
      </div>
    );
  }

  if (!politician) {
    return <PoliticiansListPage />;
  }

  const p = politician;
  const followed = followedPoliticians.includes(p.id);
  const partyHistory = p.partyHistory || [];
  const institutionalRoles = dedupeRoles(p.institutionalRoles || []);
  const visibleRoles = showAllRoles ? institutionalRoles : institutionalRoles.slice(0, 5);
  const proposedBills = p.proposedBills || [];
  const votesVsWords = p.votesVsWords || [];
  const history = p.history || [];

  const partyLow = (p.party || '').toLowerCase();
  const matchingOppPlan =
    p.area === 'Opposizione'
      ? Object.values(oppositionPlans).find((plan) => {
          if (plan.id === 'pd') return partyLow.includes('democratic');
          if (plan.id === 'm5s') return partyLow.includes('5 stelle') || partyLow.includes('m5s');
          if (plan.id === 'avs')
            return (
              partyLow.includes('verdi') ||
              partyLow.includes('sinistra') ||
              partyLow.includes('avs')
            );
          if (plan.id === 'azione') return partyLow.includes('azione');
          if (plan.id === 'iv') return partyLow.includes('italia viva');
          if (plan.id === 'piu-europa') return partyLow.includes('europa');
          return false;
        })
      : undefined;

  const handleEnrichBills = () => {
    if (enrichingBills) return;
    setEnrichingBills(true);
    enrichPoliticianLive(p.id)
      .then((updated) => {
        setPolitician(updated);
        if ((updated.proposedBills || []).length > 0) {
          showToast('Proposte di legge recuperate e salvate in archivio');
        } else {
          showToast('Nessuna proposta di legge trovata sui portali ufficiali');
        }
      })
      .catch(() => {
        showToast('Servizio momentaneamente non raggiungibile, riprova tra poco');
      })
      .finally(() => setEnrichingBills(false));
  };

  const handleEnrichVotes = (force = false) => {
    if (enrichingVotes) return;
    setEnrichingVotes(true);
    enrichPoliticianVotesLive(p.id, force)
      .then((updated) => {
        setPolitician(updated);
        if ((updated.votesVsWords || []).length > 0) {
          showToast(`Trovati ${updated.votesVsWords.length} confronti Parole vs. Voti`);
        } else {
          showToast('Nessun confronto voto-dichiarazione documentato trovato per questo parlamentare');
        }
      })
      .catch(() => {
        showToast('Impossibile interrogare Camera/Senato in questo momento');
      })
      .finally(() => setEnrichingVotes(false));
  };

  const topicTabs: { id: DetailTopicTab; label: string; count?: number; icon: React.ReactNode }[] = [
    {
      id: 'voti',
      label: 'Parole vs. Voti',
      count: votesVsWords.length || undefined,
      icon: <Scale className="w-3.5 h-3.5" />,
    },
    {
      id: 'storia',
      label: 'Partiti e storia',
      count: partyHistory.length || undefined,
      icon: <GitBranch className="w-3.5 h-3.5" />,
    },
    {
      id: 'leggi',
      label: 'Leggi proposte',
      count: proposedBills.length || undefined,
      icon: <FileText className="w-3.5 h-3.5" />,
    },
    {
      id: 'verifiche',
      label: 'Verifiche',
      count: history.length || undefined,
      icon: <UserCheck className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="animate-view pb-8">
      {/* Top Bar */}
      <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-hairline px-4 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => goBack(() => setPoliticiView('list'))}
          className="flex items-center gap-1 text-[13px] font-medium text-slateInst shrink-0 max-w-[110px]"
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
          <span className="truncate">{canGoBack && backLabel ? backLabel : 'Politici'}</span>
        </button>
        <ReadingModeSwitch />
        <button
          type="button"
          onClick={() => toggleFollowPolitician(p.id)}
          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
            followed
              ? 'bg-tealInst text-white'
              : 'bg-white border border-hairline text-slateInst'
          }`}
        >
          {followed ? '✓ Seguito' : '+ Segui'}
        </button>
      </div>

      <div className="px-4 pt-4">
        {/* Hero Card */}
        <div className="bg-white rounded-2xl border border-hairline p-4 mb-3 shadow-xs">
          <div className="flex items-center gap-3.5">
            <PoliticianAvatar
              name={p.name}
              initials={p.initials}
              photoUrl={p.photoUrl}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-[20px] font-bold text-ink leading-tight">
                {p.name}
              </h2>
              <p className="text-[12px] font-medium text-slateInst mt-0.5">{p.role}</p>
              <p className="text-[11px] text-muted mt-0.5">
                {p.party} • {p.area}
                {p.chamber ? ` • ${p.chamber}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-1.5 mt-3 pt-3 border-t border-hairline/70">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slateInst bg-slateInst/5 border border-slateInst/15 px-2 py-0.5 rounded-full">
              <Landmark className="w-3 h-3" />
              {p.legislature || 'XIX Legislatura'}
            </span>
            {partyHistory.length > 1 ? (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                <GitBranch className="w-3 h-3" />
                {partyHistory.length} partiti nella carriera
              </span>
            ) : (
              partyHistory.length === 1 && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
                  1 partito registrato
                </span>
              )
            )}
            {p.birthYear && (
              <span className="text-[10.5px] text-muted bg-paper border border-hairline px-2 py-0.5 rounded-full">
                Classe {p.birthYear}
              </span>
            )}
          </div>
        </div>

        {/* Topic Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-3">
          {topicTabs.map((t) => {
            const active = activeTopic === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTopic(t.id)}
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
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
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

        {loadingDetail && (
          <div className="flex items-center gap-2 text-[11.5px] text-muted mb-3 px-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-slateInst" />
            Aggiornamento dati da archivio parlamentare…
          </div>
        )}

        {/* TAB 1: STORIA E PARTITI */}
        {activeTopic === 'storia' && (
          <div className="space-y-4">
            {/* Percorso nei partiti */}
            <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h3 className="font-serif text-[16px] font-semibold text-ink flex items-center gap-1.5">
                  <GitBranch className="w-4 h-4 text-slateInst" />
                  Storia di partito
                </h3>
                {partyHistory.length > 1 && (
                  <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                    Cambio partito
                  </span>
                )}
              </div>

              {partyHistory.length > 0 ? (
                <>
                  <p className="text-[12px] text-muted mb-3 leading-relaxed">
                    {partyHistory.length > 1
                      ? `Nei registri pubblici risultano ${partyHistory.length} appartenenze politiche nel corso della carriera.`
                      : 'Nei registri pubblici risulta un unico partito di appartenenza.'}
                  </p>
                  <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-hairline">
                    {[...partyHistory].reverse().map((ph, idx) => (
                      <div key={`${ph.party}-${idx}`} className="relative">
                        <span
                          className={`absolute -left-5 top-1.5 w-3.5 h-3.5 rounded-full border-2 ${
                            ph.isCurrent
                              ? 'bg-tealInst border-white ring-2 ring-tealInst/30'
                              : 'bg-paper border-slateInst/40'
                          }`}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-ink">{ph.party}</span>
                          {ph.isCurrent && (
                            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-tealInst bg-tealInst/10 px-1.5 py-0.5 rounded shrink-0">
                              Attuale
                            </span>
                          )}
                        </div>
                        {(ph.from || ph.to) && (
                          <p className="text-[11px] font-mono text-muted mt-0.5">
                            {ph.from || '—'} → {ph.to || (ph.isCurrent ? 'oggi' : '—')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-[12px] text-muted leading-relaxed">
                  Partito attuale: <strong className="text-ink">{p.party}</strong>. Nessuna
                  appartenenza precedente documentata nei dati Open Data.
                </p>
              )}
            </section>

            {/* Piano politico del partito (se Opposizione con dati ufficiali) */}
            {matchingOppPlan && (
              <section className="bg-white rounded-2xl border border-tealInst/30 p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-[16px] font-semibold text-ink flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-tealInst" />
                    Piano politico ({matchingOppPlan.shortName})
                  </h3>
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
                    Opposizione
                  </span>
                </div>
                <p className="text-[12px] text-ink/90 leading-relaxed">
                  {matchingOppPlan.planSummary}
                </p>
                {matchingOppPlan.proposals.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {matchingOppPlan.proposals.slice(0, 3).map((prop, idx) => (
                      <div
                        key={idx}
                        className="bg-paper rounded-xl border border-hairline/80 px-3 py-2"
                      >
                        <p className="text-[9.5px] font-bold uppercase tracking-wider text-slateInst">
                          {prop.area}
                        </p>
                        <p className="text-[12px] font-semibold text-ink leading-snug">
                          {prop.title}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => switchTab('governi', true)}
                  className="w-full py-2 rounded-xl bg-[#1E3A5F]/[0.07] text-[11.5px] font-semibold text-slateInst"
                >
                  Vedi piano completo e contromanovra in Governi → Opposizione
                </button>
              </section>
            )}

            {/* Incarichi istituzionali */}
            <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
              <h3 className="font-serif text-[16px] font-semibold text-ink flex items-center gap-1.5 mb-2.5">
                <Building2 className="w-4 h-4 text-slateInst" />
                Incarichi istituzionali e legislature
              </h3>
              {visibleRoles.length > 0 ? (
                <>
                  <div className="space-y-2.5">
                    {visibleRoles.map((r, idx) => (
                      <div
                        key={`${r.role}-${idx}`}
                        className="bg-paper rounded-xl border border-hairline/80 px-3 py-2 flex items-start justify-between gap-2"
                      >
                        <p className="text-[12.5px] text-ink leading-snug">
                          {capitalizeFirst(r.role)}
                        </p>
                        {(r.from || r.to) && (
                          <span className="text-[10.5px] font-mono text-muted whitespace-nowrap shrink-0 mt-0.5">
                            {r.from || ''}
                            {r.from && r.to ? '–' : ''}
                            {r.to || ''}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                  {institutionalRoles.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setShowAllRoles((v) => !v)}
                      className="mt-3 w-full py-2 rounded-xl bg-paper border border-hairline text-[11.5px] font-semibold text-slateInst"
                    >
                      {showAllRoles
                        ? 'Mostra meno incarichi'
                        : `Mostra tutti gli incarichi (${institutionalRoles.length})`}
                    </button>
                  )}
                </>
              ) : (
                <p className="text-[12px] text-muted">
                  Incarico corrente: {p.role} ({p.legislature}).
                </p>
              )}
            </section>

            {/* Profilo, Formazione & Professione */}
            <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs space-y-3">
              <h3 className="font-serif text-[16px] font-semibold text-ink flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-slateInst" />
                Profilo e percorso
              </h3>
              <div className="grid grid-cols-1 gap-2.5 text-[12px]">
                {(p.birthYear || p.birthPlace) && (
                  <div className="bg-paper rounded-xl p-2.5 border border-hairline/80">
                    <p className="text-[10px] uppercase font-bold text-muted mb-0.5">
                      Anno e luogo di nascita
                    </p>
                    <p className="text-ink font-medium">
                      {[p.birthYear, p.birthPlace].filter(Boolean).join(' • ')}
                    </p>
                  </div>
                )}

                {p.education && p.education.length > 0 && (
                  <div className="bg-paper rounded-xl p-2.5 border border-hairline/80">
                    <p className="text-[10px] uppercase font-bold text-muted mb-0.5 flex items-center gap-1">
                      <GraduationCap className="w-3 h-3" />
                      Formazione
                    </p>
                    <p className="text-ink">{p.education.join(' • ')}</p>
                  </div>
                )}

                {p.occupations && p.occupations.length > 0 && (
                  <div className="bg-paper rounded-xl p-2.5 border border-hairline/80">
                    <p className="text-[10px] uppercase font-bold text-muted mb-0.5 flex items-center gap-1">
                      <Briefcase className="w-3 h-3" />
                      Professioni e attività
                    </p>
                    <p className="text-ink">
                      {p.occupations.map(capitalizeFirst).join(' • ')}
                    </p>
                  </div>
                )}
              </div>
              <p className="text-[10.5px] text-muted pt-1">
                Fonte dati anagrafici e di partito: {p.source || 'Open Data Parlamento / Wikidata'}.
              </p>
            </section>
          </div>
        )}

        {/* TAB 2: LEGGI PROPOSTE */}
        {activeTopic === 'leggi' && (
          <div className="space-y-3">
            {p.parliamentarySummary && (
              <div className="bg-slateInst/5 border border-slateInst/15 rounded-2xl p-3.5">
                <p className="text-[10px] uppercase font-bold tracking-wider text-slateInst mb-1">
                  Sintesi attività legislativa
                </p>
                <p className="text-[12.5px] text-ink leading-relaxed">{p.parliamentarySummary}</p>
              </div>
            )}

            {proposedBills.length > 0 ? (
              <div className="space-y-2.5">
                {proposedBills.map((bill, idx) => (
                  <article
                    key={`${bill.title}-${idx}`}
                    className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <h4 className="font-serif text-[14.5px] font-semibold text-ink leading-snug">
                        {bill.title}
                      </h4>
                      {bill.status && (
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${billStatusBadgeClass(
                            bill.status
                          )}`}
                        >
                          {bill.status}
                        </span>
                      )}
                    </div>
                    {bill.year && (
                      <p className="text-[10.5px] font-mono text-muted mb-1.5">Anno: {bill.year}</p>
                    )}
                    <p className="text-[12px] text-muted leading-relaxed">{bill.summary}</p>
                  </article>
                ))}
                <p className="text-[10.5px] text-muted px-1">
                  Fonti ufficiali: Camera dei Deputati, Senato della Repubblica e Normattiva.
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-hairline p-5 text-center space-y-3 shadow-xs">
                <FileText className="w-7 h-7 text-slateInst/70 mx-auto" />
                <div>
                  <h4 className="font-serif text-[15px] font-semibold text-ink">
                    Proposte di legge da caricare
                  </h4>
                  <p className="text-[12px] text-muted mt-1 leading-relaxed">
                    Possiamo consultare in diretta i portali di Camera, Senato e Normattiva per
                    elencare le proposte di legge firmate da <strong>{p.name}</strong> e salvarle
                    qui per tutti.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={enrichingBills}
                  onClick={handleEnrichBills}
                  className="w-full py-2.5 px-4 rounded-xl bg-slateInst text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {enrichingBills ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Consultazione Camera e Senato…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Cerca leggi proposte su Camera/Senato
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PAROLE VS. VOTI */}
        {activeTopic === 'voti' && (
          <div className="space-y-3">
            {votesVsWords.length > 0 ? (
              votesVsWords.map((vw) => (
                <div
                  key={vw.topic}
                  className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-[12.5px] font-semibold text-slateInst">{vw.topic}</span>
                    <span
                      className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                        vw.alignment === 'Coerente' ? 'badge-confermato' : 'badge-impreciso'
                      }`}
                    >
                      {vw.alignment}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mb-2.5">
                    <div className="bg-paper rounded-xl p-2.5 border border-hairline">
                      <p className="text-[9.5px] uppercase font-bold text-muted mb-1">Ha detto</p>
                      <p className="font-serif text-[12px] text-ink leading-snug italic">
                        {vw.saidQuote}
                      </p>
                    </div>
                    <div className="bg-paper rounded-xl p-2.5 border border-slateInst/20">
                      <p className="text-[9.5px] uppercase font-bold text-slateInst mb-1">
                        Ha votato
                      </p>
                      {isSimple ? (
                        <>
                          <p className="text-[12px] font-semibold text-ink leading-snug">
                            {vw.voteSimple}
                          </p>
                          <p className="text-[9.5px] text-muted mt-1.5">{vw.voteDate}</p>
                        </>
                      ) : (
                        <>
                          <p className="text-[12.5px] font-bold text-ink">{vw.voteOutcome}</p>
                          <p className="text-[10.5px] text-muted leading-tight mt-1">
                            {vw.voteAct}
                          </p>
                          <p className="text-[9.5px] text-muted mt-1.5">{vw.voteDate}</p>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-[12px] text-muted leading-relaxed">
                    {isSimple ? vw.simpleNote : vw.techNote}{' '}
                    {!isSimple && vw.glossaryKey && (
                      <span className="ml-1">
                        (<GlossaryTerm termKey={vw.glossaryKey} />)
                      </span>
                    )}
                  </p>
                  <div className="mt-2.5 pt-2 border-t border-hairline/70 flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-mono text-muted truncate">{vw.voteAct}</span>
                    {vw.sourceUrl && (
                      <a
                        href={vw.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-tealInst hover:underline shrink-0"
                      >
                        Apri atto ufficiale
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="bg-white rounded-2xl border border-hairline p-5 text-center space-y-3 shadow-xs">
                <Scale className="w-7 h-7 text-slateInst/70 mx-auto" />
                <div>
                  <h4 className="font-serif text-[15px] font-semibold text-ink">
                    Confronti Parole vs. Voti da caricare
                  </h4>
                  <p className="text-[12px] text-muted mt-1 leading-relaxed">
                    Consultiamo gli atti ufficiali di Camera, Senato e Normattiva per verificare
                    come ha votato <strong>{p.name}</strong> rispetto alle sue dichiarazioni
                    pubbliche e salviamo il confronto qui per tutti.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={enrichingVotes}
                  onClick={() => handleEnrichVotes(false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-slateInst text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {enrichingVotes ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Consultazione atti Camera/Senato…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Cerca confronti Parole vs. Voti
                    </>
                  )}
                </button>
              </div>
            )}

            {votesVsWords.length > 0 && (
              <button
                type="button"
                disabled={enrichingVotes}
                onClick={() => handleEnrichVotes(true)}
                className="w-full py-2 px-3 rounded-xl bg-white border border-hairline hover:border-slateInst/40 text-[11.5px] font-semibold text-slateInst inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${enrichingVotes ? 'animate-spin' : ''}`} />
                {enrichingVotes ? 'Ricerca nuovi atti…' : 'Aggiorna confronti da Camera/Senato'}
              </button>
            )}
          </div>
        )}

        {/* TAB 4: VERIFICHE */}
        {activeTopic === 'verifiche' && (
          <div className="space-y-2.5">
            {history.length > 0 ? (
              history.map((h, idx) => {
                const vm = VERDICT_META[h.verdict];
                return (
                  <div
                    key={idx}
                    onClick={() => h.verificationId && openVerification(h.verificationId, false)}
                    className={`bg-white rounded-xl border border-hairline p-3 ${
                      h.verificationId ? 'cursor-pointer hover:border-slateInst/40' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[10.5px] text-muted">{h.date}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${vm.cls}`}
                      >
                        {vm.label}
                      </span>
                    </div>
                    <p className="font-serif text-[13.5px] text-ink leading-snug">{h.quote}</p>
                  </div>
                );
              })
            ) : (
              <div className="bg-white rounded-2xl border border-hairline p-5 text-center space-y-3 shadow-xs">
                <UserCheck className="w-7 h-7 text-slateInst/70 mx-auto" />
                <p className="text-[12px] text-muted leading-relaxed">
                  Non ci sono ancora frasi verificate da video per {p.name}.
                </p>
              </div>
            )}
          </div>
        )}

        {/* CTA Approfondimento AI sul parlamentare */}
        <div className="mt-5 bg-white rounded-2xl border border-hairline p-3.5 flex items-center justify-between gap-3 shadow-xs">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-ink flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-tealInst shrink-0" />
              Vuoi sapere di più su {p.name}?
            </p>
            <p className="text-[11px] text-muted mt-0.5">
              Fai una domanda libera su voti, incarichi o proposte in Parlamento.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              submitUniversalInput(
                `Quali sono le principali proposte e posizioni parlamentari di ${p.name}?`
              )
            }
            className="px-3 py-2 rounded-xl bg-slateInst text-white text-[11.5px] font-semibold whitespace-nowrap shrink-0"
          >
            Chiedi →
          </button>
        </div>
      </div>
    </div>
  );
};
