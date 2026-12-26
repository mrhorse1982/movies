"use strict";
// Year in review: #/review/<year>. Everything is worked out in the browser from site.json.
pages.review = function (year) {
  const ys = Object.keys(YEARCOUNT).sort();
  if (!ys.includes(year)) year = ys[ys.length - 1];
  const idx = DIARY.map((d, i) => i).filter(i => DIARY[i].d.startsWith(year));
  const v = idx.map(i => DIARY[i]);
  const rated = v.filter(d => d.r != null), rs = rated.map(d => d.r);
  const firsts = v.filter(d => !d.rw), rws = v.filter(d => d.rw);
  const films = [...new Set(v.map(d => d.m))];
  const isCur = year === ys[ys.length - 1];
  const lastDay = v[v.length - 1]?.d;

  // Compared with the year before
  const prevY = String(+year - 1), pv = DIARY.filter(d => d.d.startsWith(prevY));
  const pAvg = avg(pv.map(d => d.r).filter(r => r != null)), yAvg = avg(rs);
  const delta = (n, fmt = x => x) => `<span class="${n >= 0 ? "up" : "down"}">${n >= 0 ? "+" : "−"}${fmt(Math.abs(n))}</span>`;

  // Days, streaks, months
  const perDay = {}; v.forEach(d => perDay[d.d] = (perDay[d.d] || 0) + 1);
  const dayList = Object.keys(perDay).sort();
  const busiest = Object.entries(perDay).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  let streak = 0, best = 0, bestEnd = null;
  dayList.forEach((d, i) => { streak = i && days(dayList[i - 1], d) === 1 ? streak + 1 : 1; if (streak > best) { best = streak; bestEnd = d; } });
  const byMonth = MON.map((_, i) => v.filter(d => +d.d.slice(5, 7) === i + 1).length);
  const topM = byMonth.indexOf(Math.max(...byMonth));

  // People
  const seenBefore = new Set(DIARY.slice(0, idx[0] ?? 0).flatMap(d => F[d.m].dir));
  const newDirs = new Set(films.flatMap(m => F[m].dir).filter(p => !seenBefore.has(p)));
  const countPeople = pick => {
    const c = {}; films.forEach(m => new Set(pick(F[m])).forEach(p => (c[p] ||= []).push(m)));
    return Object.entries(c).filter(e => e[1].length > 1)
      .sort((a, b) => b[1].length - a[1].length || P[a[0]].n.localeCompare(P[b[0]].n)).slice(0, 10);
  };
  const topA = countPeople(f => f.cast.map(c => c[0])), topD = countPeople(f => f.dir);
  const nActors = new Set(films.flatMap(m => F[m].cast.map(c => c[0]))).size;
  const peopleList = list => rankList(list.map(([p, ms]) => personRow(p, ms.length,
    ms.slice(0, 3).map(m => esc(F[m].t)).join(", ") + (ms.length > 3 ? ` +${ms.length - 3} more` : ""))), "Nobody appeared in more than one film.");

  // Films
  const byRating = list => list.slice().sort((a, b) => b.r - a.r || b.d.localeCompare(a.d));
  const shelf = (list, note) => `<div class="shelf">${list.map(d => poster(d.m, { r: d.r, note: note(d) })).join("")}</div>`;
  const uniq = list => { const s = new Set(); return list.filter(d => !s.has(d.m) && s.add(d.m)); };
  const topNew = uniq(byRating(firsts.filter(d => d.r >= 4))).slice(0, 15);
  const topRw = uniq(byRating(rws.filter(d => d.r >= 4))).slice(0, 15);
  const worst = uniq(rated.slice().sort((a, b) => a.r - b.r || a.d.localeCompare(b.d))).filter(d => d.r <= 2).slice(0, 8);
  const cinema = v.filter(d => d.c);
  const fotm = MON.map((_, i) => byRating(firsts.filter(d => d.r != null && +d.d.slice(5, 7) === i + 1))[0]).filter(Boolean);
  const byRel = films.slice().sort((a, b) => F[a].y - F[b].y);
  const decs = [...new Set(v.map(d => Math.floor(F[d.m].y / 10) * 10))].sort();
  const repeat = films.filter(m => v.filter(d => d.m === m).length > 1)
    .sort((a, b) => v.filter(d => d.m === b).length - v.filter(d => d.m === a).length);

  const gc = {}; v.forEach(d => (F[d.m].g || []).forEach(g => gc[g] = (gc[g] || 0) + 1));
  const topGenres = Object.entries(gc).sort((a, b) => b[1] - a[1]).slice(0, 10);
  // Franchises
  const fr = Object.entries(S.franchises).map(([n, ids]) => [n, v.filter(d => ids.includes(d.m)).length]).filter(e => e[1] > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);

  // In memoriam: people from diary films who died this year
  const seenN = p => new Set([...(ACT[p] || []), ...(DIR[p] || [])]).size;
  const dead = Object.keys(P).filter(p => P[p].x?.died?.startsWith(year) && (ACT[p] || DIR[p]))
    .sort((a, b) => seenN(b) - seenN(a) || P[b].x.died.localeCompare(P[a].x.died));
  const deadCard = p => personCard(p, `Died ${fmtDate(P[p].x.died)}${P[p].x.age != null ? `, aged ${P[p].x.age}` : ""} · ${seenN(p)} films seen`);

  const nav = `<div class="filters">${ys.slice().reverse().map(y => y === year ? `<b>${y}</b>` : `<a href="#/review/${y}">${y}</a>`).join("")}</div>`;
  if (!v.length) return `<h1>${esc(year)} in review</h1>${nav}<p class="muted">No diary entries this year.</p>`;

  return `<section class="hero review-hero">
      <div class="hero-text"><span class="eyebrow">Year in review${isCur ? ` · so far, up to ${fmtDate(lastDay)}` : ""}</span>
      <h1 class="display">${esc(year)} in review</h1>
      <p>${v.length} viewings of ${films.length} different films${pv.length ? ` (${delta(v.length - pv.length)} on ${prevY})` : ""}, with an average rating of ${r2(yAvg)}${pAvg != null && yAvg != null ? ` (${delta(yAvg - pAvg, x => x.toFixed(2))})` : ""}.
      ${topNew[0] ? `Best new discovery: ${filmLink(topNew[0].m)}.` : ""}</p></div>
      <div class="tiles hero-tiles">
        ${tile(v.length, "Diary entries", "🎬")}
        ${tile(firsts.length, "First watches", "✨")}
        ${tile(rws.length, `Rewatches (${pct(rws.length, v.length)})`, "🔁")}
        ${tile(rs.filter(r => r === 5).length, "Five-star ratings", "🏆")}
        ${tile(fmtHours(hoursOf(v)), `Time watching (${(hoursOf(v) / 24).toFixed(1)} days)`, "⏱️")}
        ${tile(newDirs.size, "Directors new to the diary", "🎥")}
        ${tile(nActors.toLocaleString(), "Different actors", "🎭")}
        ${tile(`${busiest[1]}`, `Busiest day: ${fmtDate(busiest[0])}`, "📅")}
        ${tile(best, `Longest streak (days in a row)${best > 1 ? `, to ${fmtDate(bestEnd)}` : ""}`, "🔥")}
        ${tile(`${MON[topM]}`, `Busiest month (${byMonth[topM]} films)`, "🗓️")}
        ${cinema.length ? tile(cinema.length, "Cinema trips", "🎟️") : ""}
      </div></section>
    ${nav}
    ${topNew.length ? `<h2 class="section">Best new discoveries</h2>${shelf(topNew, d => fmtDate(d.d))}` : ""}
    ${topRw.length ? `<h2 class="section">Favourite rewatches</h2>${shelf(topRw, d => fmtDate(d.d))}` : ""}
    ${fotm.length ? `<h2 class="section">Film of the month <small class="muted">highest-rated first watch</small></h2>${shelf(fotm, d => MONTHS[+d.d.slice(5, 7) - 1])}` : ""}
    ${cinema.length ? `<h2 class="section">At the cinema <a class="more-link" href="#/cinema">All cinema films →</a></h2>${shelf(cinema, d => "🎟️ " + fmtDate(d.d))}` : ""}
    <h2 class="section">Calendar</h2>${calendar(year)}
    <div class="cols">
      <div class="panel"><h2>Films per month</h2>${bars(MON, byMonth)}</div>
      <div class="panel"><h2>Ratings given</h2>${bars(RATINGS, RATINGS.map(r => rs.filter(x => x === r).length), starLabel)}</div>
    </div>
    <div class="cols">
      <div class="panel"><h2>Most-seen actors</h2>${peopleList(topA)}</div>
      <div class="panel"><h2>Most-seen directors</h2>${peopleList(topD)}</div>
    </div>
    <div class="cols">
      <div class="panel"><h2>Release decades</h2>${bars(decs, decs.map(dc => v.filter(d => Math.floor(F[d.m].y / 10) * 10 === dc).length), d => `${String(d).slice(2)}s`)}
        <p class="note">Oldest: ${filmLink(byRel[0])} &nbsp; Newest: ${filmLink(byRel[byRel.length - 1])}</p></div>
      <div class="panel"><h2>Top genres</h2>${rankList(topGenres.map(([g, n]) => ({ name: `<a href="#/stats/genres/${encodeURIComponent(g)}">${esc(g)}</a>`, val: n, sub: `avg rating ${r2(avg(v.filter(d => d.r != null && (F[d.m].g || []).includes(g)).map(d => d.r)))}` })))}</div>
    </div>
    <div class="cols">
      <div class="panel"><h2>Franchises</h2>${rankList(fr.map(([n, c]) => ({ thumb: filmThumb(S.franchises[n][0]), name: `<a href="#/franchise/${fran(n)}">${esc(n)}</a>`, val: c, sub: `${c} viewing${c > 1 ? "s" : ""} this year` })), "No franchise films this year.")}</div>
    </div>
    ${repeat.length ? `<div class="panel" style="margin-top:20px"><h2>Watched more than once this year</h2>${rankList(repeat.slice(0, 10).map(m => filmRow(m, v.filter(d => d.m === m).length + "×", "")))}</div>` : ""}
    ${worst.length ? `<h2 class="section">Lowest rated</h2>${shelf(worst, d => fmtDate(d.d))}` : ""}
    ${dead.length ? `<div class="panel memoriam"><h2>In memoriam ${esc(year)} <a class="more-link" href="#/deceased">All →</a></h2>
      <p class="muted">${dead.length} people from films in the diary died in ${esc(year)}.</p>
      <div class="pgrid wide">${dead.slice(0, 18).map(deadCard).join("")}</div>
      ${dead.length > 18 ? `<details><summary class="more">Show all ${dead.length}</summary><div class="pgrid wide">${dead.slice(18).map(deadCard).join("")}</div></details>` : ""}</div>` : ""}`;
};
