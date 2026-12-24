// BotArena app: five screens over one deterministic duel engine.
// Arena live (play/pause/step), Replay (seed + log hash, per-order why),
// Leaderboard (round-robin), Version comparison (v1 vs v2, same seeds),
// Developer (bot interface, export/import duel-log JSON).
import { runDuel, runRoundRobin, RULES } from './duel-engine.js';
import { ROSTER, VERSION_PAIR } from './bots.js';
import { BOT_INTERFACE_DOC, exportDuelLogJson, importDuelLogJson, downloadDuelLog } from './bot-interface.js';

const $ = (id) => document.getElementById(id);
const botById = (id) => [...ROSTER, VERSION_PAIR.old].find((b) => b.id === id);
const params = new URLSearchParams(location.search);

const state = {
  botA: ROSTER[0], botB: ROSTER[2], seed: 424242,
  log: null, step: 0, playing: false, timer: null, replayIndex: 0,
};
// step 0..60: 0 = before order 1, 1..30 playing 1, 31..60 playing 2.
const eventAt = (step) => step <= 30
  ? state.log.playings[0].events[step - 1]
  : state.log.playings[1].events[step - 31];
const allEvents = () => [
  ...state.log.playings[0].events.map((e) => ({ ...e, playing: 1 })),
  ...state.log.playings[1].events.map((e) => ({ ...e, playing: 2 })),
];

function snapshotAt(step) {
  // Scores/capacity after `step` events; seats swap for playing 2.
  const playing = step > 30 ? 2 : 1;
  const seat1 = playing === 1 ? state.botA : state.botB;
  const seat2 = playing === 1 ? state.botB : state.botA;
  const snap = new Map([seat1, seat2].map((b) => [b.id, {
    bot: b, seat: b === seat1 ? 1 : 2, score: 0, capacity: RULES.startCapacity, won: 0,
  }]));
  for (let s = 1; s <= step; s++) {
    if (s === 31) for (const v of snap.values()) v.capacity = RULES.startCapacity;
    const e = eventAt(s);
    for (const [id, v] of snap) {
      if (e.scoreAfter[id] !== undefined && ((s <= 30) === (playing === 1) || s > 30)) {
        // scoreAfter is per-playing; totals accumulate across playings below.
      }
      v.capacity = e.capacityAfter[id] ?? v.capacity;
    }
    if (e.winner) snap.get(e.winner).won++;
  }
  // Total score = finished playing 1 (if past it) + current playing so far.
  for (const v of snap.values()) {
    let total = 0;
    if (step > 30) total += state.log.playings[0].final.find((f) => f.botId === v.bot.id).score;
    const upto = Math.min(step, 30) === 0 && step <= 30 ? 0 : (step > 30 ? step - 30 : step);
    if (upto > 0) total += (step > 30 ? state.log.playings[1] : state.log.playings[0])
      .events[upto - 1].scoreAfter[v.bot.id];
    v.score = total;
    v.wonTotal = v.won;
  }
  return { playing, seat1, seat2, snap, event: step > 0 ? eventAt(step) : null };
}

function botPanel(side, event) {
  const { bot } = side;
  const bid = event ? event.bids[bot.id] : null;
  const cls = !event ? '' : event.winner === bot.id ? 'win' : 'lose';
  const bidText = !event ? '—' : bid === null ? 'PASS' : bid;
  return `<div class="bot" style="--c:${bot.color}">
    <div class="seat">SEAT ${side.seat}${side.seat === 1 ? ' · <span class="prio">★ TIE PRIORITY</span>' : ''}</div>
    <h2>${bot.name} <span class="ver">v${bot.version}</span></h2>
    <div class="doc">${bot.doctrine}</div>
    <div class="bigscore"><span class="n">${side.score}</span><span class="u">TOTAL<br>PROFIT</span></div>
    <div class="caplabel"><span>CAPACITY</span><b>${side.capacity} / ${RULES.startCapacity} units</b></div>
    <div class="capbar"><i style="width:${(side.capacity / RULES.startCapacity) * 100}%"></i></div>
    <div class="botstats">
      <div><b>${side.wonTotal}</b><span>ORDERS WON</span></div>
      <div><b>${side.capacity}</b><span>UNITS LEFT</span></div>
      <div><b>${event && event.winner === bot.id ? '+' + event.profit : '·'}</b><span>LAST PROFIT</span></div>
    </div>
    <div class="bidcard ${cls}"><div class="t">SEALED BID / UNIT ${event && event.winner === bot.id ? '· ★ WINS ORDER' : ''}</div>
    <div class="b">${bidText}</div></div>
  </div>`;
}

function renderArena() {
  const { playing, seat1, seat2, snap, event } = snapshotAt(state.step);
  const order = event ?? state.log.orders[0];
  const done = state.step >= 60;
  const winnerBot = state.log.winner ? botById(state.log.winner) : null;
  const verdict = done
    ? (winnerBot ? `🏆 ${winnerBot.name} wins the duel ${state.log.totals[state.botA.id]} : ${state.log.totals[state.botB.id]} — both playings, seats swapped.`
      : `Draw ${state.log.totals[state.botA.id]} : ${state.log.totals[state.botB.id]} after both playings.`)
    : event ? `#${event.order}: ${event.why}${event.winner ? ` · profit +${event.profit}` : ''}`
    : 'Press play — sealed bids are revealed order by order.';
  $('duel').innerHTML = `
    ${botPanel(snap.get(seat1.id), event)}
    <div class="center">
      <div class="playing">PLAYING ${playing} OF 2 ${playing === 2 ? '· SEATS SWAPPED' : ''}</div>
      <div class="orderno">order ${Math.min(state.step === 0 ? 1 : ((state.step - 1) % 30) + 1, 30)} of 30 · step ${state.step}/60</div>
      <div class="ordercard">
        <div class="lane">DELIVERY · ${order.lane}</div>
        <div class="units">${order.units}<small> units</small></div>
        <div class="ceil">ceiling <b>${order.ceiling}</b> / unit · cost 3 · valid bid 4–${order.ceiling}</div>
      </div>
      <div class="vs">${seat1.name} ⚔ ${seat2.name}</div>
      <div class="verdict ${event && !event.winner && !done ? 'none' : ''}">${verdict}</div>
      <div class="controls">
        <button id="ctl-back">◀◀ Step</button>
        <button id="ctl-play" class="primary">${state.playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button id="ctl-fwd">Step ▶▶</button>
        <button id="ctl-restart">↺ Restart</button>
      </div>
    </div>
    ${botPanel(snap.get(seat2.id), event)}`;
  $('ctl-back').onclick = () => { pause(); setStep(state.step - 1); };
  $('ctl-fwd').onclick = () => { pause(); setStep(state.step + 1); };
  $('ctl-restart').onclick = () => { pause(); setStep(0); };
  $('ctl-play').onclick = () => (state.playing ? pause() : play());
  // Order track for the current playing.
  const evs = state.log.playings[playing - 1].events;
  const cur = state.step === 0 ? -1 : ((state.step - 1) % 30);
  $('track-title').textContent = `ORDER TRACK — PLAYING ${playing} OF 2${playing === 2 ? ' (SEATS SWAPPED)' : ''}`;
  $('dots').innerHTML = evs.map((e, i) => {
    const shown = playing === 1 ? state.step > i : state.step > 30 + i;
    const cls = !shown ? '' : e.winner === seat1.id ? 'wa' : e.winner === seat2.id ? 'wb' : 'none';
    return `<div class="dot ${cls} ${i === cur && state.step > 0 ? 'cur' : ''}" title="#${e.order} ${e.units}u ceil ${e.ceiling}">${e.order}</div>`;
  }).join('');
  const feed = allEvents().slice(0, state.step).slice(-5).reverse();
  $('feed').innerHTML = feed.length ? feed.map((e) =>
    `<div><b>P${e.playing} #${e.order}</b> ${e.units}u · ceiling ${e.ceiling} · bids ${Object.values(e.bids).map((v) => v ?? 'pass').join(' vs ')} — ${e.why}</div>`).join('')
    : '<div>No orders resolved yet.</div>';
  $('head-seed').textContent = state.seed;
  $('duel-hash').textContent = `log #${state.log.hash}`;
  $('hashbox').innerHTML =
    `seed <b class="mono">${state.seed}</b> → 30 orders → 60 events<br>` +
    `log hash <b class="mono">${state.log.hash}</b><br>` +
    `re-running seed ${state.seed} reproduces this exact log, byte for byte.`;
}

function setStep(s) {
  state.step = Math.max(0, Math.min(60, s));
  renderArena();
}
function play() {
  if (state.step >= 60) state.step = 0;
  state.playing = true;
  renderArena();
  state.timer = setInterval(() => {
    if (state.step >= 60) { pause(); return; }
    setStep(state.step + 1);
  }, 650);
}
function pause() {
  state.playing = false;
  clearInterval(state.timer);
  renderArena();
}

function newDuel() {
  state.botA = botById($('pick-a').value);
  state.botB = botById($('pick-b').value);
  state.seed = Number($('seed-in').value) || 0;
  state.log = runDuel(state.botA, state.botB, state.seed);
  state.step = 0;
  state.replayIndex = 0;
  pause();
  renderReplay();
  renderDev();
}

function renderReplay() {
  const evs = allEvents();
  const e = evs[state.replayIndex];
  $('replay-seed').textContent = state.seed;
  $('replay-hash').textContent = state.log.hash;
  $('replay-sub').innerHTML =
    `${state.botA.name} v${state.botA.version} vs ${state.botB.name} v${state.botB.version} · ` +
    `final ${state.log.totals[state.botA.id]} : ${state.log.totals[state.botB.id]} · ` +
    `same seed → same 60 events → same hash. Import verifies the hash.`;
  $('replay-detail-title').textContent = `ORDER DETAIL — PLAYING ${e.playing}, ORDER ${e.order} OF 30`;
  $('replay-detail').innerHTML =
    `<div><b>${e.units} units</b> to ${e.lane} · ceiling <b>${e.ceiling}</b>/unit · cost 3/unit</div>` +
    `<div>sealed bids: ${Object.entries(e.bids).map(([id, v]) => `${botById(id).name} <b>${v ?? 'pass'}</b>`).join(' · ')}</div>` +
    `<div>${e.winner ? `★ <b>${botById(e.winner).name}</b> takes it, profit <b>+${e.profit}</b>` : '✕ nobody takes it'}</div>` +
    `<div>why: ${e.why}</div>` +
    `<div>capacity after: ${Object.entries(e.capacityAfter).map(([id, v]) => `${botById(id).name} ${v}`).join(' · ')} · ` +
    `score after: ${Object.entries(e.scoreAfter).map(([id, v]) => `${botById(id).name} ${v}`).join(' · ')}</div>`;
  $('replaylist').innerHTML = evs.map((ev, i) =>
    `<div class="row ${i === state.replayIndex ? 'sel' : ''}" data-i="${i}">
       <b>P${ev.playing} #${ev.order}</b>
       <span>${ev.units}u · ceil ${ev.ceiling} · ${Object.entries(ev.bids).map(([id, v]) => `${botById(id).name} ${v ?? 'pass'}`).join(' vs ')}
       <span class="why">— ${ev.why}</span></span>
       <b>${ev.winner ? '+' + ev.profit : '✕'}</b></div>`).join('');
  for (const row of $('replaylist').children) {
    row.onclick = () => { state.replayIndex = Number(row.dataset.i); renderReplay(); };
  }
}

function renderBoard() {
  const seed = Number($('board-seed').value) || 0;
  const { rows, duels } = runRoundRobin(ROSTER, seed);
  const maxAvg = Math.max(...rows.map((r) => r.avgScore));
  $('board-table').innerHTML = `<table><tr><th># BOT</th><th>P</th><th>W</th><th>D</th><th>L</th><th>POINTS 3/1</th><th>AVG SCORE</th><th style="text-align:left">FORM</th></tr>` +
    rows.map((r, i) => `<tr class="${i === 0 ? 'first' : ''}">
      <td>${i === 0 ? '🏆 ' : ''}<span class="dotc" style="background:${botById(r.botId).color}"></span>${r.name} <span style="color:var(--mut)">v${botById(r.botId).version}</span></td>
      <td>${r.played}</td><td>${r.won}</td><td>${r.drawn}</td><td>${r.lost}</td><td><b>${r.points}</b></td>
      <td>${r.avgScore.toFixed(1)}</td>
      <td><div class="bar"><i style="width:${(r.avgScore / maxAvg) * 100}%;background:${botById(r.botId).color}"></i></div></td></tr>`).join('') +
    `</table>`;
  const cell = (a, b) => {
    if (a === b) return '<td style="color:var(--mut)">—</td>';
    const d = duels.find((x) => x.bots.includes(a) && x.bots.includes(b));
    const mine = d.totals[a]; const theirs = d.totals[b];
    const mark = d.winner === a ? ' ★' : d.winner === b ? '' : ' =';
    return `<td style="${d.winner === a ? 'color:var(--mint)' : ''}">${mine}:${theirs}${mark}</td>`;
  };
  $('board-matrix').innerHTML = `<table><tr><th></th>${ROSTER.map((b) => `<th>${b.name}</th>`).join('')}</tr>` +
    ROSTER.map((a) => `<tr><td><span class="dotc" style="background:${a.color}"></span>${a.name}</td>${ROSTER.map((b) => cell(a.id, b.id)).join('')}</tr>`).join('') +
    `</table>`;
}

function renderVersions() {
  const seed = Number($('ver-seed').value) || 0;
  const opponents = [ROSTER[0], ROSTER[1], ROSTER[4]]; // Sprint, Marge, Kalkül
  const { old: v1, current: v2 } = VERSION_PAIR;
  let changedHtml = '';
  let v1Pts = 0; let v2Pts = 0;
  const rows = opponents.map((opp, i) => {
    const s = seed + i * 7919;
    const logOld = runDuel(v1, opp, s);
    const logNew = runDuel(v2, opp, s);
    const pts = (log, id) => (log.winner === id ? 3 : log.winner === null ? 1 : 0);
    v1Pts += pts(logOld, v1.id); v2Pts += pts(logNew, v2.id);
    let changed = 0;
    for (let p = 0; p < 2; p++) {
      logOld.playings[p].events.forEach((e, k) => {
        const n = logNew.playings[p].events[k];
        const winnerName = (id) => (id === null ? 'nobody' : id === opp.id ? opp.name : 'Taktik');
        if (winnerName(e.winner) !== winnerName(n.winner) || e.profit !== n.profit) {
          changed++;
          if (changedHtml.split('\n').length < 9) {
            changedHtml += `<div>vs ${opp.name} · P${p + 1} #${e.order} (${e.units}u, ceil ${e.ceiling}): ` +
              `v1 bid ${e.bids[v1.id] ?? 'pass'} → ${winnerName(e.winner)}${e.winner ? ' +' + e.profit : ''} · ` +
              `<span class="changed">v2 bid ${n.bids[v2.id] ?? 'pass'} → ${winnerName(n.winner)}${n.winner ? ' +' + n.profit : ''}</span></div>\n`;
          }
        }
      });
    }
    return `<tr><td><span class="dotc" style="background:${opp.color}"></span>${opp.name} <span style="color:var(--mut)">seed ${s}</span></td>
      <td>${logOld.totals[v1.id]} : ${logOld.totals[opp.id]}</td><td>${logNew.totals[v2.id]} : ${logNew.totals[opp.id]}</td>
      <td class="${logNew.totals[v2.id] > logOld.totals[v1.id] ? 'changed' : ''}">${logNew.totals[v2.id] - logOld.totals[v1.id] >= 0 ? '+' : ''}${logNew.totals[v2.id] - logOld.totals[v1.id]}</td>
      <td>${changed} / 60</td></tr>`;
  }).join('');
  $('ver-table').innerHTML = `<table><tr><th>OPPONENT (SAME SEED)</th><th>TAKTIK v1</th><th>TAKTIK v2</th><th>Δ SCORE</th><th>CHANGED ORDERS</th></tr>${rows}
    <tr class="first"><td>Points (3/1) across 3 duels</td><td>${v1Pts}</td><td>${v2Pts}</td><td>${v2Pts - v1Pts >= 0 ? '+' : ''}${v2Pts - v1Pts}</td><td></td></tr></table>`;
  $('ver-changed').innerHTML = changedHtml || '<div>No order changed outcome.</div>';
}

function renderDev() {
  $('dev-interface').textContent = BOT_INTERFACE_DOC;
  $('dev-loginfo').innerHTML =
    `<div>current duel: <b>${state.botA.name} vs ${state.botB.name}</b>, seed <b class="mono">${state.seed}</b></div>` +
    `<div>log hash <b class="mono" style="color:var(--gold)">${state.log.hash}</b> · 60 events · ` +
    `${exportDuelLogJson(state.log).length} bytes canonical JSON</div>` +
    `<div>export → import recomputes the hash; a tampered log is rejected.</div>`;
  $('dev-roster').innerHTML = [...ROSTER, VERSION_PAIR.old].map((b) =>
    `<div><span class="dotc" style="background:${b.color}"></span><b>${b.name} v${b.version}</b> — ${b.doctrine}</div>`).join('');
}

// Tabs
for (const btn of $('tabs').children) {
  btn.onclick = () => showScreen(btn.dataset.screen);
}
function showScreen(name) {
  for (const btn of $('tabs').children) btn.classList.toggle('on', btn.dataset.screen === name);
  for (const s of document.querySelectorAll('.screen')) {
    s.classList.toggle('on', s.id === `screen-${name}`);
  }
  if (name === 'board') renderBoard();
  if (name === 'versions') renderVersions();
  if (name === 'replay') renderReplay();
  if (name === 'dev') renderDev();
}

// Wire controls
for (const sel of [$('pick-a'), $('pick-b')]) {
  sel.innerHTML = ROSTER.map((b) => `<option value="${b.id}">${b.name} v${b.version}</option>`).join('');
}
$('pick-a').value = state.botA.id;
$('pick-b').value = state.botB.id;
$('new-duel').onclick = newDuel;
$('run-board').onclick = renderBoard;
$('run-versions').onclick = renderVersions;
$('rep-back').onclick = () => { state.replayIndex = Math.max(0, state.replayIndex - 1); renderReplay(); };
$('rep-fwd').onclick = () => { state.replayIndex = Math.min(59, state.replayIndex + 1); renderReplay(); };
$('rep-export').onclick = () => downloadDuelLog(state.log);
$('dev-export').onclick = () => downloadDuelLog(state.log);
$('dev-copy').onclick = async () => {
  await navigator.clipboard.writeText(exportDuelLogJson(state.log));
  $('dev-import-result').innerHTML = '<div>✓ log JSON copied to clipboard.</div>';
};
$('dev-import').onchange = async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  try {
    const log = importDuelLogJson(await file.text());
    $('dev-import-result').innerHTML =
      `<div>✓ import verified: seed ${log.seed}, hash <b class="mono">${log.hash}</b>, ` +
      `${log.bots.map((id) => botById(id)?.name ?? id).join(' vs ')}, final ${Object.values(log.totals).join(' : ')}.</div>`;
  } catch (err) {
    $('dev-import-result').innerHTML = `<div>✕ import rejected: ${err.message}</div>`;
  }
};

// Boot + screenshot presets (?shot=arena|replay|board|versions, real states)
state.log = runDuel(state.botA, state.botB, state.seed);
const shot = params.get('shot');
if (shot === 'arena') { state.step = 17; showScreen('arena'); }
else if (shot === 'replay') { state.step = 60; state.replayIndex = 41; showScreen('replay'); }
else if (shot === 'board') showScreen('board');
else if (shot === 'versions') showScreen('versions');
else if (shot === 'dev') showScreen('dev');
renderArena();
renderReplay();
renderDev();
