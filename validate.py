#!/usr/bin/env python3
"""Validate a data directory (default: data/). Usage: python3 validate.py [dir]

Expects <dir>/sources.json, <dir>/index.json and the family files it lists.
Exit code 1 on any problem.
"""
import json, math, re, sys, os

root = sys.argv[1] if len(sys.argv) > 1 else "data"
site = json.load(open("site.json", encoding="utf-8"))
levels = site.get("levels", {})
errs = []

def load(name):
    return json.load(open(os.path.join(root, name), encoding="utf-8"))

srcs = load("sources.json")
index = load("index.json")
ids = set()

def chk_src(where, key):
    if key not in srcs:
        errs.append(f"{where}: unknown source key '{key}'")

def lg(b):
    if not b: return None
    if b.get("num") is not None: return math.log10(b["num"])
    return b.get("log10")

for item in index.get("families", []):
    f = load(item["file"])
    fid = f.get("id")
    if not fid or fid in ids: errs.append(f"{item['file']}: missing or duplicate family id")
    ids.add(fid)
    for k in ("title", "entries"):
        if k not in f: errs.append(f"{fid}: missing '{k}'")
    for e in f.get("entries", []):
        i = f"{fid}/{e.get('id', '?')}"
        if e.get("status") not in ("exact", "bounds"):
            errs.append(f"{i}: status must be 'exact' or 'bounds'")
        for side in ("lower", "upper"):
            b = e.get(side)
            if b:
                chk_src(f"{i}.{side}", b.get("src"))
                if b.get("level") not in levels:
                    errs.append(f"{i}.{side}: level '{b.get('level')}' not in site.json levels")
            hs = [h for h in e.get("history", []) if h.get("side") == side]
            for h in hs: chk_src(f"{i}.history", h.get("src"))
            if hs and b and hs[-1]["value"] != b["value"]:
                errs.append(f"{i}: last {side} history item ({hs[-1]['value']}) != current {side} ({b['value']})")
        lo, up = lg(e.get("lower")), lg(e.get("upper"))
        if lo is not None and up is not None and lo > up + 1e-9:
            errs.append(f"{i}: lower bound exceeds upper bound")
    g = f.get("grid")
    if g:
        for k in ("rowParam", "rows", "colParam", "cols"):
            if k not in g: errs.append(f"{fid}.grid: missing '{k}'")
    for x in f.get("general", []):
        chk_src(f"{fid}/general '{x.get('id')}'", x.get("src"))
    for t in f.get("tables", []):
        w = len(t.get("columns", []))
        for r in t.get("rows", []):
            if len(r) != w:
                errs.append(f"{fid}/table '{t.get('title')}': row has {len(r)} cells, expected {w}")
            for c in r:
                for k in re.findall(r"\[\[([\w-]+)\]\]", c): chk_src(f"{fid}/table '{t.get('title')}'", k)
        for k in re.findall(r"\[\[([\w-]+)\]\]", t.get("desc", "")): chk_src(f"{fid}/table desc", k)

if errs:
    print("\n".join("ERROR: " + x for x in errs)); sys.exit(1)
print(f"{root}: OK ({len(ids)} families, {len(srcs)} sources)")
