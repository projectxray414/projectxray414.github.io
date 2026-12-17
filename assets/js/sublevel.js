// Sublevel: ride the elevator down by naming answers few people would.
// Three rounds of five mixed prompts. Answer lists and tiers: sublevel-data.js (generated).
(function () {
  "use strict";

  var ROUNDS = window.SUBLEVEL;
  var TIERS = [
    { name: "Common", pts: 10, fl: 4, sq: "🟦", quip: "Everyone pressed this button." },
    { name: "Uncommon", pts: 25, fl: 10, sq: "🟩", quip: "A few floors below the crowd." },
    { name: "Rare", pts: 50, fl: 25, sq: "🟥", quip: "Not many people ride this far." },
    { name: "Legendary", pts: 75, fl: 50, sq: "🟨", quip: "Hardly anyone knows this floor exists." },
    { name: "Mythical", pts: 100, fl: 100, sq: "🟪", quip: "The one answer we bet nobody would give." }
  ];
  // Each zone starts at a floor and has its own look (.z-<id> in styles.css).
  var ZONES = [
    [0, "lobby", "Lobby"], [1, "parking", "Parking"], [15, "mail", "Mailroom"], [60, "records", "Records"],
    [150, "archives", "Archives"], [350, "servers", "Server Room"], [600, "vault", "Vault"],
    [900, "storage", "Deep Storage"], [1200, "classified", "Classified"]
  ];
  var PER = 5, MAX = ROUNDS.length * PER * 100;
  var SECONDS = 20, FH = 92, SKY = 900;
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

  // Returns {idx} for an accepted answer, {reject: message}, or null.
  function judge(q, raw) {
    var text = raw;
    if (q.mode === "git") text = text.replace(/^\s*git[\s-]+(?=\S)/i, "");
    if (q.mode === "http") {
      var m = text.match(/^\s*(\d{3})\b/);
      if (m) text = m[1];
    }
    var key = norm(text);
    if (!key) return null;
    if (key in q.keys) return { idx: q.keys[key] };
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
    return hit >= 0 && !tie ? { idx: hit } : null;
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

  function zoneOf(f) {
    var z = ZONES[0];
    for (var i = 0; i < ZONES.length; i++) if (f >= ZONES[i][0]) z = ZONES[i];
    return z;
  }
  function isZoneStart(f) { return f > 0 && ZONES.some(function (z) { return z[0] === f; }); }

  // ---------- the building ----------
  // Only the floors on screen exist: a small pool of floor elements is moved every frame,
  // so a 1,500-floor ride costs the same as a 5-floor one.
  var stage = $("sl-stage"), skyTop = $("sl-top"), shaft = $("sl-shaftcol"), pool = [];
  var pos = 0, anim = 0;
  var PROPS = ["a", "b", "c", "b", "a", "c"];

  function carBottom() { return Math.round(stage.clientHeight * 0.64); }

  function ensurePool() {
    var need = Math.ceil(stage.clientHeight / FH) + 3;
    while (pool.length < need) {
      var fl = el("div", "sl-fl");
      fl.appendChild(el("span", "sl-prop"));
      fl.appendChild(el("span", "sl-zsign"));
      $("sl-floors").appendChild(fl);
      pool.push(fl);
    }
  }

  function draw() {
    var cb = carBottom(), H = stage.clientHeight;
    stage.style.setProperty("--car-bottom", cb + "px");
    var ground = cb - pos * FH;
    skyTop.style.transform = "translateY(" + (ground - SKY) + "px)";
    skyTop.hidden = ground < -20;
    var shaftTop = Math.max(0, ground);
    shaft.style.top = shaftTop + "px";
    shaft.style.setProperty("--beam", (((ground - shaftTop) % FH) + FH) % FH + "px");
    var first = Math.max(1, Math.floor(pos - cb / FH));
    for (var i = 0; i < pool.length; i++) {
      var f = first + i, fl = pool[i];
      var y = cb + (f - 1 - pos) * FH;
      if (y > H || y < -FH) { fl.hidden = true; continue; }
      fl.hidden = false;
      fl.style.transform = "translateY(" + y + "px)";
      if (fl._f !== f) {
        fl._f = f;
        var z = zoneOf(f);
        fl.className = "sl-fl z-" + z[1] + (f % 2 ? " odd" : "");
        fl.firstChild.className = "sl-prop p-" + PROPS[(f * 5 + (f >> 2)) % PROPS.length] + (f % 3 ? " right" : "");
        fl.lastChild.textContent = isZoneStart(f) ? z[2] : "";
      }
    }
    $("sl-zone").textContent = zoneOf(Math.round(pos))[2];
  }

  // Doors close, the building slides up past the car, doors open.
  function ride(to, done) {
    var car = $("sl-car"), from = pos;
    cancelAnimationFrame(anim);
    if (reduced || to === from) {
      pos = to; draw();
      if (done) setTimeout(done, to === from ? 0 : 300);
      return;
    }
    var ms = Math.min(3400, 900 + Math.abs(to - from) * 22);
    car.classList.add("moving");
    setTimeout(function () {
      var t0 = performance.now();
      (function frame(now) {
        var k = Math.min(1, (now - t0) / ms);
        var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        pos = from + (to - from) * e;
        draw();
        if (k < 1) { anim = requestAnimationFrame(frame); return; }
        pos = to; draw();
        car.classList.remove("moving");
        if (done) setTimeout(done, 280);
      })(t0);
    }, 260);
  }

  // ---------- state ----------
  var ri, qi, results, timer, deadline, answered;
  var form = $("sl-form"), input = $("sl-input"), say = $("sl-say");

  function total() { return results.reduce(function (s, r) { return s + (r.tier ? TIERS[r.tier - 1].pts : 0); }, 0); }
  function floors() { return results.reduce(function (s, r) { return s + (r.tier ? TIERS[r.tier - 1].fl : 0); }, 0); }

  function mode(m) {
    stage.setAttribute("data-mode", m);
    ["sl-intro", "sl-card", "sl-result", "sl-break", "sl-end"].forEach(function (id) { $(id).hidden = true; });
    form.hidden = true;
    $("sl-next").hidden = true;
    $("sl-plate").hidden = true;
  }

  function squares(list, into) {
    into.textContent = "";
    for (var i = 0; i < PER; i++) {
      var r = list[i];
      into.appendChild(el("span", "sl-sq" + (r ? " t" + (r.tier || 0) : "") + (i === list.length && into.id === "sl-progress" ? " now" : "")));
    }
  }

  function hud() {
    $("sl-score").textContent = total().toLocaleString("en-US");
    $("sl-round").textContent = "ROUND " + (ri + 1) + " OF " + ROUNDS.length;
    squares(roundResults(ri), $("sl-progress"));
  }

  function roundResults(r) { return results.filter(function (x) { return x.round === r; }); }

  function intro() {
    mode("intro");
    $("sl-intro").hidden = false;
    var best = store("sl-best");
    $("sl-best").textContent = best ? "Your best: " + Number(best).toLocaleString("en-US") + " of " + MAX.toLocaleString("en-US") : "";
  }

  function start() {
    ri = 0; qi = 0; results = [];
    stage.scrollIntoView({ block: "start" });
    if (pos > 0) ride(0, ask); else ask();
  }

  function ask() {
    var q = ROUNDS[ri][qi];
    answered = false;
    mode("ask");
    hud();
    $("sl-card").hidden = false;
    $("sl-count").textContent = "PROMPT " + (qi + 1) + " OF " + PER;
    $("sl-prompt").textContent = q.prompt;
    form.hidden = false;
    say.textContent = "";
    input.value = "";
    input.focus({ preventScroll: true });
    clearInterval(timer);
    deadline = Date.now() + SECONDS * 1000;
    tick();
    timer = setInterval(tick, 200);
  }

  function tick() {
    var left = Math.max(0, deadline - Date.now()), secs = Math.ceil(left / 1000);
    $("sl-ring-arc").style.strokeDashoffset = String(100 - left / (SECONDS * 10));
    $("sl-ring").classList.toggle("low", secs <= 5);
    $("sl-secs").textContent = secs;
    if (left <= 0) finish(null, "Time's up");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (answered || !input.value.trim()) return;
    var v = judge(ROUNDS[ri][qi], input.value);
    if (v && v.reject) return flash(v.reject);
    if (!v) return flash("“" + input.value.trim() + "” isn't on our list. Try again.");
    finish(v, null);
  });

  function flash(msg) {
    say.textContent = msg;
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
    input.select();
  }

  $("sl-skip").addEventListener("click", function () { if (!answered) finish(null, "Skipped"); });

  function finish(v, missMsg) {
    answered = true;
    clearInterval(timer);
    input.blur();
    var q = ROUNDS[ri][qi];
    var r = { round: ri, tier: 0, answer: null };
    if (v) { r.tier = q.answers[v.idx][1]; r.answer = q.answers[v.idx][0]; }
    var before = floors();
    results.push(r);
    mode("ride");
    hud();
    if (r.answer) {
      $("sl-plate").textContent = "“" + r.answer + "”";
      $("sl-plate").hidden = false;
    }
    ride(floors(), function () { result(r, missMsg, floors() - before, q); });
  }

  function result(r, missMsg, drop, q) {
    mode("result");
    var box = $("sl-result");
    box.hidden = false;
    box.textContent = "";
    if (r.tier) {
      var t = TIERS[r.tier - 1];
      box.appendChild(el("p", "sl-big tc" + r.tier, t.name));
      box.appendChild(el("p", "sl-ans", "“" + r.answer + "”"));
      var line = el("p", "sl-line");
      line.appendChild(el("b", "tc" + r.tier, "+" + t.pts + " PTS"));
      line.appendChild(document.createTextNode(" · down " + drop + (drop === 1 ? " floor" : " floors")));
      box.appendChild(line);
      box.appendChild(el("p", "sl-quip", r.tier === 5 ? "You found the mythical answer. " + q.myth[1] : t.quip));
    } else {
      box.appendChild(el("p", "sl-big t0c", missMsg || "Missed"));
      box.appendChild(el("p", "sl-quip", "The doors stay shut."));
    }
    var last = qi + 1 === PER;
    var btn = $("sl-next");
    btn.textContent = last ? (ri + 1 === ROUNDS.length ? "SEE YOUR RUN ▼" : "END OF ROUND ▼") : "NEXT ▼";
    btn.hidden = false;
    btn.onclick = function () {
      if (!last) { qi += 1; ask(); }
      else if (ri + 1 === ROUNDS.length) { end(); }
      else { roundBreak(); }
    };
    btn.focus({ preventScroll: true });
  }

  function roundBreak() {
    mode("break");
    var mine = roundResults(ri);
    var pts = mine.reduce(function (s, r) { return s + (r.tier ? TIERS[r.tier - 1].pts : 0); }, 0);
    $("sl-break").hidden = false;
    $("sl-break-h").textContent = "ROUND " + (ri + 1) + " COMPLETE";
    $("sl-break-pts").textContent = "+" + pts + " this round";
    squares(mine, $("sl-break-sq"));
    var btn = $("sl-next");
    btn.textContent = "ROUND " + (ri + 2) + " ▼";
    btn.hidden = false;
    btn.onclick = function () { ri += 1; qi = 0; ask(); };
    btn.focus({ preventScroll: true });
  }

  function end() {
    mode("end");
    var t = total(), best = Number(store("sl-best") || 0);
    if (t > best) store("sl-best", String(t));
    $("sl-end").hidden = false;
    $("sl-end-floor").textContent = zoneOf(floors())[2];
    $("sl-end-depth").textContent = floors().toLocaleString("en-US") + " floors down";
    $("sl-end-total").textContent = t.toLocaleString("en-US");
    $("sl-end-best").textContent = t > best ? (best ? "A new best." : "") : "Your best: " + best.toLocaleString("en-US");
    var rows = $("sl-end-sq");
    rows.textContent = "";
    ROUNDS.forEach(function (_, i) {
      var row = el("div", "sl-sqs");
      squares(roundResults(i), row);
      rows.appendChild(row);
    });
    $("sl-share-msg").textContent = "";
    $("sl-end-h").focus({ preventScroll: true });
  }

  function shareText() {
    var lines = ["Sublevel: reached the " + zoneOf(floors())[2] + " · " + total() + "/" + MAX];
    ROUNDS.forEach(function (_, i) {
      lines.push(roundResults(i).map(function (r) { return r.tier ? TIERS[r.tier - 1].sq : "⬛"; }).join(""));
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
  $("sl-quit").addEventListener("click", function () {
    clearInterval(timer);
    $("sl-score").textContent = "0";
    intro();
    ride(0);
  });
  window.addEventListener("resize", function () { ensurePool(); draw(); });

  ensurePool();
  draw();
  intro();
})();
