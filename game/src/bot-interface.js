// Developer interface: how to write a BotArena bot, and how duel logs
// leave and re-enter the arena as JSON. Everything here is pure and
// offline; export/import round-trips byte-identically for the same log.
import { hashDuelLog, canonicalLogJson } from './duel-engine.js';

// A bot is a plain object. Only bid(ctx) is called by the engine.
//
//   export const myBot = {
//     id: 'my-bot', name: 'MyBot', version: '1.0', color: '#39c2ff',
//     doctrine: 'One line: how it bids.',
//     bid(ctx) { return 5; }        // integer > 3 and <= ctx.order.ceiling,
//   };                              // or null to pass this order.
//
// ctx = {
//   order:        { id, units, ceiling, lane },  // the order on the block
//   capacityLeft: number,   // your remaining capacity (starts at 24)
//   ordersLeft:   number,   // orders remaining incl. this one (30..1)
//   seat:         1 | 2,    // Seat 1 wins ties this playing
//   history:      event[],  // every resolved order so far this playing
//   rng:          () => [0,1), // seeded — never use Math.random in a bot
// }
// An invalid bid (non-integer, <= 3, above ceiling, over capacity) is
// recorded in the log with its reason and treated as a pass.
export const BOT_INTERFACE_DOC = [
  'bid(ctx) -> integer | null',
  'ctx.order {id, units, ceiling, lane}',
  'ctx.capacityLeft (start 24) · ctx.ordersLeft (30..1)',
  'ctx.seat 1|2 (Seat 1 wins ties) · ctx.history[]',
  'ctx.rng() seeded — Math.random is banned in bots',
  'valid bid: integer, > cost 3, <= ceiling, units <= capacity',
].join('\n');

export function validateBot(bot) {
  const problems = [];
  if (!bot || typeof bot !== 'object') return ['bot must be an object'];
  if (!bot.id) problems.push('missing id');
  if (!bot.name) problems.push('missing name');
  if (typeof bot.bid !== 'function') problems.push('missing bid(ctx) function');
  return problems;
}

// Export: canonical JSON of the full duel log, hash included.
export function exportDuelLogJson(log) {
  return JSON.stringify({ ...JSON.parse(canonicalLogJson(log)), hash: log.hash }, null, 2);
}

// Import: parse an exported log and verify its hash before trusting it.
export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.game !== 'BotArena') throw new Error('not a BotArena duel log');
  const recomputed = hashDuelLog(log);
  if (recomputed !== log.hash) {
    throw new Error(`log hash mismatch: file ${log.hash}, recomputed ${recomputed}`);
  }
  return log;
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `botarena-duel-seed${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
