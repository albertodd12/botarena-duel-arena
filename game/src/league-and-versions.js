// Round-robin league (8 bots, 28 pairings x 3 seeds = 84 duels, 5,040 bids)
// and the version lab (4 versions vs 3 opponents, identical seed).
import { runSealedBidDuel } from './duel-engine.js';
import { BOTS, TAKTIK_VERSIONS, botById } from './bots.js';
export const LEAGUE_SEEDS = [11, 22, 33];
export function runRoundRobinLeague() {
  const table = new Map(BOTS.map(b => [b.id, { bot: b, w: 0, d: 0, l: 0, pts: 0, score: 0, duels: 0 }]));
  const matrix = {};
  let duels = 0;
  for (let i = 0; i < BOTS.length; i++) for (let j = i + 1; j < BOTS.length; j++) {
    let aWins = 0, bWins = 0;
    for (const seed of LEAGUE_SEEDS) {
      const d = runSealedBidDuel(BOTS[i], BOTS[j], seed); duels++;
      const A = table.get(BOTS[i].id), B = table.get(BOTS[j].id);
      A.score += d.scoreA; B.score += d.scoreB; A.duels++; B.duels++;
      if (d.winner === BOTS[i].id) { A.w++; B.l++; A.pts += 3; aWins++; }
      else if (d.winner === BOTS[j].id) { B.w++; A.l++; B.pts += 3; bWins++; }
      else { A.d++; B.d++; A.pts++; B.pts++; }
    }
    matrix[BOTS[i].id + '|' + BOTS[j].id] = `${aWins}-${bWins}`;
  }
  const rows = [...table.values()].sort((a, b) => b.pts - a.pts || b.score - a.score)
    .map(r => ({ ...r, avg: (r.score / r.duels).toFixed(1) }));
  return { rows, matrix, duels, bids: duels * 60 };
}
export function runVersionComparison(seed = 424242) {
  const opponents = ['sprint', 'marge', 'sniper'].map(botById);
  const cells = TAKTIK_VERSIONS.map(v => opponents.map(opp => runSealedBidDuel(v, opp, seed)));
  const changed = cells.map((row, vi) => row.map((d, oi) => {
    if (vi === 0) return 0;
    const base = cells[0][oi];
    return d.events.filter((e, k) => e.winner !== base.events[k].winner || e.bids.join() !== base.events[k].bids.join()).length;
  }));
  return { versions: TAKTIK_VERSIONS, opponents, cells, changed, seed };
}
