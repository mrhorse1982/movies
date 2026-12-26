"use strict";
// Sequels to watch: #/sequels/<sequels|earlier|soon>/<az|most>. Data from data/sequels.json (find_sequels.py).
let SEQ = null;
fetch("data/sequels.json", { priority: "low" }).then(r => r.json()).then(d => {
  // Films released since the data was built stop counting as upcoming.
  const t = new Date(), today = `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
  d.series.forEach(s => s.m.forEach(m => m.up = m.d > today));
  SEQ = d; if (/^#\/(sequels|ranking|franchise\/)/.test(location.hash) && S) route(); });

const tmdbUrl = id => `https://www.themoviedb.org/movie/${id}`;
const unseenPoster = (m, note) => {
  const h = hash(m.t) % 360, yr = m.d.slice(0, 4);
  return `<a class="poster unseen${m.p ? " real" : ""}" href="${m.url || tmdbUrl(m.id)}" target="_blank" rel="noopener" style="--h:${h};--h2:${(h + 60) % 360}" title="${esc(m.t)} (${yr}) · not seen · opens ${m.url ? "IMDb" : "TMDB"}">
    ${m.p ? `<img loading="lazy" alt="${esc(m.t)} poster" src="${isrc(m.p, "w342")}">` : `<span class="p-year">${yr}</span><span class="p-title">${esc(m.t)}</span>`}
    <span class="p-foot"><span class="p-note">${note}</span></span></a>`;
};

pages.sequels = function (tab, sort) {
  if (!SEQ) return `<h1>Sequels to watch</h1>${franchiseTabs("seq")}<p class="muted">Loading…</p>`;
  tab ||= "sequels"; sort ||= "az";
  const noThe = n => n.replace(/^(the|a)\s+/i, "");
  const want = { sequels: m => !m.up && !m.pre, earlier: m => !m.up && m.pre, soon: m => m.up }[tab];
  if (!want) return notFound();
  const count = k => SEQ.series.reduce((n, s) => n + s.m.filter({ sequels: m => !m.up && !m.pre, earlier: m => !m.up && m.pre, soon: m => m.up }[k]).length, 0);
  const tabs = [["sequels", "Sequels not seen"], ["earlier", "Earlier entries not seen"], ["soon", "Coming soon"]];
  const nav = `<div class="filters subtabs">${tabs.map(([k, l]) => k === tab ? `<b>${l} (${count(k)})</b>` : `<a href="#/sequels/${k}">${l} (${count(k)})</a>`).join("")}</div>`;
  const list = SEQ.series.filter(s => s.m.some(want));
  const intro = `<h1>Sequels to watch</h1>${franchiseTabs("seq")}<p class="muted">Films in the same series as something in your diary that you haven't seen yet, from TMDB's series lists (checked ${fmtDate(SEQ.built)}). Unseen posters open TMDB.</p>`;
  const tiles = `<div class="tiles">${tile(count("sequels"), "Released sequels not seen", "⏭️")}${tile(SEQ.series.filter(s => s.m.some(m => !m.up && !m.pre)).length, "Series with one to catch up on")}
    ${tile(count("earlier"), "Earlier entries / prequels")}${tile(count("soon"), "Coming soon", "📆")}</div>`;
  if (tab === "soon") {
    const up = SEQ.series.flatMap(s => s.m.filter(m => m.up).map(m => ({ m, s }))).sort((a, b) => a.m.d.localeCompare(b.m.d));
    return `${intro}${tiles}${nav}<div class="sqgrid">${up.map(({ m, s }) => `<div class="sqsoon">${unseenPoster(m, fmtDate(m.d))}<small>${esc(s.n)}<br>${s.o.filter(x => typeof x === "string").length} seen in this series</small></div>`).join("")}</div>`;
  }
  const n = s => s.m.filter(want).length;
  const sorted = list.slice().sort(sort === "most" ? (a, b) => n(b) - n(a) || noThe(a.n).localeCompare(noThe(b.n)) : (a, b) => noThe(a.n).localeCompare(noThe(b.n)));
  const sorts = `<div class="filters">${[["az", "A–Z"], ["most", "Most unseen"]].map(([k, l]) => k === sort ? `<b>${l}</b>` : `<a href="#/sequels/${tab}/${k}">${l}</a>`).join("")}
    <input id="sqf" placeholder="Filter by series or film…"></div>`;
  return `${intro}${tiles}${nav}${sorts}<div id="sql">${sorted.map(s => {
    const seen = s.o.filter(x => typeof x === "string").length, total = s.o.length;
    const shelf = s.o.map((x, i) => typeof x === "string" ? poster(x, { note: `#${i + 1} · seen` }) : unseenPoster(s.m[x], `#${i + 1} · ${s.m[x].up ? "coming " + fmtDate(s.m[x].d) : "not seen"}`)).join("");
    const keys = [s.n, ...s.m.map(m => m.t), ...s.o.filter(x => typeof x === "string").map(x => F[x].t)].join(" | ").toLowerCase();
    return `<div class="panel sqrow" data-k="${esc(keys)}"><h2>${esc(s.n)}<span class="more-link">seen ${seen} of ${total} · ${n(s)} to watch</span></h2><div class="shelf small">${shelf}</div></div>`;
  }).join("")}</div><p id="sqnone" class="muted" hidden>No series match.</p>`;
};

const _afterSeq = afterRender;
afterRender = function (r) {
  _afterSeq(r);
  if (r === "sequels") document.querySelector('nav a[href="#/franchises"]')?.classList.add("on");
  if (r !== "sequels" || !$("#sqf")) return;
  $("#sqf").oninput = () => { const q = $("#sqf").value.toLowerCase().trim(); let shown = 0;
    document.querySelectorAll(".sqrow").forEach(el => { const ok = !q || el.dataset.k.includes(q); el.hidden = !ok; shown += ok; });
    $("#sqnone").hidden = shown > 0; };
};

// On each franchise page: the entries in the matching TMDB series that haven't been watched yet.
function franchiseUnseen(name) {
  const ids = new Set(S.franchises[name] || []), seen = new Set(), out = [];
  SEQ.series.filter(s => s.o.some(x => typeof x === "string" && ids.has(x))).forEach(s => s.m.forEach(m => { if (!seen.has(m.id)) { seen.add(m.id); out.push(m); } }));
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
const _franchisePage = pages.franchise;
pages.franchise = function (name) {
  const html = _franchisePage(name);
  const n = decodeURIComponent(name || "");
  if (!SEQ || !S.franchises[n]) return html;
  const list = franchiseUnseen(n);
  if (!list.length) return html;
  const out = list.filter(m => !m.up), soon = list.filter(m => m.up);
  const sec = `<h2 class="section">Not watched yet <span class="more-link">${out.length} released${soon.length ? ` · ${soon.length} coming soon` : ""} · <a href="#/sequels">All sequels to watch →</a></span></h2>
    <div class="shelf">${list.map(m => unseenPoster(m, m.up ? "coming " + fmtDate(m.d) : m.d.slice(0, 4) + " · not seen")).join("")}</div>`;
  const mark = '<div class="cols">';
  const i = html.indexOf(mark);
  return i < 0 ? html + sec : html.slice(0, i) + sec + html.slice(i);
};
