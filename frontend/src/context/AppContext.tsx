import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  buildQaAnswer,
  CUSTOM_TOPICS_CATALOG,
  GOVERNMENTS,
  OPPOSITION_PLANS,
  POLITICIANS,
  VERIFICATIONS,
} from '../data/mockData';
import {
  ApiLimitError,
  askQuestionLive,
  fetchFeedLive,
  fetchGovernmentsLive,
  fetchOppositionPlansLive,
  fetchTopicsLive,
  sendFollowUpLive,
  startVideoVerificationLive,
  subscribeVerificationStream,
} from '../services/api';
import type {
  CustomTopic,
  DeepLinkItem,
  FollowUpMessage,
  Government,
  OppositionPartyPlan,
  PlanId,
  PoliticianListItem,
  QaAnswer,
  ReadingMode,
  TabId,
  UserProfile,
  VerificationItem,
} from '../types/polifact';

export type ActiveModal =
  | null
  | { type: 'source'; verificationId: string; claimIdx: number }
  | { type: 'story'; verificationId: string; claimIdx: number }
  | { type: 'topup' }
  | { type: 'topics' };

export interface NavSnapshot {
  activeTab: TabId;
  verificaView: 'home' | 'loading' | 'result' | 'qa' | 'topic';
  politiciView: 'list' | 'detail';
  governiView: 'detail' | 'compare';
  selectedGovId: string;
  compareGovA: string;
  compareGovB: string;
  currentPoliticianId: string | null;
  currentVerificationId: string;
  currentTopicId: string | null;
}

const DEFAULT_SNAP: NavSnapshot = {
  activeTab: 'verifica',
  verificaView: 'home',
  politiciView: 'list',
  governiView: 'detail',
  selectedGovId: 'meloni',
  compareGovA: 'conte2',
  compareGovB: 'meloni',
  currentPoliticianId: null,
  currentVerificationId: 'reel-lavoro-bilancio',
  currentTopicId: null,
};

function parseHashToSnapshot(rawHash: string): NavSnapshot {
  const clean = (rawHash || '').replace(/^#\/?/, '').trim();
  if (!clean || clean === 'home') return { ...DEFAULT_SNAP };

  const parts = clean.split('/').map((p) => decodeURIComponent(p));
  const head = parts[0];

  if (head === 'politico' && parts[1]) {
    return { ...DEFAULT_SNAP, activeTab: 'politici', politiciView: 'detail', currentPoliticianId: parts[1] };
  }
  if (head === 'politici') {
    return { ...DEFAULT_SNAP, activeTab: 'politici', politiciView: 'list' };
  }
  if (head === 'governo' && parts[1] && GOVERNMENTS[parts[1]]) {
    return { ...DEFAULT_SNAP, activeTab: 'governi', governiView: 'detail', selectedGovId: parts[1] };
  }
  if (head === 'governi') {
    return { ...DEFAULT_SNAP, activeTab: 'governi', governiView: 'detail' };
  }
  if (head === 'confronto') {
    const a = parts[1] && GOVERNMENTS[parts[1]] ? parts[1] : 'conte2';
    const b = parts[2] && GOVERNMENTS[parts[2]] ? parts[2] : 'meloni';
    return { ...DEFAULT_SNAP, activeTab: 'governi', governiView: 'compare', compareGovA: a, compareGovB: b };
  }
  if (head === 'dossier' && parts[1]) {
    return { ...DEFAULT_SNAP, activeTab: 'verifica', verificaView: 'topic', currentTopicId: parts[1] };
  }
  if (head === 'verifica' && parts[1] && VERIFICATIONS[parts[1]]) {
    return { ...DEFAULT_SNAP, activeTab: 'verifica', verificaView: 'result', currentVerificationId: parts[1] };
  }
  if (head === 'bussola') {
    return { ...DEFAULT_SNAP, activeTab: 'bussola' };
  }
  if (head === 'profilo') {
    return { ...DEFAULT_SNAP, activeTab: 'profilo' };
  }
  return { ...DEFAULT_SNAP };
}

function snapToHash(s: NavSnapshot): string {
  if (s.activeTab === 'profilo') return '#profilo';
  if (s.activeTab === 'bussola') return '#bussola';
  if (s.activeTab === 'politici') {
    if (s.politiciView === 'detail' && s.currentPoliticianId) {
      return `#politico/${encodeURIComponent(s.currentPoliticianId)}`;
    }
    return '#politici';
  }
  if (s.activeTab === 'governi') {
    if (s.governiView === 'compare') {
      return `#confronto/${encodeURIComponent(s.compareGovA)}/${encodeURIComponent(s.compareGovB)}`;
    }
    return `#governo/${encodeURIComponent(s.selectedGovId)}`;
  }
  // activeTab === 'verifica'
  if (s.verificaView === 'topic' && s.currentTopicId) {
    return `#dossier/${encodeURIComponent(s.currentTopicId)}`;
  }
  if (s.verificaView === 'result' && s.currentVerificationId) {
    return `#verifica/${encodeURIComponent(s.currentVerificationId)}`;
  }
  if (s.verificaView === 'qa') return '#risposta';
  return '#home';
}

function sameNavSnapshot(a: NavSnapshot, b: NavSnapshot): boolean {
  return (
    a.activeTab === b.activeTab &&
    a.verificaView === b.verificaView &&
    a.politiciView === b.politiciView &&
    a.governiView === b.governiView &&
    a.selectedGovId === b.selectedGovId &&
    a.compareGovA === b.compareGovA &&
    a.compareGovB === b.compareGovB &&
    a.currentPoliticianId === b.currentPoliticianId &&
    a.currentVerificationId === b.currentVerificationId &&
    a.currentTopicId === b.currentTopicId
  );
}

interface AppContextValue {
  activeTab: TabId;
  previousTab: TabId;
  canGoBack: boolean;
  backLabel: string | null;
  previousNavTab: TabId | null;
  goBack: (fallback?: () => void) => void;
  readingMode: ReadingMode;
  isSimple: boolean;
  isPaidPlan: boolean;
  isProPlan: boolean;
  user: UserProfile;
  userInitials: string;
  dailyRequestsUsed: number;
  freeDailyLimit: number;
  extraVideoCredits: number;
  limitWarningVisible: boolean;
  setLimitWarningVisible: (v: boolean) => void;

  // Verifica
  verifications: Record<string, VerificationItem>;
  verifyStep: number;
  verifyStepLabel: string;
  verifyError: string | null;
  verificaView: 'home' | 'loading' | 'result' | 'qa' | 'topic';
  currentVerificationId: string;
  currentQa: QaAnswer | null;
  currentTopicId: string | null;
  openTopicDossier: (topicId: string) => void;
  closeTopicDossier: () => void;
  searchInput: string;
  setSearchInput: (v: string) => void;
  submitUniversalInput: (raw?: string) => void;
  openVerification: (id: string, withLoading?: boolean) => void;
  handleDeepLink: (dl: DeepLinkItem) => void;

  // Follow-up chats
  reelFollowUps: Record<string, FollowUpMessage[]>;
  qaFollowUps: FollowUpMessage[];
  followUpLoading: boolean;
  pendingFollowUpQuestion: string | null;
  submitFollowUp: (mode: 'reel' | 'qa', contextId: string, question: string) => void;

  // Politici
  politiciView: 'list' | 'detail';
  setPoliticiView: (v: 'list' | 'detail') => void;
  currentPoliticianId: string | null;
  openPolitician: (id: string) => void;
  politicianDirectoryCache: Record<string, PoliticianListItem>;
  rememberPoliticians: (items: PoliticianListItem[]) => void;

  // Governi (collegati live al Backend Cloud Run / Firestore)
  governments: Record<string, Government>;
  updateGovernment: (gov: Government) => void;
  oppositionPlans: Record<string, OppositionPartyPlan>;
  updateOppositionPlan: (plan: OppositionPartyPlan) => void;
  backendConnected: boolean;
  governiView: 'detail' | 'compare';
  setGoverniView: (v: 'detail' | 'compare') => void;
  selectedGovId: string;
  setSelectedGovId: (id: string) => void;
  compareGovA: string;
  setCompareGovA: (id: string) => void;
  compareGovB: string;
  setCompareGovB: (id: string) => void;
  highlightLawId: string | null;
  clearHighlightLawId: () => void;

  // Personalizzazione sezioni & Dossier
  topicsCatalog: Record<string, CustomTopic>;
  updateTopicDossier: (topic: CustomTopic) => void;
  customTopics: string[];
  customUserCreatedTopics: Record<string, CustomTopic>;
  activeHomeTopic: string;
  setActiveHomeTopic: (id: string) => void;
  toggleCustomTopic: (id: string) => void;
  addProCustomTopic: (topic: CustomTopic) => void;

  // Salvati, Seguiti, Alert
  savedVerifications: string[];
  toggleSaveVerification: (id: string) => void;
  followedPoliticians: string[];
  toggleFollowPolitician: (id: string) => void;
  notifyComingSoon: Record<string, boolean>;
  toggleNotifyComingSoon: (id: string) => void;

  // Profilo, Piani, Ricariche
  switchTab: (tab: TabId, resetSubView?: boolean) => void;
  openProfilePage: () => void;
  setReadingMode: (mode: ReadingMode) => void;
  updateUserProfile: (patch: Partial<UserProfile>) => void;
  selectPlan: (plan: PlanId) => void;
  buyTopupPack: (videos: number, price: string) => void;
  resetDemoLimit: () => void;

  // Modali, Glossario, Toast
  activeModal: ActiveModal;
  setActiveModal: (m: ActiveModal) => void;
  activeGlossaryKey: string | null;
  setActiveGlossaryKey: (k: string | null) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSnapRef = useRef<NavSnapshot | null>(null);
  if (initialSnapRef.current === null) {
    initialSnapRef.current =
      typeof window !== 'undefined' ? parseHashToSnapshot(window.location.hash) : { ...DEFAULT_SNAP };
  }
  const initSnap = initialSnapRef.current;

  const [activeTab, setActiveTab] = useState<TabId>(initSnap.activeTab);
  const [previousTab, setPreviousTab] = useState<TabId>('verifica');
  const [readingMode, setReadingModeState] = useState<ReadingMode>('simple');

  const [user, setUser] = useState<UserProfile>({
    name: 'Marco Rossi',
    email: 'marco.rossi@esempio.it',
    plan: 'free',
    alertsEnabled: true,
  });

  const [dailyRequestsUsed, setDailyRequestsUsed] = useState(1);
  const freeDailyLimit = 2;
  const [extraVideoCredits, setExtraVideoCredits] = useState(0);
  const [limitWarningVisible, setLimitWarningVisible] = useState(false);

  const [verifications, setVerifications] = useState<Record<string, VerificationItem>>(VERIFICATIONS);
  const [verifyStep, setVerifyStep] = useState<number>(0);
  const [verifyStepLabel, setVerifyStepLabel] = useState<string>('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const verifyStreamCloseRef = useRef<(() => void) | null>(null);

  const [verificaView, setVerificaView] = useState<'home' | 'loading' | 'result' | 'qa' | 'topic'>(
    initSnap.verificaView
  );
  const [currentVerificationId, setCurrentVerificationId] = useState(initSnap.currentVerificationId);
  const [currentQa, setCurrentQa] = useState<QaAnswer | null>(null);
  const [currentTopicId, setCurrentTopicId] = useState<string | null>(initSnap.currentTopicId);
  const [searchInput, setSearchInput] = useState('');

  const [reelFollowUps, setReelFollowUps] = useState<Record<string, FollowUpMessage[]>>({});
  const [qaFollowUps, setQaFollowUps] = useState<FollowUpMessage[]>([]);
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [pendingFollowUpQuestion, setPendingFollowUpQuestion] = useState<string | null>(null);

  const [politiciView, setPoliticiViewState] = useState<'list' | 'detail'>(initSnap.politiciView);
  const [currentPoliticianId, setCurrentPoliticianId] = useState<string | null>(
    initSnap.currentPoliticianId
  );
  const [politicianDirectoryCache, setPoliticianDirectoryCache] = useState<
    Record<string, PoliticianListItem>
  >(() => {
    const initial: Record<string, PoliticianListItem> = {};
    for (const p of Object.values(POLITICIANS)) {
      initial[p.id] = {
        id: p.id,
        name: p.name,
        initials: p.initials,
        role: p.role,
        party: p.party,
        area: p.area,
        verificationsCount: p.verificationsCount,
      };
    }
    return initial;
  });

  const [governments, setGovernments] = useState<Record<string, Government>>(GOVERNMENTS);
  const [oppositionPlans, setOppositionPlans] =
    useState<Record<string, OppositionPartyPlan>>(OPPOSITION_PLANS);
  const [backendConnected, setBackendConnected] = useState(false);

  const [governiView, setGoverniViewState] = useState<'detail' | 'compare'>(initSnap.governiView);
  const [selectedGovId, setSelectedGovIdState] = useState(initSnap.selectedGovId);
  const [compareGovA, setCompareGovA] = useState(initSnap.compareGovA);
  const [compareGovB, setCompareGovB] = useState(initSnap.compareGovB);
  const [highlightLawId, setHighlightLawId] = useState<string | null>(null);

  const [topicsCatalog, setTopicsCatalog] =
    useState<Record<string, CustomTopic>>(CUSTOM_TOPICS_CATALOG);
  const [customTopics, setCustomTopics] = useState<string[]>(['immigrazione', 'manifestazioni']);
  const [customUserCreatedTopics, setCustomUserCreatedTopics] = useState<Record<string, CustomTopic>>({});
  const [activeHomeTopic, setActiveHomeTopic] = useState('tutti');

  const [savedVerifications, setSavedVerifications] = useState<string[]>([
    'reel-lavoro-bilancio',
    'reel-schlein-salari',
  ]);
  const [followedPoliticians, setFollowedPoliticians] = useState<string[]>(['meloni', 'conte']);
  const [notifyComingSoon, setNotifyComingSoon] = useState<Record<string, boolean>>({});

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [activeGlossaryKey, setActiveGlossaryKey] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // --- SPA Navigation History Stack + Browser Back/Swipe Sync ---
  const navStackRef = useRef<NavSnapshot[]>([initSnap]);
  const navIndexRef = useRef<number>(0);
  const [navVersion, setNavVersion] = useState(0);

  const applySnapshot = (snap: NavSnapshot) => {
    setActiveTab(snap.activeTab);
    setVerificaView(snap.verificaView);
    setPoliticiViewState(snap.politiciView);
    setGoverniViewState(snap.governiView);
    setSelectedGovIdState(snap.selectedGovId);
    setCompareGovA(snap.compareGovA);
    setCompareGovB(snap.compareGovB);
    setCurrentPoliticianId(snap.currentPoliticianId);
    setCurrentVerificationId(snap.currentVerificationId);
    setCurrentTopicId(snap.currentTopicId);
    setLimitWarningVisible(false);
    const scroller = document.querySelector('.mobile-scroll');
    if (scroller) scroller.scrollTop = 0;
  };

  const getCurrentSnap = (): NavSnapshot => ({
    activeTab,
    verificaView: verificaView === 'loading' ? 'result' : verificaView,
    politiciView,
    governiView,
    selectedGovId,
    compareGovA,
    compareGovB,
    currentPoliticianId,
    currentVerificationId,
    currentTopicId,
  });

  const commitNavigation = (patch: Partial<NavSnapshot>) => {
    const base = navStackRef.current[navIndexRef.current] || getCurrentSnap();
    const next: NavSnapshot = { ...base, ...patch };
    if (base.activeTab !== 'profilo' && next.activeTab === 'profilo') {
      setPreviousTab(base.activeTab);
    } else if (next.activeTab !== 'profilo') {
      setPreviousTab(next.activeTab);
    }

    applySnapshot(next);

    if (sameNavSnapshot(base, next)) return;

    const sliced = navStackRef.current.slice(0, navIndexRef.current + 1);
    sliced.push(next);
    if (sliced.length > 40) sliced.shift();
    navStackRef.current = sliced;
    navIndexRef.current = sliced.length - 1;
    setNavVersion((v) => v + 1);

    try {
      window.history.pushState(
        { polifactNav: true, stackIdx: navIndexRef.current, snap: next },
        '',
        snapToHash(next)
      );
    } catch {
      // ignore in restricted environments
    }
  };

  useEffect(() => {
    try {
      window.history.replaceState(
        { polifactNav: true, stackIdx: 0, snap: initSnap },
        '',
        snapToHash(initSnap)
      );
    } catch {
      // ignore
    }

    const onPopState = (event: PopStateEvent) => {
      const st = event.state as { polifactNav?: boolean; stackIdx?: number; snap?: NavSnapshot } | null;
      if (st && st.polifactNav && st.snap) {
        const idx = typeof st.stackIdx === 'number' ? st.stackIdx : Math.max(0, navIndexRef.current - 1);
        if (!navStackRef.current[idx]) {
          navStackRef.current[idx] = st.snap;
        }
        navIndexRef.current = Math.max(0, Math.min(idx, navStackRef.current.length - 1));
        applySnapshot(st.snap);
        setNavVersion((v) => v + 1);
      } else {
        const parsed = parseHashToSnapshot(window.location.hash);
        navIndexRef.current = Math.max(0, navIndexRef.current - 1);
        applySnapshot(parsed);
        setNavVersion((v) => v + 1);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const goBack = (fallback?: () => void) => {
    if (navIndexRef.current > 0) {
      window.history.back();
      return;
    }
    if (fallback) {
      fallback();
    } else {
      commitNavigation({ activeTab: 'verifica', verificaView: 'home' });
    }
  };

  const formatSnapLabel = (snap: NavSnapshot | undefined): string | null => {
    if (!snap) return null;
    if (snap.activeTab === 'profilo') return 'Profilo';
    if (snap.activeTab === 'bussola') return 'Bussola';
    if (snap.activeTab === 'politici') {
      if (snap.politiciView === 'detail' && snap.currentPoliticianId) {
        const pol =
          politicianDirectoryCache[snap.currentPoliticianId] ||
          POLITICIANS[snap.currentPoliticianId];
        if (pol?.name) {
          const words = pol.name.split(/\s+/);
          return words.length > 1 ? words[words.length - 1] : pol.name;
        }
        return 'Politico';
      }
      return 'Politici';
    }
    if (snap.activeTab === 'governi') {
      if (snap.governiView === 'compare') return 'Confronto';
      const g = governments[snap.selectedGovId];
      return g ? `Gov. ${g.shortName}` : 'Governi';
    }
    if (snap.verificaView === 'topic' && snap.currentTopicId) {
      const t = topicsCatalog[snap.currentTopicId] || customUserCreatedTopics[snap.currentTopicId];
      if (t?.name) return t.name.length > 16 ? `${t.name.slice(0, 15)}…` : t.name;
      return 'Dossier';
    }
    if (snap.verificaView === 'result') return 'Verifica';
    if (snap.verificaView === 'qa') return 'Risposta';
    return 'Home';
  };

  void navVersion;
  const canGoBack = navIndexRef.current > 0;
  const prevSnap = canGoBack ? navStackRef.current[navIndexRef.current - 1] : undefined;
  const backLabel = formatSnapLabel(prevSnap);
  const previousNavTab = prevSnap ? prevSnap.activeTab : null;

  const isSimple = readingMode === 'simple';
  const isPaidPlan = user.plan === 'cittadino' || user.plan === 'pro';
  const isProPlan = user.plan === 'pro';

  useEffect(() => {
    let active = true;
    fetchGovernmentsLive()
      .then((liveGovs) => {
        if (!active) return;
        setGovernments(liveGovs);
        setBackendConnected(true);
      })
      .catch(() => {
        // Fallback silenzioso ai dati locali se il backend è offline
      });
    fetchTopicsLive()
      .then((liveTopics) => {
        if (!active) return;
        setTopicsCatalog((prev) => ({ ...prev, ...liveTopics }));
      })
      .catch(() => {
        // Fallback silenzioso ai dossier locali
      });
    fetchOppositionPlansLive()
      .then((livePlans) => {
        if (!active) return;
        setOppositionPlans((prev) => ({ ...prev, ...livePlans }));
      })
      .catch(() => {
        // Fallback silenzioso ai piani locali
      });
    fetchFeedLive()
      .then((liveFeed) => {
        if (!active || liveFeed.length === 0) return;
        setVerifications((prev) => {
          const next = { ...prev };
          for (const item of liveFeed) {
            next[item.id] = item;
          }
          return next;
        });
      })
      .catch(() => {
        // Fallback silenzioso al feed locale
      });
    return () => {
      active = false;
      verifyStreamCloseRef.current?.();
    };
  }, []);

  const parts = (user.name || 'U').trim().split(/\s+/);
  const userInitials = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'U';

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const switchTab = (tab: TabId, resetSubView = true) => {
    const patch: Partial<NavSnapshot> = { activeTab: tab };
    if (resetSubView) {
      if (tab === 'verifica') patch.verificaView = 'home';
      if (tab === 'politici') patch.politiciView = 'list';
      if (tab === 'governi') patch.governiView = 'detail';
    }
    commitNavigation(patch);
  };

  const setPoliticiView = (v: 'list' | 'detail') => {
    commitNavigation({ activeTab: 'politici', politiciView: v });
  };

  const setGoverniView = (v: 'detail' | 'compare') => {
    commitNavigation({ activeTab: 'governi', governiView: v });
  };

  const setSelectedGovId = (id: string) => {
    commitNavigation({ activeTab: 'governi', governiView: 'detail', selectedGovId: id });
  };

  const openProfilePage = () => {
    commitNavigation({ activeTab: 'profilo' });
  };

  const setReadingMode = (mode: ReadingMode) => {
    setReadingModeState(mode);
    showToast(mode === 'simple' ? 'Vista "In sintesi" attiva' : 'Vista "Numeri e dati" attiva');
  };

  const openVerification = (id: string, withLoading = false) => {
    commitNavigation({
      activeTab: 'verifica',
      verificaView: 'result',
      currentVerificationId: id,
    });
    if (!withLoading) return;
    setVerificaView('loading');
    window.setTimeout(() => {
      setVerificaView((curr) => (curr === 'loading' ? 'result' : curr));
    }, 2050);
  };

  const submitUniversalInput = (raw?: string) => {
    const val = (raw ?? searchInput).trim();
    if (!val) {
      showToast('Incolla un link Reel o scrivi una domanda.');
      return;
    }

    let usedTopupPack = false;
    if (!isPaidPlan && dailyRequestsUsed >= freeDailyLimit) {
      if (extraVideoCredits > 0) {
        usedTopupPack = true;
        setExtraVideoCredits((c) => c - 1);
        showToast(`Usato 1 video dal pacchetto ricarica (livello Cittadino 6 min • residui: ${extraVideoCredits - 1})`);
      } else {
        setLimitWarningVisible(true);
        return;
      }
    } else {
      setDailyRequestsUsed((c) => c + 1);
    }

    setLimitWarningVisible(false);
    const isUrl = /(http|www\.|instagram|tiktok|youtu\.?be|x\.com|reel)/i.test(val);
    if (isUrl) {
      // Il pulsante rapido demo "Prova su un Reel vero" resta istantaneo per l'onboarding
      if (val.includes('Cx92kL8pQ1a')) {
        setVerifyStep(0);
        setVerifyStepLabel('');
        setVerifyError(null);
        openVerification('reel-lavoro-bilancio', true);
        return;
      }

      // Video/Reel reale: invia a Backend -> Cloud Tasks -> polifact-worker + SSE live!
      verifyStreamCloseRef.current?.();
      setVerifyError(null);
      setVerifyStep(1);
      const effectiveTier =
        user.plan === 'pro'
          ? 'pro'
          : user.plan === 'cittadino' || usedTopupPack || extraVideoCredits > 0
          ? 'cittadino'
          : 'free';
      const maxMin = effectiveTier === 'pro' ? 15 : effectiveTier === 'cittadino' ? 6 : 3;
      setVerifyStepLabel(`Invio link alla pipeline (fino a ${maxMin} min)…`);
      setActiveTab('verifica');
      setVerificaView('loading');

      startVideoVerificationLive(val, {
        planHint: effectiveTier,
        usingPack: usedTopupPack || (!isPaidPlan && extraVideoCredits > 0),
      })
        .then((res) => {
          if (res.cached && res.data && Array.isArray(res.data.claims) && res.data.claims.length > 0) {
            setVerifications((prev) => ({ ...prev, [res.data!.id]: res.data! }));
            showToast('Video già in archivio (0s)');
            openVerification(res.data.id, false);
            return;
          }
          if (res.status === 'failed') {
            setVerifyError(
              res.detail ||
                'Il worker di analisi video non è ancora attivo sul server. Completa il Passo 6.3.'
            );
            return;
          }
          verifyStreamCloseRef.current = subscribeVerificationStream(res.verification_id, {
            onStep: (st, label) => {
              setVerifyStep(st);
              setVerifyStepLabel(label);
            },
            onDone: (item) => {
              setVerifications((prev) => ({ ...prev, [item.id]: item }));
              openVerification(item.id, false);
            },
            onError: (msg) => {
              setVerifyError(msg);
            },
          });
        })
        .catch((err) => {
          if (err instanceof ApiLimitError) {
            setVerificaView('home');
            setLimitWarningVisible(true);
            return;
          }
          setVerifyError(
            'Impossibile avviare la verifica di questo link in questo momento. Riprova o scrivi la frase detta nel video.'
          );
        });
    } else {
      setQaFollowUps([]);
      setCurrentQa({
        question: val,
        badge: 'Verifica in corso su fonti ufficiali…',
        points: ['Sto consultando i dati ufficiali Eurostat e ISTAT per prepararti la risposta...'],
        deepLinks: [],
      });
      commitNavigation({ activeTab: 'verifica', verificaView: 'qa' });

      askQuestionLive(val)
        .then((liveAnswer) => {
          setCurrentQa(liveAnswer);
        })
        .catch((err) => {
          if (err instanceof ApiLimitError) {
            setVerificaView('home');
            setLimitWarningVisible(true);
            return;
          }
          setCurrentQa(buildQaAnswer(val));
        });
    }
  };

  const handleDeepLink = (dl: DeepLinkItem) => {
    if (dl.type === 'gov' && dl.govId) {
      commitNavigation({ activeTab: 'governi', governiView: 'detail', selectedGovId: dl.govId });
    } else if (dl.type === 'law' && dl.govId && dl.lawId) {
      setHighlightLawId(dl.lawId);
      commitNavigation({ activeTab: 'governi', governiView: 'detail', selectedGovId: dl.govId });
    } else if (dl.type === 'compare' && dl.govA && dl.govB) {
      commitNavigation({
        activeTab: 'governi',
        governiView: 'compare',
        compareGovA: dl.govA,
        compareGovB: dl.govB,
      });
    } else if (dl.type === 'politician' && dl.politicianId) {
      openPolitician(dl.politicianId);
    }
  };

  const submitFollowUp = (mode: 'reel' | 'qa', contextId: string, question: string) => {
    const cleanQ = question.trim();
    if (!cleanQ || followUpLoading) return;

    const existingThread = mode === 'reel' ? reelFollowUps[contextId] || [] : qaFollowUps;
    const historyPayload = existingThread.slice(-6).map((m) => ({ q: m.q, a: m.a }));

    let pageTopic = '';
    if (mode === 'qa' && currentQa) {
      pageTopic = [
        `Domanda iniziale: ${currentQa.question}`,
        currentQa.intro ? `Sintesi: ${currentQa.intro}` : '',
        currentQa.points?.length ? `Punti principali: ${currentQa.points.join(' | ')}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    } else if (mode === 'reel') {
      const v = verifications[contextId] || VERIFICATIONS[contextId];
      if (v) {
        pageTopic = `Video verificato di ${v.politicianName}: ${v.title}. Affermazioni: ${v.claims
          .map((c) => `${c.quote} -> ${c.simpleExplanation}`)
          .join(' | ')}`;
      }
    }

    const appendMsg = (reply: Omit<FollowUpMessage, 'q'>) => {
      const msg: FollowUpMessage = { q: cleanQ, ...reply };
      if (mode === 'reel') {
        setReelFollowUps((prev) => ({ ...prev, [contextId]: [...(prev[contextId] || []), msg] }));
      } else {
        setQaFollowUps((prev) => [...prev, msg]);
      }
    };

    setPendingFollowUpQuestion(cleanQ);
    setFollowUpLoading(true);
    sendFollowUpLive(mode, contextId, cleanQ, pageTopic, historyPayload)
      .then((reply) => appendMsg(reply))
      .catch(() => {
        const low = cleanQ.toLowerCase();
        if (low.includes('esempio') || low.includes('pratico') || low.includes('semplice')) {
          appendMsg({
            a: 'Ecco un esempio concreto: immagina il bilancio dello Stato come quello di una grande famiglia. Le tasse sono le entrate mensili, mentre ospedali, scuole e bonus sono le uscite. Qui confrontiamo le parole del politico direttamente con l’estratto conto ufficiale pubblicato da ISTAT e Ministero dell’Economia.',
            source: 'Sintesi PoliFact • Fonti ISTAT & MEF',
          });
        } else {
          appendMsg({
            a: 'Servizio momentaneamente occupato: riprova tra qualche secondo per ricevere i dati ufficiali su questo approfondimento.',
            source: 'PoliFact',
          });
        }
      })
      .finally(() => {
        setFollowUpLoading(false);
        setPendingFollowUpQuestion(null);
      });
  };

  const openPolitician = (id: string) => {
    commitNavigation({
      activeTab: 'politici',
      politiciView: 'detail',
      currentPoliticianId: id,
    });
  };

  const rememberPoliticians = (items: PoliticianListItem[]) => {
    setPoliticianDirectoryCache((prev) => {
      const next = { ...prev };
      for (const item of items) {
        if (item.id) next[item.id] = item;
      }
      return next;
    });
  };

  const toggleCustomTopic = (id: string) => {
    setCustomTopics((prev) => {
      if (prev.includes(id)) {
        if (activeHomeTopic === id) setActiveHomeTopic('tutti');
        return prev.filter((t) => t !== id);
      }
      return [...prev, id];
    });
  };

  const openTopicDossier = (topicId: string) => {
    setActiveHomeTopic(topicId);
    commitNavigation({
      activeTab: 'verifica',
      verificaView: 'topic',
      currentTopicId: topicId,
    });
  };

  const closeTopicDossier = () => {
    commitNavigation({ activeTab: 'verifica', verificaView: 'home' });
  };

  const updateGovernment = (gov: Government) => {
    setGovernments((prev) => ({ ...prev, [gov.id]: gov }));
  };

  const updateOppositionPlan = (plan: OppositionPartyPlan) => {
    setOppositionPlans((prev) => ({ ...prev, [plan.id]: plan }));
  };

  const updateTopicDossier = (topic: CustomTopic) => {
    setTopicsCatalog((prev) => ({ ...prev, [topic.id]: topic }));
    setCustomUserCreatedTopics((prev) =>
      prev[topic.id] ? { ...prev, [topic.id]: topic } : prev
    );
  };

  const addProCustomTopic = (topic: CustomTopic) => {
    setTopicsCatalog((prev) => ({ ...prev, [topic.id]: topic }));
    setCustomUserCreatedTopics((prev) => ({ ...prev, [topic.id]: topic }));
    setCustomTopics((prev) => (prev.includes(topic.id) ? prev : [...prev, topic.id]));
    setActiveHomeTopic(topic.id);
    setActiveModal(null);
    commitNavigation({
      activeTab: 'verifica',
      verificaView: 'topic',
      currentTopicId: topic.id,
    });
    showToast(`Dossier Pro "${topic.name}" creato!`);
  };

  const toggleSaveVerification = (id: string) => {
    setSavedVerifications((prev) => {
      const exists = prev.includes(id);
      showToast(exists ? 'Rimossa dalle salvate' : 'Salvata nella Bussola');
      return exists ? prev.filter((x) => x !== id) : [...prev, id];
    });
  };

  const toggleFollowPolitician = (id: string) => {
    setFollowedPoliticians((prev) => {
      const exists = prev.includes(id);
      showToast(exists ? 'Non segui più questo profilo' : 'Aggiunto ai Politici seguiti');
      return exists ? prev.filter((x) => x !== id) : [...prev, id];
    });
  };

  const toggleNotifyComingSoon = (id: string) => {
    setNotifyComingSoon((prev) => {
      const next = !prev[id];
      showToast(next ? 'Interesse registrato! Ti avviseremo al lancio' : 'Avviso disattivato');
      return { ...prev, [id]: next };
    });
  };

  const updateUserProfile = (patch: Partial<UserProfile>) => {
    setUser((prev) => ({ ...prev, ...patch }));
    showToast('Dati profilo salvati');
  };

  const selectPlan = (plan: PlanId) => {
    setUser((prev) => ({ ...prev, plan }));
    setLimitWarningVisible(false);
    const labels: Record<PlanId, string> = {
      free: 'Piano Free',
      cittadino: 'Piano Cittadino',
      pro: 'Piano Pro',
    };
    showToast(`Passato a ${labels[plan]}`);
  };

  const buyTopupPack = (videos: number, price: string) => {
    setExtraVideoCredits((c) => c + videos);
    setLimitWarningVisible(false);
    setActiveModal(null);
    showToast(`+${videos} video aggiunti (${price})`);
  };

  const resetDemoLimit = () => {
    setDailyRequestsUsed(0);
    setLimitWarningVisible(false);
    showToast('Contatore richieste azzerato');
  };

  // Ensure catalog is referenced cleanly
  void CUSTOM_TOPICS_CATALOG;

  return (
    <AppContext.Provider
      value={{
        activeTab,
        previousTab,
        canGoBack,
        backLabel,
        previousNavTab,
        goBack,
        readingMode,
        isSimple,
        isPaidPlan,
        isProPlan,
        user,
        userInitials,
        dailyRequestsUsed,
        freeDailyLimit,
        extraVideoCredits,
        limitWarningVisible,
        setLimitWarningVisible,
        verifications,
        verifyStep,
        verifyStepLabel,
        verifyError,
        verificaView,
        currentVerificationId,
        currentQa,
        currentTopicId,
        openTopicDossier,
        closeTopicDossier,
        searchInput,
        setSearchInput,
        submitUniversalInput,
        openVerification,
        handleDeepLink,
        reelFollowUps,
        qaFollowUps,
        followUpLoading,
        pendingFollowUpQuestion,
        submitFollowUp,
        politiciView,
        setPoliticiView,
        currentPoliticianId,
        openPolitician,
        politicianDirectoryCache,
        rememberPoliticians,
        governments,
        updateGovernment,
        oppositionPlans,
        updateOppositionPlan,
        backendConnected,
        governiView,
        setGoverniView,
        selectedGovId,
        setSelectedGovId,
        compareGovA,
        setCompareGovA,
        compareGovB,
        setCompareGovB,
        highlightLawId,
        clearHighlightLawId: () => setHighlightLawId(null),
        topicsCatalog,
        updateTopicDossier,
        customTopics,
        customUserCreatedTopics,
        activeHomeTopic,
        setActiveHomeTopic,
        toggleCustomTopic,
        addProCustomTopic,
        savedVerifications,
        toggleSaveVerification,
        followedPoliticians,
        toggleFollowPolitician,
        notifyComingSoon,
        toggleNotifyComingSoon,
        switchTab,
        openProfilePage,
        setReadingMode,
        updateUserProfile,
        selectPlan,
        buyTopupPack,
        resetDemoLimit,
        activeModal,
        setActiveModal,
        activeGlossaryKey,
        setActiveGlossaryKey,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
