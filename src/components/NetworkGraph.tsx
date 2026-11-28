import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D, { ForceGraphMethods } from "react-force-graph-2d";
import {
  Maximize2,
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
  Info,
  RotateCcw,
} from "lucide-react";
import {
  ALL_FLAG_TYPES,
  EDGE_COLORS,
  ETF_NODE_COLOR,
  ETF_SECTOR_VALUE,
  FLAG_METADATA,
  OWNER_OPTIONS,
  PARTY_COLORS,
  TERRITORIES_STATE_VALUE,
} from "../config";
import { FilterState, GraphLink, GraphNode, SelectedNode } from "../types";
import { FilteredNetworkResult } from "../utils/filtering";
import { getStateFullName } from "../utils/formatters";
import { FlagChip } from "./LeadCard";

interface NetworkGraphProps {
  network: FilteredNetworkResult;
  sectorColorMap: Record<string, string>;
  filters: FilterState;
  minYear: number;
  maxYear: number;
  selectedNode: SelectedNode | null;
  onSelectNode: (node: SelectedNode | null) => void;
  focusRequest: { nodeKey: string; seq: number } | null;
  onIncludeUnflagged: () => void;
  onShowAllYears: () => void;
  onResetFilters: () => void;
  onChangeYearRange: (yearMin: number, yearMax: number) => void;
  showDefaultViewNote: boolean;
}

function describeEmptyFilters(filters: FilterState): string {
  const parts: string[] = [];

  if (filters.flaggedOnly) {
    if (filters.flagTypes.length === 0) {
      parts.push("No flagged connections (no flag types selected)");
    } else if (filters.flagTypes.length < ALL_FLAG_TYPES.length) {
      const names = filters.flagTypes.map((ft) => FLAG_METADATA[ft].label);
      parts.push(`No ${names.join(" or ")} connections`);
    } else {
      parts.push("No flagged connections");
    }
  } else {
    parts.push("No connections");
  }

  // Member descriptors (party, chamber, state)
  const memberParts: string[] = [];
  if (filters.party !== "All") {
    memberParts.push(filters.party);
  }
  if (filters.chamber === "House") {
    memberParts.push("House members");
  } else if (filters.chamber === "Senate") {
    memberParts.push("Senate members");
  } else if (filters.party !== "All" || filters.state !== "ALL") {
    memberParts.push("members");
  }

  const statePhrase =
    filters.state === TERRITORIES_STATE_VALUE
      ? "from U.S. territories"
      : filters.state !== "ALL"
      ? `from ${getStateFullName(filters.state)}`
      : "";

  if (memberParts.length > 0 || statePhrase) {
    const who = [memberParts.join(" "), statePhrase].filter(Boolean).join(" ");
    parts.push(`for ${who}`);
  }

  // Sector / asset class descriptors
  if (filters.sector !== "ALL") {
    if (filters.sector === ETF_SECTOR_VALUE) {
      parts.push(
        filters.stocksOnly
          ? "in ETF / no-sector assets (while ETFs are hidden)"
          : "in ETF / no-sector assets"
      );
    } else {
      parts.push(
        filters.stocksOnly
          ? `in ${filters.sector} stocks`
          : `in the ${filters.sector} sector`
      );
    }
  } else if (filters.stocksOnly) {
    parts.push("in stocks (ETFs hidden)");
  }

  // Owner filter
  if (filters.owners.length === 0) {
    parts.push("with no trade owners selected");
  } else if (filters.owners.length < OWNER_OPTIONS.length) {
    parts.push(`for ${filters.owners.join(", ")} trades`);
  }

  // Year range
  if (filters.yearMin === filters.yearMax) {
    parts.push(`in ${filters.yearMin}`);
  } else {
    parts.push(`in ${filters.yearMin}–${filters.yearMax}`);
  }

  return `${parts.join(" ")}.`;
}

function getEndpointId(endpoint: string | GraphNode): string {
  return typeof endpoint === "string" ? endpoint : endpoint.id;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function NetworkGraph({
  network,
  sectorColorMap,
  filters,
  minYear,
  maxYear,
  selectedNode,
  onSelectNode,
  focusRequest,
  onIncludeUnflagged,
  onShowAllYears,
  onResetFilters,
  onChangeYearRange,
  showDefaultViewNote,
}: NetworkGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods<GraphNode, GraphLink> | undefined>(
    undefined
  );

  const [dimensions, setDimensions] = useState({ width: 720, height: 560 });
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [hoveredLink, setHoveredLink] = useState<GraphLink | null>(null);
  const [pointerPos, setPointerPos] = useState({ x: 0, y: 0 });
  const [isPlaying, setIsPlaying] = useState(false);
  const previousYearRangeRef = useRef<{
    yearMin: number;
    yearMax: number;
  } | null>(null);
  const currentYearRef = useRef<number>(filters.yearMax);

  const isSingleYearMode = filters.yearMin === filters.yearMax;
  const sliderYear = Math.min(maxYear, Math.max(minYear, filters.yearMax));

  useEffect(() => {
    currentYearRef.current = sliderYear;
  }, [sliderYear]);

  // If the user switches back to a multi-year range via sidebar controls while not playing,
  // clear any stale saved range so the next timeline session captures the current range.
  useEffect(() => {
    if (!isSingleYearMode && !isPlaying) {
      previousYearRangeRef.current = null;
    }
  }, [isSingleYearMode, isPlaying]);

  // Step through years one at a time (2 seconds each) while playing
  useEffect(() => {
    if (!isPlaying) return;
    if (minYear >= maxYear) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setInterval(() => {
      const nextYear = currentYearRef.current + 1;
      if (nextYear > maxYear) {
        setIsPlaying(false);
        return;
      }
      currentYearRef.current = nextYear;
      onChangeYearRange(nextYear, nextYear);
      if (nextYear >= maxYear) {
        setIsPlaying(false);
      }
    }, 2000);

    return () => {
      window.clearInterval(timer);
    };
  }, [isPlaying, minYear, maxYear, onChangeYearRange]);

  const timelineYears = useMemo(() => {
    const years: number[] = [];
    for (let y = minYear; y <= maxYear; y++) {
      years.push(y);
    }
    return years;
  }, [minYear, maxYear]);

  const handleSliderChange = (nextYear: number) => {
    if (previousYearRangeRef.current === null && !isSingleYearMode) {
      previousYearRangeRef.current = {
        yearMin: filters.yearMin,
        yearMax: filters.yearMax,
      };
    }
    setIsPlaying(false);
    currentYearRef.current = nextYear;
    onChangeYearRange(nextYear, nextYear);
  };

  const handlePlay = () => {
    if (minYear >= maxYear) return;
    if (previousYearRangeRef.current === null && !isSingleYearMode) {
      previousYearRangeRef.current = {
        yearMin: filters.yearMin,
        yearMax: filters.yearMax,
      };
    }
    // Start at minYear if currently viewing a multi-year range or already at the final year
    const startYear =
      !isSingleYearMode || filters.yearMin >= maxYear
        ? minYear
        : filters.yearMin;
    currentYearRef.current = startYear;
    onChangeYearRange(startYear, startYear);
    setIsPlaying(true);
  };

  const handlePause = () => {
    setIsPlaying(false);
  };

  const handleBackToAllYears = () => {
    setIsPlaying(false);
    const saved = previousYearRangeRef.current;
    previousYearRangeRef.current = null;
    if (saved && (saved.yearMin !== filters.yearMin || saved.yearMax !== filters.yearMax)) {
      onChangeYearRange(saved.yearMin, saved.yearMax);
    } else {
      onChangeYearRange(minYear, maxYear);
    }
  };

  // Measure container cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const nextWidth = Math.max(300, Math.floor(rect.width));
      const nextHeight = Math.max(
        420,
        Math.min(680, Math.floor(window.innerHeight * 0.62))
      );
      setDimensions((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight }
      );
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    window.addEventListener("resize", updateSize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateSize);
    };
  }, []);

  // Clone node/link objects for ForceGraph2D so d3 mutations don't leak into memos
  const graphData = useMemo(() => {
    return {
      nodes: network.nodes.map((n) => ({ ...n })),
      links: network.links.map((l) => ({ ...l })),
    };
  }, [network.nodes, network.links]);

  const selectedNodeKey = selectedNode
    ? `${selectedNode.type}:${selectedNode.id}`
    : null;

  const selectedNodeVisibleInGraph = useMemo(() => {
    if (!selectedNodeKey) return true;
    return graphData.nodes.some((n) => n.id === selectedNodeKey);
  }, [graphData.nodes, selectedNodeKey]);

  // Top 25 largest nodes by number of connections (always labeled)
  const top25NodeIds = useMemo(() => {
    const sorted = [...graphData.nodes].sort((a, b) => {
      if (b.connectedCount !== a.connectedCount) {
        return b.connectedCount - a.connectedCount;
      }
      if (b.trades !== a.trades) return b.trades - a.trades;
      return a.id.localeCompare(b.id);
    });
    return new Set(sorted.slice(0, 25).map((n) => n.id));
  }, [graphData.nodes]);

  // Selected node and its direct neighbors & connecting edges
  const { selectedNeighborIds, selectedLinkIds, hasActiveSelection } =
    useMemo(() => {
      const nodeIds = new Set<string>();
      const linkIds = new Set<string>();

      if (selectedNodeKey && selectedNodeVisibleInGraph) {
        nodeIds.add(selectedNodeKey);
        for (const link of graphData.links) {
          const src = getEndpointId(link.source);
          const tgt = getEndpointId(link.target);
          if (src === selectedNodeKey || tgt === selectedNodeKey) {
            nodeIds.add(src);
            nodeIds.add(tgt);
            linkIds.add(link.id);
          }
        }
      }

      return {
        selectedNeighborIds: nodeIds,
        selectedLinkIds: linkIds,
        hasActiveSelection: Boolean(
          selectedNodeKey && selectedNodeVisibleInGraph
        ),
      };
    }, [graphData.links, selectedNodeKey, selectedNodeVisibleInGraph]);

  // Configure force spacing gently when graph changes
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    const charge = fg.d3Force("charge") as
      | { strength?: (val: number) => void }
      | undefined;
    if (charge && typeof charge.strength === "function") {
      charge.strength(graphData.nodes.length > 250 ? -90 : -140);
    }
  }, [graphData]);

  // Center and zoom on requested node (from search, panel link, or "Show in network")
  useEffect(() => {
    if (!focusRequest) return;
    let active = true;
    const attemptFocus = (triesLeft: number) => {
      if (!active) return;
      const target = graphData.nodes.find((n) => n.id === focusRequest.nodeKey);
      const fg = fgRef.current;
      if (
        target &&
        fg &&
        typeof target.x === "number" &&
        typeof target.y === "number"
      ) {
        fg.centerAt(target.x, target.y, 550);
        fg.zoom(3.2, 550);
        return;
      }
      if (triesLeft > 0) {
        window.setTimeout(() => attemptFocus(triesLeft - 1), 150);
      }
    };
    const timer = window.setTimeout(() => attemptFocus(16), 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [focusRequest, graphData.nodes]);

  const handleZoomIn = () => {
    const fg = fgRef.current;
    if (!fg) return;
    const currentZoom = fg.zoom();
    if (typeof currentZoom === "number") {
      fg.zoom(currentZoom * 1.4, 250);
    }
  };

  const handleZoomOut = () => {
    const fg = fgRef.current;
    if (!fg) return;
    const currentZoom = fg.zoom();
    if (typeof currentZoom === "number") {
      fg.zoom(currentZoom / 1.4, 250);
    }
  };

  const handleFitView = () => {
    fgRef.current?.zoomToFit(400, 40);
  };

  const paintLink = useCallback(
    (link: GraphLink, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const src = link.source as GraphNode;
      const tgt = link.target as GraphNode;
      if (
        !src ||
        !tgt ||
        typeof src.x !== "number" ||
        typeof src.y !== "number" ||
        typeof tgt.x !== "number" ||
        typeof tgt.y !== "number"
      ) {
        return;
      }

      const isDimmed = hasActiveSelection && !selectedLinkIds.has(link.id);
      const scaleInv = Math.max(0.45, Math.min(1.4, 1 / Math.sqrt(globalScale)));
      const lineWidth = Math.max(1, Math.min(8, link.width)) * scaleInv;

      ctx.save();
      ctx.lineCap = "round";

      // Wide soft gold glow under edge for CommitteeOverlap flag (#F2C14E at 45% opacity)
      if (link.hasCommitteeOverlap) {
        ctx.globalAlpha = isDimmed ? 0.15 : 1;
        ctx.beginPath();
        ctx.moveTo(src.x, src.y);
        ctx.lineTo(tgt.x, tgt.y);
        ctx.strokeStyle = EDGE_COLORS.CommitteeGlow;
        ctx.lineWidth = lineWidth + 7 * scaleInv;
        ctx.stroke();
      }

      // Main edge line colored by direction and styled by owner
      let strokeColor: string = EDGE_COLORS.Both;
      if (link.direction === "Bought") strokeColor = EDGE_COLORS.Bought;
      else if (link.direction === "Sold") strokeColor = EDGE_COLORS.Sold;

      if (link.lineStyle === "dashed") {
        ctx.lineCap = "butt";
        ctx.setLineDash([
          Math.max(5 * scaleInv, lineWidth * 2.4),
          Math.max(3.5 * scaleInv, lineWidth * 1.5),
        ]);
      } else if (link.lineStyle === "dotted") {
        ctx.lineCap = "round";
        ctx.setLineDash([
          Math.max(1.2 * scaleInv, lineWidth * 0.55),
          Math.max(3.8 * scaleInv, lineWidth * 2.2),
        ]);
      } else {
        ctx.lineCap = "round";
        ctx.setLineDash([]);
      }

      ctx.globalAlpha = isDimmed ? 0.15 : 0.85;
      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(tgt.x, tgt.y);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
      ctx.restore();
    },
    [hasActiveSelection, selectedLinkIds]
  );

  const paintNode = useCallback(
    (node: GraphNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
      if (typeof node.x !== "number" || typeof node.y !== "number") return;

      const isSelected = node.id === selectedNodeKey;
      const isHovered = node.id === hoveredNode?.id;
      const isSelectedOrNeighbor = selectedNeighborIds.has(node.id);
      const isDimmed = hasActiveSelection && !isSelectedOrNeighbor;

      const size = node.size || 7;

      ctx.save();
      ctx.globalAlpha = isDimmed && !isHovered ? 0.15 : 1;

      if (node.nodeType === "member") {
        // Member = circle
        ctx.beginPath();
        ctx.arc(node.x, node.y, size, 0, Math.PI * 2);
        ctx.fillStyle = node.color;
        ctx.fill();
        ctx.lineWidth =
          isSelected || isHovered
            ? 2.2 / Math.sqrt(globalScale)
            : 1 / Math.sqrt(globalScale);
        ctx.strokeStyle = isSelected || isHovered ? "#111827" : "#475569";
        ctx.stroke();
      } else {
        // Company = rounded square
        const side = size * 1.8;
        const half = side / 2;
        drawRoundedRect(
          ctx,
          node.x - half,
          node.y - half,
          side,
          side,
          Math.max(2.5, side * 0.24)
        );
        ctx.fillStyle = node.color;
        ctx.fill();
        ctx.lineWidth =
          isSelected || isHovered
            ? 2.2 / Math.sqrt(globalScale)
            : 1 / Math.sqrt(globalScale);
        ctx.strokeStyle = isSelected || isHovered ? "#111827" : "#475569";
        ctx.stroke();
      }

      // Draw crisp selection ring
      if (isSelected) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, size + 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 1.6 / Math.sqrt(globalScale);
        ctx.stroke();
      }

      // Labels: always show for top 25 largest nodes (by connections),
      // any hovered node, and the selected node + its direct neighbors.
      const shouldDrawLabel =
        isHovered || isSelectedOrNeighbor || top25NodeIds.has(node.id);

      if (shouldDrawLabel) {
        const fontSize =
          Math.max(9.5, Math.min(13, 11.5 / Math.pow(globalScale, 0.35))) /
          globalScale;
        ctx.font = `${
          isSelected || isHovered || node.nodeType === "company" ? "600" : "500"
        } ${fontSize}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";

        const labelText = node.label;
        const textWidth = ctx.measureText(labelText).width;
        const padX = 3 / globalScale;
        const padY = 1.5 / globalScale;
        const labelY = node.y + size + 3 / globalScale;

        // Subtle legible halo backdrop behind text
        ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
        ctx.fillRect(
          node.x - textWidth / 2 - padX,
          labelY - padY,
          textWidth + padX * 2,
          fontSize + padY * 2
        );

        ctx.fillStyle = "#111827";
        ctx.fillText(labelText, node.x, labelY);
      }

      ctx.restore();
    },
    [
      hasActiveSelection,
      hoveredNode,
      selectedNeighborIds,
      selectedNodeKey,
      top25NodeIds,
    ]
  );

  const paintNodePointerArea = useCallback(
    (node: GraphNode, color: string, ctx: CanvasRenderingContext2D) => {
      if (typeof node.x !== "number" || typeof node.y !== "number") return;
      const size = (node.size || 7) + 3;
      ctx.fillStyle = color;
      if (node.nodeType === "member") {
        ctx.beginPath();
        ctx.arc(node.x, node.y, size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const side = size * 1.9;
        ctx.fillRect(node.x - side / 2, node.y - side / 2, side, side);
      }
    },
    []
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPointerPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const memberCount = useMemo(
    () => network.nodes.filter((n) => n.nodeType === "member").length,
    [network.nodes]
  );
  const companyCount = useMemo(
    () => network.nodes.filter((n) => n.nodeType === "company").length,
    [network.nodes]
  );

  return (
    <section
      aria-label="Paper Trail network graph"
      className="flex flex-col gap-3"
    >
      {showDefaultViewNote && (
        <p className="text-xs text-[#4B5563]">
          Showing flagged connections, 2025–present. Change the filters to see
          more.
        </p>
      )}

      {/* Graph card */}
      <div className="overflow-hidden rounded-[14px] border border-[#E3E6EE] bg-white">
        {/* Top bar of graph card */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEEF4] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B5563] tabular-nums">
            <span className="font-semibold text-[#111827]">
              {network.links.length.toLocaleString("en-US")} connections
            </span>
            <span aria-hidden="true">·</span>
            <span>{memberCount.toLocaleString("en-US")} members</span>
            <span aria-hidden="true">·</span>
            <span>{companyCount.toLocaleString("en-US")} companies</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label="Zoom in"
              title="Zoom in"
              className="rounded-md border border-[#E3E6EE] bg-white p-1.5 text-[#374151] transition-colors hover:bg-[#F3F5FA]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label="Zoom out"
              title="Zoom out"
              className="rounded-md border border-[#E3E6EE] bg-white p-1.5 text-[#374151] transition-colors hover:bg-[#F3F5FA]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 300-edge cap notice */}
        {network.isTruncated && (
          <div className="flex items-center gap-2 border-b border-[#E4C065]/50 bg-[#FEF9E7] px-4 py-2 text-xs text-[#422E04]">
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Showing the 300 busiest connections. Narrow the filters to see
              more.{" "}
              <span className="tabular-nums text-[#6B4E10]">
                ({network.totalMatchingEdges.toLocaleString("en-US")} matched)
              </span>
            </span>
          </div>
        )}

        {/* Graph canvas viewport */}
        <div
          ref={containerRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => {
            setHoveredNode(null);
            setHoveredLink(null);
          }}
          className="relative w-full bg-[#FAFBFD]"
          style={{ height: `${dimensions.height}px` }}
        >
          {network.nodes.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <p className="max-w-lg text-sm font-semibold text-[#111827]">
                {describeEmptyFilters(filters)}
              </p>
              {!filters.includeSingleMemberCompanies && (
                <p className="mt-1.5 max-w-md text-xs text-[#4B5563]">
                  Companies traded by only one member are currently hidden.
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onIncludeUnflagged}
                  disabled={!filters.flaggedOnly}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Include unflagged connections
                </button>
                <button
                  type="button"
                  onClick={onShowAllYears}
                  disabled={
                    filters.yearMin === minYear && filters.yearMax === maxYear
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Show all years
                </button>
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#111827] bg-[#111827] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1F2937]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset filters
                </button>
              </div>
            </div>
          ) : (
            <ForceGraph2D
              ref={fgRef}
              width={dimensions.width}
              height={dimensions.height}
              graphData={graphData}
              backgroundColor="#FAFBFD"
              cooldownTicks={120}
              d3AlphaDecay={0.03}
              d3VelocityDecay={0.35}
              nodeCanvasObject={paintNode}
              nodePointerAreaPaint={paintNodePointerArea}
              linkCanvasObject={paintLink}
              linkWidth={(link) => Math.max(2, (link as GraphLink).width)}
              onNodeHover={(node) => {
                setHoveredNode((node as GraphNode) || null);
                if (node) setHoveredLink(null);
              }}
              onLinkHover={(link) => {
                if (!hoveredNode) {
                  setHoveredLink((link as GraphLink) || null);
                }
              }}
              onNodeClick={(node) => {
                const n = node as GraphNode;
                onSelectNode({ type: n.nodeType, id: n.entityId });
              }}
              onBackgroundClick={() => {
                onSelectNode(null);
              }}
              enableNodeDrag
              enableZoomInteraction
              enablePanInteraction
            />
          )}

          {/* Fit to screen button in the graph's corner */}
          {network.nodes.length > 0 && (
            <button
              type="button"
              onClick={handleFitView}
              className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8DCE6] bg-white/95 px-3 py-1.5 text-xs font-medium text-[#111827] shadow-xs backdrop-blur-xs transition-colors hover:bg-[#F3F5FA]"
            >
              <Maximize2 className="h-3.5 w-3.5 text-[#374151]" aria-hidden="true" />
              Fit to screen
            </button>
          )}

          {/* Hover Tooltip */}
          {(hoveredNode || hoveredLink) && (
            <div
              className="pointer-events-none absolute z-20 max-w-xs rounded-[12px] border border-[#E3E6EE] bg-white/95 p-3 shadow-md backdrop-blur-xs"
              style={{
                left: `${Math.min(
                  Math.max(12, pointerPos.x + 14),
                  Math.max(12, dimensions.width - 270)
                )}px`,
                top: `${Math.min(
                  Math.max(12, pointerPos.y + 14),
                  Math.max(12, dimensions.height - 140)
                )}px`,
              }}
            >
              {hoveredNode ? (
                <div className="space-y-1.5">
                  <div>
                    <p className="font-heading text-sm font-semibold text-[#111827]">
                      {hoveredNode.nodeType === "company"
                        ? `${hoveredNode.sublabel} (${hoveredNode.label})`
                        : hoveredNode.label}
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      {hoveredNode.nodeType === "member"
                        ? hoveredNode.sublabel
                        : hoveredNode.assetClass === "ETF"
                        ? "ETF"
                        : hoveredNode.sector || "Sector not disclosed"}
                    </p>
                  </div>
                  <p className="text-xs text-[#374151] tabular-nums">
                    <strong className="font-semibold text-[#111827]">
                      {hoveredNode.trades.toLocaleString("en-US")}
                    </strong>{" "}
                    {hoveredNode.trades === 1 ? "trade" : "trades"} across{" "}
                    <strong className="font-semibold text-[#111827]">
                      {hoveredNode.connectedCount.toLocaleString("en-US")}
                    </strong>{" "}
                    {hoveredNode.nodeType === "member"
                      ? hoveredNode.connectedCount === 1
                        ? "company"
                        : "companies"
                      : hoveredNode.connectedCount === 1
                      ? "member"
                      : "members"}
                  </p>
                  {hoveredNode.flagTypes.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {hoveredNode.flagTypes.map((ft) => (
                        <FlagChip key={ft} flagType={ft} />
                      ))}
                    </div>
                  )}
                  <p className="text-[11px] text-[#6B7280]">
                    Click to inspect filings & Lead Cards
                  </p>
                </div>
              ) : hoveredLink ? (
                <div className="space-y-1.5">
                  <p className="font-heading text-xs font-semibold text-[#111827]">
                    {typeof hoveredLink.source === "object"
                      ? hoveredLink.source.label
                      : hoveredLink.memberId}{" "}
                    ↔ {hoveredLink.ticker}
                  </p>
                  <p className="text-xs text-[#374151] tabular-nums">
                    <strong className="font-semibold text-[#111827]">
                      {hoveredLink.trades.toLocaleString("en-US")}
                    </strong>{" "}
                    {hoveredLink.trades === 1 ? "trade" : "trades"} (
                    {hoveredLink.purchases} bought · {hoveredLink.sales} sold)
                  </p>
                  {hoveredLink.flagTypes.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {hoveredLink.flagTypes.map((ft) => (
                        <FlagChip key={ft} flagType={ft} />
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Timeline slider under the graph */}
      <div
        aria-label="Year-by-year network timeline"
        className="rounded-[14px] border border-[#E3E6EE] bg-white px-4 py-3.5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePlay}
              disabled={isPlaying || minYear >= maxYear}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#111827] bg-[#111827] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1F2937] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Play
            </button>
            <button
              type="button"
              onClick={handlePause}
              disabled={!isPlaying}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DCE6] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              Pause
            </button>
            <button
              type="button"
              onClick={handleBackToAllYears}
              disabled={
                !isPlaying &&
                previousYearRangeRef.current === null &&
                filters.yearMin === minYear &&
                filters.yearMax === maxYear
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DCE6] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Back to all years
            </button>
          </div>

          <div className="text-xs font-medium text-[#374151] tabular-nums">
            {isSingleYearMode ? (
              <span>
                Showing year:{" "}
                <strong className="font-semibold text-[#111827]">
                  {filters.yearMin}
                </strong>
              </span>
            ) : (
              <span>
                Active range:{" "}
                <strong className="font-semibold text-[#111827]">
                  {filters.yearMin}–{filters.yearMax}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="mt-3">
          <label htmlFor="network-year-timeline-slider" className="sr-only">
            Select year to inspect network connections
          </label>
          <input
            id="network-year-timeline-slider"
            type="range"
            min={minYear}
            max={maxYear}
            step={1}
            value={sliderYear}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            disabled={minYear >= maxYear}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#E3E6EE] accent-[#3B5BA9] disabled:cursor-not-allowed"
          />
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#4B5563] tabular-nums">
            {timelineYears.map((y) => {
              const isSelectedYear =
                isSingleYearMode && filters.yearMin === y;
              return (
                <button
                  key={y}
                  type="button"
                  onClick={() => handleSliderChange(y)}
                  className={`rounded px-1 py-0.5 transition-colors hover:text-[#111827] ${
                    isSelectedYear
                      ? "font-bold text-[#111827]"
                      : "text-[#4B5563]"
                  }`}
                >
                  {y}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-[#4B5563]">
            Connections are grouped by year.
          </p>
        </div>
      </div>

      {/* Legend under the graph */}
      <div className="rounded-[14px] border border-[#E3E6EE] bg-white px-4 py-3.5">
        <div className="grid grid-cols-1 gap-4 text-xs text-[#374151] md:grid-cols-3">
          {/* Members */}
          <div className="space-y-1.5">
            <p className="font-semibold text-[#111827]">
              Members of Congress (circles)
            </p>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-3 w-3 rounded-full border border-[#475569]"
                  style={{ backgroundColor: PARTY_COLORS.Democrat }}
                />
                Democrat
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-3 w-3 rounded-full border border-[#475569]"
                  style={{ backgroundColor: PARTY_COLORS.Republican }}
                />
                Republican
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-3 w-3 rounded-full border border-[#475569]"
                  style={{ backgroundColor: PARTY_COLORS.Other }}
                />
                Independent / other
              </span>
            </div>
          </div>

          {/* Connections & flags */}
          <div className="space-y-1.5">
            <p className="font-semibold text-[#111827]">
              Connections (width = trade count, 1–8 px)
            </p>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-1 w-5 rounded-full"
                  style={{ backgroundColor: EDGE_COLORS.Bought }}
                />
                Purchases only
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-1 w-5 rounded-full"
                  style={{ backgroundColor: EDGE_COLORS.Sold }}
                />
                Sales only
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-1 w-5 rounded-full"
                  style={{ backgroundColor: EDGE_COLORS.Both }}
                />
                Both
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="relative flex h-3.5 w-6 items-center justify-center">
                  <span
                    className="absolute h-3 w-6 rounded-full"
                    style={{ backgroundColor: EDGE_COLORS.CommitteeGlow }}
                  />
                  <span className="relative h-0.5 w-5 rounded-full bg-[#4B5563]" />
                </span>
                {FLAG_METADATA.CommitteeOverlap.label}
              </span>
            </div>

            <div className="pt-2">
              <p className="font-semibold text-[#111827]">
                Whose trade (line style)
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <svg
                    width="24"
                    height="8"
                    viewBox="0 0 24 8"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <line
                      x1="1"
                      y1="4"
                      x2="23"
                      y2="4"
                      stroke="#4B5563"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                  Member or joint
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <svg
                    width="24"
                    height="8"
                    viewBox="0 0 24 8"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <line
                      x1="1"
                      y1="4"
                      x2="23"
                      y2="4"
                      stroke="#4B5563"
                      strokeWidth="2.2"
                      strokeDasharray="5 3"
                    />
                  </svg>
                  Spouse only
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <svg
                    width="24"
                    height="8"
                    viewBox="0 0 24 8"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <line
                      x1="2"
                      y1="4"
                      x2="22"
                      y2="4"
                      stroke="#4B5563"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeDasharray="1.2 4"
                    />
                  </svg>
                  Dependent child only
                </span>
              </div>
            </div>
          </div>

          {/* Companies */}
          <div className="space-y-1.5">
            <p className="font-semibold text-[#111827]">
              Companies (rounded squares, sized by connected members)
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {network.visibleSectors.map((sector) => (
                <span key={sector} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-3 w-3 rounded-[3px] border border-[#475569]"
                    style={{
                      backgroundColor: sectorColorMap[sector] || ETF_NODE_COLOR,
                    }}
                  />
                  {sector}
                </span>
              ))}
              {(network.hasVisibleEtf || network.visibleSectors.length === 0) && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-3 w-3 rounded-[3px] border border-[#475569]"
                    style={{ backgroundColor: ETF_NODE_COLOR }}
                  />
                  ETF / no sector
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
