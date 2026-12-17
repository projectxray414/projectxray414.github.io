// Sublevel: ride the elevator down by naming answers few people would.
// Endless games of five prompts drawn from a pool. Answer lists and tiers: sublevel-data.js (generated).
(function () {
  "use strict";

  var POOL = window.SUBLEVEL, FIRST = window.SUBLEVEL_FIRST;
  var TIERS = [
    { name: "Common", pts: 10, fl: 4, sq: "🟦", quip: "Everyone pressed this button." },
    { name: "Uncommon", pts: 25, fl: 10, sq: "🟩", quip: "A few floors below the crowd." },
    { name: "Rare", pts: 50, fl: 25, sq: "🟥", quip: "Not many people ride this far." },
    { name: "Legendary", pts: 75, fl: 50, sq: "🟨", quip: "Hardly anyone knows this floor exists." },
    { name: "Mythical", pts: 100, fl: 100, sq: "🟪", quip: "The one answer we bet nobody would give." }
  ];
  // Each zone starts at a floor and has its own look (.z-<id> in styles.css).
  var ZONES = [
    [0, "lobby", "Lobby"], [1, "parking", "Parking"], [10, "mail", "Mailroom"], [30, "records", "Records"],
    [70, "archives", "Archives"], [130, "servers", "Server Room"], [220, "vault", "Vault"],
    [320, "storage", "Deep Storage"], [420, "classified", "Classified"]
  ];
  var PER = 5, MAX = PER * 100;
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

  // On the start screen the building sits just below the menu; in play the car rides at about two thirds.
  var cbOverride = null;
  function carBottom() {
    var h = stage.clientHeight, normal = Math.round(h * (h < 560 ? 0.66 : 0.64));
    if (stage.getAttribute("data-mode") !== "intro") return normal;
    var menuEnd = $("sl-start").getBoundingClientRect().bottom - stage.getBoundingClientRect().top + 56;
    return Math.round(Math.min(h - 24, Math.max(normal, menuEnd + 175)));  // the lobby and pulley stand 160px tall
  }

  // Slide the building between its start-screen and in-play heights.
  function settle(from, done) {
    var to = carBottom();
    if (reduced || Math.abs(to - from) < 2) { cbOverride = null; draw(); return done && done(); }
    var t0 = performance.now();
    (function step(now) {
      var k = Math.min(1, (now - t0) / 550), e = 1 - Math.pow(1 - k, 3);
      cbOverride = from + (to - from) * e;
      draw();
      if (k < 1) requestAnimationFrame(step); else { cbOverride = null; draw(); if (done) done(); }
    })(t0);
  }

  function fit() {
    stage.classList.toggle("short", stage.clientHeight < 560);
    ensurePool();
    draw();
  }

  function ensurePool() {
    var need = Math.ceil(stage.clientHeight / FH) + 3;
    while (pool.length < need) {
      var fl = el("div", "sl-fl");
      fl.appendChild(el("span", "sl-zsign"));
      $("sl-floors").appendChild(fl);
      pool.push(fl);
    }
  }

  function draw() {
    var cb = cbOverride != null ? Math.round(cbOverride) : carBottom(), H = stage.clientHeight;
    stage.style.setProperty("--car-bottom", cb + "px");
    stage.style.setProperty("--depth", Math.round(pos * FH) + "px");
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
        fl.className = "sl-fl z-" + z[1] + " v" + (f * 3) % 4;
        fl.style.setProperty("--sx", (f * 67) % 160 + "px");
        fl.lastChild.textContent = isZoneStart(f) ? z[2] : "";
      }
    }
    $("sl-zone").textContent = zoneOf(Math.round(pos))[2];
  }

  // Motion blur: the building blurs up and down by how far it moved this frame (px at 60 fps). The car stays sharp.
  var mblur = $("sl-mblur-g"), blurNow = 0;
  function blur(px) {
    var b = Math.min(16, Math.round(px * 0.3 * 2) / 2);
    if (b < 1) b = 0;
    if (b === blurNow) return;
    blurNow = b;
    if (b) mblur.setAttribute("stdDeviation", "0 " + b);
    stage.classList.toggle("mblur", b > 0);
  }

  // Doors close, the building slides up past the car, doors open.
  function ride(to, done) {
    var car = $("sl-car"), from = pos;
    cancelAnimationFrame(anim);
    if (reduced || to === from) {
      pos = to; draw();
      if (to !== from) sfx.ding();
      if (done) setTimeout(done, to === from ? 0 : 300);
      return;
    }
    var ms = Math.min(3400, 900 + Math.abs(to - from) * 22);
    car.classList.add("moving");
    sfx.whoosh(ms + 260);
    setTimeout(function () {
      var t0 = performance.now(), prev = t0;
      (function frame(now) {
        var k = Math.min(1, (now - t0) / ms);
        var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        var was = pos;
        pos = from + (to - from) * e;
        draw();
        blur(Math.abs(pos - was) * FH / Math.max(1, now - prev) * 16.7);
        prev = now;
        if (k < 1) { anim = requestAnimationFrame(frame); return; }
        pos = to; draw(); blur(0);
        car.classList.remove("moving");
        sfx.ding();
        if (done) setTimeout(done, 280);
      })(t0);
    }, 260);
  }

  // ---------- state ----------
  // Each game is its own dive: start in the lobby, five prompts down, then surface.
  // play.html?new starts over as a first-time player (for a shared device at the booth).
  if (/[?&]new\b/.test(location.search)) ["sl-games", "sl-seen", "sl-best1", "sl-unlock"].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
  // Games finished in this browser, so a returning player skips the fixed game 1.
  var gi = Number(store("sl-games")) || 0, back = false, qi, game, results, timer, deadline, answered, last, booted = false;
  var form = $("sl-form"), input = $("sl-input"), say = $("sl-say"), sayTimer;

  function pts(r) { return r.tier ? TIERS[r.tier - 1].pts : 0; }
  function total() { return results.reduce(function (s, r) { return s + pts(r); }, 0); }
  function floors() { return results.reduce(function (s, r) { return s + (r.tier ? TIERS[r.tier - 1].fl : 0); }, 0); }

  function mode(m) {
    if (m !== "intro" && m !== "end") stopDance();
    if (m !== "intro") stopGlitch();
    stage.setAttribute("data-mode", m);
    ["sl-intro", "sl-card", "sl-result", "sl-end"].forEach(function (id) { $(id).hidden = true; });
    form.hidden = true;
    $("sl-next").hidden = true;
    $("sl-plate").hidden = true;
  }

  function squares(list, into, live) {
    into.textContent = "";
    for (var i = 0; i < PER; i++) {
      var r = list[i];
      into.appendChild(el("span", "sl-sq" + (r ? " t" + (r.tier || 0) : "") + (live && i === list.length ? " now" : "")));
    }
  }

  function hud() {
    $("sl-score").textContent = total().toLocaleString("en-US");
    $("sl-round").textContent = "GAME " + (gi + 1);
    squares(results, $("sl-progress"), true);
  }

  // The lobby screen, before the first game and between games.
  function lobby() {
    var from = booted ? carBottom() : null;
    mode("intro");
    $("sl-intro").hidden = false;
    var first = gi === 0, best = store("sl-best1"), tag = $("sl-tag");
    $("sl-sub").textContent = first ? "THE PXR 2.0 ELEVATOR GAME" : "GAME " + (gi + 1) + (back ? " · BACK ON TOP" : " · WELCOME BACK");
    tag.textContent = "";
    if (best) {
      tag.appendChild(document.createTextNode("Your best game: "));
      tag.appendChild(el("b", null, best));
      tag.appendChild(document.createTextNode(" of " + MAX));
    } else {
      tag.textContent = "5 prompts · 20 seconds each · rarer answers go deeper";
    }
    $("sl-how").hidden = !first;
    $("sl-how").open = false;
    $("sl-intro").scrollTop = 0;
    if (from == null) { booted = true; draw(); } else settle(from);
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Game 1 is the same for everyone so scores compare. After it, five random prompts: two or three
  // about code, at most one hard one, none seen on this device until the pool runs dry.
  function draw5() {
    var seen = (store("sl-seen") || "").split(",");
    if (gi === 0) {
      store("sl-seen", seen.concat(FIRST).join(","));
      return FIRST.map(function (id) { return POOL.filter(function (q) { return q.id === id; })[0]; });
    }
    // About two games in five get one prompt about the PXR 2.0 app itself.
    var nApp = Math.random() < 0.4 ? 1 : 0, nCode = nApp || Math.random() < 0.5 ? 2 : 3, picked = [], hard = 0;
    [["app", nApp], ["code", nCode], ["world", PER - nCode - nApp]].forEach(function (k) {
      var all = POOL.filter(function (q) { return q.kind === k[0]; });
      var fresh = shuffle(all.filter(function (q) { return seen.indexOf(q.id) < 0; }));
      // Repeats, when needed, are the prompts seen longest ago.
      var old = all.filter(function (q) { return seen.indexOf(q.id) >= 0; })
        .sort(function (x, y) { return seen.lastIndexOf(x.id) - seen.lastIndexOf(y.id); });
      if (fresh.length < k[1]) seen = seen.filter(function (id) { return !all.some(function (q) { return q.id === id; }); });
      var pick = [];
      function take(q, chance) {
        if (pick.length >= k[1] || pick.indexOf(q) >= 0 || (q.hard && (hard || Math.random() < chance))) return;
        if (q.hard) hard = 1;
        pick.push(q);
      }
      // Unseen before seen. A hard prompt is passed over half the time while easier ones are left,
      // and a game never gets a second one.
      [fresh, old].forEach(function (list) {
        list.forEach(function (q) { take(q, 0.5); });
        list.forEach(function (q) { take(q, 0); });
      });
      picked = picked.concat(pick);
    });
    store("sl-seen", seen.concat(picked.map(function (q) { return q.id; })).filter(Boolean).join(","));
    return shuffle(picked);
  }

  // Anonymous GoatCounter events: how many games start and finish (no answers or scores sent).
  function count(path) {
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: path, event: true });
  }

  function startGame() {
    count(gi === 0 ? "sublevel-start-first" : "sublevel-start");
    qi = 0; results = []; game = draw5(); fresh = [];
    var from = carBottom();
    mode("ride");
    settle(from, function () { if (pos > 0) ride(0, ask); else ask(); });
  }

  function ask() {
    var q = game[qi];
    answered = false;
    mode("ask");
    hud();
    $("sl-card").hidden = false;
    $("sl-count").textContent = "PROMPT " + (qi + 1) + " OF " + PER;
    $("sl-prompt").textContent = q.prompt;
    $("sl-kbprompt").textContent = q.prompt;
    form.hidden = false;
    clearTimeout(sayTimer);
    say.classList.remove("show");
    say.textContent = "";
    input.value = "";
    // Not on touch screens: focus there opens no keyboard, and the tap that does would then fire no focus event.
    if (!touch) input.focus({ preventScroll: true });
    clearInterval(timer);
    lastTick = 0;
    deadline = Date.now() + SECONDS * 1000;
    tick();
    timer = setInterval(tick, 200);
  }

  function tick() {
    var left = Math.max(0, deadline - Date.now()), secs = Math.ceil(left / 1000);
    $("sl-ring-arc").style.strokeDashoffset = String(100 - left / (SECONDS * 10));
    $("sl-ring").classList.toggle("low", secs <= 5);
    $("sl-secs").textContent = secs;
    if (secs <= 5 && secs > 0 && secs !== lastTick) {
      lastTick = secs;
      sfx.tick(secs === 1);
      var ring = $("sl-ring");
      ring.classList.remove("beat"); void ring.offsetWidth; ring.classList.add("beat");
    }
    if (left <= 0) { sfx.buzz(); finish(null, "Time's up"); }
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (answered || !input.value.trim()) return;
    var v = judge(game[qi], input.value);
    if (v && v.reject) { sfx.nope(); return flash(v.reject); }
    if (!v) { sfx.nope(); return flash("“" + input.value.trim() + "” isn't on our list. Try again."); }
    finish(v, null);
  });

  // A warning shows at once, then fades after a moment.
  function flash(msg) {
    say.textContent = msg;
    say.classList.add("show");
    clearTimeout(sayTimer);
    sayTimer = setTimeout(function () { say.classList.remove("show"); }, 2500);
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
    var q = game[qi];
    var r = { tier: 0, answer: null };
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
      if (r.tier === 5) mythic(); else sfx.tier(r.tier);
    } else {
      box.appendChild(el("p", "sl-big t0c", missMsg || "Missed"));
      box.appendChild(el("p", "sl-quip", "The doors stay shut."));
      if (missMsg !== "Time's up") sfx.miss();
    }
    var got = earn(r.tier === 5);
    if (got.length) {
      box.appendChild(el("p", "sl-new", "Unlocked: " + got.map(function (u) { return u.name; }).join(", ") + "!"));
      setTimeout(sfx.unlock, r.tier === 5 ? 1300 : 500);
    }
    var last = qi + 1 === PER;
    nextButton(last ? "END OF THE LINE ▼" : "NEXT ▼", function () {
      if (last) gameOver(); else { qi += 1; ask(); }
    });
  }

  function nextButton(label, fn) {
    var btn = $("sl-next");
    btn.textContent = label;
    btn.hidden = false;
    btn.onclick = fn;
    btn.focus({ preventScroll: true });
  }

  function endScreen(title) {
    count("sublevel-finish");
    mode("end");
    $("sl-end").hidden = false;
    $("sl-end-h").textContent = title;
    $("sl-share-msg").textContent = "";
    $("sl-end-h").focus({ preventScroll: true });
  }

  // One game's result at the bottom of its dive.
  function gameOver() {
    var z = zoneOf(floors())[2], pts = total();
    var best = Number(store("sl-best1") || 0);
    if (pts > best) store("sl-best1", String(pts));
    store("sl-games", String(gi + 1));
    last = { n: gi + 1, zone: z, pts: pts, sq: results.map(function (r) { return r.tier ? TIERS[r.tier - 1].sq : "⬛"; }).join("") };
    endScreen("GAME " + (gi + 1) + " COMPLETE");
    $("sl-end-floor").textContent = z;
    $("sl-end-depth").textContent = floors() + " floors down";
    $("sl-end-total").textContent = pts;
    $("sl-end-max").textContent = " / " + MAX;
    var rows = $("sl-end-sq");
    rows.textContent = "";
    var row = el("div", "sl-sqs");
    squares(results, row);
    rows.appendChild(row);
    $("sl-end-best").textContent = pts > best ? (best ? "Your best game yet." : "") : "Your best game: " + best;
    sfx.over();
    var have = owned(), next = UNLOCKS.filter(function (u) { return have.indexOf(u.id) < 0; })[0], line = $("sl-end-unlock");
    line.textContent = "";
    if (fresh.length) {
      line.appendChild(document.createTextNode("New for your rider: "));
      line.appendChild(el("b", null, fresh.map(function (u) { return u.name; }).join(", ")));
      line.appendChild(document.createTextNode(". "));
    }
    line.appendChild(document.createTextNode(next ? "Rider unlocks " + have.length + " of " + UNLOCKS.length + ". Next: " + next.hint + "."
      : "Every rider unlock found."));
  }

  function surface() {
    mode("ride");
    $("sl-score").textContent = "0";
    $("sl-progress").textContent = "";
    ride(0, lobby);
  }
  $("sl-surface").addEventListener("click", function () { gi += 1; back = true; surface(); });
  // Space moves on (Next, or Surface at the end) so keyboard players never need the mouse. Not while typing an
  // answer, and not on a focused button, which Space already presses.
  document.addEventListener("keydown", function (e) {
    if (e.key !== " " || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target.tagName;
    if (t === "INPUT" || t === "TEXTAREA" || t === "BUTTON" || t === "A" || e.target.isContentEditable) return;
    var next = $("sl-next"), m = stage.getAttribute("data-mode");
    if (!next.hidden) { e.preventDefault(); next.click(); }
    else if (m === "end") { e.preventDefault(); $("sl-surface").click(); }
  });

  function shareText() {
    return [(last.n === 1 ? "Sublevel game 1" : "Sublevel random dive") + ": reached the " + last.zone + " · " + last.pts + "/" + MAX, last.sq,
            "https://projectxray414.github.io/play.html"].join("\n");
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
  $("sl-start").addEventListener("click", startGame);
  // Bring How to play into view when it opens; the start screen scrolls, not the page.
  $("sl-how").addEventListener("toggle", function () {
    if (this.open) $("sl-intro").scrollTo({ top: this.offsetTop - 12, behavior: reduced ? "auto" : "smooth" });
  });
  $("sl-quit").addEventListener("click", function () {
    clearInterval(timer);
    input.blur();
    mode("ride");
    surface();
  });
  window.addEventListener("resize", fit);

  // Phone keyboard: slide the whole page up so the answer bar sits on the keyboard, and back
  // down when it closes. The page is never scrolled, so after the keyboard goes there is
  // nothing for the browser to leave stuck; the transform does not upset taps.
  var vv = window.visualViewport, cam = 0, touch = window.matchMedia("(pointer: coarse)").matches;
  function camera() {
    var open = vv && document.activeElement === input && vv.height < window.innerHeight * 0.8;
    if (!open && (window.scrollY || (vv && vv.offsetTop))) window.scrollTo(0, 0);
    var want = 0;
    if (open) {
      // Measured against the body, which moves with the bar, so a running slide doesn't skew it.
      var bar = $("sl-bottom").getBoundingClientRect().bottom - document.body.getBoundingClientRect().top;
      want = Math.max(0, Math.round(bar - vv.offsetTop - vv.height));
    }
    document.body.classList.toggle("kb", want > 0);
    if (want !== cam) { cam = want; document.body.style.transform = cam ? "translateY(" + -cam + "px)" : ""; }
  }
  function cameraSoon() { [0, 120, 300, 600].forEach(function (t) { setTimeout(camera, t); }); }
  if (vv) { vv.addEventListener("resize", cameraSoon); vv.addEventListener("scroll", camera); }
  input.addEventListener("focus", cameraSoon);
  input.addEventListener("click", cameraSoon);
  input.addEventListener("blur", cameraSoon);

  // ---------- sound ----------
  // Sounds are made with Web Audio, except the title glitch: short licensed clips, fetched once sound is
  // allowed. Each clip is [name, length in ms, when the title flickers in ms]. Muting is remembered.
  var GLITCH = {
    s: [
      ["s1", 380, [10, 260]],
      ["s2", 390, [10, 110, 250, 370]],
      ["s3", 110, [10]],
      ["s4", 524, [10, 190, 370]]
    ],
    l: [
      ["l1", 820, [10, 190, 370, 550, 730]],
      ["l2", 780, [10, 190, 370, 550, 740]],
      ["l3", 1521, [0, 180, 360, 540, 730, 910, 1090, 1280, 1470]],
      ["l4", 1849, [0, 140, 320, 500, 620, 800, 990, 1180, 1360, 1550, 1740]],
      ["l5", 979, [10, 140, 260, 440, 640, 780, 950]],
      ["l6", 1637, [10, 150, 260, 410, 530, 650, 760, 940, 1050, 1180, 1320, 1460, 1570]]
    ]
  };
  var muted = store("sl-mute") === "1", lastTick = 0, glitchBufs = {}, glitchLoading = false;
  function loadGlitches() {
    if (glitchLoading || !window.fetch) return;
    glitchLoading = true;
    GLITCH.s.concat(GLITCH.l).forEach(function (c) {
      fetch("assets/audio/glitch-" + c[0] + ".mp3?v=1")
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(function (b) { audio.decodeAudioData(b, function (buf) { glitchBufs[c[0]] = buf; }, function () {}); })
        .catch(function () {});
    });
  }
  function ac() {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    loadGlitches();
    return audio;
  }
  function bus(vol) {
    if (muted) return null;
    try { var a = ac(), g = a.createGain(); g.gain.value = vol; g.connect(a.destination); return g; } catch (e) { return null; }
  }
  function notes(type, list, gap, len, vol, master) {
    var out = bus(master || 0.2); if (!out) return;
    var t = audio.currentTime + 0.02;
    list.forEach(function (m, i) { tone(out, type, hz(m), t + i * gap, len, vol); });
  }
  var sfx = {
    ding: function () {
      var out = bus(0.18); if (!out) return;
      var t = audio.currentTime + 0.01;
      tone(out, "sine", 1318.5, t, 1.1, 0.6); tone(out, "sine", 2637, t, 0.4, 0.15); tone(out, "sine", 3951, t, 0.2, 0.06);
    },
    whoosh: function (ms) {
      var out = bus(0.09); if (!out) return;
      var a = audio, len = ms / 1000, t = a.currentTime + 0.02;
      var b = a.createBuffer(1, Math.ceil(a.sampleRate * len), a.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      var n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      n.buffer = b; f.type = "bandpass"; f.Q.value = 1.2;
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1400, t + len * 0.5); f.frequency.exponentialRampToValueAtTime(350, t + len);
      g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(1, t + len * 0.3); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      n.connect(f); f.connect(g); g.connect(out); n.start(t);
    },
    tier: function (n) { notes("square", [72, 76, 79, 84].slice(0, n), 0.08, 0.22, 0.35, 0.16); },
    miss: function () { notes("triangle", [55, 50], 0.14, 0.3, 0.6, 0.2); },
    nope: function () { notes("square", [45], 0, 0.09, 0.3, 0.14); },
    buzz: function () { notes("square", [38, 37], 0.16, 0.22, 0.4, 0.16); },
    tick: function (last) {
      var out = bus(0.22); if (!out) return;
      var t = audio.currentTime + 0.01;
      tone(out, "sine", last ? 1760 : 1200, t, 0.06, 0.8);
      noise(out, t, 0.02, 0.25, "highpass", 5000);
    },
    fanfare: function () {
      var out = bus(0.17); if (!out) return;
      var t = audio.currentTime + 0.02;
      [72, 76, 79, 84].forEach(function (m, i) { tone(out, "square", hz(m), t + i * 0.09, 0.2, 0.35); });
      [84, 88, 91].forEach(function (m) { tone(out, "square", hz(m), t + 0.4, 1.1, 0.22); tone(out, "triangle", hz(m - 12), t + 0.4, 1.1, 0.3); });
      tone(out, "triangle", hz(48), t + 0.4, 1.2, 0.6);
      kick(out, t + 0.4);
    },
    // Only once sound is already allowed: the first glitches before any tap stay silent.
    glitch: function (name, delay, rate) {
      if (muted || !audio || audio.state !== "running" || !glitchBufs[name]) return null;
      var src = audio.createBufferSource(); src.buffer = glitchBufs[name]; src.playbackRate.value = rate;
      src.connect(bus(0.3)); src.start(audio.currentTime + delay / 1000);
      return src;
    },
    unlock: function () { notes("sine", [84, 88, 91, 96], 0.06, 0.25, 0.4, 0.18); },
    over: function () { notes("triangle", [67, 72, 76, 79], 0.12, 0.3, 0.5, 0.18); }
  };
  var mute = $("sl-mute");
  function showMute() {
    mute.setAttribute("aria-pressed", String(muted));
    mute.setAttribute("aria-label", muted ? "Turn sound on" : "Mute sound");
  }
  mute.addEventListener("click", function () {
    muted = !muted;
    store("sl-mute", muted ? "1" : "0");
    showMute();
    if (song) try { song.gain.setTargetAtTime(muted ? 0 : 0.16, ac().currentTime, 0.05); } catch (e) {}
  });
  showMute();

  // ---------- the mythical moment ----------
  function mythic() {
    sfx.fanfare();
    if (navigator.vibrate) try { navigator.vibrate([60, 40, 140]); } catch (e) {}
    stage.classList.remove("mythic"); void stage.offsetWidth; stage.classList.add("mythic");
    setTimeout(function () { stage.classList.remove("mythic"); }, 2600);
    if (reduced) return;
    var box = $("sl-confetti"), colors = ["#ffd76a", "#63d3f2", "#a86bf2", "#ff7a5c", "#ffffff"];
    for (var i = 0; i < 60; i++) {
      var c = document.createElement("i"), dur = 1.8 + Math.random() * 1.6;
      c.style.left = Math.random() * 100 + "%";
      c.style.background = colors[i % colors.length];
      c.style.setProperty("--dx", (Math.random() * 160 - 80).toFixed(0) + "px");
      c.style.setProperty("--rot", (Math.random() * 900 - 450).toFixed(0) + "deg");
      c.style.animationDuration = dur.toFixed(2) + "s";
      c.style.animationDelay = (Math.random() * 0.35).toFixed(2) + "s";
      box.appendChild(c);
    }
    setTimeout(function () { box.textContent = ""; }, 4200);
  }

  // ---------- rider unlocks ----------
  var UNLOCKS = [
    { id: "shades", name: "Sunglasses", hint: "reach the Server Room for sunglasses", floor: 130 },
    { id: "hat", name: "Fedora", hint: "reach the Vault for a fedora", floor: 220 },
    { id: "gold", name: "Gold briefcase", hint: "find a mythical answer for a gold briefcase" },
    { id: "agent", name: "Agent look", hint: "reach Classified for the agent look", floor: 420 }
  ];
  var fresh = [];
  function owned() { return (store("sl-unlock") || "").split(",").filter(Boolean); }
  function dress() {
    var have = owned();
    UNLOCKS.forEach(function (u) { $("sl-car").classList.toggle("u-" + u.id, have.indexOf(u.id) >= 0); });
  }
  // Unlocks earned by this answer: a depth passed, or a mythical answer.
  function earn(mythical) {
    var have = owned(), f = floors(), got = UNLOCKS.filter(function (u) {
      return have.indexOf(u.id) < 0 && (u.floor ? f >= u.floor : mythical);
    });
    if (got.length) {
      store("sl-unlock", have.concat(got.map(function (u) { return u.id; })).join(","));
      fresh = fresh.concat(got);
      dress();
    }
    return got;
  }
  dress();

  // ---------- title glitch ----------
  var title = $("sl-title");
  title.addEventListener("animationend", function (e) { if (e.target === title) title.classList.remove("glitch"); });
  var lastClip = {}, glitchTimers = [], glitchSrcs = [];
  function sounding() { return !muted && audio && audio.state === "running"; }
  // A random clip of that kind, not the last one played. Once sound is on, only clips already loaded.
  function pickClip(kind) {
    var list = GLITCH[kind], ready = list.filter(function (c) { return glitchBufs[c[0]]; });
    if (sounding() && ready.length) list = ready;
    var options = list.filter(function (c) { return c !== lastClip[kind]; });
    var c = (options.length ? options : list)[Math.floor(Math.random() * (options.length || list.length))];
    lastClip[kind] = c;
    return c;
  }
  function flicker() { title.classList.remove("glitch"); void title.offsetWidth; title.classList.add("glitch"); }
  function stopGlitch() {
    if (!title) return;
    glitchTimers.forEach(clearTimeout);
    glitchSrcs.forEach(function (src) { try { src.stop(); } catch (e) {} });
    glitchTimers = []; glitchSrcs = [];
    title.classList.remove("glitch");
  }
  // A short glitch, a long one, or a short one and then a long one, each slightly higher or lower in pitch,
  // with the title flickering on the clip's bursts. Returns how long it lasts in ms.
  function glitchNow() {
    stopGlitch();
    var r = Math.random(), parts = r < 0.3 ? ["s"] : r < 0.65 ? ["l"] : ["s", "l"], at = 0;
    parts.forEach(function (kind, i) {
      var c = pickClip(kind), rate = 0.92 + Math.random() * 0.16;
      if (i) at += 250 + Math.random() * 350;
      var src = sfx.glitch(c[0], at, rate);
      if (src) glitchSrcs.push(src);
      if (!reduced) c[2].forEach(function (ms) { glitchTimers.push(setTimeout(flicker, at + ms / rate)); });
      at += c[1] / rate;
    });
    return at;
  }
  (function glitchSoon(after) {
    setTimeout(function () {
      var len = 0;
      if (!reduced && !document.hidden && stage.getAttribute("data-mode") === "intro") len = glitchNow();
      glitchSoon(len);
    }, after + 4000 + Math.random() * 6000);
  })(0);
  // Browsers allow sound only after a tap or key press, so the first one anywhere turns it on.
  function unlockAudio() { if (!muted) try { ac(); } catch (e) {} }
  document.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });
  document.addEventListener("keydown", unlockAudio, { once: true, capture: true });
  // Tapping the title glitches it on demand. On the first tap, wait briefly for sound to start.
  title.addEventListener("click", function () {
    var tries = 0;
    (function go() {
      var loaded = function (k) { return GLITCH[k].some(function (c) { return glitchBufs[c[0]]; }); };
      if (!muted && !(sounding() && loaded("s") && loaded("l")) && tries++ < 12) return setTimeout(go, 60);
      glitchNow();
    })();
  });

  // Easter egg: tap the rider on the start or end screen and he dances to a short original beat, made here
  // with Web Audio so there is no file to load. Tap again to stop.
  var BPM = 128, EIGHTH = 30 / BPM, LOOPS = 2, audio = null, song = null, noteTimer = null, danceEnd = null;
  var BASS = [45, 41, 48, 43];
  var LEAD = [76, 0, 69, 72, 76, 0, 74, 72, 72, 0, 69, 72, 77, 0, 76, 72, 79, 0, 76, 72, 76, 0, 79, 76, 74, 0, 71, 67, 71, 74, 71, 0];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function tone(out, type, freq, t, len, vol) {
    var o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  function noise(out, t, len, vol, filter, freq) {
    var b = audio.createBuffer(1, Math.ceil(audio.sampleRate * len), audio.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    var n = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    n.buffer = b; f.type = filter; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    n.connect(f); f.connect(g); g.connect(out); n.start(t);
  }
  function kick(out, t) {
    var o = audio.createOscillator(), g = audio.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.2);
  }
  function playSong() {
    ac();
    var out = audio.createGain(), t0 = audio.currentTime + 0.05;
    out.gain.value = muted ? 0 : 0.16; out.connect(audio.destination);
    for (var loop = 0; loop < LOOPS; loop++) {
      for (var i = 0; i < 32; i++) {
        var t = t0 + (loop * 32 + i) * EIGHTH, root = BASS[i >> 3];
        tone(out, "triangle", hz(root + (i % 2 ? 12 : 0)), t, EIGHTH * 0.9, 0.5);
        if (LEAD[i]) tone(out, "square", hz(LEAD[i]), t, EIGHTH * 0.85, 0.12);
        if (i % 2 === 0) kick(out, t);
        if (i % 4 === 2) noise(out, t, 0.12, 0.35, "bandpass", 1800);
        if (i % 2 === 1) noise(out, t, 0.04, 0.2, "highpass", 7000);
      }
    }
    return out;
  }
  function stopDance() {
    if (!song) return;
    try { song.gain.setTargetAtTime(0, audio.currentTime, 0.05); } catch (e) {}
    var s = song; song = null;
    setTimeout(function () { s.disconnect(); }, 300);
    clearInterval(noteTimer); clearTimeout(danceEnd);
    stage.classList.remove("dancing");
  }
  function dance() {
    var m = stage.getAttribute("data-mode");
    if (m !== "intro" && m !== "end") return;
    if (song) { stopDance(); return; }
    try { song = playSong(); } catch (e) { song = null; }
    stage.classList.add("dancing");
    var car = $("sl-car"), n = 0;
    noteTimer = setInterval(function () {
      var note = el("span", "sl-note", n++ % 3 ? "♪" : "♫");
      note.style.left = (15 + Math.random() * 55) + "%";
      note.style.setProperty("--dx", (Math.random() * 40 - 20).toFixed(0) + "px");
      car.appendChild(note);
      setTimeout(function () { note.remove(); }, 1700);
    }, EIGHTH * 2000);
    danceEnd = setTimeout(stopDance, LOOPS * 32 * EIGHTH * 1000 + 300);
    count("sublevel-dance");
  }
  $("sl-car").addEventListener("click", dance);

  // Some browsers allow sound before the first tap, such as Chrome after a click on another page of this site
  // or a booth laptop with sound allowed for the site. Use it there; everywhere else the first tap turns it on.
  if (!muted) try {
    var early = new (window.AudioContext || window.webkitAudioContext)();
    if (early.state === "running") { audio = early; loadGlitches(); } else early.close();
  } catch (e) {}

  fit();
  lobby();
})();
