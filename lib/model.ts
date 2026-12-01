// The launch desk's model: one sealed snapshot in, one ranked board out.
//
// WHAT IT CLAIMS
// A protocol's "launch" is the token it may issue one day. The board asks a narrow, answerable
// question: if this protocol's record stayed as it is, what would its launch look like next to the
// protocols that already trade? It is an estimate of scale, never a price and never a forecast that
// a token appears.
//
// THE FORMULA (every input is a snapshot field or a statistic of the snapshot itself)
//
//   implied = tvl_usd
//           x peer_multiple      median mcap_usd / tvl_usd of comparable token-bearing protocols
//           x growth_adjust      1 + clamp(change_7d, -50, 100)/100 x 0.40
//           x age_adjust         0.85 + min(age_days, 1460)/1460 x 0.30   (unknown age: 1.00)
//           x chain_tilt         this chain's median multiple / the whole market's, clamped 0.80-1.25
//
// comparables are taken in tiers, so every row can say where its multiple came from:
//   1. same category, TVL within 0.25x-4x of the protocol's   (at least 3 peers)
//   2. same category, any TVL                                 (at least 3 peers)
//   3. every token-bearing protocol in the snapshot            (the market-wide median)
// A thin category's median is shrunk toward the market median, so three odd peers cannot set the
// price of a whole sector: effective = (n x median + 2 x market_median) / (n + 2). A row whose own
// category has no traded protocol at all takes the market median and says so. Each row records the
// tier, the peer count and the peer names, so the dashboard can show its work.
//
// WHAT IS EXCLUDED, AND WHY
// A protocol records a token when mcap_usd, gecko_id or symbol is set. Those rows are set aside
// with the market's own numbers: a traded token has a fact, not a model. Wrapped, staked and
// bridged products of a traded token are not a protocol still waiting on a launch, so the board
// refuses to rank them even when they record no token; the watchlist rule in the snapshot README
// is reproduced here (version markers, CEX, and the exclusion categories) plus a guard on the
// name. No protocol name is special-cased anywhere in the scoring.

/** One protocol as the sealed snapshot carries it: exactly these ten fields. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  age_floor: number;
  age_range: number;
  age_days: number;
  peer_band_low: number;
  peer_band_high: number;
  min_peers: number;
  prior_peers: number;
  multiple_floor: number;
  multiple_cap: number;
  chain_min_peers: number;
  chain_tilt_floor: number;
  chain_tilt_cap: number;
  early_rows: number;
  live_rows: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.4,
  growth_floor: -50,
  growth_cap: 100,
  age_floor: 0.85,
  age_range: 0.3,
  age_days: 1460,
  peer_band_low: 0.25,
  peer_band_high: 4,
  min_peers: 3,
  prior_peers: 2,
  multiple_floor: 0.05,
  multiple_cap: 12,
  chain_min_peers: 6,
  chain_tilt_floor: 0.8,
  chain_tilt_cap: 1.25,
  early_rows: 160,
  live_rows: 24,
};

/** The model's version label, named on the page. */
export const MODEL_VERSION = 'desk-1';

/** One comparable: the peer's name, its multiple, and its size, for the detail view. */
export interface Peer {
  name: string;
  multiple: number;
  tvl_usd: number;
  mcap_usd: number;
}

/** How a row's peer multiple was found: the tier, the peers, and the median. */
export interface PeerBasis {
  tier: 1 | 2 | 3;
  label: string;
  peers: Peer[];
  median: number;
  multiple: number;
  count: number;
}

/** One farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chain: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  listed_at: string | null;
  on_watchlist: boolean;
  token_status: 'no token on record';
  implied_value_usd: number;
  reasoning: string;
  model: {
    peer_multiple: number;
    peer_count: number;
    peer_tier: number;
    peer_label: string;
    peers: Peer[];
    growth_pct: number;
    growth_adjust: number;
    age_adjust: number;
    chain_tilt: number;
    chain_peers: number;
  };
  farm_steps: string[];
}

/** One row's compact form for the page, which recomputes the arithmetic it shows. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chain: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  listed_at: string | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  reasoning: string;
  peer_multiple: number;
  peer_count: number;
  growth_adjust: number;
  age_adjust: number;
  chain_tilt: number;
  peers: Peer[];
  farm_steps: string[];
}

/** A protocol whose token already trades: the market's own number, never a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  multiple: number | null;
}

/** Everything the page renders. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  market_median: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is one this model cannot score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** Median of a non-empty list. */
function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Whole days between the snapshot date and the day tracking began; null when either is missing. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version marker: a name ending in a space and a release number is a pool, not a protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A wrapped, staked or bridged product is not waiting on a launch of its own. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** An exchange's own product. */
const EXCHANGE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
/** Categories the watchlist rule leaves out, because the row is a derivative of a traded token. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Whether the snapshot records a token for the protocol. */
export function hasToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
}

/** Whether a protocol is a wrapped, staked or bridged product of one whose token trades. */
export function isDerivative(p: SnapshotProtocol): boolean {
  return (
    p.category === 'CEX' ||
    EXCLUDED_CATEGORIES.has(p.category ?? '') ||
    VERSIONED.test(p.name) ||
    WRAPPED_WORD.test(p.name) ||
    EXCHANGE.test(p.name)
  );
}

/** Whether the board may rank it: no token on record, and not a derivative of a traded one. */
export function isRankable(p: SnapshotProtocol): boolean {
  return !hasToken(p) && !isDerivative(p);
}

/** mcap / TVL for a token-bearing protocol, or null when it has no market cap to compare. */
function multipleOf(p: SnapshotProtocol): number | null {
  if (p.mcap_usd === null || p.tvl_usd <= 0) return null;
  return p.mcap_usd / p.tvl_usd;
}

/** A protocol's primary chain: the first one DefiLlama names. */
export function primaryChain(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'unknown';
}

/** The comparables for one protocol, in the tiers the header describes, shrunk toward the market. */
export function peerBasis(p: SnapshotProtocol, protocols: SnapshotProtocol[], model: ModelConstants, market: number): PeerBasis {
  const tokenRows = protocols.filter((q) => q.slug !== p.slug && multipleOf(q) !== null);
  const rawMedian = (rows: SnapshotProtocol[]): number => clamp(median(rows.map((q) => multipleOf(q)!)), model.multiple_floor, model.multiple_cap);
  const asPeers = (rows: SnapshotProtocol[]): Peer[] =>
    rows
      .slice()
      .sort((a, b) => Math.abs(a.tvl_usd - p.tvl_usd) - Math.abs(b.tvl_usd - p.tvl_usd))
      .slice(0, 5)
      .map((q) => ({ name: q.name, multiple: round4(multipleOf(q)!), tvl_usd: q.tvl_usd, mcap_usd: q.mcap_usd ?? 0 }));

  const category = tokenRows.filter((q) => q.category === p.category);
  const inBand = (q: SnapshotProtocol): boolean =>
    q.tvl_usd >= p.tvl_usd * model.peer_band_low && q.tvl_usd <= p.tvl_usd * model.peer_band_high;

  const tiers: Array<{ tier: 1 | 2 | 3; label: string; rows: SnapshotProtocol[]; need: number }> = [
    { tier: 1, label: 'same category, similar size', rows: category.filter(inBand), need: model.min_peers },
    { tier: 2, label: 'same category, any size', rows: category, need: model.min_peers },
    { tier: 3, label: 'whole market median', rows: tokenRows, need: 1 },
  ];
  for (const t of tiers) {
    if (t.rows.length >= t.need) {
      const raw = rawMedian(t.rows);
      const effective = t.tier === 3 ? raw : (t.rows.length * raw + model.prior_peers * market) / (t.rows.length + model.prior_peers);
      return {
        tier: t.tier,
        label: t.label,
        peers: asPeers(t.rows),
        median: round4(raw),
        multiple: round4(clamp(effective, model.multiple_floor, model.multiple_cap)),
        count: t.rows.length,
      };
    }
  }
  const raw = rawMedian(tokenRows);
  return { tier: 3, label: 'whole market median', peers: asPeers(tokenRows), median: round4(raw), multiple: round4(raw), count: tokenRows.length };
}

/** How far a chain's token-bearing protocols trade above the whole market, clamped; 1 for thin chains. */
export function chainTilt(chain: string, protocols: SnapshotProtocol[], marketMedian: number, model: ModelConstants): { tilt: number; peers: number } {
  const rows = protocols.filter((q) => multipleOf(q) !== null && q.chains.includes(chain));
  if (rows.length < model.chain_min_peers || marketMedian <= 0) return { tilt: 1, peers: rows.length };
  const ratio = median(rows.map((q) => multipleOf(q)!)) / marketMedian;
  return { tilt: round4(clamp(ratio, model.chain_tilt_floor, model.chain_tilt_cap)), peers: rows.length };
}

/** The market-wide median multiple of token-bearing protocols: the board's anchor. */
export function marketMedian(protocols: SnapshotProtocol[], model: ModelConstants): number {
  const rows = protocols.map(multipleOf).filter((m): m is number => m !== null);
  if (rows.length === 0) return 1;
  return round4(clamp(median(rows), model.multiple_floor, model.multiple_cap));
}

/** A compact dollar figure for a row's sentence, e.g. "$1.09B", "$412M". */
function money(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

/** One row's sentence: every factor it was multiplied by, and the peers behind the biggest one. */
function reasoningFor(
  p: SnapshotProtocol,
  implied: number,
  basis: PeerBasis,
  growthPct: number,
  growthAdjust: number,
  ageAdjust: number,
  age: number | null,
  tilt: number,
  chain: string,
): string {
  const peerNames = basis.peers.slice(0, 3).map((q) => q.name).join(', ');
  const ageNote = age === null ? 'age unknown, neutral' : `${(age / 365).toFixed(1)}y listed`;
  return (
    `${money(p.tvl_usd)} TVL x ${basis.multiple.toFixed(2)}x launch multiple ` +
    `(${basis.label}, ${basis.count} peer${basis.count === 1 ? '' : 's'} at a ${basis.median.toFixed(2)}x median` +
    (basis.tier === 3 ? '' : ` shrunk toward the market median, prior weight ${MODEL.prior_peers}`) +
    `: ${peerNames}) ` +
    `x ${growthAdjust.toFixed(2)} growth (${growthPct >= 0 ? '+' : ''}${growthPct.toFixed(1)}% 7d, weight ${MODEL.growth_weight}) ` +
    `x ${ageAdjust.toFixed(2)} age (${ageNote}) ` +
    `x ${tilt.toFixed(2)} ${chain} tilt = ${money(implied)}. ` +
    `Not a forecast: the snapshot records no token for ${p.name}, and a launch is not promised.`
  );
}

/** A step as one string, kept inside the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Check the protocol's own page before you deposit.`;
  return s;
}

/** How much capital one position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols need a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Gas and bridging notes for the chains the snapshot names most. */
function chainNote(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 'Ethereum mainnet gas, so batch the approval and the deposit in one transaction';
  if (c === 'solana') return 'a Solana fee of a few cents, with no approval step';
  if (c === 'base' || c === 'arbitrum' || c === 'optimism' || c === 'linea' || c === 'scroll' || c === 'sonic') return `${chain} gas, a few cents per transaction`;
  if (c === 'bitcoin') return 'the chain\u2019s own fee market, checked before you broadcast';
  if (c === 'tron') return 'Tron energy, rented or burned for the transaction';
  return `${chain} gas at its current fee`;
}

/** The category's concrete action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the vault shares.`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC on ${name} at ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of a stable pair to ${name}'s deepest pool on ${chain} and keep the LP position open.`;
  if (c.includes('bridge') || c.includes('cross chain')) return `Move $${capital} of USDC across to ${chain} through ${name} and use the funds in its app.`;
  if (c.includes('restak') || c.includes('staking')) return `Stake $${capital} of ${chain}'s staking asset through ${name} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one position on ${name}'s deepest market.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it.`;
  if (c.includes('rwa')) return `Buy $${capital} of ${name}'s yield asset on ${chain} and hold it in the same wallet.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('chain')) return `Bridge $${capital} of USDC onto ${name} and use one app built on it.`;
  if (c.includes('payment')) return `Route $${capital} of a payment through ${name} on ${chain} and keep the receipt.`;
  if (c.includes('governance')) return `Deposit $${capital} into ${name}'s incentive program on ${chain} and vote once.`;
  if (c.includes('index')) return `Mint $${capital} of ${name}'s index on ${chain} and hold the basket.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A protocol's farm plan: six concrete steps, each with a cost and a time, from its own record. */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = primaryChain(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Create a fresh wallet for this one position and fund it with ${capital >= 100 ? '$' + capital : 'about $' + capital} of USDC plus gas, keeping the seed phrase offline until you claim.`,
      cost: `$${capital} of capital and ${chainNote(chain).split(',')[0]}`,
      time: '10 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 9 : 5} of fees`,
      time: '15 minutes to set up',
    },
    {
      text: `Do one more qualifying action each week on ${p.name} itself, such as a swap, a borrow, a deposit or a governance vote, so the wallet shows activity in more than one week.`,
      cost: `about $3 a week on ${chain}`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the $${capital} position open for at least ${hold} days and screenshot each position page on the day you open it and the day you close it.`,
      cost: `the $${capital} stays at work, not spent`,
      time: `${hold} days`,
    },
    {
      text: `Check ${p.name}'s official docs, status page and governance forum once a week for a token announcement, a points program or a claim window, and write down the date of each check.`,
      cost: 'no fee, and never pay to claim',
      time: '10 minutes a week',
    },
    {
      text: `Keep a farm log with the wallet address, every transaction hash, the ${chain} block dates and the position size, so the position can be repeated or unwound exactly.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The protocols the board ranks, strongest implied value first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const market = marketMedian(snapshot.protocols, model);
  const chosen = new Map<string, SnapshotProtocol>();

  // The watchlist is the floor: every slug it names is a row, whatever the model thinks of it.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined && isRankable(p)) chosen.set(slug, p);
  }
  // The early desk: pre-token protocols below the watchlist floor, by TVL, capped.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, model.early_rows);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const basis = peerBasis(p, snapshot.protocols, model, market);
    const growthPct = clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap);
    // Every factor is rounded before it is multiplied, and the page multiplies the same rounded
    // factors in the same order: the recomputation in the detail panel matches the board exactly.
    const growthAdjust = round4(1 + (growthPct / 100) * model.growth_weight);
    const ageAdjust = age === null ? 1 : round4(model.age_floor + (Math.min(age, model.age_days) / model.age_days) * model.age_range);
    const chain = primaryChain(p);
    const { tilt, peers: chainPeers } = chainTilt(chain, snapshot.protocols, market, model);
    const implied = Math.max(1, Math.min(100_000_000_000_000, Math.round(p.tvl_usd * basis.multiple * growthAdjust * ageAdjust * tilt)));
    return { p, age, basis, growthPct, growthAdjust, ageAdjust, tilt, chain, chainPeers, implied };
  });

  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chain: s.chain,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    age_days: s.age,
    listed_at: s.p.listed_at,
    on_watchlist: snapshot.watchlist.includes(s.p.slug),
    token_status: 'no token on record',
    implied_value_usd: s.implied,
    reasoning: reasoningFor(s.p, s.implied, s.basis, s.growthPct, s.growthAdjust, s.ageAdjust, s.age, s.tilt, s.chain),
    model: {
      peer_multiple: s.basis.multiple,
      peer_count: s.basis.count,
      peer_tier: s.basis.tier,
      peer_label: s.basis.label,
      peers: s.basis.peers,
      growth_pct: round4(s.growthPct),
      growth_adjust: s.growthAdjust,
      age_adjust: s.ageAdjust,
      chain_tilt: s.tilt,
      chain_peers: s.chainPeers,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** The traded protocols, by market cap, for the page's "already trading" view. */
export function liveRows(snapshot: Snapshot, model: ModelConstants = MODEL): LiveRow[] {
  return snapshot.protocols
    .filter((p) => hasToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, model.live_rows)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      multiple: multipleOf(p) === null ? null : round4(multipleOf(p)!),
    }));
}

/** One board row's compact form for the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chain: row.chain,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    age_days: row.age_days,
    listed_at: row.listed_at,
    on_watchlist: row.on_watchlist,
    implied_value_usd: row.implied_value_usd,
    reasoning: row.reasoning,
    peer_multiple: row.model.peer_multiple,
    peer_count: row.model.peer_count,
    growth_adjust: row.model.growth_adjust,
    age_adjust: row.model.age_adjust,
    chain_tilt: row.model.chain_tilt,
    peers: row.model.peers,
    farm_steps: row.farm_steps,
  };
}

/** Everything the page needs, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot, model);
  const early = board.filter((r) => !r.on_watchlist).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    market_median: marketMedian(snapshot.protocols, model),
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate takes, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board holds ${board.length} rows, and the gate wants at least 100`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the page's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
