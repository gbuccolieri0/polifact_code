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

export interface CustomTopic {
  id: string;
  category: string;
  name: string;
  source: string;
  desc: string;
  simpleText: string;
  metrics: TopicMetric[];
  highlight: string;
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
  claims: Claim[];
}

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
}

export interface PoliticianHistoryItem {
  date: string;
  verdict: VerdictType;
  quote: string;
  verificationId: string | null;
}

export interface Politician {
  id: string;
  name: string;
  initials: string;
  role: string;
  party: string;
  area: PoliticianArea;
  legislature: string;
  verificationsCount: number;
  votesVsWords: VoteVsWord[];
  history: PoliticianHistoryItem[];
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

export interface QaAnswer {
  question: string;
  badge: string;
  points: string[];
  deepLinks: DeepLinkItem[];
}

export interface FollowUpMessage {
  q: string;
  a: string;
  source: string;
}

export interface UserProfile {
  name: string;
  email: string;
  plan: PlanId;
  alertsEnabled: boolean;
}
