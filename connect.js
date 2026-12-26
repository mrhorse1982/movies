"use strict";
// Connections: "Films together" window on people's pages, and the Six Degrees tab (show me the link / let me guess).
// Two people are linked by a film when both acted in or directed it. Archive footage doesn't count.
const BACON = "P000636";
const DG = { games: {}, pick: null };
const ARCHIVE = /archiv/i, AS_SELF = /\bself\b|himself|herself|themsel/i, UNCREDITED = /uncredited/i;
const plain = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").toLowerCase();
const nOf = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const half = f => FILMSTATS[f].avg == null ? null : Math.round(FILMSTATS[f].avg * 2) / 2;

// Everyone's role in each film: IN[film] = Map(person -> role), leaving out archive footage
let IN = null, WORKS = null;
function dgIndex() {
  if (IN) return;
  IN = {}; WORKS = {};
  for (const [id, f] of Object.entries(F)) {
    const m = IN[id] = new Map();
    f.cast.forEach(([p, r]) => { if (P[p] && !ARCHIVE.test(r || "")) m.set(p, r || ""); });
    f.dir.forEach(p => { if (P[p]) m.set(p, m.get(p) ? `${m.get(p)}, director` : "Director"); });
    m.forEach((_, p) => (WORKS[p] ||= []).push(id));
  }
}
// How obscure a link is: talking heads and uncredited bits come after proper parts
const edgeCost = (a, b, f) => [a, b].reduce((n, p) => { const r = IN[f].get(p); return n + (AS_SELF.test(r) ? 4 : 0) + (UNCREDITED.test(r) ? 2 : 0); }, 0) - (FILMSTATS[f].avg || 0) / 10;
const shared = (a, b) => (WORKS[a] || []).filter(f => IN[f].has(b)).sort((x, y) => edgeCost(a, b, x) - edgeCost(a, b, y));
// Films needed to get from everyone else to one person
const DIST = {};
function distances(to) {
  if (DIST[to]) return DIST[to];
  const d = new Map([[to, 0]]), queue = [to], done = new Set();
  for (const p of queue) for (const f of WORKS[p] || []) {
    if (done.has(f)) continue; done.add(f);
    IN[f].forEach((_, q) => { if (!d.has(q)) { d.set(q, d.get(p) + 1); queue.push(q); } });
  }
  return DIST[to] = d;
}
// Shortest routes as lists of people, best-known people first
const KEEP = 200;
function routes(a, b) {
  const d = distances(b); if (!d.has(a)) return [];
  let list = [{ seq: [a], cost: 0 }];
  for (let left = d.get(a); left > 0; left--) {
    const next = [];
    for (const s of list) {
      const from = s.seq[s.seq.length - 1], best = new Map();
      for (const f of WORKS[from]) IN[f].forEach((_, q) => {
        if (d.get(q) !== left - 1) return;
        const c = edgeCost(from, q, f); if (!best.has(q) || c < best.get(q)) best.set(q, c);
      });
      best.forEach((c, q) => next.push({ seq: [...s.seq, q], cost: s.cost + c - (left > 1 ? Math.log2(WORKS[q].length) : 0) }));
    }
    list = next.sort((x, y) => x.cost - y.cost).slice(0, KEEP);
  }
  return list.map(s => s.seq);
}

// Shared pieces of the pages
const roleLine = (a, b, f) => [a, b].map(p => { const r = IN[f].get(p); return r ? esc(r) : esc(P[p].n); }).join(" & ");
const filmLine = (f, sub, more = 0) => `${poster(f)}<span><b><a href="#/film/${f}">${esc(F[f].t)}</a></b><small>${esc(F[f].y)} · ${stars(half(f))}</small><small>${sub}</small>${more ? `<small>and ${nOf(more, "other film")}</small>` : ""}</span>`;
const whoLine = p => `<div class="dg-who">${avatar(p)}<span>${personLink(p)}</span></div>`;
const chainHtml = (people, films) => `<div class="dg-chain">${people.map((p, i) => {
  if (!i) return whoLine(p);
  const a = people[i - 1], all = shared(a, p), f = films ? films[i - 1] : all[0];
  return `<div class="dg-via">${filmLine(f, roleLine(a, p, f), films ? 0 : all.length - 1)}</div>${whoLine(p)}`;
}).join("")}</div>`;
const togetherHtml = (a, b) => `<div class="dg-films">${shared(a, b).sort((x, y) => F[x].y - F[y].y).map(f => `<div>${filmLine(f, roleLine(a, b, f))}</div>`).join("")}</div>`;

// Search box with its suggestions listed underneath. items: [{id, k: search text, label, sub, w: weight}]
function finder(box, items, placeholder, onPick) {
  box.innerHTML = `<input class="dg-in" type="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"><div class="dg-hits"></div>`;
  const input = box.querySelector("input"), hits = box.querySelector(".dg-hits");
  input.oninput = () => {
    const s = plain(input.value.trim());
    const found = s.length < 2 ? [] : items().filter(i => i.k.includes(s)).sort((x, y) => (y.k.startsWith(s) - x.k.startsWith(s)) || y.w - x.w).slice(0, 8);
    hits.innerHTML = found.map(i => `<button type="button" data-id="${i.id}">${i.label} <small>${i.sub}</small></button>`).join("") || (s.length < 2 ? "" : '<p class="muted">No matches in your films</p>');
  };
  input.onkeydown = e => { if (e.key === "Enter") { const b = hits.querySelector("button"); if (b) b.click(); } };
  hits.onclick = e => { const b = e.target.closest("button"); if (b) onPick(b.dataset.id); };
  return input;
}
let PEOPLE_ITEMS, FILM_ITEMS;
const peopleItems = () => PEOPLE_ITEMS ||= Object.keys(WORKS).map(p => ({ id: p, k: plain(P[p].n), label: esc(P[p].n) + (P[p].x ? " †" : ""), sub: nOf(WORKS[p].length, "film"), w: WORKS[p].length }));
const filmItems = () => FILM_ITEMS ||= Object.keys(IN).map(f => ({ id: f, k: plain(F[f].t), label: esc(F[f].t), sub: `(${esc(F[f].y)})`, w: FILMSTATS[f].views }));

// Well-known leads, for random pairs: plenty of films, usually near the top of the cast
let KNOWN;
function known() {
  if (KNOWN) return KNOWN;
  const place = {};
  Object.values(F).forEach(f => f.cast.forEach(([p], i) => (place[p] ||= []).push(i)));
  return KNOWN = Object.keys(WORKS).filter(p => WORKS[p].length >= 10 && place[p] && place[p].sort((a, b) => a - b)[place[p].length >> 1] <= 3);
}
const randomOf = l => l[Math.floor(Math.random() * l.length)];
function randomPair(toBacon) {
  const b = toBacon ? BACON : randomOf(known()), d = distances(b);
  const far = known().filter(p => d.get(p) >= 2);
  return [randomOf(far.length ? far : known().filter(p => p !== b)), b];
}

// Six Degrees tab: #/degrees/<show|guess>/<person>/<person>
const dgHash = (mode, a, b) => `#/degrees/${mode}/${a || "-"}/${b || "-"}`;
const dgGo = (mode, a, b) => { DG.pick = null; history.replaceState(history.state, "", dgHash(mode, a, b)); route(); };
const dgArgs = () => { const [, , mode, a, b] = location.hash.split("/"); return { mode: mode === "guess" ? "guess" : "show", a: WORKS[a] ? a : null, b: WORKS[b] ? b : b === "-" ? null : BACON }; };
pages.degrees = function () {
  dgIndex();
  let { mode, a, b } = dgArgs();
  if (mode === "guess" && !a && !location.hash.split("/")[3]) { [a, b] = randomPair(true); history.replaceState(history.state, "", dgHash(mode, a, b)); }
  const card = (p, i) => `<button type="button" class="dg-card" data-pick="${i}">${p ? avatar(p) : '<span class="avatar dg-none">?</span>'}<b>${p ? esc(P[p].n) : "Choose someone"}</b><small>${p ? "Change" : "Tap to search"}</small></button>`;
  const tabs = [["show", "Show me the link"], ["guess", "Let me guess"]].map(([k, l]) => k === mode ? `<b>${l}</b>` : `<a href="${dgHash(k, a, b)}" data-mode="${k}">${l}</a>`).join("");
  return `<h1>Six Degrees</h1><p class="muted">Link any two people through films you’ve watched.</p>
    <div class="filters subtabs dg-tabs">${tabs}</div>
    <div class="dg-pair">${card(a, 0)}<span>↔</span>${card(b, 1)}</div><div class="dg-find"></div>
    <div class="dg-btns"><button type="button" class="more" data-rand="1">🥓 To Kevin Bacon</button><button type="button" class="more" data-rand="0">🎲 Random pair</button></div>
    <div id="dg-out">${!a || !b ? '<p class="dg-say">Choose two people, or try a random pair.</p>' : a === b ? '<p class="dg-say">That’s the same person twice. Change one of them.</p>' : !distances(b).has(a) ? `<p class="dg-say">None of your films link ${esc(P[a].n)} and ${esc(P[b].n)}.</p>` : mode === "show" ? showLink(a, b) : ""}</div>`;
};
function showLink(a, b) {
  const n = distances(b).get(a);
  const bacon = b === BACON || a === BACON ? `<br><small>${esc(P[b === BACON ? a : b].n)}’s Bacon number is ${n}</small>` : "";
  if (n === 1) return `<p class="dg-say">Together in <b>${nOf(shared(a, b).length, "film")}</b> you’ve watched${bacon}</p>${togetherHtml(a, b)}`;
  const all = routes(a, b), rest = all.slice(1);
  return `<p class="dg-say">Linked through <b>${n - 1 === 1 ? "1 person" : `${n - 1} people`}</b> and <b>${n} films</b>${bacon}</p><div id="dg-main">${chainHtml(all[0])}</div>
    ${rest.length ? `<h2>${all.length === KEEP ? "More ways" : nOf(rest.length, "other way")}</h2><div class="dg-alts">${rest.map((s, i) => `<button type="button" data-alt="${i + 1}"${i >= 8 ? " hidden" : ""}>${avatar(s[1])}<span><b>${s.slice(1, -1).map(p => esc(P[p].n)).join(", ")}</b><small>${s.slice(1).map((p, j) => esc(F[shared(s[j], p)[0]].t)).join(" → ")}</small></span></button>`).join("")}</div>${rest.length > 8 ? '<button type="button" class="more" id="dg-more">Show more ways</button>' : ""}` : ""}`;
}

// The guessing game. people/films hold the chain so far; film is set while waiting for the next person.
const newGame = () => ({ people: [], films: [], film: null, wrong: 0, hints: 0, msg: "", over: "" });
function drawGame(a, b) {
  const g = DG.games[a + b] ||= newGame(), out = $("#dg-out"), d = distances(b), par = d.get(a);
  if (!g.people.length) g.people.push(a);
  const at = g.people[g.people.length - 1], name = p => esc(P[p].n);
  const redraw = () => drawGame(a, b);
  if (g.over) {
    const n = g.films.length;
    const extra = [g.wrong && `${g.wrong} wrong guess${g.wrong === 1 ? "" : "es"}`, g.hints && nOf(g.hints, "hint")].filter(Boolean).join(" and ");
    out.innerHTML = g.over === "won"
      ? `<p class="dg-say">🎉 You linked them in <b>${nOf(n, "film")}</b>${extra ? ` with ${extra}` : ""}.<br><small>${n === par ? "That’s the shortest possible!" : `The shortest is ${nOf(par, "film")}.`}</small></p>${chainHtml(g.people, g.films)}`
      : `<p class="dg-say">Here’s the shortest link, in <b>${nOf(par, "film")}</b>.</p>${chainHtml(routes(a, b)[0])}`;
    out.insertAdjacentHTML("beforeend", `<div class="dg-btns"><button type="button" class="more" id="dg-again">Try this pair again</button><a class="more" href="${dgHash("show", a, b)}">See every way</a></div>`);
    $("#dg-again").onclick = () => { delete DG.games[a + b]; redraw(); };
    return;
  }
  out.innerHTML = `<p class="dg-say">Get from ${name(a)} to ${name(b)}.<br><small>It can be done in ${nOf(par, "film")}.</small></p>
    ${chainHtml(g.people, g.films)}
    ${g.film ? `<div class="dg-chain"><div class="dg-via">${filmLine(g.film, `with ${name(at)}`)}</div></div>` : ""}
    <div class="dg-ask"><b>${g.film ? `Who else is in ${esc(F[g.film].t)}?` : `Name a film with ${name(at)}`}</b><div id="dg-guess"></div>
    <p id="dg-msg" role="status">${g.msg}</p></div>
    <div class="dg-btns">${g.film || g.films.length ? '<button type="button" class="more" id="dg-undo">Undo</button>' : ""}<button type="button" class="more" id="dg-hint">Hint</button><button type="button" class="more" id="dg-give">Show the answer</button></div>`;
  const no = m => { g.wrong++; g.msg = m; redraw(); $("#dg-guess input").focus({ preventScroll: true }); };
  const next = () => { $("#dg-guess input").focus({ preventScroll: true }); $(".dg-ask").scrollIntoView({ block: "nearest" }); };
  const win = f => { g.films.push(f); g.people.push(b); g.film = null; g.over = "won"; g.msg = ""; redraw(); out.scrollIntoView(); };
  if (!g.film) finder($("#dg-guess"), filmItems, "Type a film…", f => {
    if (!IN[f].has(at)) return no(F[f].cast.some(c => c[0] === at) ? `❌ ${name(at)} is only in ${esc(F[f].t)} as archive footage, so it doesn’t count.` : `❌ ${name(at)} isn’t in ${esc(F[f].t)}.`);
    if (IN[f].has(b)) return win(f);
    g.film = f; g.msg = `✅ Yes. ${name(b)} isn’t in it, so pick someone who is.`; redraw(); next();
  });
  else finder($("#dg-guess"), peopleItems, "Type a name…", p => {
    // Namesakes look alike in the list, so accept whichever one is in the film
    if (!IN[g.film].has(p)) p = [...IN[g.film].keys()].find(q => plain(P[q].n) === plain(P[p].n)) || p;
    if (!IN[g.film].has(p)) return no(`❌ ${name(p)} isn’t listed in ${esc(F[g.film].t)}.`);
    if (g.people.includes(p)) return no(`${name(p)} is already in your chain. Try someone else.`);
    g.films.push(g.film); g.people.push(p); g.film = null; g.msg = `✅ Now find a film with ${name(p)}.`; redraw(); next();
  });
  if ($("#dg-undo")) $("#dg-undo").onclick = () => { if (g.film) g.film = null; else { g.film = g.films.pop(); g.people.pop(); } g.msg = ""; redraw(); };
  $("#dg-hint").onclick = () => {
    g.hints++;
    if (g.film) {
      const p = [...IN[g.film].keys()].filter(q => !g.people.includes(q)).sort((x, y) => (d.get(x) ?? 99) - (d.get(y) ?? 99) || WORKS[y].length - WORKS[x].length)[0];
      g.msg = p ? `💡 Try ${name(p)}. From there it’s ${nOf(d.get(p), "more film")}.` : "💡 Nobody else is listed in this one. Tap Undo and try another film.";
    } else {
      const s = routes(at, b)[0], f = shared(at, s[1])[0];
      g.msg = s.length === 2 ? `💡 They’re in a film together, from ${esc(F[f].y)}.` : `💡 Think of a ${esc(F[f].y)} film with ${name(s[1])}.`;
    }
    redraw();
  };
  $("#dg-give").onclick = () => { g.over = "shown"; redraw(); };
}

// "Films together" window on a person's page
function togetherWindow(id) {
  dgIndex(); if (!WORKS[id]) return;
  const first = esc(P[id].n), count = {};
  WORKS[id].forEach(f => IN[f].forEach((_, q) => { if (q !== id) count[q] = (count[q] || 0) + 1; }));
  const most = Object.keys(count).sort((x, y) => count[y] - count[x] || WORKS[y].length - WORKS[x].length).slice(0, 8);
  $(".person-hero").insertAdjacentHTML("afterend", `<button type="button" class="dg-open"><span>👥</span><span>Films together<small>See the films shared with anyone else</small></span><em>View ›</em></button>`);
  // Inside #app, so moving to another page removes it
  $("#app").insertAdjacentHTML("beforeend", `<dialog class="dg-win" aria-label="Films together"><button type="button" class="dg-x" aria-label="Close">✕</button><h2>Films together</h2><p class="muted">${first} and…</p><div class="dg-wfind"></div><div class="dg-wout"></div></dialog>`);
  const win = $(".dg-win"), out = win.querySelector(".dg-wout");
  const start = () => { out.innerHTML = most.length ? `<h3>Most films together</h3><div class="dg-alts">${most.map(p => `<button type="button" data-with="${p}">${avatar(p)}<span><b>${esc(P[p].n)}</b><small>${nOf(count[p], "film")}</small></span></button>`).join("")}</div>` : ""; };
  const input = finder(win.querySelector(".dg-wfind"), () => peopleItems().filter(i => i.id !== id), "Type a name…", p => pick(p));
  const pick = p => {
    input.value = P[p].n; input.blur(); win.querySelector(".dg-hits").innerHTML = "";
    const n = shared(id, p).length;
    out.innerHTML = `<div class="dg-who dg-head">${avatar(p)}<span>${personLink(p)}<small>${n ? `${nOf(n, "film")} together` : "No films together that you’ve watched"}</small></span></div>${n ? togetherHtml(id, p) : `<a class="dg-link" href="${dgHash("show", id, p)}">See how they link up ›</a>`}<button type="button" class="more" data-start>Choose someone else</button>`;
    win.scrollTop = 0;
  };
  const reset = () => { input.value = ""; win.querySelector(".dg-hits").innerHTML = ""; start(); };
  $(".dg-open").onclick = () => { reset(); win.showModal(); input.blur(); win.scrollTop = 0; };
  win.onclick = e => {
    const w = e.target.closest("[data-with]"); if (w) return pick(w.dataset.with);
    if (e.target.closest("[data-start]")) return reset();
    const r = win.getBoundingClientRect(), outside = e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right;
    if (e.target.closest(".dg-x, a") || (e.target === win && outside)) win.close();
  };
}

const _afterDegrees = afterRender;
afterRender = function (r) {
  _afterDegrees(r);
  if (r === "person" && $(".person-hero")) togetherWindow(location.hash.split("/")[2]);
  if (r !== "degrees") return;
  const { mode, a, b } = dgArgs();
  document.querySelectorAll("[data-mode]").forEach(l => l.onclick = e => { e.preventDefault(); dgGo(l.dataset.mode, a, b); });
  document.querySelectorAll("[data-rand]").forEach(x => x.onclick = () => dgGo(mode, ...randomPair(x.dataset.rand === "1")));
  document.querySelectorAll("[data-pick]").forEach(x => x.onclick = () => {
    const i = x.dataset.pick, box = $(".dg-find");
    document.querySelectorAll("[data-pick]").forEach(c => c.classList.toggle("on", c === x && DG.pick !== i));
    if (DG.pick === i) { DG.pick = null; box.innerHTML = ""; return; }
    DG.pick = i;
    finder(box, peopleItems, i === "0" ? "First person…" : "Second person…", p => dgGo(mode, i === "0" ? p : a, i === "0" ? b : p)).focus();
  });
  DG.pick = null;
  document.querySelectorAll("[data-alt]").forEach(x => x.onclick = () => {
    $("#dg-main").innerHTML = chainHtml(routes(a, b)[+x.dataset.alt]);
    document.querySelectorAll("[data-alt]").forEach(c => c.classList.toggle("on", c === x));
    $("#dg-main").scrollIntoView();
  });
  if ($("#dg-more")) $("#dg-more").onclick = () => { const hidden = [...document.querySelectorAll("[data-alt][hidden]")]; hidden.slice(0, 20).forEach(x => x.hidden = false); if (hidden.length <= 20) $("#dg-more").remove(); };
  if (mode === "guess" && a && b && a !== b && distances(b).has(a)) drawGame(a, b);
};
