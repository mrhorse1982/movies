"use strict";
let OVERALL, YEARCOUNT = {}, S, F, P, DIARY, ACT = {}, DIR = {}, FILMSTATS = {}, FRAN_OF = {}, REM_OF = {};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
// Birth date of anyone, living or deceased; "1964" when only the year is known
const bornOf = p => P[p].x ? P[p].x.born : P[p].b;
// Current age of a living person; null when only the year is known, or their death may not be logged yet
const ageNow = p => { const b = P[p].b; if (P[p].x || P[p].bx || !b || b.length < 10) return null;
  const n = new Date(), a = n.getFullYear() - +b.slice(0, 4) - (n.getMonth() + 1 < +b.slice(5, 7) || (n.getMonth() + 1 === +b.slice(5, 7) && n.getDate() < +b.slice(8)) ? 1 : 0);
  return a <= 100 ? a : null; };
const fmtDate = s => { if (!s) return ""; const p = s.split("-"); if (p.length < 3) return p[0]; return `${+p[2]} ${MON[p[1]-1]} ${p[0]}`; };
const stars = r => r == null ? '<span class="muted">–</span>' : `<span class="stars" title="${r}">${"★".repeat(Math.floor(r))}${r % 1 ? "½" : ""}</span>`;
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const r2 = v => v == null ? "–" : v.toFixed(2);
const filmLink = id => { const f = F[id]; return f ? `<a href="#/film/${id}">${esc(f.t)}</a> <span class="muted">(${esc(f.y)})</span>` : esc(id); };
const personLink = id => { const p = P[id]; if (!p) return esc(id); return `<a href="#/person/${id}"${p.x ? ' class="dead"' : ""}>${esc(p.n)}${p.x ? " †" : ""}</a>`; };
const fran = encodeURIComponent;
const TMDB = "https://image.tmdb.org/t/p/";
const isrc = (p, size) => esc(p.startsWith("img/") ? p : TMDB + size + p);
const hash = str => { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const poster = (id, opts = {}) => {
  const f = F[id]; if (!f) return "";
  const h = hash(f.t + f.y) % 360, h2 = (h + 40 + hash(f.y) % 80) % 360;
  const r = opts.r !== undefined ? opts.r : FILMSTATS[id]?.avg;
  if (f.img) return `<a class="poster real${opts.big ? " big" : ""}" href="#/film/${id}" title="${esc(f.t)} (${esc(f.y)})">
    <img loading="lazy" alt="${esc(f.t)} poster" src="${isrc(f.img, opts.big ? "w500" : "w342")}">
    ${opts.note || (r != null && !opts.big) ? `<span class="p-foot">${opts.note ? `<span class="p-note">${opts.note}</span>` : ""}${r != null && !opts.big ? `<span class="p-rating">${stars(Math.round(r * 2) / 2)}</span>` : ""}</span>` : ""}</a>`;
  return `<a class="poster${opts.big ? " big" : ""}" href="#/film/${id}" style="--h:${h};--h2:${h2}" title="${esc(f.t)} (${esc(f.y)})">
    <span class="p-year">${esc(f.y)}</span><span class="p-title${Math.max(...f.t.split(" ").map(w => w.length)) > 9 ? " long" : ""}">${esc(f.t)}</span>
    ${opts.note ? `<span class="p-note">${opts.note}</span>` : ""}
    ${r != null && !opts.big ? `<span class="p-rating">${stars(Math.round(r * 2) / 2)}</span>` : ""}</a>`;
};
const initials = n => String(n).replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean).map(w => w[0]).filter(c => /\p{L}/u.test(c)).slice(0, 2).join("").toUpperCase();
const avatar = (pid, big) => { const p = P[pid]; if (!p) return ""; const h = hash(p.n) % 360;
  if (p.img) return `<span class="avatar photo${big ? " big" : ""}${p.x ? " gone" : ""}"><img loading="lazy" alt="" src="${TMDB}${big ? "h632" : "w185"}${esc(p.img)}"></span>`;
  return `<span${MORE.ready ? "" : ` data-photo="${esc(pid)}"`} class="avatar${big ? " big" : ""}${p.x ? " gone" : ""}" style="--h:${h}">${esc(initials(p.n))}</span>`; };
const personCard = (pid, sub) => `<a class="pcard" href="#/person/${pid}">${avatar(pid)}<span><b${P[pid].x ? ' class="dead"' : ""}>${esc(P[pid].n)}${P[pid].x ? " †" : ""}</b><small>${sub}</small></span></a>`;
const tile = (val, label, icon = "") => `<div class="tile">${icon ? `<i>${icon}</i>` : ""}<b>${val}</b><span>${label}</span></div>`;

function index() {
  F = S.films; P = S.people; DIARY = S.diary;
  for (const [id, f] of Object.entries(F)) {
    const vs = f.v.map(i => DIARY[i]);
    const rated = vs.map(v => v.r).filter(r => r != null);
    FILMSTATS[id] = { views: vs.length, avg: avg(rated), first: vs[0]?.d, last: vs[vs.length - 1]?.d };
    f.cast.forEach(([pid]) => (ACT[pid] ||= []).push(id));
    f.dir.forEach(pid => (DIR[pid] ||= []).push(id));
  }
  const allR = DIARY.map(d => d.r).filter(r => r != null); OVERALL = avg(allR);
  DIARY.forEach(d => { const y = d.d.slice(0, 4); YEARCOUNT[y] = (YEARCOUNT[y] || 0) + 1; });
  for (const [name, ids] of Object.entries(S.franchises)) ids.forEach(id => (FRAN_OF[id] ||= []).push(name));
  S.remakes.forEach(r => { (REM_OF[r.a] ||= []).push(r); (REM_OF[r.b] ||= []).push(r); });
}
const PS = new WeakMap();
function personStats(ids) {
  if (PS.has(ids)) return PS.get(ids);
  const res = calcStats(ids); PS.set(ids, res); return res;
}
function calcStats(ids) {
  const views = ids.flatMap(id => F[id].v.map(i => DIARY[i]));
  return { films: ids.length, views: views.length, avg: avg(views.map(v => v.r).filter(r => r != null)) };
}

// Sortable table helper
function table(cols, rows, opts = {}) {
  const id = "t" + Math.random().toString(36).slice(2);
  const limit = opts.limit || 200;
  setTimeout(() => {
    const el = document.getElementById(id); if (!el) return;
    el.dataset.tbl = "";
    const all = [...$("#app").querySelectorAll("[data-tbl]")], saved = (NAV.tables || [])[all.indexOf(el)];
    let sortCol = opts.sort ?? null, dir = opts.desc ? -1 : 1, shown = limit;
    if (saved && saved.n === rows.length) ({ sortCol, dir, shown } = saved);
    const draw = () => {
      el._st = { sortCol, dir, shown, n: rows.length };
      let rs = rows.slice();
      if (sortCol != null) rs.sort((a, b) => { const x = cols[sortCol].v(a), y = cols[sortCol].v(b);
        return (x == null) - (y == null) || (x < y ? -1 : x > y ? 1 : 0) * dir; });
      el.querySelector("tbody").innerHTML = rs.slice(0, shown).map(r => "<tr>" + cols.map(c => `<td class="${c.n ? "n" : ""}">${c.h(r)}</td>`).join("") + "</tr>").join("");
      el.querySelector(".more").style.display = rs.length > shown ? "" : "none";
      el.querySelector(".more").textContent = `Show more (${rs.length - shown} left)`;
    };
    el.querySelectorAll("th").forEach((th, i) => th.onclick = () => { if (sortCol === i) dir = -dir; else { sortCol = i; dir = cols[i].n ? -1 : 1; } draw(); });
    el.querySelector(".more").onclick = () => { shown += 500; draw(); };
    draw();
  });
  return `<div id="${id}" class="tblwrap"><table class="${opts.cls || ""}${cols.length > 4 ? " wide" : ""}"><thead><tr>${cols.map(c => `<th class="${c.n ? "n" : ""}">${c.t}</th>`).join("")}</tr></thead><tbody></tbody></table><button class="more"></button></div>`;
}
const filmCols = [
  { t: "Film", v: r => F[r].t.toLowerCase(), h: r => filmLink(r) },
  { t: "Year", n: 1, v: r => F[r].y, h: r => esc(F[r].y) },
  { t: "Director", v: r => F[r].dir.map(p => P[p]?.n).join(", "), h: r => F[r].dir.map(personLink).join(", ") },
  { t: "Views", n: 1, v: r => FILMSTATS[r].views, h: r => FILMSTATS[r].views },
  { t: "Rating", n: 1, v: r => FILMSTATS[r].avg, h: r => stars(FILMSTATS[r].avg != null ? Math.round(FILMSTATS[r].avg * 2) / 2 : null) },
  { t: "Last watched", n: 1, v: r => FILMSTATS[r].last, h: r => fmtDate(FILMSTATS[r].last) },
];
const peopleCols = (map, label) => [
  { t: "Name", v: r => P[r].n.toLowerCase(), h: r => personLink(r) },
  { t: label, n: 1, v: r => map[r].length, h: r => map[r].length },
  { t: "Born", n: 1, v: r => bornOf(r), h: r => fmtDate(bornOf(r)) },
  { t: "Diary views", n: 1, v: r => personStats(map[r]).views, h: r => personStats(map[r]).views },
  { t: "Avg rating", n: 1, v: r => personStats(map[r]).avg, h: r => r2(personStats(map[r]).avg) },
];

// On this day: diary entries, deaths, and birthdays (living and dead) that fall on a given month-day.
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const pad2 = n => String(n).padStart(2, "0");
const todayMD = () => { const t = new Date(); return `${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`; };
const mdName = md => { const [m, d] = md.split("-"); return `${+d} ${MONTHS[m - 1]}`; };
const shiftMD = (md, n) => { const [m, d] = md.split("-"); const t = new Date(2024, m - 1, +d + n); return `${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`; };
const validMD = md => /^\d\d-\d\d$/.test(md || "") && shiftMD(md, 0) === md;
function onThisDay(md, full) {
  const thisYear = new Date().getFullYear();
  const seen = DIARY.filter(d => d.d.slice(5) === md).reverse();
  const ago = y => { const n = thisYear - y; return n <= 0 ? "this year" : n === 1 ? "1 year ago" : `${n} years ago`; };
  const known = p => ACT[p] || DIR[p];
  const nFilms = p => new Set([...(ACT[p] || []), ...(DIR[p] || [])]).size;
  const died = Object.keys(P).filter(p => P[p].x?.died?.slice(5) === md && known(p)).sort((a, b) => P[b].x.died.localeCompare(P[a].x.died));
  const born = Object.keys(P).filter(p => !P[p].bx && bornOf(p)?.length === 10 && bornOf(p).slice(5) === md && known(p)).sort((a, b) => nFilms(b) - nFilms(a) || P[a].n.localeCompare(P[b].n));
  const yrs = [...new Set(seen.map(d => d.d.slice(0, 4)))];
  const nav = `<span class="otd-nav">
      <a href="#/day/${shiftMD(md, -1)}" title="${mdName(shiftMD(md, -1))}">‹</a>
      ${md !== todayMD() ? `<a href="#/day/${todayMD()}" class="otd-today">Today</a>` : ""}
      <a href="#/day/${shiftMD(md, 1)}" title="${mdName(shiftMD(md, 1))}">›</a></span>`;
  const head = full
    ? `<span class="eyebrow">On this day</span><div class="otd-head"><h1 class="display otd-title">${mdName(md)}</h1>${nav}</div>`
    : `<h2 class="section">On this day · ${mdName(md)} ${nav}<a class="more-link" href="#/day/${md}">More →</a></h2>`;
  const summary = seen.length
    ? `<p class="otd-sum">${seen.length} ${seen.length === 1 ? "film" : "films"} watched on ${mdName(md)} across ${yrs.length} ${yrs.length === 1 ? "year" : "years"} (${yrs.slice().reverse().join(", ")}).</p>`
    : `<p class="muted">Nothing in the diary on ${mdName(md)} yet.</p>`;
  const people = (list, kind) => list.length ? `<div class="panel memoriam"><h2>${kind} on this day</h2><div class="pgrid wide">${list.slice(0, full ? 999 : 6).map(p => {
      const x = P[p].x, y = (kind === "Died" ? x.died : bornOf(p)).slice(0, 4), turns = thisYear - y;
      const life = kind === "Died" ? `Died ${y}${x.age != null ? `, aged ${x.age}` : ""}` : x ? `Born ${y}${x.died ? ` · died ${x.died.slice(0, 4)}` : ""}` : `Born ${y} · ${md === todayMD() ? `${turns} today` : `${md < todayMD() ? "turned" : "turns"} ${turns} this year`}`;
      return personCard(p, `${life} · ${nFilms(p)} ${nFilms(p) === 1 ? "film" : "films"} seen`); }).join("")}
      ${!full && list.length > 6 ? `<p class="small"><a href="#/day/${md}">+ ${list.length - 6} more</a></p>` : ""}</div></div>` : "";
  return `<section class="otd${full ? " full" : ""}">${head}${summary}
    ${seen.length ? `<div class="shelf">${seen.map(d => poster(d.m, { r: d.r, note: `${d.d.slice(0, 4)} · ${ago(+d.d.slice(0, 4))}${d.rw ? " · rewatch" : ""}` })).join("")}</div>` : ""}
    ${died.length || born.length ? `<div class="cols otd-people">${people(died, "Died")}${people(born, "Born")}</div>` : ""}
    ${full && seen.length ? `<h2 class="section">Every viewing on ${mdName(md)}</h2>${table([
      { t: "Date", v: d => d.d, h: d => fmtDate(d.d) },
      { t: "Film", v: d => F[d.m].t.toLowerCase(), h: d => filmLink(d.m) },
      { t: "Rating", n: 1, v: d => d.r, h: d => stars(d.r) },
      { t: "Rewatch", v: d => d.rw, h: d => d.rw ? "🔁" : "" },
      { t: "Director", v: d => F[d.m].dir.map(p => P[p]?.n || "").join(", "), h: d => F[d.m].dir.map(personLink).join(", ") },
    ], seen, { sort: 0, desc: 1 })}` : ""}</section>`;
}

// Pages
const pages = {
  home() {
    const rated = DIARY.map(d => d.r).filter(r => r != null);
    const ys = Object.keys(YEARCOUNT).sort();
    const rs = [0.5,1,1.5,2,2.5,3,3.5,4,4.5,5], dist = rs.map(r => rated.filter(x => x === r).length);
    const topA = Object.keys(ACT).sort((a, b) => ACT[b].length - ACT[a].length).slice(0, 12);
    const topD = Object.keys(DIR).sort((a, b) => DIR[b].length - DIR[a].length).slice(0, 12);
    const recentDead = Object.keys(P).filter(p => P[p].x?.died && (ACT[p] || DIR[p])).sort((a, b) => P[b].x.died.localeCompare(P[a].x.died)).slice(0, 8);
    const recent = DIARY.slice(-14).reverse();
    const thisYear = ys[ys.length - 1], ty = DIARY.filter(d => d.d.startsWith(thisYear));
    const best = Object.keys(F).filter(id => FILMSTATS[id].avg === 5).sort((a, b) => (FILMSTATS[b].last || "").localeCompare(FILMSTATS[a].last || "")).slice(0, 14);
    return `<section class="hero">
      <div class="hero-text"><span class="eyebrow">Letterboxd diary · since ${fmtDate(DIARY[0].d)}</span>
      <h1 class="display">Carl's Film Diary</h1>
      <p>${DIARY.length.toLocaleString()} viewings, ${Object.keys(F).length.toLocaleString()} films and ${Object.keys(ACT).length.toLocaleString()} actors, all cross-linked. Last watched <a href="#/film/${DIARY[DIARY.length-1].m}">${esc(F[DIARY[DIARY.length-1].m].t)}</a> on ${fmtDate(DIARY[DIARY.length-1].d)}.</p>
      <a class="btn review-btn" href="#/review/${thisYear}">🏆 ${thisYear} in review →</a>
      <a class="btn review-btn ghost" href="#/milestones">🏁 ${(ms => `${ms.left.toLocaleString()} to go until ${ms.next.toLocaleString()}`)(milestoneProgress(DIARY, 1000))} →</a></div>
      <div class="tiles hero-tiles">
        ${tile(DIARY.length.toLocaleString(), "Diary entries", "🎬")}
        ${tile(Object.keys(F).length.toLocaleString(), "Different films", "🎞️")}
        ${tile(r2(avg(rated)), "Average rating", "⭐")}
        ${tile(DIARY.filter(d => d.rw).length.toLocaleString(), "Rewatches", "🔁")}
        ${tile(ty.length.toLocaleString(), `Watched in ${thisYear}`, "📅")}
        ${tile(Object.keys(DIR).length.toLocaleString(), "Directors", "🎥")}
      </div></section>
    ${goalsCard()}
    ${onThisDay(todayMD())}
    <h2 class="section">Recently watched <a class="more-link" href="#/diary">Full diary →</a></h2>
    <div class="shelf">${recent.map(d => poster(d.m, { r: d.r, note: fmtDate(d.d) + (d.rw ? " · rewatch" : "") })).join("")}</div>
    <div class="cols">
      <div class="panel"><h2>Films watched per year</h2>${bars(ys, ys.map(y => YEARCOUNT[y]), y => `<a href="#/diary/${y}">${y}</a>`)}</div>
      <div class="panel"><h2>Ratings given</h2>${bars(rs, dist, r => (r >= 1 ? Math.floor(r) : "") + (r % 1 ? "½" : "") + "★")}</div>
    </div>
    ${best.length ? `<h2 class="section">Recent five-star films <a class="more-link" href="#/rewatch">🎲 Rewatch ideas →</a></h2><div class="shelf">${best.map(id => poster(id)).join("")}</div>` : ""}
    <div class="cols">
      <div class="panel"><h2>Most-watched actors <a class="more-link" href="#/actors">All →</a></h2><div class="pgrid">${topA.map((p, i) => personCard(p, `#${i + 1} · ${ACT[p].length} films`)).join("")}</div></div>
      <div class="panel"><h2>Most-watched directors <a class="more-link" href="#/directors">All →</a></h2><div class="pgrid">${topD.map((p, i) => personCard(p, `#${i + 1} · ${DIR[p].length} films`)).join("")}</div></div>
    </div>
    <div class="panel memoriam"><h2>Recently passed away <a class="more-link" href="#/deceased">In memoriam →</a></h2>
      <div class="pgrid wide">${recentDead.map(p => personCard(p, `Died ${fmtDate(P[p].x.died)}${P[p].x.age != null ? `, aged ${P[p].x.age}` : ""} · ${new Set([...(ACT[p] || []), ...(DIR[p] || [])]).size} films seen`)).join("")}</div></div>`;
  },
  diary(year, kind) {
    const ys = [...new Set(DIARY.map(d => d.d.slice(0, 4)))].sort().reverse();
    year ||= ys[0];
    if (kind !== "first" && kind !== "rewatch") kind = "";
    const inYear = DIARY.map((d, i) => i).filter(i => DIARY[i].d.startsWith(year)).reverse();
    const nRw = inYear.filter(i => DIARY[i].rw).length;
    const rows = kind === "rewatch" ? inYear.filter(i => DIARY[i].rw) : kind === "first" ? inYear.filter(i => !DIARY[i].rw) : inYear;
    const rated = rows.map(i => DIARY[i].r).filter(r => r != null);
    const kinds = [["", "All", inYear.length], ["first", "First watches", inYear.length - nRw], ["rewatch", "🔁 Rewatches", nRw]];
    const sfx = kind ? "/" + kind : "";
    const label = kind === "rewatch" ? " · rewatches" : kind === "first" ? " · first watches" : "";
    return `<h1>Diary ${esc(year)}</h1><div class="filters">${ys.map(y => y === year ? `<b>${y}</b>` : `<a href="#/diary/${y}${sfx}">${y}</a>`).join("")}</div>
      <div class="filters">${kinds.map(([k, t, n]) => k === kind ? `<b>${t} (${n})</b>` : `<a href="#/diary/${year}${k ? "/" + k : ""}">${t} (${n})</a>`).join("")}</div>
      <p class="muted">${rows.length} entries${label} · average rating ${r2(avg(rated))}${kind ? "" : ` · ${nRw} rewatches`} · <a href="#/review/${year}">🏆 ${esc(year)} in review →</a></p>
      <details class="cal-details"${kind ? "" : " open"}><summary>Calendar</summary>${calendar(year)}</details>
      ${table([
        { t: "Date", v: i => DIARY[i].d, h: i => fmtDate(DIARY[i].d) },
        { t: "Film", v: i => F[DIARY[i].m]?.t.toLowerCase(), h: i => filmLink(DIARY[i].m) + (DIARY[i].rw ? '<span class="pill rw">🔁 rewatch</span>' : "") + (DIARY[i].c ? '<span class="pill cin">🎟️ cinema</span>' : "") },
        { t: "Director", v: i => F[DIARY[i].m]?.dir.map(p => P[p]?.n).join(), h: i => (F[DIARY[i].m]?.dir || []).map(personLink).join(", ") },
        { t: "Rating", n: 1, v: i => DIARY[i].r, h: i => stars(DIARY[i].r) },
      ], rows, { limit: 1000, cls: "diary" })}`;
  },
  films() {
    return `<h1>Films</h1><p class="muted">${Object.keys(F).length.toLocaleString()} films. Click a column to sort.</p>
      <div class="filters"><input id="ff" placeholder="Filter by title…"> <select id="fy"><option value="">Any decade</option>${[...new Set(Object.values(F).map(f => Math.floor(f.y / 10) * 10))].sort().map(d => `<option value="${d}">${d}s</option>`).join("")}</select> <select id="fyr" hidden><option value="">Any year</option></select> <select id="fr"><option value="">Any rating</option><option value="none">Not rated (${Object.keys(F).filter(id => FILMSTATS[id].avg == null).length})</option>${RATINGS.slice().reverse().map(r => `<option value="${r}">${starLabel(r)}</option>`).join("")}</select> <select id="fg"><option value="">Any genre</option>${genreList().map(g => `<option>${esc(g)}</option>`).join("")}</select> <select id="fcin"><option value="">Anywhere</option><option value="1">Seen at the cinema (${Object.values(F).filter(f => f.cin).length})</option></select> <span id="fc" class="muted small"></span></div><div id="fl"></div>`;
  },
  actors() { return peoplePage("Actors", ACT, "Films"); },
  directors() { return peoplePage("Directors", DIR, "Films"); },
  film(id) {
    const f = F[id]; if (!f) return notFound();
    const st = FILMSTATS[id];
    const views = f.v.map(i => DIARY[i]);
    return `<section class="film-hero${f.img ? " has-img" : ""}" style="--h:${hash(f.t + f.y) % 360}${f.img ? `;--bg:url('${isrc(f.img, "w780")}')` : ""}">
      ${poster(id, { big: true })}
      <div class="film-info"><span class="eyebrow">${esc(f.y)}${FRAN_OF[id] ? " · " + FRAN_OF[id].map(n => `<a href="#/franchise/${fran(n)}">${esc(n)}</a>`).join(", ") : ""}</span>
        <h1 class="display">${esc(f.t)}</h1>
        ${f.cin ? '<p><a class="pill cin big" href="#/cinema">🎟️ Seen at the cinema</a></p>' : ""}
        <p class="byline">Directed by ${f.dir.map(personLink).join(", ") || '<span class="muted">not credited</span>'}${f.rt ? ` · ${fmtRt(f.rt)}` : ""}</p>
        ${f.g ? `<p class="genres">${genrePills(id)}</p>` : ""}
        <div class="bigstars">${stars(st.avg != null ? Math.round(st.avg * 2) / 2 : null)} <span class="muted">${st.avg != null ? `your rating${st.views > 1 ? " (average)" : ""}` : "not rated"}</span></div>
        <div class="tiles">${tile(st.views, "Times watched")}${tile(fmtDate(st.first), views.some(v => v.d === st.first && v.rw) ? "First logged · seen before" : "First watched")}${tile(fmtDate(st.last), "Latest watch")}</div>
        ${REM_OF[id] ? REM_OF[id].map(r => `<p class="note">↺ ${esc(r.rel)}: ${filmLink(r.a)} → ${filmLink(r.b)}</p>`).join("") : ""}
        ${f.lb ? `<a class="btn" href="${esc(f.lb)}" target="_blank" rel="noopener">View on Letterboxd ↗</a>` : ""}
      </div></section>
      <div class="cols">
        <div class="panel"><h2>Cast</h2>${f.cast.length ? `<div class="castlist">${f.cast.map(([p, role]) => personCard(p, esc(role))).join("")}</div>` : '<p class="muted">No cast recorded yet.</p>'}</div>
        <div class="panel"><h2>Your viewings</h2><table><tbody>${views.map((v, k) => `<tr><td>${fmtDate(v.d)}</td><td>${stars(v.r)}</td><td>${v.rw ? '<span class="pill">rewatch</span>' : ""}${v.c ? '<span class="pill cin">🎟️ cinema</span>' : ""}${milestonePill(f.v[k])}</td></tr>`).join("")}</tbody></table>
        ${f.cin && !views.some(v => v.c) ? '<p class="note">🎟️ Seen at the cinema before the diary began.</p>' : ""}
        ${views.some(v => v.d === st.first && v.rw) ? '<p class="note">🔁 First logged as a rewatch: seen before the diary began.</p>' : ""}
        ${FRAN_OF[id] ? FRAN_OF[id].map(n => `<h2><a href="#/franchise/${fran(n)}">${esc(n)} series</a><a class="more-link" href="#/franchise/${fran(n)}">Franchise page →</a></h2><div class="shelf small">${S.franchises[n].map(m => poster(m)).join("")}</div>`).join("") : ""}</div>
      </div>`;
  },
  person(id) {
    const p = P[id]; if (!p) return notFound();
    const a = ACT[id] || [], d = DIR[id] || [], all = [...new Set([...a, ...d])], st = personStats(all), x = p.x;
    const views = all.flatMap(f => F[f].v.map(i => DIARY[i])).sort((u, v) => u.d.localeCompare(v.d));
    const overall = OVERALL;
    const diff = st.avg != null ? st.avg - overall : null;
    const rw = views.filter(v => v.rw).length;
    const rated = all.filter(f => FILMSTATS[f].avg != null).sort((u, v) => FILMSTATS[v].avg - FILMSTATS[u].avg || F[u].y - F[v].y);
    const best = rated.slice(0, 3), worst = rated.length > 3 ? rated.slice(-3).reverse() : [];
    const rank = (map) => { if (!map[id]) return null; const n = map[id].length; return 1 + Object.values(map).filter(l => l.length > n).length; };
    const ra = rank(ACT), rd = rank(DIR);
    const yrs = Object.keys(YEARCOUNT).sort(), byYear = yrs.map(y => views.filter(v => v.d.startsWith(y)).length);
    const rs = [0.5,1,1.5,2,2.5,3,3.5,4,4.5,5], byRating = rs.map(r => views.filter(v => v.r === r).length);
    const relYears = all.map(f => F[f].y).filter(Boolean);
    // collaborators
    const count = (ids) => { const c = {}; ids.forEach(i => { if (i !== id) c[i] = (c[i] || 0) + 1; }); return Object.entries(c).filter(e => e[1] > 1).sort((u, v) => v[1] - u[1] || P[u[0]].n.localeCompare(P[v[0]].n)).slice(0, 10); };
    const dirsOf = count(a.flatMap(f => F[f].dir));
    const costars = count(a.flatMap(f => F[f].cast.map(c => c[0])));
    const actorsFor = count(d.flatMap(f => F[f].cast.map(c => c[0])));
    const collab = (title, list, what) => list.length ? `<div><h2>${title}</h2><div class="pgrid">${list.map(([q, n]) => personCard(q, `${n} ${what} together`)).join("")}</div></div>` : "";
    
    return `<section class="person-hero">${avatar(id, true)}<div><span class="eyebrow">${[a.length && "Actor", d.length && "Director"].filter(Boolean).join(" · ")}</span>
      <h1 class="display${x ? " dead" : ""}">${esc(p.n)}${x ? " †" : ""}</h1>${!x && p.b ? `<p class="byline">Born ${fmtDate(p.b)}${ageNow(id) != null ? ` · age ${ageNow(id)}` : ""}</p>` : ""}</div></section>
      ${x ? `<div class="memo">${x.born ? `Born ${fmtDate(x.born)}<br>` : ""}Died ${fmtDate(x.died)}${x.age != null ? `, aged ${x.age}` : ""}${x.cause ? `<br>Cause of death: ${esc(x.cause)}` : ""}${x.src ? `<br><small class="muted">Source: ${esc(x.src)}</small>` : ""}</div>` : ""}
      <div class="tiles">
        <div class="tile"><b>${st.films}</b><span>Films seen</span></div>
        <div class="tile"><b>${st.views}</b><span>Diary entries</span></div>
        <div class="tile"><b>${rw}</b><span>Rewatches</span></div>
        <div class="tile"><b>${r2(st.avg)}</b><span>Average rating${diff != null ? ` <span class="${diff >= 0 ? "up" : "down"}">${diff >= 0 ? "+" : "−"}${Math.abs(diff).toFixed(2)}</span> vs your ${overall.toFixed(2)}` : ""}</span></div>
        ${ra ? `<div class="tile"><b>#${ra}</b><span>Most-watched actors</span></div>` : ""}
        ${rd ? `<div class="tile"><b>#${rd}</b><span>Most-watched directors</span></div>` : ""}
        <div class="tile"><b>${fmtDate(views[0]?.d)}</b><span>First watched${views[0] ? `: ${esc(F[views[0].m].t)}` : ""}</span></div>
        <div class="tile"><b>${fmtDate(views[views.length - 1]?.d)}</b><span>Latest watched${views.length ? `: ${esc(F[views[views.length - 1].m].t)}` : ""}</span></div>
        ${relYears.length ? `<div class="tile"><b>${Math.min(...relYears)}–${Math.max(...relYears)}</b><span>Release years of films seen</span></div>` : ""}
      </div>
      ${rated.length ? `<div class="cols"><div><h2>Highest rated</h2><div class="shelf small">${best.map(f => poster(f)).join("")}</div></div>${worst.length ? `<div><h2>Lowest rated</h2><div class="shelf small">${worst.map(f => poster(f)).join("")}</div></div>` : ""}</div>` : ""}
      <div class="cols"><div><h2>Viewings by year</h2>${bars(yrs, byYear, y => `<a href="#/diary/${y}">${y}</a>`)}</div>
      <div><h2>Your ratings</h2>${bars(rs, byRating, r => (r >= 1 ? Math.floor(r) : "") + (r % 1 ? "½" : "") + "★")}</div></div>
      <div class="cols">${collab("Directors worked with most", dirsOf, "films")}${collab("Most frequent co-stars", costars, "films")}${collab("Actors cast most often", actorsFor, "films")}</div>
      ${d.length ? `<h2>As director (${d.length})</h2>${table(filmCols, d, { sort: 1 })}` : ""}
      ${a.length ? `<h2>As actor (${a.length})</h2>${table([filmCols[0], filmCols[1], { t: "Role", v: r => role(r, id), h: r => `<span class="muted">${esc(role(r, id))}</span>` }, filmCols[3], filmCols[4]], a, { sort: 1 })}` : ""}`;
  },
  deceased(tab) {
    tab ||= "actors";
    const tabs = [["actors", "Actors"], ["directors", "Directors"], ["100", "Aged 100+"], ["young", "Aged 30 and under"]];
    const nav = `<div class="filters">${tabs.map(([k, l]) => k === tab ? `<b>${l}</b>` : `<a href="#/deceased/${k}">${l}</a>`).join("")}</div>`;
    const seen = r => new Set([...(ACT[r] || []), ...(DIR[r] || [])]).size;
    if (tab === "100" || tab === "young") {
      const ids = Object.keys(P).filter(p => P[p].x?.age != null && (tab === "100" ? P[p].x.age >= 100 : P[p].x.age <= 30) && (ACT[p] || DIR[p]));
      return `<h1>In memoriam</h1>${nav}<p class="muted">${ids.length} people from films in the diary who died ${tab === "100" ? "aged 100 or over" : "aged 30 or under"}.</p>
      ${table([
        { t: "Name", v: r => P[r].n.toLowerCase(), h: personLink },
        { t: "Age", n: 1, v: r => P[r].x.age, h: r => P[r].x.age },
        { t: "Born", n: 1, v: r => P[r].x.born, h: r => fmtDate(P[r].x.born) },
        { t: "Died", n: 1, v: r => P[r].x.died, h: r => fmtDate(P[r].x.died) },
        { t: "Cause of death", v: r => P[r].x.cause || "", h: r => esc(P[r].x.cause || "Not recorded") },
        { t: "Films seen", n: 1, v: seen, h: seen },
      ], ids, { sort: 1, desc: tab === "100" ? 1 : 0 })}`;
    }
    const map = tab === "directors" ? DIR : ACT;
    const ids = Object.keys(map).filter(p => P[p].x);
    return `<h1>In memoriam</h1>${nav}
      <p class="muted">${ids.length.toLocaleString()} ${tab} from films in the diary who have died.</p>
      ${table([
        { t: "Name", v: r => P[r].n.toLowerCase(), h: personLink },
        { t: "Born", n: 1, v: r => P[r].x.born, h: r => fmtDate(P[r].x.born) },
        { t: "Died", n: 1, v: r => P[r].x.died, h: r => fmtDate(P[r].x.died) },
        { t: "Age", n: 1, v: r => P[r].x.age, h: r => P[r].x.age ?? "" },
        { t: "Films seen", n: 1, v: r => map[r].length, h: r => map[r].length },
      ], ids, { sort: 2, desc: 1 })}`;
  },
  franchises(sortKey, size) {
    const noThe = n => n.replace(/^(the|a)\s+/i, "");
    sortKey ||= "films";
    const names = Object.keys(S.franchises), fs = n => franchiseStats(n);
    const sorters = { films: (a, b) => fs(b).films - fs(a).films || noThe(a).localeCompare(noThe(b)), rating: (a, b) => (fs(b).avg ?? -1) - (fs(a).avg ?? -1), views: (a, b) => fs(b).views - fs(a).views, az: (a, b) => noThe(a).localeCompare(noThe(b)) };
    const sizes = { all: ["All", () => true], small: ["Fewer than 3 films", n => fs(n).films < 3], big: ["3 or more films", n => fs(n).films >= 3] };
    if (!sizes[size]) size = "all";
    const sorted = names.filter(sizes[size][1]).sort(sorters[sortKey] || sorters.films);
    const allIds = [...new Set(names.flatMap(n => S.franchises[n]))];
    const rated = names.filter(n => fs(n).films >= 3 && fs(n).avg != null);
    const best = rated.slice().sort((a, b) => fs(b).avg - fs(a).avg)[0], worst = rated.slice().sort((a, b) => fs(a).avg - fs(b).avg)[0];
    const most = names.slice().sort((a, b) => fs(b).views - fs(a).views)[0];
    const labels = { films: "Most films", rating: "Highest rated", views: "Most viewings", az: "A–Z" };
    return `<h1>Franchises</h1>${franchiseTabs("mine")}<p class="muted">${names.length} series with at least two instalments in your diary.</p>
    <div class="tiles">${tile(names.length, "Franchises", "🎞️")}${tile(allIds.length.toLocaleString(), "Franchise films watched")}
      ${tile(personStats(allIds).views.toLocaleString(), "Diary entries")}${tile(r2(personStats(allIds).avg), `Average rating (overall ${OVERALL.toFixed(2)})`)}
      ${best ? tile(`<a href="#/franchise/${fran(best)}">${esc(best)}</a>`, `Best rated (3+ films) · ${r2(fs(best).avg)}`, "🏆") : ""}
      ${worst ? tile(`<a href="#/franchise/${fran(worst)}">${esc(worst)}</a>`, `Lowest rated (3+ films) · ${r2(fs(worst).avg)}`) : ""}
      ${tile(`<a href="#/franchise/${fran(most)}">${esc(most)}</a>`, `Most viewings · ${fs(most).views}`, "🔁")}</div>
    <div class="filters">${Object.entries(sizes).map(([k, [l, ok]]) => { const t = `${l} (${names.filter(ok).length})`; return k === size ? `<b>${t}</b>` : `<a href="#/franchises/${sortKey}/${k}">${t}</a>`; }).join("")}</div>
    <div class="filters">${Object.entries(labels).map(([k, l]) => k === sortKey ? `<b>${l}</b>` : `<a href="#/franchises/${k}/${size}">${l}</a>`).join("")}</div>
    <div class="fgrid">${sorted.map(n => { const f = fs(n), ids = S.franchises[n];
      return `<a class="fcard" href="#/franchise/${fran(n)}"><div class="fstack">${ids.slice(0, 4).map((m, i) => `<span style="--i:${i}">${F[m].img ? `<img loading="lazy" alt="" src="${isrc(F[m].img, "w185")}">` : `<em style="--h:${hash(F[m].t + F[m].y) % 360}">${esc(F[m].t)}</em>`}</span>`).join("")}</div>
        <div class="finfo"><b>${esc(n)}</b><small>${f.films} films · ${f.views} viewings · ${f.span}</small><span>${stars(f.avg != null ? Math.round(f.avg * 2) / 2 : null)} <small>${r2(f.avg)}</small></span></div></a>`; }).join("")}</div>`;
  },
  franchise(name) {
    name = decodeURIComponent(name || ""); const ids = S.franchises[name]; if (!ids) return notFound();
    const f = franchiseStats(name), first = ids[0], lead = ids.find(m => F[m].img);
    const views = ids.flatMap(m => F[m].v.map(i => DIARY[i])).sort((a, b) => a.d.localeCompare(b.d));
    const ratedIds = ids.filter(m => FILMSTATS[m].avg != null);
    const best = ratedIds.slice().sort((a, b) => FILMSTATS[b].avg - FILMSTATS[a].avg)[0], worst = ratedIds.slice().sort((a, b) => FILMSTATS[a].avg - FILMSTATS[b].avg)[0];
    const trend = ratedIds.length > 1 ? FILMSTATS[ratedIds[ratedIds.length - 1]].avg - FILMSTATS[ratedIds[0]].avg : null;
    const count = list => { const c = {}; list.forEach(p => c[p] = (c[p] || 0) + 1); return Object.entries(c).filter(e => e[1] > 1 || list === null).sort((a, b) => b[1] - a[1] || P[a[0]].n.localeCompare(P[b[0]].n)); };
    const dirs = (() => { const c = {}; ids.forEach(m => F[m].dir.forEach(p => c[p] = (c[p] || 0) + 1)); return Object.entries(c).sort((a, b) => b[1] - a[1]); })();
    const regulars = count(ids.flatMap(m => [...new Set(F[m].cast.map(c => c[0]))])).slice(0, 18);
    const deadCast = [...new Set(ids.flatMap(m => F[m].cast.map(c => c[0])))].filter(p => P[p]?.x);
    const yrs = Object.keys(YEARCOUNT).sort();
    return `<section class="film-hero${lead ? " has-img" : ""}" style="--h:${hash(name) % 360}${lead ? `;--bg:url('${isrc(F[lead].img, "w780")}')` : ""}">
      ${poster(first, { big: true })}
      <div class="film-info"><span class="eyebrow"><a href="#/franchises">Franchises</a> · ${f.films} films · ${f.span}</span>
        <h1 class="display">${esc(name)}</h1>
        <div class="bigstars">${stars(f.avg != null ? Math.round(f.avg * 2) / 2 : null)} <span class="muted">average ${r2(f.avg)} · your overall ${OVERALL.toFixed(2)}</span></div>
        <div class="tiles">${tile(f.views, "Diary entries")}${tile(views.filter(v => v.rw).length, "Rewatches")}
          ${tile(fmtDate(views[0]?.d), "First watched")}${tile(fmtDate(views[views.length - 1]?.d), "Latest watch")}
          ${trend != null ? tile(`<span class="${trend >= 0 ? "up" : "down"}">${trend >= 0 ? "+" : "−"}${Math.abs(trend).toFixed(1)}</span>`, "Latest vs first instalment") : ""}
          ${deadCast.length ? tile(deadCast.length, "Cast members who have died") : ""}</div>
        ${best ? `<p class="note">🏆 Best: ${filmLink(best)} ${stars(FILMSTATS[best].avg)}${worst && worst !== best ? ` &nbsp; 👎 Weakest: ${filmLink(worst)} ${stars(FILMSTATS[worst].avg)}` : ""}</p>` : ""}
      </div></section>
    <h2 class="section">The series in order</h2>
    <div class="shelf">${ids.map((m, i) => poster(m, { note: `#${i + 1} · ${FILMSTATS[m].views}× watched` })).join("")}</div>
    <div class="cols">
      <div><h2>Your rating by instalment</h2>${bars(ids.map((m, i) => i + 1), ids.map(m => FILMSTATS[m].avg ?? 0), i => `#${i}`)}</div>
      <div><h2>When you watched them</h2>${bars(yrs, yrs.map(y => views.filter(v => v.d.startsWith(y)).length), y => `<a href="#/diary/${y}">${y}</a>`)}</div>
    </div>
    <div class="cols">
      <div><h2>Directors</h2><div class="pgrid">${dirs.map(([p, n]) => personCard(p, `${n} film${n > 1 ? "s" : ""} in the series`)).join("")}</div></div>
      ${regulars.length ? `<div><h2>Series regulars</h2><div class="pgrid">${regulars.map(([p, n]) => personCard(p, `${n} of ${f.films} films`)).join("")}</div></div>` : ""}
    </div>
    <h2 class="section">All films</h2>${table([{ t: "#", n: 1, v: r => ids.indexOf(r), h: r => ids.indexOf(r) + 1 }, ...filmCols], ids, { sort: 0, desc: 0 })}`;
  },
  day(md) {
    if (!validMD(md)) md = todayMD();
    return onThisDay(md, true);
  },
  remakes() {
    return `<h1>Remakes, reboots & new adaptations</h1><p class="muted">${S.remakes.length} pairs where both versions were watched.</p>
    ${table([
      { t: "Earlier", v: r => F[r.a].t.toLowerCase(), h: r => filmLink(r.a) + " " + stars(FILMSTATS[r.a].avg) },
      { t: "Newer", v: r => F[r.b].t.toLowerCase(), h: r => filmLink(r.b) + " " + stars(FILMSTATS[r.b].avg) },
      { t: "Type", v: r => r.rel, h: r => esc(r.rel) },
      { t: "Preferred", v: r => r.pref, h: r => esc(r.pref) },
    ], S.remakes, { sort: 0 })}`;
  },
};
const franchiseTabs = cur => `<div class="filters subtabs">${[["mine", "Your franchises", "#/franchises"], ["rank", "Ranking", "#/ranking"], ["seq", "Sequels to watch", "#/sequels"]].map(([k, l, h]) => k === cur ? `<b>${l}</b>` : `<a href="${h}">${l}</a>`).join("")}</div>`;
function bars(labels, vals, lab = l => l) {
  const mx = Math.max(1, ...vals);
  return `<div class="bars">${vals.map(v => `<div style="height:${v / mx * 100}%"><span>${v || ""}</span></div>`).join("")}</div><div class="barlabels">${labels.map(l => `<span>${lab(l)}</span>`).join("")}</div>`;
}
const FS = {};
function franchiseStats(n) {
  if (FS[n]) return FS[n];
  const ids = S.franchises[n], st = personStats(ids), ys = ids.map(m => F[m].y).filter(Boolean);
  return FS[n] = { films: ids.length, views: st.views, avg: st.avg, span: ys.length ? (Math.min(...ys) === Math.max(...ys) ? `${ys[0]}` : `${Math.min(...ys)}–${Math.max(...ys)}`) : "" };
}
function role(fid, pid) { return (F[fid].cast.find(c => c[0] === pid) || [])[1] || ""; }
function notFound() { return `<h1>Not found</h1><p><a href="#/">Back home</a></p>`; }
function peoplePage(title, map, label) {
  return `<h1>${title}</h1><p class="muted">${Object.keys(map).length.toLocaleString()} ${title.toLowerCase()}. Click a column to sort.</p>
    <div class="filters"><input id="pf" placeholder="Filter by name…"></div><div id="pl" data-kind="${title}"></div>`;
}
function afterRender(route) {
  if (route === "films") {
    const rated = (id, r) => { const a = FILMSTATS[id].avg; return !r || (r === "none" ? a == null : a != null && Math.round(a * 2) / 2 == r); };
    const draw = () => { const q = $("#ff").value.toLowerCase(), dec = $("#fy").value, yr = $("#fyr").value, r = $("#fr").value, cin = $("#fcin").value, g = $("#fg").value;
      const ids = Object.keys(F).filter(id => F[id].t.toLowerCase().includes(q) && (!dec || Math.floor(F[id].y / 10) * 10 == dec) && (!yr || F[id].y == yr) && rated(id, r) && (!cin || F[id].cin) && (!g || (F[id].g || []).includes(g)));
      $("#fc").textContent = q || dec || r || cin || g ? `${ids.length.toLocaleString()} ${ids.length === 1 ? "film" : "films"} match` : "";
      $("#fl").innerHTML = table(filmCols, ids, { sort: 5, desc: 1 }); };
    // Year picker: once a decade is chosen, offer each year in it that has films (with counts).
    const years = () => { const dec = $("#fy").value, sel = $("#fyr");
      if (!dec) { sel.hidden = true; sel.innerHTML = '<option value="">Any year</option>'; return; }
      const c = {}; Object.values(F).forEach(f => { if (Math.floor(f.y / 10) * 10 == dec) c[f.y] = (c[f.y] || 0) + 1; });
      sel.innerHTML = `<option value="">Any year in the ${dec}s</option>` + Object.keys(c).sort().map(y => `<option value="${y}">${y} (${c[y]})</option>`).join("");
      sel.hidden = false; };
    $("#ff").oninput = draw; $("#fy").onchange = () => { years(); draw(); }; $("#fyr").onchange = draw; $("#fr").onchange = draw; $("#fcin").onchange = draw; $("#fg").onchange = draw; draw();
  }
  if (route === "rewatch") rewatchAfter();
  if (route === "actors" || route === "directors") {
    const map = route === "actors" ? ACT : DIR;
    const draw = () => { const q = $("#pf").value.toLowerCase();
      const ids = Object.keys(map).filter(id => P[id].n.toLowerCase().includes(q));
      $("#pl").innerHTML = table(peopleCols(map, "Films"), ids, { sort: 1, desc: 1 }); };
    $("#pf").oninput = draw; draw();
  }
}
// Back button: every page remembers its scroll, filters, table sorting and open rows,
// keyed by its browser-history entry, so Back (or the browser's back) returns to exactly that spot.
const NAV = { cur: null, tables: null };
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
const navStore = () => { try { return JSON.parse(sessionStorage.getItem("navstate") || "{}"); } catch (e) { return {}; } };
function saveView() {
  if (!NAV.cur) return;
  const app = $("#app"), all = navStore();
  all[NAV.cur] = {
    y: window.scrollY,
    inputs: [...app.querySelectorAll("input[id], select[id]")].map(i => [i.id, i.value]),
    open: [...app.querySelectorAll("details")].map((d, i) => d.open ? i : -1).filter(i => i >= 0),
    tables: [...app.querySelectorAll("[data-tbl]")].map(el => el._st || null),
  };
  const keys = Object.keys(all); keys.slice(0, Math.max(0, keys.length - 200)).forEach(k => delete all[k]);
  try { sessionStorage.setItem("navstate", JSON.stringify(all)); } catch (e) {}
}
function backButton(st) {
  if (st.depth > 0) return `<button class="backbtn" onclick="history.back()">← Back${st.from ? ` to <b>${esc(st.from)}</b>` : ""}</button>`;
  return `<a class="backbtn" href="#/">← Home</a>`;
}
function route() {
  saveView();
  let st = history.state;
  if (!st || !st.k) {
    const prev = NAV.st;
    st = { k: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), depth: prev ? prev.depth + 1 : 0, from: prev ? NAV.title : "" };
    history.replaceState(st, "");
  }
  NAV.st = st; NAV.cur = st.k;
  const saved = navStore()[st.k];
  NAV.tables = saved ? saved.tables : null;
  const [name, ...args] = location.hash.replace(/^#\/?/, "").split("/");
  const r = name || "home";
  if (!MORE.ready) loadMore();
  const page = !MORE.ready && MORE.wait.includes(r) ? () => `<h1>${r === "quiz" ? "Quiz" : "Six Degrees"}</h1><p class="muted" id="morewait">Loading…</p>` : pages[r] || notFound;
  $("#app").innerHTML = page(...args);
  const h = $("#app h1");
  NAV.title = r === "home" ? "Home" : (h ? h.textContent.trim() : "previous page");
  if (r !== "home" || st.depth > 0) $("#app").insertAdjacentHTML("afterbegin", backButton(st));
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#/" + r));
  DRAWN = location.hash;
  document.title = (r === "home" ? "" : (h ? h.textContent + " · " : "")) + "Carl's Film Stats";
  if (!$("#morewait")) afterRender(r);
  if (saved) {
    saved.inputs.forEach(([id, v]) => { const el = document.getElementById(id); if (el && el.value !== v) { el.value = v; el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input")); } });
    const ds = $("#app").querySelectorAll("details"); saved.open.forEach(i => ds[i] && (ds[i].open = true));
  }
  const jump = y => window.scrollTo({ top: y, behavior: "instant" });
  jump(0);
  // Tables draw on a timer, so restore the scroll after they have drawn.
  if (saved) setTimeout(() => { jump(saved.y); requestAnimationFrame(() => jump(saved.y)); NAV.tables = null; });
  else NAV.tables = null;
}
window.addEventListener("pagehide", saveView);

// Global search. The list of everything searchable is made the first time it's needed.
function setupSearch() {
  let items = null;
  const makeItems = () => items ||= [...Object.entries(F).map(([id, f]) => ({ k: f.t.toLowerCase(), h: `#/film/${id}`, l: `${esc(f.t)} <small>(${esc(f.y)})</small>`, w: FILMSTATS[id].views + 1000 })),
    ...Object.entries(P).map(([id, p]) => ({ k: p.n.toLowerCase(), h: `#/person/${id}`, l: `${esc(p.n)}${p.x ? " †" : ""} <small>${[ACT[id] && ACT[id].length + " as actor", DIR[id] && DIR[id].length + " directed"].filter(Boolean).join(", ")}</small>`, w: (ACT[id]?.length || 0) + (DIR[id]?.length || 0) }))];
  const q = $("#q"), box = $("#results");
  q.oninput = () => {
    const s = q.value.trim().toLowerCase(); if (s.length < 2) { box.style.display = "none"; return; }
    const hits = makeItems().filter(i => i.k.includes(s)).sort((a, b) => (b.k.startsWith(s) - a.k.startsWith(s)) || b.w - a.w).slice(0, 25);
    box.innerHTML = hits.map((h, i) => `<a href="${h.h}"${i ? "" : ' class="sel"'}>${h.l}</a>`).join("") || '<a class="muted">No matches</a>';
    box.style.display = "block";
  };
  q.onkeydown = e => { if (e.key === "Enter") { const a = box.querySelector("a.sel"); if (a && a.getAttribute("href")) location.hash = a.getAttribute("href"); } if (e.key === "Escape") box.style.display = "none"; };
  box.onclick = () => { box.style.display = "none"; q.value = ""; };
  document.addEventListener("click", e => { if (!e.target.closest(".search")) box.style.display = "none"; });
}

// The site opens on data/core.json. Roles, most photos and Letterboxd links follow in data/more.json.
const MORE = { ready: false, wait: ["quiz", "degrees"], redraw: ["film", "person"] };
let DRAWN = "", STAMP = "";
const getJson = (url, opts) => fetch(url, opts).then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); });
function start(data) {
  S = data; index(); setupSearch();
  $("#foot").innerHTML = `Built from Carl's film workbook on ${fmtDate(S.built)}. Cast and life-status coverage is partial.<span class="tmdb-credit">Posters and photos from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</span>`;
  window.onhashchange = route; route();
}
function loadMore() {
  return MORE.loading ||= getJson(`data/more.json?${STAMP}`).then(more => {
    // The site was updated between the two downloads, so the parts don't fit together: start again with the new ones
    if (more.stamp !== STAMP) throw new Error("data files are from different builds");
    addMore(S, more); MORE.ready = true;
    const page = location.hash.replace(/^#\/?/, "").split("/")[0];
    if (location.hash !== DRAWN) return; // already moving to another page
    if (MORE.wait.includes(page) || MORE.redraw.includes(page)) return route();
    document.querySelectorAll("[data-photo]").forEach(el => { if (P[el.dataset.photo]?.img) el.outerHTML = avatar(el.dataset.photo, el.classList.contains("big")); });
  }).catch(e => {
    console.warn(e); MORE.loading = null; // the next page opened tries again
    if ($("#morewait")) $("#morewait").innerHTML = 'Could not load this page. <a href="javascript:location.reload()">Try again</a>';
  });
}
// The other scripts add pages of their own, so wait until they have all run
const scriptsRun = new Promise(done => document.addEventListener("DOMContentLoaded", done));
Promise.all([getJson("data/core.json"), scriptsRun]).then(([core]) => { STAMP = core.stamp; start(unpackCore(core)); })
  .catch(e => { $("#app").innerHTML = `<p>Could not load data: ${esc(e)}</p>`; });
