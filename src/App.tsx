import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CORE_QUESTION, DATA_BASE_URL } from "./config";
import { DetailPanel } from "./components/DetailPanel";
import { DataMethodsTab } from "./components/DataMethodsTab";
import { FilterSidebar } from "./components/FilterSidebar";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { LateFilerLeaderboardTab } from "./components/LateFilerLeaderboardTab";
import { LeadCardModal } from "./components/LeadCardModal";
import { ErrorScreen, LoadingScreen } from "./components/LoadingErrorState";
import { NetworkGraph } from "./components/NetworkGraph";
import { TimingModal } from "./components/TimingModal";
import { WatchlistTab } from "./components/WatchlistTab";
import { WeeklyDigestTab } from "./components/WeeklyDigestTab";
import { WorthALookTab } from "./components/WorthALookTab";
import { useWatchlist } from "./hooks/useWatchlist";
import {
  LoadProgress,
  clearTradeCache,
  loadInitialDataset,
  normalizeBaseUrl,
} from "./services/dataLoader";
import {
  FilterState,
  FlagRecord,
  LoadedDataset,
  SelectedNode,
  TabId,
  TradeRecord,
} from "./types";
import {
  buildFilteredNetwork,
  createDefaultFilters,
  filterFlags,
} from "./utils/filtering";

export default function App() {
  const [baseUrl, setBaseUrl] = useState<string>(() =>
    normalizeBaseUrl(DATA_BASE_URL)
  );
  const [dataset, setDataset] = useState<LoadedDataset | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [progress, setProgress] = useState<LoadProgress>({
    completed: 0,
    total: 1,
    stage: "Starting data load…",
  });
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [activeTab, setActiveTab] = useState<TabId>("network");
  const [filters, setFilters] = useState<FilterState>(() =>
    createDefaultFilters(2020, 2025)
  );
  const [selectedNode, setSelectedNode] = useState<SelectedNode | null>(null);
  const [focusRequest, setFocusRequest] = useState<{
    nodeKey: string;
    seq: number;
  } | null>(null);
  const [modalFlag, setModalFlag] = useState<FlagRecord | null>(null);
  const [timingTrade, setTimingTrade] = useState<TradeRecord | null>(null);
  const {
    watchlistIds,
    watchlistSet,
    storageUnavailable: watchlistStorageUnavailable,
    isWatchlisted,
    toggleWatchlist,
    removeFromWatchlist,
  } = useWatchlist();
  const [isWideScreen, setIsWideScreen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1100 : true
  );
  const sidePanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1100px)");
    const update = () => setIsWideScreen(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Scroll side panel into view when opened on screens >= 1100px
  useEffect(() => {
    if (!selectedNode || !isWideScreen || activeTab !== "network") return;
    const timer = window.setTimeout(() => {
      sidePanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [selectedNode, isWideScreen, activeTab]);

  // Allow Escape key to close the overlay drawer on narrower screens
  useEffect(() => {
    if (!selectedNode || isWideScreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedNode(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedNode, isWideScreen]);

  // Startup data load: manifest.json first, then core files + flagFiles in parallel
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setDataset(null);

    loadInitialDataset(
      baseUrl,
      (p) => setProgress(p),
      controller.signal
    )
      .then((loaded) => {
        setDataset(loaded);
        setFilters(createDefaultFilters(loaded.minYear, loaded.maxYear));
        setSelectedNode(null);
        setModalFlag(null);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : "An unexpected error occurred while fetching dataset files."
        );
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [baseUrl, reloadNonce]);

  const handleRetry = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const handleChangeBaseUrl = useCallback((nextUrl: string) => {
    clearTradeCache();
    setBaseUrl(normalizeBaseUrl(nextUrl));
    setReloadNonce((n) => n + 1);
  }, []);

  const handleResetFilters = useCallback(() => {
    if (!dataset) return;
    setFilters(createDefaultFilters(dataset.minYear, dataset.maxYear));
  }, [dataset]);

  const handleIncludeUnflagged = useCallback(() => {
    setFilters((prev) => ({ ...prev, flaggedOnly: false }));
  }, []);

  const handleShowAllYears = useCallback(() => {
    if (!dataset) return;
    setFilters((prev) => ({
      ...prev,
      yearMin: dataset.minYear,
      yearMax: dataset.maxYear,
    }));
  }, [dataset]);

  const handleChangeYearRange = useCallback((yearMin: number, yearMax: number) => {
    setFilters((prev) =>
      prev.yearMin === yearMin && prev.yearMax === yearMax
        ? prev
        : { ...prev, yearMin, yearMax }
    );
  }, []);

  const network = useMemo(() => {
    if (!dataset) return null;
    return buildFilteredNetwork(dataset, filters);
  }, [dataset, filters]);

  const isSelectedNodeInNetwork = useMemo(() => {
    if (!selectedNode || !network) return true;
    const key = `${selectedNode.type}:${selectedNode.id}`;
    return network.nodes.some((n) => n.id === key);
  }, [selectedNode, network]);

  const handleShowInNetwork = useCallback(() => {
    if (!dataset || !selectedNode) return;
    setFilters((prev) => ({
      ...prev,
      yearMin: dataset.minYear,
      yearMax: dataset.maxYear,
      flaggedOnly: false,
      includeSingleMemberCompanies: true,
    }));
    setFocusRequest((prev) => ({
      nodeKey: `${selectedNode.type}:${selectedNode.id}`,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, [dataset, selectedNode]);

  const filteredFlags = useMemo(() => {
    if (!dataset) return [];
    return filterFlags(dataset, filters);
  }, [dataset, filters]);

  const handleSelectSearchResult = useCallback((node: SelectedNode) => {
    setActiveTab("network");
    setSelectedNode(node);
    setFocusRequest((prev) => ({
      nodeKey: `${node.type}:${node.id}`,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleSelectNodeFromPanel = useCallback((node: SelectedNode) => {
    setSelectedNode(node);
    setFocusRequest((prev) => ({
      nodeKey: `${node.type}:${node.id}`,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  if (loading) {
    return <LoadingScreen progress={progress} baseUrl={baseUrl} />;
  }

  if (error || !dataset || !network) {
    return (
      <ErrorScreen
        error={error || "Dataset failed to initialize."}
        baseUrl={baseUrl}
        onRetry={handleRetry}
        onChangeBaseUrl={handleChangeBaseUrl}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7FB] text-[#111827]">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        dataAsOf={dataset.manifest.dataAsOf || dataset.coverage.dataAsOf}
        members={dataset.members}
        companies={dataset.companies}
        onSelectSearchResult={handleSelectSearchResult}
        matchingFlagsCount={filteredFlags.length}
        watchlistCount={watchlistIds.length}
      />

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">
        {(activeTab === "network" || activeTab === "worth-a-look") && (
          <p className="mb-4 text-sm text-[#4B5563]">{CORE_QUESTION}</p>
        )}

        {activeTab === "network" && (
          <div
            className={`grid grid-cols-1 items-start gap-5 ${
              selectedNode && isWideScreen
                ? "min-[1100px]:grid-cols-[240px_minmax(0,1fr)_360px] xl:grid-cols-[260px_minmax(0,1fr)_420px]"
                : "lg:grid-cols-[260px_minmax(0,1fr)]"
            }`}
          >
            {/* Left sidebar: Filters */}
            <div className="order-2 lg:order-1">
              <FilterSidebar
                filters={filters}
                onChange={setFilters}
                onReset={handleResetFilters}
                minYear={dataset.minYear}
                maxYear={dataset.maxYear}
                availableSectors={dataset.availableSectors}
              />
            </div>

            {/* Center: Network Graph */}
            <div className="order-1 min-w-0 lg:order-2">
              <NetworkGraph
                network={network}
                sectorColorMap={dataset.sectorColorMap}
                filters={filters}
                minYear={dataset.minYear}
                maxYear={dataset.maxYear}
                selectedNode={selectedNode}
                onSelectNode={setSelectedNode}
                focusRequest={focusRequest}
                onIncludeUnflagged={handleIncludeUnflagged}
                onShowAllYears={handleShowAllYears}
                onResetFilters={handleResetFilters}
                onChangeYearRange={handleChangeYearRange}
                showDefaultViewNote={
                  filters.flaggedOnly &&
                  filters.yearMin ===
                    Math.max(dataset.minYear, Math.min(2025, dataset.maxYear)) &&
                  filters.yearMax === dataset.maxYear
                }
              />
            </div>

            {/* Right: Side Panel beside graph on screens >= 1100px */}
            {selectedNode && isWideScreen && (
              <div ref={sidePanelRef} className="order-3">
                <DetailPanel
                  selectedNode={selectedNode}
                  dataset={dataset}
                  filters={filters}
                  baseUrl={baseUrl}
                  isInCurrentNetwork={isSelectedNodeInNetwork}
                  onShowInNetwork={handleShowInNetwork}
                  onClose={() => setSelectedNode(null)}
                  onSelectNode={handleSelectNodeFromPanel}
                  onOpenTiming={setTimingTrade}
                  isWatchlisted={
                    selectedNode.type === "member"
                      ? isWatchlisted(selectedNode.id)
                      : false
                  }
                  onToggleWatchlist={toggleWatchlist}
                  watchlistStorageUnavailable={watchlistStorageUnavailable}
                />
              </div>
            )}
          </div>
        )}

        {/* Overlay drawer on screens narrower than 1100px */}
        {activeTab === "network" && selectedNode && !isWideScreen && (
          <div
            className="fixed inset-0 z-40 flex justify-end bg-black/35"
            role="dialog"
            aria-modal="true"
            aria-label={
              selectedNode.type === "member"
                ? "Member details drawer"
                : "Company details drawer"
            }
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedNode(null);
            }}
          >
            <div className="h-full w-full max-w-[440px] border-l border-[#E3E6EE] bg-white shadow-2xl">
              <DetailPanel
                selectedNode={selectedNode}
                dataset={dataset}
                filters={filters}
                baseUrl={baseUrl}
                isInCurrentNetwork={isSelectedNodeInNetwork}
                onShowInNetwork={handleShowInNetwork}
                isDrawer
                onClose={() => setSelectedNode(null)}
                onSelectNode={handleSelectNodeFromPanel}
                onOpenTiming={setTimingTrade}
                isWatchlisted={
                  selectedNode.type === "member"
                    ? isWatchlisted(selectedNode.id)
                    : false
                }
                onToggleWatchlist={toggleWatchlist}
                watchlistStorageUnavailable={watchlistStorageUnavailable}
              />
            </div>
          </div>
        )}

        {activeTab === "worth-a-look" && (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
            <FilterSidebar
              filters={filters}
              onChange={setFilters}
              onReset={handleResetFilters}
              minYear={dataset.minYear}
              maxYear={dataset.maxYear}
              availableSectors={dataset.availableSectors}
            />
            <div className="min-w-0">
              <WorthALookTab
                flags={filteredFlags}
                dataset={dataset}
                onOpenLeadCard={setModalFlag}
                onInspectNode={handleSelectSearchResult}
                onResetFilters={handleResetFilters}
              />
            </div>
          </div>
        )}

        {activeTab === "late-filer-leaderboard" && (
          <LateFilerLeaderboardTab
            leaderboard={dataset.leaderboard}
            leaderboardByYear={dataset.leaderboardByYear}
            dataAsOf={dataset.manifest.dataAsOf || dataset.coverage.dataAsOf}
            onInspectMember={handleSelectSearchResult}
          />
        )}

        {activeTab === "weekly-digest" && (
          <WeeklyDigestTab
            dataset={dataset}
            baseUrl={baseUrl}
            watchlistSet={watchlistSet}
            onInspectNode={handleSelectSearchResult}
            onOpenTiming={setTimingTrade}
          />
        )}

        {activeTab === "watchlist" && (
          <WatchlistTab
            watchlistIds={watchlistIds}
            dataset={dataset}
            storageUnavailable={watchlistStorageUnavailable}
            onInspectMember={handleSelectSearchResult}
            onRemoveMember={removeFromWatchlist}
            onGoToNetwork={() => setActiveTab("network")}
          />
        )}

        {activeTab === "data-methods" && (
          <DataMethodsTab coverage={dataset.coverage} />
        )}
      </main>

      <Footer />

      <LeadCardModal
        flag={modalFlag}
        dataset={dataset}
        baseUrl={baseUrl}
        onClose={() => setModalFlag(null)}
        onInspectMember={(memberId) =>
          handleSelectSearchResult({ type: "member", id: memberId })
        }
        onInspectCompany={(ticker) =>
          handleSelectSearchResult({ type: "company", id: ticker })
        }
        onOpenTiming={setTimingTrade}
      />

      <TimingModal
        trade={timingTrade}
        dataset={dataset}
        onClose={() => setTimingTrade(null)}
      />
    </div>
  );
}
