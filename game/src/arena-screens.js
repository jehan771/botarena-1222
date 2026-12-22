// BotArena screens: arena live duel, replay with reasons, round-robin
// leaderboard, version comparison, developer page with JSON export/import.
// Every screen is driven by the real engine in duel-engine.js — no mock data.
"use strict";

var LEADERBOARD_SEEDS = ["11", "42", "777"];
var COMPARE_SEEDS = ["42", "777"];
var appState = {
  screen: "arena",
  botA: "taktik", botB: "sprint", seed: "42",
  duelLog: null, step: 0, playing: false, timer: null,
  replayLog: null, replayStep: 0,
  compareX: "taktik-v1", compareY: "taktik-v2",
  importMessage: ""
};

function escapeHtml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function botOptionsHtml(selectedId, includeVersions) {
  var bots = includeVersions ? BOT_ROSTER.concat(BOT_VERSIONS) : BOT_ROSTER;
  return bots.map(function (bot) {
    return '<option value="' + bot.id + '"' + (bot.id === selectedId ? " selected" : "") + ">" +
      escapeHtml(botDisplayName(bot.id)) + "</option>";
  }).join("");
}

function seedHashBannerHtml(log) {
  return '<div class="seed-hash-banner">' +
    '<span class="label">SEED</span><span class="big-value">' + escapeHtml(log.seed) + "</span>" +
    '<span class="label">DUEL HASH</span><span class="big-value">' + log.hash + "</span>" +
    '<span class="label">' + escapeHtml(botDisplayName(log.botFirst)) + " " + log.totals[log.botFirst] +
    " : " + log.totals[log.botSecond] + " " + escapeHtml(botDisplayName(log.botSecond)) + "</span></div>";
}

function bidDisplayHtml(bid, valid) {
  if (bid === null) return '<div class="bot-bid pass">PASS</div>';
  return '<div class="bot-bid' + (valid ? "" : " invalid") + '">' + bid +
    (valid ? "" : ' <span style="font-size:24px">INVALID</span>') + "</div>";
}

function botCardHtml(seat, botId, bid, valid, capacityAfter, duelScore, isWinner) {
  var bot = findBotById(botId);
  var pct = Math.round((capacityAfter / BOTARENA_RULES.capacityPerPlaying) * 100);
  return '<div class="bot-card' + (isWinner ? " winner" : "") + '">' +
    '<div class="seat-tag">SEAT ' + seat + (seat === "A" ? " · wins ties (seat priority)" : "") + "</div>" +
    '<div class="bot-name" style="color:' + bot.color + '">' + escapeHtml(botDisplayName(botId)) + "</div>" +
    bidDisplayHtml(bid, valid) +
    '<div class="score-line">Duel score: ' + duelScore + " pts</div>" +
    '<div class="capacity-bar"><div class="capacity-fill" style="width:' + pct + '%"></div></div>' +
    '<div class="capacity-text">Capacity left: <b>' + capacityAfter + " / 24</b> units</div></div>";
}

function orderStripHtml(log, currentFlatIndex) {
  var flat = flattenDuelEvents(log);
  var html = '<div class="order-strip">';
  flat.forEach(function (event, i) {
    var cls = "order-dot";
    if (i <= currentFlatIndex && event.winnerBot === log.botFirst) cls += " won-first";
    if (i <= currentFlatIndex && event.winnerBot === log.botSecond) cls += " won-second";
    if (i === currentFlatIndex) cls += " current";
    html += '<div class="' + cls + '" title="Playing ' + event.playing + " order " + event.orderIndex + '">' +
      event.orderIndex + "</div>";
  });
  return html + "</div>";
}

function duelStageHtml(log, step) {
  var flat = flattenDuelEvents(log);
  var event = flat[Math.max(0, Math.min(step, flat.length - 1))];
  var scoreFirst = event.duelScoreFirst, scoreSecond = event.duelScoreSecond;
  var seatAScore = event.seatABot === log.botFirst ? scoreFirst : scoreSecond;
  var seatBScore = event.seatBBot === log.botFirst ? scoreFirst : scoreSecond;
  return '<div class="duel-grid">' +
    botCardHtml("A", event.seatABot, event.bidA, event.validA, event.capacityAAfter, seatAScore, event.winnerSeat === "A") +
    '<div class="order-card"><div class="order-title">Playing ' + event.playing + " of 2 · Order " +
      event.orderIndex + " / 30</div>" +
      '<div class="order-facts">Size <b>' + event.size + "</b> units · Ceiling <b>" + event.ceiling +
      "</b> pts<br>Cost <b>" + event.cost + "</b> pts (3/unit) · valid bid: " + (event.cost + 1) +
      "–" + event.ceiling + "</div>" +
      '<div class="outcome-line">' + escapeHtml(event.outcome) +
      (event.winnerBot ? "<br>+" + event.profit + " pts profit" : "") + "</div></div>" +
    botCardHtml("B", event.seatBBot, event.bidB, event.validB, event.capacityBAfter, seatBScore, event.winnerSeat === "B") +
    "</div>" + orderStripHtml(log, step);
}

function rulesStripHtml() {
  return '<div class="rules-strip"><b>Rules:</b> 30 orders (size 1–5, ceiling 8–28), cost 3 pts/unit, ' +
    "24 capacity per bot per playing. Lowest valid bid wins (bid &gt; cost, ≤ ceiling, capacity enough); " +
    "<b>ties go to Seat A (fixed seat priority)</b>. Same orders replayed with seats swapped, capacity reset to 24. " +
    "Higher total profit wins the duel; equal totals = draw. Same seed + same bots = identical log and hash.</div>";
}

// ------------------------------------------------------------ Arena screen
function renderArenaScreen(root) {
  if (!appState.duelLog) {
    appState.duelLog = createDuelEngine(findBotById(appState.botA), findBotById(appState.botB), appState.seed);
  }
  var log = appState.duelLog;
  root.innerHTML =
    '<div class="controls"><label>Bot A <select id="arena-bot-a">' + botOptionsHtml(appState.botA, true) + "</select></label>" +
    '<label>Bot B <select id="arena-bot-b">' + botOptionsHtml(appState.botB, true) + "</select></label>" +
    '<label>Seed <input type="text" id="arena-seed" value="' + escapeHtml(appState.seed) + '"></label>' +
    '<button id="arena-new">New duel</button>' +
    '<button class="ghost" id="arena-back">⏮ Step back</button>' +
    '<button id="arena-play">' + (appState.playing ? "⏸ Pause" : "▶ Play") + "</button>" +
    '<button class="ghost" id="arena-forward">Step forward ⏭</button>' +
    "<span>Step " + (appState.step + 1) + " / 60</span></div>" +
    seedHashBannerHtml(log) + duelStageHtml(log, appState.step) + recentOrdersHtml(log, appState.step) + rulesStripHtml();
  document.getElementById("arena-new").onclick = function () {
    stopArenaPlayback();
    appState.botA = document.getElementById("arena-bot-a").value;
    appState.botB = document.getElementById("arena-bot-b").value;
    appState.seed = document.getElementById("arena-seed").value || "42";
    appState.duelLog = createDuelEngine(findBotById(appState.botA), findBotById(appState.botB), appState.seed);
    appState.step = 0;
    renderApp();
  };
  document.getElementById("arena-back").onclick = function () {
    stopArenaPlayback(); appState.step = Math.max(0, appState.step - 1); renderApp();
  };
  document.getElementById("arena-forward").onclick = function () {
    stopArenaPlayback(); appState.step = Math.min(59, appState.step + 1); renderApp();
  };
  document.getElementById("arena-play").onclick = function () {
    if (appState.playing) { stopArenaPlayback(); renderApp(); return; }
    appState.playing = true;
    appState.timer = setInterval(function () {
      if (appState.step >= 59) { stopArenaPlayback(); renderApp(); return; }
      appState.step++; renderApp();
    }, 650);
    renderApp();
  };
}

function stopArenaPlayback() {
  appState.playing = false;
  if (appState.timer) { clearInterval(appState.timer); appState.timer = null; }
}

function recentOrdersHtml(log, step) {
  var flat = flattenDuelEvents(log).slice(Math.max(0, step - 3), step + 1).reverse();
  return '<div class="panel" style="margin-top:12px"><div style="font-size:24px;font-weight:800;color:#ffd76a">' +
    'Recent orders — both sealed bids revealed</div>' +
    '<table class="big-table" style="font-size:20px"><tr><th>Playing·Order</th><th>Size / Ceiling</th>' +
    '<th>Seat A bid</th><th>Seat B bid</th><th>Winner</th></tr>' +
    flat.map(function (e) {
      return "<tr><td>" + e.playing + "·" + e.orderIndex + "</td><td>" + e.size + "u / " + e.ceiling +
        " pts</td><td>" + (e.bidA === null ? "PASS" : e.bidA) + "</td><td>" +
        (e.bidB === null ? "PASS" : e.bidB) + "</td><td>" +
        (e.winnerBot ? escapeHtml(botDisplayName(e.winnerBot)) + " +" + e.profit : "nobody") + "</td></tr>";
    }).join("") + "</table></div>";
}

// ------------------------------------------------------------ Replay screen
function renderReplayScreen(root) {
  if (!appState.replayLog) {
    appState.replayLog = createDuelEngine(findBotById(appState.botA), findBotById(appState.botB), appState.seed);
  }
  var log = appState.replayLog;
  var flat = flattenDuelEvents(log);
  var event = flat[Math.max(0, Math.min(appState.replayStep, flat.length - 1))];
  var why = explainOrderResult(event, botDisplayName);
  root.innerHTML =
    '<div class="controls"><label>Bot A <select id="replay-bot-a">' + botOptionsHtml(log.botFirst, true) + "</select></label>" +
    '<label>Bot B <select id="replay-bot-b">' + botOptionsHtml(log.botSecond, true) + "</select></label>" +
    '<label>Seed <input type="text" id="replay-seed" value="' + escapeHtml(log.seed) + '"></label>' +
    '<button id="replay-load">Open replay from seed</button>' +
    '<button class="ghost" id="replay-back">⏮ Prev order</button>' +
    '<button class="ghost" id="replay-forward">Next order ⏭</button>' +
    "<span>Order step " + (appState.replayStep + 1) + " / 60</span></div>" +
    seedHashBannerHtml(log) + duelStageHtml(log, appState.replayStep) +
    '<div class="panel why-panel"><div class="why-title">Why this order ended this way</div>' +
    why.map(function (line) { return "<div>" + escapeHtml(line) + "</div>"; }).join("") + "</div>";
  document.getElementById("replay-load").onclick = function () {
    var a = document.getElementById("replay-bot-a").value;
    var b = document.getElementById("replay-bot-b").value;
    var seed = document.getElementById("replay-seed").value || "42";
    appState.replayLog = createDuelEngine(findBotById(a), findBotById(b), seed);
    appState.replayStep = 0;
    renderApp();
  };
  document.getElementById("replay-back").onclick = function () {
    appState.replayStep = Math.max(0, appState.replayStep - 1); renderApp();
  };
  document.getElementById("replay-forward").onclick = function () {
    appState.replayStep = Math.min(59, appState.replayStep + 1); renderApp();
  };
}

// ------------------------------------------------------------ Leaderboard
function computeRoundRobinLeaderboard(seeds) {
  var rows = {};
  BOT_ROSTER.forEach(function (bot) {
    rows[bot.id] = { bot: bot, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0, duels: 0 };
  });
  for (var i = 0; i < BOT_ROSTER.length; i++) {
    for (var j = i + 1; j < BOT_ROSTER.length; j++) {
      var first = BOT_ROSTER[i], second = BOT_ROSTER[j];
      // Both seat orders: each bot is named first once per seed.
      [[first, second], [second, first]].forEach(function (pair) {
        seeds.forEach(function (seed) {
          var log = createDuelEngine(pair[0], pair[1], seed);
          [pair[0], pair[1]].forEach(function (bot) {
            rows[bot.id].duels++;
            rows[bot.id].scoreSum += log.totals[bot.id];
          });
          if (log.winner === "draw") {
            rows[first.id].draws++; rows[second.id].draws++;
            rows[first.id].points += 1; rows[second.id].points += 1;
          } else {
            var loser = log.winner === first.id ? second : first;
            rows[log.winner].wins++; rows[log.winner].points += 3;
            rows[loser.id].losses++;
          }
        });
      });
    }
  }
  return Object.keys(rows).map(function (id) { return rows[id]; })
    .sort(function (a, b) { return b.points - a.points || (b.scoreSum / b.duels) - (a.scoreSum / a.duels); });
}

function renderLeaderboardScreen(root) {
  var rows = computeRoundRobinLeaderboard(LEADERBOARD_SEEDS);
  var duelsEach = rows[0].duels;
  root.innerHTML =
    '<div class="screen-title">Leaderboard — round robin, all built-in bots</div>' +
    '<div class="screen-sub">Every pair, both seat orders, fixed seeds ' + LEADERBOARD_SEEDS.join(", ") +
    " · " + duelsEach + " duels per bot · league points 3 win / 1 draw / 0 loss</div>" +
    '<div class="panel"><table class="big-table"><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th>' +
    "<th>Points</th><th>Avg score / duel</th></tr>" +
    rows.map(function (row, i) {
      return '<tr' + (i === 0 ? ' class="leader"' : "") + "><td>" + (i + 1) + "</td>" +
        '<td style="color:' + row.bot.color + '">' + escapeHtml(botDisplayName(row.bot.id)) + "</td>" +
        "<td>" + row.wins + "</td><td>" + row.draws + "</td><td>" + row.losses + "</td>" +
        "<td><b>" + row.points + "</b></td><td>" + (row.scoreSum / row.duels).toFixed(1) + " pts</td></tr>";
    }).join("") + "</table></div>" +
    '<div class="panel" style="margin-top:12px"><div class="why-title" style="font-size:24px;font-weight:800;color:#ffd76a">Bot styles</div>' +
    BOT_ROSTER.map(function (bot) {
      return '<div style="font-size:20px;line-height:1.5"><b style="color:' + bot.color + '">' +
        escapeHtml(botDisplayName(bot.id)) + "</b> — " + escapeHtml(bot.style) + "</div>";
    }).join("") + "</div>" + rulesStripHtml();
}

// ------------------------------------------------------------ Version comparison
function compareBotVersions(versionX, versionY, opponents, seeds) {
  var perOpponent = [];
  var changedOrders = [];
  var totalX = 0, totalY = 0, winsX = 0, winsY = 0, drawsX = 0, drawsY = 0;
  opponents.forEach(function (opponent) {
    var sumX = 0, sumY = 0;
    seeds.forEach(function (seed) {
      var logX = createDuelEngine(versionX, opponent, seed);
      var logY = createDuelEngine(versionY, opponent, seed);
      sumX += logX.totals[versionX.id]; sumY += logY.totals[versionY.id];
      if (logX.winner === versionX.id) winsX++; else if (logX.winner === "draw") drawsX++;
      if (logY.winner === versionY.id) winsY++; else if (logY.winner === "draw") drawsY++;
      var flatX = flattenDuelEvents(logX), flatY = flattenDuelEvents(logY);
      for (var i = 0; i < flatX.length; i++) {
        var xWon = flatX[i].winnerBot === versionX.id;
        var yWon = flatY[i].winnerBot === versionY.id;
        var xProfit = xWon ? flatX[i].profit : 0;
        var yProfit = yWon ? flatY[i].profit : 0;
        if (xWon !== yWon || xProfit !== yProfit) {
          changedOrders.push({
            opponent: opponent.id, seed: seed,
            playing: flatX[i].playing, orderIndex: flatX[i].orderIndex,
            xText: xWon ? "won +" + xProfit : "lost/none",
            yText: yWon ? "won +" + yProfit : "lost/none",
            delta: yProfit - xProfit
          });
        }
      }
    });
    totalX += sumX; totalY += sumY;
    perOpponent.push({ opponent: opponent, sumX: sumX, sumY: sumY, delta: sumY - sumX });
  });
  changedOrders.sort(function (a, b) { return Math.abs(b.delta) - Math.abs(a.delta); });
  return { perOpponent: perOpponent, changedOrders: changedOrders,
    totalX: totalX, totalY: totalY, delta: totalY - totalX,
    winsX: winsX, winsY: winsY, drawsX: drawsX, drawsY: drawsY };
}

function renderCompareScreen(root) {
  var versionX = findBotById(appState.compareX);
  var versionY = findBotById(appState.compareY);
  var opponents = [findBotById("sprint"), findBotById("marge"), findBotById("zufall-fix")];
  var result = compareBotVersions(versionX, versionY, opponents, COMPARE_SEEDS);
  var deltaHtml = function (d) {
    return '<span class="' + (d >= 0 ? "delta-good" : "delta-bad") + '">' + (d >= 0 ? "+" : "") + d + "</span>";
  };
  root.innerHTML =
    '<div class="screen-title">Version comparison — same opponents, same seeds</div>' +
    '<div class="controls"><label>Version X <select id="compare-x">' + botOptionsHtml(appState.compareX, true) + "</select></label>" +
    '<label>Version Y <select id="compare-y">' + botOptionsHtml(appState.compareY, true) + "</select></label>" +
    "<span>Opponents: Sprint, Marge, Zufall-fix · seeds " + COMPARE_SEEDS.join(", ") + "</span></div>" +
    '<div class="panel"><table class="big-table"><tr><th>Opponent</th><th>' + escapeHtml(versionX.name) +
    " total</th><th>" + escapeHtml(versionY.name) + " total</th><th>Delta (Y − X)</th></tr>" +
    result.perOpponent.map(function (row) {
      return "<tr><td>" + escapeHtml(botDisplayName(row.opponent.id)) + "</td><td>" + row.sumX +
        "</td><td>" + row.sumY + "</td><td>" + deltaHtml(row.delta) + "</td></tr>";
    }).join("") +
    '<tr class="leader"><td><b>ALL · wins ' + result.winsX + " → " + result.winsY + "</b></td><td><b>" +
    result.totalX + "</b></td><td><b>" + result.totalY + "</b></td><td>" + deltaHtml(result.delta) + "</td></tr>" +
    "</table></div>" +
    '<div class="panel" style="margin-top:12px"><div style="font-size:24px;font-weight:800;color:#ffd76a">' +
    "Orders whose result changed (" + result.changedOrders.length + " total, biggest swings first)</div>" +
    '<table class="big-table" style="font-size:20px"><tr><th>Vs</th><th>Seed</th><th>Playing·Order</th><th>' +
    escapeHtml(versionX.name) + "</th><th>" + escapeHtml(versionY.name) + "</th><th>Δ profit</th></tr>" +
    result.changedOrders.slice(0, 4).map(function (row) {
      return "<tr><td>" + escapeHtml(botDisplayName(row.opponent)) + "</td><td>" + row.seed + "</td><td>" +
        row.playing + "·" + row.orderIndex + "</td><td>" + row.xText + "</td><td>" + row.yText +
        "</td><td>" + deltaHtml(row.delta) + "</td></tr>";
    }).join("") + "</table></div>" +
    '<div class="dev-strip"><b>Developer:</b><code>bid(state) → integer | null</code>' +
    "<span>Export / import full duel JSON on the Developer tab — imported logs open in Replay.</span></div>";
  var onChange = function () {
    appState.compareX = document.getElementById("compare-x").value;
    appState.compareY = document.getElementById("compare-y").value;
    renderApp();
  };
  document.getElementById("compare-x").onchange = onChange;
  document.getElementById("compare-y").onchange = onChange;
}

// ------------------------------------------------------------ Developer page
function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

function importDuelLogJson(jsonText) {
  var parsed = JSON.parse(jsonText);
  if (!parsed || parsed.format !== "botarena-duel-log-v1" || !Array.isArray(parsed.playings) ||
      parsed.playings.length !== 2 || !parsed.seed || !parsed.hash) {
    throw new Error("Not a botarena-duel-log-v1 export");
  }
  // Recompute the hash over the log body to prove the import is untampered.
  var body = Object.assign({}, parsed);
  var claimed = body.hash;
  delete body.hash;
  if (hashDuelLog(body) !== claimed) throw new Error("Hash mismatch — log was modified");
  return parsed;
}

function renderDeveloperScreen(root) {
  if (!appState.duelLog) {
    appState.duelLog = createDuelEngine(findBotById(appState.botA), findBotById(appState.botB), appState.seed);
  }
  var log = appState.duelLog;
  root.innerHTML =
    '<div class="screen-title">Developer — bot interface &amp; duel log JSON</div>' +
    '<div class="screen-sub">A bot is one function. It sees only the order and its own capacity — never the opponent.</div>' +
    '<div class="two-col"><div><pre class="code-block">function myBotBid(state) {\n' +
    "  // state = { seed, playing, seat, orderIndex,\n" +
    "  //   ordersLeft, size, ceiling, cost,\n" +
    "  //   myCapacity, myScore }\n" +
    "  if (state.size &gt; state.myCapacity) return null; // pass\n" +
    "  return state.cost + 2; // integer bid\n" +
    "  // valid only if cost &lt; bid &lt;= ceiling\n" +
    "}</pre>" +
    '<div class="rules-strip">Add a bot: write a bid function like the one above, add ' +
    "<b>{id, name, version, color, style, bid}</b> to <b>BOT_ROSTER</b> in " +
    "<b>src/builtin-bots.js</b> — it instantly appears in Arena, Replay, Leaderboard and Compare. " +
    "Determinism: same seed + same two bots ⇒ identical log, identical hash " +
    "(seed " + escapeHtml(log.seed) + " → hash " + log.hash + ").</div></div>" +
    '<div><div style="font-size:20px;font-weight:800;margin-bottom:6px">Export current duel (seed ' +
    escapeHtml(log.seed) + ", hash " + log.hash + ")</div>" +
    '<textarea id="export-json" readonly>' + escapeHtml(exportDuelLogJson(log)) + "</textarea>" +
    '<div style="margin:8px 0"><button class="big-button" id="download-json">⬇ Download duel JSON</button></div>' +
    '<div style="font-size:20px;font-weight:800;margin:10px 0 6px">Import a duel log → opens in Replay</div>' +
    '<textarea id="import-json" placeholder="Paste a botarena-duel-log-v1 JSON export here"></textarea>' +
    '<div style="margin-top:8px"><button class="big-button" id="import-button">Import &amp; open replay</button> ' +
    '<span style="font-size:18px">' + escapeHtml(appState.importMessage) + "</span></div></div></div>";
  document.getElementById("download-json").onclick = function () {
    var blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "botarena-duel-seed-" + log.seed + "-" + log.hash + ".json";
    link.click();
    URL.revokeObjectURL(link.href);
  };
  document.getElementById("import-button").onclick = function () {
    try {
      appState.replayLog = importDuelLogJson(document.getElementById("import-json").value);
      appState.replayStep = 0;
      appState.importMessage = "Imported ✓ hash verified";
      appState.screen = "replay";
    } catch (error) {
      appState.importMessage = "Import failed: " + error.message;
    }
    renderApp();
  };
}

// ------------------------------------------------------------ App shell
function renderApp() {
  document.querySelectorAll("#screen-nav button").forEach(function (button) {
    button.classList.toggle("active", button.dataset.screen === appState.screen);
  });
  var root = document.getElementById("app-root");
  if (appState.screen === "replay") renderReplayScreen(root);
  else if (appState.screen === "leaderboard") renderLeaderboardScreen(root);
  else if (appState.screen === "compare") renderCompareScreen(root);
  else if (appState.screen === "developer") renderDeveloperScreen(root);
  else renderArenaScreen(root);
  window.__shotReady = true;
}

function initBotArenaFromUrl() {
  var params = new URLSearchParams(location.search);
  var screen = params.get("screen");
  if (["arena", "replay", "leaderboard", "compare", "developer"].indexOf(screen) >= 0) {
    appState.screen = screen;
  }
  if (params.get("botA")) appState.botA = params.get("botA");
  if (params.get("botB")) appState.botB = params.get("botB");
  if (params.get("seed")) appState.seed = params.get("seed");
  if (params.get("compareX")) appState.compareX = params.get("compareX");
  if (params.get("compareY")) appState.compareY = params.get("compareY");
  var step = parseInt(params.get("step") || "0", 10);
  if (!isNaN(step)) { appState.step = step; appState.replayStep = step; }
  document.querySelectorAll("#screen-nav button").forEach(function (button) {
    button.onclick = function () { stopArenaPlayback(); appState.screen = button.dataset.screen; renderApp(); };
  });
  renderApp();
}

document.addEventListener("DOMContentLoaded", initBotArenaFromUrl);
