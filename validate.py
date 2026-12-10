#!/usr/bin/env python3

"""Validate Ramsey Registry data.

Usage:
    python3 validate.py
    python3 validate.py data
"""

import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data"

errors = []
warnings = []


# ---------- Reporting ----------

def error(message):
    errors.append(message)


def warn(message):
    warnings.append(message)


# ---------- JSON loading ----------

def unique_keys(pairs):
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key}")

        result[key] = value

    return result


def load_json(path):
    try:
        with path.open(encoding="utf-8") as file:
            return json.load(
                file,
                object_pairs_hook=unique_keys
            )

    except (OSError, ValueError) as exc:
        error(f"{path}: {exc}")
        return None


# ---------- Configuration ----------

site = load_json(ROOT / "site.json")
sources = load_json(DATA / "sources.json")
index = load_json(DATA / "index.json")

if not isinstance(site, dict):
    error("Invalid site.json")
    site = {}

if not isinstance(sources, dict):
    error("Invalid sources.json")
    sources = {}

if not isinstance(index, dict):
    error("Invalid index.json")
    index = {}

levels = site.get("levels", {})


# ---------- Source validation ----------

def check_source(where, key):
    if not key:
        warn(f"{where}: no source specified")

    elif key not in sources:
        error(f"{where}: unknown source '{key}'")


def check_record_source(where, record):
    # Non-bibliographic attributions may omit a source.
    # Explicit source keys must still resolve to real bibliography entries.
    if record.get("src") or record.get("attribution") not in (
        "elementary", "classical", "vdw"
    ):
        check_source(where, record.get("src"))


def check_inline_sources(where, text):
    if not isinstance(text, str):
        return

    for key in re.findall(r"\[\[([\w-]+)\]\]", text):
        check_source(where, key)


# ---------- Numerical utilities ----------

def integer(value):
    text = str(value).strip()

    if re.fullmatch(r"[0-9]+", text):
        return int(text)

    return None


def log_value(bound):
    if not isinstance(bound, dict):
        return None

    value = integer(bound.get("value"))

    if value is not None and value > 0:
        return math.log10(value)

    num = bound.get("num")

    if isinstance(num, (int, float)) and num > 0:
        return math.log10(num)

    log10 = bound.get("log10")

    if isinstance(log10, (int, float)):
        return log10

    return None


# ---------- Bound validation ----------

def check_bound(bound, where):

    if not isinstance(bound, dict):
        error(f"{where}: invalid bound structure")
        return

    value = bound.get("value")

    if value is None or value == "":
        error(f"{where}: missing value")

    number = integer(value)

    if number is not None and number < 1:
        error(f"{where}: value must be positive")

    level = bound.get("level")

    if not level:
        warn(f"{where}: no verification level")

    elif level not in levels:
        error(f"{where}: invalid verification level '{level}'")

    check_record_source(where, bound)


# ---------- Entry validation ----------

def check_entry(entry, fid, grid, ids, positions):

    if not isinstance(entry, dict):
        error(f"{fid}: invalid numerical entry")
        return

    eid = entry.get("id")
    where = f"{fid}/{eid or '?'}"

    if not isinstance(eid, str) or not eid:
        error(f"{where}: missing or invalid entry ID")

    elif eid in ids:
        error(f"{where}: duplicate entry ID")

    else:
        ids.add(eid)

    status = entry.get("status")

    if status not in ("exact", "bounds"):
        error(f"{where}: invalid status")

    lower = entry.get("lower")
    upper = entry.get("upper")

    if lower is None and upper is None:
        error(f"{where}: no numerical value or bound")

    if status == "exact" and lower is None:
        error(f"{where}: missing exact value")

    for side in ("lower", "upper"):
        bound = entry.get(side)

        if bound is not None:
            check_bound(bound, f"{where}.{side}")

    # Compare integer values directly, without rounding.

    lo = (
        integer(lower.get("value"))
        if isinstance(lower, dict)
        else None
    )

    up = (
        integer(upper.get("value"))
        if isinstance(upper, dict)
        else None
    )

    if lo is not None and up is not None:

        if lo > up:
            error(f"{where}: lower bound exceeds upper bound")

        if status == "exact" and lo != up:
            error(f"{where}: inconsistent exact values")

        if status == "bounds" and lo == up:
            warn(f"{where}: matching bounds; consider exact status")

    else:
        # Retain support for older logarithmic fields.

        log_lo = log_value(lower)
        log_up = log_value(upper)

        if (
            log_lo is not None
            and log_up is not None
            and log_lo > log_up + 1e-9
        ):
            error(f"{where}: lower bound exceeds upper bound")

    # Check grid parameters and symmetric duplicates.

    if grid:

        params = entry.get("params", {})

        if not isinstance(params, dict):
            error(f"{where}: invalid parameters")

        else:
            a = params.get(grid.get("rowParam"))
            b = params.get(grid.get("colParam"))

            if a is None or b is None:
                error(f"{where}: missing grid parameters")

            elif type(a) is not int or type(b) is not int:
                error(f"{where}: parameters must be integers")

            elif a < 1 or b < 1:
                error(f"{where}: parameters must be positive")

            else:
                position = (a, b)

                if grid.get("symmetric"):
                    position = tuple(sorted(position))

                    if a < b:
                        warn(
                            f"{where}: noncanonical symmetric entry"
                        )

                if position in positions:
                    error(f"{where}: duplicate grid position")

                positions.add(position)

    # Check historical records.

    history = entry.get("history", [])

    if not isinstance(history, list):
        error(f"{where}: history must be an array")
        return

    valid_history = []

    for record in history:

        if not isinstance(record, dict):
            error(f"{where}: invalid historical record")
            continue

        if record.get("side") not in ("lower", "upper"):
            error(f"{where}: invalid historical bound type")
            continue

        if record.get("value") is None or record.get("value") == "":
            error(f"{where}: missing historical value")

        check_record_source(f"{where}.history", record)

        valid_history.append(record)

    for side in ("lower", "upper"):

        records = [
            h for h in valid_history
            if h.get("side") == side
        ]

        current = entry.get(side)

        if records and isinstance(current, dict):

            previous = records[-1].get("value")
            value = current.get("value")

            if str(previous) != str(value):
                warn(
                    f"{where}: last {side} history item "
                    f"({previous}) differs from current bound "
                    f"({value})"
                )

        # Check whether historical bounds improve monotonically.

        previous = None

        for record in records:

            value = integer(record.get("value"))

            if value is None:
                previous = None
                continue

            if previous is not None:

                if side == "lower" and value < previous:
                    warn(
                        f"{where}: historical lower bound decreases"
                    )

                if side == "upper" and value > previous:
                    warn(
                        f"{where}: historical upper bound increases"
                    )

            previous = value

    check_inline_sources(
        f"{where}.notes",
        entry.get("notes", "")
    )


# ---------- Grid validation ----------

def check_grid(grid, fid):

    if not isinstance(grid, dict):
        error(f"{fid}: invalid grid")
        return False

    for key in ("rowParam", "colParam", "rows", "cols"):

        if key not in grid:
            error(f"{fid}.grid: missing '{key}'")

    if not grid.get("rowParam") or not grid.get("colParam"):
        error(f"{fid}.grid: missing parameter names")
        return False

    if grid["rowParam"] == grid["colParam"]:
        error(f"{fid}.grid: identical parameter names")

    for axis in ("rows", "cols"):

        values = grid.get(axis, [])

        if not isinstance(values, list) or not values:
            error(f"{fid}.grid: invalid {axis}")
            continue

        if any(type(x) is not int or x < 1 for x in values):
            error(f"{fid}.grid: invalid values in {axis}")
            continue

        if len(values) != len(set(values)):
            error(f"{fid}.grid: duplicate {axis}")

    return True


# ---------- General results ----------

def check_general(results, fid):

    if not isinstance(results, list):
        error(f"{fid}: general must be an array")
        return

    ids = set()

    for result in results:

        if not isinstance(result, dict):
            error(f"{fid}: invalid general result")
            continue

        rid = result.get("id")
        where = f"{fid}/general/{rid or '?'}"

        if not isinstance(rid, str) or not rid:
            error(f"{where}: missing or invalid result name")

        elif rid in ids:
            error(f"{where}: duplicate general result")

        else:
            ids.add(rid)

        if not result.get("statement"):
            error(f"{where}: missing statement")

        level = result.get("level")

        if level and level not in levels:
            error(f"{where}: invalid verification level")

        check_record_source(where, result)

        check_inline_sources(
            where,
            result.get("statement", "")
        )

        check_inline_sources(
            where,
            result.get("notes", "")
        )


# ---------- Supplementary tables ----------

def check_tables(tables, fid):

    if not isinstance(tables, list):
        error(f"{fid}: tables must be an array")
        return

    for table in tables:

        if not isinstance(table, dict):
            error(f"{fid}: invalid table")
            continue

        title = table.get("title", "?")
        where = f"{fid}/table/{title}"

        columns = table.get("columns", [])
        rows = table.get("rows", [])

        if not isinstance(columns, list):
            error(f"{where}: invalid columns")
            continue

        if not isinstance(rows, list):
            error(f"{where}: invalid rows")
            continue

        width = len(columns)

        for row in rows:

            if not isinstance(row, list):
                error(f"{where}: invalid table row")
                continue

            if len(row) != width:
                error(
                    f"{where}: row has {len(row)} cells, "
                    f"expected {width}"
                )

            for cell in row:
                check_inline_sources(where, cell)

        check_inline_sources(
            where,
            table.get("desc", "")
        )


# ---------- Elementary rules ----------

def check_rules(rules, fid, grid, entries):
    if not isinstance(rules, list):
        error(f"{fid}: rules must be an array")
        return
    names = set()
    if grid:
        names.update((grid['rowParam'], grid['colParam']))
    else:
        for entry in entries:
            if isinstance(entry, dict) and isinstance(entry.get('params'), dict):
                names.update(entry['params'])
    valid = []
    for i, rule in enumerate(rules, 1):
        where = f"{fid}/rules/{i}"
        if not isinstance(rule, dict):
            error(f"{where}: invalid rule")
            continue
        when = rule.get('when')
        if not isinstance(when, dict) or not when or any(
            k not in names or type(v) is not int or v < 1 for k, v in when.items()
        ):
            error(f"{where}: invalid rule conditions")
            continue
        if ('value' in rule) == ('valueParam' in rule):
            error(f"{where}: specify exactly one of value or valueParam")
            continue
        if 'value' in rule:
            if integer(rule['value']) is None or integer(rule['value']) < 1:
                error(f"{where}: rule value must be a positive integer")
                continue
        elif not isinstance(rule['valueParam'], str) or rule['valueParam'] not in names:
            error(f"{where}: unknown valueParam")
            continue
        if rule.get('src'):
            check_source(where, rule['src'])
        for field in ('label', 'notes'):
            check_inline_sources(where, rule.get(field, ''))
        valid.append((i, rule))

    def expression(rule, fixed):
        if 'value' in rule:
            return integer(rule['value'])
        return fixed.get(rule['valueParam'], rule['valueParam'])

    # Check all positive integer parameters, not just displayed grid cells.
    for j, (i, a) in enumerate(valid):
        for k, b in valid[j+1:]:
            if any(p in b['when'] and b['when'][p] != v for p, v in a['when'].items()):
                continue
            fixed = {**a['when'], **b['when']}
            if expression(a, fixed) != expression(b, fixed):
                error(f"{fid}: rules {i} and {k} can contradict each other")

    for entry in entries:
        if not isinstance(entry, dict) or not isinstance(entry.get('params'), dict):
            continue
        params = dict(entry['params'])
        if grid and grid.get('symmetric'):
            r, c = grid['rowParam'], grid['colParam']
            if type(params.get(r)) is int and type(params.get(c)) is int and params[r] < params[c]:
                params[r], params[c] = params[c], params[r]
        for i, rule in valid:
            if not all(params.get(p) == v for p, v in rule['when'].items()):
                continue
            value = expression(rule, params)
            if type(value) is not int:
                error(f"{fid}/{entry.get('id')}: cannot evaluate rule {i}")
                continue
            for side in ('lower', 'upper'):
                bound = entry.get(side)
                if not isinstance(bound, dict):
                    continue
                n = integer(bound.get('value'))
                exact = entry.get('status') == 'exact'
                if n is None:
                    warn(f"{fid}/{entry.get('id')}: symbolic {side} not checked against rule {i}")
                elif (exact and n != value) or (side == 'lower' and n > value) or (side == 'upper' and n < value):
                    error(f"{fid}/{entry.get('id')}: {side} contradicts rule {i} (value {value})")


# ---------- Family validation ----------

def check_family(family, filename):

    if not isinstance(family, dict):
        error(f"{filename}: invalid family structure")
        return

    fid = family.get("id", filename)

    for key in ("id", "title", "description"):

        if not family.get(key):
            error(f"{fid}: missing '{key}'")

    grid = family.get("grid")

    if grid is not None:

        if not check_grid(grid, fid):
            grid = None

    entries = family.get("entries")

    if not isinstance(entries, list):
        error(f"{fid}: entries must be an array")
        entries = []

    check_rules(family.get("rules", []), fid, grid, entries)

    ids = set()
    positions = set()

    for entry in entries:

        check_entry(
            entry,
            fid,
            grid,
            ids,
            positions
        )

    check_general(
        family.get("general", []),
        fid
    )

    check_tables(
        family.get("tables", []),
        fid
    )

    check_inline_sources(
        fid,
        family.get("description", "")
    )


# ---------- Main validation ----------

def main():

    family_ids = set()
    filenames = set()

    families = index.get("families", [])

    if not isinstance(families, list):
        error("index.json: families must be an array")
        families = []

    for item in families:

        if not isinstance(item, dict):
            error("Invalid family index entry")
            continue

        filename = item.get("file")

        if not isinstance(filename, str) or not filename:
            error("Missing family filename")
            continue

        if filename in filenames:
            error(f"Duplicate family file: {filename}")
            continue

        filenames.add(filename)

        path = (DATA / filename).resolve()

        if not path.is_relative_to(DATA.resolve()):
            error(f"Invalid family path: {filename}")
            continue

        family = load_json(path)

        if family is None:
            continue

        if isinstance(family, dict):

            fid = family.get("id")

            if not isinstance(fid, str) or not fid:
                error(f"{filename}: missing or invalid family ID")

            elif fid in family_ids:
                error(f"Duplicate family ID: {fid}")

            else:
                family_ids.add(fid)

        check_family(family, filename)

        print(f"Checked {filename}")

    print("\n--- Validation summary ---\n")

    for message in warnings:
        print(f"WARNING: {message}")

    for message in errors:
        print(f"ERROR: {message}")

    print(f"\nFamilies: {len(family_ids)}")
    print(f"Sources: {len(sources)}")
    print(f"Warnings: {len(warnings)}")
    print(f"Errors: {len(errors)}")

    if errors:
        print("\nValidation failed.")
        sys.exit(1)

    print("\nValidation passed.")


if __name__ == "__main__":
    main()
