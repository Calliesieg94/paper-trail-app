import React, { useMemo, useRef, useState, useEffect } from "react";
import { Search, X } from "lucide-react";
import { Company, Member, SelectedNode, TabId } from "../types";
import { formatDate, getPartyInitial } from "../utils/formatters";

interface HeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  dataAsOf: string | null | undefined;
  members: Member[];
  companies: Company[];
  onSelectSearchResult: (node: SelectedNode) => void;
  matchingFlagsCount: number;
  watchlistCount: number;
}

interface SearchSuggestion {
  type: "member" | "company";
  id: string;
  primary: string;
  secondary: string;
  score: number;
}

const TABS: { id: TabId; label: string }[] = [
  { id: "network", label: "Network" },
  { id: "worth-a-look", label: "Worth a Look" },
  { id: "late-filer-leaderboard", label: "Late-Filer Leaderboard" },
  { id: "weekly-digest", label: "Weekly Digest" },
  { id: "watchlist", label: "Watchlist" },
  { id: "data-methods", label: "Data & Methods" },
];

export function Header({
  activeTab,
  onSelectTab,
  dataAsOf,
  members,
  companies,
  onSelectSearchResult,
  matchingFlagsCount,
  watchlistCount,
}: HeaderProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const suggestions = useMemo<SearchSuggestion[]>(() => {
    const tokenize = (raw: string): string[] => {
      const lower = raw.toLowerCase();
      // Remove apostrophes inside words (e.g. O'Reilly -> oreilly) and split on punctuation/whitespace
      const noApostrophe = lower.replace(/['’]/g, "");
      const splitTokens = noApostrophe
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const punctSplit = lower
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      return Array.from(new Set([...splitTokens, ...punctSplit]));
    };

    const rawQuery = query.trim();
    if (!rawQuery) return [];

    const queryWords = rawQuery
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (queryWords.length === 0) return [];

    // Also allow matching when user typed a middle initial that isn't in the stored name
    const queryWordsNoMiddleInitials =
      queryWords.length >= 3
        ? queryWords.filter(
            (w, idx) =>
              !(idx > 0 && idx < queryWords.length - 1 && w.length === 1)
          )
        : queryWords;

    const scoreTokensMatch = (
      qTokens: string[],
      candidateTokens: string[]
    ): number => {
      if (qTokens.length === 0 || candidateTokens.length === 0) return 0;
      let total = 0;
      for (const qt of qTokens) {
        let best = 0;
        for (const ct of candidateTokens) {
          if (ct === qt) {
            best = Math.max(best, 30);
          } else if (ct.startsWith(qt)) {
            best = Math.max(best, 22);
          } else if (qt.length >= 2 && ct.includes(qt)) {
            best = Math.max(best, 12);
          }
        }
        if (best === 0) return 0;
        total += best;
      }
      return total / qTokens.length;
    };

    const results: SearchSuggestion[] = [];
    const normalizedFullQuery = queryWords.join(" ");

    for (const c of companies) {
      const tickerTrimmed = (c.ticker || "").trim();
      const companyNameTrimmed = (c.companyName || "").trim();
      const tickerLower = tickerTrimmed.toLowerCase();
      const candidateTokens = tokenize(`${tickerTrimmed} ${companyNameTrimmed}`);

      let baseScore = scoreTokensMatch(queryWords, candidateTokens);
      if (baseScore === 0 && queryWordsNoMiddleInitials.length < queryWords.length) {
        baseScore = scoreTokensMatch(queryWordsNoMiddleInitials, candidateTokens);
      }

      if (baseScore > 0) {
        let bonus = 0;
        if (tickerLower === normalizedFullQuery) bonus = 80;
        else if (tickerLower.startsWith(normalizedFullQuery)) bonus = 40;
        else if (companyNameTrimmed.toLowerCase().startsWith(normalizedFullQuery))
          bonus = 25;

        results.push({
          type: "company",
          id: tickerTrimmed,
          primary: companyNameTrimmed
            ? `${companyNameTrimmed} (${tickerTrimmed})`
            : tickerTrimmed,
          secondary: companyNameTrimmed
            ? `${c.assetClass === "ETF" ? "ETF" : c.sector || "Company"} · ${
                c.members ?? 0
              } members`
            : `Ticker · ${c.members ?? 0} members`,
          score: baseScore + bonus + Math.min(8, (c.trades || 0) / 150),
        });
      }
    }

    for (const m of members) {
      const nameTrimmed = (m.name || "").trim();
      const rawNameTokens = tokenize(nameTrimmed);
      // Also include tokens with single-letter middle initials ignored
      const memberTokensNoInitials = rawNameTokens.filter(
        (t) => t.length > 1
      );
      const candidateTokens = Array.from(
        new Set([...rawNameTokens, ...memberTokensNoInitials])
      );

      let baseScore = scoreTokensMatch(queryWords, candidateTokens);
      if (baseScore === 0 && queryWordsNoMiddleInitials.length < queryWords.length) {
        baseScore = scoreTokensMatch(queryWordsNoMiddleInitials, candidateTokens);
      }

      if (baseScore > 0) {
        let bonus = 0;
        const normalizedMember = memberTokensNoInitials.join(" ");
        if (
          rawNameTokens.join(" ") === normalizedFullQuery ||
          normalizedMember === normalizedFullQuery
        ) {
          bonus = 75;
        } else if (
          nameTrimmed.toLowerCase().startsWith(normalizedFullQuery)
        ) {
          bonus = 30;
        }

        const partyInit = getPartyInitial(m.party);
        const stateCode = m.state || "?";
        results.push({
          type: "member",
          id: m.memberId,
          primary: nameTrimmed || m.memberId,
          secondary: `${partyInit}-${stateCode} · ${m.chamber || "Congress"} · ${
            m.trades ?? 0
          } trades`,
          score: baseScore + bonus + Math.min(8, (m.trades || 0) / 150),
        });
      }
    }

    results.sort(
      (a, b) => b.score - a.score || a.primary.localeCompare(b.primary)
    );
    return results.slice(0, 8);
  }, [query, members, companies]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query]);

  const handleChoose = (item: SearchSuggestion) => {
    onSelectSearchResult({ type: item.type, id: item.id });
    setQuery("");
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIdx(
        (prev) => (prev - 1 + suggestions.length) % suggestions.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = suggestions[highlightedIdx];
      if (target) handleChoose(target);
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  return (
    <header className="border-b border-[#E3E6EE] bg-white">
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6">
        {/* Top masthead row */}
        <div className="flex flex-col gap-3 py-3.5 md:flex-row md:items-center md:justify-between md:gap-6">
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab("network")}
              className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111827]"
            >
              <span className="font-heading block text-xl font-bold tracking-tight text-[#111827] whitespace-nowrap">
                Paper Trail
              </span>
              <span className="mt-0.5 block text-xs text-[#4B5563]">
                Follow Congress's stock trades back to the filings.
              </span>
            </button>
          </div>

          {/* Search box: "Who in Congress traded this?" */}
          <div ref={containerRef} className="relative w-full md:max-w-md">
            <label htmlFor="global-entity-search" className="sr-only">
              Who in Congress traded this? Search companies, tickers, or members
            </label>
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4 text-[#6B7280]"
                aria-hidden="true"
              />
              <input
                id="global-entity-search"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setIsOpen(true);
                }}
                onFocus={() => {
                  if (query.trim()) setIsOpen(true);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Who in Congress traded this? Search ticker, company, or member…"
                autoComplete="off"
                className="w-full rounded-lg border border-[#D8DCE6] bg-[#F9FAFC] py-2 pl-9 pr-8 text-sm text-[#111827] placeholder:text-[#6B7280] transition-colors focus:border-[#111827] focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setIsOpen(false);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 rounded p-0.5 text-[#6B7280] hover:text-[#111827]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {isOpen && query.trim().length > 0 && (
              <div
                role="listbox"
                aria-label="Search suggestions"
                className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-[12px] border border-[#E3E6EE] bg-white shadow-lg"
              >
                {suggestions.length === 0 ? (
                  <div className="px-3.5 py-3 text-xs text-[#4B5563]">
                    No matching members or companies found for “{query.trim()}”.
                  </div>
                ) : (
                  <ul className="divide-y divide-[#F0F2F7]">
                    {suggestions.map((item, idx) => {
                      const active = idx === highlightedIdx;
                      return (
                        <li key={`${item.type}:${item.id}`}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={active}
                            onMouseEnter={() => setHighlightedIdx(idx)}
                            onClick={() => handleChoose(item)}
                            className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                              active ? "bg-[#F3F5FA]" : "bg-white hover:bg-[#F9FAFC]"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#111827]">
                                {item.primary}
                              </p>
                              <p className="truncate text-xs text-[#4B5563] tabular-nums">
                                {item.secondary}
                              </p>
                            </div>
                            <span className="shrink-0 text-[11px] font-medium text-[#4B5563]">
                              {item.type === "member" ? "Member" : "Company"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 text-xs text-[#4B5563] tabular-nums whitespace-nowrap">
            Data as of{" "}
            <span className="font-medium text-[#111827]">
              {formatDate(dataAsOf)}
            </span>
          </div>
        </div>

        {/* Navigation tabs row */}
        <nav
          aria-label="Primary views"
          className="-mb-px flex items-center gap-1 overflow-x-auto border-t border-[#F0F2F7] pt-1"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#111827] ${
                  isActive
                    ? "border-[#111827] text-[#111827]"
                    : "border-transparent text-[#4B5563] hover:text-[#111827]"
                }`}
              >
                <span>{tab.label}</span>
                {tab.id === "worth-a-look" && (
                  <span className="text-xs font-normal text-[#4B5563] tabular-nums">
                    ({matchingFlagsCount.toLocaleString("en-US")})
                  </span>
                )}
                {tab.id === "watchlist" && watchlistCount > 0 && (
                  <span className="text-xs font-normal text-[#4B5563] tabular-nums">
                    ({watchlistCount.toLocaleString("en-US")})
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
