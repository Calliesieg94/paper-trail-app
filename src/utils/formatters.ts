import { FLAG_METADATA, FlagType, US_STATE_NAMES } from "../config";
import { Company, FlagRecord, Member, TradeRecord } from "../types";

export const NOT_DISCLOSED = "Not disclosed";

export function formatValueOrNotDisclosed(
  value: string | number | null | undefined
): string {
  if (value === null || value === undefined) return NOT_DISCLOSED;
  if (typeof value === "string" && value.trim() === "") return NOT_DISCLOSED;
  return String(value);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatAmountRange(
  low: number | null | undefined,
  high: number | null | undefined
): string {
  const hasLow = typeof low === "number" && !Number.isNaN(low);
  const hasHigh = typeof high === "number" && !Number.isNaN(high);

  if (hasLow && hasHigh) {
    if (low === high) {
      // Never display a bare single number without range context if low == high
      return `${formatCurrency(low)}–${formatCurrency(high)}`;
    }
    return `${formatCurrency(low)}–${formatCurrency(high)}`;
  }
  if (hasLow && !hasHigh) {
    return `${formatCurrency(low)}+`;
  }
  if (!hasLow && hasHigh) {
    return `Up to ${formatCurrency(high)}`;
  }
  return NOT_DISCLOSED;
}

export function formatNumber(value: number | null | undefined): string {
  if (typeof value !== "number" || Number.isNaN(value)) return NOT_DISCLOSED;
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatPercent(share: number | null | undefined): string {
  if (typeof share !== "number" || Number.isNaN(share)) return NOT_DISCLOSED;
  const pct = share * 100;
  return `${pct.toFixed(1)}%`;
}

export function formatSignedPercent(share: number | null | undefined): string {
  if (typeof share !== "number" || Number.isNaN(share)) return NOT_DISCLOSED;
  const pct = share * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

export function formatDaysToFile(days: number | null | undefined): string {
  if (typeof days !== "number" || Number.isNaN(days)) return NOT_DISCLOSED;
  const rounded = Math.round(days);
  return `${rounded} ${rounded === 1 ? "day" : "days"}`;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr || dateStr.trim() === "") return NOT_DISCLOSED;
  return dateStr;
}

export function formatTimestamp(isoStr: string | null | undefined): string {
  if (!isoStr || isoStr.trim() === "") return NOT_DISCLOSED;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function getPartyInitial(party: string | null | undefined): string {
  if (!party) return "?";
  const normalized = party.trim().toLowerCase();
  if (normalized.startsWith("dem")) return "D";
  if (normalized.startsWith("rep")) return "R";
  if (normalized.startsWith("ind")) return "I";
  if (normalized === "unknown") return "?";
  return party.trim().charAt(0).toUpperCase() || "?";
}

export function getStateFullName(code: string | null | undefined): string {
  if (!code || code.trim() === "") return NOT_DISCLOSED;
  const upper = code.trim().toUpperCase();
  return US_STATE_NAMES[upper] || upper;
}

export function formatMemberLocation(member: Member): string {
  const stateName = getStateFullName(member.state);
  if (stateName === NOT_DISCLOSED) return NOT_DISCLOSED;
  if (member.chamber === "House" && member.district !== null && member.district !== undefined) {
    return `${stateName}, District ${member.district === 0 ? "At-Large" : member.district}`;
  }
  return stateName;
}

export function getYearFromDate(dateStr: string | null | undefined): number | null {
  if (!dateStr || dateStr.length < 4) return null;
  const y = Number.parseInt(dateStr.slice(0, 4), 10);
  return Number.isNaN(y) ? null : y;
}

export function isKnownFlagType(value: string): value is FlagType {
  return value in FLAG_METADATA;
}

export function formatLeadCardAsset(params: {
  ticker: string | null | undefined;
  companyName: string | null | undefined;
  assetDescription: string | null | undefined;
}): { displayText: string; clickableTicker: string | null } {
  const cleanTicker = (params.ticker || "").trim();
  const cleanCompanyName = (params.companyName || "").trim();
  const cleanAssetDesc = (params.assetDescription || "").trim();

  if (cleanTicker) {
    return {
      displayText: cleanCompanyName
        ? `${cleanCompanyName} (${cleanTicker})`
        : cleanTicker,
      clickableTicker: cleanTicker,
    };
  }

  return {
    displayText: cleanAssetDesc || NOT_DISCLOSED,
    clickableTicker: null,
  };
}

export function extractCommitteeFullName(flag: FlagRecord): string | null {
  if (flag.flagType !== "CommitteeOverlap") return null;
  if (flag.reason) {
    const marker = "Sits on the ";
    const startIdx = flag.reason.indexOf(marker);
    if (startIdx !== -1) {
      const afterStart = flag.reason.slice(startIdx + marker.length);
      const parenIdx = afterStart.indexOf(" (");
      if (parenIdx !== -1) {
        const extracted = afterStart.slice(0, parenIdx).trim();
        if (extracted) return extracted;
      }
    }
  }
  return flag.committee || null;
}

export function buildLeadCardPlainText(params: {
  flag: FlagRecord;
  member: Member | undefined;
  company: Company | undefined;
  primaryTrade: TradeRecord | undefined;
}): string {
  const { flag, member, company, primaryTrade } = params;

  const memberName = member?.name || flag.memberId || NOT_DISCLOSED;
  const partyInitial = getPartyInitial(member?.party);
  const stateCode = member?.state || "?";
  const committeeFullName = extractCommitteeFullName(flag);
  const committeePart = committeeFullName ? ` — ${committeeFullName}` : "";
  const line1 = `${memberName} (${partyInitial}-${stateCode})${committeePart}`;

  const action = primaryTrade?.actionLabel || NOT_DISCLOSED;
  const amountRange = primaryTrade
    ? formatAmountRange(primaryTrade.amountLow, primaryTrade.amountHigh)
    : NOT_DISCLOSED;
  const asset = formatLeadCardAsset({
    ticker: primaryTrade?.ticker || flag.ticker,
    companyName: company?.companyName,
    assetDescription: primaryTrade?.assetDescription,
  });
  const txDate = primaryTrade?.transactionDate || flag.date || NOT_DISCLOSED;
  const extraCount = Math.max(0, (flag.eventIds?.length || 0) - 1);
  const extraSuffix =
    extraCount > 0
      ? ` (+${extraCount} more ${extraCount === 1 ? "trade" : "trades"})`
      : "";

  const line2 = `Reported ${action} ${amountRange} of ${asset.displayText} on ${txDate}.${extraSuffix}`;

  const daysText =
    primaryTrade && typeof primaryTrade.daysToFile === "number"
      ? `Filed ${Math.round(primaryTrade.daysToFile)} days later (deadline is 45)`
      : `Filing delay: ${NOT_DISCLOSED} (deadline is 45)`;
  const ownerText = primaryTrade?.ownerLabel || NOT_DISCLOSED;
  const line3 = `${daysText} · Owner: ${ownerText}.`;

  const flagLabel = FLAG_METADATA[flag.flagType]?.label || flag.flagType;
  const filingUrl = primaryTrade?.sourceUrl || NOT_DISCLOSED;

  return [
    "LEAD CARD",
    `Flag: ${flagLabel}`,
    line1,
    line2,
    line3,
    flag.reason,
    `Original filing: ${filingUrl}`,
  ].join("\n");
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
