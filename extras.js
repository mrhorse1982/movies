"use strict";
// Genres and running times (from TMDB via fetch_details.py), the viewing calendar, and rewatch ideas.

const fmtRt = m => m ? (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? (m % 60) + "m" : ""}`.trim() : `${m}m`) : "";
const hoursOf = entries => entries.reduce((t, d) => t + (F[d.m].rt || 0), 0) / 60;
const fmtHours = h => `${Math.round(h).toLocaleString()} hrs`;
const genreList = () => { const c = {}; Object.values(F).forEach(f => (f.g || []).forEach(g => c[g] = (c[g] || 0) + 1)); return Object.keys(c).sort((a, b) => c[b] - c[a]); };
const genrePills = id => (F[id].g || []).map(g => `<a class="pill genre" href="#/stats/genres/${encodeURIComponent(g)}">${esc(g)}</a>`).join("");

// Viewing calendar: one square per day of the year, coloured by how many films were watched.
function calendar(year) {
  const per = {}; DIARY.forEach((d, i) => { if (d.d.startsWith(year)) (per[d.d] ||= []).push(i); });
  const start = new Date(Date.UTC(+year, 0, 1)), lead = (start.getUTCDay() + 6) % 7; // weeks start on Monday
  const nDays = (Date.UTC(+year + 1, 0, 1) - start) / 864e5;
  const cells = [], monthCols = [];
  for (let i = 0; i < lead; i++) cells.push('<i class="pad"></i>');
  for (let i = 0; i < nDays; i++) {
    const t = new Date(start.getTime() + i * 864e5), ds = t.toISOString().slice(0, 10), list = per[ds] || [];
    if (t.getUTCDate() === 1) monthCols.push([Math.floor((i + lead) / 7), MON[t.getUTCMonth()]]);
    const tip = `${fmtDate(ds)}: ${list.length ? list.map(j => `${F[DIARY[j].m].t}${DIARY[j].r != null ? " (" + starLabel(DIARY[j].r) + ")" : ""}`).join(", ") : "no films"}`;
    const lvl = Math.min(list.length, 4);
    cells.push(list.length ? `<a class="l${lvl}" href="#/film/${DIARY[list[0]].m}" title="${esc(tip)}"></a>` : `<i class="l0" title="${esc(tip)}"></i>`);
  }
  const days = Object.keys(per).length;
  return `<div class="cal-wrap"><div class="cal">
      <div class="cal-months">${monthCols.map(([c, m]) => `<span style="grid-column:${c + 1}">${m}</span>`).join("")}</div>
      <div class="cal-dows"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>
      <div class="cal-grid">${cells.join("")}</div></div></div>
    <p class="muted small cal-key">${days} ${days === 1 ? "day" : "days"} with a film. Less <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> More · tap a square to open its film, hover for the list.</p>`;
}

// Stats › Genres
function statsGenres(pick) {
  pick = pick ? decodeURIComponent(pick) : "";
  const gs = genreList();
  const withRt = DIARY.filter(d => F[d.m].rt);
  const hrs = hoursOf(DIARY), ys = Object.keys(YEARCOUNT).sort();
  const rows = gs.map(g => { const ids = Object.keys(F).filter(id => (F[id].g || []).includes(g)), st = personStats(ids);
    const vs = ids.flatMap(id => F[id].v.map(i => DIARY[i]));
    return { g, films: ids.length, views: st.views, avg: st.avg, hrs: hoursOf(vs), five: ids.filter(id => FILMSTATS[id].avg === 5).length }; });
  const longest = Object.keys(F).filter(id => F[id].rt).sort((a, b) => F[b].rt - F[a].rt);
  const films = Object.keys(F).filter(id => F[id].rt);
  const sel = pick && rows.find(r => r.g === pick);
  let detail = "";
  if (sel) {
    const ids = Object.keys(F).filter(id => (F[id].g || []).includes(pick));
    const best = ids.filter(id => FILMSTATS[id].avg != null).sort((a, b) => FILMSTATS[b].avg - FILMSTATS[a].avg || FILMSTATS[b].views - FILMSTATS[a].views).slice(0, 15);
    detail = `<h2 class="section">${esc(pick)}: highest rated</h2><div class="shelf">${best.map(id => poster(id)).join("")}</div>
      <div class="cols">${panel(`${esc(pick)} viewings per year`, bars(ys, ys.map(y => DIARY.filter(d => d.d.startsWith(y) && (F[d.m].g || []).includes(pick)).length), y => `<a href="#/review/${y}">${y}</a>`))}
      ${panel(`Share of each year's viewings`, avgBarsPct(ys, ys.map(y => { const v = DIARY.filter(d => d.d.startsWith(y)); return v.length ? v.filter(d => (F[d.m].g || []).includes(pick)).length / v.length : 0; })))}</div>
      <h2 class="section">All ${ids.length} ${esc(pick)} films</h2>${table([...filmCols.slice(0, 2), { t: "Length", n: 1, v: r => F[r].rt, h: r => fmtRt(F[r].rt) }, ...filmCols.slice(3)], ids, { sort: 4, desc: 1 })}`;
  }
  return `<div class="tiles">
      ${tile(fmtHours(hrs), `Time spent watching (${(hrs / 24).toFixed(0)} days)`, "⏱️")}
      ${tile(fmtRt(Math.round(avg(films.map(id => F[id].rt))) || 0), "Average running time", "🎞️")}
      ${tile(fmtHours(hoursOf(DIARY.filter(d => d.d.startsWith(ys[ys.length - 1])))), `Watched in ${ys[ys.length - 1]}`, "📅")}
      ${tile(`<a href="#/film/${longest[0]}">${esc(F[longest[0]].t)}</a>`, `Longest · ${fmtRt(F[longest[0]].rt)}`)}
      ${tile(`<a href="#/stats/genres/${encodeURIComponent(rows[0].g)}">${esc(rows[0].g)}</a>`, `Most-watched genre · ${rows[0].films} films`, "🏆")}
      ${(() => { const q = rows.filter(r => r.films >= 20).sort((a, b) => b.avg - a.avg)[0]; return q ? tile(`<a href="#/stats/genres/${encodeURIComponent(q.g)}">${esc(q.g)}</a>`, `Highest-rated genre (20+ films) · ${r2(q.avg)}`, "⭐") : ""; })()}
    </div>
    <div class="filters">${[["", "All genres"], ...gs.map(g => [g, g])].map(([k, l]) => k === pick ? `<b>${esc(l)}</b>` : `<a href="#/stats/genres/${encodeURIComponent(k)}">${esc(l)}</a>`).join("")}</div>
    ${detail || `<div class="cols">${panel("Hours watched per year", bars(ys, ys.map(y => Math.round(hoursOf(DIARY.filter(d => d.d.startsWith(y))))), y => `<a href="#/review/${y}">${y}</a>`))}
      ${panel("Films by running time", (() => { const b = [[0, 89, "Under 90m"], [90, 104, "90–104m"], [105, 119, "105–119m"], [120, 149, "2h–2h29"], [150, 1e9, "2h30+"]];
        return bars(b.map(x => x[2]), b.map(([lo, hi]) => films.filter(id => F[id].rt >= lo && F[id].rt <= hi).length)) + `<p class="note">Average rating: ${b.map(([lo, hi, l]) => `${l} <b>${r2(avg(withRt.filter(d => d.r != null && F[d.m].rt >= lo && F[d.m].rt <= hi).map(d => d.r)))}</b>`).join(" · ")}</p>`; })())}</div>
    <h2 class="section">Genres</h2><p class="muted small">A film can have more than one genre. Click a genre for its films.</p>
    ${table([
      { t: "Genre", v: r => r.g, h: r => `<a href="#/stats/genres/${encodeURIComponent(r.g)}">${esc(r.g)}</a>` },
      { t: "Films", n: 1, v: r => r.films, h: r => r.films.toLocaleString() },
      { t: "Viewings", n: 1, v: r => r.views, h: r => r.views.toLocaleString() },
      { t: "Hours", n: 1, v: r => r.hrs, h: r => Math.round(r.hrs).toLocaleString() },
      { t: "Avg rating", n: 1, v: r => r.avg, h: r => r2(r.avg) },
      { t: "Five stars", n: 1, v: r => r.five, h: r => r.five },
    ], rows, { sort: 1, desc: 1 })}`}`;
}
function avgBarsPct(labels, vals) {
  const mx = Math.max(0.01, ...vals);
  return `<div class="bars">${vals.map(v => `<div style="height:${v / mx * 100}%"><span>${Math.round(v * 100)}%</span></div>`).join("")}</div><div class="barlabels">${labels.map(l => `<span>${l}</span>`).join("")}</div>`;
}

// Rewatch ideas: films you rated highly but haven't seen for a while.
pages.rewatch = function () {
  const gs = genreList();
  return `<h1>Rewatch ideas</h1><p class="muted">Films you rated highly but haven't watched for a while. Change the filters or let it pick one for you.</p>
    <div class="filters">
      <select id="rwr"><option value="4">Rated 4★ or more</option><option value="4.5">Rated 4½★ or more</option><option value="5">Five stars only</option><option value="3.5">Rated 3½★ or more</option></select>
      <select id="rwy"><option value="3">Not seen for 3+ years</option><option value="2">Not seen for 2+ years</option><option value="1">Not seen for 1+ year</option><option value="5">Not seen for 5+ years</option></select>
      <select id="rwg"><option value="">Any genre</option>${gs.map(g => `<option>${esc(g)}</option>`).join("")}</select>
      <select id="rwl"><option value="">Any length</option><option value="90">Under 1h30</option><option value="105">Under 1h45</option><option value="120">Under 2h</option></select>
      <button id="rwpick" class="btn">🎲 Pick one for me</button> <span id="rwc" class="muted small"></span></div>
    <div id="rwone"></div><div id="rwlist"></div>`;
};
function rewatchAfter() {
  const today = new Date().toISOString().slice(0, 10);
  const draw = () => {
    const r = +$("#rwr").value, y = +$("#rwy").value, g = $("#rwg").value, l = +$("#rwl").value;
    const cut = `${+today.slice(0, 4) - y}${today.slice(4)}`;
    const ids = Object.keys(F).filter(id => FILMSTATS[id].avg >= r && FILMSTATS[id].last <= cut && (!g || (F[id].g || []).includes(g)) && (!l || (F[id].rt && F[id].rt < l)));
    ids.sort((a, b) => FILMSTATS[b].avg - FILMSTATS[a].avg || FILMSTATS[a].last.localeCompare(FILMSTATS[b].last));
    $("#rwc").textContent = `${ids.length.toLocaleString()} films`;
    const since = id => { const n = days(FILMSTATS[id].last, today) / 365.25; return n >= 1 ? `${Math.floor(n)} yr${n >= 2 ? "s" : ""} ago` : "this year"; };
    $("#rwlist").innerHTML = `<h2 class="section">Top picks</h2><div class="shelf">${ids.slice(0, 20).map(id => poster(id, { note: `Last seen ${since(id)}` })).join("")}</div>
      <h2 class="section">All matches</h2>` + table([filmCols[0], filmCols[1], { t: "Length", n: 1, v: r => F[r].rt, h: r => fmtRt(F[r].rt) }, filmCols[4], filmCols[3], filmCols[5]], ids, { sort: 3, desc: 1 });
    $("#rwpick").onclick = () => {
      if (!ids.length) { $("#rwone").innerHTML = '<p class="muted">Nothing matches these filters.</p>'; return; }
      const id = ids[Math.floor(Math.random() * ids.length)], f = F[id];
      $("#rwone").innerHTML = `<div class="pickone">${poster(id)}<div><span class="eyebrow">Tonight's rewatch</span><h2 class="display">${esc(f.t)} <small class="muted">(${esc(f.y)})</small></h2>
        <p>${stars(Math.round(FILMSTATS[id].avg * 2) / 2)} · watched ${FILMSTATS[id].views}× · last seen ${fmtDate(FILMSTATS[id].last)}${f.rt ? ` · ${fmtRt(f.rt)}` : ""}</p>
        <p>${genrePills(id)}</p><p class="byline">Directed by ${f.dir.map(personLink).join(", ")}</p>
        ${f.lb ? `<a class="btn" href="${esc(f.lb)}" target="_blank" rel="noopener">Letterboxd ↗</a>` : ""}</div></div>`;
    };
  };
  ["#rwr", "#rwy", "#rwg", "#rwl"].forEach(s => $(s).onchange = draw);
  draw();
}
