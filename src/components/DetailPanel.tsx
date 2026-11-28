import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  RefreshCw,
  Star,
  TrendingUp,
  X,
} from "lucide-react";
import { ALL_FLAG_TYPES, FLAG_METADATA, FlagType } from "../config";
import {
  fetchTradesForYear,
  getCachedTradesForYear,
} from "../services/dataLoader";
import {
  FilterState,
  LoadedDataset,
  SelectedNode,
  TradeRecord,
} from "../types";
import {
  NOT_DISCLOSED,
  formatAmountRange,
  formatDate,
  formatDaysToFile,
  formatMemberLocation,
  formatNumber,
  formatPercent,
  formatValueOrNotDisclosed,
  getPartyInitial,
  getYearFromDate,
} from "../utils/formatters";
import { LeadCard } from "./LeadCard";

interface DetailPanelProps {
  selectedNode: SelectedNode;
  dataset: LoadedDataset;
  filters: FilterState;
  baseUrl: string;
  isInCurrentNetwork: boolean;
  onShowInNetwork: () => void;
  isDrawer?: boolean;
  onClose: () => void;
  onSelectNode: (node: SelectedNode) => void;
  onOpenTiming: (trade: TradeRecord) => void;
  isWatchlisted?: boolean;
  onToggleWatchlist?: (memberId: string) => void;
  watchlistStorageUnavailable?: boolean;
}

type SortKey =
  | "transactionDate"
  | "entity"
  | "actionLabel"
  | "ownerLabel"
  | "amountLow"
  | "daysToFile";

export function DetailPanel({
  selectedNode,
  dataset,
  filters,
  baseUrl,
  isInCurrentNetwork,
  onShowInNetwork,
  isDrawer = false,
  onClose,
  onSelectNode,
  onOpenTiming,
  isWatchlisted = false,
  onToggleWatchlist,
  watchlistStorageUnavailable = false,
}: DetailPanelProps) {
  const [loadedTrades, setLoadedTrades] = useState<TradeRecord[]>([]);
  const [loadingYear, setLoadingYear] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  const [sortKey, setSortKey] = useState<SortKey>("transactionDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const member =
    selectedNode.type === "member"
      ? dataset.memberMap.get(selectedNode.id)
      : undefined;
  const company =
    selectedNode.type === "company"
      ? dataset.companyMap.get(selectedNode.id)
      : undefined;

  const hasCompanyName = Boolean(company?.companyName && company.companyName.trim() !== "");

  // Show every flag matching memberId (member panel) or ticker (company panel)
  // within the selected year range ONLY, ignoring all other sidebar filters.
  const entityFlags = useMemo(() => {
    const targetIdUpper = selectedNode.id.toUpperCase();
    return dataset.flags
      .filter((f) => {
        const matchesEntity =
          selectedNode.type === "member"
            ? f.memberId === selectedNode.id
            : (f.ticker || "").toUpperCase() === targetIdUpper;
        if (!matchesEntity) return false;

        const y = getYearFromDate(f.date);
        if (y !== null && (y < filters.yearMin || y > filters.yearMax)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [dataset.flags, selectedNode.type, selectedNode.id, filters.yearMin, filters.yearMax]);

  const flagTypeCounts = useMemo(() => {
    const counts: Record<FlagType, number> = {
      CommitteeOverlap: 0,
      LateFiling: 0,
      LargeTrade: 0,
      ClusteredTrade: 0,
    };
    for (const f of entityFlags) {
      if (f.flagType in counts) {
        counts[f.flagType] += 1;
      }
    }
    return counts;
  }, [entityFlags]);

  // Years required for this panel: selected year range + any year referenced by entityFlags
  const neededYears = useMemo(() => {
    const yearSet = new Set<number>();
    for (let y = filters.yearMin; y <= filters.yearMax; y++) {
      if (dataset.tradeFileYears.has(y)) {
        yearSet.add(y);
      }
    }
    for (const flag of entityFlags) {
      const y = getYearFromDate(flag.date);
      if (y !== null && dataset.tradeFileYears.has(y)) {
        yearSet.add(y);
      }
    }
    // Load newest years first so most recent trades appear rapidly
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [filters.yearMin, filters.yearMax, dataset.tradeFileYears, entityFlags]);

  // Lazy-load trades_YYYY.json one year at a time and cache in memory
  useEffect(() => {
    let cancelled = false;

    const filterEntityTrades = (allYearTrades: TradeRecord[]) =>
      allYearTrades.filter((t) =>
        selectedNode.type === "member"
          ? t.memberId === selectedNode.id
          : t.ticker === selectedNode.id
      );

    async function loadSequentially() {
      setLoadError(null);
      const collected: TradeRecord[] = [];

      // First gather already-cached years immediately
      const missingYears: number[] = [];
      for (const year of neededYears) {
        const cached = getCachedTradesForYear(baseUrl, year);
        if (cached) {
          collected.push(...filterEntityTrades(cached));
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
          collected.push(...filterEntityTrades(yearRecords));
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

    loadSequentially();

    return () => {
      cancelled = true;
    };
  }, [
    selectedNode.type,
    selectedNode.id,
    neededYears,
    baseUrl,
    dataset.tradeFileYears,
    retrySeq,
  ]);

  // Build quick eventId -> TradeRecord lookup for Lead Cards
  const tradeByEventId = useMemo(() => {
    const map = new Map<string, TradeRecord>();
    for (const t of loadedTrades) {
      if (t.eventId) map.set(t.eventId, t);
    }
    return map;
  }, [loadedTrades]);

  // Filter table trades to selected year range & owner selection
  const visibleTrades = useMemo(() => {
    const ownerSet = new Set(filters.owners);
    return loadedTrades.filter((t) => {
      const y = getYearFromDate(t.transactionDate);
      if (y !== null && (y < filters.yearMin || y > filters.yearMax)) {
        return false;
      }
      const owner = t.ownerLabel || "Not indicated";
      if (!ownerSet.has(owner)) return false;
      return true;
    });
  }, [loadedTrades, filters.yearMin, filters.yearMax, filters.owners]);

  // Sort trades table
  const sortedTrades = useMemo(() => {
    const list = [...visibleTrades];
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (sortKey === "transactionDate") {
        return (a.transactionDate || "").localeCompare(b.transactionDate || "") * dir;
      }
      if (sortKey === "entity") {
        const aVal =
          selectedNode.type === "member"
            ? (a.ticker || a.assetDescription || "").trim()
            : dataset.memberMap.get(a.memberId)?.name || a.memberId;
        const bVal =
          selectedNode.type === "member"
            ? (b.ticker || b.assetDescription || "").trim()
            : dataset.memberMap.get(b.memberId)?.name || b.memberId;
        return aVal.localeCompare(bVal) * dir;
      }
      if (sortKey === "actionLabel") {
        return (a.actionLabel || "").localeCompare(b.actionLabel || "") * dir;
      }
      if (sortKey === "ownerLabel") {
        return (a.ownerLabel || "").localeCompare(b.ownerLabel || "") * dir;
      }
      if (sortKey === "amountLow") {
        const av = a.amountLow ?? -1;
        const bv = b.amountLow ?? -1;
        return (av - bv) * dir;
      }
      if (sortKey === "daysToFile") {
        const av = a.daysToFile ?? -1;
        const bv = b.daysToFile ?? -1;
        return (av - bv) * dir;
      }
      return 0;
    });
    return list;
  }, [visibleTrades, sortKey, sortDir, selectedNode.type, dataset.memberMap]);

  // For Company panel: list of members who traded it (sorted by trade count)
  const companyMembers = useMemo(() => {
    if (selectedNode.type !== "company") return [];
    const map = new Map<
      string,
      { memberId: string; trades: number; purchases: number; sales: number }
    >();
    const ownerSet = new Set(filters.owners);

    for (const row of dataset.edges) {
      if (row.ticker !== selectedNode.id) continue;
      if (row.year < filters.yearMin || row.year > filters.yearMax) continue;
      const rowOwners =
        Array.isArray(row.owners) && row.owners.length > 0
          ? row.owners
          : ["Not indicated"];
      if (!rowOwners.some((o) => ownerSet.has(o))) continue;

      let entry = map.get(row.memberId);
      if (!entry) {
        entry = { memberId: row.memberId, trades: 0, purchases: 0, sales: 0 };
        map.set(row.memberId, entry);
      }
      entry.trades += row.trades || 0;
      entry.purchases += row.purchases || 0;
      entry.sales += row.sales || 0;
    }

    return Array.from(map.values()).sort((a, b) => b.trades - a.trades);
  }, [
    selectedNode,
    dataset.edges,
    filters.yearMin,
    filters.yearMax,
    filters.owners,
  ]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "transactionDate" || key === "amountLow" || key === "daysToFile" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === "asc" ? (
      <ArrowUp className="inline h-3 w-3" aria-hidden="true" />
    ) : (
      <ArrowDown className="inline h-3 w-3" aria-hidden="true" />
    );
  };

  return (
    <aside
      aria-label={
        selectedNode.type === "member" ? "Member details" : "Company details"
      }
      className={
        isDrawer
          ? "flex h-full flex-col overflow-y-auto bg-white"
          : "flex flex-col rounded-[14px] border border-[#E3E6EE] bg-white min-[1100px]:max-h-[calc(100vh-140px)] min-[1100px]:overflow-y-auto"
      }
    >
      {/* Top sticky entity header */}
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#E3E6EE] bg-white px-5 py-4">
        <div className="min-w-0">
          {selectedNode.type === "member" ? (
            <>
              <p className="text-xs font-medium text-[#4B5563]">
                Member profile · Public record
              </p>
              <h2 className="font-heading mt-0.5 text-lg font-bold leading-snug text-[#111827]">
                {member?.name || selectedNode.id}
              </h2>
              <p className="mt-1 text-xs text-[#374151]">
                {formatValueOrNotDisclosed(member?.party)}
                <span aria-hidden="true"> · </span>
                {member ? formatMemberLocation(member) : NOT_DISCLOSED}
                <span aria-hidden="true"> · </span>
                {formatValueOrNotDisclosed(member?.chamber)}
                <span aria-hidden="true"> · </span>
                {member
                  ? member.inOffice
                    ? "In office"
                    : "Former member"
                  : NOT_DISCLOSED}
              </p>
              {onToggleWatchlist && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleWatchlist(selectedNode.id)}
                    aria-pressed={isWatchlisted}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isWatchlisted
                        ? "border-[#D9A72A] bg-[#FEF9E7] text-[#422E04] hover:bg-[#FCF2CC]"
                        : "border-[#D8DCE6] bg-white text-[#1F2937] hover:bg-[#F3F5FA]"
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        isWatchlisted
                          ? "fill-[#D9A72A] text-[#B07E0F]"
                          : "text-[#6B7280]"
                      }`}
                      aria-hidden="true"
                    />
                    {isWatchlisted ? "On watchlist" : "Add to watchlist"}
                  </button>
                  {watchlistStorageUnavailable && (
                    <p className="mt-1 text-[11px] text-[#6B4E10]">
                      Browser storage is unavailable; watchlist is kept for this
                      session only.
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-[#4B5563]">
                Company profile · Public record
              </p>
              <h2 className="font-heading mt-0.5 text-lg font-bold leading-snug text-[#111827]">
                {hasCompanyName ? (
                  <>
                    {company!.companyName}{" "}
                    <span className="font-normal text-[#4B5563]">
                      ({selectedNode.id})
                    </span>
                  </>
                ) : (
                  selectedNode.id
                )}
              </h2>
              {hasCompanyName ? (
                <p className="mt-1 text-xs text-[#374151]">
                  {formatValueOrNotDisclosed(company?.assetClass)}
                  <span aria-hidden="true"> · </span>
                  Sector: {formatValueOrNotDisclosed(company?.sector)}
                  <span aria-hidden="true"> · </span>
                  Industry: {formatValueOrNotDisclosed(company?.industry)}
                </p>
              ) : (
                <p className="mt-1 text-xs text-[#4B5563]">
                  Company details not available
                </p>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close side panel"
          className="shrink-0 rounded-lg p-1.5 text-[#4B5563] transition-colors hover:bg-[#F3F5FA] hover:text-[#111827]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Notice when selected entity is hidden from the current network view */}
      {!isInCurrentNetwork && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E4C065]/60 bg-[#FEF9E7] px-5 py-3 text-xs text-[#422E04]">
          <span>Not in the current network view because of your filters.</span>
          <button
            type="button"
            onClick={onShowInNetwork}
            className="whitespace-nowrap rounded-md border border-[#C9A23F] bg-white px-2.5 py-1 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#FAFBFD]"
          >
            Show in network
          </button>
        </div>
      )}

      <div className="space-y-6 p-5">
        {/* SECTION 1: FACTS — Profile summary / committees / members who traded */}
        {selectedNode.type === "member" && member && (
          <section aria-label="Member facts" className="space-y-4">
            {/* Stat tiles */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] p-3">
                <p className="text-[11px] font-medium text-[#4B5563]">
                  Disclosed trades
                </p>
                <p className="font-heading mt-0.5 text-lg font-bold text-[#111827] tabular-nums">
                  {formatNumber(member.trades)}
                </p>
              </div>
              <div className="rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] p-3">
                <p className="text-[11px] font-medium text-[#4B5563]">
                  Median days to file
                </p>
                <p className="font-heading mt-0.5 text-lg font-bold text-[#111827] tabular-nums">
                  {formatDaysToFile(member.medianDaysToFile)}
                </p>
              </div>
              <div className="rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] p-3">
                <p className="text-[11px] font-medium text-[#4B5563]">
                  Filed late (&gt;45 days)
                </p>
                <p className="font-heading mt-0.5 text-lg font-bold text-[#111827] tabular-nums">
                  {formatPercent(member.lateShare)}
                </p>
              </div>
              <div className="rounded-lg border border-[#E3E6EE] bg-[#FEF9E7]/60 p-3">
                <p className="text-[11px] font-medium text-[#422E04]">
                  Analytical flags
                </p>
                <p className="font-heading mt-0.5 text-lg font-bold text-[#111827] tabular-nums">
                  {formatNumber(member.flagCount)}
                </p>
              </div>
            </div>

            {/* Current committees */}
            <div>
              <h3 className="text-xs font-semibold text-[#374151]">
                Current committees
              </h3>
              {Array.isArray(member.committees) && member.committees.length > 0 ? (
                <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-[#1F2937]">
                  {member.committees.map((c) => (
                    <li key={c} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#6B7280]" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-[#4B5563]">{NOT_DISCLOSED}</p>
              )}
            </div>
          </section>
        )}

        {selectedNode.type === "company" && (
          <section aria-label="Members who traded this company">
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="font-heading text-sm font-semibold text-[#111827]">
                Members who traded {selectedNode.id}
              </h3>
              <span className="text-xs text-[#4B5563] tabular-nums">
                {companyMembers.length}{" "}
                {companyMembers.length === 1 ? "member" : "members"} (
                {filters.yearMin}–{filters.yearMax})
              </span>
            </div>

            {companyMembers.length === 0 ? (
              <p className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] px-3 py-3 text-xs text-[#4B5563]">
                No members traded {selectedNode.id} under the current filters.
              </p>
            ) : (
              <ul className="max-h-56 divide-y divide-[#F0F2F7] overflow-y-auto rounded-lg border border-[#E3E6EE]">
                {companyMembers.map((item) => {
                  const m = dataset.memberMap.get(item.memberId);
                  const partyInit = getPartyInitial(m?.party);
                  const stateCode = m?.state || "?";
                  return (
                    <li key={item.memberId}>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectNode({ type: "member", id: item.memberId })
                        }
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-[#F6F7FB]"
                      >
                        <span className="min-w-0 truncate font-medium text-[#111827]">
                          {m?.name || item.memberId}{" "}
                          <span className="font-normal text-[#4B5563]">
                            ({partyInit}-{stateCode})
                          </span>
                        </span>
                        <span className="shrink-0 text-[#374151] tabular-nums">
                          <strong>{item.trades}</strong>{" "}
                          {item.trades === 1 ? "trade" : "trades"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* SECTION 2: FLAGS — Visually distinct analytical signals / Lead Cards */}
        <section
          aria-label="Analytical signals"
          className="border-t border-[#E3E6EE] pt-5"
        >
          <div className="mb-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-heading text-sm font-bold text-[#111827]">
                Analytical Flags — Lead Cards
              </h3>
              <span className="text-xs text-[#4B5563] tabular-nums">
                {entityFlags.length}{" "}
                {entityFlags.length === 1 ? "flag" : "flags"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              All flags for this {selectedNode.type} in {filters.yearMin}–
              {filters.yearMax} (independent of other sidebar filters).
            </p>

            {/* Count by flag type */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {ALL_FLAG_TYPES.map((ft) => {
                const meta = FLAG_METADATA[ft];
                const count = flagTypeCounts[ft];
                return (
                  <span
                    key={ft}
                    className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums"
                    style={
                      count > 0
                        ? {
                            backgroundColor: meta.bgColor,
                            color: meta.textColor,
                            borderColor: meta.borderColor,
                          }
                        : {
                            backgroundColor: "#F9FAFC",
                            color: "#6B7280",
                            borderColor: "#E3E6EE",
                          }
                    }
                  >
                    <span>{meta.shortLabel}:</span>
                    <strong className="font-semibold">{count}</strong>
                  </span>
                );
              })}
            </div>
          </div>

          {entityFlags.length === 0 ? (
            <div className="rounded-[12px] border border-[#ECEEF4] bg-[#F9FAFC] p-3.5 text-xs text-[#4B5563]">
              No analytical flags recorded for this {selectedNode.type} in{" "}
              {filters.yearMin}–{filters.yearMax}.
            </div>
          ) : (
            <div className="space-y-3">
              {entityFlags.map((flag) => {
                const primaryEventId = flag.eventIds?.[0];
                const primaryTrade =
                  (primaryEventId && tradeByEventId.get(primaryEventId)) ||
                  loadedTrades.find(
                    (t) =>
                      t.memberId === flag.memberId &&
                      t.ticker === flag.ticker &&
                      t.transactionDate === flag.date
                  );
                return (
                  <LeadCard
                    key={flag.flagId}
                    flag={flag}
                    member={dataset.memberMap.get(flag.memberId)}
                    company={dataset.companyMap.get(flag.ticker)}
                    primaryTrade={primaryTrade}
                    isLoadingTrade={isLoading && !primaryTrade}
                    onClickMember={
                      selectedNode.type === "company"
                        ? (id) => onSelectNode({ type: "member", id })
                        : undefined
                    }
                    onClickCompany={
                      selectedNode.type === "member"
                        ? (ticker) => onSelectNode({ type: "company", id: ticker })
                        : undefined
                    }
                    onOpenTiming={onOpenTiming}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 3: FACTS — Disclosed trade table */}
        <section
          aria-label="Disclosed trades"
          className="border-t border-[#E3E6EE] pt-5"
        >
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="font-heading text-sm font-bold text-[#111827]">
                Disclosed Trades — Public Filings
              </h3>
              <p className="mt-0.5 text-xs text-[#4B5563]">
                Reported transactions ({filters.yearMin}–{filters.yearMax})
              </p>
            </div>
            <span className="text-xs text-[#4B5563] tabular-nums">
              {sortedTrades.length.toLocaleString("en-US")}{" "}
              {sortedTrades.length === 1 ? "trade" : "trades"}
            </span>
          </div>

          {isLoading && (
            <div className="mb-3 rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] px-3 py-2 text-xs text-[#374151] tabular-nums">
              Loading disclosed trades
              {loadingYear ? ` for ${loadingYear}` : ""}…
            </div>
          )}

          {loadError && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-[#F5C2C7] bg-[#FDF2F2] px-3 py-2 text-xs text-[#991B1B]">
              <span className="truncate">{loadError}</span>
              <button
                type="button"
                onClick={() => setRetrySeq((s) => s + 1)}
                className="inline-flex shrink-0 items-center gap-1 rounded bg-white px-2 py-1 font-medium text-[#111827] hover:bg-[#F3F4F6]"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}

          {!isLoading && sortedTrades.length === 0 ? (
            <div className="rounded-[12px] border border-[#ECEEF4] bg-[#F9FAFC] p-4 text-xs text-[#4B5563]">
              No trades match these filters. Try widening the year range or
              clearing a filter.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[12px] border border-[#E3E6EE]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E3E6EE] bg-[#F9FAFC] text-[#374151]">
                  <tr>
                    <th className="whitespace-nowrap px-2.5 py-2 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("transactionDate")}
                        className="inline-flex items-center gap-1 hover:text-[#111827]"
                      >
                        Date {renderSortIcon("transactionDate")}
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-2.5 py-2 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("entity")}
                        className="inline-flex items-center gap-1 hover:text-[#111827]"
                      >
                        {selectedNode.type === "member" ? "Ticker" : "Member"}{" "}
                        {renderSortIcon("entity")}
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-2.5 py-2 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("actionLabel")}
                        className="inline-flex items-center gap-1 hover:text-[#111827]"
                      >
                        Action {renderSortIcon("actionLabel")}
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-2.5 py-2 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("ownerLabel")}
                        className="inline-flex items-center gap-1 hover:text-[#111827]"
                      >
                        Owner {renderSortIcon("ownerLabel")}
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-2.5 py-2 text-right font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("amountLow")}
                        className="inline-flex items-center gap-1 hover:text-[#111827]"
                      >
                        Amount range {renderSortIcon("amountLow")}
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-2.5 py-2 text-right font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("daysToFile")}
                        className="inline-flex items-center gap-1 hover:text-[#111827]"
                      >
                        Days to file {renderSortIcon("daysToFile")}
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-2.5 py-2 font-semibold">
                      Timing
                    </th>
                    <th className="whitespace-nowrap px-2.5 py-2 font-semibold">
                      Filing
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F2F7] bg-white">
                  {sortedTrades.map((trade) => {
                    const rowMember = dataset.memberMap.get(trade.memberId);
                    return (
                      <tr
                        key={trade.eventId}
                        className="transition-colors hover:bg-[#FAFBFD]"
                      >
                        <td className="whitespace-nowrap px-2.5 py-2 text-[#111827] tabular-nums">
                          {formatDate(trade.transactionDate)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 font-medium text-[#111827]">
                          {selectedNode.type === "member" ? (
                            trade.ticker && trade.ticker.trim() !== "" ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectNode({
                                    type: "company",
                                    id: trade.ticker!.trim(),
                                  })
                                }
                                className="underline decoration-[#CBD5E1] underline-offset-2 hover:decoration-[#111827]"
                              >
                                {trade.ticker.trim()}
                              </button>
                            ) : trade.assetDescription &&
                              trade.assetDescription.trim() !== "" ? (
                              <span
                                className="block max-w-[180px] truncate font-normal text-[#1F2937]"
                                title={trade.assetDescription.trim()}
                              >
                                {trade.assetDescription.trim()}
                              </span>
                            ) : (
                              NOT_DISCLOSED
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onSelectNode({
                                  type: "member",
                                  id: trade.memberId,
                                })
                              }
                              className="underline decoration-[#CBD5E1] underline-offset-2 hover:decoration-[#111827]"
                            >
                              {rowMember?.name || trade.memberId}
                            </button>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-[#1F2937]">
                          {formatValueOrNotDisclosed(trade.actionLabel)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-[#374151]">
                          {formatValueOrNotDisclosed(trade.ownerLabel)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right text-[#111827] tabular-nums">
                          {formatAmountRange(trade.amountLow, trade.amountHigh)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right text-[#1F2937] tabular-nums">
                          {formatDaysToFile(trade.daysToFile)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2">
                          {typeof trade.stockReturn === "number" &&
                          !Number.isNaN(trade.stockReturn) ? (
                            <button
                              type="button"
                              onClick={() => onOpenTiming(trade)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1E3A8A] transition-colors hover:bg-[#E8EEFB]/60"
                            >
                              <TrendingUp
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              Timing
                            </button>
                          ) : (
                            <span className="text-[#9CA3AF]">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2">
                          {trade.sourceUrl ? (
                            <a
                              href={trade.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:underline"
                            >
                              View filing
                              <ExternalLink
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            </a>
                          ) : (
                            <span className="text-[#6B7280]">
                              {NOT_DISCLOSED}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
