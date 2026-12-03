(function () {
  "use strict";

  const $ = id => document.getElementById(id);

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  const clone = value =>
    JSON.parse(JSON.stringify(value));

  const emptyFamily = () => ({
    id: "",
    title: "",
    notation: "",
    description: "",
    grid: {
      rowParam: "",
      colParam: "",
      rows: [],
      cols: [],
      symmetric: false
    },
    entries: [],
    general: [],
    tables: []
  });

  let family = emptyFamily();
  let sources = {};

  const levels = [
    "",
    "proved",
    "published",
    "preprint",
    "secondhand"
  ];

  /* ---------- Utilities ---------- */

  function parseValues(value) {
    return [...new Set(
      value.split(",")
        .map(x => x.trim())
        .filter(Boolean)
        .map(Number)
        .filter(Number.isFinite)
    )];
  }

  function parseParameter(value) {
    if (value.trim() === "") return "";

    const n = Number(value);

    return Number.isFinite(n) ? n : value;
  }

  function clean(obj) {
    if (Array.isArray(obj)) {
      return obj.map(clean);
    }

    if (obj !== null && typeof obj === "object") {
      const result = {};

      Object.entries(obj).forEach(([key, value]) => {
        if (
          value !== "" &&
          value !== null &&
          value !== undefined
        ) {
          result[key] = clean(value);
        }
      });

      return result;
    }

    return obj;
  }

  function slug(value) {
    return value.toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function field(label, value, path, type = "text") {
    return `
      <label>${esc(label)}</label>
      <input type="${type}"
             value="${esc(value)}"
             data-path="${esc(path)}">
    `;
  }

  function area(label, value, path, rows = 3) {
    return `
      <label>${esc(label)}</label>
      <textarea rows="${rows}"
                data-path="${esc(path)}">${esc(value)}</textarea>
    `;
  }

  function selectField(label, value, path, options) {
    return `
      <label>${esc(label)}</label>
      <select data-path="${esc(path)}">
        ${options.map(option => `
          <option value="${esc(option)}"
            ${option === value ? "selected" : ""}>
            ${esc(option || "Not specified")}
          </option>
        `).join("")}
      </select>
    `;
  }

  function sourceField(value, path) {
    const keys = [...new Set([
      "",
      ...Object.keys(sources),
      ...(value ? [value] : [])
    ])];

    return `
      <label>Source</label>
      <select data-path="${esc(path)}">
        ${keys.map(key => `
          <option value="${esc(key)}"
            ${key === value ? "selected" : ""}>
            ${esc(
              key
                ? sources[key]?.short || key
                : "No source selected"
            )}
          </option>
        `).join("")}
      </select>
    `;
  }

  function setPath(obj, path, value) {
    const parts = path.split(".");
    let target = obj;

    for (let i = 0; i < parts.length - 1; i++) {
      const key = parts[i];

      if (target[key] == null) {
        target[key] = {};
      }

      target = target[key];
    }

    target[parts[parts.length - 1]] = value;
  }

  /* ---------- Family information ---------- */

  function readFamily() {
    family.title = $("family-title").value.trim();
    family.id = $("family-id").value.trim();
    family.notation = $("family-notation").value.trim();
    family.description = $("family-description").value;

    if ($("has-grid").checked) {
      family.grid = {
        ...(family.grid || {}),
        rowParam: $("row-param").value.trim(),
        colParam: $("col-param").value.trim(),
        rows: parseValues($("row-values").value),
        cols: parseValues($("col-values").value),
        symmetric: $("symmetric").checked
      };
    } else {
      delete family.grid;
    }

    $("grid-settings").hidden = !$("has-grid").checked;
  }

  function populateFamily() {
    $("family-title").value = family.title || "";
    $("family-id").value = family.id || "";
    $("family-notation").value = family.notation || "";
    $("family-description").value = family.description || "";

    const g = family.grid;

    $("has-grid").checked = !!g;
    $("row-param").value = g?.rowParam || "";
    $("col-param").value = g?.colParam || "";
    $("row-values").value = (g?.rows || []).join(",");
    $("col-values").value = (g?.cols || []).join(",");
    $("symmetric").checked = !!g?.symmetric;

    $("grid-settings").hidden = !g;
  }

  /* ---------- Numerical records ---------- */

  function emptyBound() {
    return {
      value: "",
      by: "",
      year: "",
      src: "",
      level: "",
      method: ""
    };
  }

  function emptyEntry() {
    const params = {};

    if (family.grid) {
      if (family.grid.rowParam) {
        params[family.grid.rowParam] = "";
      }

      if (family.grid.colParam) {
        params[family.grid.colParam] = "";
      }
    }

    return {
      id: "",
      params,
      status: "bounds",
      lower: emptyBound(),
      upper: emptyBound(),
      history: [],
      notes: ""
    };
  }

  function boundEditor(bound, path, label, side) {
    const b = bound || {};

    return `
      <div class="bound-editor ${side}">
        <h4>${label}</h4>

        ${field("Value", b.value, path + ".value")}

        <div class="row2">
          <div>
            ${field("Author(s)", b.by, path + ".by")}
          </div>
          <div>
            ${field("Year", b.year, path + ".year", "number")}
          </div>
        </div>

        <div class="row2">
          <div>
            ${sourceField(b.src, path + ".src")}
          </div>
          <div>
            ${selectField(
              "Verification level",
              b.level || "",
              path + ".level",
              levels
            )}
          </div>
        </div>

        ${field("Method", b.method, path + ".method")}
      </div>
    `;
  }

  function historyEditor(h, entryIndex, historyIndex) {
    const p = `entries.${entryIndex}.history.${historyIndex}`;

    return `
      <div class="history-record">

        <div class="record-header">
          <h3>Historical record ${historyIndex + 1}</h3>

          <button class="btn small danger"
                  data-action="remove-history"
                  data-index="${entryIndex}"
                  data-history="${historyIndex}">
            Remove
          </button>
        </div>

        <div class="row3">
          <div>
            ${selectField(
              "Bound type",
              h.side || "lower",
              p + ".side",
              ["lower", "upper"]
            )}
          </div>
          <div>
            ${field("Value", h.value, p + ".value")}
          </div>
          <div>
            ${field("Year", h.year, p + ".year", "number")}
          </div>
        </div>

        ${field("Author(s)", h.by, p + ".by")}
        ${sourceField(h.src, p + ".src")}

      </div>
    `;
  }

  function renderEntries() {
    const entries = family.entries || [];

    $("entries").innerHTML = entries.length
      ? entries.map((e, i) => {
          const p = `entries.${i}`;

          const params = [...new Set([
            ...Object.keys(e.params || {}),
            ...[
              family.grid?.rowParam,
              family.grid?.colParam
            ].filter(Boolean)
          ])];

          return `
            <div class="editor-record">

              <div class="record-header">
                <h3>${esc(e.id || "New numerical record")}</h3>

                <div class="record-actions">
                  <button class="btn small"
                          data-action="duplicate-entry"
                          data-index="${i}">
                    Duplicate
                  </button>

                  <button class="btn small danger"
                          data-action="remove-entry"
                          data-index="${i}">
                    Remove
                  </button>
                </div>
              </div>

              <div class="row2">
                <div>
                  ${field("Number ID", e.id, p + ".id")}
                </div>

                <div>
                  ${selectField(
                    "Status",
                    e.status || "bounds",
                    p + ".status",
                    ["bounds", "exact"]
                  )}
                </div>
              </div>

              <div class="row2">
                ${params.map(key => `
                  <div>
                    ${field(
                      key,
                      e.params?.[key],
                      p + ".params." + key
                    )}
                  </div>
                `).join("")}
              </div>

              ${boundEditor(
                e.lower,
                p + ".lower",
                e.status === "exact" ? "Exact value" : "Lower bound",
                "lower"
              )}

              ${e.status !== "exact"
                ? boundEditor(
                    e.upper,
                    p + ".upper",
                    "Upper bound",
                    "upper"
                  )
                : ""}

              <div class="record-section">
                <h4>Record history</h4>

                ${(e.history || []).map((h, j) =>
                  historyEditor(h, i, j)
                ).join("")}

                <button class="btn small"
                        data-action="add-history"
                        data-index="${i}">
                  + Add historical record
                </button>
              </div>

              ${area("Notes", e.notes, p + ".notes")}

            </div>
          `;
        }).join("")
      : '<div class="editor-empty">No numerical records yet.</div>';
  }

  /* ---------- General results ---------- */

  function renderGeneral() {
    $("general-results").innerHTML = family.general.length
      ? family.general.map((g, i) => {
          const p = `general.${i}`;

          return `
            <div class="editor-record">

              <div class="record-header">
                <h3>${esc(g.id || "New general result")}</h3>

                <button class="btn small danger"
                        data-action="remove-general"
                        data-index="${i}">
                  Remove
                </button>
              </div>

              ${field("Result name", g.id, p + ".id")}

              ${area(
                "Mathematical statement",
                g.statement,
                p + ".statement",
                4
              )}

              <div class="row2">
                <div>
                  ${field("Author(s)", g.by, p + ".by")}
                </div>

                <div>
                  ${field("Year", g.year, p + ".year", "number")}
                </div>
              </div>

              ${sourceField(g.src, p + ".src")}

              ${selectField(
                "Verification level",
                g.level || "",
                p + ".level",
                levels
              )}

              ${area("Notes", g.notes, p + ".notes")}

            </div>
          `;
        }).join("")
      : '<div class="editor-empty">No general results yet.</div>';
  }

  /* ---------- Sources ---------- */

  function renderSources() {
    const keys = Object.keys(sources);

    $("sources").innerHTML = keys.length
      ? keys.map(key => {
          const s = sources[key];

          return `
            <div class="editor-record"
                 data-source="${esc(key)}">

              <div class="record-header">
                <h3>${esc(key)}</h3>

                <button class="btn small danger"
                        data-action="remove-source"
                        data-key="${esc(key)}">
                  Remove
                </button>
              </div>

              <label>Short citation</label>
              <input type="text"
                     data-source-field="short"
                     value="${esc(s.short)}">

              <label>Full bibliographic citation</label>
              <textarea rows="3"
                        data-source-field="cite">${esc(s.cite)}</textarea>

              <label>URL</label>
              <input type="text"
                     data-source-field="url"
                     value="${esc(s.url)}">

            </div>
          `;
        }).join("")
      : '<div class="editor-empty">No sources loaded.</div>';
  }

  /* ---------- Grid preview ---------- */

  function renderPreview() {
    const g = family.grid;
    const out = $("grid-preview");

    if (!g || !g.rows.length || !g.cols.length) {
      out.innerHTML = "";
      return;
    }

    // Limit preview size without changing exported data.
    const rows = g.rows.slice(0, 30);
    const cols = g.cols.slice(0, 30);

    let html = `
      <h3>Grid preview</h3>

      <div class="grid"
           style="grid-template-columns:
             72px repeat(${cols.length}, minmax(90px, 1fr))">
        <div></div>
    `;

    cols.forEach(c => {
      html += `
        <div class="hd">${esc(g.colParam)} = ${esc(c)}</div>
      `;
    });

    rows.forEach(r => {
      html += `
        <div class="hd">${esc(g.rowParam)} = ${esc(r)}</div>
      `;

      cols.forEach(c => {
        const e = family.entries.find(entry => {
          const a = entry.params?.[g.rowParam];
          const b = entry.params?.[g.colParam];

          const direct =
            String(a) === String(r) &&
            String(b) === String(c);

          const reverse =
            g.symmetric &&
            String(a) === String(c) &&
            String(b) === String(r);

          return direct || reverse;
        });

        if (!e) {
          html += `
            <div class="cell">
              <span class="big">?</span>
            </div>
          `;
        } else if (e.status === "exact") {
          html += `
            <div class="cell exact">
              <span class="big">
                ${esc(e.lower?.value || e.upper?.value || "?")}
              </span>
              <span class="sub">exact</span>
            </div>
          `;
        } else {
          html += `
            <div class="cell bounds">
              <span class="big">
                ${e.lower?.value
                  ? "≥ " + esc(e.lower.value)
                  : "—"}
              </span>

              <span class="sub">
                ${e.upper?.value
                  ? "≤ " + esc(e.upper.value)
                  : "no upper bound"}
              </span>
            </div>
          `;
        }
      });
    });

    html += "</div>";

    if (rows.length < g.rows.length || cols.length < g.cols.length) {
      html += '<p class="hint">Preview limited to 30 rows and columns.</p>';
    }

    out.innerHTML = html;
  }

  /* ---------- Export preparation ---------- */

  function prepareFamily() {
    const result = clone(family);

    result.entries = (result.entries || []).map(e => {
      if (e.lower?.value === "" || e.lower?.value == null) {
        delete e.lower;
      }

      if (e.upper?.value === "" || e.upper?.value == null) {
        delete e.upper;
      }

      if (e.status === "exact") {
        if (!e.lower && e.upper) {
          e.lower = e.upper;
        }

        // Preserve distinct imported upper-bound attribution.
        if (
          e.lower &&
          e.upper &&
          JSON.stringify(e.lower) === JSON.stringify(e.upper)
        ) {
          delete e.upper;
        }
      }

      return e;
    });

    return clean(result);
  }

  /* ---------- Validation ---------- */

  function integer(value) {
    const s = String(value ?? "").trim();

    return /^\d+$/.test(s) ? BigInt(s) : null;
  }

  function validate(result) {
    const errors = [];
    const ids = new Set();
    const positions = new Set();

    if (!result.title) {
      errors.push("Family title is required.");
    }

    if (!result.id) {
      errors.push("Family ID is required.");
    } else if (!/^[a-z0-9-]+$/.test(result.id)) {
      errors.push("Family ID must use lowercase letters, numbers and hyphens.");
    }

    if (!result.description) {
      errors.push("A mathematical definition is required.");
    }

    const g = result.grid;

    if (g) {
      if (!g.rowParam || !g.colParam) {
        errors.push("Both grid parameter names are required.");
      }

      if (g.rowParam === g.colParam) {
        errors.push("Grid parameter names must be distinct.");
      }

      if (!g.rows.length || !g.cols.length) {
        errors.push("Grid rows and columns must contain values.");
      }

      if ([...g.rows, ...g.cols].some(x =>
        !Number.isSafeInteger(x) || x < 1
      )) {
        errors.push("Grid values must be positive safe integers.");
      }
    }

    function checkSource(key, label) {
      if (key && !Object.hasOwn(sources, key)) {
        errors.push(`${label}: unknown source "${key}".`);
      }
    }

    result.entries.forEach((e, i) => {
      const name = e.id || `Entry ${i + 1}`;

      if (!e.id) {
        errors.push(`${name}: missing number ID.`);
      }

      if (ids.has(e.id)) {
        errors.push(`${name}: duplicate number ID.`);
      }

      ids.add(e.id);

      if (!["exact", "bounds"].includes(e.status)) {
        errors.push(`${name}: invalid status.`);
      }

      if (!e.lower && !e.upper) {
        errors.push(`${name}: no numerical value or bound.`);
      }

      if (e.status === "exact" && !e.lower) {
        errors.push(`${name}: exact value is missing.`);
      }

      const lo = integer(e.lower?.value);
      const up = integer(e.upper?.value);

      if (lo !== null && up !== null && lo > up) {
        errors.push(`${name}: lower bound exceeds upper bound.`);
      }

      if (
        e.status === "exact" &&
        lo !== null &&
        up !== null &&
        lo !== up
      ) {
        errors.push(`${name}: conflicting exact values.`);
      }

      if (g) {
        const a = e.params?.[g.rowParam];
        const b = e.params?.[g.colParam];

        if (a == null || b == null) {
          errors.push(`${name}: missing grid parameters.`);
        } else {
          const pair = g.symmetric
            ? [String(a), String(b)].sort()
            : [String(a), String(b)];

          const key = JSON.stringify(pair);

          if (positions.has(key)) {
            errors.push(`${name}: duplicate grid position.`);
          }

          positions.add(key);
        }
      }

      checkSource(e.lower?.src, name + " lower bound");
      checkSource(e.upper?.src, name + " upper bound");

      (e.history || []).forEach((h, j) => {
        if (h.value == null || h.value === "") {
          errors.push(`${name}: historical record ${j + 1} has no value.`);
        }

        checkSource(h.src, name + " historical record");
      });
    });

    (result.general || []).forEach((g, i) => {
      const name = g.id || `General result ${i + 1}`;

      if (!g.id || !g.statement) {
        errors.push(`${name}: name and statement are required.`);
      }

      checkSource(g.src, name);
    });

    return errors;
  }

  function refreshOutput() {
    const result = prepareFamily();
    const errors = validate(result);

    $("family-output").value =
      JSON.stringify(result, null, 2);

    $("sources-output").value =
      JSON.stringify(clean(sources), null, 2);

    $("validation-errors").innerHTML = errors.length
      ? errors.map(error => `
          <div class="validation-error">${esc(error)}</div>
        `).join("")
      : '<div class="validation-success">No structural validation errors.</div>';

    $("download-family").disabled = errors.length > 0;
    $("copy-family").disabled = errors.length > 0;

    renderPreview();
  }

  function renderAll() {
    populateFamily();
    renderEntries();
    renderGeneral();
    renderSources();
    refreshOutput();
  }

  /* ---------- Import ---------- */

  async function readJSON(file) {
    return JSON.parse(await file.text());
  }

  $("import-family").addEventListener("change", async event => {
    const file = event.target.files[0];

    if (!file) return;

    try {
      const imported = await readJSON(file);

      if (
        !imported ||
        typeof imported !== "object" ||
        Array.isArray(imported) ||
        !imported.id ||
        !imported.title
      ) {
        throw new Error("This is not a valid family JSON file.");
      }

      for (const key of ["entries", "general", "tables"]) {
        if (imported[key] != null && !Array.isArray(imported[key])) {
          throw new Error(`${key} must be an array.`);
        }
      }

      if (imported.grid && (
        !Array.isArray(imported.grid.rows) ||
        !Array.isArray(imported.grid.cols)
      )) {
        throw new Error("Invalid grid configuration.");
      }

      family = {
        ...imported,
        entries: imported.entries || [],
        general: imported.general || [],
        tables: imported.tables || []
      };

      renderAll();

    } catch (error) {
      alert("Import failed: " + error.message);
    }

    event.target.value = "";
  });

  $("import-sources").addEventListener("change", async event => {
    const file = event.target.files[0];

    if (!file) return;

    try {
      const imported = await readJSON(file);

      if (
        !imported ||
        typeof imported !== "object" ||
        Array.isArray(imported) ||
        Object.values(imported).some(s =>
          !s || typeof s !== "object" || Array.isArray(s)
        )
      ) {
        throw new Error("Invalid sources JSON.");
      }

      sources = {
        ...sources,
        ...imported
      };

      renderAll();

    } catch (error) {
      alert("Import failed: " + error.message);
    }

    event.target.value = "";
  });

  /* ---------- Family controls ---------- */

  $("new-family").addEventListener("click", () => {
    if (!confirm("Start a new family? Unsaved family edits will be lost.")) {
      return;
    }

    family = emptyFamily();
    renderAll();
  });

  $("family-title").addEventListener("input", () => {
    if (!family.id) {
      $("family-id").value = slug($("family-title").value);
    }

    readFamily();
    refreshOutput();
  });

  [
    "family-id",
    "family-notation",
    "family-description",
    "row-values",
    "col-values",
    "symmetric",
    "has-grid"
  ].forEach(id => {
    $(id).addEventListener("input", () => {
      readFamily();
      refreshOutput();
    });
  });

  ["row-param", "col-param"].forEach(id => {
    $(id).addEventListener("change", () => {
      readFamily();
      renderEntries();
      refreshOutput();
    });
  });

  /* ---------- Add records ---------- */

  $("add-entry").addEventListener("click", () => {
    family.entries.push(emptyEntry());
    renderEntries();
    refreshOutput();
  });

  $("add-general").addEventListener("click", () => {
    family.general.push({
      id: "",
      statement: "",
      by: "",
      year: "",
      src: "",
      level: "",
      notes: ""
    });

    renderGeneral();
    refreshOutput();
  });

  $("add-source").addEventListener("click", () => {
    const key = prompt(
      "Enter a unique source key, e.g. conlon-2026"
    )?.trim();

    if (!key) return;

    if (!/^[a-zA-Z0-9_-]+$/.test(key)) {
      alert("Use letters, numbers, underscores or hyphens.");
      return;
    }

    if (Object.hasOwn(sources, key)) {
      alert("This source key already exists.");
      return;
    }

    sources[key] = {
      short: "",
      cite: "",
      url: ""
    };

    renderAll();
  });

  /* ---------- Dynamic field editing ---------- */

  document.addEventListener("input", event => {
    const el = event.target;

    if (el.dataset.path) {
      const path = el.dataset.path;
      let value = el.value;

      if (path.endsWith(".year")) {
        value = value === "" ? "" : Number(value);
      }

      if (path.includes(".params.")) {
        value = parseParameter(value);
      }

      setPath(family, path, value);

      if (path.endsWith(".status")) {
        renderEntries();
      }

      refreshOutput();
    }

    if (el.dataset.sourceField) {
      const container = el.closest("[data-source]");

      if (!container) return;

      const key = container.dataset.source;

      sources[key][el.dataset.sourceField] = el.value;

      refreshOutput();
    }
  });

  /* ---------- Dynamic buttons ---------- */

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const i = Number(button.dataset.index);
    const j = Number(button.dataset.history);

    switch (action) {

      case "remove-entry":
        if (!confirm("Remove this numerical record?")) return;
        family.entries.splice(i, 1);
        break;

      case "duplicate-entry": {
        const copy = clone(family.entries[i]);
        copy.id = "";
        family.entries.splice(i + 1, 0, copy);
        break;
      }

      case "add-history":
        family.entries[i].history ||= [];

        family.entries[i].history.push({
          side: "lower",
          value: "",
          by: "",
          year: "",
          src: ""
        });

        break;

      case "remove-history":
        family.entries[i].history.splice(j, 1);
        break;

      case "remove-general":
        if (!confirm("Remove this general result?")) return;
        family.general.splice(i, 1);
        break;

      case "remove-source":
        if (!confirm("Remove this source?")) return;
        delete sources[button.dataset.key];
        break;

      default:
        return;
    }

    renderAll();
  });

  /* ---------- Downloads ---------- */

  function download(filename, content) {
    const blob = new Blob(
      [content + "\n"],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $("download-family").addEventListener("click", () => {
    if (validate(prepareFamily()).length) return;

    download(
      (family.id || "family") + ".json",
      $("family-output").value
    );
  });

  $("download-sources").addEventListener("click", () => {
    download(
      "sources.json",
      $("sources-output").value
    );
  });

  /* ---------- Clipboard ---------- */

  async function copyOutput(id, button) {
    try {
      await navigator.clipboard.writeText($(id).value);

      const original = button.textContent;

      button.textContent = "Copied";

      setTimeout(() => {
        button.textContent = original;
      }, 1500);

    } catch {
      $(id).focus();
      $(id).select();

      alert("Clipboard unavailable. Copy the selected text manually.");
    }
  }

  $("copy-family").addEventListener("click", event => {
    if (validate(prepareFamily()).length) return;

    copyOutput("family-output", event.currentTarget);
  });

  $("copy-sources").addEventListener("click", event => {
    copyOutput("sources-output", event.currentTarget);
  });

  /* ---------- Initialization ---------- */

  async function initialize() {
    try {
      const response = await fetch("../data/sources.json");

      if (response.ok) {
        sources = await response.json();
      }
    } catch (error) {
      console.warn("Could not load registry sources:", error);
    }

    renderAll();
  }

  initialize();

})();
