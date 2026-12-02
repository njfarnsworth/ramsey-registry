# Extremal Numbers (working title)

A static site (no build step) for tracking exact values, bounds and record histories of quantities in extremal combinatorics: Hales–Jewett, Ramsey, van der Waerden, Turán numbers and so on.

## Current state: blank slate

`data/` contains no content: `index.json` lists zero families and `sources.json` is empty. The site renders an empty home page. Nothing here has been checked as real data.

`seed/` holds an **optional, unreviewed** starting family (Hales–Jewett numbers, with sources and confidence levels). It is not loaded by the site. To try it:

```
cp seed/sources.json data/sources.json
cp seed/hales-jewett.json data/
cp seed/index.json data/index.json
```

Items marked `secondhand` in the seed (the 3^36+732 bound for HJ(3,3), the Conlon bound, the Shelah 2026 announcement) and the Hindman–Tressler year are unverified, and several entries rest on arXiv preprints.

## Rename the site

Edit `title`, `tagline` and `footer` in `site.json`. Also rename the repo if you like; nothing else depends on the name.

## Layout

- `site.json`: title, tagline, footer, and the confidence levels (`proved`, `published`, `preprint`, `secondhand`).
- `data/sources.json`: shared citations, key → `{short, cite, url?}`.
- `data/index.json`: `{"families": [{"file": "name.json"}]}`.
- `data/<family>.json`:

```json
{
  "id": "ramsey",
  "title": "Ramsey numbers",
  "description": "…",
  "params": ["s", "t"],
  "grid": { "rowParam": "s", "rows": [3, 4], "colParam": "t", "cols": [3, 4, 5] },
  "entries": [
    { "id": "R(3,3)", "params": { "s": 3, "t": 3 }, "status": "exact",
      "lower": { "value": "6", "by": "…", "year": 1955, "src": "key", "level": "published", "method": "…" },
      "upper": { "value": "6", "by": "…", "year": 1955, "src": "key", "level": "published" },
      "history": [{ "side": "lower", "value": "6", "by": "…", "year": 1955, "src": "key" }],
      "notes": "" }
  ],
  "general": [{ "id": "…", "statement": "…", "by": "…", "src": "key", "level": "published" }],
  "tables": [{ "title": "…", "desc": "…", "columns": ["a", "b"], "rows": [["1", "[[key]]"]] }]
}
```

`grid`, `general`, `tables` and `history` are optional. Text supports `^n` and `^{...}` superscripts, and `>=` / `<=` render as ≥ / ≤. A table cell may contain `[[sourceKey]]` to show a source link.

Run `python3 validate.py data` before committing. CI runs it on `data/` and `seed/`.

## Publish on GitHub Pages

Push to `main`, then Settings → Pages → Deploy from a branch → `main` / root. A project repo is served at `https://<user>.github.io/<repo>/` alongside your personal page.

## Preview locally

```
python3 -m http.server
```

then open http://localhost:8000. Opening `index.html` directly will not work because the page fetches its data files.
