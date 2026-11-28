import { buildSectorColorMap } from "../config";
import {
  Company,
  Coverage,
  EdgeRow,
  FlagRecord,
  LeaderboardByYearEntry,
  LeaderboardEntry,
  LoadedDataset,
  Manifest,
  Member,
  PricesWeekly,
  TradeRecord,
} from "../types";

export interface LoadProgress {
  completed: number;
  total: number;
  stage: string;
}

export function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} ${response.statusText || "Error"} while loading ${url}`
    );
  }
  return (await response.json()) as T;
}

export function parseTradeYearFromFilename(filename: string): number | null {
  const match = filename.match(/trades_(\d{4})\.json$/i);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  return Number.isNaN(year) ? null : year;
}

export async function loadInitialDataset(
  baseUrlInput: string,
  onProgress?: (progress: LoadProgress) => void,
  signal?: AbortSignal
): Promise<LoadedDataset> {
  const baseUrl = normalizeBaseUrl(baseUrlInput);

  onProgress?.({
    completed: 0,
    total: 1,
    stage: "Loading dataset manifest…",
  });

  const manifest = await fetchJson<Manifest>(`${baseUrl}manifest.json`, signal);

  const flagFiles = Array.isArray(manifest.flagFiles) ? manifest.flagFiles : [];
  const coreFiles = [
    "members.json",
    "companies.json",
    "edges.json",
    "coverage.json",
    "prices_weekly.json",
    "leaderboard.json",
    "leaderboard_by_year.json",
  ];
  const totalFiles = 1 + coreFiles.length + flagFiles.length;
  let completedFiles = 1;

  const report = (label: string) => {
    completedFiles += 1;
    onProgress?.({
      completed: completedFiles,
      total: totalFiles,
      stage: label,
    });
  };

  onProgress?.({
    completed: completedFiles,
    total: totalFiles,
    stage: `Loading core data and ${flagFiles.length} flag ${
      flagFiles.length === 1 ? "file" : "files"
    }…`,
  });

  const trackedFetch = async <T,>(filename: string): Promise<T> => {
    const data = await fetchJson<T>(`${baseUrl}${filename}`, signal);
    report(`Loaded ${filename}`);
    return data;
  };

  const [
    members,
    companies,
    edges,
    coverage,
    pricesWeekly,
    leaderboard,
    leaderboardByYear,
    ...flagArrays
  ] = await Promise.all([
    trackedFetch<Member[]>("members.json"),
    trackedFetch<Company[]>("companies.json"),
    trackedFetch<EdgeRow[]>("edges.json"),
    trackedFetch<Coverage>("coverage.json"),
    trackedFetch<PricesWeekly>("prices_weekly.json"),
    trackedFetch<LeaderboardEntry[]>("leaderboard.json"),
    trackedFetch<LeaderboardByYearEntry[]>("leaderboard_by_year.json"),
    ...flagFiles.map((file) => trackedFetch<FlagRecord[]>(file)),
  ]);

  const flags: FlagRecord[] = flagArrays.flat();

  const memberMap = new Map<string, Member>();
  for (const m of members) {
    memberMap.set(m.memberId, m);
  }

  const companyMap = new Map<string, Company>();
  const sectors: string[] = [];
  for (const c of companies) {
    companyMap.set(c.ticker, c);
    if (c.sector && c.sector.trim() !== "") {
      sectors.push(c.sector.trim());
    }
  }

  let minYear = Infinity;
  let maxYear = -Infinity;
  for (const edge of edges) {
    if (typeof edge.year === "number" && !Number.isNaN(edge.year)) {
      if (edge.year < minYear) minYear = edge.year;
      if (edge.year > maxYear) maxYear = edge.year;
    }
  }
  if (!Number.isFinite(minYear) || !Number.isFinite(maxYear)) {
    const fallbackYear = new Date().getFullYear();
    minYear = fallbackYear;
    maxYear = fallbackYear;
  }

  const tradeFileYears = new Map<number, string>();
  const tradeFiles = Array.isArray(manifest.tradeFiles)
    ? manifest.tradeFiles
    : [];
  for (const file of tradeFiles) {
    const year = parseTradeYearFromFilename(file);
    if (year !== null) {
      tradeFileYears.set(year, file);
    }
  }

  const availableSectors = [...new Set(sectors)].sort((a, b) =>
    a.localeCompare(b)
  );
  const sectorColorMap = buildSectorColorMap(availableSectors);

  return {
    manifest,
    members,
    companies,
    edges,
    flags,
    coverage,
    pricesWeekly,
    leaderboard: Array.isArray(leaderboard) ? leaderboard : [],
    leaderboardByYear: Array.isArray(leaderboardByYear) ? leaderboardByYear : [],
    memberMap,
    companyMap,
    minYear,
    maxYear,
    availableSectors,
    sectorColorMap,
    tradeFileYears,
  };
}

// In-memory cache for lazy-loaded trades_YYYY.json files (scoped by baseUrl)
const tradeCache = new Map<string, TradeRecord[]>();
const tradeByEventIdCache = new Map<string, Map<string, TradeRecord>>();
const inFlightRequests = new Map<string, Promise<TradeRecord[]>>();

function cacheKey(baseUrl: string, year: number): string {
  return `${normalizeBaseUrl(baseUrl)}::${year}`;
}

export function getCachedTradesForYear(
  baseUrl: string,
  year: number
): TradeRecord[] | undefined {
  return tradeCache.get(cacheKey(baseUrl, year));
}

export function getCachedTradeByEventId(
  baseUrl: string,
  year: number,
  eventId: string
): TradeRecord | undefined {
  return tradeByEventIdCache.get(cacheKey(baseUrl, year))?.get(eventId);
}

export function clearTradeCache(): void {
  tradeCache.clear();
  tradeByEventIdCache.clear();
  inFlightRequests.clear();
}

export async function fetchTradesForYear(
  baseUrlInput: string,
  year: number,
  tradeFileYears: Map<number, string>
): Promise<TradeRecord[]> {
  const baseUrl = normalizeBaseUrl(baseUrlInput);
  const key = cacheKey(baseUrl, year);

  const cached = tradeCache.get(key);
  if (cached) return cached;

  const existingPromise = inFlightRequests.get(key);
  if (existingPromise) return existingPromise;

  const filename = tradeFileYears.get(year) || `trades_${year}.json`;

  const promise = fetchJson<TradeRecord[]>(`${baseUrl}${filename}`)
    .then((records) => {
      const safeRecords = Array.isArray(records) ? records : [];
      tradeCache.set(key, safeRecords);
      const byId = new Map<string, TradeRecord>();
      for (const rec of safeRecords) {
        if (rec.eventId) byId.set(rec.eventId, rec);
      }
      tradeByEventIdCache.set(key, byId);
      inFlightRequests.delete(key);
      return safeRecords;
    })
    .catch((err) => {
      inFlightRequests.delete(key);
      throw err;
    });

  inFlightRequests.set(key, promise);
  return promise;
}
