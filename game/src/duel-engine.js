// BotArena duel engine: deterministic sealed-bid delivery-order duels.
// Rules: 30 orders, size 1-5 units, ceiling 8-28 points, cost 3 points/unit,
// 24 capacity units per bot per playing, lowest valid bid wins, ties go to
// Seat A (fixed seat priority), same orders replayed with seats swapped.
"use strict";

var BOTARENA_RULES = {
  ordersPerPlaying: 30,
  capacityPerPlaying: 24,
  costPerUnit: 3,
  minSize: 1,
  maxSize: 5,
  minCeiling: 8,
  maxCeiling: 28,
  tieWinnerSeat: "A"
};

// Deterministic 32-bit hash of a seed string (xmur3-style), then mulberry32.
function hashSeedString(seedText) {
  var h = 1779033703 ^ seedText.length;
  for (var i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function createSeededRandom(seedText) {
  var state = hashSeedString(String(seedText))();
  return function seededRandomNext() {
    state = (state + 0x6d2b79f5) >>> 0;
    var t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 delivery orders for a seed. Ceiling always leaves at least a small
// margin over cost, and always stays inside the official 8-28 range.
function generateOrdersFromSeed(seed) {
  var random = createSeededRandom("botarena-orders:" + seed);
  var orders = [];
  for (var i = 0; i < BOTARENA_RULES.ordersPerPlaying; i++) {
    var size = BOTARENA_RULES.minSize + Math.floor(random() * 5);
    var cost = BOTARENA_RULES.costPerUnit * size;
    var marginRoom = 2 + Math.floor(random() * 12); // 2..13 points of headroom
    var ceiling = Math.max(BOTARENA_RULES.minCeiling,
      Math.min(BOTARENA_RULES.maxCeiling, cost + marginRoom));
    orders.push({ index: i + 1, size: size, ceiling: ceiling, cost: cost });
  }
  return orders;
}

// Why a bid counts or not. Returns {valid, reason} with a human explanation.
function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) {
    return { valid: false, passed: true, reason: "pass — no bid submitted" };
  }
  if (!Number.isInteger(bid)) {
    return { valid: false, passed: false, reason: "invalid — bid " + bid + " is not an integer" };
  }
  if (order.size > capacityLeft) {
    return { valid: false, passed: false, reason: "invalid — needs " + order.size +
      " capacity, only " + capacityLeft + " left" };
  }
  if (bid <= order.cost) {
    return { valid: false, passed: false, reason: "invalid — bid " + bid +
      " is not above cost " + order.cost + " (3 x " + order.size + ")" };
  }
  if (bid > order.ceiling) {
    return { valid: false, passed: false, reason: "invalid — bid " + bid +
      " exceeds ceiling " + order.ceiling };
  }
  return { valid: true, passed: false, reason: "valid bid" };
}

// One playing: seatA bot vs seatB bot over the 30 orders, capacity reset to 24.
function runPlaying(botSeatA, botSeatB, orders, seed, playingNumber) {
  var capacity = { A: BOTARENA_RULES.capacityPerPlaying, B: BOTARENA_RULES.capacityPerPlaying };
  var score = { A: 0, B: 0 };
  var events = [];
  for (var i = 0; i < orders.length; i++) {
    var order = orders[i];
    // Visible state only: order size, ceiling, own capacity, orders left.
    function visibleStateFor(seat) {
      return {
        seed: String(seed),
        playing: playingNumber,
        seat: seat,
        orderIndex: order.index,
        ordersLeft: orders.length - i,
        size: order.size,
        ceiling: order.ceiling,
        cost: order.cost,
        myCapacity: capacity[seat],
        myScore: score[seat]
      };
    }
    var bidA = botSeatA.bid(visibleStateFor("A"));
    var bidB = botSeatB.bid(visibleStateFor("B"));
    var checkA = validateBid(bidA, order, capacity.A);
    var checkB = validateBid(bidB, order, capacity.B);
    var winnerSeat = null;
    var outcome = "";
    if (checkA.valid && checkB.valid) {
      if (bidA < bidB) { winnerSeat = "A"; outcome = "Seat A wins — lower bid (" + bidA + " < " + bidB + ")"; }
      else if (bidB < bidA) { winnerSeat = "B"; outcome = "Seat B wins — lower bid (" + bidB + " < " + bidA + ")"; }
      else { winnerSeat = BOTARENA_RULES.tieWinnerSeat;
        outcome = "Tie at " + bidA + " — Seat A wins by fixed seat priority"; }
    } else if (checkA.valid) {
      winnerSeat = "A";
      outcome = "Seat A wins — only valid bid (Seat B: " + checkB.reason + ")";
    } else if (checkB.valid) {
      winnerSeat = "B";
      outcome = "Seat B wins — only valid bid (Seat A: " + checkA.reason + ")";
    } else {
      outcome = "No winner — no valid bid (A: " + checkA.reason + "; B: " + checkB.reason + ")";
    }
    var profit = 0;
    if (winnerSeat) {
      var winningBid = winnerSeat === "A" ? bidA : bidB;
      profit = winningBid - order.cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    events.push({
      playing: playingNumber,
      orderIndex: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      bidA: bidA === undefined ? null : bidA,
      bidB: bidB === undefined ? null : bidB,
      validA: checkA.valid, validB: checkB.valid,
      reasonA: checkA.reason, reasonB: checkB.reason,
      winnerSeat: winnerSeat,
      winnerBot: winnerSeat === "A" ? botSeatA.id : winnerSeat === "B" ? botSeatB.id : null,
      profit: profit,
      capacityAAfter: capacity.A, capacityBAfter: capacity.B,
      scoreAAfter: score.A, scoreBAfter: score.B,
      outcome: outcome
    });
  }
  return {
    playing: playingNumber,
    seatA: botSeatA.id, seatB: botSeatB.id,
    capacityStart: BOTARENA_RULES.capacityPerPlaying,
    events: events,
    scoreA: score.A, scoreB: score.B,
    capacityLeftA: capacity.A, capacityLeftB: capacity.B
  };
}

// Short stable hash of the full duel log (cyrb53), shown big in arena/replay.
function hashDuelLog(logWithoutHash) {
  var text = JSON.stringify(logWithoutHash);
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (var i = 0; i < text.length; i++) {
    var ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  var hex = (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  return hex.slice(0, 10).toUpperCase();
}

// Full duel: same 30 orders twice, seats swapped, capacity reset each playing.
function createDuelEngine(botFirst, botSecond, seed) {
  var orders = generateOrdersFromSeed(seed);
  var playing1 = runPlaying(botFirst, botSecond, orders, seed, 1);
  var playing2 = runPlaying(botSecond, botFirst, orders, seed, 2);
  var totalFirst = playing1.scoreA + playing2.scoreB;
  var totalSecond = playing1.scoreB + playing2.scoreA;
  var log = {
    format: "botarena-duel-log-v1",
    seed: String(seed),
    botFirst: botFirst.id,
    botSecond: botSecond.id,
    tieRule: "equal valid bids -> Seat A (fixed seat priority)",
    orders: orders,
    playings: [playing1, playing2],
    totals: {},
    winner: totalFirst > totalSecond ? botFirst.id
      : totalSecond > totalFirst ? botSecond.id : "draw"
  };
  log.totals[botFirst.id] = totalFirst;
  log.totals[botSecond.id] = totalSecond;
  log.hash = hashDuelLog(log);
  return log;
}

// Flat list of all 60 events with running duel totals, for step-through UIs.
function flattenDuelEvents(log) {
  var flat = [];
  var running = {};
  running[log.botFirst] = 0;
  running[log.botSecond] = 0;
  log.playings.forEach(function (playing) {
    playing.events.forEach(function (event) {
      if (event.winnerBot) running[event.winnerBot] += event.profit;
      var copy = Object.assign({}, event);
      copy.seatABot = playing.seatA;
      copy.seatBBot = playing.seatB;
      copy.duelScoreFirst = running[log.botFirst];
      copy.duelScoreSecond = running[log.botSecond];
      flat.push(copy);
    });
  });
  return flat;
}

function explainOrderResult(event, botNameOf) {
  var lines = [];
  lines.push("Seat A (" + botNameOf(event.seatABot) + "): " +
    (event.bidA === null ? "PASS" : "bid " + event.bidA) + " — " + event.reasonA);
  lines.push("Seat B (" + botNameOf(event.seatBBot) + "): " +
    (event.bidB === null ? "PASS" : "bid " + event.bidB) + " — " + event.reasonB);
  lines.push(event.outcome + (event.winnerBot
    ? " · profit " + event.profit + " pts (bid - cost " + event.cost + "), capacity spent " + event.size
    : " · nobody spends capacity"));
  return lines;
}
