"use strict";
// Quiz tab: #/quiz picks a game, #/quiz/<cast|quick|higher> plays it.
// Questions are made in the browser from site.json. Best scores are kept on the device (localStorage).
const QZ = {
  games: {},
  info: {
    cast: { icon: "🎭", name: "Guess the film", text: "Actors appear one at a time, smallest part first. Fewer clues, more points.", best: n => `${n} of 50 points` },
    quick: { icon: "⚡", name: "Quick-fire", text: "Ten mixed questions on casts, directors, years and your own diary.", best: n => `${n} out of 10` },
    higher: { icon: "⚖️", name: "Higher rated", text: "Two films. Tap the one you rated higher, and keep your run going.", best: n => `${n} in a row` },
  },
};
const ROUND = 10, CLUES = 5;

const qzBest = k => { try { return +(JSON.parse(localStorage.getItem("quizbest") || "{}")[k] || 0); } catch (e) { return 0; } };
// Saves a score if it beats the best so far, and says whether it did
function qzSave(k, n) {
  if (n <= qzBest(k)) return false;
  try { localStorage.setItem("quizbest", JSON.stringify({ ...JSON.parse(localStorage.getItem("quizbest") || "{}"), [k]: n })); } catch (e) {}
  return true;
}

const shuffle = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// First n of a shuffled list, no two sharing the same key
const pickN = (list, n, key = x => x) => { const seen = new Set(), out = []; for (const x of shuffle(list)) { if (out.length === n) break; const k = key(x); if (!seen.has(k)) { seen.add(k); out.push(x); } } return out; };
const actors = f => F[f].cast.slice(0, 10).filter(([p, r]) => P[p] && !ARCHIVE.test(r || "") && !AS_SELF.test(r || ""));
const nameOf = p => esc(P[p].n);
const titleOf = f => esc(F[f].t);
const titleYear = f => `${titleOf(f)} (${esc(F[f].y)})`;
// The rating, only when every rated viewing agrees, so a question never has two answers
const steady = f => { const r = new Set(F[f].v.map(i => DIARY[i].r).filter(x => x != null)); return r.size === 1 ? [...r][0] : null; };

// Films worth asking about: at least three of the top cast are familiar from other films
let QPOOL;
function qzPool() {
  dgIndex();
  return QPOOL ||= Object.keys(F).filter(f => !(F[f].g || []).includes("Documentary") && !(FRAN_OF[f] || []).includes("Black Mirror") && F[f].img
    && actors(f).slice(0, 6).filter(([p]) => WORKS[p].length >= 8).length >= 3);
}

// Posters and photos here must not link away or give anything away
const qPoster = f => poster(f, { r: null }).replace(/^<a class="([^"]*)" href="[^"]*"/, '<span class="$1"').replace(/ title="[^"]*"/, "").replace(/<\/a>$/, "</span>").replace(' loading="lazy"', "");
const qBar = (left, right) => `<div class="qz-bar"><span>${left}</span><span>${right}</span></div>`;
const qDots = (marks, live) => `<div class="qz-dots">${Array.from({ length: ROUND }, (_, i) => `<i class="${i < marks.length ? (marks[i] ? "y" : "n") : i === marks.length && live ? "c" : ""}"></i>`).join("")}</div>`;
const qSay = (ok, text) => `<p class="qz-say ${ok ? "ok" : "no"}" role="status">${ok ? "✅" : "❌"} ${text}</p>`;
const qBtn = (id, label, go) => `<button type="button" class="more${go ? " go" : ""}" id="${id}">${label}</button>`;
const qScore = (big, k, n, isBest) => `<div class="qz-score"><b>${big}</b><span>${isBest ? "🎉 That’s your best yet" : `Your best is ${QZ.info[k].best(qzBest(k))}`}</span></div>`;

// Start each question at the game's title, so a phone shows the question rather than the menu
const qTop = () => window.scrollTo({ top: matchMedia("(max-width:760px)").matches ? $("#app h1").getBoundingClientRect().top + window.scrollY - 12 : 0, behavior: "instant" });

pages.quiz = function (game) {
  const g = QZ.info[game];
  if (g) return `<h1>${g.name}</h1><div id="qz" class="qz"></div>`;
  return `<h1>Quiz</h1><p class="muted">Three games made from the films you’ve watched.</p><div class="qz qz-menu">${Object.entries(QZ.info).map(([k, i]) =>
    `<a href="#/quiz/${k}"><span class="qz-icon">${i.icon}</span><span><b>${i.name}</b><small>${i.text}</small>${qzBest(k) ? `<em>Best: ${i.best(qzBest(k))}</em>` : ""}</span></a>`).join("")}</div>`;
};

// ---- Guess the film ----
function castRound() {
  const films = [], used = new Set();
  for (const f of shuffle(qzPool())) {
    if (films.length === ROUND) break;
    if (used.has(F[f].t)) continue;
    const clues = actors(f).slice(0, CLUES).map(c => c[0]).reverse();
    // All five clues together must point to one film only
    if (clues.length < CLUES || WORKS[clues[0]].some(o => o !== f && clues.every(p => IN[o].has(p)))) continue;
    films.push({ f, clues }); used.add(F[f].t);
  }
  return { films, at: 0, shown: 1, marks: [], pts: 0, got: null, msg: "" };
}
function drawCast() {
  const g = QZ.games.cast ||= castRound(), out = $("#qz");
  if (g.at >= g.films.length) {
    if (g.best === undefined) g.best = qzSave("cast", g.pts);
    out.innerHTML = `${qScore(`${g.pts} / ${ROUND * CLUES}`, "cast", g.pts, g.best)}<div class="qz-list">${g.films.map(({ f }, i) => `<div><span>${g.marks[i] ? "✅" : "❌"}</span><span>${filmLink(f)}<small>${g.marks[i] ? nOf(g.marks[i], "point") : "No points"}</small></span></div>`).join("")}</div><div class="qz-btns">${qBtn("qz-again", "Play again", true)}</div>`;
    $("#qz-again").onclick = () => { delete QZ.games.cast; drawCast(); qTop(); };
    return;
  }
  const { f, clues } = g.films[g.at], top = qBar(`Film ${g.at + 1} of ${ROUND}`, `<b>${g.pts}</b> ${g.pts === 1 ? "point" : "points"}`) + qDots(g.marks, g.got === null);
  const finish = pts => { g.got = pts; g.marks.push(pts); g.pts += pts; g.msg = ""; drawCast(); qTop(); };
  if (g.got !== null) {
    const s = FILMSTATS[f], n = F[f].v.length;
    out.innerHTML = `${top}${g.got ? qSay(true, `Got it with ${nOf(g.shown, "clue")}, so ${nOf(g.got, "point")}`) : qSay(false, `It was ${titleOf(f)}`)}
      <div class="qz-won">${poster(f, { big: true })}<h2>${titleOf(f)}</h2><p>${esc(F[f].y)} · ${F[f].dir.map(nameOf).join(", ")}</p><p>${stars(half(f))}</p>
      <p>${n > 1 ? `You’ve logged it ${n} times, most recently on ${fmtDate(s.last)}` : `You logged it on ${fmtDate(s.last)}`}</p></div>
      <div class="qz-btns"><a class="more" href="#/film/${f}">Open film</a>${qBtn("qz-next", g.at + 1 === g.films.length ? "See your score" : "Next film", true)}</div>`;
    $("#qz-next").onclick = () => { g.at++; g.shown = 1; g.got = null; drawCast(); qTop(); };
    return;
  }
  const worth = i => nOf(CLUES - i, "pt");
  out.innerHTML = `${top}${clues.map((p, i) => i < g.shown
    ? `<div class="qz-clue${i === g.shown - 1 ? " new" : ""}">${avatar(p)}<span>${nameOf(p)}</span><em>${worth(i)}</em></div>`
    : `<div class="qz-clue lock"><u aria-hidden="true">🔒</u><span>${i === CLUES - 1 ? "Top of the cast" : "Bigger part"}</span><em>${worth(i)}</em></div>`).join("")}
    <div id="qz-guess"></div><p id="qz-msg" role="status">${g.msg}</p>
    <div class="qz-btns">${g.shown < CLUES ? qBtn("qz-clue", "Next clue") : ""}${qBtn("qz-give", "Give up")}</div>`;
  finder($("#qz-guess"), filmItems, "Type a film…", id => {
    if (id === f) return finish(CLUES - g.shown + 1);
    if (clues.slice(0, g.shown).every(p => IN[id].has(p))) g.msg = `👍 Good shout. They are in ${titleYear(id)}, but it’s not the one I’m after. No points lost.`;
    else if (g.shown === CLUES) return finish(0);
    else { g.shown++; g.msg = `❌ Not ${titleYear(id)}. Here’s another clue.`; }
    drawCast();
  });
  if ($("#qz-clue")) $("#qz-clue").onclick = () => { g.shown++; g.msg = ""; drawCast(); };
  $("#qz-give").onclick = () => finish(0);
}

// ---- Quick-fire ----
// Each maker returns { q, a: answer shown at the end, opts: [{ kind, id or label, right, note }], films } or null if this film doesn't suit
const opts = (kind, right, wrong, note) => shuffle([right, ...wrong].map(id => ({ kind, id, right: id === right, note: note ? note(id) : "" })));
const yearOpts = (y, lo, hi) => { const near = []; for (let i = y - 6; i <= y + 6; i++) if (i !== y && i >= lo && i <= hi) near.push(i); return [y, ...pickN(near, 3)].sort((a, b) => a - b).map(n => ({ kind: "text", id: String(n), right: n === y, note: "" })); };
const oneOf = (test, tries = 400) => { for (let i = 0; i < tries; i++) { const f = randomOf(qzPool()); if (test(f)) return f; } return null; };
const others = (n, test) => pickN(qzPool().filter(test), n, f => F[f].t);
const MAKERS = {
  director() {
    const f = oneOf(x => F[x].dir.length === 1 && DIR[F[x].dir[0]].length >= 3); if (!f) return null;
    const d = F[f].dir[0], close = Object.keys(DIR).filter(p => P[p] && p !== d && P[p].n !== P[d].n && DIR[p].length >= 3 && !IN[f].has(p) && DIR[p].some(o => Math.abs(F[o].y - F[f].y) <= 5));
    return { q: `Who directed ${titleYear(f)}?`, a: nameOf(d), opts: opts("person", d, pickN(close, 3, p => P[p].n)), films: [f] };
  },
  character() {
    const clean = r => r && r.length < 28 && !/[\/(),"“]/.test(r) && !/^(the|a|an) |uncredited|voice/i.test(r) && /\p{Lu}/u.test(r);
    const f = randomOf(qzPool()), cast = actors(f), lead = cast.slice(0, 4).filter(([p, r]) => clean(r) && plain(r) !== plain(P[p].n));
    if (!lead.length || cast.length < 5) return null;
    const [p, r] = randomOf(lead), words = plain(r).split(/\s+/).filter(w => w.length > 2);
    // Skip parts shared by two actors, such as a younger version of the character
    const wrong = cast.filter(([o]) => o !== p && P[o].n !== P[p].n);
    if (!words.length || F[f].cast.some(([o, s]) => o !== p && words.some(w => plain(s || "").includes(w)))) return null;
    return { q: `Who played ${esc(r)} in ${titleYear(f)}?`, a: nameOf(p), opts: opts("person", p, pickN(wrong, 3, c => P[c[0]].n).map(c => c[0])), films: [f] };
  },
  both() {
    const f = randomOf(qzPool()), star = randomOf(actors(f).slice(0, 5))[0], g = shuffle(WORKS[star]).find(o => o !== f && qzPool().includes(o) && actors(o).slice(0, 8).some(c => c[0] === star));
    if (!g) return null;
    const only = (x, y) => actors(x).map(c => c[0]).filter(p => !IN[y].has(p) && P[p].n !== P[star].n);
    const a = pickN(only(f, g), 2), b = pickN(only(g, f).filter(p => !a.some(q => P[q].n === P[p].n)), 1);
    if ([...IN[f].keys()].filter(p => IN[g].has(p)).length !== 1) return null;
    return { q: `Who is in both ${titleYear(f)} and ${titleYear(g)}?`, a: nameOf(star), opts: opts("person", star, [...a, ...b]), films: [f, g] };
  },
  actorfilm() {
    const p = randomOf(known()), mine = WORKS[p].filter(f => qzPool().includes(f) && actors(f).slice(0, 8).some(c => c[0] === p)); if (!mine.length) return null;
    const f = randomOf(mine), same = [...new Set(WORKS[p])];
    return { q: `Which of these is ${nameOf(p)} in?`, a: titleOf(f), opts: opts("film", f, others(3, o => !same.includes(o) && F[o].t !== F[f].t && Math.abs(F[o].y - F[f].y) <= 6), o => F[o].y), films: [f] };
  },
  released() {
    const f = oneOf(() => true);
    return { q: `What year did ${titleOf(f)} come out?`, a: String(F[f].y), opts: yearOpts(F[f].y, 1900, +S.built.slice(0, 4)), films: [f], hint: qPoster(f) };
  },
  earliest() {
    const l = pickN(qzPool(), 4, f => F[f].y); if (new Set(l.map(f => F[f].t)).size < 4) return null;
    const f = l.reduce((a, b) => F[a].y < F[b].y ? a : b);
    return { q: "Which of these came out first?", a: titleOf(f), opts: opts("film", f, l.filter(x => x !== f), o => F[o].y), hide: true, films: l };
  },
  rated() {
    const want = randomOf([5, 4.5]), f = oneOf(x => steady(x) === want, 4000); if (!f) return null;
    return { q: `Which of these did you give ${want === 5 ? "five" : "four and a half"} stars?`, a: titleOf(f), opts: opts("film", f, others(3, o => steady(o) != null && steady(o) >= 2.5 && steady(o) <= want - 1 && F[o].t !== F[f].t), o => stars(steady(o))), hide: true, films: [f] };
  },
  again() {
    const f = oneOf(x => F[x].v.length > 1, 4000); if (!f) return null;
    return { q: "Which of these have you logged more than once?", a: titleOf(f), opts: opts("film", f, others(3, o => F[o].v.length === 1 && F[o].t !== F[f].t), o => nOf(F[o].v.length, "time")), hide: true, films: [f] };
  },
  lastseen() {
    const first = +DIARY[0].d.slice(0, 4), now = +S.built.slice(0, 4), f = oneOf(() => true), y = +FILMSTATS[f].last.slice(0, 4);
    return { q: `Which year did you last watch ${titleYear(f)}?`, a: fmtDate(FILMSTATS[f].last), opts: yearOpts(y, first, now), films: [f], hint: qPoster(f) };
  },
};
function quickRound() {
  const kinds = Object.keys(MAKERS), used = new Set(), qs = [];
  for (const k of shuffle([...kinds, randomOf(kinds)])) {
    let q = null;
    for (let i = 0; i < 300 && !q; i++) { q = MAKERS[k](); if (q && (q.opts.length < 4 || q.films.some(f => used.has(f)))) q = null; }
    if (q) { q.films.forEach(f => used.add(f)); qs.push(q); }
  }
  return { qs, at: 0, marks: [], pick: null };
}
function drawQuick() {
  const g = QZ.games.quick ||= quickRound(), out = $("#qz"), right = g.marks.filter(Boolean).length;
  if (g.at >= g.qs.length) {
    if (g.best === undefined) g.best = qzSave("quick", right);
    out.innerHTML = `${qScore(`${right} / ${g.qs.length}`, "quick", right, g.best)}<div class="qz-list">${g.qs.map((q, i) => `<div><span>${g.marks[i] ? "✅" : "❌"}</span><span>${q.q}<small>${q.a}</small></span></div>`).join("")}</div><div class="qz-btns">${qBtn("qz-again", "Play again", true)}</div>`;
    $("#qz-again").onclick = () => { delete QZ.games.quick; drawQuick(); qTop(); };
    return;
  }
  const q = g.qs[g.at], done = g.pick !== null, film = q.opts[0].kind === "film";
  const body = o => o.kind === "film" ? `${qPoster(o.id)}<b>${titleOf(o.id)}</b><small>${!q.hide || done ? o.note : ""}</small>` : o.kind === "person" ? `${avatar(o.id)}<b>${nameOf(o.id)}</b>` : `<b>${esc(o.id)}</b>`;
  out.innerHTML = `${qBar(`Question ${g.at + 1} of ${g.qs.length}`, `<b>${right}</b> right`)}${qDots(g.marks, !done)}
    ${q.hint ? `<div class="qz-hint">${q.hint}</div>` : ""}<p class="qz-q">${q.q}</p>
    <div class="qz-opts ${film ? "films" : q.opts[0].kind === "person" ? "people" : "years"}">${q.opts.map((o, i) => `<button type="button" data-opt="${i}"${done ? " disabled" : ""} class="${!done ? "" : o.right ? "right" : i === g.pick ? "wrong" : "dim"}">${body(o)}</button>`).join("")}</div>
    ${done ? `${qSay(q.opts[g.pick].right, q.opts[g.pick].right ? "Right!" : `It’s ${q.a}`)}<div class="qz-btns">${qBtn("qz-next", g.at + 1 === g.qs.length ? "See your score" : "Next question", true)}</div>` : ""}`;
  out.querySelectorAll("[data-opt]").forEach(b => b.onclick = () => { g.pick = +b.dataset.opt; g.marks.push(q.opts[g.pick].right); drawQuick(); $("#qz-next").scrollIntoView({ block: "nearest" }); });
  if (done) $("#qz-next").onclick = () => { g.at++; g.pick = null; drawQuick(); qTop(); };
}

// ---- Higher rated ----
// The first few pairs are at least a star apart; after that half a star is enough
function nextPair(g) {
  const gap = g.run < 4 ? 1 : 0.5, fits = f => steady(f) != null && !g.seen.includes(f);
  const a = oneOf(fits), b = a && oneOf(f => fits(f) && F[f].t !== F[a].t && Math.abs(steady(f) - steady(a)) >= gap, 4000);
  if (!b) { g.seen = []; return nextPair(g); }
  g.seen = [...g.seen, a, b].slice(-200); g.pair = shuffle([a, b]); g.pick = null;
}
function drawHigher() {
  let g = QZ.games.higher;
  if (!g) { g = QZ.games.higher = { run: 0, seen: [], pair: null, pick: null }; nextPair(g); }
  const out = $("#qz"), [a, b] = g.pair, done = g.pick !== null, win = steady(a) > steady(b) ? a : b, ok = done && g.pick === win;
  const gap = Math.abs(steady(a) - steady(b)), by = gap === 0.5 ? "half a star" : gap % 1 ? `${Math.floor(gap)}½ stars` : nOf(gap, "star");
  out.innerHTML = `<div class="qz-tiles"><div><b>${g.run}</b>in a row</div><div><b>${qzBest("higher")}</b>your best run</div></div>
    <p class="qz-q mid">Which did you rate higher?</p>
    <div class="qz-opts films vs">${g.pair.map(f => `<button type="button" data-f="${f}"${done ? " disabled" : ""} class="${!done ? "" : f === win ? "right" : f === g.pick ? "wrong" : "dim"}">${qPoster(f)}<b>${titleOf(f)}</b><small>${done ? stars(steady(f)) : esc(F[f].y)}</small></button>`).join("")}<span class="qz-vs">VS</span></div>
    ${!done ? '<p class="muted qz-mid">One wrong answer ends your run.</p>' : ok ? `${qSay(true, `Right, ${titleOf(win)} by ${by}`)}<div class="qz-btns">${qBtn("qz-next", "Next pair", true)}</div>`
      : `${qSay(false, `${titleOf(win)} was higher by ${by}. ${g.best ? `Your run ended on ${g.run}, your best yet!` : `Your run ended on ${g.run}.`}`)}<div class="qz-btns">${qBtn("qz-next", "Start a new run", true)}</div>`}`;
  out.querySelectorAll("[data-f]").forEach(x => x.onclick = () => {
    g.pick = x.dataset.f;
    if (g.pick === win) { g.run++; g.best = qzSave("higher", g.run) || g.best; }
    drawHigher(); $("#qz-next").scrollIntoView({ block: "nearest" });
  });
  if (done) $("#qz-next").onclick = () => { if (ok) nextPair(g); else delete QZ.games.higher; drawHigher(); qTop(); };
}

const _afterQuiz = afterRender;
afterRender = function (r) {
  _afterQuiz(r);
  if (r !== "quiz" || !$("#qz")) return;
  dgIndex();
  ({ cast: drawCast, quick: drawQuick, higher: drawHigher })[location.hash.split("/")[2]]();
  // Coming back to a game, route() restores the old scroll position instead
  if (!navStore()[history.state.k]) setTimeout(() => { if ($("#qz")) qTop(); });
};
