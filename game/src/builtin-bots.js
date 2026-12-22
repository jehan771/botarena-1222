// BotArena built-in bots. Bot interface: bid(visibleState) -> integer bid or
// null to pass. visibleState = {seed, playing, seat, orderIndex, ordersLeft,
// size, ceiling, cost, myCapacity, myScore}. Bots never see the opponent.
"use strict";

function clampBidToRules(state, wanted) {
  if (state.size > state.myCapacity) return null;
  var bid = Math.round(wanted);
  if (bid <= state.cost) bid = state.cost + 1;
  if (bid > state.ceiling) bid = state.ceiling;
  return bid > state.cost ? bid : null;
}

// Sprint: bids cost+2/+3, wins volume, tiny margin per order.
function sprintBotBid(state) {
  if (state.size > state.myCapacity) return null;
  if (state.size >= 5 && state.ordersLeft > 8) return null; // save capacity
  return clampBidToRules(state, state.cost + (state.size >= 3 ? 3 : 2));
}

// Marge v1: wants a fat margin, bids near the ceiling, often outbid.
function margeV1BotBid(state) {
  var margin = state.ceiling - state.cost;
  if (margin < 5) return null;
  return clampBidToRules(state, state.cost + Math.ceil(margin * 0.8));
}

// Marge v2: margin-aware but shades the bid down on small orders.
function margeV2BotBid(state) {
  var margin = state.ceiling - state.cost;
  if (margin < 3) return null;
  var share = state.size <= 2 ? 0.7 : 0.85;
  return clampBidToRules(state, state.cost + Math.max(2, Math.ceil(margin * share)));
}

// Taktik v1: adaptive — bid depends on capacity left vs orders left.
function taktikV1BotBid(state) {
  if (state.size > state.myCapacity) return null;
  var capacityPerOrder = state.myCapacity / Math.max(1, state.ordersLeft);
  var margin = state.ceiling - state.cost;
  if (margin < 3) return null;
  var share = capacityPerOrder > 1.2 ? 0.35 : capacityPerOrder > 0.7 ? 0.55 : 0.8;
  return clampBidToRules(state, state.cost + Math.max(1, Math.ceil(margin * share)));
}

// Taktik v2: v1 plus endgame spend-down and skipping low-margin big orders
// while capacity is still scarce relative to the orders remaining.
function taktikV2BotBid(state) {
  if (state.size > state.myCapacity) return null;
  var margin = state.ceiling - state.cost;
  var capacityPerOrder = state.myCapacity / Math.max(1, state.ordersLeft);
  var endgame = state.ordersLeft <= 6;
  if (!endgame && state.size >= 4 && margin < 6 && capacityPerOrder < 1) return null;
  if (margin < 2) return null;
  var share;
  if (endgame && state.myCapacity >= state.size) share = 0.45; // spend it or lose it
  else if (capacityPerOrder > 1.2) share = 0.62;
  else if (capacityPerOrder > 0.7) share = 0.8;
  else share = 0.92;
  return clampBidToRules(state, state.cost + Math.max(1, Math.ceil(margin * share)));
}

// Zufall-fix: seeded pseudo-random bids — same seed, same bids, every time.
// Deliberately sloppy: sometimes bids at/below cost or above the ceiling,
// which the engine rejects as invalid (visible in replay explanations).
function zufallFixBotBid(state) {
  var random = createSeededRandom("zufall:" + state.seed + ":" + state.playing +
    ":" + state.orderIndex + ":" + state.seat);
  var roll = random();
  if (roll < 0.12) return null; // occasional pass
  var low = state.cost - 1;
  var high = state.ceiling + 2;
  return low + Math.floor(random() * (high - low + 1));
}

// The bot interface every bot (built-in or yours) implements.
function botInterfaceBid(visibleState) {
  // Return an integer bid > cost and <= ceiling, or null to pass.
  // Example: bid cost + 2 whenever capacity allows.
  if (visibleState.size > visibleState.myCapacity) return null;
  return clampBidToRules(visibleState, visibleState.cost + 2);
}

var BOT_ROSTER = [
  { id: "sprint", name: "Sprint", version: "v1", color: "#ffb020",
    style: "Low bids, high volume: cost+2/+3, skips size-5 early, thin profit.",
    bid: sprintBotBid },
  { id: "marge", name: "Marge", version: "v2", color: "#2ee6a8",
    style: "Margin hunter: only bids when ceiling leaves real profit, shades small orders.",
    bid: margeV2BotBid },
  { id: "taktik", name: "Taktik", version: "v2", color: "#4db2ff",
    style: "Adaptive: prices capacity against orders left, spends down in the endgame.",
    bid: taktikV2BotBid },
  { id: "zufall-fix", name: "Zufall-fix", version: "v1", color: "#ff6b9d",
    style: "Seeded pseudo-random bids; sometimes invalid on purpose, always reproducible.",
    bid: zufallFixBotBid }
];

// Versioned bots for the version-comparison screen.
var BOT_VERSIONS = [
  { id: "taktik-v1", name: "Taktik v1", version: "v1", color: "#4db2ff",
    style: "Adaptive capacity pricing, no endgame spend-down.", bid: taktikV1BotBid },
  { id: "taktik-v2", name: "Taktik v2", version: "v2", color: "#7cc7ff",
    style: "v1 + endgame spend-down + skips low-margin big orders.", bid: taktikV2BotBid },
  { id: "marge-v1", name: "Marge v1", version: "v1", color: "#2ee6a8",
    style: "Bids 80% of the margin, often outbid.", bid: margeV1BotBid },
  { id: "marge-v2", name: "Marge v2", version: "v2", color: "#7dffd4",
    style: "Shades bids on small orders, accepts margin 4+.", bid: margeV2BotBid }
];

function findBotById(botId) {
  var all = BOT_ROSTER.concat(BOT_VERSIONS);
  for (var i = 0; i < all.length; i++) if (all[i].id === botId) return all[i];
  return BOT_ROSTER[0];
}

function botDisplayName(botId) {
  var bot = findBotById(botId);
  return bot.name + (BOT_ROSTER.indexOf(bot) >= 0 ? " " + bot.version : "");
}
