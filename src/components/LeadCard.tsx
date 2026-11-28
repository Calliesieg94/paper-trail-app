import { useState } from "react";
import { Check, Copy, ExternalLink, TrendingUp } from "lucide-react";
import { FLAG_METADATA, FlagType } from "../config";
import { Company, FlagRecord, Member, TradeRecord } from "../types";
import {
  NOT_DISCLOSED,
  buildLeadCardPlainText,
  extractCommitteeFullName,
  formatAmountRange,
  formatDate,
  formatLeadCardAsset,
  getPartyInitial,
  isKnownFlagType,
} from "../utils/formatters";

interface LeadCardProps {
  flag: FlagRecord;
  member: Member | undefined;
  company: Company | undefined;
  primaryTrade: TradeRecord | undefined;
  isLoadingTrade?: boolean;
  onClickMember?: (memberId: string) => void;
  onClickCompany?: (ticker: string) => void;
  onOpenTiming?: (trade: TradeRecord) => void;
}

export function FlagChip({ flagType }: { flagType: FlagType }) {
  const meta = FLAG_METADATA[flagType];
  if (!meta) return null;
  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium"
      style={{
        backgroundColor: meta.bgColor,
        color: meta.textColor,
        borderColor: meta.borderColor,
      }}
    >
      {meta.label}
    </span>
  );
}

export function LeadCard({
  flag,
  member,
  company,
  primaryTrade,
  isLoadingTrade = false,
  onClickMember,
  onClickCompany,
  onOpenTiming,
}: LeadCardProps) {
  const [copied, setCopied] = useState(false);

  const memberName = member?.name || flag.memberId || NOT_DISCLOSED;
  const partyInitial = getPartyInitial(member?.party);
  const stateCode = member?.state || "?";
  const committeeFullName = extractCommitteeFullName(flag);

  const asset = formatLeadCardAsset({
    ticker: primaryTrade?.ticker || flag.ticker,
    companyName: company?.companyName,
    assetDescription: primaryTrade?.assetDescription,
  });
  const hasStockReturn = Boolean(
    primaryTrade &&
      typeof primaryTrade.stockReturn === "number" &&
      !Number.isNaN(primaryTrade.stockReturn)
  );

  const action = primaryTrade?.actionLabel || NOT_DISCLOSED;
  const amountRange = primaryTrade
    ? formatAmountRange(primaryTrade.amountLow, primaryTrade.amountHigh)
    : NOT_DISCLOSED;
  const txDate = formatDate(primaryTrade?.transactionDate || flag.date);
  const daysToFile =
    primaryTrade && typeof primaryTrade.daysToFile === "number"
      ? Math.round(primaryTrade.daysToFile)
      : null;
  const ownerLabel = primaryTrade?.ownerLabel || NOT_DISCLOSED;
  const sourceUrl = primaryTrade?.sourceUrl || null;

  const extraTradesCount = Math.max(0, (flag.eventIds?.length || 0) - 1);

  // Show the flag's primary flagType plus any additional flagTypes attached to the primaryTrade
  const chipTypes: FlagType[] = [flag.flagType];
  if (primaryTrade && Array.isArray(primaryTrade.flagTypes)) {
    for (const ft of primaryTrade.flagTypes) {
      if (isKnownFlagType(ft) && !chipTypes.includes(ft)) {
        chipTypes.push(ft);
      }
    }
  }

  const handleCopy = async () => {
    const text = buildLeadCardPlainText({
      flag,
      member,
      company,
      primaryTrade,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <article className="rounded-[14px] border border-[#E3E6EE] bg-[#FCFCFE] p-4">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2 border-b border-[#ECEEF4] pb-2.5">
        <span className="font-heading text-xs font-bold tracking-wider text-[#374151]">
          LEAD CARD
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D8DCE6] bg-white px-2.5 py-1 text-xs font-medium text-[#1F2937] transition-colors hover:bg-[#F3F5FA]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#2A9D8F]" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[#4B5563]" aria-hidden="true" />
              Copy
            </>
          )}
        </button>
      </div>

      {/* Line 1: Member + committee if CommitteeOverlap */}
      <p className="mt-3 text-sm leading-snug text-[#111827]">
        {onClickMember ? (
          <button
            type="button"
            onClick={() => onClickMember(flag.memberId)}
            className="font-semibold text-[#111827] underline decoration-[#CBD5E1] underline-offset-2 hover:decoration-[#111827]"
          >
            {memberName} ({partyInitial}-{stateCode})
          </button>
        ) : (
          <strong className="font-semibold">
            {memberName} ({partyInitial}-{stateCode})
          </strong>
        )}
        {committeeFullName && (
          <span className="text-[#374151]"> — {committeeFullName}</span>
        )}
      </p>

      {/* Line 2 & 3: Trade facts */}
      {isLoadingTrade ? (
        <div className="mt-2 space-y-1.5">
          <div className="h-4 w-5/6 animate-pulse rounded bg-[#ECEEF4]" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-[#ECEEF4]" />
        </div>
      ) : (
        <>
          <p className="mt-1.5 text-sm leading-snug text-[#1F2937]">
            Reported{" "}
            <strong className="font-semibold text-[#111827]">
              {action} {amountRange}
            </strong>{" "}
            of{" "}
            {onClickCompany && asset.clickableTicker ? (
              <button
                type="button"
                onClick={() => onClickCompany(asset.clickableTicker!)}
                className="font-semibold text-[#111827] underline decoration-[#CBD5E1] underline-offset-2 hover:decoration-[#111827]"
              >
                {asset.displayText}
              </button>
            ) : (
              <strong className="font-semibold text-[#111827]">
                {asset.displayText}
              </strong>
            )}{" "}
            on <strong className="font-semibold tabular-nums">{txDate}</strong>.
            {extraTradesCount > 0 && (
              <span className="ml-1.5 font-medium text-[#374151] tabular-nums">
                +{extraTradesCount} more{" "}
                {extraTradesCount === 1 ? "trade" : "trades"}
              </span>
            )}
          </p>

          <p className="mt-1 text-xs leading-relaxed text-[#4B5563] tabular-nums">
            {daysToFile !== null ? (
              <>
                Filed{" "}
                <strong className="font-semibold text-[#111827]">
                  {daysToFile} {daysToFile === 1 ? "day" : "days"} later
                </strong>{" "}
                (deadline is 45)
              </>
            ) : (
              <>
                Filing delay:{" "}
                <strong className="font-semibold text-[#111827]">
                  {NOT_DISCLOSED}
                </strong>{" "}
                (deadline is 45)
              </>
            )}{" "}
            · Owner:{" "}
            <strong className="font-semibold text-[#111827]">
              {ownerLabel}
            </strong>
            .
          </p>
        </>
      )}

      {/* Analytical signal reason */}
      <p className="mt-2.5 rounded-lg bg-[#F6F7FB] px-3 py-2 text-xs leading-relaxed text-[#1F2937]">
        {flag.reason}
      </p>

      {/* Flag chips, Timing button & original filing link */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {chipTypes.map((ft) => (
            <FlagChip key={ft} flagType={ft} />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasStockReturn && primaryTrade && onOpenTiming && (
            <button
              type="button"
              onClick={() => onOpenTiming(primaryTrade)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#1E3A8A] transition-colors hover:bg-[#E8EEFB]/60"
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              Timing
            </button>
          )}

          {sourceUrl ? (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              View original filing →
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          ) : (
            <span className="text-xs text-[#6B7280]">
              Filing link: {NOT_DISCLOSED}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
