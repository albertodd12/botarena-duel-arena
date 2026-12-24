# botarena-duel-arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/albertodd12/botarena-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/albertodd12/botarena-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a replayable sealed-bid duel arena for autonomous bots: 30 delivery orders, capacity 24, cost 3/unit, integer bids above cost and at or below each order's ceiling, lowest bid wins, ties go to Seat 1, and every duel is played twice with seats swapped. Five deterministic bots (Sprint, Marge, Taktik, Zufall-fix, Kalkül) duel live, replay order by order with the seed and log hash on screen, round-robin on a leaderboard, and compare bot versions on identical seeds. The developer screen documents the bot interface and exports/imports duel logs as JSON with hash verification.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

The entry program (what the grader runs) copies `game/` and `screenshots/` to `/output` and writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Bot interface

A bot is a plain object `{ id, name, version, tagline, color, bid(ctx) }`. `bid(ctx)` receives `{ order, seat, capacityLeft, ordersLeft, score, oppScore, rng }` and returns an integer bid, or `null` to pass. Valid bids are integers `> 3` and `<= order.ceiling`; anything else is treated as a pass. `rng` is seeded from the duel seed, so the same seed always produces the same 60-event log and the same log hash. See `game/src/bot-interface.js` for the full contract and `game/src/bots.js` for the five built-in bots — add your own by appending an object with a `bid` function to the `BOTS` array.

## Screens

- **Arena live** — play/pause and step forward/back through both seat-swapped playings.
- **Replay** — per-order detail with sealed bids, why the winner won, seed and log hash large; export/import the duel log JSON (import re-verifies the hash).
- **Leaderboard** — round-robin, win 3 points, draw 1, average duel score.
- **Version comparison** — Taktik v1 vs v2 against the same 3 opponents on identical seeds, with changed-order counts.
- **Developer** — bot interface contract, validation rules, and log export/import.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
