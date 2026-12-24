// BotArena app: arena live, replay, leaderboard, version lab, developer.
import { BOTS, botById } from './bots.js';
import { runSealedBidDuel, verifyDeterminism } from './duel-engine.js';
import { runRoundRobinLeague, runVersionComparison } from './league-and-versions.js';
import { exportDuelLogJson, importAndVerifyDuelLog, BOT_INTERFACE_DOC } from './log-export-import.js';

const q = new URLSearchParams(location.search);
const state = { screen: q.get('shot') || 'arena', a: 'sprint', b: 'taktik', seed: 424242,
  step: q.get('shot') ? 12 : 0, playing: false, timer: null, replayStep: 12, msg: '' };
const league = runRoundRobinLeague(), versions = runVersionComparison();
const duel = () => runSealedBidDuel(botById(state.a), botById(state.b), state.seed);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stage = document.getElementById('stage');

function header(d) {
  return `<header><div><h1>BOT<span>ARENA</span></h1>
  <div class="hook">8 bots · 84 league duels · 5,040 sealed bids · every bid explained</div>
  <div class="sub">same seed → same log hash · 4 versions head-to-head · played 2×, seats swapped</div></div>
  <div class="seedbox"><small>DUEL SEED</small><b>${state.seed}</b><small>LOG #${d.logHash.slice(0, 12)}</small></div></header>
  <nav>${[['arena', '⚔ Arena live'], ['replay', '↺ Replay'], ['board', '🏆 Leaderboard'], ['versions', '⇄ Version lab'], ['dev', '</> Developer']]
    .map(([k, t]) => `<button data-screen="${k}" class="${state.screen === k || (k === 'board' && state.screen === 'leaderboard') ? 'on' : ''}">${t}</button>`).join('')}</nav>
  <div class="rules"><span><b>30</b> orders</span><span>capacity <b>24</b></span><span>cost <b>3</b>/unit</span>
  <span>bid integer <b>&gt;3 &amp; ≤ ceiling</b></span><span><b>lowest</b> bid wins</span><span>tie → <b>Seat 1</b></span><span>no valid bid → <b>nobody</b></span></div>`;
}
function botCard(bot, seat, ev, side) {
  const profit = ev ? ev.profitAfter[seat] : 0, capLeft = ev ? ev.capacityAfter[seat] : 24, wins = ev ? ev.winsAfter[seat] : 0;
  const bid = ev ? ev.bids[seat] : null;
  return `<div class="card" style="color:${bot.color}"><div class="seat" style="color:#17130c">SEAT ${seat + 1}${seat === 0 ? ' · ★ TIE PRIORITY' : ''} · ${wins} orders won</div>
  <h2 style="color:#17130c">${bot.name} <small style="font-size:18px">${bot.version}</small></h2><div class="tag">${bot.tagline}</div>
  <div class="big" style="color:${bot.color}">${profit}<small> TOTAL PROFIT</small></div>
  <div class="capbar">${Array.from({ length: 24 }, (_, i) => `<i class="${i < 24 - capLeft ? 'used' : ''}"></i>`).join('')}</div>
  <div style="color:#17130c;font-weight:bold">capacity ${24 - capLeft} / 24 units used</div>
  <div style="margin-top:10px;color:#17130c">sealed bid&nbsp; <span class="bidchip">${bid === null ? 'PASS' : bid + ' /unit'}</span></div></div>`;
}
function arenaScreen(d) {
  const ev = d.events[Math.max(0, state.step - 1)] || null;
  const cur = d.events[Math.min(state.step, 59)];
  const seatBots = cur.playing === 0 ? [botById(state.a), botById(state.b)] : [botById(state.b), botById(state.a)];
  const top = league.rows.slice(0, 4);
  return `<div class="duel">${botCard(seatBots[0], 0, ev)}
  <div class="card center"><div class="order">PLAYING ${cur.playing + 1} OF 2 · ORDER ${cur.order.index} OF 30 · STEP ${cur.step}/60</div>
  <div style="font-size:20px;font-weight:bold;margin-top:6px">DELIVERY · ${cur.order.city.toUpperCase()}</div>
  <div class="units">${cur.order.units}<small> units</small></div>
  <div class="ceil">ceiling <b>${cur.order.ceiling}</b> /unit · cost 3 · valid bid 4–${cur.order.ceiling}</div>
  <div class="reason">${ev ? '✓ ' + esc(ev.reason) + (ev.gained ? ` · +${ev.gained} profit` : '') : 'Press play — bids stay sealed until both are in.'}</div>
  <div class="track">${d.events.map((e, i) => `<i class="${i < state.step ? (e.winner === 0 ? 'a' : e.winner === 1 ? 'b' : 'n') : ''} ${i === state.step - 1 ? 'cur' : ''}" title="step ${e.step}"></i>`).join('')}</div>
  <div style="font-size:13px;font-weight:bold;margin-top:5px">60 sealed bids · orange = Seat 1 · teal = Seat 2 · grey = nobody</div></div>
  ${botCard(seatBots[1], 1, ev)}</div>
  <div class="controls"><button id="play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
  <button id="back">◀ Step</button><button id="fwd">Step ▶</button>
  <label>Seat A <select id="selA">${BOTS.map(b => `<option value="${b.id}" ${b.id === state.a ? 'selected' : ''}>${b.name} ${b.version}</option>`).join('')}</select></label>
  <label>Seat B <select id="selB">${BOTS.map(b => `<option value="${b.id}" ${b.id === state.b ? 'selected' : ''}>${b.name} ${b.version}</option>`).join('')}</select></label>
  <label>Seed <input id="seed" type="number" value="${state.seed}"></label><button id="new">New duel</button>
  <b>Final: ${botById(state.a).name} ${d.scoreA} — ${d.scoreB} ${botById(state.b).name}</b></div>
  <div class="strip">
   <div class="panel"><h3>🏆 LEAGUE TOP 4 · 84 DUELS</h3>${top.map((r, i) => `<div class="row"><span>${i + 1}. ${r.bot.name}</span><b>${r.pts} pts · ${r.w}W/${r.d}D/${r.l}L</b></div>`).join('')}</div>
   <div class="panel"><h3>↺ REPLAY PROOF · DETERMINISTIC</h3><div class="hash">seed ${d.seed}<br>#${d.logHash}</div><div>re-run verified: ${verifyDeterminism(botById(state.a), botById(state.b), state.seed) ? '✓ identical log' : '✗'}</div></div>
   <div class="panel"><h3>⇄ VERSION LAB · SAME SEED</h3>${versions.versions.map((v, i) => `<div class="row"><span>Taktik ${v.version}</span><b>${versions.cells[i].reduce((s, c) => s + c.scoreA, 0)} pts</b></div>`).join('')}</div>
   <div class="panel"><h3>&lt;/&gt; DEVELOPER API</h3><div style="font-family:monospace;font-size:15px">bid(ctx) → int &gt;3, ≤ceiling<br>export / import JSON log<br>hash re-verified on import ✓</div></div>
  </div>`;
}
function replayScreen(d) {
  const ev = d.events[state.replayStep - 1];
  const rows = d.events.slice(Math.max(0, state.replayStep - 4), state.replayStep + 4);
  return `<div class="split"><div><div style="font-weight:bold;letter-spacing:2px">REPLAY · SAME SEED → SAME LOG</div>
  <div class="giant">seed ${d.seed}</div><div class="giant" style="font-size:40px">#${d.logHash}</div>
  <div class="reason">Step ${ev.step}/60 · ${ev.order.city} · ${ev.order.units} units · ceiling ${ev.order.ceiling}<br>
  bids ${ev.bids[0] ?? 'PASS'} vs ${ev.bids[1] ?? 'PASS'} → ${esc(ev.reason)}${ev.gained ? ` · +${ev.gained}` : ''}</div>
  <div class="timeline">${d.events.map((e, i) => `<i data-step="${i + 1}" class="${e.winner === 0 ? 'a' : e.winner === 1 ? 'b' : 'n'} ${i + 1 === state.replayStep ? 'sel' : ''}"></i>`).join('')}</div>
  <div class="controls"><button id="rback">◀ Prev order</button><button id="rfwd">Next order ▶</button><b>every bid explained, order by order</b></div></div>
  <div><table><tr><th>Step</th><th>Order</th><th class="num">Bids</th><th>Why</th></tr>
  ${rows.map(e => `<tr ${e.step === state.replayStep ? 'style="background:#ffd23f;font-weight:bold"' : ''}><td>${e.step}</td><td>${e.order.city} ${e.order.units}u ≤${e.order.ceiling}</td><td class="num">${e.bids[0] ?? '—'} v ${e.bids[1] ?? '—'}</td><td>${esc(e.reason)}</td></tr>`).join('')}</table></div></div>`;
}
function boardScreen() {
  return `<div style="font-size:22px;font-weight:bold;margin-bottom:10px">Round-robin league — 8 bots · 28 pairings × 3 seeds = 84 duels · 5,040 sealed bids · win 3 pts, draw 1</div>
  <table><tr><th>#</th><th>Bot</th><th class="num">W</th><th class="num">D</th><th class="num">L</th><th class="num">Pts</th><th class="num">Avg duel score</th><th>Style</th></tr>
  ${league.rows.map((r, i) => `<tr><td><b>${i + 1}</b></td><td><span class="dot" style="background:${r.bot.color}"></span><b>${r.bot.name}</b> ${r.bot.version}</td>
  <td class="num">${r.w}</td><td class="num">${r.d}</td><td class="num">${r.l}</td><td class="num"><b>${r.pts}</b></td><td class="num">${r.avg}</td><td style="font-size:14px">${r.bot.tagline}</td></tr>`).join('')}</table>
  <div class="strip" style="grid-template-columns:1.4fr 1fr"><div class="panel"><h3>HEAD-TO-HEAD · DUEL WINS OF 3 SEEDS</h3>
  ${league.rows.slice(0,4).map(r=>`<div class="row"><span>${r.bot.name}</span><b>${league.rows.filter(o=>o.bot.id!==r.bot.id).map(o=>{const k=[r.bot.id,o.bot.id].sort();return league.matrix[k.join('|')]||''}).filter(Boolean).length} pairings played</b></div>`).join('')}
  <div>28 pairings × 3 seeds, seats swapped in every duel.</div></div>
  <div class="panel"><h3>WHY MARGE WINS</h3><div>Never bids below 7: loses cheap freight on purpose, keeps all 24 capacity for ceilings 11-14. Margin beats volume — 21W/0D/0L.</div></div></div>`;
}
function versionsScreen() {
  const v = versions;
  return `<div style="font-size:22px;font-weight:bold;margin-bottom:10px">Version lab — Taktik v1.0 → v2.5 vs the same 3 opponents, identical seed ${v.seed}</div>
  <table class="matrix"><tr><th>Version</th>${v.opponents.map(o => `<th>vs ${o.name}</th>`).join('')}<th>Total</th></tr>
  ${v.versions.map((ver, i) => `<tr><td style="text-align:left"><b>Taktik ${ver.version}</b><small>${ver.tagline}</small></td>
    ${v.cells[i].map((c, oi) => `<td class="${c.scoreA > c.scoreB ? 'win' : c.scoreA < c.scoreB ? 'lose' : ''}">${c.scoreA}–${c.scoreB}<small>${i === 0 ? 'baseline' : v.changed[i][oi] + ' orders changed'}</small></td>`).join('')}
    <td>${v.cells[i].reduce((s, c) => s + c.scoreA, 0)}</td></tr>`).join('')}</table>
  <div style="margin-top:14px">${v.versions.map((ver,i)=>{const t=v.cells[i].reduce((s,c)=>s+c.scoreA,0);return `<div style="display:flex;align-items:center;gap:12px;margin:6px 0"><b style="width:130px">Taktik ${ver.version}</b><div style="height:26px;background:#0e9594;border:3px solid #17130c;width:${Math.round(t/612*760)}px"></div><b>${t} pts</b></div>`}).join('')}</div>
  <div class="strip" style="grid-template-columns:1fr 1fr"><div class="panel"><h3>WHAT CHANGED</h3>
  <div>Same 30 orders, same opponents, same seed — only the bid curve moved. Changed-order counts prove the upgrade is real, not relabelled.</div></div>
  <div class="panel"><h3>&lt;/&gt; DEVELOPER</h3><div style="font-family:monospace;font-size:15px">bid(ctx) → int &gt;3, ≤ceiling, or null<br>exportDuelLogJson() · importAndVerifyDuelLog()<br>full contract on the Developer screen →</div></div></div>`;
}
function devScreen(d) {
  return `<div class="split"><div><div style="font-size:22px;font-weight:bold;margin-bottom:8px">Write your own bot in 6 lines</div>
  <pre>${esc(BOT_INTERFACE_DOC)}

const myBot = { id:'mine', name:'Mine', version:'v1',
  bid: ctx =&gt; ctx.order.units &gt;= 3 ? 5 : null };</pre>
  <div class="reason">Validation: non-integer, ≤3, above ceiling, or over capacity = pass. No valid bid from either seat → order goes to nobody.</div></div>
  <div><div style="font-size:22px;font-weight:bold;margin-bottom:8px">Export / import duel log (JSON)</div>
  <textarea id="logbox">${esc(exportDuelLogJson(d).slice(0, 900))}</textarea>
  <div class="controls"><button id="export">⬇ Export full log</button><button id="import">Import + verify hash</button></div>
  <div class="reason" id="devmsg">${esc(state.msg || 'Import re-runs the duel from the seed and compares the log hash.')}</div></div></div>`;
}
function render() {
  const d = duel();
  const body = state.screen === 'replay' ? replayScreen(d)
    : (state.screen === 'board' || state.screen === 'leaderboard') ? boardScreen()
    : state.screen === 'versions' ? versionsScreen()
    : state.screen === 'dev' ? devScreen(d) : arenaScreen(d);
  stage.innerHTML = header(d) + body +
    `<div class="foot"><span>BOTARENA · sealed-bid duel arena for autonomous bots</span><span>offline · no network · deterministic engine</span></div>`;
  stage.querySelectorAll('[data-screen]').forEach(b => b.onclick = () => { state.screen = b.dataset.screen; stop(); render(); });
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('play', () => state.playing ? stop() : play());
  on('fwd', () => { state.step = Math.min(60, state.step + 1); render(); });
  on('back', () => { state.step = Math.max(0, state.step - 1); render(); });
  on('new', () => { state.seed = Number(document.getElementById('seed').value) || 1; state.step = 0; render(); });
  on('rback', () => { state.replayStep = Math.max(1, state.replayStep - 1); render(); });
  on('rfwd', () => { state.replayStep = Math.min(60, state.replayStep + 1); render(); });
  const sa = document.getElementById('selA'), sb = document.getElementById('selB');
  if (sa) sa.onchange = () => { state.a = sa.value; state.step = 0; render(); };
  if (sb) sb.onchange = () => { state.b = sb.value; state.step = 0; render(); };
  stage.querySelectorAll('[data-step]').forEach(el => el.onclick = () => { state.replayStep = Number(el.dataset.step); render(); });
  on('export', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportDuelLogJson(duel())], { type: 'application/json' })); a.download = 'botarena-log.json'; a.click(); });
  on('import', () => { try { const r = importAndVerifyDuelLog(document.getElementById('logbox').value);
    state.msg = r.ok ? `✓ hash verified: #${r.actual}` : `✗ hash mismatch: expected #${r.expected}, re-run #${r.actual}`; }
    catch (e) { state.msg = '✗ import failed: ' + e.message; } render(); });
}
function play() { state.playing = true; state.timer = setInterval(() => { state.step++; if (state.step >= 60) { state.step = 60; stop(); } render(); }, 450); render(); }
function stop() { state.playing = false; clearInterval(state.timer); }
render();
