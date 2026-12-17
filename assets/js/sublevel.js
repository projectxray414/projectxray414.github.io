// Sublevel: ride the elevator down by naming answers few people would.
// Three rounds of five mixed prompts. Answer lists and tiers: sublevel-data.js (generated).
(function () {
  "use strict";

  var ROUNDS = window.SUBLEVEL;
  var TIERS = [
    { name: "Common", pts: 10, sq: "🟦", quip: "Everyone pressed this button." },
    { name: "Uncommon", pts: 25, sq: "🟩", quip: "A few floors below the crowd." },
    { name: "Rare", pts: 50, sq: "🟥", quip: "Not many people ride this far." },
    { name: "Legendary", pts: 75, sq: "🟨", quip: "Hardly anyone knows this floor exists." },
    { name: "Mythical", pts: 100, sq: "🟪", quip: "The one answer we bet nobody would give." }
  ];
  var PER = 5, MAX = ROUNDS.length * PER * 100, MAXF = MAX / 10;
  var SECONDS = 30, FH = 92, SKY = 900;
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

  function floorName(f) { return f ? "B" + (f < 10 ? "0" + f : f) : "L"; }

  // ---------- the building ----------
  var stage = $("sl-stage"), world = $("sl-world");

  function buildWorld() {
    var props = ["door", "pipe", "lamp", "vent", "door", "exit", "pipe", "lamp"];
    var frag = document.createDocumentFragment();
    for (var f = 1; f <= MAXF + 4; f++) {
      var fl = el("div", "sl-fl");
      fl.style.top = (SKY + (f - 1) * FH) + "px";
      var light = Math.max(4, 24 - f * 0.14);
      fl.style.background = "hsl(220 " + Math.max(30, 48 - f * 0.12) + "% " + light + "%)";
      fl.appendChild(el("span", "sl-fl-n", floorName(f)));
      var p = props[(f * 7 + (f % 3)) % props.length];
      var prop = el("span", "sl-prop sl-" + p + (f % 2 ? " right" : ""));
      fl.appendChild(prop);
      frag.appendChild(fl);
    }
    world.appendChild(frag);
    world.style.height = (SKY + (MAXF + 5) * FH) + "px";
  }

  function carBottom() { return Math.round(stage.clientHeight * 0.64); }

  var shownFloor = 0, rideTimer;
  function place(f, ms) {
    stage.style.setProperty("--car-bottom", carBottom() + "px");
    world.style.transition = ms ? "transform " + ms + "ms cubic-bezier(0.45, 0, 0.2, 1)" : "none";
    world.style.transform = "translateY(" + (carBottom() - (SKY + f * FH)) + "px)";
  }

  // Doors close, the building slides up past the car, the display counts down, doors open.
  function ride(to, done) {
    var car = $("sl-car"), led = $("sl-floor");
    clearInterval(rideTimer);
    var from = shownFloor, steps = to - from;
    shownFloor = to;
    if (reduced || steps === 0) {
      place(to, 0);
      led.textContent = floorName(to);
      if (done) setTimeout(done, steps ? 300 : 0);
      return;
    }
    var ms = Math.min(2600, 700 + Math.abs(steps) * 45);
    car.classList.add("moving");
    setTimeout(function () {
      place(to, ms);
      var n = 0, ticks = Math.min(Math.abs(steps), 24);
      rideTimer = setInterval(function () {
        n += 1;
        led.textContent = floorName(Math.round(from + steps * n / ticks));
        if (n >= ticks) clearInterval(rideTimer);
      }, ms / ticks);
      setTimeout(function () {
        car.classList.remove("moving");
        if (done) setTimeout(done, 250);
      }, ms + 50);
    }, 260);
  }

  // ---------- state ----------
  var ri, qi, results, timer, deadline, answered;
  var form = $("sl-form"), input = $("sl-input"), say = $("sl-say");

  function timerOn() { return store("sl-timer") !== "off"; }
  function total() { return results.reduce(function (s, r) { return s + (r.tier ? TIERS[r.tier - 1].pts : 0); }, 0); }
  function floors() { return Math.floor(total() / 10); }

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
    $("sl-timer-toggle").checked = timerOn();
  }

  function start() {
    ri = 0; qi = 0; results = [];
    $("sl-floor").textContent = "L";
    var goUp = shownFloor > 0;
    if (goUp) { shownFloor = 0; place(0, reduced ? 0 : 900); }
    stage.scrollIntoView({ block: "start" });
    setTimeout(ask, goUp ? 950 : 0);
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
    $("sl-ring").hidden = !timerOn();
    if (timerOn()) {
      deadline = Date.now() + SECONDS * 1000;
      tick();
      timer = setInterval(tick, 200);
    }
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
    $("sl-end-floor").textContent = floorName(floors());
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
    var lines = ["Sublevel: " + floorName(floors()) + " · " + total() + "/" + MAX];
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
    shownFloor = 0;
    place(0, reduced ? 0 : 900);
    $("sl-floor").textContent = "L";
    $("sl-score").textContent = "0";
    intro();
  });
  $("sl-timer-toggle").addEventListener("change", function (e) { store("sl-timer", e.target.checked ? "on" : "off"); });
  window.addEventListener("resize", function () { place(shownFloor, 0); });

  buildWorld();
  place(0, 0);
  intro();
})();
