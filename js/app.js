(function () {

  const $ = (s, el = document) => el.querySelector(s);

  const esc = s =>
    String(s == null ? '' : s).replace(
      /[&<>"']/g,
      c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c])
    );

  const fmt = s => esc(s);

  const mathId = s => fmt('$' + s + '$');

  let SITE = {};
  let SRC = {};
  let FAMS = [];

  const view = $('#view');

  let mathQueue = Promise.resolve();

  function typeset(el) {
    mathQueue = mathQueue.catch(() => {}).then(async () => {
      if (window.MathJax?.startup?.promise) {
        await MathJax.startup.promise;
      }

      if (el.isConnected && window.MathJax?.typesetPromise) {
        await MathJax.typesetPromise([el]);
      }
    }).catch(console.error);
  }

  function clearMath(el) {
    if (window.MathJax?.typesetClear) {
      MathJax.typesetClear([el]);
    }
  }

  const j = u =>
    fetch(u).then(r => {
      if (!r.ok) {
        throw new Error(u + ' (' + r.status + ')');
      }
      return r.json();
    });

  const srcLink = k => {
    const s = SRC[k];

    if (!s) {
      return '<span class="empty">unknown source</span>';
    }

    const l = esc(s.short);

    return `<span class="src" title="${esc(s.cite)}">
      ${s.url
        ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${l}</a>`
        : l}
    </span>`;
  };

  const withSrc = s =>
    fmt(s).replace(
      /\[\[([\w-]+)\]\]/g,
      (_, k) => srcLink(k)
    );

  const lv = x =>
    x && x !== 'secondhand' && x !== 'firsthand'
      ? `<span class="lv" style="font-size:.8em; margin-left:.45em; text-transform:capitalize; opacity:.8"
          title="${esc((SITE.levels || {})[x] || '')}">
          ${esc(x)}
        </span>`
      : '';

  /* ---------- shared renderers ---------- */

  function attribution(b) {
    if (b.attribution === 'elementary') return 'Elementary result';
    const isVdw = b.attribution === 'vdw';
    if (isVdw && (!b.by || b.by === 'van der Waerden construction')) {
      return 'van der Waerden construction';
    }
    const suffix = isVdw ? ', via van der Waerden' : '';
    const source = SRC[b.src];
    const author = b.by ? b.by + (b.year ? ' (' + b.year + ')' : '') : '';
    if (source) {
      const label = esc(author || source.short || source.cite || b.src);
      return `<span class="src" title="${esc(source.cite)}">${source.url
        ? `<a href="${esc(source.url)}" target="_blank" rel="noopener">${label}</a>`
        : label}</span>${suffix}`;
    }
    if (b.attribution === 'classical') return 'Classical result';
    if (author) return esc(author) + suffix + ' · ' + srcLink(b.src);
    return srcLink(b.src);
  }

  function boundRow(label, b) {
    if (!b) {
      return `<div class="bound-row">
        <div class="k">${label}</div>
        <div class="v empty"
             style="font-weight:400;font-size:.95rem">
          none recorded
        </div>
      </div>`;
    }

    return `<div class="bound-row">
      <div class="k">${label}</div>

      <div>
        <div class="v">${fmt(b.value)}</div>

        <div class="meta">
          ${attribution(b)}
          ${b.attribution === 'vdw' ? '' : lv(b.level)}
        </div>

      </div>
    </div>`;
  }

  function entryCard(e, anchor, famTitle) {
    const hist = (e.history || [])
      .slice()
      .sort((a, b) => (b.year || 0) - (a.year || 0));

    const rows = e.status === 'exact'
      ? boundRow('Value', e.lower) +
        (e.upper && e.lower &&
         e.upper.value !== e.lower.value
          ? boundRow('Upper', e.upper)
          : '')
      : boundRow('Lower', e.lower) +
        boundRow('Upper', e.upper);

    const value = e.status === 'exact'
      ? fmt(e.lower?.value ?? e.upper?.value ?? '?')
      : [e.lower ? '≥ ' + fmt(e.lower.value) : '',
         e.upper ? '≤ ' + fmt(e.upper.value) : ''].filter(Boolean).join(' · ');

    return `<details class="card entry-record" id="${anchor}">
      <summary class="entry-summary">
        <span>${mathId(e.id)} ${famTitle ? `<small>${esc(famTitle)}</small>` : ''}</span>
        <span class="entry-value ${e.status === 'exact' ? 'exact' : 'bounds'}">${value}</span>
      </summary>
      <div class="entry-body">
      ${rows}

      ${hist.length
        ? `<details>
            <summary>History of records</summary>
            <ul class="hist">
              ${hist.map(h => `
                <li>
                  <span class="mono">
                    ${h.side === 'lower' ? '≥' : '≤'}
                    ${fmt(h.value)}
                  </span>
                  — ${attribution(h)}
                </li>
              `).join('')}
            </ul>
          </details>`
        : ''}

      ${e.notes
        ? `<p class="note">${fmt(e.notes)}</p>`
        : ''}
    </div></details>`;
  }

  function generalCard(g, famTitle) {
    return `<article class="card">
      <header>
        <h3>${fmt(g.id)}</h3>
        ${g.attribution === 'vdw' ? '' : lv(g.level)}

        ${famTitle
          ? `<span class="tag">${esc(famTitle)}</span>`
          : ''}
      </header>

      <div class="mono" style="font-weight:600">
        ${fmt(g.statement)}
      </div>

      <div class="meta">
        ${attribution(g)}
      </div>

      ${g.notes
        ? `<p class="note">${fmt(g.notes)}</p>`
        : ''}
    </article>`;
  }

  function tableHtml(t) {
    return `
      <h3 style="margin-top:24px">${fmt(t.title)}</h3>

      ${t.desc
        ? `<p class="meta">${fmt(t.desc)}</p>`
        : ''}

      <div class="tablewrap">
        <table>
          <tr>
            ${t.columns.map(c =>
              `<th>${fmt(c)}</th>`
            ).join('')}
          </tr>

          ${t.rows.map(r =>
            `<tr>
              ${r.map(c =>
                `<td>${withSrc(c)}</td>`
              ).join('')}
            </tr>`
          ).join('')}
        </table>
      </div>`;
  }

  /* ---------- home ---------- */

  function viewHome() {
    document.title = SITE.title;

    view.innerHTML = `
      <header>
        <h1>${esc(SITE.title)}</h1>
        <p class="lede">${fmt(SITE.tagline || '')}</p>
      </header>

      <div class="tools">
        <input type="search"
               id="gq"
               placeholder="Search every family…"
               aria-label="Search">
      </div>

      <div id="gres"></div>`;

    const run = () => {
      const q = $('#gq').value.trim().toLowerCase();
      const out = $('#gres');

      clearMath(out);

      if (!FAMS.length) {
        out.innerHTML = `
          <div class="slate">
            <strong>No families yet.</strong><br>
            Add a family file under <code>data/</code>
            and list it in <code>data/index.json</code>.
          </div>`;
        return;
      }

      if (!q) {
        out.innerHTML =
          '<div class="home-grid">' +
          FAMS.map(f => {
            const n = (f.entries || []).length + (f.rules || []).length;
            return `
              <a class="fam" href="#/f/${esc(f.id)}">
                <h3>${esc(f.title)}</h3>
                <p>${fmt(f.description || '')}</p>
                <span class="mono">
                  ${n} recorded entries 
                </span>
              </a>`;
          }).join('') +
          '</div>';

        typeset(out);
        return;
      }

      const hits = [];

      FAMS.forEach(f => {
        (f.entries || []).forEach(e => {
          if (matchesEntry(f, e, q)) {
            hits.push(
              entryCard(e, 'h-e' + hits.length, f.title)
            );
          }
        });


      });

      out.innerHTML = hits.length
        ? hits.join('')
        : '<p class="empty">No matches.</p>';

      typeset(out);
    };

    $('#gq').addEventListener('input', run);

    run();
  }

  /* ---------- symmetry and search ---------- */

  function isSymmetric(f) {
    return f.grid?.symmetric === true ||
           f.id === 'classical';
  }

  function matchesEntry(f, e, q) {
    if (!q) return true;

    if (JSON.stringify(e).toLowerCase().includes(q)) {
      return true;
    }

    if (isSymmetric(f) && e.params && f.grid) {
      const g = f.grid;

      const a = e.params[g.rowParam];
      const b = e.params[g.colParam];

      const match = String(e.id).match(
        /^([^()]+)\([^()]+\)$/
      );

      if (match && a != null && b != null) {
        const reversed =
          `${match[1]}(${b},${a})`.toLowerCase();

        return reversed.includes(q.replace(/\s+/g, ''));
      }
    }

    return false;
  }

  /* ---------- family grid ---------- */

  function ruleValue(f, params) {
    for (const [index, rule] of (f.rules || []).entries()) {
      if (!rule.when || !Object.keys(rule.when).length) continue;
      if (!Object.entries(rule.when).every(([k,v]) => String(params[k]) === String(v))) continue;
      const value = rule.value ?? params[rule.valueParam];
      if (value != null) return { value, index, label: rule.label || 'Elementary result' };
    }
    return null;
  }

  function renderGrid(f) {
    const g = f.grid;

    if (!g) return '';

    const symmetric = isSymmetric(f);

    let h = `
      <div class="grid"
           style="grid-template-columns:
             44px repeat(${g.cols.length}, minmax(42px, 1fr))">
        <div></div>`;

    h += g.cols.map(c =>
      `<div class="hd">
        ${mathId(g.colParam + ' = ' + c)}
      </div>`
    ).join('');

    g.rows.forEach(r => {

      h += `<div class="hd">
        ${mathId(g.rowParam + ' = ' + r)}
      </div>`;

      g.cols.forEach(c => {

        const row = symmetric ? Math.max(r, c) : r;
        const col = symmetric ? Math.min(r, c) : c;

        const entries = f.entries || [];

        let i = entries.findIndex(e =>
          e.params &&
          String(e.params[g.rowParam]) === String(row) &&
          String(e.params[g.colParam]) === String(col)
        );

        if (i < 0 && symmetric) {
          i = entries.findIndex(e =>
            e.params &&
            String(e.params[g.rowParam]) === String(col) &&
            String(e.params[g.colParam]) === String(row)
          );
        }

        if (i < 0) {
          const rule = ruleValue(f, {[g.rowParam]: row, [g.colParam]: col});
          if (rule) {
            h += `<button class="cell exact" data-a="rule-${rule.index}" title="${esc(rule.label)}"><span class="big">${fmt(rule.value)}</span></button>`;
            return;
          }
          h += `<div class="cell">
            <span class="big">?</span>
          </div>`;
          return;
        }

        const e = entries[i];

        if (e.status === 'exact') {
          h += `
            <button class="cell exact" data-a="e-${i}">
              <span class="big">
                ${fmt(e.lower?.value ?? e.upper?.value ?? '?')}
              </span>
              <span class="sub">exact</span>
            </button>`;
        } else {
          h += `
            <button class="cell bounds" data-a="e-${i}">
              <span class="big">
                ${e.lower
                  ? '≥ ' + fmt(e.lower.value)
                  : '—'}
              </span>

              <span class="sub">
                ${e.upper
                  ? '≤ ' + fmt(e.upper.value)
                  : ''}
              </span>
            </button>`;
        }

      });
    });

    return h + `
      </div>

      <div class="legend">
        <span>
          <i class="sw" style="color:var(--exact)"></i>
          exact
        </span>

        <span>
          <i class="sw" style="color:var(--bound)"></i>
          bounds only
        </span>

        <span>
          <i class="sw" style="color:var(--none)"></i>
          nothing recorded
        </span>
      </div>`;
  }

  /* ---------- family page ---------- */

  function viewFamily(f, target) {
    document.title = f.title + ' · ' + SITE.title;

    const items = [];

    (f.entries || []).forEach(e =>
      (e.history || []).forEach(h =>
        items.push({ id: e.id, ...h })
      )
    );

    items.sort(
      (a, b) => (b.year || 0) - (a.year || 0)
    );

    const by = {};

    items.forEach(i => {
      const year = i.year || 'Undated';
      (by[year] = by[year] || []).push(i);
    });

    const years = Object.keys(by).sort(
      (a, b) =>
        (isNaN(b) ? -1 : +b) -
        (isNaN(a) ? -1 : +a)
    );

    view.innerHTML = `
      <header>
        <a class="back" href="#/">← All families</a>
        <h1>${esc(f.title)}</h1>
        <p class="lede">${fmt(f.description || '')}</p>
      </header>

      ${f.grid ? `
  <details class="grid-panel">
    <summary>
      <span class="show-grid">Show numerical table</span>
      <span class="hide-grid">Hide numerical table</span>
    </summary>
    <p class="grid-hint">
      Click any recorded value to view its bounds, sources, and history.
    </p>
    ${renderGrid(f)}
  </details>
` : ''}

      <h2>Entries</h2>

      <div class="tools">
        <input type="search"
               id="fq"
               placeholder="Filter entries…"
               aria-label="Filter">

        <div class="entry-filters" role="group" aria-label="Entry type">
          <button type="button" data-filter="" aria-pressed="true">All</button>
          <button type="button" data-filter="exact" aria-pressed="false">Exact</button>
          <button type="button" data-filter="bounds" aria-pressed="false">Bounds only</button>
          <button type="button" data-filter="elementary" aria-pressed="false">Elementary</button>
        </div>
      </div>

      <div id="fentries"></div>
      <div id="entry-pagination" class="entry-pagination" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:12px 0 20px" hidden></div>

      ${(f.tables || []).map(tableHtml).join('')}
      ${(f.notes || []).length ? `
        <section class="family-notes">
          <h2>Notes</h2>

          ${f.notes.map(n => `
            <section id="note-${esc(n.id)}">
              <h3>${fmt(n.title)}</h3>
              <p>${fmt(n.text)}</p>
              ${n.src ? `
                <p class="meta">
                  Reference: ${srcLink(n.src)}
                </p>
              ` : ''}
            </section>
          `).join('')}
        </section>
      ` : ''}`;

    let st = '';
    let expanded = !!target;
    const entryLimit = 8;
    const setFilter = value => {
      st = value;
      view.querySelectorAll('.entry-filters button').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.filter === st));
      });
    };

    const run = () => {
      const q = $('#fq').value.trim().toLowerCase();


      const rows = (f.entries || [])
        .map((e, i) => [e, i])
        .filter(([e]) =>
          (!st || (st === 'elementary'
            ? [e, e.lower, e.upper].some(b => b && (b.attribution === 'elementary' || b.level === 'elementary'))
            : e.status === st)) &&
          matchesEntry(f, e, q)
        );

      const out = $('#fentries');

      clearMath(out);

      const rules = (f.rules || []).map((rule,i) => ({rule,i}));
      const matches = x => JSON.stringify(x).toLowerCase().includes(q);
      const ruleCards = st === 'bounds' ? [] : rules.filter(({rule}) => matches(rule)).map(({rule,i}) => `
        <details class="card entry-record" id="rule-${i}">
          <summary class="entry-summary"><span>${fmt(rule.label || 'Elementary identity')}</span></summary>
          <div class="entry-body">Elementary result · ${lv('proved')}</div>
        </details>`);
      const cards = [...ruleCards, ...rows.map(([e,i]) => entryCard(e, 'e-' + i))];
      const limited = !q && !st && cards.length > entryLimit;
      const visible = limited && !expanded ? cards.slice(0, entryLimit) : cards;
      out.innerHTML = visible.join('') || '<div class="slate">No entries found.</div>';
      const pagination = $('#entry-pagination');
      pagination.style.display = limited ? 'flex' : 'none';
      pagination.hidden = !limited;
      pagination.innerHTML = limited ? `
        <span class="meta" role="status">Showing ${visible.length} of ${cards.length} entries</span>
        <button type="button" class="btn" id="entry-toggle" aria-controls="fentries" aria-expanded="${expanded}">${expanded ? 'Show less' : 'Show all entries'}</button>` : '';
      if (limited) {
        $('#entry-toggle').addEventListener('click', () => {
          expanded = !expanded;
          run();
          $('#entry-toggle').focus({preventScroll: true});
          if (!expanded) $('#entry-pagination').scrollIntoView({block: 'nearest'});
        });
      }

      typeset(out);
    };

    $('#fq').addEventListener('input', run);
    view.querySelectorAll('.entry-filters button').forEach(button => {
      button.addEventListener('click', () => {
        setFilter(button.dataset.filter);
        run();
      });
    });

    run();
    if (target) {
      const el = document.getElementById(target);
      if (el) {
        if (el.tagName === 'DETAILS') {
          el.open = true;
          const history = el.querySelector('.entry-body details');
          if (history) history.open = true;
        }
        mathQueue.then(() => {
          if (el.isConnected) el.scrollIntoView({block: 'center'});
        });
      }
    }

    const gr = $('.grid');

    if (gr) {
      gr.addEventListener('click', ev => {
        const b = ev.target.closest('button.cell');

        if (!b) return;

        $('#fq').value = '';
        setFilter('');
        expanded = true;

        run();

        const el = document.getElementById(b.dataset.a);

        if (el) {
          if (el.tagName === 'DETAILS') el.open = true;
          el.scrollIntoView({
            behavior: 'smooth',
            block: 'center'
          });
        }
      });
    }
  }

  /* ---------- sources ---------- */

  function viewSources() {
    document.title = 'Sources · ' + SITE.title;
    const groups = FAMS.map(f => {
      const refs = new Map();
      const base = '#/f/' + encodeURIComponent(f.id);
      function collect(obj, label, target) {
        const keys = new Set();
        function walk(x) {
          if (typeof x === 'string') {
            for (const m of x.matchAll(/\[\[([\w-]+)\]\]/g)) keys.add(m[1]);
          } else if (x && typeof x === 'object') {
            if (x.src) keys.add(x.src);
            Object.values(x).forEach(walk);
          }
        }
        walk(obj);
        for (const k of keys) {
          if (!Object.hasOwn(SRC, k)) continue;
          if (!refs.has(k)) refs.set(k, new Map());
          if (label) refs.get(k).set(target || label, {label, target});
        }
      }
      collect(f.description);
      (f.entries || []).forEach((e,i) => collect(e, '$' + e.id + '$', 'e-' + i));
      (f.rules || []).forEach((r,i) => collect(r, r.label || 'Elementary identity', 'rule-' + i));
      (f.notes || []).forEach(n => collect(n, n.title, 'note-' + n.id));
      (f.general || []).forEach(g => collect(g, g.id));
      (f.tables || []).forEach(t => collect(t, t.title));
      const sorted = [...refs].sort(([a],[b]) => {
        const key = k => (SRC[k].short || SRC[k].cite || '').replace(/^(?:[A-Z]\.\s*)+/, '');
        return key(a).localeCompare(key(b));
      });
      return {f, base, sorted};
    });
    view.innerHTML = `
      <header class="sources-header"><h1>Sources</h1>
        <p class="lede">Bibliography of results recorded in the registry.</p>
      </header>
      <div class="tools">
        <input type="search" id="sq" placeholder="Search by author, title, or year…" aria-label="Search sources">
        <div class="entry-filters" role="group" aria-label="Source type">
          ${[['','All'],['paper','Papers'],['book','Books'],['other','Other']].map(([value,label]) => `<button type="button" data-filter="${value}" aria-pressed="${!value}">${label}</button>`).join('')}
        </div>
      </div>
      <div id="source-results"></div>`;
    let filter = '';
    const expanded = new Set();
    const collapsed = new Set();
    const limit = 8;
    const kind = s => ['paper','book'].includes(s.type) ? s.type : 'other';
    const authors = s => Array.isArray(s.authors) ? s.authors.join(', ') : (s.authors || '');
    const normalize = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const run = () => {
      const q = normalize($('#sq').value.trim());
      const out = $('#source-results');
      clearMath(out);
      out.innerHTML = groups.map(({f,base,sorted}, index) => {
        const rows = sorted.filter(([k]) => {
          const s = SRC[k];
          const haystack = normalize([s.short,s.cite,s.title,authors(s),s.year,s.publication].join(' '));
          return (!filter || kind(s) === filter) && q.split(/\s+/).every(word => haystack.includes(word));
        });
        if (!rows.length) return '';
        const limited = !q && !filter && rows.length > limit;
        const all = expanded.has(index);
        const visible = limited && !all ? rows.slice(0,limit) : rows;
        return `<details class="grid-panel source-family" data-group="${index}" ${q || filter || !collapsed.has(index) ? 'open' : ''}>
          <summary>${esc(f.title)} <span class="meta">(${rows.length})</span></summary>
          <div class="source-list" id="source-list-${index}">${visible.map(([k,related]) => {
            const source = SRC[k];
            const links = [...related.values()].map(({label,target}) => target
              ? `<a href="${esc(base + '/' + encodeURIComponent(target))}">${fmt(label)}</a>` : fmt(label));
            const structured = !!source.title;
            const publication = [source.publication,source.year].filter(Boolean).join(' · ');
            const url = /^https?:\/\//i.test(source.url || '') ? source.url : '';
            return `<article class="source-record">
              <div class="source-heading"><div class="source-title">${fmt(source.title || source.cite || source.short)}</div>
                ${url ? `<a class="source-external" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${kind(source)==='paper'?'View paper':kind(source)==='book'?'View book':'View source'} ↗</a>` : ''}</div>
              ${structured && authors(source) ? `<div class="source-authors meta">${esc(authors(source))}</div>` : ''}
              ${structured && publication ? `<div class="source-publication meta">${fmt(publication)}</div>` : ''}
              ${links.length ? `<div class="source-related meta">Related: ${links.join(' · ')}</div>` : ''}
            </article>`;
          }).join('')}</div>
          ${limited ? `<div class="entry-pagination source-pagination"><span class="meta" role="status">Showing ${visible.length} of ${rows.length} sources</span><button type="button" class="btn source-toggle" data-group="${index}" aria-controls="source-list-${index}" aria-expanded="${all}">${all?'Show less':'Show all sources'}</button></div>` : ''}
        </details>`;
      }).join('') || '<p class="empty">No matching sources.</p>';
      out.querySelectorAll('.source-family').forEach(section => {
        section.querySelector('summary').addEventListener('click', () => {
          const index = Number(section.dataset.group);
          if (section.open) collapsed.add(index); else collapsed.delete(index);
        });
      });
      out.querySelectorAll('.source-toggle').forEach(button => {
        button.addEventListener('click', () => {
          const index = Number(button.dataset.group);
          if (expanded.has(index)) expanded.delete(index); else expanded.add(index);
          collapsed.delete(index);
          run();
          const next = out.querySelector(`.source-toggle[data-group="${index}"]`);
          if (next) { next.focus({preventScroll:true}); if (!expanded.has(index)) next.scrollIntoView({block:'nearest'}); }
        });
      });
      typeset(out);
    };
    $('#sq').addEventListener('input', run);
    view.querySelectorAll('.entry-filters button').forEach(button => {
      button.addEventListener('click', () => {
        filter = button.dataset.filter;
        view.querySelectorAll('.entry-filters button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === filter)));
        run();
      });
    });
    run();
  }

  /* ---------- contribute ---------- */

  function viewContribute() {
    document.title = 'Contribute · ' + SITE.title;

    const endpoint = 'https://formspree.io/f/mkjbwbpq';

    view.innerHTML = `
      <header>
        <h1>Contribute</h1>

        <p class="lede">
          Submit an improved bound, propose a Ramsey number
          that isn't listed, or flag a correction.
          A maintainer checks every submission against its
          source before it appears in the registry.
        </p>
      </header>

      <form id="cf" class="card cform" novalidate>

        <label for="f-type">What are you submitting?</label>

        <select id="f-type">
          <option value="update">
            Update a bound on an existing number
          </option>

          <option value="new">
            Propose a new Ramsey number
          </option>

          <option value="correction">
            Correction or other
          </option>
        </select>

        <label for="f-q">Ramsey number</label>

        <input id="f-q"
               type="text"
               placeholder="R(5,5), or multicolor R(3,3,4)"
               autocomplete="off">

        <div class="row2">
          <div>
            <label for="f-lo">Lower bound</label>

            <input id="f-lo"
                   type="text"
                   placeholder="e.g. 43"
                   autocomplete="off">
          </div>

          <div>
            <label for="f-up">Upper bound</label>

            <input id="f-up"
                   type="text"
                   placeholder="e.g. 46"
                   autocomplete="off">
          </div>
        </div>

        <p class="hint">
          For an exact value, enter it in both boxes.
          Leave a box empty if you aren't changing that side.
        </p>

        <label for="f-src">Source</label>

        <input id="f-src"
               type="text"
               placeholder="arXiv ID, DOI, or URL"
               autocomplete="off">

        <label for="f-how">How is it established?</label>

        <select id="f-how">
          <option>Proof in the source</option>

          <option>
            Computer-assisted (certificate available)
          </option>

          <option>
            Quoted from another paper or survey
          </option>
        </select>

        <label for="f-notes">
          Certificate link or notes
          <span class="opt">(optional)</span>
        </label>

        <textarea id="f-notes"
                  rows="4"
                  placeholder="Where in the paper, what the previous record was, a link to verification code…"></textarea>

        <label for="f-credit">
          Name or handle for credit
          <span class="opt">(optional)</span>
        </label>

        <input id="f-credit"
               type="text"
               autocomplete="off">

        <div id="cerr" class="cerr" role="alert"></div>

      <div class="btns">
        <button type="submit" class="btn primary" id="f-send">
          Send contribution
        </button>
      </div>
      <p id="csuccess" role="status" aria-live="polite"></p>
      </form>`;

    const val = id => $('#f-' + id).value.trim();

    const TYPES = {
      update: 'update',
      new: 'new number',
      correction: 'correction'
    };

    const gather = () => ({
      type: val('type'),
      q: val('q'),
      lo: val('lo'),
      up: val('up'),
      src: val('src'),
      how: $('#f-how').value,
      notes: val('notes'),
      credit: val('credit')
    });

    const build = d => {
      const label = {
        update: 'Update a bound',
        new: 'Propose a new Ramsey number',
        correction: 'Correction or other'
      }[d.type];

      const L = [
        `Type: ${label}`,
        `Ramsey number: ${d.q || '(not given)'}`
      ];

      if (d.lo) L.push(`Lower bound: ${d.lo}`);
      if (d.up) L.push(`Upper bound: ${d.up}`);

      L.push(
        `Source: ${d.src || '(not given)'}`,
        `How established: ${d.how}`
      );

      if (d.credit) L.push(`Credit: ${d.credit}`);

      if (d.notes) {
        L.push('', 'Notes / certificate:', d.notes);
      }

      return {
        title: `[${TYPES[d.type]}] ${d.q || 'Ramsey number'}`,
        body: L.join('\n')
      };
    };

    const check = d => {
      if (!d.q) {
        return 'Please say which Ramsey number this is about.';
      }

      if (!d.src) {
        return 'A source is required: an arXiv ID, DOI, or URL.';
      }

      if (d.type !== 'correction' && !d.lo && !d.up) {
        return 'Enter a lower bound, an upper bound, or both.';
      }

      if (d.type === 'correction' && !d.notes) {
        return 'Please describe the correction in the notes box.';
      }

      return '';
    };

    const form = $('#cf');
    const err = $('#cerr');

    form.addEventListener('input', () => {
      err.textContent = '';
    });

     form.addEventListener('submit', async ev => {
  ev.preventDefault();

  const d = gather();
  const msg = check(d);
  const success = $('#csuccess');
  const button = $('#f-send');

  err.textContent = '';
  success.textContent = '';

  if (msg) {
    err.textContent = msg;
    return;
  }

  const m = build(d);

  button.disabled = true;
  button.textContent = 'Sending…';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        subject: m.title,
        message: m.body,
        ...d
      })
    });

    if (!response.ok) {
      throw new Error('Submission failed');
    }

    form.reset();

    success.textContent =
      'Thank you! Your contribution has been submitted successfully.';

    success.style.color = 'var(--exact)';

  } catch (error) {
    err.textContent =
      'Unable to send your contribution. Please try again.';
  } finally {
    button.disabled = false;
    button.textContent = 'Send contribution';
  }
});
  }

  /* ---------- router ---------- */

  function route() {
    const [a, b, target] = location.hash
      .replace(/^#\/?/, '')
      .split('/');

    window.scrollTo({ top: 0 });
    const f = FAMS.find(x => x.id === b);
    clearMath(view);

    if (a === 'f' && f) {
      viewFamily(f, target ? decodeURIComponent(target) : null);
    } else if (a === 'sources') {
      viewSources();
    } else if (a === 'contribute') {
      viewContribute();
    } else {
      viewHome();
    }

    typeset(view);
  }

  window.addEventListener('hashchange', route);

  /* ---------- last updated ---------- */

  function updateFooter(site) {
    const foot = $('#foot');

    foot.textContent = site.footer || '';

    if (!site.repo) return;

    fetch(
      `https://api.github.com/repos/${site.repo}/commits?per_page=1`
    )
      .then(r => {
        if (!r.ok) {
          throw new Error('Unable to fetch update date');
        }

        return r.json();
      })
      .then(commits => {
        if (!commits.length) return;

        const date = new Date(
          commits[0].commit.committer.date
        );

        const formatted = date.toLocaleDateString(
          'en-US',
          {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
          }
        );

        foot.textContent =
          (site.footer ? site.footer + ' · ' : '') +
          'Last updated ' + formatted;
      })
      .catch(err => {
        console.warn('Footer date unavailable:', err);
      });
  }

  /* ---------- initialize ---------- */

  Promise.all([
    j('site.json'),
    j('data/sources.json'),
    j('data/index.json')
  ])
    .then(async ([site, src, idx]) => {
      SITE = site;
      SRC = src;

      $('#brand').textContent = site.title;

      updateFooter(site);

      FAMS = await Promise.all(
        (idx.families || []).map(
          x => j('data/' + x.file)
        )
      );

      FAMS = FAMS.map(f => {
        if (f.id !== 'hales-jewett') return f;
        const rules = [
          {when: {k: 1}, value: 1, label: '$HJ(1;r)=1$'},
          {when: {r: 1}, value: 1, label: '$HJ(k;1)=1$'},
          {when: {k: 2}, valueParam: 'r', label: '$HJ(2;r)=r$'}
        ];
        const normalized = {...f, rules};
        normalized.entries = (f.entries || []).filter(e => {
          const rule = ruleValue(normalized, e.params || {});
          if (!rule || e.status !== 'exact') return true;
          return String(e.lower?.value ?? e.upper?.value) !== String(rule.value);
        });
        return normalized;
      });

      route();
    })
    .catch(err => {
      view.innerHTML = `
        <div id="err">
          Could not load site data: ${esc(err.message)}.

          If you opened this file directly, serve the folder
          instead using <code>python3 -m http.server</code>,
          then visit http://localhost:8000.
        </div>`;
    });

})();
