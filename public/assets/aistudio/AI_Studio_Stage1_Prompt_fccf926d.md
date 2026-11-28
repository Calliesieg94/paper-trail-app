# Google AI Studio: Stage 1 prompt

**Before pasting:** replace `YOUR-GITHUB-USERNAME` in the first section with your GitHub username (the repository name `congress-trading-data` should match the one you created). Paste everything below the line into Google AI Studio → **Build**.

---

Build a React + TypeScript web app called **Congressional Trading Network**: a research tool for journalists investigating stock trades disclosed by members of the U.S. Congress. This is Stage 1 (the core). Later prompts will add more features, so keep the code organized in separate components and leave the extra tabs as placeholders.

## Purpose and rules
- Question the app answers: "Which connections between members of Congress and companies are worth a closer look, and why?"
- Keep FACTS (disclosed trades) visually separate from FLAGS (our analytical signals).
- Never imply a trade proves misconduct or inside information. Show this footer on every page: "Flags point to disclosures worth a closer look. A disclosed trade, its timing or its return does not prove illegal trading or access to private information. Amounts are reported ranges, not exact values. Source: House Clerk and Senate eFD filings via the Congressional Stock Trades dataset (Hugging Face)."
- Show missing values as "Not disclosed", never 0 or blank. Show amounts as ranges ("$1,001–$15,000"), never single numbers.
- Do not call any AI model or write any text with AI. All text comes from the data or fixed templates.

## Data: load JSON from GitHub (do not use mock data)
Base URL constant at the top of a `config.ts` file:
`const DATA_BASE_URL = "https://raw.githubusercontent.com/YOUR-GITHUB-USERNAME/congress-trading-data/main/";`

On startup, fetch `manifest.json` first. Then fetch in parallel: `members.json`, `companies.json`, `edges.json`, `coverage.json`, and every file in `manifest.flagFiles`. Show a loading screen with progress. Fetch trade files (`manifest.tradeFiles`, named `trades_YYYY.json`) **only when needed** (opening a member or company panel, or a Lead Card), one year at a time, and cache them in memory. If a fetch fails, show a clear error message with a Retry button.

Data formats (all files are JSON arrays unless noted):
- **manifest.json** (object): `{generatedAtUtc, dataAsOf, tradeFiles: string[], flagFiles: string[], files: string[]}`
- **members.json**: `{memberId, name, party ("Democrat"|"Republican"|"Independent"|other|"Unknown"), state (2-letter code), district (number|null), chamber ("House"|"Senate"), inOffice (bool), committees (string[]), trades, medianDaysToFile, lateShare (0–1), flagCount, lastTrade}`
- **companies.json**: `{ticker, companyName, assetClass ("Stock"|"ETF"), sector, industry, trades, members}`
- **edges.json**: one row per member, company and year: `{memberId, ticker, year, trades, purchases, sales, owners (string[] of "Self"|"Joint"|"Spouse"|"Dependent child"|"Not indicated"), firstTrade, lastTrade, flagTypes (string[]), direction ("Bought"|"Sold"|"Both")}`
- **flags_YYYY.json**: `{flagId, flagType ("LateFiling"|"LargeTrade"|"ClusteredTrade"|"CommitteeOverlap"), memberId, ticker, eventIds (string[]), date, reason (plain-English sentence), committee (string|null)}`
- **trades_YYYY.json**: `{eventId, memberId, ticker, assetDescription, assetClass ("Stock"|"ETF"|"Option"|"Other"|"Ticker not matched"), inNetwork (bool), ownerLabel, actionLabel ("Purchase"|"Sale"|"Sale (partial)"|"Exchange"|"Unmarked"), transactionDate, filingDate, daysToFile, dateIssue (bool), amountLow, amountHigh, stockReturn, spyReturn, excessReturn, timingScore, flagTypes (string[]), version, sourceUrl}`
- **coverage.json** (object): `{snapshotRevision, downloadedAtUtc, dataAsOf, scope, tradeEventsDownloaded, tradesInScope, tradesInNetwork, exclusions: [{stage, reason, records}], tradesWithDateIssues, tradesWithReturns, unmatchedMembers: [{memberId, displayName}], unmatchedTickers: string[], membersInScope, flagCounts: {type: count}, settings: object}`

Dates are "YYYY-MM-DD" strings. Join files on `memberId` and `ticker`.

## Layout (top to bottom)
1. **Header:** app name; tabs "Network" (active), "Worth a Look", "Late-Filer Leaderboard" (placeholder: "Coming in Stage 2"), "Weekly Digest" (placeholder), "Watchlist" (placeholder), "Data & Methods"; a search box; "Data as of {dataAsOf}".
2. **Left sidebar: filters**, which update the graph and lists live:
   - State: dropdown with "All states", all 50 states, District of Columbia, and "U.S. territories (delegates)" (AS, GU, MP, PR, VI). Use full state names; data uses 2-letter codes.
   - Chamber: Both / House / Senate
   - Party: All / Democrat / Republican / Independent
   - Year range: two dropdowns, from the smallest to the largest `year` in edges.json
   - Sector: "All sectors" plus every sector in companies.json, plus "ETF / no sector"
   - Whose trade: checkboxes for Self, Joint, Spouse, Dependent child, Not indicated (an edge shows if any of its owners is checked)
   - Flag type: checkboxes for the four flags, plus a "Flagged connections only" toggle
   - Stocks only (hide ETFs) toggle
   - A "Reset filters" button
3. **Center: network graph** (use `react-force-graph-2d`):
   - Build the graph by summing edges.json rows over the selected year range for each member–ticker pair.
   - Member nodes = circles colored by party (Democrat #8FB3F0, Republican #F0A89A, Independent/other #D1D5DB), labeled with the member's name.
   - Company nodes = rounded squares colored by sector (soft pastel palette, one color per sector; ETFs gray), sized by number of connected members, labeled with the ticker.
   - Edges: width = number of trades (scaled, 1–8 px); color = teal #2A9D8F if only purchases, purple #8E6CC9 if only sales, gray #9CA3AF if both. If the pair has a CommitteeOverlap flag, draw a wide soft gold glow (#F2C14E at 45% opacity) under the line.
   - Performance: if more than 1,500 edges match the filters, draw only the 1,500 with the most trades and show a notice: "Showing the 1,500 busiest connections. Narrow the filters to see more."
   - Hover shows a tooltip (name or company, trade counts, flags). Click a node to open its side panel and highlight its connections. Zoom, pan and drag work.
   - A legend under the graph explains every color, shape and the gold glow.
4. **Right: side panel** (closed until a node is clicked):
   - **Member panel:** name, party, state (and district), chamber, in office or former, current committees, and stat tiles for trades, median days to file, % filed late, and number of flags. Then a list of that member's **Lead Cards** (below), then a sortable trade table (date, ticker, action, owner, amount range, days to file, "View filing" link to sourceUrl). Load the needed `trades_YYYY.json` files for the selected years.
   - **Company panel:** company name, ticker, sector, industry; the members who traded it (sorted by trade count, each clickable); its Lead Cards; its trade table.
5. **Footer:** the disclaimer above.

## Search ("Who in Congress traded this?")
The header search matches company names, tickers and member names as the user types (show up to 8 suggestions). Choosing one centers and zooms the graph on that node, highlights its connections, and opens its panel.

## Lead Cards
A Lead Card is a template-built summary of one flag. No AI-written text. Fields:
- Header label "LEAD CARD" and a Copy button that copies the card as plain text.
- Line 1: **{member name} ({party initial}-{state})**, plus the committee name if flagType is CommitteeOverlap.
- Line 2: Reported **{action} {amount range}** of **{companyName} ({ticker})** on **{transaction date}**.
- Line 3: Filed **{daysToFile} days later** (deadline is 45) · Owner: **{ownerLabel}**.
- The flag's `reason` sentence.
- Colored chips for each flag type: Committee–sector overlap (#F7DC97), Late filing (#E6DCF7), Large trade (#D7E8F7), Clustered trades (#D5EFE9). Text must be dark enough to read on each chip.
- "View original filing →" link to sourceUrl.
For a flag with several eventIds (clustered trades), show the first trade's details and "+N more trades".

## "Worth a Look" tab
A sortable, filterable table of all flags that match the sidebar filters: date, member, ticker, flag type, reason, and a "Lead Card" button that opens the card in a modal. Paginate at 50 rows. "Export CSV" downloads the filtered rows.

## "Data & Methods" tab
Show coverage.json in readable form: snapshot revision, download date, data as of, scope, a table of exclusions (stage, reason, records), counts of unmatched members and tickers (expandable lists), and flag counts. Then plain-English definitions of each flag:
- **Late filing:** filed more than 45 days after the trade (the STOCK Act deadline).
- **Large trade:** reported range starts at $250,001 or more.
- **Clustered trades:** 3 or more different members bought the same stock within 14 days.
- **Committee–sector overlap:** the member sits on a committee that oversees the company's sector (trades from Jan 3, 2025 onward only, because only current committee assignments are available).
Then a Limitations list: amounts are ranges; committee data is current only; the committee-to-sector map is our team's judgment; filing dates come from the dataset; some tickers lack price data; the data is a snapshot, not live.

## Design
Clean, professional newsroom style. Soft pastel palette on a light gray background (#F6F7FB), white cards with 14 px rounded corners and thin borders (#E3E6EE). Fonts: Inter for text, Space Grotesk for headings (Google Fonts). Text contrast must meet WCAG AA. Never use red vs. green to carry meaning (colorblind-friendly). Responsive: on narrow screens, the filters and side panel stack below the graph. Friendly empty states ("No trades match these filters. Try widening the year range or clearing a filter.").
