import { CUSTOM_TOPICS_CATALOG, GOVERNMENTS, OPPOSITION_PLANS, POLITICIANS } from '../data/mockData';
import { getIdTokenOrNull } from './firebase';
import type {
  CustomTopic,
  FollowUpMessage,
  Government,
  GuestTrialInfo,
  OffTopicNotice,
  OppositionPartyPlan,
  Politician,
  PoliticiansListResponse,
  QaAnswer,
  QaHistoryItem,
  UsageSummary,
  VerificationItem,
} from '../types/polifact';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'https://polifact-api-992714687954.europe-west8.run.app'
).replace(/\/$/, '');

const GUEST_ID_STORAGE_KEY = 'polifact_guest_id';

export function getOrCreateGuestId(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const next = `pf_${rand.slice(0, 24)}`;
    window.localStorage.setItem(GUEST_ID_STORAGE_KEY, next);
    return next;
  } catch {
    return 'pf_guest_fallback';
  }
}

export class ApiLimitError extends Error {
  code: string;
  userMessage?: string;

  constructor(message = 'LIMIT_REACHED', opts?: { code?: string; userMessage?: string }) {
    super(message);
    this.name = 'ApiLimitError';
    this.code = opts?.code || 'LIMIT_REACHED';
    this.userMessage = opts?.userMessage;
  }
}

export class ApiAuthError extends Error {
  code: string;
  kind?: 'video' | 'qa';
  userMessage?: string;
  guestTrial?: GuestTrialInfo;

  constructor(
    message = 'AUTH_REQUIRED',
    opts?: { code?: string; kind?: 'video' | 'qa'; userMessage?: string; guestTrial?: GuestTrialInfo }
  ) {
    super(message);
    this.name = 'ApiAuthError';
    this.code = opts?.code || 'AUTH_REQUIRED';
    this.kind = opts?.kind;
    this.userMessage = opts?.userMessage;
    this.guestTrial = opts?.guestTrial;
  }
}

export class ApiNotFoundError extends Error {
  constructor(message = 'DATA_NOT_AVAILABLE') {
    super(message);
    this.name = 'ApiNotFoundError';
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const idToken = await getIdTokenOrNull();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) || {}),
  };
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  } else {
    headers['X-Guest-Id'] = getOrCreateGuestId();
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });
  if (res.status === 401) {
    let code = 'AUTH_REQUIRED';
    let kind: 'video' | 'qa' | undefined;
    let userMessage: string | undefined;
    let guestTrial: GuestTrialInfo | undefined;
    try {
      const body = (await res.json()) as {
        detail?:
          | string
          | {
              code?: string;
              kind?: 'video' | 'qa';
              message?: string;
              guestTrial?: GuestTrialInfo;
            };
      };
      if (body?.detail && typeof body.detail === 'object') {
        code = body.detail.code || code;
        kind = body.detail.kind;
        userMessage = body.detail.message;
        guestTrial = body.detail.guestTrial;
      } else if (typeof body?.detail === 'string') {
        userMessage = body.detail;
      }
    } catch {
      // ignore parse error
    }
    throw new ApiAuthError(code, { code, kind, userMessage, guestTrial });
  }
  if (res.status === 429) {
    let code = 'LIMIT_REACHED';
    let userMessage: string | undefined;
    try {
      const body = (await res.json()) as {
        detail?: string | { code?: string; message?: string };
      };
      if (body?.detail && typeof body.detail === 'object') {
        code = body.detail.code || code;
        userMessage = body.detail.message;
      } else if (typeof body?.detail === 'string') {
        userMessage = body.detail;
      }
    } catch {
      // ignore
    }
    throw new ApiLimitError(code, { code, userMessage });
  }
  if (res.status === 404) {
    let detail = 'DATA_NOT_AVAILABLE';
    try {
      const body = (await res.json()) as { detail?: string };
      if (body?.detail) detail = body.detail;
    } catch {
      // ignore
    }
    throw new ApiNotFoundError(detail);
  }
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as T;
}

export async function checkBackendHealth(): Promise<{ status: string; project: string } | null> {
  try {
    return await apiFetch('/api/v1/health');
  } catch {
    return null;
  }
}

/**
 * Scarica i governi reali (con metriche Eurostat da Firestore) dal Backend Cloud Run.
 * Unisce le metriche live con le leggi e i testi completi locali finché il seed completo non è attivo.
 */
function mergeGovernmentWithLocal(id: string, item: Partial<Government>): Government | null {
  const base = GOVERNMENTS[id];
  if (!base) return null;
  return {
    ...base,
    ...item,
    metrics: item.metrics && item.metrics.length > 0 ? item.metrics : base.metrics,
    laws: item.laws && item.laws.length > 0 ? item.laws : base.laws,
    budgetProposals:
      item.budgetProposals && item.budgetProposals.length > 0
        ? item.budgetProposals
        : base.budgetProposals,
    simpleSummary: item.simpleSummary || base.simpleSummary,
    simpleCompare: item.simpleCompare || base.simpleCompare,
    keyMinisters: item.keyMinisters && item.keyMinisters.length > 0 ? item.keyMinisters : base.keyMinisters,
    keyEvents: item.keyEvents && item.keyEvents.length > 0 ? item.keyEvents : base.keyEvents,
    deepDiveQuestions:
      item.deepDiveQuestions && item.deepDiveQuestions.length > 0
        ? item.deepDiveQuestions
        : base.deepDiveQuestions,
  };
}

export async function fetchGovernmentsLive(): Promise<Record<string, Government>> {
  const remoteList = await apiFetch<Partial<Government>[]>('/api/v1/governments');
  const merged: Record<string, Government> = { ...GOVERNMENTS };

  for (const item of remoteList) {
    if (!item.id) continue;
    const m = mergeGovernmentWithLocal(item.id, item);
    if (m) merged[item.id] = m;
  }
  return merged;
}

export async function enrichGovernmentLive(govId: string, force = false): Promise<Government> {
  const suffix = force ? '?force=true' : '';
  const remote = await apiFetch<Partial<Government>>(
    `/api/v1/governments/${encodeURIComponent(govId)}/enrich${suffix}`,
    { method: 'POST' }
  );
  return mergeGovernmentWithLocal(govId, remote) || (remote as Government);
}

function mergeOppositionPlan(id: string, item: Partial<OppositionPartyPlan>): OppositionPartyPlan | null {
  const base = OPPOSITION_PLANS[id];
  if (!base) return null;
  return {
    ...base,
    ...item,
    planSummary: item.planSummary || base.planSummary,
    counterBudget: item.counterBudget || base.counterBudget,
    proposals: item.proposals && item.proposals.length > 0 ? item.proposals : base.proposals,
    sourcesUsed:
      item.sourcesUsed && item.sourcesUsed.length > 0 ? item.sourcesUsed : base.sourcesUsed,
  };
}

export async function fetchOppositionPlansLive(): Promise<Record<string, OppositionPartyPlan>> {
  const remoteList = await apiFetch<Partial<OppositionPartyPlan>[]>('/api/v1/opposition-plans');
  const merged: Record<string, OppositionPartyPlan> = { ...OPPOSITION_PLANS };
  for (const item of remoteList) {
    if (!item.id) continue;
    const m = mergeOppositionPlan(item.id, item);
    if (m) merged[item.id] = m;
  }
  return merged;
}

export async function enrichOppositionPlanLive(
  partyId: string,
  force = false
): Promise<OppositionPartyPlan> {
  const suffix = force ? '?force=true' : '';
  const remote = await apiFetch<Partial<OppositionPartyPlan>>(
    `/api/v1/opposition-plans/${encodeURIComponent(partyId)}/enrich${suffix}`,
    { method: 'POST' }
  );
  return mergeOppositionPlan(partyId, remote) || (remote as OppositionPartyPlan);
}

function mergeTopicWithLocal(id: string, item: Partial<CustomTopic>): CustomTopic {
  const base = CUSTOM_TOPICS_CATALOG[id];
  return {
    id: item.id || base?.id || id,
    category: item.category || base?.category || 'Sezione',
    name: item.name || base?.name || id,
    source: item.source || base?.source || 'ISTAT • INPS • Eurostat',
    sourceUrl: item.sourceUrl || base?.sourceUrl,
    desc: item.desc || base?.desc || '',
    simpleText: item.simpleText || base?.simpleText || '',
    trendNote: item.trendNote || base?.trendNote,
    metrics: item.metrics && item.metrics.length > 0 ? item.metrics : base?.metrics || [],
    highlight: item.highlight || base?.highlight || '',
    latestLaws: item.latestLaws && item.latestLaws.length > 0 ? item.latestLaws : base?.latestLaws || [],
    governmentsTimeline:
      item.governmentsTimeline && item.governmentsTimeline.length > 0
        ? item.governmentsTimeline
        : base?.governmentsTimeline || [],
    keyQuestions:
      item.keyQuestions && item.keyQuestions.length > 0 ? item.keyQuestions : base?.keyQuestions || [],
    relatedVerificationIds:
      item.relatedVerificationIds && item.relatedVerificationIds.length > 0
        ? item.relatedVerificationIds
        : base?.relatedVerificationIds || [],
    updatedAt: item.updatedAt || base?.updatedAt,
  };
}

export async function fetchTopicsLive(): Promise<Record<string, CustomTopic>> {
  const remoteList = await apiFetch<Partial<CustomTopic>[]>('/api/v1/topics');
  const merged: Record<string, CustomTopic> = { ...CUSTOM_TOPICS_CATALOG };
  for (const item of remoteList) {
    if (!item.id) continue;
    merged[item.id] = mergeTopicWithLocal(item.id, item);
  }
  return merged;
}

export async function enrichTopicLive(topicId: string): Promise<CustomTopic> {
  const remote = await apiFetch<Partial<CustomTopic>>(
    `/api/v1/topics/${encodeURIComponent(topicId)}/enrich`,
    { method: 'POST' }
  );
  return mergeTopicWithLocal(topicId, remote);
}

export async function buildProTopicLive(title: string, compareWith: string): Promise<CustomTopic> {
  const remote = await apiFetch<Partial<CustomTopic>>('/api/v1/topics/pro-builder', {
    method: 'POST',
    body: JSON.stringify({ title, compare_with: compareWith }),
  });
  return mergeTopicWithLocal(remote.id || `pro-${Date.now()}`, remote);
}

export async function askQuestionLive(question: string): Promise<QaAnswer> {
  return apiFetch<QaAnswer>('/api/v1/qa', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export async function sendFollowUpLive(
  mode: 'reel' | 'qa',
  contextId: string,
  question: string,
  pageTopic = '',
  history: { q: string; a: string }[] = [],
  opts?: { threadId?: string | null; title?: string | null }
): Promise<Omit<FollowUpMessage, 'q'> & { guestTrial?: GuestTrialInfo }> {
  return apiFetch<Omit<FollowUpMessage, 'q'> & { guestTrial?: GuestTrialInfo }>('/api/v1/followup', {
    method: 'POST',
    body: JSON.stringify({
      mode,
      context_id: contextId,
      question,
      page_topic: pageTopic,
      history,
      thread_id: opts?.threadId || undefined,
      title: opts?.title || undefined,
    }),
  });
}

export async function fetchQaHistoryLive(limit = 40): Promise<QaHistoryItem[]> {
  const res = await apiFetch<{ items?: QaHistoryItem[] }>(`/api/v1/qa-history?limit=${limit}`);
  return Array.isArray(res?.items) ? res.items : [];
}

export async function deleteQaHistoryItemLive(threadId: string): Promise<{ deleted: boolean }> {
  return apiFetch<{ deleted: boolean }>(`/api/v1/qa-history/${encodeURIComponent(threadId)}`, {
    method: 'DELETE',
  });
}

export async function clearQaHistoryLive(): Promise<{ cleared: boolean; deleted?: number }> {
  return apiFetch<{ cleared: boolean; deleted?: number }>('/api/v1/qa-history', {
    method: 'DELETE',
  });
}

export async function fetchPoliticiansLive(params?: {
  q?: string;
  area?: string;
  chamber?: string;
  has_votes?: boolean;
  limit?: number;
}): Promise<PoliticiansListResponse> {
  const qs = new URLSearchParams();
  if (params?.q?.trim()) qs.set('q', params.q.trim());
  if (params?.area && params.area !== 'Tutti') qs.set('area', params.area);
  if (params?.chamber && params.chamber !== 'Tutte') qs.set('chamber', params.chamber);
  if (params?.has_votes) qs.set('has_votes', 'true');
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<PoliticiansListResponse>(`/api/v1/politicians${suffix}`);
}

function mergePoliticianWithLocal(id: string, remote: Partial<Politician>): Politician {
  const base = POLITICIANS[id];
  return {
    id: remote.id || base?.id || id,
    name: remote.name || base?.name || id,
    initials: remote.initials || base?.initials || id.slice(0, 2).toUpperCase(),
    role: remote.role || base?.role || 'Parlamentare • XIX Legislatura',
    party: remote.party || base?.party || 'Gruppo Misto',
    area: remote.area || base?.area || 'Opposizione',
    legislature: remote.legislature || base?.legislature || 'XIX Legislatura (2022–oggi)',
    verificationsCount: remote.verificationsCount ?? base?.verificationsCount ?? 0,
    votesVsWords:
      remote.votesVsWords && remote.votesVsWords.length > 0
        ? remote.votesVsWords
        : base?.votesVsWords || [],
    history: remote.history && remote.history.length > 0 ? remote.history : base?.history || [],
    chamber: remote.chamber,
    photoUrl: remote.photoUrl,
    birthYear: remote.birthYear,
    birthPlace: remote.birthPlace,
    education: remote.education || [],
    occupations: remote.occupations || [],
    partyHistory: remote.partyHistory || [],
    changedParty: remote.changedParty ?? false,
    institutionalRoles: remote.institutionalRoles || [],
    proposedBills: remote.proposedBills || [],
    parliamentarySummary: remote.parliamentarySummary,
    source: remote.source,
  };
}

export async function fetchPoliticianDetailLive(id: string): Promise<Politician> {
  const remote = await apiFetch<Partial<Politician>>(`/api/v1/politicians/${encodeURIComponent(id)}`);
  return mergePoliticianWithLocal(id, remote);
}

export async function enrichPoliticianLive(id: string): Promise<Politician> {
  const remote = await apiFetch<Partial<Politician>>(
    `/api/v1/politicians/${encodeURIComponent(id)}/enrich`,
    { method: 'POST' }
  );
  return mergePoliticianWithLocal(id, remote);
}

export async function enrichPoliticianVotesLive(id: string, force = false): Promise<Politician> {
  const suffix = force ? '?force=true' : '';
  const remote = await apiFetch<Partial<Politician>>(
    `/api/v1/politicians/${encodeURIComponent(id)}/enrich-votes${suffix}`,
    { method: 'POST' }
  );
  return mergePoliticianWithLocal(id, remote);
}

export async function fetchFeedLive(limit = 10): Promise<VerificationItem[]> {
  const items = await apiFetch<VerificationItem[]>(`/api/v1/feed?limit=${limit}`);
  return (items || []).filter((x) => x && x.id && Array.isArray(x.claims) && x.claims.length > 0);
}

export async function fetchVerificationByIdLive(id: string): Promise<VerificationItem> {
  return apiFetch<VerificationItem>(`/api/v1/verify/${encodeURIComponent(id)}`);
}

export interface StartVerifyResponse {
  verification_id: string;
  cached: boolean;
  status: 'queued' | 'processing' | 'done' | 'failed' | 'not_relevant';
  data?: VerificationItem & {
    irrelevanceReason?: string;
    creditRefunded?: boolean;
    refundNote?: string;
  };
  guestTrial?: GuestTrialInfo;
  detail?: string;
}

export async function startVideoVerificationLive(
  url: string,
  opts?: { planHint?: string; usingPack?: boolean }
): Promise<StartVerifyResponse> {
  return apiFetch<StartVerifyResponse>('/api/v1/verify', {
    method: 'POST',
    body: JSON.stringify({
      url,
      plan_hint: opts?.planHint,
      using_pack: Boolean(opts?.usingPack),
    }),
  });
}

export function subscribeVerificationStream(
  verificationId: string,
  handlers: {
    onStep: (step: number, label: string) => void;
    onDone: (item: VerificationItem) => void;
    onNotRelevant: (notice: OffTopicNotice) => void;
    onError: (message: string) => void;
  }
): () => void {
  const es = new EventSource(
    `${API_BASE_URL}/api/v1/verify/${encodeURIComponent(verificationId)}/stream`
  );

  es.addEventListener('step', (ev) => {
    try {
      const payload = JSON.parse((ev as MessageEvent).data) as { step: number; label: string };
      handlers.onStep(payload.step || 1, payload.label || 'Analisi in corso…');
    } catch {
      // ignore malformed event
    }
  });

  es.addEventListener('done', (ev) => {
    es.close();
    try {
      const item = JSON.parse((ev as MessageEvent).data) as VerificationItem;
      handlers.onDone(item);
    } catch {
      handlers.onError('Errore nella lettura del risultato della verifica.');
    }
  });

  es.addEventListener('not_relevant', (ev) => {
    es.close();
    try {
      const payload = JSON.parse((ev as MessageEvent).data) as {
        title?: string;
        irrelevanceReason?: string;
        creditRefunded?: boolean;
        refundNote?: string;
      };
      handlers.onNotRelevant({
        title: payload.title || 'Contenuto non politico/civico',
        reason:
          payload.irrelevanceReason ||
          'Questo video non tratta temi politici, economici o legislativi su cui VotoChiaro può effettuare fact-checking.',
        creditRefunded: Boolean(payload.creditRefunded),
        refundNote: payload.refundNote || '',
      });
    } catch {
      handlers.onNotRelevant({
        title: 'Contenuto non pertinente',
        reason: 'Questo video non riguarda temi politici, economici o legislativi verificabili.',
        creditRefunded: false,
      });
    }
  });

  es.addEventListener('error', (ev) => {
    es.close();
    const raw = (ev as MessageEvent).data;
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { message?: string };
        handlers.onError(parsed.message || 'Impossibile completare la verifica di questo video.');
        return;
      } catch {
        // fallback below
      }
    }
    handlers.onError('Connessione interrotta durante la verifica del video. Riprova tra poco.');
  });

  return () => es.close();
}

// --- Profilo Utente (/me), Feedback, Waitlist & Admin Tester ---

export interface RemoteUserProfile {
  uid: string;
  name: string;
  email: string;
  plan: 'free' | 'cittadino' | 'pro';
  is_admin?: boolean;
  weekly_requests_used?: number;
  monthly_videos_used?: number;
  monthly_qa_used?: number;
  extra_video_credits?: number;
  usage?: UsageSummary;
  alerts_enabled?: boolean;
  custom_topics?: string[];
  saved_verifications?: string[];
  followed_politicians?: string[];
  notify_coming_soon?: Record<string, boolean>;
}

export async function fetchMeLive(): Promise<RemoteUserProfile> {
  return apiFetch<RemoteUserProfile>('/api/v1/me');
}

export async function patchMeLive(
  patch: Partial<{
    name: string;
    alerts_enabled: boolean;
    custom_topics: string[];
    saved_verifications: string[];
    followed_politicians: string[];
    notify_coming_soon: Record<string, boolean>;
  }>
): Promise<RemoteUserProfile> {
  return apiFetch<RemoteUserProfile>('/api/v1/me', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function deleteMeLive(): Promise<{ deleted: boolean }> {
  return apiFetch<{ deleted: boolean }>('/api/v1/me', { method: 'DELETE' });
}

export async function submitAiFeedbackLive(payload: {
  helpful: boolean;
  target_type: 'qa' | 'reel';
  target_id: string;
  question: string;
  reason?: string;
  comment?: string;
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/api/v1/feedback/ai', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitAppFeedbackLive(payload: {
  rating: number;
  category: string;
  message: string;
  page?: string;
  email?: string;
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/api/v1/feedback/app', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitWaitlistLive(payload: {
  plan_id: 'cittadino' | 'pro' | 'pack-5' | 'pack-10' | 'pack-20';
  email?: string;
  note?: string;
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/api/v1/waitlist', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function adminSwitchPlanLive(payload: {
  plan?: 'free' | 'cittadino' | 'pro';
  extra_video_credits?: number;
  reset_usage?: boolean;
}): Promise<RemoteUserProfile> {
  return apiFetch<RemoteUserProfile>('/api/v1/admin/switch-plan', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface AdminOverviewResponse {
  feedback_ai_total: number;
  feedback_ai_recent: Array<{
    helpful: boolean;
    target_type: string;
    question: string;
    reason?: string;
    comment?: string;
    email?: string;
    created_at?: string;
  }>;
  feedback_app_total: number;
  feedback_app_recent: Array<{
    rating: number;
    category: string;
    message: string;
    email?: string;
    created_at?: string;
  }>;
  waitlist_total: number;
  waitlist_by_plan: Record<string, number>;
  waitlist_recent: Array<{
    plan_id: string;
    email?: string;
    note?: string;
    created_at?: string;
  }>;
}

export async function adminFetchOverviewLive(): Promise<AdminOverviewResponse> {
  return apiFetch<AdminOverviewResponse>('/api/v1/admin/overview');
}
