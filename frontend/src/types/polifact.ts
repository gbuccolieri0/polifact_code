export type TabId = 'verifica' | 'politici' | 'governi' | 'bussola' | 'profilo';
export type ReadingMode = 'simple' | 'tech';
export type PlanId = 'free' | 'cittadino' | 'pro';
export type VerdictType = 'confermato' | 'impreciso' | 'smentito' | 'opinione';
export type PoliticianArea = 'Governo' | 'Opposizione';

export interface GlossaryEntry {
  term: string;
  category: string;
  def: string;
}

export interface TopicMetric {
  label: string;
  value: string;
  delta: string;
}

export interface TopicLatestLaw {
  title: string;
  year?: string;
  status?: string;
  summary: string;
}

export interface TopicGovAction {
  govId?: string | null;
  govName: string;
  period: string;
  action: string;
}

export interface SourceLink {
  title: string;
  url: string;
  domain?: string;
  official?: boolean;
}

export interface OffTopicNotice {
  title: string;
  reason: string;
  creditRefunded: boolean;
  refundNote?: string;
}

export interface CustomTopic {
  id: string;
  category: string;
  name: string;
  source: string;
  sourceUrl?: string;
  desc: string;
  simpleText: string;
  trendNote?: string;
  metrics: TopicMetric[];
  highlight: string;
  latestLaws?: TopicLatestLaw[];
  governmentsTimeline?: TopicGovAction[];
  keyQuestions?: string[];
  relatedVerificationIds?: string[];
  updatedAt?: string;
}

export interface TopupPack {
  id: string;
  videos: number;
  price: string;
  tag: string;
}

export interface ClaimSource {
  entity: string;
  doc: string;
  date: string;
  code: string;
  excerpt: string;
  url?: string;
  domain?: string;
}

export interface Claim {
  index: number;
  quote: string;
  verdict: VerdictType;
  simpleExplanation: string;
  realLifeImpact: string;
  summary: string;
  glossaryKeys?: string[];
  declaredLabel: string;
  declaredValue: string;
  declaredSub: string;
  officialLabel: string;
  officialValue: string;
  officialSub: string;
  barDeclaredPct: number;
  barOfficialPct: number;
  source: ClaimSource;
}

export interface VerificationItem {
  id: string;
  title: string;
  headlineQuestion: string;
  headlineVerdict: VerdictType;
  platform: string;
  duration: string;
  date: string;
  politicianId: string;
  politicianName: string;
  recognitionMethod: string;
  sourceUrl: string;
  thumbLabel: string;
  viewsToday: string;
  transcript?: string;
  analysisMode?: 'audio_full' | 'audio_partial' | 'metadata_only' | string;
  coverageLabel?: string;
  actualDurationSeconds?: number;
  analyzedDurationSeconds?: number;
  maxAllowedDurationSeconds?: number;
  planTierApplied?: string;
  truncatedByPlan?: boolean;
  truncationNotice?: string;
  followUpTopics?: string[];
  sourceLinks?: SourceLink[];
  claims: Claim[];
}

export type PoliticianDetailTab = 'voti' | 'storia' | 'leggi' | 'verifiche';

export interface VoteVsWord {
  topic: string;
  saidDate: string;
  saidQuote: string;
  voteSimple: string;
  voteOutcome: string;
  voteAct: string;
  voteDate: string;
  alignment: 'Coerente' | 'Divergente';
  simpleNote: string;
  techNote: string;
  glossaryKey?: string;
  sourceUrl?: string;
}

export interface PoliticianHistoryItem {
  date: string;
  verdict: VerdictType;
  quote: string;
  verificationId: string | null;
}

export interface PartyHistoryEntry {
  party: string;
  from?: string;
  to?: string;
  isCurrent?: boolean;
}

export interface InstitutionalRole {
  role: string;
  from?: string;
  to?: string;
}

export interface ProposedBill {
  title: string;
  year?: string;
  status?: string;
  summary: string;
}

export interface PoliticianListItem {
  id: string;
  name: string;
  initials: string;
  role: string;
  party: string;
  area: PoliticianArea | string;
  chamber?: string;
  photoUrl?: string | null;
  changedParty?: boolean;
  partyCount?: number;
  votesCount?: number;
  verificationsCount: number;
}

export interface PoliticiansListResponse {
  total: number;
  matched: number;
  items: PoliticianListItem[];
}

export interface Politician {
  id: string;
  name: string;
  initials: string;
  role: string;
  party: string;
  area: PoliticianArea | string;
  legislature: string;
  verificationsCount: number;
  votesVsWords: VoteVsWord[];
  history: PoliticianHistoryItem[];
  chamber?: string;
  photoUrl?: string | null;
  birthYear?: string;
  birthPlace?: string;
  education?: string[];
  occupations?: string[];
  partyHistory?: PartyHistoryEntry[];
  changedParty?: boolean;
  institutionalRoles?: InstitutionalRole[];
  proposedBills?: ProposedBill[];
  parliamentarySummary?: string;
  source?: string;
}

export interface GovMetric {
  key: string;
  label: string;
  glossary: string | null;
  unit: string;
  itIn: number;
  itOut: number;
  euIn: number;
  euOut: number;
  source: string;
}

export interface FlagshipLaw {
  id: string;
  title: string;
  area?: string;
  actionType: string;
  changeSummary: string;
  forYouWho: string;
  forYouChange: string;
  forYouOut: string;
  costAnalogy: string;
  objective: string;
  estimatedCost: string;
  actualCost: string;
  estPct: number;
  actPct: number;
  status: 'In vigore' | 'Modificata' | 'Abrogata';
  statusCls: string;
  decretiNote: string;
  relatedVerificationId: string | null;
}

export interface GovMinister {
  role: string;
  name: string;
  party: string;
  politicianId?: string;
}

export interface GovKeyEvent {
  date: string;
  title: string;
  summary: string;
}

export interface GovExtraLaw {
  title: string;
  area: string;
  year: string;
  status: string;
  summary: string;
}

export interface BudgetProposal {
  year: string;
  title: string;
  status: string;
  size?: string;
  summary: string;
  keyMeasures: string[];
}

export interface OppositionProposal {
  area: string;
  title: string;
  actRef?: string;
  summary: string;
}

export interface OppositionPartyPlan {
  id: string;
  partyName: string;
  shortName: string;
  leader: string;
  leaderPoliticianId?: string;
  govIds: string[]; // governi rispetto ai quali è all'opposizione
  hasSufficientData?: boolean;
  planSummary: string;
  counterBudget: string;
  proposals: OppositionProposal[];
  sourcesUsed?: string[];
  updatedAt?: string;
}

export interface Government {
  id: string;
  shortName: string;
  fullName: string;
  dates: string;
  days: string;
  coalition: string;
  contextPills: string[];
  simpleSummary: {
    situation: string;
    citizens: string;
    economy: string;
  };
  simpleCompare: {
    prezzi: string;
    lavoro: string;
    conti: string;
    debito: string;
  };
  metrics: GovMetric[];
  laws: FlagshipLaw[];
  budgetProposals?: BudgetProposal[];
  keyMinisters?: GovMinister[];
  keyEvents?: GovKeyEvent[];
  deepDiveQuestions?: string[];
  legislativeSummary?: string;
  extraLaws?: GovExtraLaw[];
  blockedProposals?: GovExtraLaw[];
  enrichedSources?: string[];
  enrichedUpdatedAt?: string;
}

export interface DeepLinkItem {
  type: 'gov' | 'law' | 'compare' | 'politician';
  govId?: string;
  lawId?: string;
  govA?: string;
  govB?: string;
  politicianId?: string;
  label: string;
  sub: string;
}

export interface GuestTrialInfo {
  videosUsed: number;
  videosLimit: number;
  qaUsed: number;
  qaLimit: number;
}

export interface QaAnswer {
  threadId?: string;
  question: string;
  badge: string;
  intro?: string;
  points: string[];
  followUpTopics?: string[];
  sourcesUsed?: string[];
  sourceLinks?: SourceLink[];
  guestTrial?: GuestTrialInfo;
  fromCache?: boolean;
  deepLinks: DeepLinkItem[];
}

export interface FollowUpMessage {
  q: string;
  a: string;
  source: string;
  sourceLinks?: SourceLink[];
  createdAt?: string;
}

export interface QaHistoryItem {
  id: string;
  mode: 'qa' | 'reel';
  question: string;
  verificationId?: string | null;
  answer?: QaAnswer | null;
  followUps: FollowUpMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface UsageSummary {
  todayPct: number;
  weeklyPct: number;
  videosMonthPct: number;
  qaMonthPct: number;
}

export interface UserProfile {
  name: string;
  email: string;
  plan: PlanId;
  alertsEnabled: boolean;
}
