// Eight deterministic bots. bid(ctx) -> integer >3 and <=ceiling, or null to pass.
// ctx: { order, seat, capacityLeft, ordersLeft, score, oppScore, rng }
const clamp = (v, o) => Math.max(4, Math.min(o.ceiling, Math.round(v)));
const scarcity = c => 1 - c.capacityLeft / 24;
// Capacity guard: late in a playing, only chase attractive orders.
const guard = c => c.capacityLeft <= c.ordersLeft * 0.55 && !(c.order.ceiling >= 11 || c.order.units >= 3);
export const BOTS = [
  { id: 'sprint', name: 'Sprint', version: 'v1.2', color: '#e4572e', tagline: 'Bid 5-6, take almost everything, fill the truck first.',
    bid: c => guard(c) || c.capacityLeft < c.order.units ? null : clamp(5 + (c.order.units > 2 ? 1 : 0), c.order) },
  { id: 'marge', name: 'Marge', version: 'v3.0', color: '#7c4dff', tagline: 'Margin guard: never below 7, walks away from cheap freight.',
    bid: c => guard(c) || c.order.ceiling < 7 ? null : clamp(7 + scarcity(c) * 2, c.order) },
  { id: 'taktik', name: 'Taktik', version: 'v2.5', color: '#0e9594', tagline: 'Scarcity pricing: bid rises as capacity and orders shrink.',
    bid: c => guard(c) ? null : clamp(4.5 + scarcity(c) * 4 + (30 - c.ordersLeft) / 30 * 2, c.order) },
  { id: 'floor4', name: 'Floor4', version: 'v1.0', color: '#f2a007', tagline: 'Always the legal floor: bid 4, win every tie from Seat 1.',
    bid: c => guard(c) ? null : 4 },
  { id: 'sniper', name: 'Sniper', version: 'v2.1', color: '#d7263d', tagline: 'Skips small orders, undercuts hard on 3-4 unit loads.',
    bid: c => c.order.units < 3 ? null : clamp(4 + (c.order.ceiling > 11 ? 1 : 0), c.order) },
  { id: 'banker', name: 'Banker', version: 'v1.4', color: '#1d7874', tagline: 'Profit per unit first: bids ceiling minus a fixed spread.',
    bid: c => guard(c) ? null : clamp(c.order.ceiling - 4, c.order) },
  { id: 'mirror', name: 'Mirror', version: 'v0.9', color: '#4361ee', tagline: 'Copies the ceiling curve: mid bid, tighter when behind.',
    bid: c => guard(c) ? null : clamp(c.order.ceiling * (c.score < c.oppScore ? 0.45 : 0.6), c.order) },
  { id: 'zufall', name: 'Zufall-fix', version: 'v1.1', color: '#8a817c', tagline: 'Seeded random 4..ceiling — same seed, same bids, always.',
    bid: c => guard(c) ? null : 4 + Math.floor(c.rng() * Math.max(1, c.order.ceiling - 3)) },
];
export const botById = id => BOTS.find(b => b.id === id);
// Four Taktik versions for the version lab: same bot, tuned scarcity curves.
export const TAKTIK_VERSIONS = [1.0, 1.5, 2.0, 2.5].map((v, i) => ({
  id: 'taktik-v' + v.toFixed(1), name: 'Taktik', version: 'v' + v.toFixed(1), color: '#0e9594',
  tagline: ['flat 6, no scarcity', 'mild scarcity', 'scarcity + endgame', 'scarcity + endgame + guard'][i],
  bid: c => {
    if (i === 3 && c.order.units >= 3 && c.capacityLeft <= 6) return null;
    return clamp(4.5 + scarcity(c) * i * 1.6 + (i >= 2 ? (30 - c.ordersLeft) / 30 * 2 : 0), c.order);
  },
}));
