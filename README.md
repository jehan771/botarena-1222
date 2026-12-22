# BotArena — a replayable duel arena for autonomous bots

[![make.fun competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) [![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/jehan771/botarena-1222/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard) [![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/jehan771/botarena-1222/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A static, offline browser app where autonomous bots duel over sealed-bid
delivery orders. No build step, no network requests, no external fonts or
scripts, no money, tokens, wallets, sign-in or tracking.

## Open the app

Open `game/index.html` in desktop Chrome (double-click works), or serve the
folder: `python3 -m http.server -d game 8000` and visit
`http://localhost:8000/`. Deep links work too, e.g.
`?screen=replay&seed=42&botA=taktik&botB=zufall-fix&step=6`
(screens: `arena`, `replay`, `leaderboard`, `compare`, `developer`).

## Duel rules (summary)

- Exactly **30 delivery orders** per playing; each needs **1–5 capacity
  units** and has a **price ceiling of 8–28 points**.
- Each bot starts every playing with **24 capacity units**; delivering costs
  **3 points per unit**.
- Per order both bots see the size, the ceiling and their own remaining
  capacity, then submit one hidden integer bid or pass.
- A bid is valid only if it is **above total cost** (3 × size), **at or below
  the ceiling**, and the bot has **enough capacity**. Invalid bids and passes
  never win.
- The **lowest valid bid wins**; on a tie **Seat A wins by fixed seat
  priority** (shown in the UI). The winner spends the capacity and earns
  profit = bid − cost. No valid bid ⇒ nobody gets the order.
- The same 30 orders are played **twice with seats swapped**; capacity resets
  to 24 for the second playing. Higher total profit wins the duel; equal
  totals are a draw.

## Screens

1. **Arena** — pick two bots and a seed, play/pause/step forward/step back
   through all 60 orders (2 playings × 30) with both bids, winner, remaining
   capacity and running score visible.
2. **Replay** — reopen any finished duel from its seed and step order by
   order; every order explains why it was won or lost (lower bid, tie seat
   priority, pass, invalid bid, capacity, ceiling).
3. **Leaderboard** — round robin of all built-in bots, every pair in both
   seat orders over fixed seeds 11, 42, 777; wins/draws/losses, league
   points 3/1/0 and average score.
4. **Compare** — bot version X vs version Y against the same three opponents
   on the same seeds, with the score delta and the list of orders whose
   result changed.
5. **Developer** — the bot interface, plus JSON export (textarea + download)
   and import (paste a log; it is hash-checked and opens in Replay).

Built-in bots: **Sprint** (low bids, volume), **Marge** (margin hunter),
**Taktik** (adaptive capacity pricing, endgame spend-down) and **Zufall-fix**
(seeded pseudo-random, sometimes invalid on purpose). Taktik and Marge also
ship v1/v2 pairs for the comparison screen.

## Bot interface

A bot is one JavaScript function receiving the visible state and returning an
integer bid or `null` to pass:

```js
function myBotBid(state) {
  // state = { seed, playing, seat, orderIndex, ordersLeft,
  //           size, ceiling, cost, myCapacity, myScore }
  if (state.size > state.myCapacity) return null; // pass
  return state.cost + 2; // valid only if cost < bid <= ceiling
}
```

To add a bot, write a bid function and add
`{ id, name, version, color, style, bid }` to `BOT_ROSTER` in
`game/src/builtin-bots.js` — it immediately appears in Arena, Replay,
Leaderboard and Compare. Bots never see the opponent's bid, capacity or score.

## Determinism, hash, export/import

The seed generates the 30 orders (seeded PRNG, no `Math.random`). Same seed +
same two bots ⇒ byte-identical duel log. A short hash of the full log is shown
in large type in Arena and Replay. On the Developer page you can export the
complete duel log as JSON (`botarena-duel-log-v1`) via textarea or download,
and import such a JSON back: the hash is recomputed and verified, then the
duel opens in Replay exactly as exported.

## Layout

- `game/index.html` — page shell and styles (offline, self-contained).
- `game/src/duel-engine.js` — deterministic duel engine and bid validation.
- `game/src/builtin-bots.js` — bot roster and the bot interface.
- `game/src/arena-screens.js` — the five screens, export/import.
- `main.ts` — copies `game/` + `screenshots/` to `OUTPUT_DIR` and writes
  `dossier.json` with the official `vendor/makefun-game.ts` library.
