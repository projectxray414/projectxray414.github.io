// Sublevel: ride the elevator down by naming answers few people would.
// Three games in a row, five prompts each. Answer lists and tiers: sublevel-data.js (generated).
(function () {
  "use strict";

  var GAMES = window.SUBLEVEL;
  var TIERS = [
    { name: "Common", pts: 10, sq: "🟦" },
    { name: "Uncommon", pts: 25, sq: "🟩" },
    { name: "Rare", pts: 50, sq: "🟥" },
    { name: "Legendary", pts: 75, sq: "🟨" },
    { name: "Mythical", pts: 100, sq: "🟪" }
  ];
  var ZONES = [[0, "Lobby"], [1, "Parking"], [10, "Mailroom"], [25, "Records"], [50, "Archives"], [80, "Vault"], [110, "The Deep Stacks"]];
  var MAX = GAMES.length * 500;
  var SECONDS = 30;
  var PX_PER_FLOOR = 48;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (id) { return document.getElementById(id); };

  var FOLD = { "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "đ": "d", "ł": "l", "ı": "i", "&": " and " };
  // Must match norm() in build.py.
  function norm(s) {
    s = s.toLowerCase().replace(/[øæœßđłı&]/g, function (c) { return FOLD[c]; });
    s = s.normalize("NFD").replace(/\p{M}/gu, "");
    s = s.replace(/[^a-z0-9+#]+/g, " ").trim().replace(/^the /, "");
    return s.replace(/ /g, "");
  }

  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var best = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  // Returns {idx, fuzzy} for an accepted answer, {reject: message}, or null.
  function judge(q, raw) {
    var text = raw;
    if (q.mode === "git") text = text.replace(/^\s*git[\s-]+(?=\S)/i, "");
    if (q.mode === "http") {
      var m = text.match(/^\s*(\d{3})\b/);
      if (m) text = m[1];
    }
    var key = norm(text);
    if (!key) return null;
    if (key in q.keys) return { idx: q.keys[key], fuzzy: false };
    if (key in q.rejects) return { reject: q.rejects[key] };
    if (key.length < 5 || /^\d+$/.test(key)) return null;
    var max = key.length >= 9 ? 2 : 1, hit = -1, hitDist = max + 1, tie = false;
    for (var k in q.keys) {
      if (k.length < 4) continue;
      var d = lev(key, k, max);
      if (d > max) continue;
      if (d < hitDist) { hit = q.keys[k]; hitDist = d; tie = false; }
      else if (d === hitDist && q.keys[k] !== hit) tie = true;
    }
    return hit >= 0 && !tie ? { idx: hit, fuzzy: true } : null;
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, val);
    } catch (e) { return null; }
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function floorName(f) { return f ? "B" + (f < 10 ? "0" + f : f) : "L"; }
  function zone(f) {
    var z = ZONES[0][1];
    ZONES.forEach(function (p) { if (f >= p[0]) z = p[1]; });
    return z;
  }

  // ---------- state ----------
  var gi, qi, results, timer, deadline, answered, shownFloor = 0, rideTimer;

  var intro = $("sl-intro"), play = $("sl-play"), end = $("sl-end");
  var form = $("sl-form"), input = $("sl-input"), say = $("sl-say"), box = $("sl-result");

  function show(panel) { [intro, play, end].forEach(function (p) { p.hidden = p !== panel; }); }
  function timerOn() { return store("sl-timer") !== "off"; }

  function points(list) {
    return list.reduce(function (s, r) { return s + (r.tier ? TIERS[r.tier - 1].pts : 0); }, 0);
  }
  function total() { return points(results); }
  function floors() { return Math.floor(total() / 10); }

  // Elevator: doors close, the shaft slides, the floor display counts down, doors open.
  function ride(to, instant) {
    var car = $("sl-car"), led = $("sl-floor"), shaft = $("sl-shaft");
    clearInterval(rideTimer);
    var from = shownFloor;
    shownFloor = to;
    shaft.style.setProperty("--y", (-to * PX_PER_FLOOR) + "px");
    $("sl-zone").textContent = zone(to);
    $("sl-score").textContent = total().toLocaleString("en-US");
    if (instant || reduced || to === from) {
      led.textContent = floorName(to);
      car.classList.remove("moving");
      shaft.classList.toggle("still", true);
      return;
    }
    shaft.classList.remove("still");
    car.classList.add("moving");
    var steps = to - from, ms = Math.min(1600, 500 + steps * 60), step = 0;
    shaft.style.setProperty("--ride", ms + "ms");
    rideTimer = setInterval(function () {
      step += 1;
      led.textContent = floorName(from + Math.round(steps * step / 12));
      if (step >= 12) {
        clearInterval(rideTimer);
        led.textContent = floorName(to);
        setTimeout(function () { car.classList.remove("moving"); }, 120);
      }
    }, ms / 12);
  }

  function renderIntro() {
    var best = store("sl-best");
    $("sl-best").textContent = best ? "Your best: " + Number(best).toLocaleString("en-US") + " of " + MAX.toLocaleString("en-US") + "." : "";
    $("sl-timer-toggle").checked = timerOn();
  }

  function start() {
    gi = 0; qi = 0; results = [];
    show(play);
    ride(0, true);
    beginGame();
    play.scrollIntoView({ block: "start" });
  }

  function beginGame() {
    qi = 0;
    $("sl-game").textContent = GAMES[gi].name;
    ask();
  }

  function ask() {
    var q = GAMES[gi].qs[qi];
    answered = false;
    $("sl-count").textContent = "Game " + (gi + 1) + " of " + GAMES.length + " · Prompt " + (qi + 1) + " of 5";
    $("sl-ask").hidden = false;
    $("sl-prompt").textContent = q.prompt;
    $("sl-hint").textContent = q.hint;
    box.hidden = true;
    form.hidden = false;
    say.textContent = "";
    input.value = "";
    input.focus({ preventScroll: true });
    clearInterval(timer);
    $("sl-timer").hidden = !timerOn();
    if (timerOn()) {
      deadline = Date.now() + SECONDS * 1000;
      tick();
      timer = setInterval(tick, 200);
    }
  }

  function tick() {
    var left = Math.max(0, deadline - Date.now()), secs = Math.ceil(left / 1000);
    $("sl-timer-fill").style.width = (left / (SECONDS * 10)) + "%";
    $("sl-timer").classList.toggle("low", secs <= 5);
    $("sl-secs").textContent = secs + "s";
    if (left <= 0) finish(null, "Time's up.");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (answered || !input.value.trim()) return;
    var v = judge(GAMES[gi].qs[qi], input.value);
    if (v && v.reject) return flash(v.reject);
    if (!v) return flash("Not on our list. Try another.");
    finish(v, null);
  });

  function flash(msg) {
    say.textContent = msg;
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
    input.select();
  }

  $("sl-skip").addEventListener("click", function () { if (!answered) finish(null, "Skipped."); });

  function finish(v, missMsg) {
    answered = true;
    clearInterval(timer);
    var q = GAMES[gi].qs[qi];
    var r = { q: q, game: gi, tier: 0, answer: null };
    if (v) {
      r.tier = q.answers[v.idx][1];
      r.answer = q.answers[v.idx][0];
      r.fuzzy = v.fuzzy;
    }
    var before = floors();
    results.push(r);
    form.hidden = true;
    say.textContent = "";
    ride(floors());
    renderResult(r, missMsg, floors() - before);
  }

  function renderResult(r, missMsg, drop) {
    var q = r.q;
    box.textContent = "";
    box.hidden = false;
    var head = el("div", "sl-verdict");
    if (r.tier) {
      var t = TIERS[r.tier - 1];
      head.appendChild(el("span", "sl-tier t" + r.tier, t.name));
      head.appendChild(el("span", "sl-pts", "+" + t.pts));
      head.appendChild(el("span", "sl-drop", "▼ " + drop + (drop === 1 ? " floor" : " floors")));
      box.appendChild(head);
      box.appendChild(el("p", "sl-answer", (r.fuzzy ? "Counted as " : "") + r.answer));
    } else {
      head.appendChild(el("span", "sl-tier t0", "No answer"));
      head.appendChild(el("span", "sl-pts", "+0"));
      box.appendChild(head);
      box.appendChild(el("p", "sl-answer", missMsg || "Missed."));
    }

    var myth = el("p", "sl-myth");
    if (r.tier === 5) {
      myth.appendChild(el("b", null, "You found the mythical answer. "));
    } else {
      myth.appendChild(document.createTextNode("Mythical answer: "));
      myth.appendChild(el("b", null, q.myth[0]));
      myth.appendChild(document.createTextNode(". "));
    }
    myth.appendChild(document.createTextNode(q.myth[1]));
    box.appendChild(myth);

    if (r.tier < 4) {
      var legend = shuffle(q.answers.filter(function (a) { return a[1] === 4 && a[0].length > 2; })).slice(0, 3);
      if (legend.length) {
        var p = el("p", "sl-deeper");
        p.appendChild(document.createTextNode("Legendary answers: "));
        legend.forEach(function (a, i) {
          if (i) p.appendChild(document.createTextNode(", "));
          p.appendChild(el("b", "tc4", a[0]));
        });
        box.appendChild(p);
      }
    }

    var all = el("details", "sl-all");
    all.appendChild(el("summary", null, "See all " + q.answers.length + " accepted answers"));
    for (var t2 = 1; t2 <= 5; t2++) {
      var names = q.answers.filter(function (a) { return a[1] === t2; }).map(function (a) { return a[0]; });
      if (!names.length) continue;
      var row = el("p");
      row.appendChild(el("b", "tc" + t2, TIERS[t2 - 1].name + " (" + names.length + "): "));
      row.appendChild(document.createTextNode(names.join(", ")));
      all.appendChild(row);
    }
    box.appendChild(all);

    var last = qi + 1 === GAMES[gi].qs.length;
    var next = el("button", "btn primary", last ? "Finish " + GAMES[gi].name : "Next prompt");
    next.type = "button";
    next.addEventListener("click", function () {
      if (!last) { qi += 1; ask(); } else { gameDone(); }
    });
    box.appendChild(next);
    next.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest" });
  }

  function summaryList(list) {
    var ul = el("ul", "sl-list");
    list.forEach(function (r) {
      var li = el("li");
      li.appendChild(el("span", "sl-q", r.q.prompt));
      li.appendChild(el("span", "sl-a", r.answer || "No answer"));
      li.appendChild(el("span", "sl-tier t" + r.tier, r.tier ? TIERS[r.tier - 1].name : "No answer"));
      ul.appendChild(li);
    });
    return ul;
  }

  function gameResults(g) { return results.filter(function (r) { return r.game === g; }); }

  function gameDone() {
    var mine = gameResults(gi);
    if (gi + 1 === GAMES.length) return done();
    $("sl-ask").hidden = true;
    $("sl-timer").hidden = true;
    box.textContent = "";
    box.hidden = false;
    var h = el("h3", "sl-break", GAMES[gi].name + " complete: " + points(mine) + " of 500");
    h.tabIndex = -1;
    box.appendChild(h);
    box.appendChild(summaryList(mine));
    var nextGame = GAMES[gi + 1];
    box.appendChild(el("p", "muted", "Next stop: " + nextGame.name + ". " + nextGame.blurb));
    var b = el("button", "btn primary", "Start " + nextGame.name);
    b.type = "button";
    b.addEventListener("click", function () { gi += 1; beginGame(); });
    box.appendChild(b);
    h.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest" });
  }

  function done() {
    var t = total(), best = Number(store("sl-best") || 0);
    if (t > best) store("sl-best", String(t));
    $("sl-end-total").textContent = t.toLocaleString("en-US");
    $("sl-end-floor").textContent = floorName(floors()) + ", " + zone(floors());
    $("sl-end-best").textContent = t > best ? (best ? "A new best." : "") : "Your best: " + best.toLocaleString("en-US") + ".";
    var games = $("sl-end-games");
    games.textContent = "";
    GAMES.forEach(function (g, i) {
      var mine = gameResults(i);
      var sec = el("div", "sl-end-game");
      sec.appendChild(el("h3", null, g.name + ": " + points(mine) + " of 500"));
      sec.appendChild(summaryList(mine));
      games.appendChild(sec);
    });
    $("sl-share-msg").textContent = "";
    show(end);
    $("sl-end-h").focus();
    end.scrollIntoView({ block: "start" });
  }

  function shareText() {
    var lines = ["Sublevel: reached " + floorName(floors()) + " with " + total() + "/" + MAX];
    GAMES.forEach(function (g, i) {
      lines.push(gameResults(i).map(function (r) { return r.tier ? TIERS[r.tier - 1].sq : "⬛"; }).join("") + " " + g.name);
    });
    lines.push("https://projectxray414.github.io/play.html");
    return lines.join("\n");
  }

  $("sl-share").addEventListener("click", function () {
    var text = shareText(), msg = $("sl-share-msg");
    if (navigator.share) {
      navigator.share({ text: text }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { msg.textContent = "Copied to your clipboard."; },
        function () { msg.textContent = text; });
    } else {
      msg.textContent = text;
    }
  });
  $("sl-start").addEventListener("click", start);
  $("sl-again").addEventListener("click", start);
  $("sl-quit").addEventListener("click", function () { clearInterval(timer); renderIntro(); show(intro); });
  $("sl-timer-toggle").addEventListener("change", function (e) { store("sl-timer", e.target.checked ? "on" : "off"); });

  renderIntro();
  show(intro);
})();
