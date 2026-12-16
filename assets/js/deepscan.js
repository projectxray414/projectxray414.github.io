// Deep Scan: name an answer few people would. Rarer answers scan deeper.
// Answer lists and rarity tiers come from deepscan-data.js (generated).
(function () {
  "use strict";

  var GAMES = window.DEEPSCAN;
  var TIERS = [
    { name: "Cover page", pts: 10, sq: "⬜" },
    { name: "Recitals", pts: 25, sq: "🟦" },
    { name: "Articles", pts: 50, sq: "🟩" },
    { name: "Annexes", pts: 75, sq: "🟨" },
    { name: "Classified", pts: 100, sq: "🟥" }
  ];
  var SECONDS = 30;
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

  function layerFor(total) {
    return TIERS[Math.min(4, Math.floor(total / 100))].name;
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

  // ---------- state ----------
  var game, qi, results, timer, deadline, answered;

  var hub = $("ds-hub"), play = $("ds-play"), end = $("ds-end");
  var form = $("ds-form"), input = $("ds-input"), say = $("ds-say");

  function show(panel) {
    [hub, play, end].forEach(function (p) { p.hidden = p !== panel; });
  }

  function timerOn() { return store("ds-timer") !== "off"; }

  function renderHub() {
    var list = $("ds-games");
    list.textContent = "";
    GAMES.forEach(function (g) {
      var li = el("li", "ds-game");
      li.appendChild(el("h3", null, g.name));
      li.appendChild(el("p", null, g.blurb));
      var best = store("ds-best-" + g.id);
      li.appendChild(el("p", "ds-best", best ? "Your best: " + best + " of 500" : "Not played yet"));
      var b = el("button", "btn primary", "Play " + g.name);
      b.type = "button";
      b.addEventListener("click", function () { start(g); });
      li.appendChild(b);
      list.appendChild(li);
    });
    var t = $("ds-timer-toggle");
    t.checked = timerOn();
  }

  function start(g) {
    game = g; qi = 0; results = [];
    $("ds-game-name").textContent = g.name;
    show(play);
    ask();
    play.scrollIntoView({ block: "start" });
  }

  function total() {
    return results.reduce(function (s, r) { return s + (r.tier ? TIERS[r.tier - 1].pts : 0); }, 0);
  }

  function renderMeter() {
    var t = total();
    $("ds-depth").textContent = t;
    $("ds-meter-fill").style.width = (t / 5) + "%";
    $("ds-layer").textContent = layerFor(t);
  }

  function ask() {
    var q = game.qs[qi];
    answered = false;
    $("ds-count").textContent = "Prompt " + (qi + 1) + " of " + game.qs.length;
    $("ds-prompt").textContent = q.prompt;
    $("ds-hint").textContent = q.hint;
    $("ds-result").hidden = true;
    form.hidden = false;
    say.textContent = "";
    input.value = "";
    renderMeter();
    input.focus({ preventScroll: true });
    clearInterval(timer);
    var bar = $("ds-timer");
    bar.hidden = !timerOn();
    if (timerOn()) {
      deadline = Date.now() + SECONDS * 1000;
      tick();
      timer = setInterval(tick, 200);
    }
  }

  function tick() {
    var left = Math.max(0, deadline - Date.now());
    var secs = Math.ceil(left / 1000);
    $("ds-timer-fill").style.width = (left / (SECONDS * 10)) + "%";
    $("ds-timer").classList.toggle("low", secs <= 5);
    $("ds-secs").textContent = secs + "s";
    if (left <= 0) finish(null, "Time's up.");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (answered) return;
    var q = game.qs[qi];
    var raw = input.value;
    if (!raw.trim()) return;
    var v = judge(q, raw);
    if (v && v.reject) { flash(v.reject); return; }
    if (!v) { flash("Not on our list. Try another."); return; }
    finish(v, null);
  });

  function flash(msg) {
    say.textContent = msg;
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
    input.select();
  }

  $("ds-skip").addEventListener("click", function () { if (!answered) finish(null, "Skipped."); });

  function finish(v, missMsg) {
    answered = true;
    clearInterval(timer);
    var q = game.qs[qi];
    var r = { q: q, tier: 0, answer: null };
    if (v) {
      r.tier = q.answers[v.idx][1];
      r.answer = q.answers[v.idx][0];
      r.fuzzy = v.fuzzy;
    }
    results.push(r);
    form.hidden = true;
    say.textContent = "";
    renderMeter();
    renderResult(r, missMsg);
  }

  function renderResult(r, missMsg) {
    var q = r.q, box = $("ds-result");
    box.textContent = "";
    box.hidden = false;
    var head = el("div", "ds-verdict");
    if (r.tier) {
      var t = TIERS[r.tier - 1];
      head.appendChild(el("span", "ds-tier t" + r.tier, t.name));
      head.appendChild(el("span", "ds-pts", "+" + t.pts));
      box.appendChild(head);
      box.appendChild(el("p", "ds-answer", (r.fuzzy ? "Counted as " : "") + r.answer));
    } else {
      head.appendChild(el("span", "ds-tier t0", "No scan"));
      head.appendChild(el("span", "ds-pts", "+0"));
      box.appendChild(head);
      box.appendChild(el("p", "ds-answer", missMsg || "Missed."));
    }

    var deeper = shuffle(q.answers.filter(function (a) {
      return r.tier === 5 ? a[1] === 5 && a[0] !== r.answer : a[1] > Math.max(r.tier, 3);
    })).slice(0, 3);
    if (!r.tier) {
      var easy = q.answers.filter(function (a) { return a[1] === 1; });
      if (easy.length) deeper = [easy[Math.floor(Math.random() * easy.length)]].concat(deeper.slice(0, 2));
    }
    if (deeper.length) {
      var p = el("p", "ds-deeper");
      p.appendChild(document.createTextNode(r.tier === 5 ? "Other classified answers: " : r.tier ? "Deeper answers: " : "You could have said: "));
      deeper.forEach(function (a, i) {
        if (i) p.appendChild(document.createTextNode(", "));
        p.appendChild(el("b", "tc" + a[1], a[0]));
      });
      box.appendChild(p);
    }

    var all = el("details", "ds-all");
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

    var next = el("button", "btn primary", qi + 1 < game.qs.length ? "Next prompt" : "See your scan");
    next.type = "button";
    next.addEventListener("click", function () {
      qi += 1;
      if (qi < game.qs.length) ask(); else done();
    });
    box.appendChild(next);
    next.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest" });
  }

  function done() {
    var t = total();
    var key = "ds-best-" + game.id;
    var best = Number(store(key) || 0);
    if (t > best) store(key, String(t));
    $("ds-end-total").textContent = t;
    $("ds-end-layer").textContent = layerFor(t);
    $("ds-end-best").textContent = t > best ? (best ? "A new best." : "") : "Your best: " + best + " of 500.";
    var list = $("ds-end-list");
    list.textContent = "";
    results.forEach(function (r) {
      var li = el("li");
      li.appendChild(el("span", "ds-q", r.q.prompt));
      li.appendChild(el("span", "ds-a", r.answer || "No answer"));
      li.appendChild(el("span", "ds-tier t" + r.tier, r.tier ? TIERS[r.tier - 1].name : "No scan"));
      list.appendChild(li);
    });
    $("ds-share-msg").textContent = "";
    show(end);
    $("ds-end-h").focus();
    end.scrollIntoView({ block: "start" });
  }

  function shareText() {
    var sq = results.map(function (r) { return r.tier ? TIERS[r.tier - 1].sq : "⬛"; }).join("");
    return "PXR Deep Scan: " + game.name + "\n" + sq + " " + total() + "/500\nhttps://projectxray414.github.io/play.html";
  }

  $("ds-share").addEventListener("click", function () {
    var text = shareText(), msg = $("ds-share-msg");
    if (navigator.share) {
      navigator.share({ text: text }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { msg.textContent = "Copied to your clipboard."; },
        function () { msg.textContent = text; });
    } else {
      msg.textContent = text;
    }
  });
  $("ds-again").addEventListener("click", function () { start(game); });
  $("ds-menu").addEventListener("click", function () { renderHub(); show(hub); hub.scrollIntoView({ block: "start" }); });
  $("ds-quit").addEventListener("click", function () { clearInterval(timer); renderHub(); show(hub); });
  $("ds-timer-toggle").addEventListener("change", function (e) { store("ds-timer", e.target.checked ? "on" : "off"); });

  document.documentElement.classList.add("js");
  renderHub();
  show(hub);
})();
