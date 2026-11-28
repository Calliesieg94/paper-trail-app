import { FlagType } from "./config";

export interface Manifest {
  generatedAtUtc: string;
  dataAsOf: string;
  tradeFiles: string[];
  flagFiles: string[];
  files: string[];
}

export interface Member {
  memberId: string;
  name: string;
  party: "Democrat" | "Republican" | "Independent" | "Unknown" | string;
  state: string | null;
  district: number | null;
  chamber: "House" | "Senate" | string;
  inOffice: boolean;
  committees: string[];
  trades: number | null;
  medianDaysToFile: number | null;
  lateShare: number | null;
  flagCount: number | null;
  lastTrade: string | null;
}

export interface Company {
  ticker: string;
  companyName: string | null;
  assetClass: "Stock" | "ETF" | string;
  sector: string | null;
  industry: string | null;
  trades: number | null;
  members: number | null;
}

export interface EdgeRow {
  memberId: string;
  ticker: string;
  year: number;
  trades: number;
  purchases: number;
  sales: number;
  owners: string[];
  firstTrade: string | null;
  lastTrade: string | null;
  flagTypes: string[];
  direction: "Bought" | "Sold" | "Both" | string;
}

export interface FlagRecord {
  flagId: string;
  flagType: FlagType;
  memberId: string;
  ticker: string;
  eventIds: string[];
  date: string;
  reason: string;
  committee: string | null;
}

export interface TradeRecord {
  eventId: string;
  memberId: string;
  ticker: string | null;
  assetDescription: string | null;
  assetClass: string | null;
  inNetwork: boolean;
  ownerLabel: string | null;
  actionLabel: string | null;
  transactionDate: string | null;
  filingDate: string | null;
  daysToFile: number | null;
  dateIssue: boolean;
  amountLow: number | null;
  amountHigh: number | null;
  stockReturn: number | null;
  spyReturn: number | null;
  excessReturn: number | null;
  timingScore: number | null;
  flagTypes: string[];
  version: string | null;
  sourceUrl: string | null;
}

export interface CoverageExclusion {
  stage: string;
  reason: string;
  records: number;
}

export interface UnmatchedMember {
  memberId: string;
  displayName: string;
}

export interface CompanyInfoFillIn {
  runAtUtc?: string | null;
  companiesMissingBefore?: number | null;
  filledFromSP500List?: number | null;
  filledFromNasdaqListing?: number | null;
  filledFromYahoo?: number | null;
  stillMissing?: string[];
  stillMissingTradeShare?: number | null;
  committeeFlagsBefore?: number | null;
  committeeFlagsAfter?: number | null;
  note?: string | null;
}

export interface Coverage {
  snapshotRevision: string;
  downloadedAtUtc: string;
  dataAsOf: string;
  scope: string;
  tradeEventsDownloaded: number;
  tradesInScope: number;
  tradesInNetwork: number;
  exclusions: CoverageExclusion[];
  tradesWithDateIssues: number;
  tradesWithReturns: number;
  unmatchedMembers: UnmatchedMember[];
  unmatchedTickers: string[];
  membersInScope: number;
  flagCounts: Record<string, number>;
  settings: Record<string, unknown>;
  companyInfoFillIn?: CompanyInfoFillIn;
}

export interface PricesWeekly {
  dates: string[];
  series: Record<string, (number | null)[]>;
}

export interface LeaderboardEntry {
  memberId: string;
  name: string;
  party: string;
  state: string | null;
  chamber: string;
  trades: number;
  lateTrades: number;
  lateShare: number;
}

export interface LeaderboardByYearEntry {
  year: number;
  trades: number;
  lateShare: number;
}

export interface FilterState {
  state: string;
  chamber: "Both" | "House" | "Senate";
  party: "All" | "Democrat" | "Republican" | "Independent";
  yearMin: number;
  yearMax: number;
  sector: string;
  owners: string[];
  flagTypes: FlagType[];
  flaggedOnly: boolean;
  stocksOnly: boolean;
  includeSingleMemberCompanies: boolean;
}

export type TabId =
  | "network"
  | "worth-a-look"
  | "late-filer-leaderboard"
  | "weekly-digest"
  | "watchlist"
  | "data-methods";

export interface SelectedNode {
  type: "member" | "company";
  id: string;
}

export interface AggregatedEdge {
  id: string;
  memberId: string;
  ticker: string;
  trades: number;
  purchases: number;
  sales: number;
  owners: string[];
  firstTrade: string | null;
  lastTrade: string | null;
  flagTypes: FlagType[];
  direction: "Bought" | "Sold" | "Both";
}

export interface GraphNode {
  id: string;
  nodeType: "member" | "company";
  entityId: string;
  label: string;
  sublabel: string;
  color: string;
  size: number;
  trades: number;
  connectedCount: number;
  flagTypes: FlagType[];
  party?: string;
  sector?: string | null;
  assetClass?: string;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  fx?: number;
  fy?: number;
}

export type EdgeLineStyle = "solid" | "dashed" | "dotted";

export interface GraphLink {
  id: string;
  source: string | GraphNode;
  target: string | GraphNode;
  memberId: string;
  ticker: string;
  trades: number;
  purchases: number;
  sales: number;
  owners: string[];
  lineStyle: EdgeLineStyle;
  direction: "Bought" | "Sold" | "Both";
  flagTypes: FlagType[];
  hasCommitteeOverlap: boolean;
  width: number;
}

export interface LoadedDataset {
  manifest: Manifest;
  members: Member[];
  companies: Company[];
  edges: EdgeRow[];
  flags: FlagRecord[];
  coverage: Coverage;
  pricesWeekly: PricesWeekly;
  leaderboard: LeaderboardEntry[];
  leaderboardByYear: LeaderboardByYearEntry[];
  memberMap: Map<string, Member>;
  companyMap: Map<string, Company>;
  minYear: number;
  maxYear: number;
  availableSectors: string[];
  sectorColorMap: Record<string, string>;
  tradeFileYears: Map<number, string>;
}
