import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  RotateCcw,
  Search,
} from "lucide-react";
import { FLAG_METADATA } from "../config";
import { FlagRecord, LoadedDataset, SelectedNode } from "../types";
import {
  NOT_DISCLOSED,
  downloadCsv,
  formatDate,
  getPartyInitial,
} from "../utils/formatters";
import { FlagChip } from "./LeadCard";

interface WorthALookTabProps {
  flags: FlagRecord[];
  dataset: LoadedDataset;
  onOpenLeadCard: (flag: FlagRecord) => void;
  onInspectNode: (node: SelectedNode) => void;
  onResetFilters: () => void;
}

type SortField = "date" | "member" | "ticker" | "flagType";
const PAGE_SIZE = 50;

export function WorthALookTab({
  flags,
  dataset,
  onOpenLeadCard,
  onInspectNode,
  onResetFilters,
}: WorthALookTabProps) {
  const [tableQuery, setTableQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const searchedFlags = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    if (!q) return flags;
    return flags.filter((flag) => {
      const member = dataset.memberMap.get(flag.memberId);
      const company = dataset.companyMap.get(flag.ticker);
      const flagLabel = (FLAG_METADATA[flag.flagType]?.label || flag.flagType).toLowerCase();
      return (
        (member?.name || flag.memberId).toLowerCase().includes(q) ||
        (flag.ticker || "").toLowerCase().includes(q) ||
        (company?.companyName || "").toLowerCase().includes(q) ||
        (flag.reason || "").toLowerCase().includes(q) ||
        flagLabel.includes(q) ||
        (flag.date || "").toLowerCase().includes(q)
      );
    });
  }, [flags, tableQuery, dataset.memberMap, dataset.companyMap]);

  const sortedFlags = useMemo(() => {
    const list = [...searchedFlags];
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (sortField === "date") {
        return (a.date || "").localeCompare(b.date || "") * dir;
      }
      if (sortField === "member") {
        const am = dataset.memberMap.get(a.memberId)?.name || a.memberId;
        const bm = dataset.memberMap.get(b.memberId)?.name || b.memberId;
        return am.localeCompare(bm) * dir;
      }
      if (sortField === "ticker") {
        return (a.ticker || "").localeCompare(b.ticker || "") * dir;
      }
      if (sortField === "flagType") {
        const al = FLAG_METADATA[a.flagType]?.label || a.flagType;
        const bl = FLAG_METADATA[b.flagType]?.label || b.flagType;
        return al.localeCompare(bl) * dir;
      }
      return 0;
    });
    return list;
  }, [searchedFlags, sortField, sortDir, dataset.memberMap]);

  const totalPages = Math.max(1, Math.ceil(sortedFlags.length / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [flags, tableQuery, sortField, sortDir]);

  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const pageRows = sortedFlags.slice(startIndex, startIndex + PAGE_SIZE);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "date" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortDir === "asc" ? (
      <ArrowUp className="inline h-3.5 w-3.5" aria-hidden="true" />
    ) : (
      <ArrowDown className="inline h-3.5 w-3.5" aria-hidden="true" />
    );
  };

  const handleExportCsv = () => {
    const headers = [
      "Date",
      "Member",
      "Party",
      "State",
      "Chamber",
      "Ticker",
      "Company",
      "Flag Type",
      "Committee",
      "Reason",
      "Event Count",
    ];
    const rows = sortedFlags.map((flag) => {
      const m = dataset.memberMap.get(flag.memberId);
      const c = dataset.companyMap.get(flag.ticker);
      return [
        flag.date || NOT_DISCLOSED,
        m?.name || flag.memberId,
        m?.party || NOT_DISCLOSED,
        m?.state || NOT_DISCLOSED,
        m?.chamber || NOT_DISCLOSED,
        flag.ticker || NOT_DISCLOSED,
        c?.companyName || NOT_DISCLOSED,
        FLAG_METADATA[flag.flagType]?.label || flag.flagType,
        flag.committee || "",
        flag.reason || "",
        flag.eventIds?.length ?? 0,
      ];
    });
    downloadCsv(
      `congressional-trading-flags-${dataset.manifest.dataAsOf || "export"}.csv`,
      headers,
      rows
    );
  };

  return (
    <section
      aria-label="Worth a Look flags table"
      className="rounded-[14px] border border-[#E3E6EE] bg-white"
    >
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-[#ECEEF4] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-bold text-[#111827]">
            Worth a Look — Analytical Flags
          </h2>
          <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
            Showing {sortedFlags.length.toLocaleString("en-US")} matching{" "}
            {sortedFlags.length === 1 ? "flag" : "flags"} · Analytical signals
            only (open a Lead Card to inspect the underlying public filing).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={tableQuery}
              onChange={(e) => setTableQuery(e.target.value)}
              placeholder="Filter rows by name, ticker, reason…"
              aria-label="Filter flags table"
              className="w-60 rounded-lg border border-[#D8DCE6] bg-[#F9FAFC] py-1.5 pl-8 pr-3 text-xs text-[#111827] placeholder:text-[#6B7280] focus:border-[#111827] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={sortedFlags.length === 0}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8DCE6] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Table or Empty State */}
      {sortedFlags.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <p className="max-w-md text-sm font-medium text-[#111827]">
            No trades match these filters. Try widening the year range or
            clearing a filter.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {tableQuery && (
              <button
                type="button"
                onClick={() => setTableQuery("")}
                className="rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#F3F5FA]"
              >
                Clear table search
              </button>
            )}
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#F3F5FA]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[#E3E6EE] bg-[#F9FAFC] text-xs font-semibold text-[#374151]">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("date")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      Date {renderSortIcon("date")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("member")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      Member {renderSortIcon("member")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("ticker")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      Ticker {renderSortIcon("ticker")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("flagType")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      Flag type {renderSortIcon("flagType")}
                    </button>
                  </th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F7]">
                {pageRows.map((flag) => {
                  const member = dataset.memberMap.get(flag.memberId);
                  const company = dataset.companyMap.get(flag.ticker);
                  const partyInit = getPartyInitial(member?.party);
                  const stateCode = member?.state || "?";

                  return (
                    <tr
                      key={flag.flagId}
                      className="transition-colors hover:bg-[#FAFBFD]"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#111827] tabular-nums">
                        {formatDate(flag.date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            onInspectNode({ type: "member", id: flag.memberId })
                          }
                          className="font-medium text-[#111827] underline decoration-[#CBD5E1] underline-offset-2 hover:decoration-[#111827]"
                        >
                          {member?.name || flag.memberId}
                        </button>
                        <span className="ml-1.5 text-[#4B5563]">
                          ({partyInit}-{stateCode})
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            onInspectNode({ type: "company", id: flag.ticker })
                          }
                          className="font-semibold text-[#111827] underline decoration-[#CBD5E1] underline-offset-2 hover:decoration-[#111827]"
                          title={company?.companyName || flag.ticker}
                        >
                          {flag.ticker || NOT_DISCLOSED}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <FlagChip flagType={flag.flagType} />
                      </td>
                      <td className="max-w-md px-4 py-3 text-xs leading-relaxed text-[#374151]">
                        {flag.reason}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenLeadCard(flag)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#D8DCE6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA]"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#4B5563]" aria-hidden="true" />
                          Lead Card
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEEF4] px-4 py-3 text-xs text-[#4B5563]">
            <p className="tabular-nums">
              Showing{" "}
              <strong className="font-semibold text-[#111827]">
                {(startIndex + 1).toLocaleString("en-US")}–
                {Math.min(startIndex + PAGE_SIZE, sortedFlags.length).toLocaleString("en-US")}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-[#111827]">
                {sortedFlags.length.toLocaleString("en-US")}
              </strong>{" "}
              flags
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 rounded-md border border-[#D8DCE6] bg-white px-2.5 py-1.5 font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
              <span className="px-1 font-medium text-[#111827] tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 rounded-md border border-[#D8DCE6] bg-white px-2.5 py-1.5 font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
