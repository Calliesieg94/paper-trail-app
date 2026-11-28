import {
  ALL_FLAG_TYPES,
  ETF_NODE_COLOR,
  ETF_SECTOR_VALUE,
  FlagType,
  MAX_RENDERED_EDGES,
  OWNER_OPTIONS,
  PARTY_COLORS,
  TERRITORIES_STATE_VALUE,
  TERRITORY_CODES,
} from "../config";
import {
  AggregatedEdge,
  Company,
  EdgeLineStyle,
  FilterState,
  FlagRecord,
  GraphLink,
  GraphNode,
  LoadedDataset,
  Member,
} from "../types";
import { getPartyInitial, getYearFromDate, isKnownFlagType } from "./formatters";

export function createDefaultFilters(
  minYear: number,
  maxYear: number
): FilterState {
  const defaultYearMin = Math.max(minYear, Math.min(2025, maxYear));
  return {
    state: "ALL",
    chamber: "Both",
    party: "All",
    yearMin: defaultYearMin,
    yearMax: maxYear,
    sector: "ALL",
    owners: [...OWNER_OPTIONS],
    flagTypes: [...ALL_FLAG_TYPES],
    flaggedOnly: true,
    stocksOnly: false,
    includeSingleMemberCompanies: false,
  };
}

export function getMemberPartyColor(party: string | null | undefined): string {
  if (!party) return PARTY_COLORS.Other;
  const p = party.trim().toLowerCase();
  if (p.startsWith("dem")) return PARTY_COLORS.Democrat;
  if (p.startsWith("rep")) return PARTY_COLORS.Republican;
  return PARTY_COLORS.Other;
}

export function getCompanyNodeColor(
  company: Company | undefined,
  sectorColorMap: Record<string, string>
): string {
  if (!company) return ETF_NODE_COLOR;
  if (
    company.assetClass === "ETF" ||
    !company.sector ||
    company.sector.trim() === ""
  ) {
    return ETF_NODE_COLOR;
  }
  return sectorColorMap[company.sector.trim()] || ETF_NODE_COLOR;
}

export function matchesMemberFilters(
  member: Member | undefined,
  filters: FilterState
): boolean {
  if (!member) {
    return (
      filters.state === "ALL" &&
      filters.chamber === "Both" &&
      filters.party === "All"
    );
  }

  // State filter
  if (filters.state !== "ALL") {
    const code = (member.state || "").trim().toUpperCase();
    if (filters.state === TERRITORIES_STATE_VALUE) {
      if (!(TERRITORY_CODES as readonly string[]).includes(code)) return false;
    } else if (code !== filters.state) {
      return false;
    }
  }

  // Chamber filter
  if (filters.chamber !== "Both") {
    if ((member.chamber || "").toLowerCase() !== filters.chamber.toLowerCase()) {
      return false;
    }
  }

  // Party filter
  if (filters.party !== "All") {
    const p = (member.party || "").trim().toLowerCase();
    if (filters.party === "Democrat" && !p.startsWith("dem")) return false;
    if (filters.party === "Republican" && !p.startsWith("rep")) return false;
    if (filters.party === "Independent" && !p.startsWith("ind")) return false;
  }

  return true;
}

export function matchesCompanyFilters(
  company: Company | undefined,
  filters: FilterState
): boolean {
  const isEtf = company?.assetClass === "ETF";
  const sectorTrimmed = company?.sector?.trim() || "";

  if (filters.stocksOnly && isEtf) {
    return false;
  }

  if (filters.sector !== "ALL") {
    if (filters.sector === ETF_SECTOR_VALUE) {
      if (!isEtf && sectorTrimmed !== "") return false;
    } else {
      if (isEtf || sectorTrimmed !== filters.sector) return false;
    }
  }

  return true;
}

export interface FilteredNetworkResult {
  nodes: GraphNode[];
  links: GraphLink[];
  aggregatedEdges: AggregatedEdge[];
  totalMatchingEdges: number;
  isTruncated: boolean;
  visibleSectors: string[];
  hasVisibleEtf: boolean;
}

export function buildFilteredNetwork(
  dataset: LoadedDataset,
  filters: FilterState
): FilteredNetworkResult {
  const activeOwnerSet = new Set(filters.owners);
  const activeFlagSet = new Set<FlagType>(filters.flagTypes);

  const pairMap = new Map<
    string,
    {
      memberId: string;
      ticker: string;
      trades: number;
      purchases: number;
      sales: number;
      owners: Set<string>;
      firstTrade: string | null;
      lastTrade: string | null;
      flagTypes: Set<FlagType>;
      fallbackDirections: Set<string>;
    }
  >();

  for (const row of dataset.edges) {
    if (row.year < filters.yearMin || row.year > filters.yearMax) continue;

    // Owner filter: an edge shows if any of its owners is checked
    const rowOwners =
      Array.isArray(row.owners) && row.owners.length > 0
        ? row.owners
        : ["Not indicated"];
    const ownerMatches = rowOwners.some((o) => activeOwnerSet.has(o));
    if (!ownerMatches) continue;

    const member = dataset.memberMap.get(row.memberId);
    if (!matchesMemberFilters(member, filters)) continue;

    const company = dataset.companyMap.get(row.ticker);
    if (!matchesCompanyFilters(company, filters)) continue;

    const pairId = `${row.memberId}__${row.ticker}`;
    let agg = pairMap.get(pairId);
    if (!agg) {
      agg = {
        memberId: row.memberId,
        ticker: row.ticker,
        trades: 0,
        purchases: 0,
        sales: 0,
        owners: new Set<string>(),
        firstTrade: row.firstTrade || null,
        lastTrade: row.lastTrade || null,
        flagTypes: new Set<FlagType>(),
        fallbackDirections: new Set<string>(),
      };
      pairMap.set(pairId, agg);
    }

    agg.trades += row.trades || 0;
    agg.purchases += row.purchases || 0;
    agg.sales += row.sales || 0;
    for (const o of rowOwners) agg.owners.add(o);
    if (row.direction) agg.fallbackDirections.add(row.direction);

    if (row.firstTrade) {
      if (!agg.firstTrade || row.firstTrade < agg.firstTrade) {
        agg.firstTrade = row.firstTrade;
      }
    }
    if (row.lastTrade) {
      if (!agg.lastTrade || row.lastTrade > agg.lastTrade) {
        agg.lastTrade = row.lastTrade;
      }
    }
    if (Array.isArray(row.flagTypes)) {
      for (const ft of row.flagTypes) {
        if (isKnownFlagType(ft) && activeFlagSet.has(ft)) {
          agg.flagTypes.add(ft);
        }
      }
    }
  }

  const allAggregated: AggregatedEdge[] = [];

  for (const [id, agg] of pairMap.entries()) {
    const flagList = Array.from(agg.flagTypes);
    if (filters.flaggedOnly && flagList.length === 0) continue;

    let direction: "Bought" | "Sold" | "Both" = "Both";
    if (agg.purchases > 0 && agg.sales === 0) {
      direction = "Bought";
    } else if (agg.sales > 0 && agg.purchases === 0) {
      direction = "Sold";
    } else if (agg.purchases > 0 && agg.sales > 0) {
      direction = "Both";
    } else if (
      agg.fallbackDirections.size === 1 &&
      (agg.fallbackDirections.has("Bought") || agg.fallbackDirections.has("Sold"))
    ) {
      direction = agg.fallbackDirections.has("Bought") ? "Bought" : "Sold";
    }

    allAggregated.push({
      id,
      memberId: agg.memberId,
      ticker: agg.ticker,
      trades: agg.trades,
      purchases: agg.purchases,
      sales: agg.sales,
      owners: Array.from(agg.owners),
      firstTrade: agg.firstTrade,
      lastTrade: agg.lastTrade,
      flagTypes: flagList,
      direction,
    });
  }

  let filteredAggregated = allAggregated;
  if (!filters.includeSingleMemberCompanies) {
    const tickerMemberCounts = new Map<string, number>();
    for (const edge of allAggregated) {
      tickerMemberCounts.set(
        edge.ticker,
        (tickerMemberCounts.get(edge.ticker) || 0) + 1
      );
    }
    filteredAggregated = allAggregated.filter(
      (edge) => (tickerMemberCounts.get(edge.ticker) || 0) > 1
    );
  }

  filteredAggregated.sort((a, b) => {
    if (b.trades !== a.trades) return b.trades - a.trades;
    return a.id.localeCompare(b.id);
  });

  const totalMatchingEdges = filteredAggregated.length;
  const isTruncated = totalMatchingEdges > MAX_RENDERED_EDGES;
  const visibleEdges = isTruncated
    ? filteredAggregated.slice(0, MAX_RENDERED_EDGES)
    : filteredAggregated;

  // Compute node stats from displayed edges
  const memberStats = new Map<
    string,
    { trades: number; connectedCompanies: number; flags: Set<FlagType> }
  >();
  const companyStats = new Map<
    string,
    { trades: number; connectedMembers: number; flags: Set<FlagType> }
  >();

  let maxEdgeTrades = 1;
  for (const edge of visibleEdges) {
    if (edge.trades > maxEdgeTrades) maxEdgeTrades = edge.trades;

    let ms = memberStats.get(edge.memberId);
    if (!ms) {
      ms = { trades: 0, connectedCompanies: 0, flags: new Set() };
      memberStats.set(edge.memberId, ms);
    }
    ms.trades += edge.trades;
    ms.connectedCompanies += 1;
    edge.flagTypes.forEach((f) => ms!.flags.add(f));

    let cs = companyStats.get(edge.ticker);
    if (!cs) {
      cs = { trades: 0, connectedMembers: 0, flags: new Set() };
      companyStats.set(edge.ticker, cs);
    }
    cs.trades += edge.trades;
    cs.connectedMembers += 1;
    edge.flagTypes.forEach((f) => cs!.flags.add(f));
  }

  let maxConnectedMembers = 1;
  for (const cs of companyStats.values()) {
    if (cs.connectedMembers > maxConnectedMembers) {
      maxConnectedMembers = cs.connectedMembers;
    }
  }

  const nodes: GraphNode[] = [];
  const visibleSectorSet = new Set<string>();
  let hasVisibleEtf = false;

  for (const [memberId, stats] of memberStats.entries()) {
    const member = dataset.memberMap.get(memberId);
    const partyInit = getPartyInitial(member?.party);
    const stateCode = member?.state || "?";
    const radius = Math.min(13, 5.5 + Math.sqrt(stats.connectedCompanies) * 1.15);

    nodes.push({
      id: `member:${memberId}`,
      nodeType: "member",
      entityId: memberId,
      label: member?.name || memberId,
      sublabel: `${partyInit}-${stateCode}${member?.chamber ? ` · ${member.chamber}` : ""}`,
      color: getMemberPartyColor(member?.party),
      size: radius,
      trades: stats.trades,
      connectedCount: stats.connectedCompanies,
      flagTypes: Array.from(stats.flags),
      party: member?.party || "Unknown",
    });
  }

  for (const [ticker, stats] of companyStats.entries()) {
    const company = dataset.companyMap.get(ticker);
    const isEtf = company?.assetClass === "ETF" || !company?.sector?.trim();
    if (isEtf) {
      hasVisibleEtf = true;
    } else if (company?.sector) {
      visibleSectorSet.add(company.sector.trim());
    }

    // Size company nodes by number of connected members
    const normalized =
      maxConnectedMembers > 1
        ? Math.sqrt(stats.connectedMembers / maxConnectedMembers)
        : 0.4;
    const size = 6.5 + normalized * 11.5;

    nodes.push({
      id: `company:${ticker}`,
      nodeType: "company",
      entityId: ticker,
      label: ticker,
      sublabel: company?.companyName || ticker,
      color: getCompanyNodeColor(company, dataset.sectorColorMap),
      size,
      trades: stats.trades,
      connectedCount: stats.connectedMembers,
      flagTypes: Array.from(stats.flags),
      sector: company?.sector || null,
      assetClass: company?.assetClass || "Stock",
    });
  }

  const getEdgeLineStyle = (owners: string[]): EdgeLineStyle => {
    const clean = owners.map((o) => o.trim()).filter(Boolean);
    if (clean.length === 0) return "solid";
    if (clean.some((o) => o === "Self" || o === "Joint")) return "solid";
    if (clean.every((o) => o === "Spouse")) return "dashed";
    if (clean.every((o) => o === "Dependent child")) return "dotted";
    return "solid";
  };

  const links: GraphLink[] = visibleEdges.map((edge) => {
    const scaled =
      maxEdgeTrades > 1
        ? 1 + (Math.sqrt(edge.trades) / Math.sqrt(maxEdgeTrades)) * 7
        : 2;
    const width = Math.max(1, Math.min(8, Number(scaled.toFixed(2))));

    return {
      id: edge.id,
      source: `member:${edge.memberId}`,
      target: `company:${edge.ticker}`,
      memberId: edge.memberId,
      ticker: edge.ticker,
      trades: edge.trades,
      purchases: edge.purchases,
      sales: edge.sales,
      owners: edge.owners,
      lineStyle: getEdgeLineStyle(edge.owners),
      direction: edge.direction,
      flagTypes: edge.flagTypes,
      hasCommitteeOverlap: edge.flagTypes.includes("CommitteeOverlap"),
      width,
    };
  });

  return {
    nodes,
    links,
    aggregatedEdges: visibleEdges,
    totalMatchingEdges,
    isTruncated,
    visibleSectors: Array.from(visibleSectorSet).sort((a, b) =>
      a.localeCompare(b)
    ),
    hasVisibleEtf,
  };
}

export function filterFlags(
  dataset: LoadedDataset,
  filters: FilterState
): FlagRecord[] {
  const activeFlagSet = new Set<FlagType>(filters.flagTypes);
  const allOwnersSelected = filters.owners.length >= OWNER_OPTIONS.length;

  // Build lookup of (memberId__ticker__year) matching owner filter if needed
  let ownerAllowedKeys: Set<string> | null = null;
  if (!allOwnersSelected) {
    const activeOwnerSet = new Set(filters.owners);
    ownerAllowedKeys = new Set<string>();
    for (const edge of dataset.edges) {
      if (edge.year < filters.yearMin || edge.year > filters.yearMax) continue;
      const rowOwners =
        Array.isArray(edge.owners) && edge.owners.length > 0
          ? edge.owners
          : ["Not indicated"];
      if (rowOwners.some((o) => activeOwnerSet.has(o))) {
        ownerAllowedKeys.add(`${edge.memberId}__${edge.ticker}__${edge.year}`);
      }
    }
  }

  return dataset.flags.filter((flag) => {
    if (!activeFlagSet.has(flag.flagType)) return false;

    const year = getYearFromDate(flag.date);
    if (year !== null) {
      if (year < filters.yearMin || year > filters.yearMax) return false;
    }

    const member = dataset.memberMap.get(flag.memberId);
    if (!matchesMemberFilters(member, filters)) return false;

    const company = dataset.companyMap.get(flag.ticker);
    if (!matchesCompanyFilters(company, filters)) return false;

    if (ownerAllowedKeys && year !== null) {
      if (!ownerAllowedKeys.has(`${flag.memberId}__${flag.ticker}__${year}`)) {
        return false;
      }
    }

    return true;
  });
}
