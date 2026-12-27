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
  adminSwitchPlanLive,
  ApiAuthError,
  ApiLimitError,
  askQuestionLive,
  clearQaHistoryLive,
  deleteMeLive,
  deleteQaHistoryItemLive,
  fetchFeedLive,
  fetchGovernmentsLive,
  fetchMeLive,
  fetchOppositionPlansLive,
  fetchQaHistoryLive,
  fetchTopicsLive,
  fetchVerificationByIdLive,
  patchMeLive,
  sendFollowUpLive,
  startVideoVerificationLive,
  subscribeVerificationStream,
  type RemoteUserProfile,
} from '../services/api';
import { signOutUser, subscribeAuthState } from '../services/firebase';
import type {
  CustomTopic,
  DeepLinkItem,
  FollowUpMessage,
  Government,
  GuestTrialInfo,
  OffTopicNotice,
  OppositionPartyPlan,
  PlanId,
  PoliticianDetailTab,
  PoliticianListItem,
  QaAnswer,
  QaHistoryItem,
  ReadingMode,
  TabId,
  UsageSummary,
  UserProfile,
  VerificationItem,
} from '../types/polifact';

export type ActiveModal =
  | null
  | { type: 'source'; verificationId: string; claimIdx: number }
  | { type: 'story'; verificationId: string; claimIdx: number }
  | { type: 'topup' }
  | { type: 'topics' }
  | { type: 'usage' }
  | { type: 'history' }
  | { type: 'legal'; initialTab?: 'privacy' | 'terms' }
  | { type: 'auth'; initialMode?: 'login' | 'signup' | 'reset'; reason?: string }
  | { type: 'feedback' }
  | {
      type: 'waitlist';
      planId: 'cittadino' | 'pro' | 'pack-5' | 'pack-10' | 'pack-20';
      label: string;
      price: string;
    };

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

function parseLocationToSnapshot(pathname: string, rawHash: string): NavSnapshot {
  const pathClean = (pathname || '').replace(/^\/+|\/+$/g, '').trim();
  const hashClean = (rawHash || '').replace(/^#\/?/, '').trim();
  const clean = pathClean && pathClean !== 'index.html' && pathClean !== 'share' ? pathClean : hashClean;
  if (!clean || clean === 'home') return { ...DEFAULT_SNAP };

  const parts = clean.split('/').map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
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
  if (head === 'verifica' && parts[1]) {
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

function snapToPath(s: NavSnapshot): string {
  if (s.activeTab === 'profilo') return '/profilo';
  if (s.activeTab === 'bussola') return '/bussola';
  if (s.activeTab === 'politici') {
    if (s.politiciView === 'detail' && s.currentPoliticianId) {
      return `/politico/${encodeURIComponent(s.currentPoliticianId)}`;
    }
    return '/politici';
  }
  if (s.activeTab === 'governi') {
    if (s.governiView === 'compare') {
      return `/confronto/${encodeURIComponent(s.compareGovA)}/${encodeURIComponent(s.compareGovB)}`;
    }
    return `/governo/${encodeURIComponent(s.selectedGovId)}`;
  }
  // activeTab === 'verifica'
  if (s.verificaView === 'topic' && s.currentTopicId) {
    return `/dossier/${encodeURIComponent(s.currentTopicId)}`;
  }
  if (s.verificaView === 'result' && s.currentVerificationId) {
    return `/verifica/${encodeURIComponent(s.currentVerificationId)}`;
  }
  if (s.verificaView === 'qa') return '/risposta';
  return '/';
}

function extractSharedInputFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const rawUrl = (params.get('url') || '').trim();
  const rawText = (params.get('text') || '').trim();
  const rawTitle = (params.get('title') || '').trim();
  if (!rawUrl && !rawText && !rawTitle) return null;
  const combined = `${rawUrl} ${rawText} ${rawTitle}`;
  const urlMatch = combined.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch) return urlMatch[0];
  return rawText || rawTitle || null;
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
  isAuthenticated: boolean;
  authLoading: boolean;
  isAdmin: boolean;
  guestTrial: GuestTrialInfo;
  isPaidPlan: boolean;
  isProPlan: boolean;
  user: UserProfile;
  userInitials: string;
  dailyRequestsUsed: number;
  freeDailyLimit: number;
  monthlyVideosUsed: number;
  monthlyQaUsed: number;
  usageSummary: UsageSummary;
  extraVideoCredits: number;
  limitWarningVisible: boolean;
  limitWarningMessage: string | null;
  setLimitWarningVisible: (v: boolean) => void;
  openAuthModal: (initialMode?: 'login' | 'signup' | 'reset', reason?: string) => void;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshUserProfile: () => Promise<void>;
  adminSwitchPlan: (opts: {
    plan?: PlanId;
    extra_video_credits?: number;
    reset_usage?: boolean;
  }) => Promise<void>;
  requestPlanOrPack: (
    planId: 'cittadino' | 'pro' | 'pack-5' | 'pack-10' | 'pack-20',
    label: string,
    price: string
  ) => void;

  // Verifica
  verifications: Record<string, VerificationItem>;
  verifyStep: number;
  verifyStepLabel: string;
  verifyError: string | null;
  verifyOffTopic: OffTopicNotice | null;
  verificaView: 'home' | 'loading' | 'result' | 'qa' | 'topic';
  currentVerificationId: string;
  currentQa: QaAnswer | null;
  currentTopicId: string | null;
  openTopicDossier: (topicId: string) => void;
  closeTopicDossier: () => void;
  searchInput: string;
  setSearchInput: (v: string) => void;
  submitUniversalInput: (raw?: string) => void;
  openRealSampleReel: () => void;
  openVerification: (id: string, withLoading?: boolean) => void;
  handleDeepLink: (dl: DeepLinkItem) => void;

  // Follow-up chats & Cronologia domande
  reelFollowUps: Record<string, FollowUpMessage[]>;
  qaFollowUps: FollowUpMessage[];
  qaHistory: QaHistoryItem[];
  qaHistoryLoading: boolean;
  refreshQaHistory: () => Promise<void>;
  openHistoryThread: (item: QaHistoryItem) => void;
  deleteHistoryThread: (threadId: string) => Promise<void>;
  clearAllHistory: () => Promise<void>;
  followUpLoading: boolean;
  pendingFollowUpQuestion: string | null;
  submitFollowUp: (mode: 'reel' | 'qa', contextId: string, question: string) => void;

  // Politici
  politiciView: 'list' | 'detail';
  setPoliticiView: (v: 'list' | 'detail') => void;
  currentPoliticianId: string | null;
  politicianInitialTab: PoliticianDetailTab;
  openPolitician: (id: string, initialTab?: PoliticianDetailTab) => void;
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
      typeof window !== 'undefined'
        ? parseLocationToSnapshot(window.location.pathname, window.location.hash)
        : { ...DEFAULT_SNAP };
  }
  const initSnap = initialSnapRef.current;
  const pendingShareInputRef = useRef<string | null>(
    typeof window !== 'undefined' ? extractSharedInputFromUrl() : null
  );

  const [activeTab, setActiveTab] = useState<TabId>(initSnap.activeTab);
  const [previousTab, setPreviousTab] = useState<TabId>('verifica');
  const [readingMode, setReadingModeState] = useState<ReadingMode>('simple');

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [guestTrial, setGuestTrial] = useState<GuestTrialInfo>(() => {
    try {
      const raw = window.localStorage.getItem('polifact_guest_trial');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GuestTrialInfo>;
        return {
          videosUsed: Number(parsed.videosUsed || 0),
          videosLimit: Number(parsed.videosLimit || 1),
          qaUsed: Number(parsed.qaUsed || 0),
          qaLimit: Number(parsed.qaLimit || 3),
        };
      }
    } catch {
      // ignore
    }
    return { videosUsed: 0, videosLimit: 1, qaUsed: 0, qaLimit: 3 };
  });

  const syncGuestTrial = (next: GuestTrialInfo) => {
    setGuestTrial(next);
    try {
      window.localStorage.setItem('polifact_guest_trial', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const [user, setUser] = useState<UserProfile>({
    name: 'Ospite',
    email: '',
    plan: 'free',
    alertsEnabled: true,
  });

  const [dailyRequestsUsed, setDailyRequestsUsed] = useState(0);
  const freeDailyLimit = 5; // Limite Fair Use settimanale Free (5 richieste/settimana)
  const [monthlyVideosUsed, setMonthlyVideosUsed] = useState(0);
  const [monthlyQaUsed, setMonthlyQaUsed] = useState(0);
  const [usageSummary, setUsageSummary] = useState<UsageSummary>({
    todayPct: 0,
    weeklyPct: 0,
    videosMonthPct: 0,
    qaMonthPct: 0,
  });
  const [extraVideoCredits, setExtraVideoCredits] = useState(0);
  const [limitWarningVisible, setLimitWarningVisible] = useState(false);
  const [limitWarningMessage, setLimitWarningMessage] = useState<string | null>(null);

  const [verifications, setVerifications] = useState<Record<string, VerificationItem>>(VERIFICATIONS);
  const [verifyStep, setVerifyStep] = useState<number>(0);
  const [verifyStepLabel, setVerifyStepLabel] = useState<string>('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyOffTopic, setVerifyOffTopic] = useState<OffTopicNotice | null>(null);
  const verifyStreamCloseRef = useRef<(() => void) | null>(null);

  const [verificaView, setVerificaView] = useState<'home' | 'loading' | 'result' | 'qa' | 'topic'>(
    initSnap.verificaView
  );
  const [currentVerificationId, setCurrentVerificationId] = useState(initSnap.currentVerificationId);
  const [currentQa, setCurrentQa] = useState<QaAnswer | null>(null);
  const [currentQaThreadId, setCurrentQaThreadId] = useState<string | null>(null);
  const [currentTopicId, setCurrentTopicId] = useState<string | null>(initSnap.currentTopicId);
  const [searchInput, setSearchInput] = useState('');

  const [reelFollowUps, setReelFollowUps] = useState<Record<string, FollowUpMessage[]>>({});
  const [qaFollowUps, setQaFollowUps] = useState<FollowUpMessage[]>([]);
  const [qaHistoryLoading, setQaHistoryLoading] = useState(false);
  const [qaHistory, setQaHistory] = useState<QaHistoryItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('votochiaro_qa_history');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 20);
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [pendingFollowUpQuestion, setPendingFollowUpQuestion] = useState<string | null>(null);

  const persistLocalQaHistory = (items: QaHistoryItem[]) => {
    try {
      window.localStorage.setItem('votochiaro_qa_history', JSON.stringify(items.slice(0, 20)));
    } catch {
      // ignore
    }
  };

  const hydrateReelFollowUpsFromHistory = (items: QaHistoryItem[]) => {
    const map: Record<string, FollowUpMessage[]> = {};
    for (const it of items) {
      if (it.mode === 'reel' && it.verificationId && Array.isArray(it.followUps) && it.followUps.length > 0) {
        map[it.verificationId] = it.followUps;
      }
    }
    if (Object.keys(map).length > 0) {
      setReelFollowUps((prev) => ({ ...map, ...prev }));
    }
  };

  const refreshQaHistory = async () => {
    setQaHistoryLoading(true);
    try {
      const items = await fetchQaHistoryLive(40);
      setQaHistory(items);
      hydrateReelFollowUpsFromHistory(items);
    } catch {
      // mantiene cache locale se offline
    } finally {
      setQaHistoryLoading(false);
    }
  };

  const [politiciView, setPoliticiViewState] = useState<'list' | 'detail'>(initSnap.politiciView);
  const [currentPoliticianId, setCurrentPoliticianId] = useState<string | null>(
    initSnap.currentPoliticianId
  );
  const [politicianInitialTab, setPoliticianInitialTab] = useState<PoliticianDetailTab>('voti');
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
        snapToPath(next)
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
        snapToPath(initSnap)
      );
    } catch {
      // ignore
    }

    // Se l'utente apre un link diretto /verifica/{id} non ancora in cache locale, scarica da Firestore
    if (
      initSnap.activeTab === 'verifica' &&
      initSnap.verificaView === 'result' &&
      initSnap.currentVerificationId &&
      !VERIFICATIONS[initSnap.currentVerificationId]
    ) {
      fetchVerificationByIdLive(initSnap.currentVerificationId)
        .then((remote) => {
          if (remote && remote.id && Array.isArray(remote.claims) && remote.claims.length > 0) {
            setVerifications((prev) => ({ ...prev, [remote.id]: remote }));
          }
        })
        .catch(() => {
          // fallback automatico alla Home se non trovato
        });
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
        const parsed = parseLocationToSnapshot(window.location.pathname, window.location.hash);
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

  const applyRemoteProfile = (remote: RemoteUserProfile) => {
    setUser({
      name: remote.name || (remote.email ? remote.email.split('@')[0] : 'Utente'),
      email: remote.email || '',
      plan: remote.plan || 'free',
      alertsEnabled: remote.alerts_enabled ?? true,
    });
    setIsAdmin(Boolean(remote.is_admin));
    setDailyRequestsUsed(Number(remote.weekly_requests_used || 0));
    setMonthlyVideosUsed(Number(remote.monthly_videos_used || 0));
    setMonthlyQaUsed(Number(remote.monthly_qa_used || 0));
    if (remote.usage) {
      setUsageSummary({
        todayPct: Number(remote.usage.todayPct || 0),
        weeklyPct: Number(remote.usage.weeklyPct || 0),
        videosMonthPct: Number(remote.usage.videosMonthPct || 0),
        qaMonthPct: Number(remote.usage.qaMonthPct || 0),
      });
    }
    setExtraVideoCredits(Number(remote.extra_video_credits || 0));
    if (Array.isArray(remote.custom_topics)) setCustomTopics(remote.custom_topics);
    if (Array.isArray(remote.saved_verifications)) setSavedVerifications(remote.saved_verifications);
    if (Array.isArray(remote.followed_politicians)) {
      setFollowedPoliticians(remote.followed_politicians);
    }
    if (remote.notify_coming_soon && typeof remote.notify_coming_soon === 'object') {
      setNotifyComingSoon(remote.notify_coming_soon);
    }
  };

  const refreshUserProfile = async () => {
    try {
      const remote = await fetchMeLive();
      applyRemoteProfile(remote);
    } catch {
      // ignore if offline
    }
  };

  useEffect(() => {
    const unsub = subscribeAuthState((fbUser) => {
      if (fbUser) {
        setIsAuthenticated(true);
        setUser((prev) => ({
          ...prev,
          name: fbUser.displayName || fbUser.email?.split('@')[0] || prev.name || 'Utente',
          email: fbUser.email || prev.email,
        }));
        fetchMeLive()
          .then((remote) => applyRemoteProfile(remote))
          .catch(() => {
            // Mantiene dati Firebase Auth di base se backend momentaneamente offline
          })
          .finally(() => setAuthLoading(false));
        void refreshQaHistory();
      } else {
        setIsAuthenticated(false);
        setIsAdmin(false);
        setUser({ name: 'Ospite', email: '', plan: 'free', alertsEnabled: true });
        setDailyRequestsUsed(0);
        setMonthlyVideosUsed(0);
        setMonthlyQaUsed(0);
        setUsageSummary({ todayPct: 0, weeklyPct: 0, videosMonthPct: 0, qaMonthPct: 0 });
        setExtraVideoCredits(0);
        try {
          const raw = window.localStorage.getItem('votochiaro_qa_history');
          const parsed = raw ? JSON.parse(raw) : [];
          setQaHistory(Array.isArray(parsed) ? parsed.slice(0, 20) : []);
        } catch {
          setQaHistory([]);
        }
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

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

  const openAuthModal = (initialMode: 'login' | 'signup' | 'reset' = 'login', reason?: string) => {
    setActiveModal({ type: 'auth', initialMode, reason });
  };

  const logout = async () => {
    await signOutUser();
    setActiveModal(null);
    commitNavigation({ activeTab: 'verifica', verificaView: 'home' });
    showToast('Disconnesso correttamente');
  };

  const deleteAccount = async () => {
    try {
      await deleteMeLive();
      setQaHistory([]);
      setCurrentQaThreadId(null);
      persistLocalQaHistory([]);
    } catch {
      // procede comunque col sign-out locale
    }
    await signOutUser();
    setActiveModal(null);
    commitNavigation({ activeTab: 'verifica', verificaView: 'home' });
    showToast('Account e dati eliminati definitivamente (GDPR)');
  };

  const openProfilePage = () => {
    if (!isAuthenticated) {
      openAuthModal('login', 'Accedi per gestire il tuo profilo, i salvati e le preferenze.');
      return;
    }
    commitNavigation({ activeTab: 'profilo' });
  };

  const adminSwitchPlan = async (opts: {
    plan?: PlanId;
    extra_video_credits?: number;
    reset_usage?: boolean;
  }) => {
    try {
      const updated = await adminSwitchPlanLive(opts);
      applyRemoteProfile(updated);
      setLimitWarningVisible(false);
      showToast(
        opts.plan
          ? `Admin Tester: passato al Piano ${opts.plan.toUpperCase()}`
          : opts.reset_usage
          ? 'Admin Tester: contatori azzerati'
          : 'Admin Tester: crediti aggiornati'
      );
    } catch {
      showToast('Operazione riservata agli amministratori');
    }
  };

  const requestPlanOrPack = (
    planId: 'cittadino' | 'pro' | 'pack-5' | 'pack-10' | 'pack-20',
    label: string,
    price: string
  ) => {
    if (isAdmin) {
      if (planId === 'cittadino' || planId === 'pro') {
        void adminSwitchPlan({ plan: planId });
      } else {
        const add = planId === 'pack-20' ? 20 : planId === 'pack-10' ? 10 : 5;
        void adminSwitchPlan({ extra_video_credits: extraVideoCredits + add });
      }
      return;
    }
    setActiveModal({ type: 'waitlist', planId, label, price });
  };

  const setReadingMode = (mode: ReadingMode) => {
    setReadingModeState(mode);
    showToast(mode === 'simple' ? 'Vista "In sintesi" attiva' : 'Vista "Numeri e dati" attiva');
  };

  const REAL_SAMPLE_REEL_ID = 'c49d701d57134abb8ebf5c64';

  const openVerification = (id: string, withLoading = false) => {
    commitNavigation({
      activeTab: 'verifica',
      verificaView: 'result',
      currentVerificationId: id,
    });
    if (!verifications[id] && !VERIFICATIONS[id]) {
      fetchVerificationByIdLive(id)
        .then((remote) => {
          if (remote && remote.id && Array.isArray(remote.claims) && remote.claims.length > 0) {
            setVerifications((prev) => ({ ...prev, [remote.id]: remote }));
          }
        })
        .catch(() => {
          // ignore if unavailable
        });
    }
    if (!withLoading) return;
    setVerificaView('loading');
    window.setTimeout(() => {
      setVerificaView((curr) => (curr === 'loading' ? 'result' : curr));
    }, 1500);
  };

  const openRealSampleReel = () => {
    setVerifyStep(0);
    setVerifyStepLabel('');
    setVerifyError(null);
    setVerifyOffTopic(null);
    const existing = verifications[REAL_SAMPLE_REEL_ID];
    if (existing && existing.claims?.length > 0) {
      openVerification(REAL_SAMPLE_REEL_ID, false);
      showToast('Reel pubblico reale caricato da archivio verificato');
      return;
    }
    setActiveTab('verifica');
    setVerificaView('loading');
    setVerifyStep(2);
    setVerifyStepLabel('Caricamento verifica reale dall’archivio VotoChiaro…');
    fetchVerificationByIdLive(REAL_SAMPLE_REEL_ID)
      .then((remote) => {
        if (remote && remote.id && Array.isArray(remote.claims) && remote.claims.length > 0) {
          setVerifications((prev) => ({ ...prev, [remote.id]: remote }));
          openVerification(remote.id, false);
          return;
        }
        openVerification('reel-lavoro-bilancio', false);
      })
      .catch(() => {
        openVerification('reel-lavoro-bilancio', false);
      });
  };

  const submitUniversalInput = (raw?: string) => {
    const val = (raw ?? searchInput).trim();
    if (!val) {
      showToast('Incolla un link Reel o scrivi una domanda.');
      return;
    }

    const isUrl = /(http|www\.|instagram|tiktok|youtu\.?be|x\.com|reel)/i.test(val);
    if (isUrl && (val.includes('DgxfvwVCClr') || val.includes('Cx92kL8pQ1a'))) {
      openRealSampleReel();
      return;
    }

    const usedTopupPack = isAuthenticated && !isPaidPlan && extraVideoCredits > 0 && dailyRequestsUsed >= freeDailyLimit;
    setLimitWarningVisible(false);
    setLimitWarningMessage(null);
    if (isUrl) {
      // Video/Reel reale: invia a Backend -> Cloud Tasks -> polifact-worker + SSE live (1 prova gratis da ospite!)
      verifyStreamCloseRef.current?.();
      setVerifyError(null);
      setVerifyOffTopic(null);
      setVerifyStep(1);
      const effectiveTier =
        isAuthenticated && user.plan === 'pro'
          ? 'pro'
          : isAuthenticated && (user.plan === 'cittadino' || usedTopupPack || extraVideoCredits > 0)
          ? 'cittadino'
          : 'free';
      const maxMin = effectiveTier === 'pro' ? 15 : effectiveTier === 'cittadino' ? 6 : 3;
      setVerifyStepLabel(`Invio link alla pipeline (fino a ${maxMin} min)…`);
      setActiveTab('verifica');
      setVerificaView('loading');

      startVideoVerificationLive(val, {
        planHint: effectiveTier,
        usingPack: usedTopupPack || (isAuthenticated && !isPaidPlan && extraVideoCredits > 0),
      })
        .then((res) => {
          if (res.guestTrial) syncGuestTrial(res.guestTrial);
          if (res.status === 'not_relevant') {
            setVerifyOffTopic({
              title: res.data?.title || 'Contenuto non politico/civico',
              reason:
                res.data?.irrelevanceReason ||
                'Questo video non tratta temi politici, economici o legislativi su cui VotoChiaro può effettuare verifiche.',
              creditRefunded: true,
              refundNote: res.cached
                ? 'Nessun credito è stato scalato (video già riconosciuto fuori tema).'
                : res.data?.refundNote || 'Il credito è stato restituito automaticamente.',
            });
            if (isAuthenticated) void refreshUserProfile();
            return;
          }
          if (res.cached && res.data && Array.isArray(res.data.claims) && res.data.claims.length > 0) {
            setVerifications((prev) => ({ ...prev, [res.data!.id]: res.data! }));
            showToast(
              !isAuthenticated
                ? 'Prova gratuita video completata • Registrati gratis per continuare!'
                : 'Video già in archivio (0s)'
            );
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
              if (isAuthenticated) void refreshUserProfile();
            },
            onNotRelevant: (notice) => {
              setVerifyOffTopic(notice);
              if (!isAuthenticated && notice.creditRefunded) {
                syncGuestTrial({
                  ...guestTrial,
                  videosUsed: Math.max(0, guestTrial.videosUsed - 1),
                });
              }
              if (isAuthenticated) void refreshUserProfile();
            },
            onError: (msg) => {
              setVerifyError(msg);
            },
          });
        })
        .catch((err) => {
          if (err instanceof ApiAuthError) {
            if (err.guestTrial) syncGuestTrial(err.guestTrial);
            setVerificaView('home');
            openAuthModal(
              err.code === 'GUEST_TRIAL_ENDED' ? 'signup' : 'login',
              err.userMessage ||
                'Hai terminato la prova gratuita video. Crea un account gratis in 5 secondi per continuare con il Piano Free!'
            );
            return;
          }
          if (err instanceof ApiLimitError) {
            setVerificaView('home');
            setLimitWarningMessage(err.userMessage || null);
            setLimitWarningVisible(true);
            if (isAuthenticated) void refreshUserProfile();
            return;
          }
          setVerifyError(
            'Impossibile avviare la verifica di questo link in questo momento. Riprova o scrivi la frase detta nel video.'
          );
        });
    } else {
      setQaFollowUps([]);
      setCurrentQaThreadId(null);
      setCurrentQa({
        question: val,
        badge: 'Verifica in corso su fonti ufficiali…',
        points: ['Sto consultando i dati ufficiali ISTAT, INPS ed Eurostat per prepararti la risposta...'],
        deepLinks: [],
      });
      commitNavigation({ activeTab: 'verifica', verificaView: 'qa' });

      askQuestionLive(val)
        .then((liveAnswer) => {
          if (liveAnswer.guestTrial) {
            syncGuestTrial(liveAnswer.guestTrial);
            const rem = Math.max(0, liveAnswer.guestTrial.qaLimit - liveAnswer.guestTrial.qaUsed);
            if (!isAuthenticated && rem > 0) {
              showToast(`Prova gratuita: ancora ${rem} ${rem === 1 ? 'domanda' : 'domande'} senza login`);
            } else if (!isAuthenticated && rem === 0) {
              showToast('Ultima domanda gratuita usata • Registrati gratis per continuare');
            }
          }
          const tid = liveAnswer.threadId || `local-${Date.now()}`;
          const nowIso = new Date().toISOString();
          setCurrentQaThreadId(tid);
          setCurrentQa(liveAnswer);
          const newEntry: QaHistoryItem = {
            id: tid,
            mode: 'qa',
            question: liveAnswer.question || val,
            answer: liveAnswer,
            followUps: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setQaHistory((prev) => {
            const next = [newEntry, ...prev.filter((x) => x.id !== tid)].slice(0, 40);
            if (!isAuthenticated) persistLocalQaHistory(next);
            return next;
          });
          if (isAuthenticated) void refreshUserProfile();
        })
        .catch((err) => {
          if (err instanceof ApiAuthError) {
            if (err.guestTrial) syncGuestTrial(err.guestTrial);
            setVerificaView('home');
            openAuthModal(
              err.code === 'GUEST_TRIAL_ENDED' ? 'signup' : 'login',
              err.userMessage ||
                'Hai terminato la prova gratuita. Crea un account gratis in 5 secondi per continuare a fare domande e verifiche!'
            );
            return;
          }
          if (err instanceof ApiLimitError) {
            setVerificaView('home');
            setLimitWarningMessage(err.userMessage || null);
            setLimitWarningVisible(true);
            if (isAuthenticated) void refreshUserProfile();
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
      const nowIso = new Date().toISOString();
      const msg: FollowUpMessage = { q: cleanQ, ...reply, createdAt: nowIso };
      if (mode === 'reel') {
        setReelFollowUps((prev) => ({ ...prev, [contextId]: [...(prev[contextId] || []), msg] }));
        const v = verifications[contextId] || VERIFICATIONS[contextId];
        const reelTid = `reel_${contextId}`;
        setQaHistory((prev) => {
          const existing = prev.find((x) => x.id === reelTid);
          const updatedItem: QaHistoryItem = existing
            ? { ...existing, followUps: [...existing.followUps, msg], updatedAt: nowIso }
            : {
                id: reelTid,
                mode: 'reel',
                question: v ? `${v.politicianName}: ${v.title}` : cleanQ,
                verificationId: contextId,
                answer: null,
                followUps: [msg],
                createdAt: nowIso,
                updatedAt: nowIso,
              };
          const next = [updatedItem, ...prev.filter((x) => x.id !== reelTid)].slice(0, 40);
          if (!isAuthenticated) persistLocalQaHistory(next);
          return next;
        });
      } else {
        setQaFollowUps((prev) => [...prev, msg]);
        const tid = currentQaThreadId || currentQa?.threadId || `local-${Date.now()}`;
        if (!currentQaThreadId) setCurrentQaThreadId(tid);
        setQaHistory((prev) => {
          const existing = prev.find((x) => x.id === tid);
          const updatedItem: QaHistoryItem = existing
            ? { ...existing, followUps: [...existing.followUps, msg], updatedAt: nowIso }
            : {
                id: tid,
                mode: 'qa',
                question: currentQa?.question || cleanQ,
                answer: currentQa,
                followUps: [msg],
                createdAt: nowIso,
                updatedAt: nowIso,
              };
          const next = [updatedItem, ...prev.filter((x) => x.id !== tid)].slice(0, 40);
          if (!isAuthenticated) persistLocalQaHistory(next);
          return next;
        });
      }
    };

    const reelItem = mode === 'reel' ? verifications[contextId] || VERIFICATIONS[contextId] : undefined;
    setPendingFollowUpQuestion(cleanQ);
    setFollowUpLoading(true);
    sendFollowUpLive(mode, contextId, cleanQ, pageTopic, historyPayload, {
      threadId: mode === 'qa' ? currentQaThreadId || currentQa?.threadId || null : null,
      title: reelItem ? `${reelItem.politicianName}: ${reelItem.title}` : undefined,
    })
      .then((reply) => {
        if (reply.guestTrial) {
          syncGuestTrial(reply.guestTrial);
        }
        appendMsg({ a: reply.a, source: reply.source, sourceLinks: reply.sourceLinks });
        if (isAuthenticated) void refreshUserProfile();
      })
      .catch((err) => {
        if (err instanceof ApiAuthError) {
          if (err.guestTrial) syncGuestTrial(err.guestTrial);
          openAuthModal(
            err.code === 'GUEST_TRIAL_ENDED' ? 'signup' : 'login',
            err.userMessage ||
              'Hai terminato la prova gratuita. Crea un account gratis in 5 secondi per continuare a fare domande e verifiche!'
          );
          return;
        }
        if (err instanceof ApiLimitError) {
          setLimitWarningMessage(err.userMessage || null);
          setLimitWarningVisible(true);
          showToast(err.userMessage || 'Quota raggiunta per questo periodo: vedi Utilizzo nel Profilo.');
          if (isAuthenticated) void refreshUserProfile();
          return;
        }
        const low = cleanQ.toLowerCase();
        if (low.includes('esempio') || low.includes('pratico') || low.includes('semplice')) {
          appendMsg({
            a: 'Ecco un esempio concreto: immagina il bilancio dello Stato come quello di una grande famiglia. Le tasse sono le entrate mensili, mentre ospedali, scuole e bonus sono le uscite. Qui confrontiamo le parole del politico direttamente con l’estratto conto ufficiale pubblicato da ISTAT e Ministero dell’Economia.',
            source: 'Sintesi VotoChiaro • Fonti ISTAT & MEF',
          });
        } else {
          appendMsg({
            a: 'Servizio momentaneamente occupato: riprova tra qualche secondo per ricevere i dati ufficiali su questo approfondimento.',
            source: 'VotoChiaro',
          });
        }
      })
      .finally(() => {
        setFollowUpLoading(false);
        setPendingFollowUpQuestion(null);
      });
  };

  // Gestione PWA Web Share Target (Android: Condividi Reel/TikTok -> VotoChiaro)
  useEffect(() => {
    if (authLoading || !pendingShareInputRef.current) return;
    const shared = pendingShareInputRef.current;
    pendingShareInputRef.current = null;
    setSearchInput(shared);
    submitUniversalInput(shared);
  }, [authLoading]);

  const openHistoryThread = (item: QaHistoryItem) => {
    setActiveModal(null);
    if (item.mode === 'reel' && item.verificationId) {
      const vid = item.verificationId;
      if (item.followUps?.length) {
        setReelFollowUps((prev) => ({ ...prev, [vid]: item.followUps }));
      }
      if (verifications[vid] || VERIFICATIONS[vid]) {
        openVerification(vid, false);
        return;
      }
      fetchVerificationByIdLive(vid)
        .then((remote) => {
          if (remote && remote.id && Array.isArray(remote.claims) && remote.claims.length > 0) {
            setVerifications((prev) => ({ ...prev, [remote.id]: remote }));
            openVerification(remote.id, false);
          } else {
            showToast('Video non più disponibile in archivio');
          }
        })
        .catch(() => {
          showToast('Impossibile riaprire questo video ora');
        });
      return;
    }

    if (item.answer) {
      setCurrentQa(item.answer);
      setCurrentQaThreadId(item.id);
      setQaFollowUps(item.followUps || []);
      commitNavigation({ activeTab: 'verifica', verificaView: 'qa' });
    }
  };

  const deleteHistoryThread = async (threadId: string) => {
    setQaHistory((prev) => {
      const next = prev.filter((x) => x.id !== threadId);
      if (!isAuthenticated) persistLocalQaHistory(next);
      return next;
    });
    if (currentQaThreadId === threadId) {
      setCurrentQaThreadId(null);
    }
    if (isAuthenticated) {
      try {
        await deleteQaHistoryItemLive(threadId);
      } catch {
        // ignore
      }
    }
    showToast('Conversazione eliminata');
  };

  const clearAllHistory = async () => {
    setQaHistory([]);
    setCurrentQaThreadId(null);
    persistLocalQaHistory([]);
    if (isAuthenticated) {
      try {
        await clearQaHistoryLive();
      } catch {
        // ignore
      }
    }
    showToast('Cronologia svuotata');
  };

  const openPolitician = (id: string, initialTab: PoliticianDetailTab = 'voti') => {
    setPoliticianInitialTab(initialTab);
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
      const next = prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id];
      if (prev.includes(id) && activeHomeTopic === id) setActiveHomeTopic('tutti');
      if (isAuthenticated) void patchMeLive({ custom_topics: next }).catch(() => {});
      return next;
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
    setCustomTopics((prev) => {
      const next = prev.includes(topic.id) ? prev : [...prev, topic.id];
      if (isAuthenticated) void patchMeLive({ custom_topics: next }).catch(() => {});
      return next;
    });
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
    if (!isAuthenticated) {
      openAuthModal('login', 'Accedi gratis per salvare le verifiche nella tua Bussola.');
      return;
    }
    setSavedVerifications((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      showToast(exists ? 'Rimossa dalle salvate' : 'Salvata nella Bussola');
      void patchMeLive({ saved_verifications: next }).catch(() => {});
      return next;
    });
  };

  const toggleFollowPolitician = (id: string) => {
    if (!isAuthenticated) {
      openAuthModal('login', 'Accedi gratis per seguire i politici che ti interessano.');
      return;
    }
    setFollowedPoliticians((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      showToast(exists ? 'Non segui più questo profilo' : 'Aggiunto ai Politici seguiti');
      void patchMeLive({ followed_politicians: next }).catch(() => {});
      return next;
    });
  };

  const toggleNotifyComingSoon = (id: string) => {
    setNotifyComingSoon((prev) => {
      const nextVal = !prev[id];
      const next = { ...prev, [id]: nextVal };
      showToast(nextVal ? 'Interesse registrato! Ti avviseremo al lancio' : 'Avviso disattivato');
      if (isAuthenticated) void patchMeLive({ notify_coming_soon: next }).catch(() => {});
      return next;
    });
  };

  const updateUserProfile = (patch: Partial<UserProfile>) => {
    setUser((prev) => ({ ...prev, ...patch }));
    if (isAuthenticated) {
      void patchMeLive({
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.alertsEnabled !== undefined ? { alerts_enabled: patch.alertsEnabled } : {}),
      }).catch(() => {});
    }
    showToast('Dati profilo salvati');
  };

  const selectPlan = (plan: PlanId) => {
    if (isAdmin) {
      void adminSwitchPlan({ plan });
      return;
    }
    if (plan === 'free') {
      setUser((prev) => ({ ...prev, plan: 'free' }));
      return;
    }
    const label = plan === 'pro' ? 'Piano Pro (15 min)' : 'Piano Cittadino (6 min)';
    const price = plan === 'pro' ? '€12,99/mese' : '€4,99/mese';
    requestPlanOrPack(plan, label, price);
  };

  const buyTopupPack = (videos: number, price: string) => {
    const planId = videos >= 20 ? 'pack-20' : videos >= 10 ? 'pack-10' : 'pack-5';
    requestPlanOrPack(planId, `Ricarica ${videos} video (livello Cittadino 6 min)`, price);
  };

  const resetDemoLimit = () => {
    if (isAdmin) {
      void adminSwitchPlan({ reset_usage: true });
      return;
    }
    setLimitWarningVisible(false);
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
        isAuthenticated,
        authLoading,
        isAdmin,
        guestTrial,
        isPaidPlan,
        isProPlan,
        user,
        userInitials,
        dailyRequestsUsed,
        freeDailyLimit,
        monthlyVideosUsed,
        monthlyQaUsed,
        usageSummary,
        extraVideoCredits,
        limitWarningVisible,
        limitWarningMessage,
        setLimitWarningVisible,
        openAuthModal,
        logout,
        deleteAccount,
        refreshUserProfile,
        adminSwitchPlan,
        requestPlanOrPack,
        verifications,
        verifyStep,
        verifyStepLabel,
        verifyError,
        verifyOffTopic,
        verificaView,
        currentVerificationId,
        currentQa,
        currentTopicId,
        openTopicDossier,
        closeTopicDossier,
        searchInput,
        setSearchInput,
        submitUniversalInput,
        openRealSampleReel,
        openVerification,
        handleDeepLink,
        reelFollowUps,
        qaFollowUps,
        qaHistory,
        qaHistoryLoading,
        refreshQaHistory,
        openHistoryThread,
        deleteHistoryThread,
        clearAllHistory,
        followUpLoading,
        pendingFollowUpQuestion,
        submitFollowUp,
        politiciView,
        setPoliticiView,
        currentPoliticianId,
        politicianInitialTab,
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
