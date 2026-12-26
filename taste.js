"use strict";
// Taste over time: #/taste. How ratings, film decades and genres have changed, one point per diary year.
// Everything is worked out in the browser from the diary.
const TASTE_MIN = 20; // a year needs this many viewings before it gets a point, so early January isn't misleading
const TASTE_GENRES = 6;
const TASTE_DECADES = ["Before 1980", "1980s", "1990s", "2000s", "2010s", "2020s"];
const tasteDecade = f => Math.max(0, Math.min(TASTE_DECADES.length - 1, Math.floor((f.y - 1970) / 10)));

function tasteYears() {
  return Object.keys(YEARCOUNT).sort().filter(y => YEARCOUNT[y] >= TASTE_MIN).map(y => {
    const v = DIARY.filter(d => d.d.startsWith(y)), rated = v.filter(d => d.r != null);
    const mean = list => avg(list.map(d => d.r));
    const decades = TASTE_DECADES.map((_, i) => v.filter(d => tasteDecade(F[d.m]) === i).length / v.length);
    return { y, n: v.length, all: mean(rated), first: mean(rated.filter(d => !d.rw)), again: mean(rated.filter(d => d.rw)),
      rewatched: v.filter(d => d.rw).length / v.length, decades,
      genre: g => v.filter(d => (F[d.m].g || []).includes(g)).length / v.length };
  });
}
const tastePct = x => x > 0 && x < 0.005 ? "<1%" : Math.round(x * 100) + "%";

// One sentence on what changed between the first and latest year.
function tasteSummary(a, b) {
  const marks = b.all - a.all, again = b.rewatched - a.rewatched;
  const one = marks <= -0.1 ? "You’ve become a tougher marker" : marks >= 0.1 ? "You’ve become a more generous marker" : "Your marks have held steady";
  const two = again <= -0.1 ? "you rewatch far less than you used to" : again >= 0.1 ? "you rewatch far more than you used to" : "you rewatch about as much as you used to";
  return `${one}, and ${two}. Your average was ${r2(a.all)} in ${a.y} and ${r2(b.all)} in ${b.y}, while rewatches went from ${tastePct(a.rewatched)} to ${tastePct(b.rewatched)} of your viewings.`;
}

function tasteRatings(ys) {
  const W = 330, H = 176, L = 48, R = 42, T = 16, B = 28;
  const series = [["again", "Rewatches"], ["first", "First watches"]];
  const vals = ys.flatMap(y => series.map(([k]) => y[k])).filter(v => v != null);
  const lo = Math.floor(Math.min(...vals) * 2) / 2, hi = Math.max(lo + 0.5, Math.ceil(Math.max(...vals) * 2) / 2);
  const step = (W - L - R) / Math.max(1, ys.length - 1), X = i => L + i * step, Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const ticks = []; for (let t = lo; t <= hi; t += 0.5) ticks.push(t);
  const lines = series.map(([k]) => {
    const pts = ys.map((y, i) => [i, y[k]]).filter(p => p[1] != null), [a, z] = [pts[0], pts[pts.length - 1]];
    if (!a) return "";
    return `<g class="ta-${k}"><polyline points="${pts.map(([i, v]) => `${X(i)},${Y(v)}`).join(" ")}"/>
      ${[a, z].map(([i, v]) => `<circle cx="${X(i)}" cy="${Y(v)}" r="5"/>`).join("")}
      ${a !== z ? `<text class="ta-val" x="${X(a[0])}" y="${Y(a[1]) - 10}" text-anchor="middle">${r2(a[1])}</text>` : ""}
      <text class="ta-val" x="${X(z[0]) + 9}" y="${Y(z[1]) + 4}">${r2(z[1])}</text></g>`;
  }).join("");
  return `<div class="ta-key"><span><i class="ta-again"></i>Rewatches</span><span><i class="ta-first"></i>First watches</span></div>
    <svg class="ta-chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="Average rating per year">
      ${ticks.map(t => `<line class="ta-grid" x1="${L - 18}" x2="${W - R + 6}" y1="${Y(t)}" y2="${Y(t)}"/><text x="0" y="${Y(t) + 4}">${t}★</text>`).join("")}
      ${lines}
      ${ys.map((y, i) => `<g class="ta-hit" data-ta="r" data-y="${i}" tabindex="0" role="button" aria-label="${esc(tasteRatingNote(y, true))}">
        <rect x="${X(i) - step / 2}" y="0" width="${step}" height="${H}"/><line x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${H - B}"/>
        <text x="${X(i)}" y="${H - 6}" text-anchor="middle">’${y.y.slice(2)}</text></g>`).join("")}
    </svg>`;
}
const tasteRatingNote = (y, plain) => {
  const s = `${y.y}: average ${r2(y.all)}, first watches ${r2(y.first)}, rewatches ${r2(y.again)}`;
  return plain ? s : `<b>${y.y}</b> · average ${r2(y.all)} · first watches ${r2(y.first)} · rewatches ${r2(y.again)}`;
};

function tasteDecades(ys) {
  return `<div class="ta-key">${TASTE_DECADES.map((d, i) => `<span><i class="ta-d${i}"></i>${d}</span>`).join("")}</div>
    ${ys.map((y, i) => `<div class="ta-row" data-ta="d" data-y="${i}" tabindex="0" role="button" aria-label="${esc(tasteDecadeNote(y, true))}"><span>${y.y}</span>
      <div>${y.decades.map((s, j) => s ? `<b class="ta-d${j}" style="flex-grow:${s}">${s >= 0.12 ? tastePct(s) : ""}</b>` : "").join("")}</div></div>`).join("")}`;
}
const tasteDecadeNote = (y, plain) => {
  const parts = TASTE_DECADES.map((d, i) => `${d} ${tastePct(y.decades[i])}`);
  return plain ? `${y.y}: ${parts.join(", ")}` : `<b>${y.y}</b> · ${parts.join(" · ")}`;
};

function tasteGenres(ys, gs) {
  const W = 150, H = 66, R = 42, top = Math.max(...gs.flatMap(g => ys.map(y => y.genre(g))));
  const X = i => 5 + i * (W - R - 5) / Math.max(1, ys.length - 1), Y = v => H - 18 - v / top * (H - 28);
  return `<div class="ta-genres">${gs.map(g => {
    const v = ys.map(y => y.genre(g)), z = v.length - 1;
    return `<a href="#/stats/genres/${encodeURIComponent(g)}"><b>${esc(g)}</b>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(g)}: ${tastePct(v[0])} of viewings in ${ys[0].y}, ${tastePct(v[z])} in ${ys[z].y}">
        <line class="ta-grid" x1="0" x2="${W - R + 6}" y1="${H - 18}" y2="${H - 18}"/>
        <g class="ta-first"><polyline points="${v.map((s, i) => `${X(i)},${Y(s)}`).join(" ")}"/><circle cx="${X(z)}" cy="${Y(v[z])}" r="5"/></g>
        <text x="0" y="${H - 3}">${tastePct(v[0])}</text><text class="ta-val" x="${X(z) + 9}" y="${Y(v[z]) + 4}">${tastePct(v[z])}</text>
      </svg></a>`;
  }).join("")}</div>`;
}

pages.taste = function () {
  const ys = tasteYears();
  if (ys.length < 2) return `<h1>Your taste over time</h1><p class="muted">This needs at least two years of viewings.</p>`;
  const a = ys[0], b = ys[ys.length - 1];
  const count = {}; DIARY.forEach(d => (F[d.m].g || []).forEach(g => count[g] = (count[g] || 0) + 1));
  const all = Object.keys(count).sort((x, y) => count[y] - count[x]), gs = all.slice(0, TASTE_GENRES);
  const numbers = cols => `<details class="ta-table"><summary>Show all the numbers</summary>${table([{ t: "Year", v: r => r.y, h: r => `<a href="#/review/${r.y}">${r.y}</a>` }, ...cols], ys, { sort: 0, desc: 1 })}</details>`;
  const share = (t, f) => ({ t, n: 1, v: f, h: r => tastePct(f(r)) }), mark = (t, k) => ({ t, n: 1, v: r => r[k], h: r => r2(r[k]) });
  return `<h1>Your taste over time</h1><p class="ta-sum">${tasteSummary(a, b)}</p>
    <div class="cols ta-cols">
      <div class="panel"><h2>Your ratings</h2><p class="muted small">Average stars each year. Tap a year for its numbers.</p>
        ${tasteRatings(ys)}<p class="ta-note" id="ta-r" aria-live="polite">${tasteRatingNote(b)}</p>
        ${numbers([mark("Average", "all"), mark("First watches", "first"), mark("Rewatches", "again"), share("Rewatched", r => r.rewatched)])}</div>
      <div class="panel"><h2>When your films were made</h2><p class="muted small">Share of each year’s viewings. Tap a year for its numbers.</p>
        ${tasteDecades(ys)}<p class="ta-note" id="ta-d" aria-live="polite">${tasteDecadeNote(b)}</p>
        ${numbers(TASTE_DECADES.map((d, i) => share(d, r => r.decades[i])))}</div>
    </div>
    <div class="panel ta-gpanel"><h2>Your genres</h2><p class="muted small">Share of viewings, ${a.y} to ${b.y}. A film can have more than one genre. Tap a genre for its films.</p>
      ${tasteGenres(ys, gs)}${numbers(all.map(g => share(g, r => r.genre(g))))}</div>`;
};

// Tapping, hovering or focusing a year shows its numbers under the chart.
function tastePick(e) {
  const el = e.target.closest?.("[data-ta]"); if (!el || el.classList.contains("on")) return;
  if (e.type === "keydown") { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); }
  const kind = el.dataset.ta, y = tasteYears()[+el.dataset.y];
  document.querySelectorAll(`[data-ta="${kind}"]`).forEach(x => x.classList.toggle("on", x === el));
  $(`#ta-${kind}`).innerHTML = kind === "r" ? tasteRatingNote(y) : tasteDecadeNote(y);
}
["click", "pointerover", "focusin", "keydown"].forEach(t => document.addEventListener(t, tastePick));
