// Developer log export/import: JSON duel log with hash re-verification.
import { hashDuelLog, runSealedBidDuel } from './duel-engine.js';
import { botById } from './bots.js';
export function exportDuelLogJson(duel) {
  return JSON.stringify({ app: 'botarena', seed: duel.seed, botA: duel.botA, botB: duel.botB,
    scoreA: duel.scoreA, scoreB: duel.scoreB, logHash: duel.logHash,
    events: duel.events.map(e => ({ step: e.step, units: e.order.units, ceiling: e.order.ceiling, bids: e.bids, winner: e.winner, reason: e.reason })) }, null, 1);
}
export function importAndVerifyDuelLog(json) {
  const data = JSON.parse(json);
  const rerun = runSealedBidDuel(botById(data.botA), botById(data.botB), data.seed);
  return { ok: rerun.logHash === data.logHash && hashDuelLog(rerun) === data.logHash, expected: data.logHash, actual: rerun.logHash, duel: rerun };
}
export const BOT_INTERFACE_DOC = `bot = { id, name, version, color, tagline, bid(ctx) }
ctx = { order:{units,ceiling}, seat, capacityLeft,
        ordersLeft, score, oppScore, rng }
return integer bid > 3 and <= ceiling, or null to pass.
rng is seeded: same seed -> same bids -> same log hash.`;
