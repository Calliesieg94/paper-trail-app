import { useEffect, useMemo } from "react";
import { X } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LoadedDataset, TradeRecord } from "../types";
import {
  NOT_DISCLOSED,
  formatAmountRange,
  formatDate,
  formatLeadCardAsset,
  formatSignedPercent,
  formatValueOrNotDisclosed,
  getPartyInitial,
} from "../utils/formatters";

interface TimingModalProps {
  trade: TradeRecord | null;
  dataset: LoadedDataset;
  onClose: () => void;
}

interface ChartPoint {
  date: string;
  stock: number | null;
  spy: number | null;
}

function parseIsoDateMs(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

function findNearestDateIndex(dates: string[], targetDate: string | null | undefined): number {
  const targetMs = parseIsoDateMs(targetDate);
  if (targetMs === null || dates.length === 0) return -1;

  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < dates.length; i++) {
    const ms = parseIsoDateMs(dates[i]);
    if (ms === null) continue;
    const diff = Math.abs(ms - targetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function formatAxisDate(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const m = Number.parseInt(parts[1], 10);
  const d = Number.parseInt(parts[2], 10);
  const yr = parts[0].slice(2);
  if (Number.isNaN(m) || Number.isNaN(d) || m < 1 || m > 12) return dateStr;
  return `${months[m - 1]} ${d} '${yr}`;
}

export function TimingModal({ trade, dataset, onClose }: TimingModalProps) {
  useEffect(() => {
    if (!trade) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [trade, onClose]);

  const chartModel = useMemo(() => {
    if (!trade) return null;

    const ticker = (trade.ticker || "").trim();
    const dates = dataset.pricesWeekly?.dates || [];
    const seriesMap = dataset.pricesWeekly?.series || {};
    const stockRaw = ticker
      ? seriesMap[ticker] || seriesMap[ticker.toUpperCase()]
      : undefined;
    const spyRaw = seriesMap["SPY"];

    if (!ticker || !stockRaw || dates.length === 0) {
      return { hasPriceData: false as const };
    }

    const txIdx = findNearestDateIndex(dates, trade.transactionDate);
    if (txIdx === -1) {
      return { hasPriceData: false as const };
    }

    const rawFileIdx = trade.filingDate
      ? findNearestDateIndex(dates, trade.filingDate)
      : txIdx;
    const fileIdx = rawFileIdx === -1 ? txIdx : rawFileIdx;

    const minIdx = Math.min(txIdx, fileIdx);
    const maxIdx = Math.max(txIdx, fileIdx);
    const startIdx = Math.max(0, minIdx - 8);
    const endIdx = Math.min(dates.length - 1, maxIdx + 8);

    // Find baseline stock price at txIdx (or nearest non-null within ±1 week)
    let baseStockIdx = txIdx;
    if (stockRaw[baseStockIdx] === null || stockRaw[baseStockIdx] === undefined) {
      if (
        txIdx + 1 <= endIdx &&
        stockRaw[txIdx + 1] !== null &&
        stockRaw[txIdx + 1] !== undefined
      ) {
        baseStockIdx = txIdx + 1;
      } else if (
        txIdx - 1 >= startIdx &&
        stockRaw[txIdx - 1] !== null &&
        stockRaw[txIdx - 1] !== undefined
      ) {
        baseStockIdx = txIdx - 1;
      }
    }

    const stockBase = stockRaw[baseStockIdx];
    if (typeof stockBase !== "number" || stockBase <= 0) {
      return { hasPriceData: false as const };
    }

    const spyBase =
      spyRaw && typeof spyRaw[baseStockIdx] === "number" && spyRaw[baseStockIdx]! > 0
        ? spyRaw[baseStockIdx]!
        : null;

    const points: ChartPoint[] = [];
    let validStockCount = 0;

    for (let i = startIdx; i <= endIdx; i++) {
      const sVal = stockRaw[i];
      const spyVal = spyRaw ? spyRaw[i] : null;
      const stockIndexed =
        typeof sVal === "number"
          ? Number(((sVal / stockBase) * 100).toFixed(2))
          : null;
      const spyIndexed =
        typeof spyVal === "number" && spyBase !== null
          ? Number(((spyVal / spyBase) * 100).toFixed(2))
          : null;

      if (stockIndexed !== null) validStockCount += 1;

      points.push({
        date: dates[i],
        stock: stockIndexed,
        spy: spyIndexed,
      });
    }

    if (validStockCount === 0) {
      return { hasPriceData: false as const };
    }

    // Locate transaction and filing marker points on the plotted curve
    const txDateKey = dates[baseStockIdx];
    const txPoint = points.find((p) => p.date === txDateKey);

    let fileDateKey = dates[fileIdx];
    let filePoint = points.find((p) => p.date === fileDateKey && p.stock !== null);
    if (!filePoint) {
      // Fall back to nearest valid stock point around fileIdx
      for (let offset = 1; offset <= 2; offset++) {
        const right = fileIdx + offset <= endIdx ? points.find((p) => p.date === dates[fileIdx + offset] && p.stock !== null) : undefined;
        if (right) {
          filePoint = right;
          fileDateKey = right.date;
          break;
        }
        const left = fileIdx - offset >= startIdx ? points.find((p) => p.date === dates[fileIdx - offset] && p.stock !== null) : undefined;
        if (left) {
          filePoint = left;
          fileDateKey = left.date;
          break;
        }
      }
    }

    // Compute clean Y domain with generous top/bottom padding for marker labels
    const allValues: number[] = [];
    for (const p of points) {
      if (p.stock !== null) allValues.push(p.stock);
      if (p.spy !== null) allValues.push(p.spy);
    }
    const minVal = Math.min(...allValues, 98);
    const maxVal = Math.max(...allValues, 102);
    const span = Math.max(6, maxVal - minVal);
    const yMin = Math.floor(minVal - span * 0.16);
    const yMax = Math.ceil(maxVal + span * 0.22);

    const shadeStart = txDateKey <= fileDateKey ? txDateKey : fileDateKey;
    const shadeEnd = txDateKey <= fileDateKey ? fileDateKey : txDateKey;
    const weekSpan = Math.abs(fileIdx - baseStockIdx);

    return {
      hasPriceData: true as const,
      ticker,
      points,
      txDateKey,
      txStockVal: txPoint?.stock ?? 100,
      fileDateKey,
      fileStockVal: filePoint?.stock ?? null,
      shadeStart,
      shadeEnd,
      weekSpan,
      yDomain: [yMin, yMax] as [number, number],
    };
  }, [trade, dataset.pricesWeekly]);

  if (!trade) return null;

  const member = dataset.memberMap.get(trade.memberId);
  const company = trade.ticker ? dataset.companyMap.get(trade.ticker) : undefined;
  const asset = formatLeadCardAsset({
    ticker: trade.ticker,
    companyName: company?.companyName,
    assetDescription: trade.assetDescription,
  });

  const memberName = member?.name || trade.memberId || NOT_DISCLOSED;
  const partyInit = getPartyInitial(member?.party);
  const stateCode = member?.state || "?";
  const isSale = (trade.actionLabel || "").toLowerCase().includes("sale");

  const daysNum =
    typeof trade.daysToFile === "number" && !Number.isNaN(trade.daysToFile)
      ? Math.round(trade.daysToFile)
      : null;
  const unseenLabel =
    daysNum !== null
      ? `${daysNum} ${daysNum === 1 ? "day" : "days"} the public couldn't see`
      : "Filing window";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="What did the public miss? Trade timing chart"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[14px] border border-[#E3E6EE] bg-white p-6 shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEEF4] pb-4">
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-bold text-[#111827]">
              What did the public miss?
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#374151]">
              <strong className="font-semibold text-[#111827]">
                {memberName} ({partyInit}-{stateCode})
              </strong>{" "}
              · {formatValueOrNotDisclosed(trade.actionLabel)}{" "}
              {formatAmountRange(trade.amountLow, trade.amountHigh)} of{" "}
              <strong className="font-semibold text-[#111827]">
                {asset.displayText}
              </strong>
            </p>
            <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
              Traded {formatDate(trade.transactionDate)} · Made public{" "}
              {formatDate(trade.filingDate)}
              {daysNum !== null && (
                <>
                  {" "}
                  ·{" "}
                  <span className="font-medium text-[#111827]">
                    {daysNum} {daysNum === 1 ? "day" : "days"} later
                  </span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close timing modal"
            className="shrink-0 rounded-lg p-1.5 text-[#4B5563] transition-colors hover:bg-[#F3F5FA] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Chart Area */}
        <div className="mt-5">
          {!chartModel || !chartModel.hasPriceData ? (
            <div className="flex h-48 items-center justify-center rounded-[12px] border border-[#E3E6EE] bg-[#F9FAFC] px-4 text-center text-sm text-[#4B5563]">
              Price data not available for this ticker.
            </div>
          ) : (
            <div className="rounded-[12px] border border-[#E3E6EE] bg-[#FAFBFD] p-4">
              {/* Chart legend & unseen-window callout */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#374151]">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#111827]">
                    <span className="h-0.5 w-5 rounded-full bg-[#3B5BA9]" />
                    {chartModel.ticker} (rebased to 100)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#4B5563]">
                    <span
                      className="h-0 w-5 border-t-2 border-dashed border-[#9CA3AF]"
                      aria-hidden="true"
                    />
                    S&amp;P 500 (SPY)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#1E3A8A]">
                    <span
                      className="h-3 w-3 rounded-[3px] border border-[#C7D7F6] bg-[#E8EEFB]"
                      aria-hidden="true"
                    />
                    {unseenLabel}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-[#4B5563]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#3B5BA9]" />
                    Traded
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-[#3B5BA9] bg-white" />
                    Made public
                  </span>
                </div>
              </div>

              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartModel.points}
                    margin={{ top: 26, right: 24, bottom: 8, left: 4 }}
                  >
                    <CartesianGrid
                      stroke="#ECEEF4"
                      strokeDasharray="3 3"
                      vertical={false}
                    />

                    {/* Light blue shaded window between Traded and Made public */}
                    {chartModel.shadeStart !== chartModel.shadeEnd ? (
                      <ReferenceArea
                        x1={chartModel.shadeStart}
                        x2={chartModel.shadeEnd}
                        fill="#E8EEFB"
                        fillOpacity={0.9}
                        label={
                          chartModel.weekSpan >= 3
                            ? {
                                value: unseenLabel,
                                position: "insideTop",
                                fill: "#1E3A8A",
                                fontSize: 11,
                                fontWeight: 600,
                                offset: 8,
                              }
                            : undefined
                        }
                      />
                    ) : (
                      <ReferenceLine
                        x={chartModel.txDateKey}
                        stroke="#B8CCF5"
                        strokeWidth={6}
                        strokeOpacity={0.65}
                      />
                    )}

                    <ReferenceLine
                      y={100}
                      stroke="#D1D5DB"
                      strokeDasharray="2 3"
                    />

                    <XAxis
                      dataKey="date"
                      tickFormatter={formatAxisDate}
                      tick={{ fontSize: 11, fill: "#4B5563" }}
                      tickLine={false}
                      axisLine={{ stroke: "#E3E6EE" }}
                      minTickGap={28}
                    />

                    <YAxis
                      domain={chartModel.yDomain}
                      tick={{ fontSize: 11, fill: "#4B5563" }}
                      tickLine={false}
                      axisLine={false}
                      width={40}
                    />

                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload || payload.length === 0) {
                          return null;
                        }
                        const stockEntry = payload.find(
                          (p) => p.dataKey === "stock"
                        );
                        const spyEntry = payload.find(
                          (p) => p.dataKey === "spy"
                        );
                        return (
                          <div className="rounded-lg border border-[#E3E6EE] bg-white px-3 py-2 text-xs shadow-md">
                            <p className="font-semibold text-[#111827] tabular-nums">
                              Week of {String(label)}
                            </p>
                            {stockEntry && stockEntry.value != null && (
                              <p className="mt-1 text-[#1E3A8A] tabular-nums">
                                {chartModel.ticker}:{" "}
                                <strong className="font-semibold">
                                  {Number(stockEntry.value).toFixed(1)}
                                </strong>
                              </p>
                            )}
                            {spyEntry && spyEntry.value != null && (
                              <p className="text-[#4B5563] tabular-nums">
                                S&amp;P 500 (SPY):{" "}
                                <strong className="font-semibold text-[#111827]">
                                  {Number(spyEntry.value).toFixed(1)}
                                </strong>
                              </p>
                            )}
                          </div>
                        );
                      }}
                    />

                    <Line
                      type="monotone"
                      dataKey="spy"
                      name="S&P 500 (SPY)"
                      stroke="#9CA3AF"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={false}
                      activeDot={{ r: 4, fill: "#9CA3AF", strokeWidth: 0 }}
                      connectNulls
                      isAnimationActive={false}
                    />

                    <Line
                      type="monotone"
                      dataKey="stock"
                      name={chartModel.ticker}
                      stroke="#3B5BA9"
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 5, fill: "#3B5BA9", strokeWidth: 0 }}
                      connectNulls
                      isAnimationActive={false}
                    />

                    {/* Filled dot labeled "Traded" */}
                    <ReferenceDot
                      x={chartModel.txDateKey}
                      y={chartModel.txStockVal}
                      r={6}
                      fill="#3B5BA9"
                      stroke="#FFFFFF"
                      strokeWidth={2}
                      label={{
                        value: "Traded",
                        position: "top",
                        fill: "#111827",
                        fontSize: 11,
                        fontWeight: 600,
                        offset: 8,
                      }}
                    />

                    {/* Hollow dot labeled "Made public" */}
                    {chartModel.fileStockVal !== null && (
                      <ReferenceDot
                        x={chartModel.fileDateKey}
                        y={chartModel.fileStockVal}
                        r={6}
                        fill="#FFFFFF"
                        stroke="#3B5BA9"
                        strokeWidth={2.5}
                        label={{
                          value: "Made public",
                          position:
                            chartModel.weekSpan <= 2 ? "bottom" : "top",
                          fill: "#111827",
                          fontSize: 11,
                          fontWeight: 600,
                          offset: 8,
                        }}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* Precomputed returns strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] p-3.5">
            <p className="text-xs font-medium text-[#4B5563]">Stock return</p>
            <p className="font-heading mt-1 text-xl font-bold text-[#111827] tabular-nums">
              {formatSignedPercent(trade.stockReturn)}
            </p>
          </div>
          <div className="rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] p-3.5">
            <p className="text-xs font-medium text-[#4B5563]">
              S&amp;P 500 return
            </p>
            <p className="font-heading mt-1 text-xl font-bold text-[#111827] tabular-nums">
              {formatSignedPercent(trade.spyReturn)}
            </p>
          </div>
          <div className="rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] p-3.5">
            <p className="text-xs font-medium text-[#4B5563]">Difference</p>
            <p className="font-heading mt-1 text-xl font-bold text-[#111827] tabular-nums">
              {formatSignedPercent(trade.excessReturn)}
            </p>
          </div>
          <div className="rounded-lg border border-[#E3E6EE] bg-[#F9FAFC] p-3.5">
            <p className="text-xs font-medium text-[#4B5563]">Timing score</p>
            <p className="font-heading mt-1 text-xl font-bold text-[#111827] tabular-nums">
              {formatSignedPercent(trade.timingScore)}
            </p>
          </div>
        </div>

        {/* Plain-English timing score explanation */}
        {typeof trade.timingScore === "number" &&
          !Number.isNaN(trade.timingScore) &&
          trade.timingScore !== 0 && (
            <p className="mt-3 text-sm leading-relaxed text-[#111827]">
              {trade.timingScore > 0
                ? "In hindsight, this trade was well-timed: the stock moved in the trade's favor before the public could see it."
                : "In hindsight, this trade was not well-timed: the stock moved against the trade before the public could see it."}
            </p>
          )}

        <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
          For purchases the timing score equals the difference; for sales it is
          the difference with the sign flipped.
        </p>

        {/* Sale-specific note */}
        {isSale && (
          <p className="mt-3 rounded-lg border border-[#E3E6EE] bg-[#F6F7FB] px-3.5 py-2 text-xs font-medium text-[#1F2937]">
            For a sale, a drop after the trade is the well-timed direction.
          </p>
        )}

        {/* Always-shown methodology & caution note */}
        <p className="mt-3 text-xs leading-relaxed text-[#4B5563]">
          The line is weekly; the returns above use exact daily closing prices.
          A well-timed trade does not prove inside information. Many trades go
          well by chance.
        </p>
      </div>
    </div>
  );
}
