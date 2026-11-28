import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  LeaderboardByYearEntry,
  LeaderboardEntry,
  SelectedNode,
} from "../types";
import {
  NOT_DISCLOSED,
  downloadCsv,
  formatNumber,
  formatPercent,
  formatValueOrNotDisclosed,
  getStateFullName,
} from "../utils/formatters";

interface LateFilerLeaderboardTabProps {
  leaderboard: LeaderboardEntry[];
  leaderboardByYear: LeaderboardByYearEntry[];
  dataAsOf: string | null | undefined;
  onInspectMember: (node: SelectedNode) => void;
}

type SortField = "lateShare" | "lateTrades" | "trades" | "name" | "state";

export function LateFilerLeaderboardTab({
  leaderboard,
  leaderboardByYear,
  dataAsOf,
  onInspectMember,
}: LateFilerLeaderboardTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [chamberFilter, setChamberFilter] = useState<"Both" | "House" | "Senate">("Both");
  const [partyFilter, setPartyFilter] = useState<"All" | "Democrat" | "Republican" | "Independent">("All");
  const [sortField, setSortField] = useState<SortField>("lateShare");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const yearlyChartData = useMemo(() => {
    const sorted = [...leaderboardByYear].sort((a, b) => a.year - b.year);
    return sorted.map((row, idx) => {
      const isLatestYear = idx === sorted.length - 1;
      return {
        year: isLatestYear ? `${row.year}*` : String(row.year),
        isLatestYear,
        trades: row.trades,
        latePct: Number((row.lateShare * 100).toFixed(1)),
      };
    });
  }, [leaderboardByYear]);

  const maxYearlyPct = useMemo(() => {
    const maxVal = yearlyChartData.reduce((m, r) => Math.max(m, r.latePct), 10);
    return Math.ceil((maxVal + 3) / 5) * 5;
  }, [yearlyChartData]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leaderboard.filter((entry) => {
      if (
        chamberFilter !== "Both" &&
        (entry.chamber || "").toLowerCase() !== chamberFilter.toLowerCase()
      ) {
        return false;
      }
      if (partyFilter !== "All") {
        const p = (entry.party || "").toLowerCase();
        if (partyFilter === "Democrat" && !p.startsWith("dem")) return false;
        if (partyFilter === "Republican" && !p.startsWith("rep")) return false;
        if (partyFilter === "Independent" && !p.startsWith("ind")) return false;
      }
      if (q) {
        const stateFull = getStateFullName(entry.state).toLowerCase();
        const hay = `${entry.name} ${entry.state || ""} ${stateFull} ${entry.party || ""} ${entry.chamber || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leaderboard, chamberFilter, partyFilter, searchQuery]);

  const sortedMembers = useMemo(() => {
    const list = [...filteredMembers];
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (sortField === "lateShare") {
        if (a.lateShare !== b.lateShare) return (a.lateShare - b.lateShare) * dir;
        return (b.lateTrades - a.lateTrades);
      }
      if (sortField === "lateTrades") {
        return (a.lateTrades - b.lateTrades) * dir;
      }
      if (sortField === "trades") {
        return (a.trades - b.trades) * dir;
      }
      if (sortField === "name") {
        return (a.name || "").localeCompare(b.name || "") * dir;
      }
      if (sortField === "state") {
        return getStateFullName(a.state).localeCompare(getStateFullName(b.state)) * dir;
      }
      return 0;
    });
    return list;
  }, [filteredMembers, sortField, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(
        field === "name" || field === "state" ? "asc" : "desc"
      );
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
      "Rank",
      "Member",
      "Party",
      "State",
      "Chamber",
      "Total Trades",
      "Late Trades (>45 days)",
      "Share Filed Late",
    ];
    const rows = sortedMembers.map((entry, idx) => [
      idx + 1,
      entry.name || entry.memberId,
      entry.party || NOT_DISCLOSED,
      entry.state || NOT_DISCLOSED,
      entry.chamber || NOT_DISCLOSED,
      entry.trades,
      entry.lateTrades,
      formatPercent(entry.lateShare),
    ]);
    downloadCsv(
      `late-filer-leaderboard-${dataAsOf || "export"}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Yearly bar chart */}
      <section className="rounded-[14px] border border-[#E3E6EE] bg-white p-6">
        <div className="mb-4">
          <h2 className="font-heading text-lg font-bold text-[#111827]">
            Share of trades filed after the 45-day deadline, by year
          </h2>
          <p className="mt-1 text-xs text-[#4B5563]">
            Percentage of disclosed congressional trades filed more than 45 days
            after the reported transaction date (the STOCK Act deadline).
          </p>
        </div>

        {yearlyChartData.length === 0 ? (
          <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-6 text-center text-sm text-[#4B5563]">
            Yearly late-filing data is not available.
          </div>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={yearlyChartData}
                margin={{ top: 22, right: 20, bottom: 8, left: 0 }}
              >
                <CartesianGrid
                  stroke="#ECEEF4"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="year"
                  tick={{ fontSize: 12, fill: "#374151" }}
                  tickLine={false}
                  axisLine={{ stroke: "#E3E6EE" }}
                />
                <YAxis
                  domain={[0, maxYearlyPct]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "#4B5563" }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  cursor={{ fill: "#F3F5FA" }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0].payload as {
                      year: string;
                      trades: number;
                      latePct: number;
                    };
                    return (
                      <div className="rounded-lg border border-[#E3E6EE] bg-white px-3 py-2 text-xs shadow-md">
                        <p className="font-semibold text-[#111827] tabular-nums">
                          {label}
                        </p>
                        <p className="mt-1 text-[#1E3A8A] tabular-nums">
                          Filed late:{" "}
                          <strong className="font-semibold">
                            {row.latePct.toFixed(1)}%
                          </strong>
                        </p>
                        <p className="text-[#4B5563] tabular-nums">
                          Disclosed trades: {formatNumber(row.trades)}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="latePct"
                  fill="#3B5BA9"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={56}
                  isAnimationActive={false}
                >
                  {yearlyChartData.map((entry) => (
                    <Cell
                      key={entry.year}
                      fill={entry.isLatestYear ? "#9DB6E8" : "#3B5BA9"}
                    />
                  ))}
                  <LabelList
                    dataKey="latePct"
                    position="top"
                    formatter={(val) =>
                      typeof val === "number" ? `${val.toFixed(1)}%` : ""
                    }
                    style={{
                      fill: "#1F2937",
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {yearlyChartData.length > 0 && (
          <p className="mt-3 text-xs leading-relaxed text-[#4B5563]">
            *Partial year. Only trades already filed are included, so recent
            late filings may not appear yet; the latest year likely understates
            late filing.
          </p>
        )}
      </section>

      {/* Member leaderboard table */}
      <section className="rounded-[14px] border border-[#E3E6EE] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#ECEEF4] p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#111827]">
              Members by Late-Filing Share
            </h2>
            <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
              Showing {sortedMembers.length.toLocaleString("en-US")} of{" "}
              {leaderboard.length.toLocaleString("en-US")} members with 10 or
              more disclosed trades. Click a member to inspect their connections
              and filings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search member or state…"
                aria-label="Search leaderboard"
                className="w-48 rounded-lg border border-[#D8DCE6] bg-[#F9FAFC] py-1.5 pl-8 pr-3 text-xs text-[#111827] placeholder:text-[#6B7280] focus:border-[#111827] focus:bg-white focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by chamber"
              value={chamberFilter}
              onChange={(e) =>
                setChamberFilter(e.target.value as "Both" | "House" | "Senate")
              }
              className="rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#111827] focus:outline-none"
            >
              <option value="Both">Both chambers</option>
              <option value="House">House</option>
              <option value="Senate">Senate</option>
            </select>

            <select
              aria-label="Filter by party"
              value={partyFilter}
              onChange={(e) =>
                setPartyFilter(
                  e.target.value as
                    | "All"
                    | "Democrat"
                    | "Republican"
                    | "Independent"
                )
              }
              className="rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#111827] focus:outline-none"
            >
              <option value="All">All parties</option>
              <option value="Democrat">Democrat</option>
              <option value="Republican">Republican</option>
              <option value="Independent">Independent</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={sortedMembers.length === 0}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8DCE6] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        {sortedMembers.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#4B5563]">
            No members match the current leaderboard filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[#E3E6EE] bg-[#F9FAFC] text-xs font-semibold text-[#374151]">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 text-right">#</th>
                  <th className="whitespace-nowrap px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      Member {renderSortIcon("name")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3">Party</th>
                  <th className="whitespace-nowrap px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("state")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      State {renderSortIcon("state")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3">Chamber</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("trades")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      Trades {renderSortIcon("trades")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("lateTrades")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      Late trades {renderSortIcon("lateTrades")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("lateShare")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      % filed late {renderSortIcon("lateShare")}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F7]">
                {sortedMembers.map((entry, idx) => {
                  const pctWidth = Math.max(
                    0,
                    Math.min(100, entry.lateShare * 100)
                  );
                  return (
                    <tr
                      key={entry.memberId}
                      className="transition-colors hover:bg-[#FAFBFD]"
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs text-[#6B7280] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs font-medium text-[#111827]">
                        <button
                          type="button"
                          onClick={() =>
                            onInspectMember({
                              type: "member",
                              id: entry.memberId,
                            })
                          }
                          className="underline decoration-[#CBD5E1] underline-offset-2 hover:decoration-[#111827]"
                        >
                          {entry.name || entry.memberId}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[#374151]">
                        {formatValueOrNotDisclosed(entry.party)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[#374151]">
                        {getStateFullName(entry.state)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[#374151]">
                        {formatValueOrNotDisclosed(entry.chamber)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs text-[#111827] tabular-nums">
                        {formatNumber(entry.trades)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs text-[#111827] tabular-nums">
                        {formatNumber(entry.lateTrades)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs tabular-nums">
                        <div className="inline-flex items-center justify-end gap-2.5">
                          <div className="hidden h-2 w-20 overflow-hidden rounded-full bg-[#ECEEF4] sm:block">
                            <div
                              className="h-full rounded-full bg-[#8E6CC9]"
                              style={{ width: `${pctWidth}%` }}
                            />
                          </div>
                          <span className="w-12 font-semibold text-[#111827]">
                            {formatPercent(entry.lateShare)}
                          </span>
                        </div>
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
  );
}
