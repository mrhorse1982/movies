#!/usr/bin/env python3
"""Pack data/site.json into the two smaller files the browser loads (unpacked again by data.js).

core.json: enough to draw almost every page, so the site opens quickly.
more.json: roles, most people's photos, Letterboxd links and source notes, fetched once the first page is showing.

build.py calls this. To repack without the workbook: python3 split_data.py

A list of records is stored by column. A field every record has is a plain list; any other field is
[gaps between record numbers, values]. New fields added in build.py are therefore carried over automatically.
"""
import collections, hashlib, json, os

PHOTO_FILMS = 10  # people with at least this many films have their photo in core.json ...
PHOTO_DEATHS = 12  # ... as do the latest deaths, because the home page shows both groups


def gaps(nums):
    return [n - (nums[i - 1] if i else 0) for i, n in enumerate(nums)]


def columns(records):
    out = {}
    for key in dict.fromkeys(k for r in records for k in r):
        at = [i for i, r in enumerate(records) if key in r]
        vals = [records[i][key] for i in at]
        out[key] = vals if len(at) == len(records) else {"at": gaps(at), "v": vals}
    return out


def write_split(site, folder):
    films, people = site["films"], site["people"]
    fpos = {k: i for i, k in enumerate(films)}
    ppos = {k: i for i, k in enumerate(people)}
    who = lambda pid: ppos.get(pid, pid)  # a person without a page keeps their ID

    credits = collections.Counter(p for f in films.values() for p in {c[0] for c in f["cast"]} | set(f["dir"]))
    latest = sorted((p for p in people if people[p].get("x", {}).get("died")), key=lambda p: people[p]["x"]["died"])[-PHOTO_DEATHS:]
    early = {p for p in people if credits[p] >= PHOTO_FILMS} | set(latest)

    cf, mf, cp, mp, cd, md = [], [], [], [], [], []
    for f in films.values():
        a = {k: v for k, v in f.items() if k not in ("v", "lb")}  # "v" is worked out again from the diary
        a["dir"] = [who(p) for p in f["dir"]]
        a["cast"] = [who(c[0]) for c in f["cast"]]
        cf.append(a)
        mf.append({"roles": [c[1] for c in f["cast"]], **({"lb": f["lb"]} if "lb" in f else {})})
    for pid, p in people.items():
        a, b = dict(p), {}
        if "img" in a and pid not in early:
            b["img"] = a.pop("img")
        if "src" in a.get("x", {}):
            a["x"] = {k: v for k, v in a["x"].items() if k != "src"}
            b["src"] = p["x"]["src"]
        cp.append(a); mp.append(b)
    for e in site["diary"]:
        a = {k: v for k, v in e.items() if k != "u"}
        a["m"] = fpos.get(e["m"], e["m"])
        cd.append(a); md.append({"u": e["u"]})

    ids = lambda table: gaps([int(k[1:]) for k in table])
    core = {**{k: v for k, v in site.items() if k not in ("films", "people", "diary")},
            "films": {"id": ids(films), "cols": columns(cf)}, "people": {"id": ids(people), "cols": columns(cp)},
            "diary": columns(cd)}
    more = {"films": columns(mf), "people": columns(mp), "diary": columns(md)}
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    # The two files only fit together when they come from the same build
    stamp = hashlib.sha1((dump(core) + dump(more)).encode()).hexdigest()[:12]
    for name, part in (("core", core), ("more", more)):
        with open(os.path.join(folder, name + ".json"), "w", encoding="utf-8") as fh:
            fh.write(dump({"stamp": stamp, **part}))


if __name__ == "__main__":
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
    write_split(json.load(open(os.path.join(here, "site.json"), encoding="utf-8")), here)
