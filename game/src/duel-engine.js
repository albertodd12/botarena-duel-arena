// BotArena duel engine — sealed-bid delivery orders, fully deterministic.
// Rules (exactly as briefed): a duel is 30 delivery orders. Each bot starts
// each playing with 24 capacity units. Fulfilling costs 3 per unit. A bid is
// an integer price per unit, strictly above cost (> 3) and at most the
// order's ceiling. The lowest valid bid wins the order and pays its bid;
// profit = (bid - 3) * units, capacity drops by the order's units. Equal
// bids go to the seat-priority holder (Seat 1, fixed and shown in the UI).
// The same 30 orders are played twice with seats swapped, so each bot holds
// seat priority once. No valid bid -> the order goes to nobody.
export const RULES = {
  ordersPerDuel: 30,
  startCapacity: 24,
  costPerUnit: 3,
  playings: 2,
  seatPriority: 'Seat 1 wins ties',
};

// mulberry32: tiny seeded PRNG. Same seed -> same stream, everywhere.
export function seededRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 orders of a duel, derived only from the seed.
export function generateOrders(seed) {
  const rng = seededRng(seed);
  const orders = [];
  for (let i = 0; i < RULES.ordersPerDuel; i++) {
    const roll = rng();
    const units = roll < 0.4 ? 1 : roll < 0.8 ? 2 : 3; // 1..3 units, ≈54 per duel vs 48 capacity
    // Ceiling per unit 4..11, rarely 3 — a ceiling of 3 leaves no bid above cost.
    const ceiling = rng() < 0.07 ? 3 : 4 + Math.floor(rng() * 8);
    const lane = ['NORD', 'OST', 'SUED', 'WEST', 'Hafen', 'Depot'][Math.floor(rng() * 6)];
    orders.push({ id: i + 1, units, ceiling, lane });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid)
    && bid > RULES.costPerUnit
    && bid <= order.ceiling
    && order.units <= capacityLeft;
}

function bidReason(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return 'pass';
  if (!Number.isInteger(bid)) return 'invalid: not an integer';
  if (bid <= RULES.costPerUnit) return 'invalid: bid must be > cost 3';
  if (bid > order.ceiling) return 'invalid: bid above ceiling';
  if (order.units > capacityLeft) return 'invalid: not enough capacity';
  return 'valid';
}

// One playing of the 30 orders. seat1Bot holds tie priority this playing.
export function playSequence(orders, seat1Bot, seat2Bot, seed) {
  const state = new Map([
    [seat1Bot.id, { bot: seat1Bot, seat: 1, capacity: RULES.startCapacity, score: 0, won: 0 }],
    [seat2Bot.id, { bot: seat2Bot, seat: 2, capacity: RULES.startCapacity, score: 0, won: 0 }],
  ]);
  const events = [];
  const history = [];
  orders.forEach((order, index) => {
    const bids = {};
    for (const side of state.values()) {
      const ctx = {
        order,
        capacityLeft: side.capacity,
        ordersLeft: orders.length - index,
        seat: side.seat,
        history: history.slice(),
        rng: seededRng(seed * 100003 + index * 131 + side.seat * 17),
      };
      let bid = null;
      try { bid = side.bot.bid(ctx); } catch { bid = null; }
      bids[side.bot.id] = {
        bid: bid ?? null,
        reason: bidReason(bid, order, side.capacity),
        valid: isValidBid(bid, order, side.capacity),
      };
    }
    const [a, b] = [...state.values()];
    const ba = bids[a.bot.id];
    const bb = bids[b.bot.id];
    let winner = null;
    let why;
    if (ba.valid && bb.valid) {
      if (ba.bid < bb.bid) { winner = a; why = `${a.bot.name} bid lower (${ba.bid} < ${bb.bid})`; }
      else if (bb.bid < ba.bid) { winner = b; why = `${b.bot.name} bid lower (${bb.bid} < ${ba.bid})`; }
      else { winner = a; why = `tie at ${ba.bid} — Seat 1 priority (${a.bot.name})`; }
    } else if (ba.valid) { winner = a; why = `only valid bid (${b.bot.name}: ${bb.reason})`; }
    else if (bb.valid) { winner = b; why = `only valid bid (${a.bot.name}: ${ba.reason})`; }
    else why = `no valid bid — order unfilled (${a.bot.name}: ${ba.reason}; ${b.bot.name}: ${bb.reason})`;
    let profit = 0;
    if (winner) {
      profit = (bids[winner.bot.id].bid - RULES.costPerUnit) * order.units;
      winner.capacity -= order.units;
      winner.score += profit;
      winner.won += 1;
    }
    const event = {
      order: order.id, units: order.units, ceiling: order.ceiling, lane: order.lane,
      bids: { [a.bot.id]: ba.bid, [b.bot.id]: bb.bid },
      winner: winner ? winner.bot.id : null, profit, why,
      capacityAfter: { [a.bot.id]: a.capacity, [b.bot.id]: b.capacity },
      scoreAfter: { [a.bot.id]: a.score, [b.bot.id]: b.score },
    };
    events.push(event);
    history.push(event);
  });
  return { events, final: [...state.values()].map((s) => ({
    botId: s.bot.id, seat: s.seat, score: s.score, capacityLeft: s.capacity, ordersWon: s.won,
  })) };
}

// A full duel: same orders twice, seats swapped. Total score decides.
export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const playing1 = playSequence(orders, botA, botB, seed);
  const playing2 = playSequence(orders, botB, botA, seed);
  const totals = {};
  for (const p of [playing1, playing2]) {
    for (const f of p.final) totals[f.botId] = (totals[f.botId] ?? 0) + f.score;
  }
  const winner = totals[botA.id] === totals[botB.id] ? null
    : totals[botA.id] > totals[botB.id] ? botA.id : botB.id;
  const log = {
    game: 'BotArena', version: 1, seed,
    rules: { ...RULES },
    bots: [botA.id, botB.id],
    orders,
    playings: [playing1, playing2],
    totals, winner,
  };
  log.hash = hashDuelLog(log);
  return log;
}

// Canonical JSON (stable key order) so the hash is reproducible anywhere.
export function canonicalLogJson(log) {
  const { hash, ...rest } = log;
  const sort = (v) => Array.isArray(v) ? v.map(sort)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])]))
      : v;
  return JSON.stringify(sort(rest));
}

// cyrb53 pair -> 16 hex chars. Deterministic, dependency-free log hash.
export function hashDuelLog(log) {
  const text = canonicalLogJson(log);
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

// Round-robin over all bots: W/D/L, 3/1/0 points, average duel score.
export function runRoundRobin(bots, baseSeed) {
  const table = new Map(bots.map((b) => [b.id, {
    botId: b.id, name: b.name, played: 0, won: 0, drawn: 0, lost: 0,
    points: 0, scoreSum: 0, avgScore: 0,
  }]));
  const duels = [];
  let n = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const log = runDuel(bots[i], bots[j], baseSeed + n * 7919);
      n++;
      duels.push(log);
      const ra = table.get(bots[i].id);
      const rb = table.get(bots[j].id);
      ra.played++; rb.played++;
      ra.scoreSum += log.totals[bots[i].id];
      rb.scoreSum += log.totals[bots[j].id];
      if (log.winner === bots[i].id) { ra.won++; rb.lost++; ra.points += 3; }
      else if (log.winner === bots[j].id) { rb.won++; ra.lost++; rb.points += 3; }
      else { ra.drawn++; rb.drawn++; ra.points += 1; rb.points += 1; }
    }
  }
  for (const row of table.values()) row.avgScore = row.scoreSum / row.played;
  const rows = [...table.values()].sort((x, y) =>
    y.points - x.points || y.avgScore - x.avgScore || x.name.localeCompare(y.name));
  return { rows, duels };
}
