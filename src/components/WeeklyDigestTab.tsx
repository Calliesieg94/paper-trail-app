import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
} from "lucide-react";
import { ALL_FLAG_TYPES, FLAG_METADATA, FlagType } from "../config";
import {
  fetchTradesForYear,
  getCachedTradesForYear,
} from "../services/dataLoader";
import {
  FlagRecord,
  LoadedDataset,
  SelectedNode,
  TradeRecord,
} from "../types";
import {
  NOT_DISCLOSED,
  downloadCsv,
  formatAmountRange,
  formatDate,
  formatNumber,
  formatPercent,
  getStateFullName,
  isKnownFlagType,
} from "../utils/formatters";
import { FlagChip, LeadCard } from "./LeadCard";

interface WeeklyDigestTabProps {
  dataset: LoadedDataset;
  baseUrl: string;
  watchlistSet: Set<string>;
  onInspectNode: (node: SelectedNode) => void;
  onOpenTiming: (trade: TradeRecord) => void;
}

interface DigestWeek {
  start: string; // Saturday YYYY-MM-DD
  end: string; // Friday YYYY-MM-DD
  label: string;
}

function parseIsoDateUtc(iso: string): Date | null {
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const y = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10) - 1;
  const d = Number.parseInt(match[3], 10);
  const dt = new Date(Date.UTC(y, m, d));
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function toIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysUtc(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function getFridayEndingWeekForDate(date: Date): { start: Date; end: Date } {
  // 0=Sun, 1=Mon, ..., 5=Fri, 6=Sat
  const dow = date.getUTCDay();
  const daysUntilFriday = (5 - dow + 7) % 7;
  const end = addDaysUtc(date, daysUntilFriday);
  const start = addDaysUtc(end, -6);
  return { start, end };
}

function formatWeekRangeLabel(start: Date, end: Date): string {
  const fmtMonthDay = (dt: Date) =>
    dt.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const startYear = start.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  if (startYear === endYear) {
    return `${fmtMonthDay(start)} – ${fmtMonthDay(end)}, ${endYear}`;
  }
  return `${fmtMonthDay(start)}, ${startYear} – ${fmtMonthDay(end)}, ${endYear}`;
}

function buildFridayWeeks(minYear: number, dataAsOfStr: string): DigestWeek[] {
  const asOfDate =
    parseIsoDateUtc(dataAsOfStr) || new Date(Date.UTC(minYear, 11, 31));
  const latestWeek = getFridayEndingWeekForDate(asOfDate);
  const firstDate = new Date(Date.UTC(minYear, 0, 1));
  const firstWeek = getFridayEndingWeekForDate(firstDate);

  const weeks: DigestWeek[] = [];
  let cursorEnd = firstWeek.end;
  while (cursorEnd.getTime() <= latestWeek.end.getTime()) {
    const cursorStart = addDaysUtc(cursorEnd, -6);
    weeks.push({
      start: toIsoDateUtc(cursorStart),
      end: toIsoDateUtc(cursorEnd),
      label: formatWeekRangeLabel(cursorStart, cursorEnd),
    });
    cursorEnd = addDaysUtc(cursorEnd, 7);
  }
  return weeks;
}

export function WeeklyDigestTab({
  dataset,
  baseUrl,
  watchlistSet,
  onInspectNode,
  onOpenTiming,
}: WeeklyDigestTabProps) {
  const dataAsOf =
    dataset.manifest.dataAsOf ||
    dataset.coverage.dataAsOf ||
    `${dataset.maxYear}-12-31`;

  const weeks = useMemo(
    () => buildFridayWeeks(dataset.minYear, dataAsOf),
    [dataset.minYear, dataAsOf]
  );

  // Default to the week containing manifest.dataAsOf (the last entry in ascending list)
  const [selectedWeekEnd, setSelectedWeekEnd] = useState<string>(() =>
    weeks.length > 0 ? weeks[weeks.length - 1].end : ""
  );
  const [watchlistOnly, setWatchlistOnly] = useState<boolean>(false);

  // Sync default if dataset changes and selectedWeekEnd is no longer valid
  useEffect(() => {
    if (
      weeks.length > 0 &&
      !weeks.some((w) => w.end === selectedWeekEnd)
    ) {
      setSelectedWeekEnd(weeks[weeks.length - 1].end);
    }
  }, [weeks, selectedWeekEnd]);

  const currentWeekIdx = useMemo(() => {
    const idx = weeks.findIndex((w) => w.end === selectedWeekEnd);
    return idx >= 0 ? idx : Math.max(0, weeks.length - 1);
  }, [weeks, selectedWeekEnd]);

  const currentWeek = weeks[currentWeekIdx];

  // trades_YYYY.json is partitioned by transactionDate year, so filings made public in
  // year Y can come from trades_Y.json or earlier transaction years (notably Y-1 for
  // late filings and Dec-to-Jan rollovers). Load Y and Y-1 (plus startYear if distinct).
  const neededYears = useMemo(() => {
    if (!currentWeek) return [];
    const endYear = Number.parseInt(currentWeek.end.slice(0, 4), 10);
    const startYear = Number.parseInt(currentWeek.start.slice(0, 4), 10);
    const candidates = [endYear, startYear, endYear - 1];
    const unique = Array.from(new Set(candidates)).filter((y) =>
      dataset.tradeFileYears.has(y)
    );
    return unique.sort((a, b) => b - a);
  }, [currentWeek, dataset.tradeFileYears]);

  const [loadedTrades, setLoadedTrades] = useState<TradeRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingYear, setLoadingYear] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;

    async function loadNeededYears() {
      setLoadError(null);
      const collected: TradeRecord[] = [];
      const missingYears: number[] = [];

      for (const year of neededYears) {
        const cached = getCachedTradesForYear(baseUrl, year);
        if (cached) {
          collected.push(...cached);
        } else {
          missingYears.push(year);
        }
      }

      if (!cancelled) {
        setLoadedTrades([...collected]);
      }

      if (missingYears.length === 0) {
        if (!cancelled) {
          setIsLoading(false);
          setLoadingYear(null);
        }
        return;
      }

      if (!cancelled) {
        setIsLoading(true);
      }

      for (const year of missingYears) {
        if (cancelled) return;
        setLoadingYear(year);
        try {
          const yearRecords = await fetchTradesForYear(
            baseUrl,
            year,
            dataset.tradeFileYears
          );
          if (cancelled) return;
          collected.push(...yearRecords);
          setLoadedTrades([...collected]);
        } catch (err) {
          if (cancelled) return;
          setLoadError(
            err instanceof Error
              ? err.message
              : `Failed to load trades for ${year}.`
          );
          break;
        }
      }

      if (!cancelled) {
        setIsLoading(false);
        setLoadingYear(null);
      }
    }

    loadNeededYears();

    return () => {
      cancelled = true;
    };
  }, [neededYears, baseUrl, dataset.tradeFileYears, retrySeq]);

  // Trades whose filingDate falls within [currentWeek.start, currentWeek.end]
  const weekTrades = useMemo(() => {
    if (!currentWeek) return [];
    const seen = new Set<string>();
    const results: TradeRecord[] = [];
    for (const trade of loadedTrades) {
      const fDate = trade.filingDate;
      if (!fDate || fDate < currentWeek.start || fDate > currentWeek.end) {
        continue;
      }
      if (watchlistOnly && !watchlistSet.has(trade.memberId)) {
        continue;
      }
      if (trade.eventId) {
        if (seen.has(trade.eventId)) continue;
        seen.add(trade.eventId);
      }
      results.push(trade);
    }
    results.sort(
      (a, b) =>
        (b.filingDate || "").localeCompare(a.filingDate || "") ||
        (b.transactionDate || "").localeCompare(a.transactionDate || "")
    );
    return results;
  }, [loadedTrades, currentWeek, watchlistOnly, watchlistSet]);

  const weekTradeByEventId = useMemo(() => {
    const map = new Map<string, TradeRecord>();
    for (const t of weekTrades) {
      if (t.eventId) map.set(t.eventId, t);
    }
    return map;
  }, [weekTrades]);

  const allLoadedTradeByEventId = useMemo(() => {
    const map = new Map<string, TradeRecord>();
    for (const t of loadedTrades) {
      if (t.eventId) map.set(t.eventId, t);
    }
    return map;
  }, [loadedTrades]);

  // Flags whose trades were made public during the selected week
  const weekFlags = useMemo(() => {
    if (weekTradeByEventId.size === 0) return [];
    const matched: FlagRecord[] = [];
    for (const flag of dataset.flags) {
      if (watchlistOnly && !watchlistSet.has(flag.memberId)) continue;
      if (
        Array.isArray(flag.eventIds) &&
        flag.eventIds.some((eid) => weekTradeByEventId.has(eid))
      ) {
        matched.push(flag);
      }
    }
    matched.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    return matched;
  }, [dataset.flags, weekTradeByEventId, watchlistOnly, watchlistSet]);

  // Map eventId -> human-readable flag labels for CSV export
  const flagLabelsByEventId = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const flag of weekFlags) {
      const label = FLAG_METADATA[flag.flagType]?.label || flag.flagType;
      for (const eid of flag.eventIds || []) {
        let set = map.get(eid);
        if (!set) {
          set = new Set<string>();
          map.set(eid, set);
        }
        set.add(label);
      }
    }
    return map;
  }, [weekFlags]);

  // Group Lead Cards by flag type in standard editorial order
  const groupedFlags = useMemo(() => {
    const groups: { flagType: FlagType; flags: FlagRecord[] }[] = [];
    for (const ft of ALL_FLAG_TYPES) {
      const items = weekFlags.filter((f) => f.flagType === ft);
      if (items.length > 0) {
        groups.push({ flagType: ft, flags: items });
      }
    }
    return groups;
  }, [weekFlags]);

  // Summary metrics
  const summary = useMemo(() => {
    const memberIds = new Set<string>();
    let withDaysCount = 0;
    let lateCount = 0;
    for (const t of weekTrades) {
      if (t.memberId) memberIds.add(t.memberId);
      if (typeof t.daysToFile === "number" && !Number.isNaN(t.daysToFile)) {
        withDaysCount += 1;
        if (t.daysToFile > 45) lateCount += 1;
      }
    }
    return {
      tradesCount: weekTrades.length,
      membersCount: memberIds.size,
      flagsCount: weekFlags.length,
      lateShare: withDaysCount > 0 ? lateCount / withDaysCount : null,
    };
  }, [weekTrades, weekFlags]);

  const handleExportCsv = () => {
    if (!currentWeek || weekTrades.length === 0) return;
    const headers = [
      "Member Name",
      "Party",
      "State",
      "Ticker",
      "Company",
      "Action",
      "Amount Range",
      "Transaction Date",
      "Filing Date",
      "Days to File",
      "Flags",
      "Source Link",
    ];
    const rows = weekTrades.map((trade) => {
      const member = dataset.memberMap.get(trade.memberId);
      const ticker = (trade.ticker || "").trim();
      const company = ticker ? dataset.companyMap.get(ticker) : undefined;
      const companyDisplay =
        company?.companyName?.trim() ||
        trade.assetDescription?.trim() ||
        NOT_DISCLOSED;

      const labels = new Set<string>();
      const fromFlags = trade.eventId
        ? flagLabelsByEventId.get(trade.eventId)
        : undefined;
      if (fromFlags) {
        for (const l of fromFlags) labels.add(l);
      }
      if (Array.isArray(trade.flagTypes)) {
        for (const ft of trade.flagTypes) {
          if (isKnownFlagType(ft)) {
            labels.add(FLAG_METADATA[ft].label);
          } else if (ft) {
            labels.add(ft);
          }
        }
      }

      return [
        member?.name || trade.memberId || NOT_DISCLOSED,
        member?.party || NOT_DISCLOSED,
        getStateFullName(member?.state),
        ticker || NOT_DISCLOSED,
        companyDisplay,
        trade.actionLabel || NOT_DISCLOSED,
        formatAmountRange(trade.amountLow, trade.amountHigh),
        formatDate(trade.transactionDate),
        formatDate(trade.filingDate),
        typeof trade.daysToFile === "number" && !Number.isNaN(trade.daysToFile)
          ? Math.round(trade.daysToFile)
          : NOT_DISCLOSED,
        labels.size > 0 ? Array.from(labels).join("; ") : "",
        trade.sourceUrl || NOT_DISCLOSED,
      ];
    });

    const suffix = watchlistOnly ? "-watchlist" : "";
    downloadCsv(
      `weekly-digest-${currentWeek.end}${suffix}.csv`,
      headers,
      rows
    );
  };

  const canGoPrev = currentWeekIdx > 0;
  const canGoNext = currentWeekIdx < weeks.length - 1;

  // Render dropdown options newest-first for rapid scanning
  const dropdownWeeks = useMemo(() => [...weeks].reverse(), [weeks]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Controls bar */}
      <section className="rounded-[14px] border border-[#E3E6EE] bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#111827]">
              Weekly Digest
            </h2>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              Disclosed congressional trades made public during each week ending
              Friday (grouped by filing date).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Previous / Week select / Next */}
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (canGoPrev) setSelectedWeekEnd(weeks[currentWeekIdx - 1].end);
                }}
                disabled={!canGoPrev}
                aria-label="Previous week"
                className="inline-flex items-center gap-1 rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>

              <label htmlFor="digest-week-select" className="sr-only">
                Select week ending Friday
              </label>
              <select
                id="digest-week-select"
                value={currentWeek?.end || ""}
                onChange={(e) => setSelectedWeekEnd(e.target.value)}
                className="rounded-lg border border-[#D8DCE6] bg-[#F9FAFC] px-3 py-1.5 text-xs font-medium text-[#111827] tabular-nums focus:border-[#111827] focus:bg-white focus:outline-none"
              >
                {dropdownWeeks.map((w) => (
                  <option key={w.end} value={w.end}>
                    {w.label} (ending Fri {w.end})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  if (canGoNext) setSelectedWeekEnd(weeks[currentWeekIdx + 1].end);
                }}
                disabled={!canGoNext}
                aria-label="Next week"
                className="inline-flex items-center gap-1 rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Watchlist only toggle */}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D8DCE6] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F9FAFC]">
              <input
                type="checkbox"
                checked={watchlistOnly}
                onChange={(e) => setWatchlistOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#9CA3AF] accent-[#111827]"
              />
              <span>Watchlist only</span>
              {watchlistSet.size > 0 && (
                <span className="text-[#4B5563] tabular-nums">
                  ({watchlistSet.size})
                </span>
              )}
            </label>

            {/* Export CSV */}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={isLoading || weekTrades.length === 0}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8DCE6] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Loading or error notice */}
        {isLoading && (
          <div className="mt-4 rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] px-3.5 py-2 text-xs text-[#374151] tabular-nums">
            Loading disclosed trades
            {loadingYear ? ` for ${loadingYear}` : ""}…
          </div>
        )}

        {loadError && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-[#F5C2C7] bg-[#FDF2F2] px-3.5 py-2 text-xs text-[#991B1B]">
            <span className="truncate">{loadError}</span>
            <button
              type="button"
              onClick={() => setRetrySeq((s) => s + 1)}
              className="inline-flex shrink-0 items-center gap-1 rounded bg-white px-2.5 py-1 font-medium text-[#111827] hover:bg-[#F3F4F6]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {/* Summary tiles */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[12px] border border-[#E3E6EE] bg-[#F9FAFC] p-3.5">
            <p className="text-xs font-medium text-[#4B5563]">
              Trades made public
            </p>
            <p className="font-heading mt-1 text-2xl font-bold text-[#111827] tabular-nums">
              {formatNumber(summary.tradesCount)}
            </p>
          </div>

          <div className="rounded-[12px] border border-[#E3E6EE] bg-[#F9FAFC] p-3.5">
            <p className="text-xs font-medium text-[#4B5563]">
              Members filing
            </p>
            <p className="font-heading mt-1 text-2xl font-bold text-[#111827] tabular-nums">
              {formatNumber(summary.membersCount)}
            </p>
          </div>

          <div className="rounded-[12px] border border-[#E3E6EE] bg-[#FEF9E7]/65 p-3.5">
            <p className="text-xs font-medium text-[#422E04]">
              Flags raised on those trades
            </p>
            <p className="font-heading mt-1 text-2xl font-bold text-[#111827] tabular-nums">
              {formatNumber(summary.flagsCount)}
            </p>
          </div>

          <div className="rounded-[12px] border border-[#E3E6EE] bg-[#F9FAFC] p-3.5">
            <p className="text-xs font-medium text-[#4B5563]">
              Share filed late (&gt;45 days)
            </p>
            <p className="font-heading mt-1 text-2xl font-bold text-[#111827] tabular-nums">
              {formatPercent(summary.lateShare)}
            </p>
          </div>
        </div>
      </section>

      {/* Empty state or Grouped Lead Cards */}
      {!isLoading && weekTrades.length === 0 ? (
        <section className="rounded-[14px] border border-[#E3E6EE] bg-white px-6 py-14 text-center">
          <p className="text-sm font-medium text-[#111827]">
            No filings were made public this week.
          </p>
          {watchlistOnly && watchlistSet.size === 0 && (
            <p className="mt-1.5 text-xs text-[#4B5563]">
              Your watchlist is currently empty. Turn off “Watchlist only” or
              star members from their profile to filter by watchlist.
            </p>
          )}
        </section>
      ) : groupedFlags.length === 0 && !isLoading ? (
        <section className="rounded-[14px] border border-[#E3E6EE] bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-[#111827]">
            No analytical flags were raised on trades made public during{" "}
            {currentWeek?.label}.
          </p>
          <p className="mt-1 text-xs text-[#4B5563] tabular-nums">
            {formatNumber(summary.tradesCount)} disclosed{" "}
            {summary.tradesCount === 1 ? "trade was" : "trades were"} made
            public this week; use Export CSV above to review all rows.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          {groupedFlags.map(({ flagType, flags }) => (
            <section
              key={flagType}
              aria-label={`${FLAG_METADATA[flagType].label} Lead Cards`}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E6EE] pb-2">
                <div className="flex items-center gap-2.5">
                  <FlagChip flagType={flagType} />
                  <h3 className="font-heading text-base font-bold text-[#111827]">
                    {FLAG_METADATA[flagType].label}
                  </h3>
                </div>
                <span className="text-xs font-medium text-[#4B5563] tabular-nums">
                  {flags.length.toLocaleString("en-US")}{" "}
                  {flags.length === 1 ? "flag" : "flags"}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                {flags.map((flag) => {
                  const primaryTrade =
                    flag.eventIds
                      ?.map((eid) => weekTradeByEventId.get(eid))
                      .find(Boolean) ||
                    flag.eventIds
                      ?.map((eid) => allLoadedTradeByEventId.get(eid))
                      .find(Boolean);

                  return (
                    <LeadCard
                      key={flag.flagId}
                      flag={flag}
                      member={dataset.memberMap.get(flag.memberId)}
                      company={dataset.companyMap.get(flag.ticker)}
                      primaryTrade={primaryTrade}
                      isLoadingTrade={isLoading && !primaryTrade}
                      onClickMember={(memberId) =>
                        onInspectNode({ type: "member", id: memberId })
                      }
                      onClickCompany={(ticker) =>
                        onInspectNode({ type: "company", id: ticker })
                      }
                      onOpenTiming={onOpenTiming}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
