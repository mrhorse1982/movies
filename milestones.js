"use strict";
// Milestones: #/milestones/<viewings|first|films|rewatches>. Everything is worked out in the browser from site.json.
// The diary is in the order the films were logged, so the Nth entry is the Nth viewing.
const ordinal = n => { const t = n % 100, u = n % 10; return n.toLocaleString() + (t > 10 && t < 14 ? "th" : u === 1 ? "st" : u === 2 ? "nd" : u === 3 ? "rd" : "th"); };
const MILESTONE_KINDS = {
  viewings: { tab: "All viewings", one: "viewing", many: "viewings", list: () => DIARY },
  first: { tab: "✨ First-time watches", one: "first-time watch", many: "first-time watches", list: () => DIARY.filter(d => !d.rw) },
  films: { tab: "Different films", one: "different film", many: "different films", list: () => { const s = new Set(); return DIARY.filter(d => !s.has(d.m) && s.add(d.m)); } },
  rewatches: { tab: "🔁 Rewatches", one: "rewatch", many: "rewatches", list: () => DIARY.filter(d => d.rw) },
};
// How far a list is from its next multiple of `step`, and when it gets there at the pace of the last 365 days.
function milestoneProgress(list, step) {
  const now = new Date(), today = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const n = list.length, next = (Math.floor(n / step) + 1) * step, left = next - n;
  const lastYear = list.filter(d => { const ago = days(d.d, today); return ago >= 0 && ago < 365; }).length;
  const eta = lastYear ? new Date(Date.parse(today) + left / lastYear * 365 * 864e5) : null;
  return { n, next, left, done: (n - (next - step)) / step, lastYear, eta: eta && `${MONTHS[eta.getUTCMonth()]} ${eta.getUTCFullYear()}` };
}
// Pill for a diary entry that was a round-number viewing (every 100th).
const milestonePill = i => (i + 1) % 100 ? "" : `<a class="pill ms" href="#/milestones">🏁 ${ordinal(i + 1)} viewing</a>`;

pages.milestones = function (kind) {
  if (!Object.hasOwn(MILESTONE_KINDS, kind || "")) kind = "viewings";
  const K = MILESTONE_KINDS[kind], list = K.list();
  const big = milestoneProgress(list, 1000), small = milestoneProgress(list, 100);
  const at = n => ({ n, e: list[n - 1] });
  const every = step => Array.from({ length: Math.floor(list.length / step) }, (_, i) => at((i + 1) * step));
  const note = m => `<b>${ordinal(m.n)}</b> · ${fmtDate(m.e.d)}`;
  const card = m => poster(m.e.m, { r: m.e.r, note: note(m) });

  // Days taken for each block of 100 or 500, counted from the entry that closed the block before.
  const blocks = step => every(step).map(m => ({ ...m, from: m.n - step + 1, took: days(list[Math.max(0, m.n - step - 1)].d, m.e.d) }));
  const hundreds = blocks(100), halves = blocks(500);
  const quick = hundreds.slice().sort((a, b) => a.took - b.took)[0], slow = hundreds.slice().sort((a, b) => b.took - a.took)[0];
  const range = b => `${b.from.toLocaleString()} to ${b.n.toLocaleString()}`;

  const bigCard = m => { const f = F[m.e.m]; return `<div class="ms-card">${poster(m.e.m, { r: m.e.r })}
      <div><span class="ms-num">${ordinal(m.n)}</span><b>${filmLink(m.e.m)}</b>
      <small>${fmtDate(m.e.d)}${m.e.rw ? " · rewatch" : ""}</small>
      ${f.dir.length ? `<small>Directed by ${f.dir.map(personLink).join(", ")}</small>` : ""}</div></div>`; };

  return `<section class="hero ms-hero"><div class="hero-text"><h1 class="eyebrow">Milestones · ${K.many}</h1>
      <div class="display">${big.left.toLocaleString()} to go until ${big.next.toLocaleString()}</div>
      <p>You've logged ${big.n.toLocaleString()} ${K.many}.${big.eta ? ` You added ${big.lastYear.toLocaleString()} in the past year, and at that pace you'll reach ${big.next.toLocaleString()} around <b>${big.eta}</b>.` : ""}</p></div>
      <div class="ms-bar" role="progressbar" aria-label="Progress to ${big.next.toLocaleString()} ${K.many}" aria-valuemin="${big.next - 1000}" aria-valuemax="${big.next}" aria-valuenow="${big.n}"><div style="width:${big.done * 100}%"></div></div>
      <div class="ms-ends"><span>${(big.next - 1000).toLocaleString()}</span><span>${big.next.toLocaleString()}</span></div>
      <div class="tiles hero-tiles">
        ${tile(small.left, `Until your ${ordinal(small.next)} ${K.one}`, "🏁")}
        ${quick ? tile(`${quick.took} days`, `Fastest hundred: ${range(quick)}`, "⚡") : ""}
        ${slow ? tile(`${slow.took} days`, `Slowest hundred: ${range(slow)}`, "🐢") : ""}
      </div></section>
    <div class="filters">${Object.entries(MILESTONE_KINDS).map(([k, x]) => k === kind ? `<b>${x.tab}</b>` : `<a href="#/milestones/${k}">${x.tab}</a>`).join("")}</div>
    <h2 class="section">Every 1,000th</h2>
    <div class="ms-grid">${every(1000).map(bigCard).join("")}
      <div class="ms-card next"><div class="ms-blank">?</div><div><span class="ms-num">${ordinal(big.next)}</span><b>What will it be?</b><small>${big.left.toLocaleString()} to go</small></div></div></div>
    <h2 class="section">The first and every 500th</h2>
    <div class="shelf">${[at(1), ...every(500)].map(card).join("")}</div>
    ${halves.length > 1 ? `<div class="panel"><h2>Days taken for each 500</h2>${bars(halves.map(b => b.n), halves.map(b => b.took), n => n.toLocaleString())}</div>` : ""}
    <h2 class="section">Every 100th</h2>
    ${table([
      { t: "No.", n: 1, v: m => m.n, h: m => m.n.toLocaleString() },
      { t: "Film", v: m => F[m.e.m].t.toLowerCase(), h: m => filmLink(m.e.m) + (m.e.rw && kind !== "rewatches" ? '<span class="pill rw">🔁 rewatch</span>' : "") },
      { t: "Date", v: m => m.e.d, h: m => fmtDate(m.e.d) },
      { t: "Rating", n: 1, v: m => m.e.r, h: m => stars(m.e.r) },
      { t: "Days taken", n: 1, v: m => m.took, h: m => m.took },
    ], hundreds, { sort: 0, desc: 1 })}`;
};
