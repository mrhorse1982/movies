"use strict";
// Oscars: #/oscars (every year), #/oscars/winners (Best Picture winners), #/oscars/<film year>/<all|main|won|best>.
// Data from data/oscars.json (fetch_oscars.py), loaded the first time it's needed. A nominee counts as seen when its
// TMDB id is in the diary, so new viewings show up here without refreshing the Oscars data.
let OSC = null, oscLoad = null;
const loadOscars = () => oscLoad ||= fetch("data/oscars.json").then(r => r.json()).then(d => {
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
const oscBar = list => `<span class="os-bar"><i style="width:${list.length ? list.filter(oscSeen).length / list.length * 100 : 0}%"></i></span>`;
// Seen films first, then the ones still to watch.
function oscSplit(list, note) {
  const part = (title, l, none) => `<h2 class="section">${title} (${l.length})</h2>${l.length ? `<div class="sqgrid os-grid">${l.map(x => oscPoster(x, note(x))).join("")}</div>` : `<p class="muted">${none}</p>`}`;
  return part("✓ Seen", list.filter(oscSeen), "None of these seen yet.") + part("Not seen yet", list.filter(x => !oscSeen(x)), "You've seen them all.");
}
const oscTabs = cur => `<div class="filters subtabs">${[["years", "Every year", "#/oscars"], ["winners", "Best Picture winners", "#/oscars/winners"]].map(([k, l, h]) => k === cur ? `<b>${l}</b>` : `<a href="${h}">${l}</a>`).join("")}</div>`;

pages.oscars = function (key, scope) {
  if (!OSC) {
    loadOscars().then(() => { if (/^#\/oscars/.test(location.hash)) route(); })
      .catch(() => { const el = $("#oscwait"); if (el) el.textContent = "The Oscars data didn't load. Refresh the page to try again."; });
    return `<h1>Oscars</h1><p class="muted" id="oscwait">Loading…</p>`;
  }
  if (key === "winners") return oscWinners();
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

function oscWinners() {
  const year = new Map(OSC.years.map(y => [y.winner, y])), list = [...year.keys()];
  return `<h1>Best Picture winners</h1>${oscTabs("winners")}<p class="muted">You've seen ${oscCount(list)}, newest first. Posters of films you haven't seen open TMDB.</p>
    ${oscBar(list)}${oscSplit(list, x => year.get(x).y)}`;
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
    <div class="os-cats">${cats.map(c => `<div class="panel"><h2>${esc(OSC.cats[c])}</h2><ul>${y.a.filter(a => a[0] === c).map(([, ids, won, who]) =>
      `<li class="${won ? "won" : ""}"><span>${won ? "🏆" : ""}</span><div>${ids.map(id => oscLink(id)).join(", ")}${who ? `<small>${esc(who)}</small>` : ""}</div></li>`).join("")}</ul></div>`).join("")}</div>
    <div class="filters os-scope">${Object.entries(scopes).map(([k, [l]]) => { const t = `${l} (${pick(k).length})`; return k === scope ? `<b>${t}</b>` : `<a href="#/oscars/${y.key}/${k}">${t}</a>`; }).join("")}</div>
    ${oscSplit(pick(scope), oscTally)}`;
}

const _afterOscars = afterRender;
afterRender = function (r) {
  _afterOscars(r);
  if ($(".os-jump")) $(".os-jump").onclick = () => $(".os-scope").scrollIntoView();
  // The film filters sit far down the page, so redraw in place (same history entry) instead of jumping to the top.
  document.querySelectorAll(".os-scope a").forEach(a => a.onclick = e => { e.preventDefault(); history.replaceState(history.state, "", a.getAttribute("href")); route(); });
  // The year picker has no id on purpose: route() would restore its old value on Back and jump forward again.
  if (r === "oscars" && $(".osy")) $(".osy").onchange = e => { const [, , , scope] = location.hash.split("/"); if (e.target.value !== location.hash.split("/")[2]) location.hash = `#/oscars/${e.target.value}/${scope || "all"}`; };
  // Film pages: a line with the film's Oscar record.
  const hash = location.hash;
  if (r === "film") loadOscars().then(() => {
    const m = hash.split("/")[2], by = $(".film-info .byline");
    if (location.hash !== hash || !by || $(".os-film")) return;
    const lines = OSC.years.flatMap(y => y.list.filter(x => oscSeen(x) === m).map(x => `<p class="os-film"><a href="#/oscars/${y.key}">${ordinal(y.n)} Oscars</a>: ${oscTally(x)}${x.bestWon ? " · <b>Best Picture</b>" : ""}</p>`));
    by.insertAdjacentHTML("afterend", lines.join(""));
  }).catch(() => {});
};
