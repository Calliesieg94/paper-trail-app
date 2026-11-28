import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Star, Trash2 } from "lucide-react";
import { LoadedDataset, Member, SelectedNode } from "../types";
import {
  formatDate,
  formatNumber,
  formatPercent,
  formatValueOrNotDisclosed,
  getStateFullName,
} from "../utils/formatters";

interface WatchlistTabProps {
  watchlistIds: string[];
  dataset: LoadedDataset;
  storageUnavailable: boolean;
  onInspectMember: (node: SelectedNode) => void;
  onRemoveMember: (memberId: string) => void;
  onGoToNetwork: () => void;
}

type SortField =
  | "name"
  | "state"
  | "trades"
  | "lateShare"
  | "flagCount"
  | "lastTrade";

export function WatchlistTab({
  watchlistIds,
  dataset,
  storageUnavailable,
  onInspectMember,
  onRemoveMember,
  onGoToNetwork,
}: WatchlistTabProps) {
  const [sortField, setSortField] = useState<SortField>("lastTrade");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const starredMembers = useMemo(() => {
    const list: { memberId: string; member: Member | undefined }[] = [];
    for (const id of watchlistIds) {
      list.push({ memberId: id, member: dataset.memberMap.get(id) });
    }
    return list;
  }, [watchlistIds, dataset.memberMap]);

  const sortedMembers = useMemo(() => {
    const list = [...starredMembers];
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (sortField === "name") {
        const av = a.member?.name || a.memberId;
        const bv = b.member?.name || b.memberId;
        return av.localeCompare(bv) * dir;
      }
      if (sortField === "state") {
        const av = getStateFullName(a.member?.state);
        const bv = getStateFullName(b.member?.state);
        return av.localeCompare(bv) * dir;
      }
      if (sortField === "trades") {
        const av = a.member?.trades ?? -1;
        const bv = b.member?.trades ?? -1;
        return (av - bv) * dir;
      }
      if (sortField === "lateShare") {
        const av = a.member?.lateShare ?? -1;
        const bv = b.member?.lateShare ?? -1;
        return (av - bv) * dir;
      }
      if (sortField === "flagCount") {
        const av = a.member?.flagCount ?? -1;
        const bv = b.member?.flagCount ?? -1;
        return (av - bv) * dir;
      }
      if (sortField === "lastTrade") {
        const av = a.member?.lastTrade || "";
        const bv = b.member?.lastTrade || "";
        return av.localeCompare(bv) * dir;
      }
      return 0;
    });
    return list;
  }, [starredMembers, sortField, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "name" || field === "state" ? "asc" : "desc");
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

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <section className="rounded-[14px] border border-[#E3E6EE] bg-white">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#ECEEF4] p-5">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#111827]">
              Watchlist
            </h2>
            <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
              {sortedMembers.length === 0
                ? "Follow specific members of Congress across your beat."
                : `${sortedMembers.length} starred ${
                    sortedMembers.length === 1 ? "member" : "members"
                  }. Click a name to open their profile on the Network tab.`}
            </p>
            {storageUnavailable && (
              <p className="mt-1.5 text-xs text-[#6B4E10]">
                Browser storage is unavailable; your watchlist will be kept in
                memory for this session only.
              </p>
            )}
          </div>
        </div>

        {sortedMembers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E3E6EE] bg-[#F9FAFC] text-[#6B7280]">
              <Star className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-medium text-[#111827]">
              Star members from their profile to follow them here.
            </p>
            <button
              type="button"
              onClick={onGoToNetwork}
              className="mt-4 rounded-lg border border-[#D8DCE6] bg-white px-4 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA]"
            >
              Browse members on the Network tab
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[#E3E6EE] bg-[#F9FAFC] text-xs font-semibold text-[#374151]">
                <tr>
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
                      onClick={() => toggleSort("lateShare")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      % late {renderSortIcon("lateShare")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("flagCount")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      Flags {renderSortIcon("flagCount")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("lastTrade")}
                      className="inline-flex items-center gap-1 hover:text-[#111827]"
                    >
                      Most recent trade {renderSortIcon("lastTrade")}
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F7]">
                {sortedMembers.map(({ memberId, member }) => (
                  <tr
                    key={memberId}
                    className="transition-colors hover:bg-[#FAFBFD]"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs font-medium text-[#111827]">
                      <button
                        type="button"
                        onClick={() =>
                          onInspectMember({ type: "member", id: memberId })
                        }
                        className="underline decoration-[#CBD5E1] underline-offset-2 hover:decoration-[#111827]"
                      >
                        {member?.name || memberId}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[#374151]">
                      {formatValueOrNotDisclosed(member?.party)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[#374151]">
                      {getStateFullName(member?.state)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[#374151]">
                      {formatValueOrNotDisclosed(member?.chamber)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs text-[#111827] tabular-nums">
                      {formatNumber(member?.trades)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs text-[#111827] tabular-nums">
                      {formatPercent(member?.lateShare)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs font-medium text-[#111827] tabular-nums">
                      {formatNumber(member?.flagCount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs text-[#374151] tabular-nums">
                      {formatDate(member?.lastTrade)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs">
                      <button
                        type="button"
                        onClick={() => onRemoveMember(memberId)}
                        aria-label={`Remove ${member?.name || memberId} from watchlist`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E3E6EE] bg-white px-2.5 py-1 text-xs font-medium text-[#4B5563] transition-colors hover:border-[#D8DCE6] hover:bg-[#F3F5FA] hover:text-[#111827]"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
