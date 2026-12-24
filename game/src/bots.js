// The arena roster: five deterministic bots, five bidding doctrines.
// A bot is { id, name, version, doctrine, color, bid(ctx) } — see
// bot-interface.js for the full contract. bid() returns an integer price
// per unit (> cost 3, <= ceiling) or null to pass. No Math.random anywhere:
// Zufall-fix draws only from ctx.rng, seeded by the duel seed.
const clampBid = (bid, order) => {
  const b = Math.round(bid);
  if (b <= 3 || order.ceiling <= 3) return null;
  return Math.min(b, order.ceiling);
};

// Sprint: wins volume. Bids near cost early, fills capacity fast.
export const sprintBot = {
  id: 'sprint', name: 'Sprint', version: '1.2', color: '#ffb020',
  doctrine: 'Bid 5–6, take almost everything, fill the truck first.',
  bid(ctx) {
    if (ctx.order.units > ctx.capacityLeft) return null;
    return clampBid(ctx.capacityLeft > 8 ? 5 : 6, ctx.order);
  },
};

// Marge: margin first. Only bids where the spread over cost is fat.
export const margeBot = {
  id: 'marge', name: 'Marge', version: '2.0', color: '#ff5d8f',
  doctrine: 'Skip thin orders; bid ceiling − 2 when margin ≥ 4/unit.',
  bid(ctx) {
    if (ctx.order.units > ctx.capacityLeft) return null;
    if (ctx.order.ceiling - 3 < 4) return null;
    return clampBid(ctx.order.ceiling - 2, ctx.order);
  },
};

// Taktik v1: undercuts the opponent's last winning bid by one.
export const taktikV1Bot = {
  id: 'taktik-v1', name: 'Taktik', version: '1.0', color: '#39c2ff',
  doctrine: 'Undercut the last winning bid by 1; open at ceiling − 2.',
  bid(ctx) {
    if (ctx.order.units > ctx.capacityLeft) return null;
    const last = [...ctx.history].reverse().find((e) => e.winner);
    const lastBid = last ? Math.min(...Object.values(last.bids).filter((v) => v !== null)) : null;
    return clampBid(lastBid === null ? ctx.order.ceiling - 2 : lastBid - 1, ctx.order);
  },
};

// Taktik v2: capacity-aware — prices scarcity as orders run out, and
// refuses small orders while capacity is precious. The version-comparison
// screen races v1 against v2 on identical seeds.
export const taktikV2Bot = {
  id: 'taktik-v2', name: 'Taktik', version: '2.0', color: '#2ee6a8',
  doctrine: 'Scarcity pricing: bid rises as capacity/orders shrink; guard big orders.',
  bid(ctx) {
    if (ctx.order.units > ctx.capacityLeft) return null;
    const scarcity = ctx.capacityLeft / Math.max(1, ctx.ordersLeft);
    if (scarcity < 0.45 && ctx.order.units <= 2 && ctx.order.ceiling < 9) return null;
    const target = scarcity > 0.9 ? 5 : scarcity > 0.6 ? 6 : 6;
    return clampBid(Math.min(target, ctx.order.ceiling - 1), ctx.order);
  },
};

// Zufall-fix: seeded pseudo-random bids — same seed, same "random" duel.
export const zufallBot = {
  id: 'zufall', name: 'Zufall-fix', version: '1.0', color: '#b78bff',
  doctrine: 'Seeded random bid in [4, ceiling]; reproducible chaos.',
  bid(ctx) {
    if (ctx.order.units > ctx.capacityLeft) return null;
    if (ctx.order.ceiling <= 3) return null;
    if (ctx.rng() < 0.15) return null;
    return 4 + Math.floor(ctx.rng() * (ctx.order.ceiling - 3));
  },
};

// Kalkül: expected-value threshold per capacity unit.
export const kalkulBot = {
  id: 'kalkul', name: 'Kalkül', version: '1.1', color: '#ff7a45',
  doctrine: 'Bid only if (ceiling − 4) × units beats the capacity shadow price.',
  bid(ctx) {
    if (ctx.order.units > ctx.capacityLeft) return null;
    const shadow = ctx.ordersLeft > 15 ? 6 : ctx.ordersLeft > 7 ? 4 : 2;
    if ((ctx.order.ceiling - 4) * ctx.order.units < shadow) return null;
    return clampBid(Math.max(6, ctx.order.ceiling - 2), ctx.order);
  },
};

export const ROSTER = [sprintBot, margeBot, taktikV2Bot, zufallBot, kalkulBot];
export const VERSION_PAIR = { old: taktikV1Bot, current: taktikV2Bot };
