/* global tableau, TPRules, TPExport, TPMergeConfig, TPDefaults, TPRowPx */
(function () {
  'use strict';

  const R = window.TPRules;
  const $ = id => document.getElementById(id);
  let cfg, cols, params, sheet, legacyAtOpen = false, splitShown = false, savedSort = null, srcValues = {}, splitInfo = null, tpsPalettes = [];
  const MIX_PALETTE = ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac'];
  const TAB_KEY = 'totals-table-format-tab';
  const HEX = /^#[0-9a-f]{6}$/i;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  function showTab(name) {
    document.querySelectorAll('[role="tab"]').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    document.querySelectorAll('[role="tabpanel"]').forEach(p => { p.hidden = p.id !== 'tab-' + name; });
    document.querySelector('main').scrollTop = 0;
    // The next time Format opens in this browser it starts on this tab.
    try { localStorage.setItem(TAB_KEY, name); } catch (e) { /* storage blocked */ }
    if (name === 'columns') renderColumns();
    if (name === 'rules') renderRules();
    if (name === 'formatting') renderFormatting();
    if (name === 'style') renderStyle();
  }

  // ---------- display + download ----------

  // Settings that only work with another one on are greyed out (their values are kept) while it's off.
  function dimDependents() {
    for (const [id, parent] of [['filterMode', 'showFilters'], ['filterLists', 'showFilters'], ['viewerWeights', 'allowViewerLayout']]) {
      const off = !$(parent).checked;
      $(id).disabled = off;
      $(id).closest('label').classList.toggle('dim', off);
    }
    // Date levels are for the filter row's date ranges.
    const noRow = !$('showFilters').checked;
    $('dateLevelBox').classList.toggle('dim', noRow);
    $('dateLevels').querySelectorAll('select').forEach(x => { x.disabled = noRow; });
  }

  // One picker per date field on the sheet. Levels its dates don't fit can't be picked, unless already saved.
  const LEVEL_TEXT = { exact: 'Exact dates', week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year' };
  function renderDateLevels() {
    const info = (splitInfo && splitInfo.dateLevels) || {};
    const keys = Object.keys(info);
    $('dateLevelBox').hidden = !keys.length;
    $('dateLevels').innerHTML = keys.map((k, i) => {
      const d = info[k], set = (cfg.dateLevels || {})[k] || '';
      const opt = u => { const fits = u === 'exact' || d.fits.includes(u); return `<option value="${u}"${u === set ? ' selected' : ''}${fits || u === set ? '' : ' disabled'}>${LEVEL_TEXT[u]}${fits ? '' : ' (dates don\'t fit)'}</option>`; };
      const warn = set && set !== 'exact' && !d.fits.includes(set) ? ` <span class="small lvlwarn">Its dates don't all fit ${LEVEL_TEXT[set].toLowerCase()}s right now, so they match exactly.</span>` : '';
      const shown = (cols.find(c => c.key === k) || {}).shown;
      return `<label class="field">${esc(nameOf(k) + (shown ? ' (now showing ' + shown + ')' : ''))} <select data-k="${esc(k)}" id="dateLevel${i}"><option value="">Automatic (${d.auto ? LEVEL_TEXT[d.auto].toLowerCase() : 'exact dates'})</option>${['exact', 'week', 'month', 'quarter', 'year'].map(opt).join('')}</select>${warn}</label>`;
    }).join('');
  }

  function fillSimple() {
    $('showFilters').checked = cfg.showFilters;
    $('filterMode').value = cfg.filterMode;
    $('filterLists').checked = !!cfg.filterLists;
    renderDateLevels();
    dimDependents();
    $('showSearch').checked = cfg.showSearch;
    $('showTooltips').checked = cfg.showTooltips;
    $('allowViewerLayout').checked = cfg.allowViewerLayout;
    $('viewerWeights').checked = !!cfg.viewerWeights;
    $('totalsShow').checked = cfg.totals.show;
    $('totalsLocation').value = cfg.totals.location;
    $('subtotalsPos').value = cfg.totals.subtotals === 'below' ? 'below' : 'above';
    $('totalsLabel').value = cfg.totals.label || '';
    $('skipSingle').checked = !!cfg.totals.skipSingle;
    dimDependents();
    // "Freeze up to here" can freeze more columns than the list offers; add that choice so Save keeps it.
    const fz = String(cfg.layout.freeze);
    if (!Array.from($('freeze').options).some(o => o.value === fz)) $('freeze').add(new Option('First ' + fz + ' columns', fz));
    $('freeze').value = fz;
    $('autoHideNone').checked = cfg.autoHideNone;
    $('lastValues').value = cfg.lastRows.values || '';
    $('lastAlways').checked = !!cfg.lastRows.always;
    $('nullString').value = cfg.nullText.string;
    $('nullNumber').value = cfg.nullText.number;
    $('nullDate').value = cfg.nullText.date;
    document.querySelectorAll('input[name="formats"]').forEach(r => { r.checked = r.value === cfg.export.formats; });
    $('excelTotals').checked = cfg.export.excelTotals;
    $('subtotals').checked = cfg.export.subtotals;
    $('infoSheet').checked = !!cfg.export.infoSheet;
    $('filename').value = cfg.export.filename;
    preview();
  }

  function readSimple() {
    readStyle();
    readSplit();
    cfg.showFilters = $('showFilters').checked;
    cfg.filterMode = $('filterMode').value;
    cfg.filterLists = $('filterLists').checked;
    cfg.dateLevels = {};
    $('dateLevels').querySelectorAll('select').forEach(s => { if (s.value) cfg.dateLevels[s.dataset.k] = s.value; });
    cfg.showSearch = $('showSearch').checked;
    cfg.showTooltips = $('showTooltips').checked;
    cfg.allowViewerLayout = $('allowViewerLayout').checked;
    cfg.viewerWeights = $('viewerWeights').checked;
    cfg.totals = { show: $('totalsShow').checked, location: $('totalsLocation').value, label: $('totalsLabel').value.trim().slice(0, 40), skipSingle: $('skipSingle').checked, subtotals: $('subtotalsPos').value === 'below' ? 'below' : 'above' };
    const fz = $('freeze').value;
    cfg.layout.freeze = fz === 'auto' ? 'auto' : Number(fz);
    cfg.autoHideNone = $('autoHideNone').checked;
    cfg.lastRows = { values: $('lastValues').value.trim(), always: $('lastAlways').checked };
    cfg.nullText = { string: $('nullString').value, number: $('nullNumber').value, date: $('nullDate').value };
    const f = document.querySelector('input[name="formats"]:checked');
    cfg.export = {
      formats: f ? f.value : 'excel',
      excelTotals: $('excelTotals').checked,
      subtotals: $('subtotals').checked,
      infoSheet: $('infoSheet').checked,
      filename: $('filename').value.trim() || '{sheet} {date}'
    };
  }

  function preview() {
    const p = {};
    params.forEach(n => { p[n] = '…'; });
    $('filePreview').textContent = TPExport.buildFileName($('filename').value, { sheet, params: p }, 'xlsx');
  }

  // ---------- columns ----------

  function rulesDoc() { return cfg.rules && cfg.rules.doc; }

  function resolvesHtml(c) {
    const t = R.resolveTotal(c, cols, rulesDoc(), cfg.totalOverrides[c.key], cfg.totalsDefaults);
    if (!c.isNum && t.type === 'none') return '<span class="src">No total</span>';
    if (t.unset) return '<span class="unset">Not set</span><div class="prob">Totals Table can\'t tell how this column totals, so its total is blank until you choose. For a ratio, choose Ratio and its two fields.</div>';
    const src = t.source === 'override' ? 'set here' : t.source === 'rule' ? t.label : 'default';
    const named = cols.map(x => ({ key: x.key, name: pickName(x) }));
    return esc(R.describeTotal(t, named)) + ' <span class="src">(' + esc(src) + ')</span>' + (t.problem || t.note ? '<div class="prob">' + esc(t.problem || t.note) + '</div>' : '');
  }

  // Number columns that share a name (SUM(Sales) and AVG(Sales) both show as Sales) are told apart by their field.
  function pickName(c) {
    return c.isNum && cols.filter(x => x.isNum && x.name.toLowerCase() === c.name.toLowerCase()).length > 1 ? c.key : c.name;
  }

  function numOptions(selected) {
    return '<option value="">Choose…</option>' + cols.filter(c => c.isNum).map(c => `<option value="${esc(c.key)}"${c.key === selected ? ' selected' : ''}>${esc(pickName(c))}</option>`).join('');
  }

  // Web-address columns are clickable by default; any text column can link to one of them instead.
  function linkCell(c, i) {
    const l = cfg.links[c.key] || {};
    if (c.isUrl) {
      return `<select data-i="${i}" data-k="urlMode" aria-label="Link display for ${esc(c.name)}">
          <option value="on"${l.mode !== 'off' ? ' selected' : ''}>Clickable</option>
          <option value="off"${l.mode === 'off' ? ' selected' : ''}>Not clickable</option>
        </select>` + (l.mode !== 'off' ? `<label class="linktext">Link text <input type="text" data-i="${i}" data-k="urlLabel" value="${esc(l.label || '')}" placeholder="Optional, e.g. View"></label><div class="hint">Blank shows the full address.</div>` : '');
    }
    if (c.isNum) return '<span class="muted">—</span>';
    const urlCols = cols.filter(x => x.isUrl);
    if (!urlCols.length) return '<span class="muted">No web-address fields</span>';
    return `<select data-i="${i}" data-k="linkTo" aria-label="Link ${esc(c.name)} to">
        <option value="">No link</option>
        ${urlCols.map(u => `<option value="${esc(u.key)}"${l.linkTo === u.key ? ' selected' : ''}>Link to ${esc(u.name)}</option>`).join('')}
      </select>`;
  }

  // ---------- split rows ----------

  function renderSplit() {
    splitShown = true;
    const sp = cfg.split;
    const text = cols.filter(c => !c.isNum);
    $('splitField').innerHTML = '<option value="">None</option>' + text.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('');
    $('splitField').value = text.some(c => c.key === sp.field) ? sp.field : '';
    keepGone('splitField', sp.field);
    $('splitChart').value = sp.chart === 'bar' ? 'bar' : 'pie';
    const nums = cols.filter(c => c.isNum);
    $('splitMeasure').innerHTML = '<option value="">First column that adds up</option>' + nums.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('');
    $('splitMeasure').value = nums.some(c => c.key === sp.measure) ? sp.measure : '';
    keepGone('splitMeasure', sp.measure);
    const vals = srcValues[$('splitField').value] || [];
    // A saved choice the list can't show (past 60 values, or gone from the data for now) stays, so Save doesn't drop it.
    const keep = savedSort && savedSort.sortBy && savedSort.field === $('splitField').value && !vals.includes(savedSort.sortBy) ? savedSort.sortBy : null;
    $('splitSortBy').innerHTML = '<option value="">The largest value overall</option>' + vals.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('') + (keep ? `<option value="${esc(keep)}">${esc(keep)} (saved)</option>` : '');
    $('splitSortBy').value = vals.includes(sp.sortBy) || (keep && sp.sortBy === keep) ? sp.sortBy : '';
    const on = !!$('splitField').value;
    ['splitChart', 'splitMeasure', 'splitSortBy'].forEach(id => { $(id).disabled = !on; });
    $('splitNote').textContent = on ? splitNotes($('splitField').value, vals).join(' ') : '';
    renderScope();
    renderTrend();
    renderDetails();
  }

  function isDateField(key) {
    return !!key && !!splitInfo && Array.isArray(splitInfo.dateKeys) && splitInfo.dateKeys.includes(key);
  }

  const nameOf = k => (cols.find(c => c.key === k) || {}).name || R.normName(k);

  // A saved field that has left the sheet stays chosen, so opening and saving Format never drops it.
  function keepGone(id, v) {
    if (!v || cols.some(c => c.key === v)) return;
    $(id).add(new Option(nameOf(v) + ' (not on the sheet)', v));
    $(id).value = v;
  }

  // How a number combines when rows do: its totals rule as set right now, '' when it can't.
  function rollType(c) {
    const t = R.resolveTotal(c, cols, rulesDoc(), cfg.totalOverrides[c.key], 'safe');
    if (t.type === 'ratio') return t.numKey && t.denKey ? 'ratio' : '';
    return ['sum', 'min', 'max', 'wavg'].includes(t.type) ? t.type : '';
  }

  // Which numbers go blank once rows combine, and what to do about it.
  function blankNote() {
    const bad = cols.filter(c => c.isNum && !rollType(c)).map(pickName);
    return bad.length ? 'On rows that combine, ' + bad.join(', ') + (bad.length > 1 ? ' go' : ' goes') + ' blank, because averages, counts and numbers with no total set can\'t be combined. If one is a ratio, set its Total to Ratio (A ÷ B) in the list below.' : '';
  }

  // Fields that can mark rows: text fields with at most three values (True/False, Current/blank), other than the split
  // field. A saved choice stays listed.
  function flagFields() {
    const on = (splitInfo && splitInfo.onCounts) || null;
    return cols.filter(c => !c.isNum && !isDateField(c.key) && c.key !== cfg.split.field && (!on || c.key in on || c.key === cfg.scope || c.key === cfg.trend.window));
  }

  function renderScope() {
    const flags = flagFields();
    $('scopeField').innerHTML = '<option value="">All rows on the sheet</option>' + flags.map(c => `<option value="${esc(c.key)}">Only rows where ${esc(c.name)} is True or Current</option>`).join('');
    $('scopeField').value = flags.some(c => c.key === cfg.scope) ? cfg.scope : '';
    keepGone('scopeField', cfg.scope);
    const on = !!$('scopeField').value;
    const n = on && splitInfo && splitInfo.onCounts ? splitInfo.onCounts[cfg.scope] : null;
    $('scopeNote').textContent = !on ? '' : (n != null ? n.toLocaleString() + ' of ' + splitInfo.source.toLocaleString() + ' sheet rows are True or Current. ' : '') +
      (n === 0 ? 'None are, so the table is empty; check the field\'s values.' : 'Other text fields on the sheet still make rows of their own; a True/False field that isn\'t used here or as the trend rows splits each row in two.');
  }

  function renderTrend() {
    const tr = cfg.trend;
    const dates = cols.filter(c => !c.isNum && isDateField(c.key) && c.key !== cfg.split.field);
    $('trendField').innerHTML = '<option value="">None</option>' + dates.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('');
    $('trendField').value = dates.some(c => c.key === tr.field) ? tr.field : '';
    keepGone('trendField', tr.field);
    $('trendChart').value = tr.chart === 'cols' ? 'cols' : 'line';
    const nums = trendFits();
    // A trend column saved without a number shows the one the table uses: the first Sum, else the first ratio.
    const first = (nums.find(c => rollType(c) === 'sum') || nums[0] || {}).key;
    const picked = new Set(tr.columns.map(k => k || first));
    const gone = tr.columns.filter(k => k && !nums.some(c => c.key === k));
    $('trendCols').innerHTML = nums.length || gone.length ? nums.map(c => `<label><input type="checkbox" value="${esc(c.key)}"${picked.has(c.key) ? ' checked' : ''}> ${esc(pickName(c))}</label>`).join('') +
      gone.map(k => `<label><input type="checkbox" value="${esc(k)}" checked> ${esc(nameOf(k))} (${cols.some(c => c.key === k) ? 'needs a Sum or Ratio total' : 'not on the sheet'})</label>`).join('') : '<span class="muted small">No number on the sheet totals as a Sum or a ratio.</span>';
    const flags = flagFields().filter(c => c.key !== cfg.scope);
    $('trendWindow').innerHTML = '<option value="">All rows on the sheet</option>' + flags.map(c => `<option value="${esc(c.key)}">Rows where ${esc(c.name)} is True or Current</option>`).join('');
    $('trendWindow').value = flags.some(c => c.key === tr.window) ? tr.window : '';
    keepGone('trendWindow', tr.window);
    $('trendSortBy').value = tr.sortBy === 'change' ? 'change' : '';
    $('trendScale').value = tr.scale === 'shared' ? 'shared' : '';
    $('trendEmpty').value = tr.empty === 'zero' ? 'zero' : '';
    const on = !!$('trendField').value;
    ['trendChart', 'trendWindow', 'trendSortBy', 'trendScale', 'trendEmpty', 'trendLinesAdd', 'trendLinesOff'].forEach(id => { $(id).disabled = !on; });
    $('trendCols').querySelectorAll('input').forEach(x => { x.disabled = !on; });
    $('trendBeside').checked = !!tr.beside;
    $('trendChange').value = tr.change === 'step' ? 'step' : '';
    ['trendBeside', 'trendChange'].forEach(id => { $(id).disabled = !on; });
    // Numbers that show a change say which direction is good; without a choice the arrow has no color.
    const chg = nums.filter(c => ((cfg.columnTypes[c.key] || {}).lines || []).some(l => l.field === '__tchg:' + c.key || (tr.beside && l.field === '__tline:' + c.key)));
    $('trendTones').innerHTML = (chg.length ? '<span class="field">Which direction is good?</span>' : '') + chg.map(c => `<label class="field">${esc(pickName(c))} <select data-k="${esc(c.key)}"${on ? '' : ' disabled'}><option value="">No color</option><option value="up"${tr.tone[c.key] === 'up' ? ' selected' : ''}>Up is good</option><option value="down"${tr.tone[c.key] === 'down' ? ' selected' : ''}>Down is good</option></select></label>`).join('');
    $('trendNote').textContent = on ? trendNotes($('trendField').value).join(' ') : (splitInfo && !(splitInfo.dateKeys || []).length ? 'No date field is on the sheet yet.' : '');
  }

  // Row details: any field can go in the panel, except one that already has another job.
  function renderDetails() {
    const d = cfg.details;
    const busy = [cfg.split.field, cfg.trend.field, cfg.scope, cfg.trend.window].filter(Boolean);
    const can = cols.filter(c => !busy.includes(c.key) || d.fields.includes(c.key));
    const gone = d.fields.filter(k => !cols.some(c => c.key === k));
    $('detailsOn').checked = d.on;
    $('detailFields').innerHTML = can.map(c => `<label><input type="checkbox" value="${esc(c.key)}"${d.fields.includes(c.key) ? ' checked' : ''}${d.on ? '' : ' disabled'}> ${esc(pickName(c))}</label>`).join('') +
      gone.map(k => `<label><input type="checkbox" value="${esc(k)}" checked${d.on ? '' : ' disabled'}> ${esc(nameOf(k))} (not on the sheet)</label>`).join('');
    const by = cols.filter(c => !c.isNum && c.key !== cfg.scope && c.key !== cfg.trend.window);
    $('detailBy').innerHTML = '<option value="">None</option>' + by.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('');
    $('detailBy').value = by.some(c => c.key === d.by) ? d.by : '';
    keepGone('detailBy', d.by);
    $('detailBy').disabled = !d.on;
    $('detailNote').textContent = d.on ? detailNotes(can).join(' ') : '';
  }

  // What picking these fields does to the rest of the table.
  function detailNotes(can) {
    const d = cfg.details, out = [], names = a => a.map(k => nameOf(k)).join(', ');
    const gone = d.fields.concat(d.by).filter((k, n, a) => k && a.indexOf(k) === n && cols.some(c => c.key === k));
    const text = gone.filter(k => cols.some(c => c.key === k && !c.isNum));
    if (text.length) out.push('Rows that differ only by ' + names(text) + ' combine into one.');
    if (text.length && blankNote()) out.push(blankNote());
    if (text.length && !can.some(c => !c.isNum && !gone.includes(c.key))) out.push('No text field is left in the table, so every row combines into one. Keep at least one out of the details.');
    const groups = cfg.layout.groupBy ? [].concat(cfg.layout.groupBy) : [], lost = gone.filter(k => groups.includes(k));
    if (lost.length) out.push('Subtotals by ' + names(lost) + ' stop.');
    const hosts = d.fields.filter(k => ((cfg.columnTypes[k] || {}).lines || []).length && cols.some(c => c.key === k));
    if (hosts.length) out.push(names(hosts) + (hosts.length > 1 ? ' take the lines under them' : ' takes the lines under it') + ' out of the table.');
    const under = d.fields.filter(k => hostOf(k) && !d.fields.includes(hostOf(k)));
    if (under.length) out.push(names(under) + (under.length > 1 ? ' are' : ' is') + ' no longer a line under ' + names(under.map(hostOf).filter((k, n, a) => a.indexOf(k) === n)) + '.');
    const sorted = [].concat(cfg.layout.sort || [], cfg.layout.topN || []).map(x => x && x.key).filter((k, n, a) => gone.includes(k) && a.indexOf(k) === n);
    if (sorted.length) out.push('Sorting and Top N by ' + names(sorted) + ' stop.');
    const linked = text.filter(k => Object.values(cfg.links).some(l => l && l.linkTo === k));
    if (linked.length) out.push('Columns that link to ' + names(linked) + ' lose their link.');
    if (!gone.length) out.push('Pick extra fields or a breakdown. Without them the panel shows only the row\'s charts, if it has any.');
    return out;
  }

  // Numbers a trend can show: those that total as a Sum or a ratio.
  function trendFits() {
    return cols.filter(c => c.isNum && ['sum', 'ratio'].includes(rollType(c)));
  }

  // Trend lines under columns: added under every sum or ratio column with a free line, or all removed.
  function trendLines(add) {
    let n = 0;
    const skipped = [];
    for (const c of trendFits()) {
      const key = '__tline:' + c.key;
      const t = cfg.columnTypes[c.key] || { lines: [] };
      const have = t.lines.map(l => l.field);
      if (!add) { if (have.includes(key)) { setLines(c, have.filter(f => f !== key), t.header); n++; } continue; }
      if (have.includes(key) || hostOf(c.key)) continue;
      if (have.length >= 2) { skipped.push(c.name); continue; }
      setLines(c, have.concat(key), t.header);
      n++;
    }
    const most = Math.max(1, ...Object.values(cfg.columnTypes).map(t => t.lines.length + 1));
    renderColumns();
    // Said after the columns redraw, which rewrites the trend notes.
    $('trendNote').textContent = (add ? (n ? 'Added a trend line under ' + n + (n === 1 ? ' column. ' : ' columns. ') + ensureHeight(most) : 'Nothing added.') + (skipped.length ? ' Skipped ' + skipped.join(', ') + ', which already ' + (skipped.length === 1 ? 'has' : 'have') + ' two lines.' : '')
      : n ? 'Removed ' + n + (n === 1 ? ' trend line.' : ' trend lines.') : 'No trend lines to remove.');
  }

  // Whether a trend has a number to show, and whether it has too many periods to read.
  function trendNotes(field) {
    const out = [];
    const nv = (splitInfo && splitInfo.nValues && splitInfo.nValues[field]) || 0;
    if (nv > 60) out.push('This field has ' + nv.toLocaleString() + ' periods. The trend still draws, but columns get thin and the line busy; consider a coarser date level, such as months instead of weeks.');
    const fits = trendFits(), ratios = fits.filter(c => rollType(c) === 'ratio');
    if (!fits.length) out.push('No number on the sheet totals as a Sum or a ratio, so there is nothing to show. Add one, such as SUM(Sales).');
    else if (ratios.length) out.push('A ratio\'s trend is worked out from its parts in each period; ' + (cfg.trend.empty === 'zero' ? 'a period with no value shows as 0.' : 'a period with no value shows a gap.'));
    if (blankNote()) out.push(blankNote());
    if (cfg.trend.beside && !Object.keys(cfg.columnTypes).some(k => cfg.columnTypes[k].lines.some(l => l.field === '__tline:' + k))) out.push('No column has a trend line under it yet, so there is no change to show beside one. Add trend lines above.');
    if (cfg.scope && !cfg.trend.window) out.push('The trend uses every row on the sheet, including those the number columns leave out.');
    if (!cfg.scope) out.push('For a trend over more dates than the numbers report, such as 6 weeks for a 1-week table, see "Trends with two date ranges" in How to use Totals Table, linked at the top.');
    return out;
  }

  // What the split does to the rows, whether the chart has a number to split, and whether its colors repeat.
  function splitNotes(field, vals) {
    const out = [];
    const name = (cols.find(c => c.key === field) || {}).name || field;
    const n = splitInfo && splitInfo.counts && splitInfo.counts[field];
    const nv = vals.length || (splitInfo && splitInfo.nValues && splitInfo.nValues[field]) || 0;
    if (n != null) out.push('Splitting by ' + name + ' combines ' + splitInfo.source.toLocaleString() + ' source rows into ' + n.toLocaleString() + ' table rows, before any table filters.');
    else if (splitInfo && splitInfo.complete) out.push('Save to see how many table rows splitting by ' + name + ' leaves.');
    const kept = !vals.length && $('splitSortBy').value;
    if (!vals.length && nv) out.push('This field has ' + nv.toLocaleString() + ' values. The charts still work, but ' + (kept ? 'new share-sort values and color pins can\'t be chosen here. Rows keep sorting by share of ' + kept + ', and colors come from the palette.' : 'Sort by share of and color pins aren\'t available, so rows sort by the largest value and colors come from the palette.'));
    const sums = splitInfo ? splitInfo.sumKeys || [] : null;
    if (sums && !sums.length) out.push('No number on the sheet totals as a Sum, so there is nothing to split. Add one, such as SUM(Sales).');
    else if (sums && cfg.split.measure && !sums.includes(cfg.split.measure)) {
      const nm = k => (cols.find(c => c.key === k) || {}).name || k;
      out.push(nm(cfg.split.measure) + " doesn't total as a Sum, so the chart splits " + nm(sums[0]) + ' instead.');
    }
    // Past 60 values there are no names to match pins against, so count the palette's colors for that many values.
    const distinct = new Set(colorsFor(vals.length ? vals : Array.from({ length: nv }, (_, i) => '\u0000' + i))).size;
    if (nv >= 7) out.push('Charts like this read best with about 6 values or fewer. With more, consider grouping the smaller values into Other in Tableau, with a group or a calculated field.');
    if (nv > distinct) out.push('This split has ' + nv + ' values but only ' + distinct + ' distinct colors, so colors repeat in both chart styles. Consider fewer values, or add colors under Style → Chart colors.');
    return out;
  }

  // The color each value gets, in the table's order: pinned values keep theirs, the rest take the palette in turn.
  function colorsFor(vals) {
    const cc = cfg.chartColors;
    const list = cc.colors.length ? cc.colors : MIX_PALETTE;
    const pinned = Object.values(cc.pins);
    const pal = list.filter(c => !pinned.includes(c));
    const use = pal.length ? pal : list;
    let n = 0;
    return vals.map(v => cc.pins[v] || use[n++ % use.length]);
  }

  function readSplit() {
    if (!splitShown) return;
    cfg.split = { field: $('splitField').value, chart: $('splitChart').value === 'bar' ? 'bar' : 'pie', measure: $('splitMeasure').value, sortBy: $('splitSortBy').value, scale: '' };
    cfg.scope = $('scopeField').value;
    cfg.trend = { field: $('trendField').value, columns: Array.from($('trendCols').querySelectorAll('input:checked')).map(x => x.value), window: $('trendWindow').value, chart: $('trendChart').value === 'cols' ? 'cols' : 'line',
      sortBy: $('trendSortBy').value === 'change' ? 'change' : '', scale: $('trendScale').value === 'shared' ? 'shared' : '', empty: $('trendEmpty').value === 'zero' ? 'zero' : '',
      change: $('trendChange').value === 'step' ? 'step' : '', beside: $('trendBeside').checked, tone: Object.assign(Object.create(null), cfg.trend.tone) };
    $('trendTones').querySelectorAll('select').forEach(x => { if (x.value) cfg.trend.tone[x.dataset.k] = x.value; else delete cfg.trend.tone[x.dataset.k]; });
    // A picked field that isn't listed (off the sheet for now, or doing another job) stays saved.
    const listed = new Set(Array.from($('detailFields').querySelectorAll('input')).map(x => x.value));
    const by = $('detailBy').value;
    cfg.details = { on: $('detailsOn').checked, fields: Array.from($('detailFields').querySelectorAll('input:checked')).map(x => x.value).concat(cfg.details.fields.filter(k => !listed.has(k))), by: by || (cols.some(c => c.key === cfg.details.by) ? '' : cfg.details.by) };
  }

  // ---------- chart colors ----------

  // A .tps file lists palettes as <color-palette name=".." type="regular"><color>#99c221</color>...</color-palette>.
  function parseTps(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) return null;
    return Array.from(doc.getElementsByTagName('color-palette')).map(p => ({
      name: p.getAttribute('name') || 'Unnamed',
      type: p.getAttribute('type') || 'regular',
      colors: Array.from(p.getElementsByTagName('color')).map(c => c.textContent.trim().toLowerCase()).filter(c => HEX.test(c)).slice(0, 40)
    })).filter(p => p.colors.length);
  }

  function renderColors() {
    const cc = cfg.chartColors;
    const list = cc.colors.length ? cc.colors : MIX_PALETTE;
    $('ccChips').innerHTML = list.map(c => `<span class="ccchip" style="background:${c}" title="${c}"></span>`).join('');
    $('ccName').textContent = cc.colors.length ? (cc.name || 'Your colors') : 'Default colors';
    $('ccTrend').value = cc.trend || list[0];
    $('ccTrendReset').disabled = !cc.trend;
    $('ccTrendNote').textContent = cc.trend ? 'Trends use their own color.' : 'Trends use the first chart color.';
    const vals = srcValues[cfg.split.field] || [];
    $('ccPinTable').hidden = !vals.length;
    if (!vals.length) { $('ccNote').textContent = cfg.split.field ? '' : 'Pick a field under Columns & totals → Split rows by to pin colors to its values.'; return; }
    const assigned = colorsFor(vals);
    const distinct = new Set(assigned).size;
    $('ccNote').textContent = vals.length > distinct ? vals.length + ' values but only ' + distinct + ' distinct colors, so colors repeat in both chart styles.' : '';
    $('ccPins').innerHTML = vals.map((v, i) => {
      const pin = cc.pins[v];
      const col = assigned[i];
      return `<tr><td>${esc(v)}</td><td><input type="color" value="${col}" data-v="${esc(v)}" aria-label="Color for ${esc(v)}"></td><td><input type="checkbox" data-pin="${esc(v)}"${pin ? ' checked' : ''} aria-label="Pin the color for ${esc(v)}"></td></tr>`;
    }).join('');
  }

  function setPalette(colors, name) {
    cfg.chartColors.colors = colors.slice(0, 40);
    cfg.chartColors.name = name || '';
    renderColors();
  }

  function wireColors() {
    $('ccImport').addEventListener('click', () => $('ccFile').click());
    $('ccFile').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      f.text().then(t => {
        const pals = parseTps(t);
        if (!pals) { $('ccNote').textContent = f.name + " isn't a palette file Totals Table can read."; return; }
        tpsPalettes = pals.filter(p => p.type === 'regular');
        if (!tpsPalettes.length) { $('ccNote').textContent = 'No color palettes for categories in ' + f.name + '.'; $('ccPickWrap').hidden = true; return; }
        $('ccPick').innerHTML = '<option value="">Choose…</option>' + tpsPalettes.map((p, i) => `<option value="${i}">${esc(p.name)} (${p.colors.length})</option>`).join('');
        $('ccPickWrap').hidden = false;
        $('ccNote').textContent = tpsPalettes.length + (tpsPalettes.length === 1 ? ' palette' : ' palettes') + ' found in ' + f.name + '. Choose one.';
        $('ccPick').focus();
      });
    });
    $('ccPick').addEventListener('change', e => { const p = tpsPalettes[+e.target.value]; if (p) { setPalette(p.colors, p.name); $('ccNote').textContent = ('Using ' + p.name + '. ' + $('ccNote').textContent).trim(); } });
    $('ccDefault').addEventListener('click', () => { setPalette([], ''); $('ccNote').textContent = ('Using the default colors. ' + $('ccNote').textContent).trim(); });
    $('ccPasteApply').addEventListener('click', () => {
      const list = ($('ccPaste').value.match(/#?[0-9a-f]{6}\b/gi) || []).map(c => ('#' + c.replace('#', '')).toLowerCase());
      if (!list.length) { $('ccNote').textContent = 'Colors need 6-digit codes like #4E79A7.'; return; }
      setPalette(list, 'Pasted colors');
      $('ccNote').textContent = ('Using ' + list.length + (list.length === 1 ? ' color. ' : ' colors. ') + $('ccNote').textContent).trim();
    });
    $('ccTrend').addEventListener('change', e => { cfg.chartColors.trend = e.target.value.toLowerCase(); renderColors(); });
    $('ccTrendReset').addEventListener('click', () => { cfg.chartColors.trend = ''; renderColors(); });
    $('ccPins').addEventListener('change', e => {
      const t = e.target, pins = cfg.chartColors.pins;
      if (t.type === 'color') pins[t.dataset.v] = t.value.toLowerCase();
      else if (t.dataset.pin != null) { if (t.checked) pins[t.dataset.pin] = t.closest('tr').querySelector('input[type="color"]').value.toLowerCase(); else delete pins[t.dataset.pin]; }
      renderColors();
    });
  }

  function renderColumns() {
    renderSplit();
    // Without parameters in the workbook, the two parameter settings have nothing to offer, so their columns go.
    document.querySelectorAll('#tab-columns .pcol').forEach(th => { th.hidden = !params.length; });
    $('noParams').hidden = !!params.length;
    // Tables set up before 1.8.1 keep summing unknown columns until the author opts in; the choice stays visible once made.
    $('legacyTotals').hidden = !(cfg.totalsDefaults === 'legacy' || legacyAtOpen);
    $('safeTotals').checked = cfg.totalsDefaults === 'safe';
    const hidden = new Set(cfg.layout.hidden || []);
    const labels = cfg.layout.labels || {};
    $('colRows').innerHTML = cols.map((c, i) => {
      const link = cfg.headerLinks[c.key];
      const linkSel = link === undefined ? '__auto__' : link === '' ? '__none__' : link;
      const picked = Object.keys(cfg.headerLinks).map(k => { const d = cols.find(x => x.key === k); return d ? [d.name, cfg.headerLinks[k]] : null; }).filter(Boolean);
      const autoParam = R.matchParam(c.name, params, picked);
      const o = cfg.totalOverrides[c.key] || { type: 'auto' };
      // "Auto" that resolves to nothing reads as "Not set", matching the totals row.
      const autoLabel = c.isNum && R.resolveTotal(c, cols, rulesDoc(), cfg.totalOverrides[c.key], cfg.totalsDefaults).unset ? 'Not set' : 'Auto';
      const totalCell = c.isNum
        ? `<select data-i="${i}" data-k="total" aria-label="Total for ${esc(c.name)}">${R.TOTAL_TYPES.map(t => `<option value="${t}"${o.type === t ? ' selected' : ''}>${{ auto: autoLabel, sum: 'Sum', avg: 'Average of rows (unweighted)', min: 'Minimum', max: 'Maximum', median: 'Median', count: 'Count', countd: 'Distinct count', ratio: 'Ratio (A ÷ B)', none: 'None' }[t]}</option>`).join('')}</select>` +
          (o.type === 'ratio' ? `<div class="ratio"><select data-i="${i}" data-k="numKey" aria-label="Numerator">${numOptions(o.numKey)}</select> ÷ <select data-i="${i}" data-k="denKey" aria-label="Denominator">${numOptions(o.denKey)}</select> × <input type="text" data-i="${i}" data-k="multiplier" value="${esc(o.multiplier || 1)}" aria-label="Multiplier"></div>` : '')
        : `<select data-i="${i}" data-k="total" aria-label="Total for ${esc(c.name)}">${['auto', 'count', 'countd'].map(t => `<option value="${t}"${o.type === t ? ' selected' : ''}>${{ auto: 'Auto', count: 'Count', countd: 'Distinct count' }[t]}</option>`).join('')}</select>`;
      const totalBlock = totalCell + `<div class="resolves" id="res-${i}">${resolvesHtml(c)}</div>`;
      return `<tr>
        <td class="name" title="${esc(c.key)}">${esc(c.name)}</td>
        <td><input type="text" data-i="${i}" data-k="label" value="${esc(labels[c.key] || '')}" placeholder="${esc(autoParam ? 'Parameter value' : c.name)}" aria-label="Header for ${esc(c.name)}">` +
          `<input type="text" class="desc" data-i="${i}" data-k="desc" maxlength="300" value="${esc(cfg.descriptions[c.key] || '')}" placeholder="Description (optional)" aria-label="Description for ${esc(c.name)}">` +
          stackCell(c, i) +
          (!c.isNum ? `<label class="reprow"><input type="checkbox" data-i="${i}" data-k="hideRep"${cfg.hideRepeats[c.key] ? ' checked' : ''}> Show repeated values once</label>` : '') + `</td>
        <td><input type="text" class="grp" data-i="${i}" data-k="group" list="groupList" value="${esc(cfg.colGroups[c.key] || '')}" placeholder="None" aria-label="Group for ${esc(c.name)}"></td>
        ${!params.length ? '' : `<td><select data-i="${i}" data-k="link" aria-label="Header from parameter for ${esc(c.name)}">
          <option value="__auto__"${linkSel === '__auto__' ? ' selected' : ''}>Auto${autoParam ? ' (' + esc(autoParam) + ')' : ' (none found)'}</option>
          <option value="__none__"${linkSel === '__none__' ? ' selected' : ''}>Don't link</option>
          ${params.map(p => `<option value="${esc(p)}"${linkSel === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}
        </select></td>`}
        <td>${totalBlock}</td>
        <td>${linkCell(c, i)}</td>
        ${params.length ? `<td>${hideWhenCell(c, i)}</td>` : ''}
        <td><input type="checkbox" data-i="${i}" data-k="hidden"${hidden.has(c.key) ? ' checked' : ''} aria-label="Hide ${esc(c.name)} by default"></td>
      </tr>`;
    }).join('');
    fillGroupList();
  }

  // Fields shown under this column's value. A field shown under another column can't have lines of its own.
  function stackCell(c, i) {
    const host = hostOf(c.key);
    if (host) return `<div class="hint stk">Shown under ${esc(pickName(cols.find(x => x.key === host)))}</div>`;
    const t = cfg.columnTypes[c.key] || { lines: [] };
    const lines = t.lines;
    // Suggestions first: the column's own shares, then the parts of its ratio total.
    // Shares only mean something for a column whose total is a sum, not a ratio or an average.
    const sug = addsUp(c) ? [['__pct:' + c.key, '% of total'], ['__pgrp:' + c.key, '% of group']] : [];
    if (cfg.trend.field && trendFits().includes(c)) sug.push(['__tline:' + c.key, 'Trend by ' + nameOf(cfg.trend.field)], ['__tchg:' + c.key, 'Change over the trend']);
    // A ratio part that isn't on the sheet is listed, greyed out, with what to do about it.
    const missing = [];
    for (const p of ratioInfo(c) || []) {
      const x = p.key && cols.find(y => y.key === p.key);
      if (x && x.key !== c.key && !hasLines(x.key)) sug.push([x.key, pickName(x) + ' (ratio part)']);
      else if (!x && p.name) missing.push(p.name);
    }
    const opt = (v, label, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(label)}</option>`;
    const gone = missing.map(n => `<option disabled>${esc(n)}, add to the Detail shelf first</option>`).join('');
    // A saved line whose field has left the sheet stays chosen, so the author can see it and clear it. It comes back if the field returns.
    const known = v => !v || sug.some(o => o[0] === v) || cols.some(x => x.key === v && x.key !== c.key);
    const stale = v => known(v) ? '' : `<option value="${esc(v)}" selected>${esc(staleName(v))}</option>`;
    const word = n => n === 2 ? 'Second' : 'Third';
    const opts = (sel, n) => `<select data-i="${i}" data-k="line${n}" aria-label="${word(n)} line under ${esc(c.name)}"><option value="">Nothing</option>` + stale(sel) +
      (sug.length || gone ? `<optgroup label="Suggested">${sug.map(([v, l]) => opt(v, l, sel)).join('')}${gone}</optgroup><optgroup label="All fields">` : '') +
      cols.filter(x => x.key !== c.key).map(x => hasLines(x.key)
        // A column with lines of its own can't sit under another one; it is listed so its absence isn't a mystery.
        ? `<option disabled>${esc(pickName(x))} (has its own lines)</option>`
        : opt(x.key, pickName(x), sug.some(o => o[0] === x.key) ? null : sel)).join('') + (sug.length || gone ? '</optgroup>' : '') + '</select>';
    // Names of the fields shown as lines, which leave the table as columns of their own.
    const moved = lines.map(l => { const x = cols.find(y => y.key === l.field); return x ? pickName(x) : null; }).filter(Boolean);
    // What a field loses by becoming a line, so the change is never silent. Sorts and Top N keep working.
    const groups = cfg.layout.groupBy ? [].concat(cfg.layout.groupBy) : [];
    const loses = lines.map(l => cols.find(y => y.key === l.field)).filter(Boolean).flatMap(x => [
      groups.includes(x.key) ? pickName(x) + '\'s subtotals stop, because a line can\'t head a group.' : '',
      cfg.cf[x.key] ? pickName(x) + '\'s conditional formatting doesn\'t show on a line.' : ''
    ]).filter(Boolean);
    return `<div class="stk"><label>Second line ${opts(lines[0] && lines[0].field, 2)}</label></div>` +
      (lines[0] ? `<div class="stk"><label>Third line ${opts(lines[1] && lines[1].field, 3)}</label></div>` : '') +
      (moved.length ? `<div class="hint">${esc(moved.join(' and '))} ${moved.length > 1 ? 'show' : 'shows'} here instead of as ${moved.length > 1 ? 'columns of their own' : 'a column of its own'}.</div>` : '') +
      (loses.length ? `<div class="prob" role="note">${loses.map(esc).join(' ')}</div>` : '') +
      (lines.length ? `<label class="reprow"><input type="checkbox" data-i="${i}" data-k="headAll"${t.header === 'all' ? ' checked' : ''}> Name every line in the header</label>` + rowNoteHtml(lines.length + 1) : '');
  }

  // The column a field is shown under, if any.
  function hostOf(key) {
    return Object.keys(cfg.columnTypes).find(k => k !== key && cfg.columnTypes[k].lines.some(l => l.field === key) && cols.some(x => x.key === k));
  }

  // The two parts of a column's ratio total (its own setting or the totals rules), or null.
  function addsUp(c) {
    return c.isNum && R.resolveTotal(c, cols, rulesDoc(), cfg.totalOverrides[c.key], cfg.totalsDefaults).type === 'sum';
  }

  // Both parts of a column's ratio total, found on the sheet or not: [{ key, name }, { key, name }], or null.
  function ratioInfo(c) {
    if (!c.isNum) return null;
    const t = R.resolveTotal(c, cols, rulesDoc(), cfg.totalOverrides[c.key], cfg.totalsDefaults);
    return t.type === 'ratio' ? [{ key: t.numKey, name: t.numerator }, { key: t.denKey, name: t.denominator }] : null;
  }

  // A column has lines of its own only while at least one of them can show; lines whose fields left the sheet don't count.
  function hasLines(key) {
    const t = cfg.columnTypes[key];
    return !!t && cols.some(x => x.key === key) && t.lines.some(l => cols.some(x => x.key === l.field) || l.field === '__pct:' + key || l.field === '__pgrp:' + key || l.field === '__tline:' + key || l.field === '__tchg:' + key);
  }

  function staleName(v) {
    if (v.startsWith('__pct:')) return '% of total (only for columns that add up)';
    if (v.startsWith('__pgrp:')) return '% of group (only for columns that add up)';
    if (v.startsWith('__tline:')) return 'Trend (pick a date field under Trends)';
    if (v.startsWith('__tchg:')) return 'Change (pick a date field under Trends)';
    return R.normName(v) + ' (not on the sheet)';
  }

  function ratioParts(c) {
    if (!c.isNum) return null;
    const t = R.resolveTotal(c, cols, rulesDoc(), cfg.totalOverrides[c.key], cfg.totalsDefaults);
    return t.type === 'ratio' && t.numKey && t.denKey ? [t.numKey, t.denKey] : null;
  }

  function setLines(c, fields, header) {
    const lines = fields.filter(Boolean).filter((x, n, a) => a.indexOf(x) === n).slice(0, 2).map(field => ({ kind: 'value', field }));
    cfg.columnTypes = Object.assign(Object.create(null), cfg.columnTypes);
    if (lines.length) cfg.columnTypes[c.key] = Object.assign({ lines }, header === 'all' ? { header } : {}); else delete cfg.columnTypes[c.key];
    return lines.length;
  }

  // Raises the row height so n lines show, and says so; '' when it already fits.
  function ensureHeight(n) {
    const st = cfg.style;
    if (TPRowPx.linesFit(TPRowPx.rowPx(st), st.size) >= n) return '';
    if (st.density === 'custom') st.rowPx = Math.max(st.rowPx, n >= 3 ? (st.size === 'large' ? 58 : 52) : 40);
    else st.density = 'tall';
    if (styleShown) { $('stDensity').value = st.density; $('stRowPx').value = st.rowPx; rowPxUi(); }
    return 'Row height is now ' + (st.density === 'custom' ? st.rowPx + ' pixels' : 'Tall') + ' (Style), so every line shows.';
  }

  // Warns when the row height can't show every line.
  function rowNoteHtml(n) {
    const fit = TPRowPx.linesFit(TPRowPx.rowPx(cfg.style), cfg.style.size);
    return fit < n ? `<div class="prob">The row height shows ${fit === 1 ? 'only the first line' : 'only ' + fit + ' lines'}. Choose Tall or Custom in Style.</div>` : '';
  }

  // "Show ratio parts under ratio columns": asks which field the ratios share, then puts each ratio's other part under it.
  function partsAsk() {
    const count = new Map(), den = new Map();
    for (const c of cols) {
      const p = ratioParts(c);
      if (!p) continue;
      for (const k of p) count.set(k, (count.get(k) || 0) + 1);
      den.set(p[1], (den.get(p[1]) || 0) + 1);
    }
    if (!count.size) { $('colNote').textContent = 'No column totals as a ratio yet. Ratios come from the totals rules or a column\'s Total setting.'; return; }
    // The most common denominator first (Sales in Profit ÷ Sales and Discount ÷ Sales), then the most used part.
    const keys = Array.from(count.keys()).sort((a, b) => (den.get(b) || 0) - (den.get(a) || 0) || count.get(b) - count.get(a));
    $('partsShared').innerHTML = keys.map(k => `<option value="${esc(k)}">${esc(pickName(cols.find(x => x.key === k) || { name: k, isNum: false }))}</option>`).join('');
    $('partsAsk').hidden = false;
    $('partsBtn').hidden = true;
    $('partsShared').focus();
  }

  function partsFill() {
    const shared = $('partsShared').value;
    let n = 0;
    const skipped = [];
    for (const c of cols) {
      const parts = ratioParts(c);
      if (!parts || !parts.includes(shared) || hostOf(c.key)) continue;
      const other = parts[0] === shared ? parts[1] : parts[0];
      if (other === c.key || other === shared || !cols.some(x => x.key === other)) continue;
      if (hasLines(other)) { skipped.push(pickName(c) + ' (' + pickName(cols.find(x => x.key === other)) + ' has its own lines)'); continue; }
      // Lines already chosen stay; the part goes in the next free line, or the column is skipped when both are taken.
      const t = cfg.columnTypes[c.key] || { lines: [] };
      const have = t.lines.map(l => l.field);
      if (have.includes(other)) continue;
      if (have.length >= 2) { skipped.push(pickName(c) + ' (already has two lines)'); continue; }
      setLines(c, have.concat(other), t.header);
      n++;
    }
    partsClose();
    const most = Math.max(1, ...Object.values(cfg.columnTypes).map(t => t.lines.length + 1));
    const name = pickName(cols.find(x => x.key === shared) || { name: shared, isNum: false });
    $('colNote').textContent = (n ? 'Filled in ' + n + (n === 1 ? ' column' : ' columns') + '. ' + ensureHeight(most) : skipped.length ? 'Nothing filled in.' : 'No ratio column uses ' + name + ' with another field on this sheet.') +
      (skipped.length ? ' Skipped ' + skipped.join(', ') + '.' : '');
    renderColumns();
  }

  function partsClose() {
    $('partsAsk').hidden = true;
    $('partsBtn').hidden = false;
  }

  function fillGroupList() {
    const names = Array.from(new Set(Object.values(cfg.colGroups).filter(Boolean)));
    $('groupList').innerHTML = names.map(n => `<option value="${esc(n)}"></option>`).join('');
  }

  // Hide the column while a parameter has one of the listed values (for example a True/False switch set to False).
  function hideWhenCell(c, i) {
    if (!params.length) return '<span class="muted">No parameters</span>';
    const r = cfg.hideWhen[c.key] || {};
    return `<select data-i="${i}" data-k="hwParam" aria-label="Parameter that hides ${esc(c.name)}"><option value="">Never</option>${params.map(p => `<option value="${esc(p)}"${r.param === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>` +
      (r.param ? `<label class="linktext">is <input type="text" data-i="${i}" data-k="hwValues" value="${esc(r.values || '')}" placeholder="e.g. False"></label><div class="hint">Separate several values with commas.</div>` : '');
  }

  function onColumnChange(e) {
    const el = e.target;
    if (!el.dataset || el.dataset.i == null) return;
    const c = cols[+el.dataset.i];
    const k = el.dataset.k;
    if (k === 'hwParam' || k === 'hwValues') {
      const r = Object.assign({}, cfg.hideWhen[c.key]);
      if (k === 'hwParam') { if (el.value) r.param = el.value; else { delete r.param; delete r.values; } }
      else r.values = el.value.trim();
      if (r.param) cfg.hideWhen[c.key] = r; else delete cfg.hideWhen[c.key];
      if (k === 'hwParam') renderColumns();
      return;
    }
    if (k === 'group') {
      cfg.colGroups = Object.assign({}, cfg.colGroups);
      if (el.value.trim()) cfg.colGroups[c.key] = el.value.trim(); else delete cfg.colGroups[c.key];
      if (e.type === 'change') fillGroupList();
      return;
    }
    if (k === 'line2' || k === 'line3') {
      const t = cfg.columnTypes[c.key] || { lines: [] };
      const f = t.lines.map(l => l.field);
      f[k === 'line2' ? 0 : 1] = el.value;
      // Clearing the second line moves the third one up rather than dropping both.
      const n = setLines(c, f, t.header);
      $('colNote').textContent = n ? ensureHeight(n + 1) : '';
      renderColumns();
      return;
    }
    if (k === 'headAll') {
      const t = cfg.columnTypes[c.key];
      if (t) setLines(c, t.lines.map(l => l.field), el.checked ? 'all' : '');
      return;
    }
    if (k === 'hideRep') {
      cfg.hideRepeats = Object.assign({}, cfg.hideRepeats);
      if (el.checked) cfg.hideRepeats[c.key] = true; else delete cfg.hideRepeats[c.key];
      return;
    }
    if (k === 'desc') {
      cfg.descriptions = Object.assign({}, cfg.descriptions);
      if (el.value.trim()) cfg.descriptions[c.key] = el.value.trim(); else delete cfg.descriptions[c.key];
      return;
    }
    if (k === 'label') {
      cfg.layout.labels = Object.assign({}, cfg.layout.labels);
      if (el.value.trim()) cfg.layout.labels[c.key] = el.value.trim(); else delete cfg.layout.labels[c.key];
      return;
    }
    if (k === 'link') {
      if (el.value === '__auto__') delete cfg.headerLinks[c.key];
      else cfg.headerLinks[c.key] = el.value === '__none__' ? '' : el.value;
      renderColumns();
      return;
    }
    if (k === 'urlMode' || k === 'urlLabel' || k === 'linkTo') {
      const l = Object.assign({}, cfg.links[c.key]);
      if (k === 'urlMode') { if (el.value === 'off') l.mode = 'off'; else delete l.mode; }
      if (k === 'urlLabel') { if (el.value.trim()) l.label = el.value.trim(); else delete l.label; }
      if (k === 'linkTo') { if (el.value) l.linkTo = el.value; else delete l.linkTo; }
      if (Object.keys(l).length) cfg.links[c.key] = l; else delete cfg.links[c.key];
      if (k === 'urlMode') renderColumns();
      return;
    }
    if (k === 'hidden') {
      const h = new Set(cfg.layout.hidden || []);
      if (el.checked) h.add(c.key); else h.delete(c.key);
      cfg.layout.hidden = Array.from(h);
      return;
    }
    const o = Object.assign({ type: 'auto' }, cfg.totalOverrides[c.key]);
    if (k === 'total') o.type = el.value;
    else if (k === 'multiplier') {
      o.multiplier = R.safeMultiplier(el.value);
      if (e.type === 'change' && el.value !== String(o.multiplier)) el.value = o.multiplier;
    }
    else o[k] = el.value;
    if (o.type === 'auto') delete cfg.totalOverrides[c.key]; else cfg.totalOverrides[c.key] = o;
    if (k === 'total') renderColumns();
    else $('res-' + el.dataset.i).innerHTML = resolvesHtml(c);
  }

  // ---------- conditional formatting ----------

  function cutInputs(i, which, def) {
    def = def || {};
    return `<input type="number" step="any" data-i="${i}" data-k="${which}Value" value="${esc(def.param ? '' : (def.value != null ? def.value : ''))}" aria-label="${which === 'low' ? 'Lower' : 'Upper'} threshold value"${def.param ? ' disabled' : ''}>` +
      (params.length ? ` or <select data-i="${i}" data-k="${which}Param" aria-label="${which === 'low' ? 'Lower' : 'Upper'} threshold parameter"><option value="">fixed value</option>${params.map(p => `<option value="${esc(p)}"${def.param === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>` : '');
  }

  function cfSettings(c, i, r) {
    const totals = `<label><input type="checkbox" data-i="${i}" data-k="totals"${r.totals ? ' checked' : ''}> Also color totals and subtotals</label>`;
    if (r.type === 'bars') return `<div class="cfset">${totals}</div>`;
    if (r.type === 'scale') {
      return `<div class="cfset"><label>Colors <select data-i="${i}" data-k="better">
          <option value="higher"${r.better !== 'lower' && r.better !== 'none' ? ' selected' : ''}>Higher is better</option>
          <option value="lower"${r.better === 'lower' ? ' selected' : ''}>Lower is better</option>
          <option value="none"${r.better === 'none' ? ' selected' : ''}>No good or bad (one color)</option>
        </select></label>${totals}</div>`;
    }
    const lower = r.better === 'lower';
    return `<div class="cfset">
        <label><select data-i="${i}" data-k="better" aria-label="Which direction is good">
          <option value="higher"${!lower ? ' selected' : ''}>Higher is better</option>
          <option value="lower"${lower ? ' selected' : ''}>Lower is better</option>
        </select></label>
        <label>${lower ? '✓ at or below' : '✕ below'} ${cutInputs(i, 'low', r.low)}</label>
        <label>${lower ? '✕ above' : '✓ at or above'} ${cutInputs(i, 'high', r.high)}</label>
        <label>Color the <select data-i="${i}" data-k="target"><option value="bg"${r.target !== 'text' && r.target !== 'row' ? ' selected' : ''}>background</option><option value="text"${r.target === 'text' ? ' selected' : ''}>text</option><option value="row"${r.target === 'row' ? ' selected' : ''}>whole row</option></select></label>
        <label><input type="checkbox" data-i="${i}" data-k="symbols"${r.symbols !== false ? ' checked' : ''}> Show ✓ ! ✕ symbols</label>
        <label>Apply to <select data-i="${i}" data-k="totalsMode" aria-label="Rows to color">
          <option value="body"${!r.totals ? ' selected' : ''}>rows only</option>
          <option value="both"${r.totals && !r.totalsOnly ? ' selected' : ''}>rows, totals and subtotals</option>
          <option value="only"${r.totalsOnly ? ' selected' : ''}>totals and subtotals only</option>
        </select></label>
      </div><div class="hint">With one value, only that side is colored (useful for flagging just the problems). With both, values in between get ! Watch. Values are in the units shown, so 5 means 5% on a percent column.</div>`;
  }

  const TEXT_COLOR_NAMES = [['red', 'Red'], ['amber', 'Amber'], ['green', 'Green'], ['blue', 'Blue'], ['purple', 'Purple'], ['gray', 'Gray']];

  // Text columns: a list of values, each with a color, for example Same Day in red and Standard Class in gray.
  function valuesSettings(c, i, r) {
    const list = r.values && r.values.length ? r.values : [{ v: '', color: 'red' }];
    return '<div class="cfset tvs">' + list.map((x, n) => `<div class="tv">
        <input type="text" data-i="${i}" data-k="tvText" data-n="${n}" value="${esc(x.v)}" placeholder="Value, e.g. Same Day" aria-label="Value ${n + 1} for ${esc(c.name)}">
        <select data-i="${i}" data-k="tvColor" data-n="${n}" aria-label="Color for value ${n + 1}">${TEXT_COLOR_NAMES.map(([v, t]) => `<option value="${v}"${x.color === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
        <button type="button" data-i="${i}" data-k="tvDel" data-n="${n}" aria-label="Remove value ${n + 1}">Remove</button></div>`).join('') +
      `<div><button type="button" data-i="${i}" data-k="tvAdd">Add value</button>
        <label>Color the <select data-i="${i}" data-k="target"><option value="bg"${r.target !== 'text' && r.target !== 'row' ? ' selected' : ''}>background</option><option value="text"${r.target === 'text' ? ' selected' : ''}>text</option><option value="row"${r.target === 'row' ? ' selected' : ''}>whole row</option></select></label></div>` +
      '</div><div class="hint">Matches the whole value shown in the cell, ignoring capitals. Values not listed stay plain.</div>';
  }

  const DUPS_HINT = '<div class="hint">A value that appears more than once gets a light purple tint and its count, for example "×2". It counts the rows that match the current filters and search, including rows inside closed groups or under Other. Text matches ignoring capitals. Values in this column always show, even with "Show repeated values once" ticked.</div>';

  function renderFormatting() {
    const nums = cols.map((c, i) => ({ c, i }));
    $('cfRows').innerHTML = nums.map(({ c, i }) => {
      const r = cfg.cf[c.key] || {};
      if (!c.isNum) {
        return `<tr>
        <td class="name" title="${esc(c.key)}">${esc(c.name)}</td>
        <td><select class="cfstyle" data-i="${i}" data-k="type" aria-label="Formatting style for ${esc(c.name)}">
          <option value=""${!r.type ? ' selected' : ''}>None</option>
          <option value="values"${r.type === 'values' ? ' selected' : ''}>Colors by value</option>
          ${c.isDate ? '' : `<option value="dups"${r.type === 'dups' ? ' selected' : ''}>Flag duplicates</option>`}
        </select></td>
        <td>${r.type === 'values' ? valuesSettings(c, i, r) : r.type === 'dups' && !c.isDate ? DUPS_HINT : '<span class="muted">—</span>'}</td>
      </tr>`;
      }
      return `<tr>
        <td class="name" title="${esc(c.key)}">${esc(c.name)}</td>
        <td><select class="cfstyle" data-i="${i}" data-k="type" aria-label="Formatting style for ${esc(c.name)}">
          <option value=""${!r.type ? ' selected' : ''}>None</option>
          <option value="threshold"${r.type === 'threshold' ? ' selected' : ''}>Thresholds</option>
          <option value="scale"${r.type === 'scale' ? ' selected' : ''}>Color scale</option>
          <option value="bars"${r.type === 'bars' ? ' selected' : ''}>Data bars</option>
          <option value="dups"${r.type === 'dups' ? ' selected' : ''}>Flag duplicates</option>
        </select></td>
        <td>${r.type === 'dups' ? DUPS_HINT : r.type ? cfSettings(c, i, r) : '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="3" class="muted">No columns on this table.</td></tr>';
  }

  function onCfChange(e) {
    const el = e.target;
    if (!el.dataset || el.dataset.i == null) return;
    const c = cols[+el.dataset.i];
    const k = el.dataset.k;
    const r = Object.assign({}, cfg.cf[c.key]);
    let rerender = false;
    if (k === 'tvText' || k === 'tvColor' || k === 'tvAdd' || k === 'tvDel') {
      const list = (r.values && r.values.length ? r.values : [{ v: '', color: 'red' }]).map(x => Object.assign({}, x));
      const n = +el.dataset.n;
      if (k === 'tvText') list[n].v = el.value;
      else if (k === 'tvColor') list[n].color = el.value;
      else if (k === 'tvAdd') list.push({ v: '', color: TEXT_COLOR_NAMES[list.length % TEXT_COLOR_NAMES.length][0] });
      else list.splice(n, 1);
      r.values = list;
      cfg.cf[c.key] = r;
      if (k === 'tvAdd' || k === 'tvDel') renderFormatting();
      return;
    }
    if (k === 'type') {
      if (!el.value) { delete cfg.cf[c.key]; renderFormatting(); return; }
      r.type = el.value;
      delete r.totalsOnly;
      if (el.value === 'values') { cfg.cf[c.key] = { type: 'values', values: [{ v: '', color: 'red' }] }; renderFormatting(); return; }
      if (el.value === 'dups') { cfg.cf[c.key] = { type: 'dups' }; renderFormatting(); return; }
      if (!r.better) r.better = 'higher';
      rerender = true;
    } else if (k === 'better') { r.better = el.value; rerender = true; }
    else if (k === 'target') r.target = el.value;
    else if (k === 'symbols' || k === 'totals') r[k] = el.checked;
    else if (k === 'totalsMode') { r.totals = el.value !== 'body'; if (el.value === 'only') r.totalsOnly = true; else delete r.totalsOnly; }
    else if (/^(low|high)(Value|Param)$/.test(k)) {
      const which = k.startsWith('low') ? 'low' : 'high';
      const d = Object.assign({}, r[which]);
      if (k.endsWith('Param')) { if (el.value) { d.param = el.value; delete d.value; } else delete d.param; rerender = true; }
      else d.value = el.value === '' ? null : Number(el.value);
      r[which] = d;
    }
    cfg.cf[c.key] = r;
    if (rerender) renderFormatting();
  }

  // ---------- style ----------

  // Palettes picked for readable pairings; any other color can be typed as a #RRGGBB code.
  const PALETTES = {
    bg: ['#FFFFFF', '#F6F8FA', '#EEF1F5', '#E3EAF4', '#E6F2EC', '#F4EFE4', '#EDE9F5', '#1F2937', '#0B3D63', '#14532D'],
    text: ['#1F2328', '#000000', '#374151', '#4B5563', '#0B3D63', '#FFFFFF'],
    accent: ['#1F6FEB', '#0B5CAD', '#0F766E', '#6D28D9', '#B42318', '#9A3412', '#374151']
  };
  const STYLE_LABELS = { text: 'Text color', headBg: 'Header background', headText: 'Header text', totBg: 'Totals background', subBg: 'Subtotal background', accent: 'Accent color' };

  function lum(hex) {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) {
    const x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  const isHex = v => /^#[0-9a-f]{6}$/i.test(v);

  // The pairings each color is read against; the weakest one is shown.
  function contrastFor(k) {
    const st = cfg.style;
    const pairs = {
      text: [[st.text, '#FFFFFF'], [st.text, st.totBg], [st.text, st.subBg]],
      headBg: [[st.headText, st.headBg]],
      headText: [[st.headText, st.headBg]],
      totBg: [[st.text, st.totBg]],
      subBg: [[st.text, st.subBg]],
      accent: [[st.accent, '#FFFFFF']]
    }[k];
    return Math.min(...pairs.filter(p => isHex(p[0]) && isHex(p[1])).map(p => contrast(p[0], p[1])));
  }

  function colorCtl(el) {
    const k = el.dataset.k;
    const cur = String(cfg.style[k] || '').toUpperCase();
    const ratio = contrastFor(k);
    const low = ratio < 4.5;
    el.innerHTML = PALETTES[el.dataset.pal].map(c => `<button type="button" class="swatch" data-c="${c}" style="background:${c}" aria-pressed="${c === cur}" aria-label="${STYLE_LABELS[k]} ${c}" title="${c}"></button>`).join('') +
      `<input type="text" value="${esc(cur)}" aria-label="${STYLE_LABELS[k]} code" spellcheck="false">` +
      `<span class="cnote${low ? ' low' : ''}">${isFinite(ratio) ? 'Contrast ' + ratio.toFixed(1) + ':1' + (low ? ': hard to read, aim for 4.5:1 or more' : '') : ''}</span>`;
  }

  function fmtSelect(i, k, val, opts, label) {
    return `<select data-i="${i}" data-k="${k}" aria-label="${esc(label)}">` + opts.map(([v, t]) => `<option value="${v}"${String(val || '') === v ? ' selected' : ''}>${t}</option>`).join('') + '</select>';
  }

  // The style controls are only read once they have been filled in, so an unopened tab never overwrites settings.
  let styleShown = false;

  function renderStyle() {
    styleShown = true;
    renderColors();
    const st = cfg.style;
    $('stSize').value = st.size;
    $('stDensity').value = st.density;
    $('stRowPx').value = st.rowPx;
    rowPxUi();
    $('stHeadBold').checked = st.headBold;
    $('stHeadWrap').checked = st.headWrap;
    $('stLines').value = st.lines;
    $('stBanding').checked = st.banding;
    $('stTotBold').checked = st.totBold;
    $('stSubBold').checked = st.subBold;
    $('stNeg').value = st.neg || '';
    document.querySelectorAll('.colorctl').forEach(colorCtl);
    $('fmtRows').innerHTML = cols.map((c, i) => {
      const o = cfg.colFormat[c.key] || {};
      const num = c.isNum;
      return `<tr>
        <td class="name" title="${esc(c.key)}">${esc(c.name)}</td>
        <td>${fmtSelect(i, 'align', o.align, [['', 'Default'], ['l', 'Left'], ['c', 'Center'], ['r', 'Right']], 'Alignment for ' + c.name)}</td>
        <td><input type="checkbox" data-i="${i}" data-k="bold"${o.bold ? ' checked' : ''} aria-label="Bold ${esc(c.name)}"></td>
        <td>${num ? fmtSelect(i, 'kind', o.kind, [['', 'As Tableau'], ['number', 'Number'], ['currency', 'Currency'], ['percent', 'Percent']], 'Number style for ' + c.name) : '<span class="muted">—</span>'}</td>
        <td>${num ? fmtSelect(i, 'dec', o.dec, [['', 'As Tableau'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], 'Decimals for ' + c.name) : '<span class="muted">—</span>'}</td>
        <td>${num ? fmtSelect(i, 'units', o.units, [['', 'As Tableau'], ['none', 'None'], ['K', 'K'], ['M', 'M'], ['B', 'B'], ['auto', 'Auto']], 'Units for ' + c.name) : '<span class="muted">—</span>'}</td>
        <td>${num ? fmtSelect(i, 'neg', o.neg, [['', 'Table default'], ['minus', '-1,234'], ['parens', '(1,234)'], ['red', '-1,234 in red'], ['redparens', '(1,234) in red']], 'Negatives for ' + c.name) : '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('') + shareRows();
  }

  // Shares in use (as a column or a line) get a row of their own with decimals only, the one setting that fits a percentage.
  function shareRows() {
    const keys = [];
    const add = k => { if (!keys.includes(k)) keys.push(k); };
    for (const [h, t] of Object.entries(cfg.columnTypes)) for (const l of t.lines) if (l.field === '__pct:' + h || l.field === '__pgrp:' + h) add(l.field);
    for (const k of cfg.layout.pct || []) add('__pct:' + k);
    for (const d of cfg.layout.calc || []) if (d && d.kind === 'pgrp') add('__pgrp:' + d.src);
    for (const k of Object.keys(cfg.colFormat)) if (/^__p(ct|grp):/.test(k)) add(k);
    const dash = '<td><span class="muted">—</span></td>';
    return keys.map(v => {
      const src = cols.find(x => x.key === v.slice(v.indexOf(':') + 1));
      if (!src) return '';
      const name = pickName(src) + (v.startsWith('__pct:') ? ': % of total' : ': % of group');
      const o = cfg.colFormat[v] || {};
      return `<tr><td class="name">${esc(name)}</td>${dash}${dash}${dash}<td><select data-v="${esc(v)}" data-k="dec" aria-label="Decimals for ${esc(name)}">` +
        [['', 'Default (2)'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3']].map(([x, t]) => `<option value="${x}"${String(o.dec == null ? '' : o.dec) === x ? ' selected' : ''}>${t}</option>`).join('') + `</select></td>${dash}${dash}</tr>`;
    }).join('');
  }

  function readStyle() {
    if (!styleShown) return;
    const st = cfg.style;
    st.size = $('stSize').value;
    st.density = $('stDensity').value;
    const px = Math.round(Number($('stRowPx').value));
    if (px >= 40 && px <= 200) st.rowPx = px;
    st.headBold = $('stHeadBold').checked;
    st.headWrap = $('stHeadWrap').checked;
    st.lines = $('stLines').value;
    st.banding = $('stBanding').checked;
    st.totBold = $('stTotBold').checked;
    st.subBold = $('stSubBold').checked;
    st.neg = $('stNeg').value;
  }

  // The pixel box shows for Custom; the note says how many stacked lines fit.
  function rowPxUi() {
    const custom = $('stDensity').value === 'custom';
    $('stRowPxWrap').hidden = !custom;
    const px = Math.round(Number($('stRowPx').value));
    const s = { density: $('stDensity').value, size: $('stSize').value, rowPx: px >= 40 && px <= 200 ? px : cfg.style.rowPx };
    const h = TPRowPx.rowPx(s), fit = TPRowPx.linesFit(h, s.size);
    $('stRowNote').textContent = (custom && !(px >= 40 && px <= 200) ? 'Custom height is 40 to 200 pixels. ' : '') + h + ' pixels: ' + (fit === 1 ? 'one line per cell.' : fit + ' lines per cell for columns with fields shown under them.');
  }

  function setColor(k, v) {
    if (!isHex(v)) return false;
    cfg.style[k] = v.toUpperCase();
    document.querySelectorAll('.colorctl').forEach(colorCtl);
    return true;
  }

  function onFmtChange(e) {
    const el = e.target;
    if (!el.dataset || (el.dataset.i == null && el.dataset.v == null)) return;
    const c = el.dataset.v != null ? { key: el.dataset.v } : cols[+el.dataset.i];
    const k = el.dataset.k;
    const o = Object.assign({}, cfg.colFormat[c.key]);
    const v = el.type === 'checkbox' ? el.checked : el.value;
    if (v === '' || v === false) delete o[k]; else o[k] = v;
    if (Object.keys(o).length) cfg.colFormat[c.key] = o; else delete cfg.colFormat[c.key];
  }

  // ---------- rules ----------

  function describeRule(r) {
    const w = r.when;
    const cond = w.equals != null ? 'is "' + w.equals + '"' : w.startsWith != null ? 'starts with "' + w.startsWith + '"' : w.endsWith != null ? 'ends with "' + w.endsWith + '"' : 'contains "' + w.contains + '"';
    const t = r.total;
    const res = t.type === 'ratio' ? t.numerator + ' ÷ ' + t.denominator + (t.multiplier && t.multiplier !== 1 ? ' × ' + t.multiplier : '') : { sum: 'Sum', avg: 'Average', min: 'Minimum', max: 'Maximum', median: 'Median', count: 'Count', countd: 'Distinct count', none: 'No total' }[t.type];
    const f = r.format;
    const NEG = { minus: '-1,234', parens: '(1,234)', red: '-1,234 in red', redparens: '(1,234) in red' };
    const fmt = !f ? '' : '; shown as ' + [f.kind, f.dec != null ? f.dec + (f.dec === 1 ? ' decimal' : ' decimals') : '', f.units && f.units !== 'none' ? (f.units === 'auto' ? 'automatic K/M/B' : 'in ' + f.units) : '', f.neg ? 'negatives as ' + NEG[f.neg] : ''].filter(Boolean).join(', ');
    return 'If the name ' + cond + ': ' + res + fmt;
  }

  function renderRules() {
    const r = cfg.rules;
    $('rulesError').hidden = true;
    if (!r || !r.doc) {
      $('rulesStatus').className = 'note warn';
      $('rulesStatus').textContent = 'No rules imported. Without a rule, sums and counts add up and minimums and maximums carry over; set any other column\'s total on the Columns & totals tab.';
      $('rulesList').innerHTML = '';
      $('rulesExport').disabled = $('rulesClear').disabled = true;
      return;
    }
    $('rulesStatus').className = 'note';
    $('rulesExport').disabled = $('rulesClear').disabled = false;
    const TYPE = { sum: 'Sum', avg: 'Average', min: 'Minimum', max: 'Maximum', median: 'Median', count: 'Count', countd: 'Distinct count', none: 'No total' };
    $('rulesStatus').textContent = r.doc.rules.length + (r.doc.rules.length === 1 ? ' rule' : ' rules') + (r.source ? ' from ' + r.source : '') + (r.importedAt ? ', imported ' + new Date(r.importedAt).toLocaleString() : '') + '. First match wins; anything unmatched uses ' + TYPE[(r.doc.default && r.doc.default.type) || 'sum'] + '. Rule {rest} means the rest of the column name. A column whose header follows a parameter matches on the header it shows first, so its total and format follow the parameter.';
    $('rulesList').innerHTML = r.doc.rules.map(x => '<li>' + esc(describeRule(x)) + '</li>').join('');
  }

  function useRules(text, source) {
    try {
      const doc = R.validateRules(JSON.parse(text));
      cfg.rules = { doc, source, importedAt: new Date().toISOString() };
      renderRules();
      $('msg').textContent = 'Rules loaded. Click Save to keep them in this workbook.';
    } catch (e) {
      $('rulesError').hidden = false;
      $('rulesError').textContent = 'Could not use these rules: ' + e.message;
    }
  }

  function downloadRules() {
    if (!cfg.rules) return;
    const blob = new Blob([JSON.stringify(cfg.rules.doc, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'totals-rules.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // ---------- save ----------

  async function save() {
    readSimple();
    $('save').disabled = true;
    $('msg').textContent = 'Saving…';
    try {
      const json = JSON.stringify(cfg);
      tableau.extensions.settings.set('tp-config', json);
      await tableau.extensions.settings.saveAsync();
      tableau.extensions.ui.closeDialog('saved');
    } catch (e) {
      const note = R.settingsSizeNote(JSON.stringify(cfg));
      $('msg').textContent = 'Could not save: ' + ((e && e.message) || e) + (note ? ' ' + note : '');
      $('save').disabled = false;
    }
  }

  function wire() {
    document.querySelectorAll('[role="tab"]').forEach(t => t.addEventListener('click', () => { readSimple(); showTab(t.dataset.tab); }));
    // A column's Total decides whether it can have a trend and whether it goes blank on combined rows.
    $('colRows').addEventListener('change', e => { onColumnChange(e); renderTrend(); renderDetails(); });
    $('cfRows').addEventListener('change', onCfChange);
    $('cfRows').addEventListener('input', e => { if (/Value$|^tvText$/.test(e.target.dataset.k || '')) onCfChange(e); });
    $('cfRows').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b) onCfChange({ target: b }); });
    $('colRows').addEventListener('input', e => { if (['label', 'desc', 'group', 'multiplier', 'urlLabel', 'hwValues'].includes(e.target.dataset.k)) onColumnChange(e); });
    $('filename').addEventListener('input', preview);
    $('rulesImport').addEventListener('click', () => $('rulesFile').click());
    $('rulesFile').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      f.text().then(t => useRules(t, f.name));
      e.target.value = '';
    });
    $('rulesApply').addEventListener('click', () => useRules($('rulesPaste').value, 'pasted text'));
    $('rulesExport').addEventListener('click', downloadRules);
    $('rulesClear').addEventListener('click', () => { cfg.rules = null; renderRules(); });
    $('tab-style').addEventListener('click', e => {
      const sw = e.target.closest('.swatch');
      if (sw) setColor(sw.closest('.colorctl').dataset.k, sw.dataset.c);
    });
    $('tab-style').addEventListener('change', e => {
      const ctl = e.target.closest('.colorctl');
      if (ctl && e.target.type === 'text') {
        const v = e.target.value.trim();
        if (!setColor(ctl.dataset.k, v.startsWith('#') ? v : '#' + v)) $('msg').textContent = 'Colors need a 6-digit code like #1F2328.';
      }
    });
    $('fmtRows').addEventListener('change', onFmtChange);
    ['splitField', 'splitChart', 'splitMeasure', 'splitSortBy', 'scopeField', 'trendField', 'trendChart', 'trendCols', 'trendWindow', 'trendSortBy', 'trendScale', 'trendEmpty', 'trendBeside', 'trendChange', 'trendTones', 'detailsOn', 'detailFields', 'detailBy'].forEach(id => $(id).addEventListener('change', () => {
      const at = document.activeElement, box = at && at.closest('#trendCols, #trendTones, #detailFields');
      readSplit();
      // Switching back to the saved field brings back its saved share sort.
      if (id === 'splitField' && savedSort && savedSort.sortBy && savedSort.field === cfg.split.field) cfg.split.sortBy = savedSort.sortBy;
      // A field marks rows for one job at a time.
      if (id === 'scopeField' && cfg.trend.window === cfg.scope) cfg.trend.window = '';
      // The list below offers trends only once a date is picked, so it redraws with them.
      if (id === 'trendField' || id === 'trendBeside') renderColumns(); else renderSplit();
      // The redraw replaces the control in use; focus goes back to it.
      if (box && !at.isConnected) { const x = Array.from(box.querySelectorAll('input, select')).find(y => at.dataset.k ? y.dataset.k === at.dataset.k : y.value === at.value); if (x) x.focus(); }
    }));
    $('trendLinesAdd').addEventListener('click', () => trendLines(true));
    $('trendLinesOff').addEventListener('click', () => trendLines(false));
    wireColors();
    $('partsBtn').addEventListener('click', partsAsk);
    ['showFilters', 'allowViewerLayout'].forEach(id => $(id).addEventListener('change', dimDependents));
    $('safeTotals').addEventListener('change', e => { cfg.totalsDefaults = e.target.checked ? 'safe' : 'legacy'; renderColumns(); });
    $('partsFill').addEventListener('click', partsFill);
    $('partsCancel').addEventListener('click', partsClose);
    ['stDensity', 'stSize'].forEach(id => $(id).addEventListener('change', rowPxUi));
    $('stRowPx').addEventListener('input', rowPxUi);
    $('stReset').addEventListener('click', () => { cfg.style = TPDefaults().style; renderStyle(); });
    $('save').addEventListener('click', save);
    $('cancel').addEventListener('click', () => tableau.extensions.ui.closeDialog(''));
  }

  tableau.extensions.initializeDialogAsync().then(payload => {
    const p = JSON.parse(payload || '{}');
    cfg = TPMergeConfig(p.config);
    legacyAtOpen = cfg.totalsDefaults === 'legacy';
    cols = p.columns || [];
    srcValues = p.values && typeof p.values === 'object' ? p.values : {};
    splitInfo = p.splitInfo && typeof p.splitInfo === 'object' ? p.splitInfo : null;
    savedSort = { field: cfg.split.field, sortBy: cfg.split.sortBy };
    // A to Z, ignoring case, with numbers in order ("Column 2" before "Column 10").
    params = (p.params || []).slice().sort(new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare);
    sheet = p.sheet || '';
    wire();
    fillSimple();
    // Opened from a "Not set" total: go straight to that column's Total.
    const f = p.focus && typeof p.focus === 'object' ? p.focus : null;
    let tab = '';
    try { tab = localStorage.getItem(TAB_KEY) || ''; } catch (e) { /* storage blocked */ }
    showTab(f && f.tab === 'columns' ? 'columns' : ['display', 'columns', 'formatting', 'style', 'rules', 'download'].includes(tab) ? tab : 'display');
    const fi = f ? cols.findIndex(c => c.key === f.col) : -1;
    if (fi >= 0) { const el = document.querySelector(`#colRows select[data-i="${fi}"][data-k="total"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }
  }).catch(e => { $('msg').textContent = 'Could not open: ' + ((e && e.message) || e); });
})();
