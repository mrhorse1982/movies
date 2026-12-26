"use strict";
// Unpacks data/core.json and data/more.json (written by split_data.py) into the shape of data/site.json.
const addGaps = nums => { let n = 0; return nums.map(d => n += d); };
function fillColumns(records, cols, set) {
  for (const [key, col] of Object.entries(cols)) {
    if (Array.isArray(col)) col.forEach((v, i) => set(records[i], key, v));
    else addGaps(col.at).forEach((i, k) => set(records[i], key, col.v[k]));
  }
}
const plainSet = (rec, key, v) => { rec[key] = v; };

function unpackCore({ stamp, films, people, diary, ...rest }) {
  const table = (ids, letter) => Object.fromEntries(addGaps(ids).map(n => [letter + String(n).padStart(6, "0"), {}]));
  const S = { ...rest, films: table(films.id, "M"), people: table(people.id, "P"), diary: diary.d.map(() => ({})) };
  const fids = Object.keys(S.films), pids = Object.keys(S.people);
  const person = p => typeof p === "number" ? pids[p] : p;
  fillColumns(Object.values(S.people), people.cols, plainSet);
  fillColumns(Object.values(S.films), films.cols, (f, key, v) => { f[key] = key === "dir" ? v.map(person) : key === "cast" ? v.map(p => [person(p), ""]) : v; });
  fillColumns(S.diary, diary, (d, key, v) => { d[key] = key === "m" && typeof v === "number" ? fids[v] : v; });
  Object.values(S.films).forEach(f => { f.v = []; });
  S.diary.forEach((d, i) => S.films[d.m]?.v.push(i));
  return S;
}

function addMore(S, more) {
  fillColumns(Object.values(S.films), more.films, (f, key, v) => { if (key === "roles") v.forEach((r, i) => { f.cast[i][1] = r; }); else f[key] = v; });
  fillColumns(Object.values(S.people), more.people, (p, key, v) => { if (key === "src") p.x.src = v; else p[key] = v; });
  fillColumns(S.diary, more.diary, plainSet);
}
