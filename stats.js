"use strict";
// Stats section: #/stats/<tab>/<min films>. Uses the globals and helpers from app.js.
const RATINGS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
const starLabel = r => (r >= 1 ? Math.floor(r) : "") + (r % 1 ? "½" : "") + "★";
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pct = (n, d) => d ? Math.round(n / d * 100) + "%" : "–";
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

function rankList(rows, empty = "Nothing to show yet.") {
  if (!rows.length) return `<p class="muted">${empty}</p>`;
  return `<ol class="ranklist">${rows.map((r, i) => `<li><span class="rk">${i + 1}</span>${r.thumb || ""}<span class="rn">${r.name}${r.sub ? `<small>${r.sub}</small>` : ""}</span><span class="rv">${r.val}</span></li>`).join("")}</ol>`;
}
const personRow = (pid, val, sub) => ({ thumb: avatar(pid), name: personLink(pid), val, sub });
const filmThumb = id => { const f = F[id]; return f.img ? `<a class="thumb" href="#/film/${id}"><img loading="lazy" alt="" src="${isrc(f.img, "w92")}"></a>` : `<a class="thumb" href="#/film/${id}" style="--h:${hash(f.t + f.y) % 360}"></a>`; };
const filmRow = (id, val, sub) => ({ thumb: filmThumb(id), name: filmLink(id), val, sub });
const panel = (title, body, extra = "") => `<div class="panel"><h2>${title}${extra}</h2>${body}</div>`;

function statsNav(tab, min) {
  const tabs = [["overview", "Overview"], ["directors", "Directors"], ["actors", "Actors"], ["films", "Films"], ["genres", "Genres & time"]];
  return `<div class="filters subtabs">${tabs.map(([k, l]) => k === tab ? `<b>${l}</b>` : `<a href="#/stats/${k}">${l}</a>`).join("")}<a href="#/review">🏆 Year in review</a><a href="#/milestones">🏁 Milestones</a><a href="#/taste">📈 Taste over time</a><a href="#/rewatch">🎲 Rewatch ideas</a></div>`;
}

pages.stats = function (tab, minArg) {
  tab ||= "overview";
  const people = (kind, dflt) => () => peopleViewNav(kind, minArg) + (minArg === "year" ? statsPeopleByYear(kind) : statsPeople(kind, +minArg || dflt));
  const body = { overview: statsOverview, directors: people("directors", 3), actors: people("actors", 5), films: statsFilms, genres: () => statsGenres(minArg) }[tab];
  if (!body) return notFound();
  return `<h1>Stats</h1>${statsNav(tab)}${body()}`;
};

function statsOverview() {
  const rated = DIARY.filter(d => d.r != null), ys = Object.keys(YEARCOUNT).sort();
  const dates = DIARY.map(d => d.d), uniqDays = [...new Set(dates)];
  const perDay = {}; dates.forEach(d => perDay[d] = (perDay[d] || 0) + 1);
  const busiest = Object.entries(perDay).sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
  let streak = 1, best = 1, bestEnd = uniqDays[0];
  for (let i = 1; i < uniqDays.length; i++) { streak = days(uniqDays[i - 1], uniqDays[i]) === 1 ? streak + 1 : 1; if (streak > best) { best = streak; bestEnd = uniqDays[i]; } }
  const months = {}; dates.forEach(d => { const m = d.slice(0, 7); months[m] = (months[m] || 0) + 1; });
  const topMonth = Object.entries(months).sort((a, b) => b[1] - a[1])[0];
  const span = days(dates[0], dates[dates.length - 1]) + 1;
  const rw = DIARY.filter(d => d.rw), first = DIARY.filter(d => !d.rw);
  const fives = rated.filter(d => d.r === 5).length;
  const byMonth = MON.map((_, i) => DIARY.filter(d => +d.d.slice(5, 7) === i + 1).length);
  const byDow = DOW.map((_, i) => DIARY.filter(d => (new Date(d.d + "T12:00:00Z").getUTCDay() + 6) % 7 === i).length);
  const decs = [...new Set(DIARY.map(d => Math.floor(F[d.m].y / 10) * 10))].sort();
  const byDec = decs.map(dc => DIARY.filter(d => Math.floor(F[d.m].y / 10) * 10 === dc).length);
  const yearRows = ys.map(y => {
    const v = DIARY.filter(d => d.d.startsWith(y)), r = v.filter(d => d.r != null).map(d => d.r);
    const mc = {}; v.forEach(d => { const m = +d.d.slice(5, 7); mc[m] = (mc[m] || 0) + 1; });
    const bm = Object.entries(mc).sort((a, b) => b[1] - a[1])[0];
    return { y, n: v.length, fresh: v.filter(d => !d.rw).length, rw: v.filter(d => d.rw).length, avg: avg(r), five: r.filter(x => x === 5).length, bm: bm ? `${MON[bm[0] - 1]} (${bm[1]})` : "" };
  });
  const dead = Object.keys(P).filter(p => P[p].x && (ACT[p] || DIR[p])).length;
  const cur = ys[ys.length - 1], curDays = days(`${cur}-01-01`, dates[dates.length - 1]) + 1;
  return `<div class="tiles">
      ${tile(DIARY.length.toLocaleString(), "Diary entries", "🎬")}
      ${tile(Object.keys(F).length.toLocaleString(), "Different films", "🎞️")}
      ${tile(rw.length.toLocaleString(), `Rewatches (${pct(rw.length, DIARY.length)} of entries)`, "🔁")}
      ${tile(r2(avg(rated.map(d => d.r))), `Average rating from ${rated.length.toLocaleString()} rated`, "⭐")}
      ${tile(fives.toLocaleString(), `Five-star ratings (${pct(fives, rated.length)})`, "🏆")}
      ${tile(r2(avg(first.filter(d => d.r != null).map(d => d.r))) + " / " + r2(avg(rw.filter(d => d.r != null).map(d => d.r))), "Avg rating: first watch / rewatch")}
      ${tile((DIARY.length / (span / 7)).toFixed(1), "Films per week on average")}
      ${tile(`${YEARCOUNT[cur]} <small class="muted">(${(YEARCOUNT[cur] / curDays * 7).toFixed(1)}/wk)</small>`, `Watched in ${cur} so far`, "📅")}
      ${tile(`<a href="#/stats/genres">${fmtHours(hoursOf(DIARY))}</a>`, "Time spent watching", "⏱️")}
      ${tile(uniqDays.length.toLocaleString(), `Days with a film (${pct(uniqDays.length, span)} of days)`)}
      ${tile(`${best} days`, `Longest daily streak, ended ${fmtDate(bestEnd)}`, "🔥")}
      ${tile(`<a href="#/diary/${busiest[0].slice(0, 4)}">${fmtDate(busiest[0])}</a>`, `Busiest day · ${busiest[1]} films`)}
      ${tile(`${MON[topMonth[0].slice(5) - 1]} ${topMonth[0].slice(0, 4)}`, `Busiest month · ${topMonth[1]} films`)}
      ${tile(Object.keys(ACT).length.toLocaleString(), "Actors seen", "🎭")}
      ${tile(Object.keys(DIR).length.toLocaleString(), "Directors seen", "🎥")}
      ${tile(`<a href="#/deceased">${dead.toLocaleString()}</a>`, "People in memoriam", "🕯️")}
    </div>
    <div class="cols">
      ${panel("Viewings per year", bars(ys, ys.map(y => YEARCOUNT[y]), y => `<a href="#/diary/${y}">${y}</a>`))}
      ${panel("Ratings given", bars(RATINGS, RATINGS.map(r => rated.filter(d => d.r === r).length), starLabel))}
    </div>
    <div class="cols">
      ${panel("Average rating per year", avgBars(ys, yearRows.map(r => r.avg)))}
      ${panel("Release decade of what you watch", bars(decs, byDec, d => `<small>${d}s</small>`))}
    </div>
    <div class="cols">
      ${panel("By month of the year", bars(MON, byMonth))}
      ${panel("By day of the week", bars(DOW, byDow))}
    </div>
    <h2 class="section">Year by year</h2>
    ${table([
      { t: "Year", v: r => r.y, h: r => `<a href="#/diary/${r.y}">${r.y}</a>` },
      { t: "Entries", n: 1, v: r => r.n, h: r => r.n },
      { t: "First watches", n: 1, v: r => r.fresh, h: r => r.fresh },
      { t: "Rewatches", n: 1, v: r => r.rw, h: r => r.rw },
      { t: "Avg rating", n: 1, v: r => r.avg, h: r => r2(r.avg) },
      { t: "Five stars", n: 1, v: r => r.five, h: r => r.five },
      { t: "Busiest month", v: r => r.bm, h: r => esc(r.bm) },
    ], yearRows, { sort: 0, desc: 1 })}`;
}

// Bars for averages: scaled from 0 to 5 so years compare honestly.
function avgBars(labels, vals) {
  return `<div class="bars">${vals.map(v => `<div style="height:${(v || 0) / 5 * 100}%"><span>${v != null ? v.toFixed(2) : ""}</span></div>`).join("")}</div><div class="barlabels">${labels.map(l => `<span>${l}</span>`).join("")}</div>`;
}

function statsPeople(kind, min) {
  const map = kind === "actors" ? ACT : DIR, ids = Object.keys(map), word = kind === "actors" ? "actor" : "director";
  const st = id => personStats(map[id]);
  const films = id => map[id].length;
  const fives = id => map[id].filter(f => FILMSTATS[f].avg === 5).length;
  const top = (list, key, n = 15) => list.slice().sort((a, b) => key(b) - key(a) || films(b) - films(a) || P[a].n.localeCompare(P[b].n)).slice(0, n);
  const qual = ids.filter(id => films(id) >= min && st(id).avg != null);
  const cur = Object.keys(YEARCOUNT).sort().pop();
  const yearFilms = id => map[id].filter(f => F[f].v.some(i => DIARY[i].d.startsWith(cur))).length;
  const yearList = ids.filter(id => yearFilms(id) > 1);
  const deadList = ids.filter(id => P[id].x);
  const one = ids.filter(id => films(id) === 1).length;
  const minOpts = kind === "actors" ? [3, 5, 10, 20] : [2, 3, 5, 10];
  const minNav = `<div class="filters minpick"><span class="muted">Minimum films for rating lists:</span>${minOpts.map(m => m === min ? `<b>${m}+</b>` : `<a href="#/stats/${kind}/${m}">${m}+</a>`).join("")}</div>`;
  const diffStr = v => { const d = v - OVERALL; return `<span class="${d >= 0 ? "up" : "down"}">${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(2)}</span>`; };
  const bestId = top(qual, id => st(id).avg, 1)[0];
  // Film-count histogram
  const buckets = [[1, 1, "1"], [2, 2, "2"], [3, 4, "3–4"], [5, 9, "5–9"], [10, 19, "10–19"], [20, 1e9, "20+"]];
  return `<div class="tiles">
      ${tile(ids.length.toLocaleString(), `${kind[0].toUpperCase() + kind.slice(1)} seen`, kind === "actors" ? "🎭" : "🎥")}
      ${tile(ids.filter(id => films(id) >= 5).length.toLocaleString(), "Seen in 5 or more films")}
      ${tile(ids.filter(id => films(id) >= 10).length.toLocaleString(), "Seen in 10 or more films")}
      ${tile(`${pct(one, ids.length)}`, `Seen in just one film (${one.toLocaleString()})`)}
      ${tile(`<a href="#/person/${top(ids, films, 1)[0]}">${esc(P[top(ids, films, 1)[0]].n)}</a>`, `Most-watched ${word} · ${films(top(ids, films, 1)[0])} films`, "🏆")}
      ${bestId ? tile(`<a href="#/person/${bestId}">${esc(P[bestId].n)}</a>`, `Highest rated (${min}+ films) · ${r2(st(bestId).avg)}`, "⭐") : ""}
      ${tile(`<a href="#/deceased/${kind}">${deadList.length.toLocaleString()}</a>`, `${kind[0].toUpperCase() + kind.slice(1)} who have died`, "🕯️")}
    </div>
    ${minNav}
    <div class="cols">
      ${panel(`Most films seen`, rankList(top(ids, films).map(id => personRow(id, films(id), `${st(id).views} viewings · avg ${r2(st(id).avg)}`))), `<a class="more-link" href="#/${kind}">All ${kind} →</a>`)}
      ${panel(`Most diary viewings`, rankList(top(ids, id => st(id).views).map(id => personRow(id, st(id).views, `${films(id)} films · ${st(id).views - films(id) > 0 ? `${st(id).views - films(id)} repeat viewings` : "no repeats"}`))))}
    </div>
    <div class="cols">
      ${panel(`Highest rated (${min}+ films)`, rankList(top(qual, id => st(id).avg).map(id => personRow(id, r2(st(id).avg), `${films(id)} films · ${diffStr(st(id).avg)} vs your average`))))}
      ${panel(`Lowest rated (${min}+ films)`, rankList(top(qual, id => -st(id).avg).map(id => personRow(id, r2(st(id).avg), `${films(id)} films · ${diffStr(st(id).avg)} vs your average`))))}
    </div>
    <div class="cols">
      ${panel(`Most five-star films`, rankList(top(ids.filter(id => fives(id) > 0), fives).map(id => personRow(id, fives(id), `of ${films(id)} films (${pct(fives(id), films(id))})`))))}
      ${panel(`Most watched in ${cur}`, rankList(top(yearList, yearFilms).map(id => personRow(id, yearFilms(id), `${films(id)} films all time`)), `No ${word} appears in more than one ${cur} film yet.`))}
    </div>
    <div class="cols">
      ${panel(`Most-watched ${kind} who have died`, rankList(top(deadList, films).map(id => personRow(id, films(id), `Died ${fmtDate(P[id].x.died)}${P[id].x.age != null ? `, aged ${P[id].x.age}` : ""}`))), `<a class="more-link" href="#/deceased/${kind}">In memoriam →</a>`)}
      ${panel(`How many films per ${word}`, bars(buckets.map(b => b[2]), buckets.map(([lo, hi]) => ids.filter(id => films(id) >= lo && films(id) <= hi).length)))}
    </div>`;
}

function statsFilms() {
  const ids = Object.keys(F), views = id => FILMSTATS[id].views, ratedIds = ids.filter(id => FILMSTATS[id].avg != null);
  const multi = ids.filter(id => views(id) > 1);
  const mostRw = multi.slice().sort((a, b) => views(b) - views(a) || FILMSTATS[b].last.localeCompare(FILMSTATS[a].last)).slice(0, 20);
  const vr = id => F[id].v.map(i => DIARY[i]).filter(v => v.r != null);
  const changes = multi.map(id => { const r = vr(id); return r.length > 1 ? { id, a: r[0].r, b: r[r.length - 1].r, d: r[r.length - 1].r - r[0].r } : null; }).filter(Boolean);
  const ups = changes.filter(c => c.d > 0).sort((a, b) => b.d - a.d || b.b - a.b).slice(0, 10), downs = changes.filter(c => c.d < 0).sort((a, b) => a.d - b.d || a.b - b.b).slice(0, 10);
  const gaps = multi.map(id => { const v = F[id].v.map(i => DIARY[i].d); let g = 0, from = "", to = ""; for (let i = 1; i < v.length; i++) { const x = days(v[i - 1], v[i]); if (x > g) { g = x; from = v[i - 1]; to = v[i]; } } return { id, g, from, to }; }).sort((a, b) => b.g - a.g).slice(0, 10);
  const byAge = DIARY.map(d => ({ d, age: +d.d.slice(0, 4) - F[d.m].y }));
  const oldest = ids.slice().sort((a, b) => F[a].y - F[b].y || F[a].t.localeCompare(F[b].t)).slice(0, 14);
  const fresh = ids.filter(id => +FILMSTATS[id].first.slice(0, 4) === F[id].y);
  const decs = [...new Set(ids.map(id => Math.floor(F[id].y / 10) * 10))].sort();
  const decRows = decs.map(dc => { const fs = ids.filter(id => Math.floor(F[id].y / 10) * 10 === dc), s = personStats(fs);
    const best = fs.filter(id => FILMSTATS[id].avg != null).sort((a, b) => FILMSTATS[b].avg - FILMSTATS[a].avg || views(b) - views(a))[0];
    return { dc, films: fs.length, views: s.views, avg: s.avg, five: fs.filter(id => FILMSTATS[id].avg === 5).length, best }; });
  const filmAvg = RATINGS.map(r => ratedIds.filter(id => Math.round(FILMSTATS[id].avg * 2) / 2 === r).length);
  const fives = ratedIds.filter(id => FILMSTATS[id].avg === 5);
  const yrs = ids.map(id => F[id].y);
  const bestDec = decRows.filter(r => r.films >= 10 && r.avg != null).sort((a, b) => b.avg - a.avg)[0];
  const ry = {}; ids.forEach(id => ry[F[id].y] = (ry[F[id].y] || 0) + 1);
  const topYear = Object.entries(ry).sort((a, b) => b[1] - a[1])[0];
  return `<div class="tiles">
      ${tile(ids.length.toLocaleString(), "Different films", "🎞️")}
      ${tile(multi.length.toLocaleString(), `Watched more than once (${pct(multi.length, ids.length)})`, "🔁")}
      ${tile(`<a href="#/film/${mostRw[0]}">${esc(F[mostRw[0]].t)}</a>`, `Most watched · ${views(mostRw[0])} times`, "🏆")}
      ${tile(fives.length.toLocaleString(), "Films rated five stars", "⭐")}
      ${tile(Math.round(avg(yrs)), "Average release year")}
      ${tile(Math.round(avg(byAge.map(x => x.age))) + " years", "Average film age when watched")}
      ${tile(topYear[0], `Release year you've seen most · ${topYear[1]} films`)}
      ${bestDec ? tile(`${bestDec.dc}s`, `Highest-rated decade · ${r2(bestDec.avg)}`) : ""}
      ${tile(`<a href="#/film/${oldest[0]}">${esc(F[oldest[0]].t)}</a>`, `Oldest film watched · ${F[oldest[0]].y}`, "📜")}
      ${tile(fresh.length.toLocaleString(), "Watched in their release year", "🆕")}
    </div>
    <h2 class="section">Most rewatched</h2>
    <div class="shelf">${mostRw.map(id => poster(id, { note: `${views(id)}× watched` })).join("")}</div>
    <div class="cols">
      ${panel("Films by your rating", bars(RATINGS, filmAvg, starLabel) + `<p class="muted small">Films with more than one rating use their average, rounded to the nearest half star.</p>`)}
      ${panel("Films by release decade", bars(decs, decRows.map(r => r.films), d => `<small>${d}s</small>`))}
    </div>
    <h2 class="section">Release decades</h2>
    ${table([
      { t: "Decade", n: 1, v: r => r.dc, h: r => `${r.dc}s` },
      { t: "Films", n: 1, v: r => r.films, h: r => r.films },
      { t: "Viewings", n: 1, v: r => r.views, h: r => r.views },
      { t: "Avg rating", n: 1, v: r => r.avg, h: r => r2(r.avg) },
      { t: "Five stars", n: 1, v: r => r.five, h: r => r.five },
      { t: "Top film", v: r => r.best ? F[r.best].t : "", h: r => r.best ? filmLink(r.best) + " " + stars(FILMSTATS[r.best].avg) : "" },
    ], decRows, { sort: 0, desc: 0 })}
    <div class="cols">
      ${panel("Rated higher on a rewatch", rankList(ups.map(c => filmRow(c.id, `<span class="up">+${c.d}</span>`, `${starLabel(c.a)} → ${starLabel(c.b)} · ${views(c.id)} viewings`)), "No rating rises yet."))}
      ${panel("Rated lower on a rewatch", rankList(downs.map(c => filmRow(c.id, `<span class="down">−${-c.d}</span>`, `${starLabel(c.a)} → ${starLabel(c.b)} · ${views(c.id)} viewings`)), "No rating drops yet."))}
    </div>
    <div class="cols">
      ${panel("Longest wait between viewings", rankList(gaps.map(g => filmRow(g.id, `${(g.g / 365.25).toFixed(1)} yrs`, `${fmtDate(g.from)} → ${fmtDate(g.to)}`))))}
      ${panel("Oldest films watched", rankList(oldest.slice(0, 10).map(id => filmRow(id, F[id].y, `${views(id)}× watched · ${FILMSTATS[id].avg != null ? r2(FILMSTATS[id].avg) : "not rated"}`))))}
    </div>`;
}

function peopleViewNav(kind, arg) {
  const yr = arg === "year";
  return `<div class="filters viewpick">${yr ? `<a href="#/stats/${kind}">Overall</a><b>By year</b>` : `<b>Overall</b><a href="#/stats/${kind}/year">By year</a>`}</div>`;
}

// Most-watched actors or directors for each diary year: films seen that year, then viewings, then rating.
function statsPeopleByYear(kind) {
  const ys = Object.keys(YEARCOUNT).sort().reverse(), word = kind === "actors" ? "actor" : "director";
  const blocks = ys.map(y => {
    const c = {};
    DIARY.forEach(d => { if (!d.d.startsWith(y)) return; const f = F[d.m];
      const ppl = kind === "actors" ? [...new Set(f.cast.map(x => x[0]))] : f.dir;
      ppl.forEach(p => { const e = c[p] ||= { films: new Set(), views: 0, r: [], list: [] }; e.films.add(d.m); e.views++; e.list.push(d); if (d.r != null) e.r.push(d.r); }); });
    const rows = Object.entries(c).map(([p, e]) => ({ p, films: e.films.size, views: e.views, avg: avg(e.r), list: e.list }))
      .sort((a, b) => b.films - a.films || b.views - a.views || (b.avg ?? 0) - (a.avg ?? 0) || P[a.p].n.localeCompare(P[b.p].n)).slice(0, 10);
    const top = rows[0];
    const list = `<ol class="ranklist expand">${rows.map((r, i) => `<li><details><summary><span class="rk">${i + 1}</span>${avatar(r.p)}<span class="rn">${personLink(r.p)}<small>${r.views} viewing${r.views > 1 ? "s" : ""} · avg ${r2(r.avg)}<u> · show films</u></small></span><span class="rv">${r.films}</span><span class="chev">▾</span></summary>
      <ul class="yfilms">${r.list.map(v => `<li>${filmThumb(v.m)}<span>${filmLink(v.m)}<small>${fmtDate(v.d)}${v.rw ? " · rewatch" : ""}</small></span>${stars(v.r)}</li>`).join("")}</ul></details></li>`).join("")}</ol>`;
    return panel(`<a href="#/diary/${y}">${y}</a>`, list,
      top ? `<span class="more-link">${YEARCOUNT[y]} films watched</span>` : "");
  });
  return `<p class="muted">Top 10 ${kind} for each year you've kept the diary, ranked by how many different films of theirs you watched that year (ties go to more viewings, then higher rating). Click a row to see the films; click a name for their page.</p>
    <div class="cols years">${blocks.join("")}</div>`;
}
