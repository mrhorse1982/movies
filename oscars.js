"use strict";
// Oscars: #/oscars (every year), #/oscars/<film year>/<all|main|won|best>, #/oscars/awards (every award),
// #/oscars/award/<award>/<all|won>/<any|seen|unseen> (one award through the years), #/oscars/vs/<all|joint|yes|no|na> (Carl's ratings against the Best Picture winner),
// #/oscars/watchlist/<best|three|won> (Oscar winners not seen yet, with one picked for tonight).
// Data from data/oscars.json (fetch_oscars.py), loaded the first time it's needed. A nominee counts as seen when its
// TMDB id is in the diary, so new viewings show up here without refreshing the Oscars data.
let OSC = null, oscLoad = null;
const loadOscars = () => oscLoad ||= Promise.all(["oscars", "oscar_people", "oscar_picks"].map(n => fetch(`data/${n}.json`).then(r => r.json()))).then(([d, people, picks]) => {
  d.picks = picks; // Carl's own winner in years where his top films are tied: {film year: IMDb id}
  d.people = people; // nominee's IMDb id -> Person ID (link_oscar_people.py)
  const mine = {}; Object.entries(F).forEach(([m, f]) => { if (f.tm) mine[f.tm] = m; });
  // The year check stops a TV series in the diary matching an unrelated film with the same TMDB number.
  Object.values(d.films).forEach(f => { const m = mine[f.id]; if (m && Math.abs(F[m].y - f.y) <= 2) f.m = m; });
  const special = d.cats.length - 1, main = d.cats.indexOf("Title Writing");
  d.years.forEach(y => {
    y.key = y.y.slice(0, 4); y.f = {};
    y.a.forEach(([cat, ids, won]) => ids.forEach(id => {
      const x = y.f[id] ||= { id, noms: 0, wins: 0, main: false, best: false, bestWon: false, special: false };
      if (cat === special) { x.special = true; return; }
      x.noms++; x.wins += won; x.main ||= cat <= main;
      if (cat === 0) { x.best = true; x.bestWon ||= !!won; }
    }));
    y.list = Object.values(y.f).sort((a, b) => b.bestWon - a.bestWon || b.noms - a.noms || b.wins - a.wins || d.films[a.id].t.localeCompare(d.films[b.id].t));
    y.winner = y.list.find(x => x.bestWon);
  });
  // One page per award. Awards once split into two (black-and-white and colour, drama and comedy) share a page.
  const awards = {};
  d.cats.forEach((n, i) => {
    const base = n.replace(/ \((B&W|Colour|Drama|Comedy)\)$/, ""), name = d.cats.includes(base) ? base : n;
    (awards[name] ||= { name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), cats: [], years: [] }).cats.push(i);
  });
  d.awards = Object.values(awards);
  d.awards.forEach(w => d.years.forEach(y => {
    // One entry per nomination, so two nominees from the same film each get their own.
    const list = y.a.filter(a => w.cats.includes(a[0])).flatMap(([, ids, won, who]) => ids.map(id => ({ id, won, who })));
    if (list.length) w.years.push({ y, list: list.sort((a, b) => b.won - a.won) });
  }));
  OSC = d;
}).catch(e => { oscLoad = null; throw e; });

const plural = (n, one) => `${n.toLocaleString()} ${one}${n === 1 ? "" : "s"}`;
const oscSeen = x => OSC.films[x.id].m;
const oscCount = list => `${list.filter(oscSeen).length} of ${list.length}`;
const oscTally = x => [x.wins ? `🏆 ${plural(x.wins, "win")}` : "", x.noms ? plural(x.noms, "nomination") : "", x.special ? "special award" : ""].filter(Boolean).join(" · ");
const oscUrl = id => { const f = OSC.films[id]; return f.id ? tmdbUrl(f.id) : `https://www.imdb.com/title/${id}/`; };
function oscPoster(x, note) {
  const f = OSC.films[x.id];
  return f.m ? poster(f.m, { note }) : unseenPoster({ t: f.t, d: f.y || "", p: f.p, url: f.id ? "" : oscUrl(x.id), id: f.id }, note);
}
const oscLink = id => { const f = OSC.films[id];
  return f.m ? `<a class="os-yes" href="#/film/${f.m}">${esc(f.t)}</a>` : `<a href="${oscUrl(id)}" target="_blank" rel="noopener">${esc(f.t)}</a>`; };
// Nominees: a list of [name, IMDb id], linked when they have a page here, or plain text (a song title or a country).
const oscWho = who => typeof who === "string" ? esc(who) : who.map(([n, nm]) => { const p = OSC.people[nm];
  return P[p] ? `<a href="#/person/${p}"${P[p].x ? ' class="dead"' : ""}>${esc(n)}${P[p].x ? " †" : ""}</a>` : esc(n); }).join(", ");
const oscBar = list => `<span class="os-bar"><i style="width:${list.length ? list.filter(oscSeen).length / list.length * 100 : 0}%"></i></span>`;
// Seen films first, then the ones still to watch.
function oscSplit(list, note) {
  const part = (title, l, none) => `<h2 class="section">${title} (${l.length})</h2>${l.length ? `<div class="sqgrid os-grid">${l.map(x => oscPoster(x, note(x))).join("")}</div>` : `<p class="muted">${none}</p>`}`;
  return part("✓ Seen", list.filter(oscSeen), "None of these seen yet.") + part("Not seen yet", list.filter(x => !oscSeen(x)), "You've seen them all.");
}
const oscTabs = cur => `<div class="filters subtabs">${[["years", "By year", "#/oscars"], ["best-picture", "Best Picture", "#/oscars/award/best-picture"], ["awards", "All awards", "#/oscars/awards"], ["vs", "You vs the Academy", "#/oscars/vs"], ["watchlist", "Watchlist", "#/oscars/watchlist"]].map(([k, l, h]) => k === cur ? `<b>${l}</b>` : `<a href="${h}">${l}</a>`).join("")}</div>`;

pages.oscars = function (key, scope, ...rest) {
  if (!OSC) {
    loadOscars().then(() => { if (/^#\/oscars/.test(location.hash)) route(); })
      .catch(() => { const el = $("#oscwait"); if (el) el.textContent = "The Oscars data didn't load. Refresh the page to try again."; });
    return `<h1>Oscars</h1><p class="muted" id="oscwait">Loading…</p>`;
  }
  if (key === "awards") return oscAwards();
  if (key === "vs") return oscVersus(scope);
  if (key === "watchlist") return oscWatchlist(scope);
  if (key === "award") return oscAward(scope, ...rest);
  if (key === "winners") return oscAward("best-picture", "won"); // address of an earlier page
  if (key) { const y = OSC.years.find(y => y.key === key); return y ? oscYear(y, scope) : notFound(); }
  const all = [...new Set(OSC.years.flatMap(y => y.list.map(x => x.id)))].map(id => ({ id }));
  const best = OSC.years.flatMap(y => y.list.filter(x => x.best)), won = OSC.years.map(y => y.winner);
  const full = OSC.years.filter(y => y.list.filter(x => x.best).every(oscSeen)).length;
  const decades = [...new Set(OSC.years.map(y => y.key.slice(0, 3)))];
  const card = y => { const f = OSC.films[y.winner.id], b = y.list.filter(x => x.best);
    return `<a class="os-card" href="#/oscars/${y.key}">${f.p ? `<img loading="lazy" alt="" class="${f.m ? "" : "no"}" src="${isrc(f.p, "w154")}">` : "<em></em>"}
      <span><b>${y.y}</b><small>${f.m ? "✓ " : ""}${esc(f.t)}</small>${oscBar(y.list)}<small>Seen ${oscCount(y.list)} nominated films</small><small>Best Picture: ${oscCount(b)}</small></span></a>`; };
  return `<h1>Oscars</h1>${oscTabs("years")}
    <p class="muted">Every film nominated for an Academy Award, split into the ones in your diary and the ones you haven't seen. Years are the years the films were honoured for, so the ceremony was usually early the next year. Each card shows that year's Best Picture winner.</p>
    <div class="tiles">${tile(oscCount(won), "Best Picture winners seen", "🏆")}${tile(oscCount(best), "Best Picture nominees seen")}
      ${tile(`${all.filter(oscSeen).length.toLocaleString()} of ${all.length.toLocaleString()}`, "Nominated films seen", "🎬")}${tile(full, "Years with every Best Picture nominee seen", "✅")}</div>
    ${decades.map(d => `<h2 class="section">${d}0s</h2><div class="os-years">${OSC.years.filter(y => y.key.startsWith(d)).map(card).join("")}</div>`).join("")}`;
};

const oscAll = (w, won) => w.years.flatMap(r => won ? r.list.filter(x => x.won) : r.list);
function oscAwards() {
  // Awards still given come first, in the usual order; then the discontinued ones, most recently given first.
  // Honorary awards are still given, but rarely name a film, so their last year here doesn't mean they stopped.
  const last = w => w.years[0].y.n, now = w => last(w) === OSC.years[0].n || w === OSC.awards[OSC.awards.length - 1];
  const current = OSC.awards.filter(now), old = OSC.awards.filter(w => !now(w)).sort((a, b) => last(b) - last(a));
  return `<h1>Oscars by award</h1>${oscTabs("awards")}<p class="muted">Pick an award to see its winners and nominees for every year.</p>
    ${[["Given today", current], ["No longer given", old]].map(([t, l]) => `<h2 class="section">${t} (${l.length})</h2><div class="os-years">${l.map(w => { const all = oscAll(w), won = oscAll(w, true), ys = w.years.map(r => r.y.y);
      return `<a class="os-card" href="#/oscars/award/${w.slug}"><span><b>${esc(w.name)}</b><small>${ys.length > 1 ? `${ys[ys.length - 1]} to ${ys[0]}` : ys[0]}</small>${oscBar(all)}
        <small>Seen ${oscCount(all)} nominees</small><small>Winners: ${oscCount(won)}</small></span></a>`; }).join("")}</div>`).join("")}`;
}

function oscAward(slug, who, seen) {
  const w = OSC.awards.find(w => w.slug === slug); if (!w) return notFound();
  if (who !== "won") who = "all";
  if (seen !== "seen" && seen !== "unseen") seen = "any";
  const base = w.years.map(r => ({ y: r.y, list: who === "won" ? r.list.filter(x => x.won) : r.list }));
  const keep = { any: () => true, seen: x => oscSeen(x), unseen: x => !oscSeen(x) };
  const count = k => base.reduce((n, r) => n + r.list.filter(keep[k]).length, 0);
  const rows = base.map(r => ({ y: r.y, all: r.list, list: r.list.filter(keep[seen]) })).filter(r => r.list.length);
  const pills = (items, cur, href) => `<div class="filters">${items.map(([k, l]) => k === cur ? `<b>${l}</b>` : `<a href="${href(k)}">${l}</a>`).join("")}</div>`;
  const best = w.slug === "best-picture", special = w.name === OSC.cats[OSC.cats.length - 1];
  const note = x => [x.won && !special ? "🏆 Won" : "", oscSeen(x) ? "" : "not seen"].filter(Boolean).join(" · ");
  // Best Picture is given to the producers; the film itself is what matters here, so leave their names out.
  const item = x => best ? oscPoster(x, note(x)) : `<div class="os-item">${oscPoster(x, note(x))}<small>${oscWho(x.who)}</small></div>`;
  const decades = [...new Set(rows.map(r => r.y.key.slice(0, 3)))];
  const all = oscAll(w), won = oscAll(w, true);
  const full = w.years.filter(r => r.list.every(oscSeen)).length;
  return `<h1>${esc(w.name)}</h1>${oscTabs(best ? "best-picture" : "")}
    <div class="tiles">${tile(oscCount(won), "Winners seen", "🏆")}${tile(oscCount(all), "Winners and nominees seen", "🎬")}${tile(`${full} of ${w.years.length}`, "Years with every nominee seen", "✅")}</div>
    ${special ? "" : pills([["all", "Winners and nominees"], ["won", "Winners only"]], who, k => `#/oscars/award/${w.slug}/${k}/${seen}`)}
    ${pills([["any", "Seen and not seen"], ["seen", "✓ Seen"], ["unseen", "Not seen yet"]].map(([k, l]) => [k, `${l} (${count(k)})`]), seen, k => `#/oscars/award/${w.slug}/${who}/${k}`)}
    ${decades.length > 1 ? `<div class="os-decades"><span class="muted small">Jump to</span>${decades.map(d => `<button class="more" data-dec="${d}">${d}0s</button>`).join("")}</div>` : ""}
    ${rows.length ? rows.map((r, i) => `<section class="os-row"${rows[i - 1]?.y.key.slice(0, 3) !== r.y.key.slice(0, 3) ? ` id="osd${r.y.key.slice(0, 3)}"` : ""}>
      <h2 class="section"><a href="#/oscars/${r.y.key}">${r.y.y}</a><span class="more-link">${who === "won" ? "" : `seen ${oscCount(r.all)}`}</span></h2>
      <div class="shelf">${r.list.map(item).join("")}</div></section>`).join("") : '<p class="muted">No films match.</p>'}`;
}

function oscYear(y, scope) {
  const scopes = { all: ["Every nominated film", () => true], main: ["Picture, directing, acting, writing", x => x.main], won: ["Winners", x => x.wins], best: ["Best Picture", x => x.best] };
  if (!Object.hasOwn(scopes, scope || "")) scope = "all";
  const i = OSC.years.indexOf(y), next = OSC.years[i - 1], prev = OSC.years[i + 1];
  const pick = k => y.list.filter(scopes[k][1]);
  const arrow = (o, s) => o ? `<a href="#/oscars/${o.key}/${scope}" title="${o.y}">${s}</a>` : "";
  const cats = [...new Set(y.a.map(a => a[0]))];
  return `<span class="eyebrow"><a href="#/oscars">Oscars</a> · ${ordinal(y.n)} Academy Awards, held in ${y.h}</span>
    <div class="otd-head"><h1 class="display otd-title">Films of ${y.y}</h1><span class="otd-nav">${arrow(prev, "‹")}${arrow(next, "›")}</span>
      <span class="filters os-pick"><select class="osy" aria-label="Oscars year">${OSC.years.map(o => `<option value="${o.key}"${o === y ? " selected" : ""}>${o.y}</option>`).join("")}</select></span></div>
    <div class="tiles">${tile(oscCount(y.list), "Nominated films seen", "🎬")}${tile(oscCount(pick("best")), "Best Picture nominees seen", "🏆")}${tile(oscCount(pick("won")), "Winning films seen")}</div>
    <h2 class="section">Award by award <button class="more os-jump">Seen / not seen ↓</button></h2><p class="muted">🏆 won · ✓ seen</p>
    <div class="os-cats">${cats.map(c => `<div class="panel"><h2>${esc(OSC.cats[c])}<a class="more-link" href="#/oscars/award/${OSC.awards.find(w => w.cats.includes(c)).slug}">Every year →</a></h2><ul>${y.a.filter(a => a[0] === c).map(([, ids, won, who]) =>
      `<li class="${won ? "won" : ""}"><span>${won ? "🏆" : ""}</span><div>${ids.map(id => oscLink(id)).join(", ")}${who ? `<small>${oscWho(who)}</small>` : ""}</div></li>`).join("")}</ul></div>`).join("")}</div>
    <div class="filters os-scope">${Object.entries(scopes).map(([k, [l]]) => { const t = `${l} (${pick(k).length})`; return k === scope ? `<b>${t}</b>` : `<a href="#/oscars/${y.key}/${k}">${t}</a>`; }).join("")}</div>
    ${oscSplit(pick(scope), oscTally)}`;
}

// Everything one film or person won or was nominated for, newest first. Null when there is nothing.
function oscRecord(kind, id) {
  const mine = who => Array.isArray(who) && who.some(([, nm]) => OSC.people[nm] === id), rows = [], special = OSC.cats.length - 1;
  OSC.years.forEach(y => {
    y.a.forEach(([c, ids, won, who, writers]) => {
      if (kind === "film" ? ids.some(t => OSC.films[t].m === id) : mine(who) || mine(writers)) rows.push({ y, won, name: OSC.cats[c], ids, who, writers, special: c === special });
    });
    if (kind === "person") y.s.forEach(([name, who]) => { if (mine(who)) rows.push({ y, name, ids: [], who, special: true }); });
  });
  if (!rows.length) return null;
  const years = new Set(rows.map(r => r.y)).size;
  const detail = r => {
    const year = `<a href="#/oscars/${r.y.key}">${r.y.y}</a>`, song = r.writers ? esc(r.who) : "";
    if (kind === "film") return [song, r.writers ? oscWho(r.writers) : oscWho(r.who), years > 1 ? year : ""];
    return [r.ids.map(oscLink).join(", "), song, year];
  };
  const part = (title, l, icon) => l.length ? `<h3>${title}</h3><ul>${l.map(r => `<li><span>${icon}</span><div><b>${esc(r.name)}</b><small>${detail(r).filter(Boolean).join(" · ")}</small></div></li>`).join("")}</ul>` : "";
  const real = rows.filter(r => !r.special), won = real.filter(r => r.won), extra = rows.filter(r => r.special);
  const sum = [real.length ? (won.length ? `${plural(won.length, "Oscar win")} from ${plural(real.length, "nomination")}` : plural(real.length, "Oscar nomination")) : "",
    extra.length ? plural(extra.length, real.length ? "special award" : "special Oscar") : ""].filter(Boolean).join(" · ");
  const foot = kind === "film" ? `<p><a href="#/oscars/${rows[0].y.key}">All the Oscar films of ${rows[0].y.y} →</a></p>` : "";
  return { sum, best: kind === "film" && won.some(r => r.name === "Best Picture"),
    html: part("Won", won, "🏆") + part("Special awards", extra, "🏅") + part("Nominated", real.filter(r => !r.won), "·") + foot };
}

// You vs the Academy: each year's Best Picture nominees in the order Carl rated them, with the winner marked.
// Films with the same stars share a place; none of them is ever picked out as his choice.
// In a tied year he can choose his own winner. A choice is kept in this browser; ones saved in data/oscar_picks.json
// apply on every device. A choice stops counting if a later rating means the film is no longer tied for the top.
const PICKS = "oscarPicks";
const localPicks = () => { try { return JSON.parse(localStorage.getItem(PICKS)) || {}; } catch (e) { return {}; } };
function setPick(year, id) {
  const l = localPicks(); l[year] = id; // null undoes a saved choice
  if ((OSC.picks[year] || null) === id) delete l[year];
  try { localStorage.setItem(PICKS, JSON.stringify(l)); return true; } catch (e) { return false; }
}
function oscVersus(show) {
  const verdicts = { yes: "You agreed", joint: "Your joint top", no: "You disagreed", na: "Can't compare yet" };
  if (!Object.hasOwn(verdicts, show || "")) show = "all";
  const local = localPicks(), picks = { ...OSC.picks, ...local };
  const years = OSC.years.map(y => {
    const list = y.list.filter(x => x.best).map(x => { const m = oscSeen(x), a = m ? FILMSTATS[m].avg : null;
      return { id: x.id, m, won: x.bestWon, r: a == null ? null : Math.round(a * 2) / 2 }; }); // compare the stars shown on the page
    const rated = list.filter(x => x.r != null).sort((a, b) => b.r - a.r || OSC.films[a.id].t.localeCompare(OSC.films[b.id].t));
    rated.forEach(x => { x.place = rated.findIndex(o => o.r === x.r) + 1; x.tied = rated.filter(o => o.r === x.r).length > 1; });
    const win = list.find(x => x.won), top = rated.filter(x => x.place === 1), tie = top.length > 1;
    const mine = tie && top.find(x => x.id === picks[y.key]);
    if (mine) {
      top.forEach(x => { x.place = 2; x.tied = top.length > 2; }); mine.place = 1; mine.tied = false; mine.mine = true;
      rated.sort((a, b) => a.place - b.place);
    }
    if (tie) top.forEach(x => x.choose = true);
    const v = win.r == null || rated.length < 2 ? "na" : win.place > 1 ? "no" : win.tied ? "joint" : "yes";
    return { y, list, rated, v, tie, mine, why: v !== "na" ? "" : !win.m ? "Winner not seen" : win.r == null ? "Winner not rated" : "Only the winner rated" };
  });
  const open = years.filter(x => x.tie && !x.mine).length;
  const of = v => years.filter(x => x.v === v), known = years.filter(x => x.rated.length);
  const pill = (k, l, n) => k === show ? `<b>${l} (${n})</b>` : `<a href="#/oscars/vs${k === "all" ? "" : "/" + k}">${l} (${n})</a>`;
  const rest = (label, l) => l.length ? `<li class="off"><span>–</span><div>${label}: ${l.map(x => (x.won ? "🏆 " : "") + oscLink(x.id)).join(", ")}</div></li>` : "";
  const card = c => `<div class="panel os-vs"><h2><a href="#/oscars/${c.y.key}">${c.y.y}</a><span class="os-tag ${c.v}">${c.why || verdicts[c.v]}</span></h2><ul>
    ${c.rated.map(x => `<li class="${x.won ? "won" : ""}"><span>${x.place}${x.tied ? "=" : ""}</span><div>${x.won ? "🏆 " : ""}<a href="#/film/${x.m}">${esc(OSC.films[x.id].t)}</a>${x.mine ? "<small>⭐ Your winner</small>" : ""}</div>${x.choose ? `<button class="os-choose${x.mine ? " on" : ""}" data-y="${c.y.key}" data-id="${x.mine ? "" : x.id}">${x.mine ? "Undo" : "Choose"}</button>` : ""}${stars(x.r)}</li>`).join("")}
    ${rest("Seen, not rated", c.list.filter(x => x.m && x.r == null))}${rest("Not seen", c.list.filter(x => !x.m))}</ul></div>`;
  return `<h1>You vs the Academy</h1>${oscTabs("vs")}
    <p class="muted">Each year's Best Picture nominees in the order you rated them. 🏆 is the film that won. Films you gave the same stars share a place. Years where you haven't rated any nominee are only under Can't compare yet.</p>
    <div class="tiles">${tile(of("yes").length, "You agreed: the winner is your favourite", "✅")}${tile(of("joint").length, "Joint top: you rated the winner level with others", "🤝")}${tile(of("no").length, "You disagreed: you preferred another film", "❌")}</div>
    <div class="filters">${pill("all", "All", known.length)}${Object.entries(verdicts).map(([k, l]) => pill(k, l, of(k).length)).join("")}</div>
    ${open ? `<p class="muted">In ${plural(open, "year")} your top films are tied. Tap Choose to name your winner.</p>` : ""}
    ${Object.keys(local).length ? `<div class="os-save"><span>Your choices are saved in this browser only. To keep them for good, copy them and paste them to Claude.</span><button class="more os-copy">Copy my choices</button><pre hidden></pre></div>` : ""}
    ${show === "na" ? `<p class="muted">These need a rating for the winner and at least one other nominee.</p>` : ""}
    <div class="os-cats">${(show === "all" ? known : of(show)).map(card).join("")}</div>`;
}

// Watchlist: Oscar-winning feature films not in the diary, most wins first. Shorts are left out.
const WATCH = { best: ["Best Picture winners", x => x.bestWon], three: ["3 or more wins", x => x.wins >= 3], won: ["Any winner", () => true] };
const watchState = {}; // per list: the films still to be suggested and how many posters are showing, kept while the site is open
function watchFilms(k) {
  const o = {}, short = new Set(OSC.cats.map((n, i) => /Short/.test(n) ? i : -1));
  OSC.years.forEach(y => {
    const shorts = new Set(y.a.filter(a => short.has(a[0])).flatMap(a => a[1]));
    y.list.forEach(x => { if (oscSeen(x) || shorts.has(x.id)) return;
      const q = o[x.id] ||= { id: x.id, y: y.y, wins: 0, noms: 0, bestWon: false }; q.wins += x.wins; q.noms += x.noms; q.bestWon ||= x.bestWon; });
  });
  return Object.values(o).filter(x => x.wins && WATCH[k][1](x)).sort((a, b) => b.wins - a.wins || b.bestWon - a.bestWon || b.noms - a.noms || b.y.localeCompare(a.y));
}
// Every film comes up once before any is suggested again.
function watchNext(k, list) {
  const st = watchState[k] ||= { left: [], shown: 60 }, last = st.now;
  if (!st.left.length) st.left = list.map(x => x.id).filter(id => id !== last || list.length === 1);
  st.now = st.left.splice(Math.floor(Math.random() * st.left.length), 1)[0];
}
function watchPick(k, list) {
  const x = list.find(x => x.id === watchState[k].now);
  return `${oscPoster(x, "opens TMDB")}<div><span class="eyebrow">Tonight's pick</span><h2>${esc(OSC.films[x.id].t)}</h2>
    <p><a href="#/oscars/${x.y.slice(0, 4)}">${x.y}</a>${x.bestWon ? " · <b>Best Picture winner</b>" : ""}</p><p>🏆 ${plural(x.wins, "win")} from ${plural(x.noms, "nomination")}</p></div>`;
}
const watchGrid = (k, list) => list.slice(0, watchState[k].shown).map(x => oscPoster(x, `🏆 ${x.wins} · ${x.y}`)).join("");
function oscWatchlist(k) {
  if (!Object.hasOwn(WATCH, k || "")) k = "best";
  const lists = Object.fromEntries(Object.keys(WATCH).map(w => [w, watchFilms(w)])), list = lists[k];
  if (list.length && !list.some(x => x.id === watchState[k]?.now)) watchNext(k, list);
  return `<h1>Oscar watchlist</h1>${oscTabs("watchlist")}<p class="muted">Oscar-winning films you haven't seen, biggest winners first. Films drop off once they're in your diary.</p>
    ${list.length ? `<div class="os-tonight">${watchPick(k, list)}</div>${list.length > 1 ? `<button class="btn os-again">🎲 Pick another</button>` : ""}` : ""}
    <div class="filters">${Object.entries(WATCH).map(([w, [l]]) => { const t = `${l} (${lists[w].length.toLocaleString()})`; return w === k ? `<b>${t}</b>` : `<a href="#/oscars/watchlist/${w}">${t}</a>`; }).join("")}</div>
    ${list.length ? `<div class="sqgrid os-grid os-watch">${watchGrid(k, list)}</div><button class="more os-more"${list.length > watchState[k].shown ? "" : " hidden"}>Show more</button>` : `<p class="muted">You've seen them all.</p>`}`;
}

const _afterOscars = afterRender;
afterRender = function (r) {
  _afterOscars(r);
  document.querySelectorAll("[data-dec]").forEach(b => b.onclick = () => $(`#osd${b.dataset.dec}`).scrollIntoView());
  document.querySelectorAll(".os-choose").forEach(b => b.onclick = () => {
    if (setPick(b.dataset.y, b.dataset.id || null)) route(); else b.textContent = "Can't save here"; // e.g. storage switched off
  });
  if ($(".os-copy")) $(".os-copy").onclick = async e => {
    const text = "My Oscar winners\n" + Object.entries(localPicks()).sort((a, b) => b[0] - a[0]).map(([y, id]) => `${y}: ${id ? `${OSC.films[id].t} (${id})` : "no choice"}`).join("\n");
    try { await navigator.clipboard.writeText(text); e.target.textContent = "Copied ✓"; }
    catch (err) { const pre = $(".os-save pre"); pre.textContent = text; pre.hidden = false; }
  };
  if ($(".os-watch")) {
    const k = location.hash.split("/")[3], key = Object.hasOwn(WATCH, k || "") ? k : "best", list = watchFilms(key);
    if ($(".os-again")) $(".os-again").onclick = () => { watchNext(key, list); $(".os-tonight").innerHTML = watchPick(key, list); };
    $(".os-more").onclick = e => { watchState[key].shown += 120; $(".os-watch").innerHTML = watchGrid(key, list); e.target.hidden = watchState[key].shown >= list.length; };
  }
  if ($(".os-jump")) $(".os-jump").onclick = () => $(".os-scope").scrollIntoView();
  // The film filters sit far down the page, so redraw in place (same history entry) instead of jumping to the top.
  document.querySelectorAll(".os-scope a").forEach(a => a.onclick = e => { e.preventDefault(); history.replaceState(history.state, "", a.getAttribute("href")); route(); });
  // The year picker has no id on purpose: route() would restore its old value on Back and jump forward again.
  if (r === "oscars" && $(".osy")) $(".osy").onchange = e => { const [, , , scope] = location.hash.split("/"); if (e.target.value !== location.hash.split("/")[2]) location.hash = `#/oscars/${e.target.value}/${scope || "all"}`; };
  // Film and person pages: a button that opens their wins and nominations in a pop-up window.
  const hash = location.hash;
  if (r === "film" || r === "person") loadOscars().then(() => {
    const id = hash.split("/")[2], at = r === "film" ? $(".film-info .byline") : $(".person-hero");
    if (location.hash !== hash || !at || $(".os-open")) return;
    const rec = oscRecord(r, id);
    if (!rec) return;
    at.insertAdjacentHTML("afterend", `<button class="os-open"><span>🏆</span><span>${rec.sum}${rec.best ? "<small>Best Picture winner</small>" : ""}</span><em>View ›</em></button>`);
    // The window lives inside #app, so moving to another page removes it.
    $("#app").insertAdjacentHTML("beforeend", `<dialog class="os-win" aria-label="Oscars"><button class="os-x" aria-label="Close">✕</button>
      <h2>${esc(r === "film" ? F[id].t : P[id].n)}</h2><p class="muted">${rec.sum}</p>${rec.html}</dialog>`);
    const win = $(".os-win");
    $(".os-open").onclick = () => { win.showModal(); win.scrollTop = 0; };
    // Close on ✕, on any link (it may point at the page underneath) and on a tap outside the window.
    win.onclick = e => { const b = win.getBoundingClientRect(), out = e.clientY < b.top || e.clientY > b.bottom || e.clientX < b.left || e.clientX > b.right;
      if (e.target.closest(".os-x, a") || (e.target === win && out)) win.close(); };
  }).catch(() => {});
};
