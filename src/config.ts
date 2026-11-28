export const DATA_BASE_URL =
  "https://raw.githubusercontent.com/Calliesieg94/congress-trading-data/main/";

export const MAX_RENDERED_EDGES = 300;

export const DISCLAIMER_TEXT =
  "Flags point to disclosures worth a closer look. A disclosed trade, its timing or its return does not prove illegal trading or access to private information. Amounts are reported ranges, not exact values. Source: House Clerk and Senate eFD filings via the Congressional Stock Trades dataset (Hugging Face).";

export const CORE_QUESTION =
  "Which connections between members of Congress and companies are worth a closer look, and why?";

export type FlagType =
  | "CommitteeOverlap"
  | "LateFiling"
  | "LargeTrade"
  | "ClusteredTrade";

export const ALL_FLAG_TYPES: FlagType[] = [
  "CommitteeOverlap",
  "LateFiling",
  "LargeTrade",
  "ClusteredTrade",
];

export interface FlagMeta {
  type: FlagType;
  label: string;
  shortLabel: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
  definition: string;
}

export const FLAG_METADATA: Record<FlagType, FlagMeta> = {
  CommitteeOverlap: {
    type: "CommitteeOverlap",
    label: "Committee–sector overlap",
    shortLabel: "Committee overlap",
    bgColor: "#F7DC97",
    textColor: "#422E04",
    borderColor: "#E4C065",
    definition:
      "The member sits on a committee that oversees the company's sector (trades from Jan 3, 2025 onward only, because only current committee assignments are available).",
  },
  LateFiling: {
    type: "LateFiling",
    label: "Late filing",
    shortLabel: "Late filing",
    bgColor: "#E6DCF7",
    textColor: "#311B5C",
    borderColor: "#CDBAEF",
    definition:
      "Filed more than 45 days after the trade (the STOCK Act deadline).",
  },
  LargeTrade: {
    type: "LargeTrade",
    label: "Large trade",
    shortLabel: "Large trade",
    bgColor: "#D7E8F7",
    textColor: "#143757",
    borderColor: "#B3D1EE",
    definition: "Reported range starts at $250,001 or more.",
  },
  ClusteredTrade: {
    type: "ClusteredTrade",
    label: "Clustered trades",
    shortLabel: "Clustered trades",
    bgColor: "#D5EFE9",
    textColor: "#103F36",
    borderColor: "#A9DDD1",
    definition:
      "3 or more different members bought the same stock within 14 days.",
  },
};

export const OWNER_OPTIONS = [
  "Self",
  "Joint",
  "Spouse",
  "Dependent child",
  "Not indicated",
] as const;

export const PARTY_COLORS = {
  Democrat: "#8FB3F0",
  Republican: "#F0A89A",
  Other: "#D1D5DB",
} as const;

export const EDGE_COLORS = {
  Bought: "#2A9D8F",
  Sold: "#8E6CC9",
  Both: "#9CA3AF",
  CommitteeGlow: "rgba(242, 193, 78, 0.45)",
} as const;

export const ETF_SECTOR_VALUE = "__ETF_NO_SECTOR__";
export const TERRITORIES_STATE_VALUE = "__TERRITORIES__";

export const TERRITORY_CODES = ["AS", "GU", "MP", "PR", "VI"] as const;

export const US_STATE_NAMES: Record<string, string> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
  AS: "American Samoa",
  GU: "Guam",
  MP: "Northern Mariana Islands",
  PR: "Puerto Rico",
  VI: "U.S. Virgin Islands",
};

export const STATE_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: "ALL", label: "All states" },
  ...Object.entries(US_STATE_NAMES)
    .filter(([code]) => !(TERRITORY_CODES as readonly string[]).includes(code))
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([code, name]) => ({ value: code, label: name })),
  {
    value: TERRITORIES_STATE_VALUE,
    label: "U.S. territories (delegates)",
  },
];

// Soft pastel, colorblind-safe sector palette (never red vs. green meaning)
export const SECTOR_PASTEL_PALETTE = [
  "#A9D6E5", // Soft sky
  "#CDB4DB", // Soft lavender
  "#F4C9A8", // Soft apricot
  "#B8DFD8", // Soft seafoam
  "#F7DF9C", // Soft butter
  "#BFC8EA", // Soft periwinkle
  "#E7B8C8", // Soft rose quartz
  "#D4DFB4", // Soft sage
  "#A6CBE3", // Powder blue
  "#DEC3E1", // Pale orchid
  "#F2D0B6", // Warm sand
  "#C2DCE2", // Pale mist
];

export const ETF_NODE_COLOR = "#CBD5E1";

export function buildSectorColorMap(sectors: string[]): Record<string, string> {
  const sorted = [...new Set(sectors.filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );
  const map: Record<string, string> = {};
  sorted.forEach((sector, idx) => {
    map[sector] = SECTOR_PASTEL_PALETTE[idx % SECTOR_PASTEL_PALETTE.length];
  });
  return map;
}

export const LIMITATIONS_LIST: string[] = [
  "Amounts are reported as broad ranges rather than exact dollar values.",
  "Committee assignments reflect current memberships only, not historical committee seats.",
  "The committee-to-sector oversight mapping reflects our team's editorial judgment.",
  "Transaction and filing dates come directly from the upstream dataset and may contain disclosure or transcription discrepancies.",
  "Some tickers lack complete market price or return data.",
  "This dataset is a periodic snapshot, not a live feed of congressional filings.",
];
