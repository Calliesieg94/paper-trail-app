import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  ALL_FLAG_TYPES,
  FLAG_METADATA,
  LIMITATIONS_LIST,
} from "../config";
import { Coverage } from "../types";
import {
  formatDate,
  formatNumber,
  formatPercent,
  formatTimestamp,
  formatValueOrNotDisclosed,
  isKnownFlagType,
} from "../utils/formatters";
import { FlagChip } from "./LeadCard";

interface DataMethodsTabProps {
  coverage: Coverage;
}

export function DataMethodsTab({ coverage }: DataMethodsTabProps) {
  const [showUnmatchedMembers, setShowUnmatchedMembers] = useState(false);
  const [showUnmatchedTickers, setShowUnmatchedTickers] = useState(false);
  const [showStillMissing, setShowStillMissing] = useState(false);

  const exclusions = Array.isArray(coverage.exclusions)
    ? coverage.exclusions
    : [];
  const unmatchedMembers = Array.isArray(coverage.unmatchedMembers)
    ? coverage.unmatchedMembers
    : [];
  const unmatchedTickers = Array.isArray(coverage.unmatchedTickers)
    ? coverage.unmatchedTickers
    : [];
  const flagCountEntries = Object.entries(coverage.flagCounts || {});
  const fillIn = coverage.companyInfoFillIn;
  const stillMissingTickers = Array.isArray(fillIn?.stillMissing)
    ? fillIn.stillMissing
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Coverage Overview */}
      <section className="rounded-[14px] border border-[#E3E6EE] bg-white p-6">
        <h2 className="font-heading text-xl font-bold text-[#111827]">
          Data Coverage & Snapshot Provenance
        </h2>
        <p className="mt-1 text-sm text-[#4B5563]">
          Summary of public congressional financial disclosure records included
          in this snapshot and records excluded during processing.
        </p>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-[#ECEEF4] pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">Data as of</dt>
            <dd className="mt-1 text-sm font-semibold text-[#111827] tabular-nums">
              {formatDate(coverage.dataAsOf)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">
              Downloaded (UTC)
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[#111827] tabular-nums">
              {formatTimestamp(coverage.downloadedAtUtc)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">
              Snapshot revision
            </dt>
            <dd className="mt-1 break-all font-mono text-xs font-medium text-[#111827]">
              {formatValueOrNotDisclosed(coverage.snapshotRevision)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#4B5563]">Scope</dt>
            <dd className="mt-1 text-sm font-medium text-[#111827]">
              {formatValueOrNotDisclosed(coverage.scope)}
            </dd>
          </div>
        </dl>

        {/* Key counts strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#ECEEF4] pt-5 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
            <p className="text-[11px] font-medium text-[#4B5563]">
              Events downloaded
            </p>
            <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
              {formatNumber(coverage.tradeEventsDownloaded)}
            </p>
          </div>
          <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
            <p className="text-[11px] font-medium text-[#4B5563]">
              Trades in scope
            </p>
            <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
              {formatNumber(coverage.tradesInScope)}
            </p>
          </div>
          <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
            <p className="text-[11px] font-medium text-[#4B5563]">
              Trades in network
            </p>
            <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
              {formatNumber(coverage.tradesInNetwork)}
            </p>
          </div>
          <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
            <p className="text-[11px] font-medium text-[#4B5563]">
              Members in scope
            </p>
            <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
              {formatNumber(coverage.membersInScope)}
            </p>
          </div>
          <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
            <p className="text-[11px] font-medium text-[#4B5563]">
              With date issues
            </p>
            <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
              {formatNumber(coverage.tradesWithDateIssues)}
            </p>
          </div>
          <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
            <p className="text-[11px] font-medium text-[#4B5563]">
              With return data
            </p>
            <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
              {formatNumber(coverage.tradesWithReturns)}
            </p>
          </div>
        </div>
      </section>

      {/* Exclusions table */}
      <section className="rounded-[14px] border border-[#E3E6EE] bg-white p-6">
        <h3 className="font-heading text-lg font-bold text-[#111827]">
          Exclusions by Processing Stage
        </h3>
        <p className="mt-1 text-xs text-[#4B5563]">
          Records filtered out before constructing the network graph.
        </p>

        {exclusions.length === 0 ? (
          <p className="mt-4 text-sm text-[#4B5563]">
            No exclusion records reported in coverage.json.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-[12px] border border-[#E3E6EE]">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[#E3E6EE] bg-[#F9FAFC] text-xs font-semibold text-[#374151]">
                <tr>
                  <th className="px-4 py-2.5">Stage</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5 text-right">Records</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F7]">
                {exclusions.map((ex, idx) => (
                  <tr key={`${ex.stage}-${idx}`}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs font-medium text-[#111827]">
                      {formatValueOrNotDisclosed(ex.stage)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#374151]">
                      {formatValueOrNotDisclosed(ex.reason)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs font-semibold text-[#111827] tabular-nums">
                      {formatNumber(ex.records)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Unmatched members & tickers expandable lists */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-[12px] border border-[#E3E6EE] bg-[#FAFBFD] p-4">
            <button
              type="button"
              onClick={() => setShowUnmatchedMembers((v) => !v)}
              aria-expanded={showUnmatchedMembers}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <div>
                <p className="text-sm font-semibold text-[#111827]">
                  Unmatched members
                </p>
                <p className="text-xs text-[#4B5563] tabular-nums">
                  {unmatchedMembers.length.toLocaleString("en-US")}{" "}
                  {unmatchedMembers.length === 1 ? "member" : "members"} could
                  not be matched to roster metadata
                </p>
              </div>
              {showUnmatchedMembers ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#4B5563]" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-[#4B5563]" />
              )}
            </button>

            {showUnmatchedMembers && (
              <div className="mt-3 max-h-56 overflow-y-auto border-t border-[#E3E6EE] pt-3">
                {unmatchedMembers.length === 0 ? (
                  <p className="text-xs text-[#4B5563]">None.</p>
                ) : (
                  <ul className="space-y-1 text-xs text-[#1F2937]">
                    {unmatchedMembers.map((m) => (
                      <li
                        key={m.memberId}
                        className="flex items-center justify-between gap-2"
                      >
                        <span>{formatValueOrNotDisclosed(m.displayName)}</span>
                        <span className="font-mono text-[11px] text-[#6B7280]">
                          {m.memberId}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="rounded-[12px] border border-[#E3E6EE] bg-[#FAFBFD] p-4">
            <button
              type="button"
              onClick={() => setShowUnmatchedTickers((v) => !v)}
              aria-expanded={showUnmatchedTickers}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <div>
                <p className="text-sm font-semibold text-[#111827]">
                  Unmatched tickers
                </p>
                <p className="text-xs text-[#4B5563] tabular-nums">
                  {unmatchedTickers.length.toLocaleString("en-US")}{" "}
                  {unmatchedTickers.length === 1 ? "ticker" : "tickers"} lacked
                  reference company data
                </p>
              </div>
              {showUnmatchedTickers ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#4B5563]" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-[#4B5563]" />
              )}
            </button>

            {showUnmatchedTickers && (
              <div className="mt-3 max-h-56 overflow-y-auto border-t border-[#E3E6EE] pt-3">
                {unmatchedTickers.length === 0 ? (
                  <p className="text-xs text-[#4B5563]">None.</p>
                ) : (
                  <p className="font-mono text-xs leading-relaxed text-[#1F2937]">
                    {unmatchedTickers.join(", ")}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Company information fill-in */}
      {fillIn && (
        <section className="rounded-[14px] border border-[#E3E6EE] bg-white p-6">
          <h3 className="font-heading text-lg font-bold text-[#111827]">
            Company information fill-in
          </h3>
          <p className="mt-1 text-xs text-[#4B5563]">
            Supplemental lookup used to fill missing company sector and metadata
            from public reference lists.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
              <p className="text-[11px] font-medium text-[#4B5563]">
                Companies missing before
              </p>
              <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                {formatNumber(fillIn.companiesMissingBefore)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
              <p className="text-[11px] font-medium text-[#4B5563]">
                Filled from S&amp;P 500 list
              </p>
              <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                {formatNumber(fillIn.filledFromSP500List)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
              <p className="text-[11px] font-medium text-[#4B5563]">
                Filled from Nasdaq listing data
              </p>
              <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                {formatNumber(fillIn.filledFromNasdaqListing)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
              <p className="text-[11px] font-medium text-[#4B5563]">
                Filled from Yahoo
              </p>
              <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                {formatNumber(fillIn.filledFromYahoo)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
              <p className="text-[11px] font-medium text-[#4B5563]">
                Still missing
              </p>
              <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                {formatNumber(stillMissingTickers.length)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
              <p className="text-[11px] font-medium text-[#4B5563]">
                Share of trades still missing
              </p>
              <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                {formatPercent(fillIn.stillMissingTradeShare)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
              <p className="text-[11px] font-medium text-[#4B5563]">
                Committee flags before
              </p>
              <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                {formatNumber(fillIn.committeeFlagsBefore)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] p-3">
              <p className="text-[11px] font-medium text-[#4B5563]">
                Committee flags after
              </p>
              <p className="font-heading mt-0.5 text-base font-bold text-[#111827] tabular-nums">
                {formatNumber(fillIn.committeeFlagsAfter)}
              </p>
            </div>
          </div>

          {/* Expandable still missing list */}
          <div className="mt-4 rounded-[12px] border border-[#E3E6EE] bg-[#FAFBFD] p-4">
            <button
              type="button"
              onClick={() => setShowStillMissing((v) => !v)}
              aria-expanded={showStillMissing}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <div>
                <p className="text-sm font-semibold text-[#111827]">
                  Still missing companies
                </p>
                <p className="text-xs text-[#4B5563] tabular-nums">
                  {stillMissingTickers.length.toLocaleString("en-US")}{" "}
                  {stillMissingTickers.length === 1 ? "ticker" : "tickers"}{" "}
                  still missing company sector metadata
                </p>
              </div>
              {showStillMissing ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#4B5563]" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-[#4B5563]" />
              )}
            </button>

            {showStillMissing && (
              <div className="mt-3 max-h-56 overflow-y-auto border-t border-[#E3E6EE] pt-3">
                {stillMissingTickers.length === 0 ? (
                  <p className="text-xs text-[#4B5563]">None.</p>
                ) : (
                  <p className="font-mono text-xs leading-relaxed text-[#1F2937]">
                    {stillMissingTickers.join(", ")}
                  </p>
                )}
              </div>
            )}
          </div>

          {fillIn.note && (
            <p className="mt-4 rounded-lg border border-[#ECEEF4] bg-[#F9FAFC] px-3.5 py-2.5 text-xs leading-relaxed text-[#374151]">
              {fillIn.note}
            </p>
          )}
        </section>
      )}

      {/* Flag counts & Plain-English Flag Definitions */}
      <section className="rounded-[14px] border border-[#E3E6EE] bg-white p-6">
        <h3 className="font-heading text-lg font-bold text-[#111827]">
          Analytical Flags: Counts & Plain-English Definitions
        </h3>
        <p className="mt-1 text-xs text-[#4B5563]">
          Flags highlight disclosed trades that meet transparent, rule-based
          criteria. They are editorial starting points for reporting, not proof
          of wrongdoing.
        </p>

        {/* Flag counts summary */}
        {flagCountEntries.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {flagCountEntries.map(([type, count]) => (
              <div
                key={type}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] px-3.5 py-3"
              >
                <div>
                  {isKnownFlagType(type) ? (
                    <FlagChip flagType={type} />
                  ) : (
                    <span className="text-xs font-medium text-[#111827]">
                      {type}
                    </span>
                  )}
                </div>
                <span className="font-heading text-base font-bold text-[#111827] tabular-nums">
                  {formatNumber(count)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Definitions */}
        <dl className="mt-5 divide-y divide-[#F0F2F7] border-t border-[#ECEEF4]">
          {ALL_FLAG_TYPES.map((flagType) => {
            const meta = FLAG_METADATA[flagType];
            return (
              <div
                key={flagType}
                className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-[220px_1fr] sm:items-baseline"
              >
                <dt>
                  <FlagChip flagType={flagType} />
                </dt>
                <dd className="text-sm leading-relaxed text-[#1F2937]">
                  {meta.definition}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      {/* Limitations */}
      <section className="rounded-[14px] border border-[#E3E6EE] bg-white p-6">
        <h3 className="font-heading text-lg font-bold text-[#111827]">
          Limitations & Reporting Cautions
        </h3>
        <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#1F2937]">
          {LIMITATIONS_LIST.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <span
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#4B5563]"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
