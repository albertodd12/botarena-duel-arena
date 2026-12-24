// Sealed-bid duel engine: 30 orders, capacity 24, cost 3/unit, integer bid
// >3 and <=ceiling, lowest bid wins, tie -> Seat 1, played 2x seats swapped.
export const ORDERS_PER_DUEL = 30, CAPACITY_UNITS = 24, COST_PER_UNIT = 3;
export function seededRng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const CITIES = ['Sued','Nordhafen','Altona','Bremen','Kiel','Luebeck','Rostock','Hannover','Kassel','Erfurt','Jena','Goerlitz','Plauen','Chemnitz','Zwickau','Gera','Weimar','Fulda','Hanau','Mainz','Worms','Speyer','Heidelberg','Freiburg','Tuebingen','Ulm','Augsburg','Passau','Regensburg','Bamberg'];
export function generateOrders(seed) {
  const rng = seededRng(seed * 7919 + 13);
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => {
    const units = 1 + Math.floor(rng() * 4);
    const ceiling = 5 + Math.floor(rng() * 10);
    return { index: i + 1, city: CITIES[i], units, ceiling };
  });
}
export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > COST_PER_UNIT && bid <= order.ceiling && order.units <= capacityLeft;
}
function playSequence(botSeat1, botSeat2, orders, seed, playing) {
  const rng = seededRng(seed * 104729 + playing * 1299709);
  const cap = [CAPACITY_UNITS, CAPACITY_UNITS], profit = [0, 0], wins = [0, 0];
  const events = orders.map((order, i) => {
    const bots = [botSeat1, botSeat2];
    const bids = bots.map((bot, seat) => {
      const ctx = { order, seat: seat + 1, capacityLeft: cap[seat], ordersLeft: ORDERS_PER_DUEL - i, score: profit[seat], oppScore: profit[1 - seat], rng };
      let bid = null; try { bid = bot.bid(ctx); } catch { bid = null; }
      return isValidBid(bid, order, cap[seat]) ? bid : null;
    });
    let winner = -1, reason;
    if (bids[0] === null && bids[1] === null) reason = 'no valid bid — order goes to nobody';
    else if (bids[1] === null) { winner = 0; reason = 'only Seat 1 bid validly'; }
    else if (bids[0] === null) { winner = 1; reason = 'only Seat 2 bid validly'; }
    else if (bids[0] < bids[1]) { winner = 0; reason = `lower bid ${bids[0]} < ${bids[1]}`; }
    else if (bids[1] < bids[0]) { winner = 1; reason = `lower bid ${bids[1]} < ${bids[0]}`; }
    else { winner = 0; reason = `tie at ${bids[0]} — Seat 1 priority`; }
    let gained = 0;
    if (winner >= 0) { gained = (bids[winner] - COST_PER_UNIT) * order.units; cap[winner] -= order.units; profit[winner] += gained; wins[winner]++; }
    return { playing, step: playing * ORDERS_PER_DUEL + i + 1, order, bids, winner, reason, gained,
      capacityAfter: [...cap], profitAfter: [...profit], winsAfter: [...wins] };
  });
  return { events, profit, wins, capacityLeft: cap };
}
export function runSealedBidDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const p1 = playSequence(botA, botB, orders, seed, 0);
  const p2 = playSequence(botB, botA, orders, seed, 1);
  const scoreA = p1.profit[0] + p2.profit[1], scoreB = p1.profit[1] + p2.profit[0];
  const duel = { seed, botA: botA.id, botB: botB.id, orders, events: [...p1.events, ...p2.events],
    scoreA, scoreB, winner: scoreA === scoreB ? null : (scoreA > scoreB ? botA.id : botB.id) };
  duel.logHash = hashDuelLog(duel);
  return duel;
}
export function hashDuelLog(duel) {
  const text = duel.events.map(e => `${e.step}:${e.order.units}/${e.order.ceiling}:${e.bids[0] ?? '-'}v${e.bids[1] ?? '-'}>${e.winner}`).join('|') + `#${duel.seed}:${duel.scoreA}-${duel.scoreB}`;
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) { h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193); h2 = Math.imul(h2 ^ text.charCodeAt(i), 0x85ebca6b); }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'));
}
export function verifyDeterminism(botA, botB, seed) {
  const a = runSealedBidDuel(botA, botB, seed), b = runSealedBidDuel(botA, botB, seed);
  return a.logHash === b.logHash && JSON.stringify(a.events) === JSON.stringify(b.events);
}
