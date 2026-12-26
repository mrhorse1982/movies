"use strict";
// Cinema page (#/cinema). Films carry "cin" when seen at the cinema; only trips since the diary
// began have a date (diary entries with "c"), so everything else is grouped by release year.
function cinemaStub(d) {
  const f = F[d.m];
  return `<a class="stub" href="#/film/${d.m}">${f.img ? `<img loading="lazy" alt="" src="${isrc(f.img, "w185")}">` : ""}
    <span class="stub-main"><small>Admit one</small><b>${esc(f.t)}</b>${stars(d.r)}</span>
    <span class="stub-date"><b>${+d.d.slice(8)}</b>${MON[d.d.slice(5, 7) - 1]}<br>${d.d.slice(0, 4)}</span></a>`;
}
// My collection (#/tickets): photos of Carl's actual tickets (data/tickets.json). Linked from the cinema page.
function ticketPhoto(t) {
  const f = F[t.m] || { t: t.t }, trip = DIARY.find(d => d.m === t.m && d.c && d.d === t.d);
  const r = trip ? trip.r : t.m ? FILMSTATS[t.m].avg : null;
  return `<figure class="tk"><a href="${esc(t.img)}" target="_blank" title="Open full size"><img loading="lazy" alt="My ticket for ${esc(f.t)}" src="${esc(t.img)}"></a>
    <figcaption><span><b>${t.m ? `<a href="#/film/${t.m}">${esc(f.t)}</a>` : esc(f.t)}</b>${[fmtDate(t.d), esc(t.cinema || "")].filter(Boolean).join(" · ")}</span>${r != null ? stars(Math.round(r * 2) / 2) : ""}</figcaption></figure>`;
}
pages.tickets = function () {
  const tickets = (S.tickets || []).filter(t => t.img).sort((a, b) => b.d.localeCompare(a.d));
  const cinemas = new Set(tickets.map(t => t.cinema).filter(Boolean)).size;
  return `<h1>My collection</h1>
    <p class="muted">${plural(tickets.length, "cinema ticket")} from ${plural(cinemas, "cinema")}, newest first.</p>
    <div class="tks">${tickets.map(ticketPhoto).join("")}</div>`;
};
pages.cinema = function () {
  const score = id => FILMSTATS[id].avg;
  const films = Object.keys(F).filter(id => F[id].cin)
    .sort((a, b) => (score(b) ?? -1) - (score(a) ?? -1) || F[b].y - F[a].y || F[a].t.localeCompare(F[b].t));
  const tickets = S.tickets || [];
  // A ticket can also date a trip from before the diary
  const logged = DIARY.filter(d => d.c), inDiary = new Set(logged.map(d => d.m));
  const trips = [...logged, ...tickets.filter(t => t.m && !inDiary.has(t.m)).map(t => ({ m: t.m, d: t.d, r: score(t.m) == null ? null : Math.round(score(t.m) * 2) / 2 }))]
    .sort((a, b) => b.d.localeCompare(a.d));
  const rated = films.filter(id => score(id) != null);
  const byYear = {}; films.forEach(id => (byYear[F[id].y] ||= []).push(id));
  const years = Object.keys(byYear).sort().reverse(), most = Math.max(...years.map(y => byYear[y].length));
  const top = years.find(y => byYear[y].length === most);
  const hours = films.reduce((t, id) => t + (F[id].rt || 0), 0) / 60;
  const people = pick => {
    const c = {}; films.forEach(id => new Set(pick(F[id])).forEach(p => { if (P[p]) c[p] = (c[p] || 0) + 1; }));
    return rankList(Object.entries(c).sort((a, b) => b[1] - a[1] || P[a[0]].n.localeCompare(P[b[0]].n)).slice(0, 10)
      .map(([p, n]) => personRow(p, n, plural(n, "film") + " on the big screen")));
  };
  const tripYears = [...new Set(trips.map(d => d.d.slice(0, 4)))];
  const stubs = ys => ys.map(y => { const t = trips.filter(d => d.d.startsWith(y));
    return `<h3 class="stub-year">${y} <small class="muted">${plural(t.length, "trip")}</small></h3><div class="stubs">${t.map(cinemaStub).join("")}</div>`; }).join("");

  return `<section class="hero"><div class="hero-text"><span class="eyebrow">On the big screen</span>
      <h1 class="display">At the cinema</h1>
      <p>${plural(films.length, "film")} from the diary seen at the cinema, including ${plural(trips.length, "dated trip")}.</p>
      ${tickets.length ? `<a class="btn review-btn" href="#/tickets">🎟️ My collection: ${plural(tickets.length, "ticket")} →</a>` : ""}</div>
      <div class="tiles hero-tiles">
        ${tile(films.length, "Films seen at the cinema", "🎟️")}
        ${tile(r2(avg(rated.map(score))), "Average diary rating", "⭐")}
        ${tile(Math.round(hours).toLocaleString(), "Hours of film", "⏱️")}
        ${tile(top, `Top release year (${plural(most, "film")})`, "🏆")}
      </div></section>
    <h2 class="section">Your best-rated</h2><div class="shelf">${rated.slice(0, 20).map(id => poster(id)).join("")}</div>
    <h2 class="section">Trips by date</h2>${stubs(tripYears.slice(0, 3))}
    ${tripYears.length > 3 ? `<details class="stub-more"><summary>Earlier trips</summary>${stubs(tripYears.slice(3))}</details>` : ""}
    <h2 class="section">Every film by release year</h2>
    <p class="note">Most films from before the diary have no cinema date, so they are grouped by when they came out. Tap a year to see them.</p>
    <div class="panel cin-years">${years.map(y => `<details><summary><span>${esc(y)}</span><i><u style="width:${byYear[y].length / most * 100}%"></u></i><b>${byYear[y].length}</b></summary>
      <div class="cin-grid">${byYear[y].map(id => poster(id)).join("")}</div></details>`).join("")}</div>
    <div class="cols">${panel("Actors you've seen most", people(f => f.cast.map(c => c[0])))}${panel("Directors you've seen most", people(f => f.dir))}</div>`;
};
