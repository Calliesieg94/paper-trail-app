import { useEffect, useState } from "react";
import { X, RefreshCw } from "lucide-react";
import {
  fetchTradesForYear,
  getCachedTradeByEventId,
} from "../services/dataLoader";
import { FlagRecord, LoadedDataset, TradeRecord } from "../types";
import { getYearFromDate } from "../utils/formatters";
import { LeadCard } from "./LeadCard";

interface LeadCardModalProps {
  flag: FlagRecord | null;
  dataset: LoadedDataset;
  baseUrl: string;
  onClose: () => void;
  onInspectMember: (memberId: string) => void;
  onInspectCompany: (ticker: string) => void;
  onOpenTiming: (trade: TradeRecord) => void;
}

export function LeadCardModal({
  flag,
  dataset,
  baseUrl,
  onClose,
  onInspectMember,
  onInspectCompany,
  onOpenTiming,
}: LeadCardModalProps) {
  const [trade, setTrade] = useState<TradeRecord | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  useEffect(() => {
    if (!flag) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [flag, onClose]);

  useEffect(() => {
    if (!flag) {
      setTrade(undefined);
      setError(null);
      setLoading(false);
      return;
    }

    const year = getYearFromDate(flag.date);
    const primaryEventId = flag.eventIds?.[0];

    if (!year) {
      setTrade(undefined);
      setLoading(false);
      return;
    }

    if (primaryEventId) {
      const cached = getCachedTradeByEventId(baseUrl, year, primaryEventId);
      if (cached) {
        setTrade(cached);
        setLoading(false);
        setError(null);
        return;
      }
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchTradesForYear(baseUrl, year, dataset.tradeFileYears)
      .then((records) => {
        if (cancelled) return;
        let matched: TradeRecord | undefined;
        if (primaryEventId) {
          matched = records.find((r) => r.eventId === primaryEventId);
        }
        if (!matched) {
          matched = records.find(
            (r) =>
              r.memberId === flag.memberId &&
              r.ticker === flag.ticker &&
              r.transactionDate === flag.date
          );
        }
        setTrade(matched);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load trade details."
        );
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [flag, baseUrl, dataset.tradeFileYears, retryCounter]);

  if (!flag) return null;

  const member = dataset.memberMap.get(flag.memberId);
  const company = dataset.companyMap.get(flag.ticker);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Lead Card details"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-[14px] border border-[#E3E6EE] bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-heading text-base font-semibold text-[#111827]">
            Analytical Flag — Lead Card
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#4B5563] transition-colors hover:bg-[#F3F5FA] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-[#F5C2C7] bg-[#FDF2F2] px-3 py-2 text-xs text-[#991B1B]">
            <span className="truncate">
              Could not load trade record: {error}
            </span>
            <button
              type="button"
              onClick={() => setRetryCounter((c) => c + 1)}
              className="inline-flex shrink-0 items-center gap-1 rounded bg-white px-2 py-1 font-medium text-[#111827] hover:bg-[#F3F4F6]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        <LeadCard
          flag={flag}
          member={member}
          company={company}
          primaryTrade={trade}
          isLoadingTrade={loading}
          onClickMember={(id) => {
            onClose();
            onInspectMember(id);
          }}
          onClickCompany={(ticker) => {
            onClose();
            onInspectCompany(ticker);
          }}
          onOpenTiming={onOpenTiming}
        />
      </div>
    </div>
  );
}
