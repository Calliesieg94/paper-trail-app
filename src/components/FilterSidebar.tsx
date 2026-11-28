import { useState } from "react";
import { RotateCcw, SlidersHorizontal, ChevronDown, ChevronUp } from "lucide-react";
import {
  ALL_FLAG_TYPES,
  ETF_SECTOR_VALUE,
  FLAG_METADATA,
  FlagType,
  OWNER_OPTIONS,
  STATE_FILTER_OPTIONS,
} from "../config";
import { FilterState } from "../types";

interface FilterSidebarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  minYear: number;
  maxYear: number;
  availableSectors: string[];
}

export function FilterSidebar({
  filters,
  onChange,
  onReset,
  minYear,
  maxYear,
  availableSectors,
}: FilterSidebarProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const years: number[] = [];
  for (let y = minYear; y <= maxYear; y++) {
    years.push(y);
  }

  const toggleOwner = (owner: string) => {
    const exists = filters.owners.includes(owner);
    const nextOwners = exists
      ? filters.owners.filter((o) => o !== owner)
      : [...filters.owners, owner];
    onChange({ ...filters, owners: nextOwners });
  };

  const toggleFlagType = (flagType: FlagType) => {
    const exists = filters.flagTypes.includes(flagType);
    const nextFlags = exists
      ? filters.flagTypes.filter((f) => f !== flagType)
      : [...filters.flagTypes, flagType];
    onChange({ ...filters, flagTypes: nextFlags });
  };

  const handleYearMinChange = (newMin: number) => {
    onChange({
      ...filters,
      yearMin: newMin,
      yearMax: Math.max(newMin, filters.yearMax),
    });
  };

  const handleYearMaxChange = (newMax: number) => {
    onChange({
      ...filters,
      yearMin: Math.min(filters.yearMin, newMax),
      yearMax: newMax,
    });
  };

  return (
    <aside
      aria-label="Filters"
      className="rounded-[14px] border border-[#E3E6EE] bg-white p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMobileExpanded((v) => !v)}
          className="flex flex-1 items-center gap-2 text-left lg:pointer-events-none"
        >
          <SlidersHorizontal className="h-4 w-4 text-[#374151]" aria-hidden="true" />
          <h2 className="font-heading text-sm font-semibold text-[#111827]">
            Filters
          </h2>
          <span className="ml-auto text-[#4B5563] lg:hidden">
            {mobileExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F3F5FA] hover:text-[#111827]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset filters
        </button>
      </div>

      <div
        className={`mt-4 space-y-5 ${
          mobileExpanded ? "block" : "hidden lg:block"
        }`}
      >
        {/* State */}
        <div>
          <label
            htmlFor="filter-state"
            className="mb-1.5 block text-xs font-semibold text-[#374151]"
          >
            State
          </label>
          <select
            id="filter-state"
            value={filters.state}
            onChange={(e) => onChange({ ...filters, state: e.target.value })}
            className="w-full rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-2 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
          >
            {STATE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Chamber */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
            Chamber
          </span>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#F3F5FA] p-1">
            {(["Both", "House", "Senate"] as const).map((chamber) => {
              const active = filters.chamber === chamber;
              return (
                <button
                  key={chamber}
                  type="button"
                  onClick={() => onChange({ ...filters, chamber })}
                  className={`whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-white text-[#111827] shadow-xs"
                      : "text-[#4B5563] hover:text-[#111827]"
                  }`}
                >
                  {chamber}
                </button>
              );
            })}
          </div>
        </div>

        {/* Party */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
            Party
          </span>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F3F5FA] p-1">
            {(["All", "Democrat", "Republican", "Independent"] as const).map(
              (party) => {
                const active = filters.party === party;
                return (
                  <button
                    key={party}
                    type="button"
                    onClick={() => onChange({ ...filters, party })}
                    className={`whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "bg-white text-[#111827] shadow-xs"
                        : "text-[#4B5563] hover:text-[#111827]"
                    }`}
                  >
                    {party}
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* Year range */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
            Year range
          </span>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-year-min" className="sr-only">
                Start year
              </label>
              <select
                id="filter-year-min"
                value={filters.yearMin}
                onChange={(e) => handleYearMinChange(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-2 text-sm text-[#111827] tabular-nums focus:border-[#111827] focus:outline-none"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="filter-year-max" className="sr-only">
                End year
              </label>
              <select
                id="filter-year-max"
                value={filters.yearMax}
                onChange={(e) => handleYearMaxChange(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-2 text-sm text-[#111827] tabular-nums focus:border-[#111827] focus:outline-none"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Sector */}
        <div>
          <label
            htmlFor="filter-sector"
            className="mb-1.5 block text-xs font-semibold text-[#374151]"
          >
            Sector
          </label>
          <select
            id="filter-sector"
            value={filters.sector}
            onChange={(e) => onChange({ ...filters, sector: e.target.value })}
            className="w-full rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-2 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
          >
            <option value="ALL">All sectors</option>
            {availableSectors.map((sector) => (
              <option key={sector} value={sector}>
                {sector}
              </option>
            ))}
            <option value={ETF_SECTOR_VALUE}>ETF / no sector</option>
          </select>
        </div>

        {/* Stocks only & single-member company toggles */}
        <div className="space-y-2.5 border-t border-[#F0F2F7] pt-4">
          <label className="flex cursor-pointer items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#374151]">
              Stocks only (hide ETFs)
            </span>
            <input
              type="checkbox"
              checked={filters.stocksOnly}
              onChange={(e) =>
                onChange({ ...filters, stocksOnly: e.target.checked })
              }
              className="h-4 w-4 shrink-0 rounded border-[#D1D5DB] text-[#111827] accent-[#111827]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-2">
            <span className="text-xs font-semibold leading-snug text-[#374151]">
              Include companies traded by only one member
            </span>
            <input
              type="checkbox"
              checked={filters.includeSingleMemberCompanies}
              onChange={(e) =>
                onChange({
                  ...filters,
                  includeSingleMemberCompanies: e.target.checked,
                })
              }
              className="h-4 w-4 shrink-0 rounded border-[#D1D5DB] text-[#111827] accent-[#111827]"
            />
          </label>
        </div>

        {/* Whose trade */}
        <fieldset className="border-t border-[#F0F2F7] pt-4">
          <legend className="mb-2 text-xs font-semibold text-[#374151]">
            Whose trade
          </legend>
          <div className="space-y-1.5">
            {OWNER_OPTIONS.map((owner) => (
              <label
                key={owner}
                className="flex cursor-pointer items-center gap-2 text-sm text-[#1F2937]"
              >
                <input
                  type="checkbox"
                  checked={filters.owners.includes(owner)}
                  onChange={() => toggleOwner(owner)}
                  className="h-4 w-4 rounded border-[#D1D5DB] accent-[#111827]"
                />
                <span>{owner}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {/* Flag type & Flagged connections only */}
        <fieldset className="border-t border-[#F0F2F7] pt-4">
          <legend className="mb-2 text-xs font-semibold text-[#374151]">
            Analytical flags
          </legend>
          <div className="space-y-2">
            {ALL_FLAG_TYPES.map((flagType) => {
              const meta = FLAG_METADATA[flagType];
              return (
                <label
                  key={flagType}
                  className="flex cursor-pointer items-center gap-2 text-sm text-[#1F2937]"
                >
                  <input
                    type="checkbox"
                    checked={filters.flagTypes.includes(flagType)}
                    onChange={() => toggleFlagType(flagType)}
                    className="h-4 w-4 rounded border-[#D1D5DB] accent-[#111827]"
                  />
                  <span
                    className="h-3 w-3 shrink-0 rounded-[3px] border"
                    style={{
                      backgroundColor: meta.bgColor,
                      borderColor: meta.borderColor,
                    }}
                    aria-hidden="true"
                  />
                  <span className="leading-snug">{meta.label}</span>
                </label>
              );
            })}
          </div>

          <label className="mt-3.5 flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] px-3 py-2">
            <span className="text-xs font-semibold text-[#111827]">
              Flagged connections only
            </span>
            <input
              type="checkbox"
              checked={filters.flaggedOnly}
              onChange={(e) =>
                onChange({ ...filters, flaggedOnly: e.target.checked })
              }
              className="h-4 w-4 rounded border-[#D1D5DB] accent-[#111827]"
            />
          </label>
        </fieldset>
      </div>
    </aside>
  );
}
