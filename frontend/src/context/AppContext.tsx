import React, { createContext, useContext, useState } from 'react';
import { buildQaAnswer, CUSTOM_TOPICS_CATALOG } from '../data/mockData';
import type {
  CustomTopic,
  DeepLinkItem,
  FollowUpMessage,
  PlanId,
  QaAnswer,
  ReadingMode,
  TabId,
  UserProfile,
} from '../types/polifact';

export type ActiveModal =
  | null
  | { type: 'source'; verificationId: string; claimIdx: number }
  | { type: 'story'; verificationId: string; claimIdx: number }
  | { type: 'topup' }
  | { type: 'topics' };

interface AppContextValue {
  activeTab: TabId;
  previousTab: TabId;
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
  verificaView: 'home' | 'loading' | 'result' | 'qa';
  currentVerificationId: string;
  currentQa: QaAnswer | null;
  searchInput: string;
  setSearchInput: (v: string) => void;
  submitUniversalInput: (raw?: string) => void;
  openVerification: (id: string, withLoading?: boolean) => void;
  handleDeepLink: (dl: DeepLinkItem) => void;

  // Follow-up chats
  reelFollowUps: Record<string, FollowUpMessage[]>;
  qaFollowUps: FollowUpMessage[];
  submitFollowUp: (mode: 'reel' | 'qa', contextId: string, question: string) => void;

  // Politici
  politiciView: 'list' | 'detail';
  setPoliticiView: (v: 'list' | 'detail') => void;
  currentPoliticianId: string | null;
  openPolitician: (id: string) => void;

  // Governi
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

  // Personalizzazione sezioni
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
  const [activeTab, setActiveTab] = useState<TabId>('verifica');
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

  const [verificaView, setVerificaView] = useState<'home' | 'loading' | 'result' | 'qa'>('home');
  const [currentVerificationId, setCurrentVerificationId] = useState('reel-lavoro-bilancio');
  const [currentQa, setCurrentQa] = useState<QaAnswer | null>(null);
  const [searchInput, setSearchInput] = useState('');

  const [reelFollowUps, setReelFollowUps] = useState<Record<string, FollowUpMessage[]>>({});
  const [qaFollowUps, setQaFollowUps] = useState<FollowUpMessage[]>([]);

  const [politiciView, setPoliticiView] = useState<'list' | 'detail'>('list');
  const [currentPoliticianId, setCurrentPoliticianId] = useState<string | null>(null);

  const [governiView, setGoverniView] = useState<'detail' | 'compare'>('detail');
  const [selectedGovId, setSelectedGovId] = useState('meloni');
  const [compareGovA, setCompareGovA] = useState('conte2');
  const [compareGovB, setCompareGovB] = useState('meloni');
  const [highlightLawId, setHighlightLawId] = useState<string | null>(null);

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

  const isSimple = readingMode === 'simple';
  const isPaidPlan = user.plan === 'cittadino' || user.plan === 'pro';
  const isProPlan = user.plan === 'pro';

  const parts = (user.name || 'U').trim().split(/\s+/);
  const userInitials = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'U';

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const switchTab = (tab: TabId, resetSubView = true) => {
    if (tab !== 'profilo') setPreviousTab(tab);
    setActiveTab(tab);
    setLimitWarningVisible(false);
    if (resetSubView) {
      if (tab === 'verifica') setVerificaView('home');
      if (tab === 'politici') setPoliticiView('list');
      if (tab === 'governi') setGoverniView('detail');
    }
  };

  const openProfilePage = () => {
    if (activeTab !== 'profilo') setPreviousTab(activeTab);
    setActiveTab('profilo');
  };

  const setReadingMode = (mode: ReadingMode) => {
    setReadingModeState(mode);
    showToast(mode === 'simple' ? 'Vista "In sintesi" attiva' : 'Vista "Numeri e dati" attiva');
  };

  const openVerification = (id: string, withLoading = false) => {
    setActiveTab('verifica');
    setCurrentVerificationId(id);
    if (!withLoading) {
      setVerificaView('result');
      return;
    }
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

    if (!isPaidPlan && dailyRequestsUsed >= freeDailyLimit) {
      if (extraVideoCredits > 0) {
        setExtraVideoCredits((c) => c - 1);
        showToast(`Usato 1 video dal pacchetto ricarica (residui: ${extraVideoCredits - 1})`);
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
      openVerification('reel-lavoro-bilancio', true);
    } else {
      setCurrentQa(buildQaAnswer(val));
      setQaFollowUps([]);
      setActiveTab('verifica');
      setVerificaView('qa');
    }
  };

  const handleDeepLink = (dl: DeepLinkItem) => {
    if (dl.type === 'gov' && dl.govId) {
      setActiveTab('governi');
      setGoverniView('detail');
      setSelectedGovId(dl.govId);
    } else if (dl.type === 'law' && dl.govId && dl.lawId) {
      setActiveTab('governi');
      setGoverniView('detail');
      setSelectedGovId(dl.govId);
      setHighlightLawId(dl.lawId);
    } else if (dl.type === 'compare' && dl.govA && dl.govB) {
      setActiveTab('governi');
      setGoverniView('compare');
      setCompareGovA(dl.govA);
      setCompareGovB(dl.govB);
    } else if (dl.type === 'politician' && dl.politicianId) {
      openPolitician(dl.politicianId);
    }
  };

  const submitFollowUp = (mode: 'reel' | 'qa', contextId: string, question: string) => {
    const low = question.toLowerCase();
    let reply: Omit<FollowUpMessage, 'q'>;
    if (low.includes('esempio') || low.includes('pratico') || low.includes('semplice')) {
      reply = {
        a: 'Ecco un esempio concreto: immagina il bilancio dello Stato come quello di una grande famiglia. Le tasse sono le entrate mensili, mentre ospedali, scuole e bonus sono le uscite. Qui confrontiamo le parole del politico direttamente con l’estratto conto ufficiale pubblicato da ISTAT e Ministero dell’Economia.',
        source: 'Sintesi PoliFact • Fonti ISTAT & MEF',
      };
    } else if (low.includes('governo') || low.includes('introdotto') || low.includes('cambiato')) {
      reply = {
        a: 'Il Superbonus è nato nel 2020 con il Governo Conte II per rilanciare l’edilizia dopo il lockdown, è stato prorogato dal Governo Draghi e poi chiuso dal Governo Meloni perché i costi erano diventati più del triplo rispetto alle previsioni.',
        source: 'Normattiva • Ragioneria dello Stato',
      };
    } else {
      reply = {
        a: 'Secondo i dati ufficiali, per valutare una misura conviene guardare due aspetti: quanto cambia concretamente in tasca ai cittadini e come si muove l’Italia rispetto alla media Area Euro nello stesso periodo.',
        source: 'ISTAT • Eurostat',
      };
    }

    const msg: FollowUpMessage = { q: question, ...reply };
    if (mode === 'reel') {
      setReelFollowUps((prev) => ({ ...prev, [contextId]: [...(prev[contextId] || []), msg] }));
    } else {
      setQaFollowUps((prev) => [...prev, msg]);
    }
  };

  const openPolitician = (id: string) => {
    setActiveTab('politici');
    setPoliticiView('detail');
    setCurrentPoliticianId(id);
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

  const addProCustomTopic = (topic: CustomTopic) => {
    setCustomUserCreatedTopics((prev) => ({ ...prev, [topic.id]: topic }));
    setCustomTopics((prev) => (prev.includes(topic.id) ? prev : [...prev, topic.id]));
    setActiveHomeTopic(topic.id);
    setActiveTab('verifica');
    setVerificaView('home');
    setActiveModal(null);
    showToast(`Sezione "${topic.name}" creata!`);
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
        verificaView,
        currentVerificationId,
        currentQa,
        searchInput,
        setSearchInput,
        submitUniversalInput,
        openVerification,
        handleDeepLink,
        reelFollowUps,
        qaFollowUps,
        submitFollowUp,
        politiciView,
        setPoliticiView,
        currentPoliticianId,
        openPolitician,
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
