/* global tableau, TPRules, TPData, TPExport, ExcelJS */
(function () {
  'use strict';

  const R = window.TPRules;
  const SETTINGS_KEY = 'tp-config';
  const OVERSCAN = 12;
  const UNIT = { K: 1e3, M: 1e6, B: 1e9 };
  // Undo keeps this many steps, each named by what it changed.
  const MAX_UNDO = 20;
  const UNDO_NAMES = { order: 'moving columns', hidden: 'hiding or showing columns', widths: 'resizing a column', freeze: 'freezing columns', sort: 'sorting', labels: 'renaming a column', groupBy: 'changing subtotals', topN: 'changing the rows shown', calc: 'adding or removing a column', pct: 'adding or removing a column', weights: 'changing a total', cfOff: 'hiding or showing colors', hideGroups: 'hiding or showing group headers' };
  const NAV_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', ' ', 'F2', 'F10', 'ContextMenu']);
  const MIN_W = 48;
  const FREEZE_MAX = 0.6;
  const MAX_LEVELS = 3;
  const NUL = '\u0000null';
  const DAY = 864e5;
  // Quick date ranges in the filter row, counted from today in the viewer's browser.
  const DATE_PRESETS = { '7d': 'Last 7 days', '30d': 'Last 30 days', month: 'This month', lastmonth: 'Last month' };
  // A value list shows this many values; search finds the rest.
  const LIST_MAX = 1000;
  // Split rows: the chart column's key, the label for rows with no split value, and the default chart colors.
  const MIX_KEY = '__mix';
  // The trend column's key, and the values that put a row in scope (the same words OnlyBANS reads as Current).
  const TREND_PFX = '__trend:';
  // A trend drawn as a line under a number column, keyed by that column.
  const TREND_LINE = '__tline:';
  const CHG_LINE = '__tchg:';
  const DETAIL_ROWS = 50;
  const DETAIL_W = 340;
  const SCOPE_ON = new Set(['true', 'yes', '1', 'current', 'selected', 'this period']);
  const FLAG_WORDS = new Set(Array.from(SCOPE_ON).concat(['false', 'no', '0', 'null', '', 'prior', 'previous', 'prior period', 'previous period', 'comparison']));
  const MIX_BLANK = '(blank)';
  const MIX_LIST = 12;
  const MIX_NONE = 'No number on the sheet totals as a Sum, so there is nothing to split. Add one, such as SUM(Sales).';
  const TREND_NONE = 'No number on the sheet totals as a Sum or a ratio, so there is nothing to show. Add one, such as SUM(Sales).';
  const MIX_PALETTE = ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac'];
  const ROW_PX = { compact: 22, normal: 26, roomy: 32, tall: 64 };
  // Row height in pixels; Custom ignores text size, the named heights grow 2px for large text.
  const rowPx = s => s.density === 'custom' ? s.rowPx : (ROW_PX[s.density] || 26) + (s.size === 'large' ? 2 : 0);
  // How many stacked lines fit in a row of this height.
  const linesFit = (h, size) => Math.max(1, Math.floor((h - 6) / (size === 'large' ? 17 : size === 'small' ? 14 : 15)));
  // Semantic version (MAJOR.MINOR.PATCH); see CHANGELOG.md. The ?v= tags in the HTML are only for browser caches.
  const VERSION = '1.14.0';
  const calcKey = d => d.kind === 'rank' ? '__rank:' + (d.dir || 'desc') + ':' + d.src : d.kind === 'run' || d.kind === 'pgrp' ? '__' + d.kind + ':' + d.src : '__' + d.kind + ':' + d.src + '|' + d.other;

  function defaults() {
    return {
      v: 1,
      showFilters: false,
      filterMode: 'contains',
      // Text columns in the filter row get a list of their values to tick.
      filterLists: false,
      // Per date field: its level ('week', 'month', 'quarter', 'year') or 'exact'; missing means read it from Tableau.
      dateLevels: {},
      showSearch: false,
      showTooltips: true,
      allowViewerLayout: true,
      // Lets anyone who can change the layout total a number column as an average weighted by another column.
      viewerWeights: false,
      nullText: { string: 'Null', number: 'Null', date: 'Null' },
      // label: the totals row's word (blank means "Total"). skipSingle: no subtotal row for a group of one row.
      // subtotals: subtotal rows above their group's rows, or below them like a printed report.
      totals: { show: true, location: 'top', label: '', skipSingle: false, subtotals: 'above' },
      autoHideNone: true,
      noneValues: ['(none)', 'none'],
      headerLinks: {},
      totalOverrides: {},
      rules: null,
      export: { formats: 'excel', excelTotals: true, subtotals: true, filename: '{sheet} {date}', infoSheet: false },
      // Catch-all values such as "Other" that sort after everything else in their column in the default order.
      lastRows: { values: '', always: false },
      // Layouts an author saves in the workbook for every viewer.
      sharedLayouts: [],
      links: {},
      cf: {},
      // Per column: a short note an author writes, shown in the header tooltip.
      descriptions: {},
      // Text columns that show a value once for each run of identical rows, like a printed report.
      hideRepeats: {},
      colGroups: {},
      colFormat: {},
      // Per column: hide it while a parameter has one of these values, e.g. { param: 'Show Discount', values: 'False' }.
      hideWhen: {},
      // Per column: up to two more fields shown under its value, e.g. { lines: [{ kind: 'value', field: 'SUM(Profit)' }] }.
      columnTypes: Object.create(null),
      // 'safe': a column the extension can't confidently total stays blank until the author sets it (tables from 1.8.1).
      // 'legacy': saved before 1.8.1, so unknown columns keep totaling as Sum unless the author opts in.
      totalsDefaults: 'safe',
      // Split rows by a text field on the sheet: one row per combination of the other text columns, rolled up from the
      // split rows, with a chart column showing each row's mix of the split values.
      split: { field: '', measure: '', chart: 'pie', sortBy: '', scale: '' },
      // A trend column: a number by a date field, from all rows or those where a window field is True.
      trend: { field: '', columns: [], window: '', chart: 'line', sortBy: '', scale: '', empty: '', change: '', beside: false, tone: {} },
      // Row details: a panel beside the table with a row's extra fields, a breakdown by one field, and its larger charts.
      details: { on: false, fields: [], by: '' },
      // Number columns count only rows where this field is True (or Current); other rows can still feed the trend.
      scope: '',
      // Chart colors: a palette in order, plus colors pinned to values.
      chartColors: { colors: [], name: '', pins: {}, trend: '' },
      // Whole-table look. The defaults are the original design, so nothing changes until an author sets something.
      style: { size: 'normal', density: 'normal', rowPx: 48, text: '#1f2328', headBg: '#f6f8fa', headText: '#1f2328', headBold: true, headWrap: false, lines: 'both', banding: true, totBg: '#fbfbfc', totBold: true, subBg: '#f3f5f8', subBold: true, neg: '', accent: '#1f6feb' },
      layout: { order: [], hidden: [], widths: {}, labels: {}, freeze: 'auto', sort: null, groupBy: null, pct: [], calc: [], cfOff: [], hideGroups: false, topN: null, weights: {}, collapseLevels: [] }
    };
  }

  function mergeConfig(saved) {
    const d = defaults();
    if (!saved || typeof saved !== 'object') return d;
    // Copied key by key so a "__proto__" key in the saved JSON can't change the object's prototype.
    const out = d;
    for (const k of Object.keys(saved)) if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') out[k] = saved[k];
    // Sections take only the keys their defaults have, with the same type, so damaged settings fall back.
    const pick = (def, v) => { const o = def; if (v && typeof v === 'object') for (const k of Object.keys(def)) if (Object.prototype.hasOwnProperty.call(v, k) && typeof v[k] === typeof def[k]) o[k] = v[k]; return o; };
    out.nullText = pick(defaults().nullText, saved.nullText);
    out.totals = pick(defaults().totals, saved.totals);
    out.totals.label = out.totals.label.trim().slice(0, 40);
    if (out.totals.subtotals !== 'below') out.totals.subtotals = 'above';
    out.export = pick(defaults().export, saved.export);
    out.split = pick(defaults().split, saved.split);
    out.trend = pick(defaults().trend, saved.trend);
    // One trend column per number; a 1.10.0 test build saved a single one.
    const st0 = saved.trend && typeof saved.trend === 'object' ? saved.trend : {};
    out.trend.columns = Array.isArray(st0.columns) ? st0.columns.filter(x => typeof x === 'string').slice(0, 20) : out.trend.field ? [typeof st0.measure === 'string' ? st0.measure : ''] : [];
    delete out.trend.measure;
    // A trend set up as a split (1.10.0 test builds) becomes a trend column.
    let oldTrend = '';
    if (out.split.chart === 'line' || out.split.chart === 'cols') {
      if (!out.trend.field && out.split.field && out.split.measure) oldTrend = TREND_PFX + out.split.measure;
      if (!out.trend.field && out.split.field) out.trend = Object.assign(out.trend, { field: out.split.field, columns: [out.split.measure || ''], chart: out.split.chart, sortBy: out.split.sortBy === 'change' ? 'change' : '', scale: out.split.scale });
      out.split = defaults().split;
    }
    if (out.split.chart !== 'bar') out.split.chart = 'pie';
    out.split.scale = '';
    if (out.trend.chart !== 'cols') out.trend.chart = 'line';
    if (out.trend.scale !== 'shared') out.trend.scale = '';
    if (out.trend.sortBy !== 'change') out.trend.sortBy = '';
    if (out.trend.empty !== 'zero') out.trend.empty = '';
    if (out.trend.change !== 'step') out.trend.change = '';
    const tone = st0.tone && typeof st0.tone === 'object' ? st0.tone : {};
    out.trend.tone = Object.create(null);
    for (const k of Object.keys(tone).slice(0, 200)) if (tone[k] === 'up' || tone[k] === 'down') out.trend.tone[k] = tone[k];
    out.details = pick(defaults().details, saved.details);
    out.details.fields = Array.isArray(out.details.fields) ? out.details.fields.slice(0, 200).filter((x, n, a) => typeof x === 'string' && x && a.indexOf(x) === n).slice(0, 40) : [];
    if (typeof out.scope !== 'string') out.scope = '';
    const cc = saved.chartColors && typeof saved.chartColors === 'object' ? saved.chartColors : {};
    const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
    out.chartColors = { colors: Array.isArray(cc.colors) ? cc.colors.filter(hex).slice(0, 40) : [], name: typeof cc.name === 'string' ? cc.name.slice(0, 80) : '', pins: Object.create(null), trend: hex(cc.trend) ? cc.trend : '' };
    if (cc.pins && typeof cc.pins === 'object') for (const k of Object.keys(cc.pins).slice(0, 200)) if (hex(cc.pins[k])) out.chartColors.pins[k] = cc.pins[k];
    out.lastRows = pick(defaults().lastRows, saved.lastRows);
    for (const k of ['showFilters', 'showSearch', 'showTooltips', 'allowViewerLayout', 'viewerWeights', 'autoHideNone', 'filterMode', 'filterLists']) { const def = defaults()[k]; if (typeof out[k] !== typeof def) out[k] = def; }
    out.dateLevels = {};
    if (saved.dateLevels && typeof saved.dateLevels === 'object') for (const k of Object.keys(saved.dateLevels).slice(0, 200)) if (k !== '__proto__' && LEVEL_NAMES.includes(saved.dateLevels[k])) out.dateLevels[k] = saved.dateLevels[k];
    out.sharedLayouts = Array.isArray(saved.sharedLayouts) ? saved.sharedLayouts.filter(x => x && typeof x.name === 'string' && x.name.trim()).map(cleanEntry) : [];
    // Settings come from the workbook; keep only well-formed layout values and real hex colors.
    const lay = saved.layout && typeof saved.layout === 'object' ? saved.layout : {};
    out.layout = Object.assign(defaults().layout, cleanLayout(lay));
    if (Array.isArray(lay.collapseLevels)) out.layout.collapseLevels = lay.collapseLevels.filter(x => typeof x === 'string');
    // A width or name the test build saved on its trend chart moves to the trend column.
    if (oldTrend) for (const k of ['widths', 'labels', 'labelWhen']) { const m = out.layout[k]; if (m && MIX_KEY in m && !(oldTrend in m)) { m[oldTrend] = m[MIX_KEY]; delete m[MIX_KEY]; } }
    // Maps of per-column settings must be plain objects; a bad entry is dropped rather than stopping the table.
    const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    const objMap = v => { const o = {}; for (const [k, x] of Object.entries(obj(v))) if (x && typeof x === 'object' && !Array.isArray(x) && k !== '__proto__') o[k] = x; return o; };
    out.headerLinks = obj(saved.headerLinks);
    out.totalOverrides = objMap(saved.totalOverrides);
    out.links = objMap(saved.links);
    for (const l of Object.values(out.links)) for (const k of ['label', 'linkTo', 'mode']) if (k in l && typeof l[k] !== 'string') delete l[k];
    out.cf = objMap(saved.cf);
    for (const r of Object.values(out.cf)) {
      if (r.type === 'values') r.values = Array.isArray(r.values) ? r.values.filter(x => x && typeof x.v === 'string' && x.v.trim() && Object.prototype.hasOwnProperty.call(TEXT_COLORS, x.color)).slice(0, 50) : [];
    }
    out.hideRepeats = {};
    for (const [k, v] of Object.entries(obj(saved.hideRepeats))) if (v === true && k !== '__proto__') out.hideRepeats[k] = true;
    out.descriptions = {};
    for (const [k, v] of Object.entries(obj(saved.descriptions))) if (typeof v === 'string' && v.trim() && k !== '__proto__') out.descriptions[k] = v.trim().slice(0, 300);
    out.colGroups = {};
    for (const [k, v] of Object.entries(obj(saved.colGroups))) if (typeof v === 'string' && k !== '__proto__') out.colGroups[k] = v;
    out.colFormat = objMap(saved.colFormat);
    for (const f of Object.values(out.colFormat)) {
      const n = Number(f.dec);
      if ('dec' in f && f.dec !== '' && f.dec != null && !(Number.isInteger(n) && n >= 0 && n <= 20)) delete f.dec;
    }
    out.hideWhen = objMap(saved.hideWhen);
    // Settings saved before 1.8.1 have no marker and keep their old totals.
    out.totalsDefaults = saved.totalsDefaults === 'safe' ? 'safe' : 'legacy';
    // No prototype, so a field named "constructor" or "toString" never reads as a setting.
    out.columnTypes = Object.create(null);
    for (const [k, v] of Object.entries(objMap(saved.columnTypes))) {
      const lines = (Array.isArray(v.lines) ? v.lines : []).filter(l => l && l.kind === 'value' && typeof l.field === 'string' && l.field && l.field !== k)
        .slice(0, 2).map(l => ({ kind: 'value', field: l.field }));
      if (lines.length) out.columnTypes[k] = v.header === 'all' ? { lines, header: 'all' } : { lines };
    }
    out.noneValues = Array.isArray(saved.noneValues) ? saved.noneValues.filter(x => typeof x === 'string') : defaults().noneValues;
    // Totals rules are checked as on import; a rule that fails is dropped and the rest still apply.
    const doc = out.rules && typeof out.rules === 'object' ? out.rules.doc : null;
    if (doc) {
      const ok = r => { try { R.validateRules({ rules: [r] }); return true; } catch (e) { return false; } };
      const rules = Array.isArray(doc.rules) ? doc.rules.filter(ok) : [];
      let def = doc.default;
      try { R.validateRules({ rules: [], default: def }); } catch (e) { def = undefined; }
      out.rules = Object.assign({}, out.rules, { doc: Object.assign({}, doc, { rules, default: def }) });
    } else if (out.rules && typeof out.rules !== 'object') out.rules = null;
    out.style = Object.assign(defaults().style, saved.style);
    for (const k of Object.keys(out.style)) {
      if (typeof defaults().style[k] === 'string' && /^#/.test(defaults().style[k]) && !/^#[0-9a-f]{6}$/i.test(String(out.style[k]))) out.style[k] = defaults().style[k];
    }
    const px = Math.round(Number(out.style.rowPx));
    out.style.rowPx = px >= 40 && px <= 200 ? px : 48;
    if (!Object.prototype.hasOwnProperty.call(ROW_PX, out.style.density) && out.style.density !== 'custom') out.style.density = 'normal';
    return out;
  }

  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

  // Colorblind-safe good/warning/bad colors. Every pair stays distinct under protan, deutan and tritan simulation,
  // dark text on each tint is above 9:1 contrast, and each text color is above 5:1 on white.
  const CF = {
    bg: { bad: '#F6CDB6', warn: '#FBE7A8', good: '#BFE6D8' },
    text: { bad: '#9E2A2B', warn: '#8A6100', good: '#00704F' },
    sym: { bad: '✕', warn: '!', good: '✓' },
    word: { bad: 'Off target', warn: 'Watch', good: 'On target' },
    bar: '#A9CDEB'
  };
  // Duplicate values get a lavender tint (dark text stays above 9:1) and a "×2" count, so color is never the only cue.
  const DUP_BG = '#E4DAF5';
  const COUNT_SPEC = { cur: '', pct: false, dec: 0, group: true, scale: '', neg: 'minus' };
  // Colors for text values (for example Same Day in red). Tints keep the table's text readable; text colors read on white.
  const TEXT_COLORS = {
    red: { bg: '#F6CDB6', text: '#9E2A2B' },
    amber: { bg: '#FBE7A8', text: '#8A6100' },
    green: { bg: '#BFE6D8', text: '#00704F' },
    blue: { bg: '#CFE3F6', text: '#0B5CAD' },
    purple: { bg: '#E4DAF5', text: '#5B21B6' },
    gray: { bg: '#E5E7EB', text: '#374151' }
  };

  function mix(a, b, t) {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const x = p(a), y = p(b);
    t = Math.max(0, Math.min(1, t));
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }

  class TableApp {
    constructor(rootEl) {
      this.el = rootEl;
      this.cfg = defaults();
      this.store = null;
      this.params = [];
      this.paramObjs = [];
      this.local = null;
      this.filters = {};
      this.search = '';
      this.collapse = { levels: new Set(), open: new Set(), closed: new Set() };
      this.otherOpen = new Set();
      this.selected = new Set();
      this.range = null;
      this.gen = 0;
      this.timing = null;
      this.view = { cols: [], disp: [], idx: [], totals: {}, groups: 0 };
      this.buildDom();
    }

    // ---------- environment ----------

    get authoring() { return !!tableau.extensions.environment && tableau.extensions.environment.mode === 'authoring'; }
    get ws() { return tableau.extensions.worksheetContent.worksheet; }

    async start() {
      await tableau.extensions.initializeAsync({ configure: () => this.openFormat() });
      this.loadConfig();
      const ws = this.ws;
      ws.addEventListener(tableau.TableauEventType.SummaryDataChanged, () => { this.loadParams(); this.reload(); });
      tableau.extensions.settings.addEventListener(tableau.TableauEventType.SettingsChanged, () => { this.loadConfig(); this.loadParams().then(() => this.refresh()); });
      await this.loadParams();
      await this.loadSourceNames();
      this.reload();
    }

    loadConfig() {
      let saved = null;
      const json = tableau.extensions.settings.get(SETTINGS_KEY) || '';
      try { saved = JSON.parse(json || 'null'); } catch (e) { saved = null; }
      const was = this.cfg ? this.cfg.layout.collapseLevels || [] : [];
      this.cfg = mergeConfig(saved);
      // Settings changed somewhere else, such as Format: earlier steps no longer fit them, so Undo starts over.
      if (json !== this.settingsJson) { this.settingsJson = json; this.undos = []; }
      // An author sees a level start collapsed, or open again, as soon as that is changed in Format.
      if (this.collapse && this.authoring) {
        const now = this.cfg.layout.collapseLevels || [];
        now.forEach(k => { if (!was.includes(k)) this.collapse.levels.add(k); });
        was.forEach(k => { if (!now.includes(k)) this.collapse.levels.delete(k); });
      }
      this.applyStyle();
      if (this.authoring) this.warnSize(tableau.extensions.settings.get(SETTINGS_KEY) || '');
    }

    // Authors are told once per session when settings get very large.
    warnSize(json) {
      const note = R.settingsSizeNote(json);
      if (note && !this.sizeWarned) { this.sizeWarned = true; this.flash(note); }
      return note;
    }

    // ---------- style ----------

    applyStyle() {
      const kh = this.el.querySelector('#tp-kbhelp'), more = ' Enter on a row opens its details.';
      if (kh) kh.textContent = kh.textContent.replace(more, '') + (this.cfg.details.on ? more : '');
      const s = this.cfg.style;
      const set = (el, k, v) => el.style.setProperty(k, v);
      this.rowH = rowPx(s);
      this.lineFit = linesFit(this.rowH, s.size);
      set(this.el, '--tp-row-h', this.rowH + 'px');
      set(this.el, '--tp-text', s.text);
      set(this.el, '--tp-accent', s.accent);
      set(this.el, '--tp-sel', mix(s.accent, '#FFFFFF', 0.84));
      this.el.style.fontSize = ({ small: 11, normal: 12, large: 14 }[s.size] || 12) + 'px';
      // Header and total colors apply inside the table only, so the toolbar keeps its look.
      set(this.scroller, '--tp-head-bg', s.headBg);
      set(this.scroller, '--tp-head-text', s.headText);
      set(this.scroller, '--tp-tot-bg', s.totBg);
      set(this.scroller, '--tp-grp-bg', s.subBg);
      set(this.scroller, '--tp-grp-bg1', mix(s.subBg, '#FFFFFF', 0.4));
      set(this.scroller, '--tp-grp-bg2', mix(s.subBg, '#FFFFFF', 0.65));
      const cl = this.scroller.classList;
      ['tp-lines-h', 'tp-lines-v', 'tp-lines-none'].forEach(c => cl.remove(c));
      if (s.lines === 'horizontal') cl.add('tp-lines-h'); else if (s.lines === 'vertical') cl.add('tp-lines-v'); else if (s.lines === 'none') cl.add('tp-lines-none');
      cl.toggle('tp-noband', !s.banding);
      cl.toggle('tp-hwrap', !!s.headWrap);
      cl.toggle('tp-hnb', !s.headBold);
      cl.toggle('tp-totnb', !s.totBold);
      cl.toggle('tp-subnb', !s.subBold);
    }

    // Effective number format: Tableau's own, then the table-wide negative style, then the column's overrides.
    effSpec(c) {
      // A rule's format fills in whatever the column's own Format settings leave unset.
      const rf = !c.virtual && R.ruleFormat(this.withShown(c), this.cfg.rules && this.cfg.rules.doc);
      // Shares (% of total, % of group) take only a decimals override; other table calculations follow their field.
      const sh = c.virtual && (c.vkind === 'pct' || c.vkind === 'pgrp') && this.cfg.colFormat[c.key];
      const own = (!c.virtual ? this.cfg.colFormat[c.key] : sh && sh.dec != null && sh.dec !== '' ? { dec: sh.dec } : null) || {};
      const o = rf ? Object.assign({}, rf, ...Object.keys(own).filter(k => own[k] !== '' && own[k] != null).map(k => ({ [k]: own[k] }))) : own;
      const neg = o.neg || this.cfg.style.neg;
      const dec = o.dec === undefined || o.dec === '' ? null : Number(o.dec);
      if (!neg && dec == null && !o.units && !o.kind) return null;
      const base = c.virtual ? c.ownSpec : c.baseSpec !== undefined ? c.baseSpec : c.spec;
      const s = Object.assign({ cur: '', pct: false, dec: 2, group: true, scale: '', neg: 'minus' }, base || {});
      if (o.kind === 'number') { s.cur = ''; s.pct = false; }
      else if (o.kind === 'currency') { s.cur = (base && base.cur) || '$'; s.pct = false; s.group = true; }
      else if (o.kind === 'percent') { s.pct = true; s.cur = ''; }
      if (o.units === 'none') s.scale = '';
      else if (o.units === 'K' || o.units === 'M' || o.units === 'B') s.scale = o.units;
      else if (o.units === 'auto') {
        let m = 0;
        for (const v of this.store.raw[c.key]) { const a = Math.abs(v); if (a > m) m = a; }
        s.scale = s.pct ? '' : m >= 1e9 ? 'B' : m >= 1e6 ? 'M' : m >= 1e3 ? 'K' : '';
      }
      if (dec != null) s.dec = dec;
      if (neg) { s.neg = neg === 'parens' || neg === 'redparens' ? 'paren' : 'minus'; s.red = neg === 'red' || neg === 'redparens'; }
      return s;
    }

    excelFor(spec) {
      const f = R.excelNumFmt(spec);
      if (!f || !spec.red) return f;
      const parts = f.split(';');
      parts[1] = '[Red]' + parts[1];
      return parts.join(';');
    }

    // Applies number overrides once all rows are in (rows still arriving keep Tableau's format for a moment),
    // keeping Tableau's own strings so an override can be undone. Also sets each column's alignment and bold classes.
    applyFormats() {
      const st = this.store;
      st.fmtBase = st.fmtBase || {};
      for (const c of st.columns) {
        const o = (!c.virtual && this.cfg.colFormat[c.key]) || {};
        c.cls = (['l', 'c', 'r'].includes(o.align) ? ' al-' + o.align : '') + (o.bold ? ' b' : '');
        if (!c.isNum) continue;
        if (c.virtual) {
          // Differences and running totals are in the source column's units, so they share its format.
          const src = (c.vkind === 'run' || c.vkind === 'diff') && this.colDef(c.srcKey);
          if (src) { c.spec = src.spec; c.excelFmt = src.excelFmt; continue; }
          const eff = this.effSpec(c);
          c.spec = eff || c.ownSpec;
          c.excelFmt = eff ? this.excelFor(eff) : c.ownExcel;
          continue;
        }
        if (!st.complete) continue;
        const eff = this.effSpec(c);
        const sig = eff ? JSON.stringify(eff) : '';
        if (sig === (c.fmtSig || '')) continue;
        if (c.baseSpec === undefined) { c.baseSpec = c.spec; c.baseExcel = c.excelFmt; st.fmtBase[c.key] = st.fmt[c.key]; }
        if (eff) {
          const raw = st.raw[c.key];
          st.fmt[c.key] = raw.map(v => v === v && v != null ? R.formatNumber(v, eff) : null);
          c.spec = eff;
          c.excelFmt = this.excelFor(eff);
        } else {
          st.fmt[c.key] = st.fmtBase[c.key];
          c.spec = c.baseSpec;
          c.excelFmt = c.baseExcel;
        }
        c.fmtSig = sig;
      }
      // A trend sorted by its latest period shows that period's value, so it takes its number's format, overrides
      // included. Sorted by change it stays a percentage.
      for (const mx of Object.values(st.mixes || {})) {
        const chart = mx.trend && mx.sortBy !== 'change' && mx.key.startsWith(TREND_PFX) && this.colDef(mx.key), m = chart && this.colDef(mx.measure);
        if (m && st.complete && chart.spec !== m.spec) {
          chart.spec = m.spec;
          chart.excelFmt = m.excelFmt;
          st.fmt[mx.key] = st.raw[mx.key].map(v => v === v && v != null ? R.formatNumber(v, m.spec) : null);
        }
      }
    }

    async saveConfig() {
      if (!this.authoring) return;
      const json = JSON.stringify(this.cfg);
      tableau.extensions.settings.set(SETTINGS_KEY, json);
      this.settingsJson = json;
      const note = this.warnSize(json);
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => tableau.extensions.settings.saveAsync().catch(e => this.flash('Could not save: ' + e.message + (note ? ' ' + note : ''))), 600);
    }

    // Re-read whenever the workbook may have changed, so parameters added or renamed after the table was placed
    // are picked up without reopening the workbook. Each parameter gets one change listener.
    async loadParams() {
      try {
        const ps = await this.ws.getParametersAsync();
        this.paramObjs = ps;
        this.params = ps.map(p => ({ name: p.name, value: p.currentValue ? String(p.currentValue.formattedValue) : '', raw: p.currentValue ? p.currentValue.value : null }));
        this.paramListened = this.paramListened || new Set();
        ps.forEach(p => {
          const id = p.id || p.name;
          if (this.paramListened.has(id)) return;
          this.paramListened.add(id);
          p.addEventListener(tableau.TableauEventType.ParameterChanged, () => this.onParamChanged());
        });
      } catch (e) {
        if (!this.params) this.params = [];
        // One retry, so a slow first answer doesn't leave parameter-driven columns showing their field names.
        if (!this.params.length && !this.paramRetry) { this.paramRetry = true; setTimeout(() => this.loadParams().then(() => this.refresh()), 1500); }
      }
    }

    async onParamChanged() {
      await this.loadParams();
      this.refresh();
    }

    reload() {
      const gen = ++this.gen;
      this.setStatus('Loading…');
      const prev = this.loading || Promise.resolve();
      this.loading = prev.catch(() => {}).then(() => gen !== this.gen ? null : TPData.load(this.ws, () => gen === this.gen, (store, timing, done) => {
        if (gen !== this.gen) return;
        const first = !this.src || this.src !== store;
        // Row positions change with new data, so a selection would land on different rows.
        if (first && this.src) { this.selected.clear(); this.range = null; }
        this.src = store;
        this.store = this.rollUp(store);
        this.timing = timing;
        // Without browser storage, layouts live only in memory, so they aren't reloaded (and wiped) on every
        // data refresh.
        if (first && (!this.layoutLoaded || this.storageOk !== false)) {
          const was = JSON.stringify(cleanLayout(this.local));
          this.loadLocalLayout(); this.loadPresets(); this.layoutLoaded = true;
          // Another tab changed the layout: these steps would undo its changes too.
          if (!this.authoring && was !== JSON.stringify(cleanLayout(this.local))) this.undos = [];
        }
        if (!this.collapseReady) { this.collapse = this.loadCollapse(); this.collapseReady = true; }
        this.refresh();
        if (done) this.setStatus(null);
      })).catch(e => {
        if (gen === this.gen) this.setStatus('Could not load data: ' + ((e && e.message) || e), true);
      });
    }

    // ---------- layout ----------

    // Viewer layouts belong to a worksheet and its data sources, so adding or removing a field on the sheet keeps
    // them (missing fields are skipped, new ones show at the end). If the data source names can't be read, the
    // older key based on the exact field list is used.
    async loadSourceNames() {
      try {
        const ds = await this.ws.getDataSourcesAsync();
        this.dsSig = ds.map(d => d.name).sort().join('|') || null;
      } catch (e) { this.dsSig = null; }
    }

    layoutKey() {
      return 'tp-layout:' + this.ws.name + ':' + (this.keyBase || (this.dsSig ? 'ds' + hashStr(this.dsSig) : this.legacyHash()));
    }

    // Different workbooks can share a sheet name and generic data source names ("Extract"), and all of them share
    // this browser storage. Each slot remembers its field list; a table whose fields mostly differ from the slot's
    // gets a slot of its own, so one workbook's layouts never show up in another. Small field changes keep the slot.
    resolveKey() {
      const fields = this.store.columns.filter(c => !c.virtual).map(c => c.key);
      const legacy = this.legacyHash();
      let base = this.dsSig ? 'ds' + hashStr(this.dsSig) : legacy;
      if (this.dsSig) {
        const metaKey = k => 'tp-fields:' + this.ws.name + ':' + k;
        try {
          const saved = JSON.parse(localStorage.getItem(metaKey(base)) || 'null');
          if (Array.isArray(saved) && fieldOverlap(saved, fields) < 0.5) {
            // Reuse this table's own slot if one matches its fields well enough, so small changes keep it.
            const prefix = metaKey(base + '-');
            let found = null;
            for (let k = 0; k < localStorage.length; k++) {
              const name = localStorage.key(k);
              if (!name || !name.startsWith(prefix)) continue;
              const f = JSON.parse(localStorage.getItem(name) || 'null');
              if (Array.isArray(f) && fieldOverlap(f, fields) >= 0.5) { found = name.slice(metaKey('').length); break; }
            }
            base = found || base + '-' + legacy;
          }
          localStorage.setItem(metaKey(base), JSON.stringify(fields));
        } catch (e) { /* storage blocked */ }
      }
      this.keyBase = base;
    }

    legacyHash() { return hashStr(this.store ? this.store.columns.filter(c => !c.virtual).map(c => c.key).sort().join('|') : ''); }

    // Moves layouts saved under the older field-list key to the current key, once.
    migrateKey(prefix) {
      const key = this.layoutKey().replace('tp-layout:', prefix);
      const old = prefix + this.ws.name + ':' + this.legacyHash();
      if (key === old) return;
      try {
        if (localStorage.getItem(key) == null && localStorage.getItem(old) != null) localStorage.setItem(key, localStorage.getItem(old));
      } catch (e) { /* storage blocked */ }
    }

    loadLocalLayout() {
      this.local = null;
      if (this.authoring || !this.cfg.allowViewerLayout) return;
      this.resolveKey();
      this.migrateKey('tp-layout:');
      this.migrateKey('tp-presets:');
      try {
        const l = cleanLayout(JSON.parse(localStorage.getItem(this.layoutKey()) || 'null'));
        this.local = Object.keys(l).length ? l : null;
      } catch (e) { this.local = null; }
    }

    get layout() {
      const base = this.cfg.layout;
      const ownLabels = {};
      for (const [k, v] of Object.entries((this.local && this.local.labels) || {})) if (v) ownLabels[k] = v;
      let out = base;
      if (this.local) {
        const lw = Object.assign({}, base.labelWhen);
        const own = this.local.labelWhen || {};
        for (const k of Object.keys(ownLabels)) { if (k in own) lw[k] = own[k]; else delete lw[k]; }
        out = Object.assign({}, base, this.local, {
          widths: Object.assign({}, base.widths, this.local.widths),
          labels: Object.assign({}, base.labels, ownLabels),
          labelWhen: lw
        });
      }
      const sess = {};
      if (this.sessionSort !== undefined) sess.sort = this.sessionSort;
      if (this.sessionTopN !== undefined) sess.topN = this.sessionTopN;
      return Object.keys(sess).length ? Object.assign({}, out, sess) : out;
    }

    canEditLayout() { return this.authoring || this.cfg.allowViewerLayout; }

    // The layout being edited: the workbook's for authors, only the viewer's own changes for viewers, so author
    // labels and widths aren't copied into a viewer's saved layout.
    ownLayout() { return (this.authoring ? this.cfg.layout : this.local) || {}; }

    // ---------- undo ----------

    // What the table looked like before a change. Steps last for this session. "more" also keeps what applying a
    // saved layout or resetting changes: the layout in use, collapsed groups and, when asked, filters and parameters.
    undoPoint(name, more) {
      const s = { name, author: this.authoring, had: Object.assign({}, this.filters), shown: this.filterShown, seen: this.arrangement(), layout: JSON.stringify(this.authoring ? this.cfg.layout : this.local), groups: JSON.stringify(this.cfg.colGroups) };
      if (more) {
        const p = this.presets || {};
        s.more = { active: p.active || null, kind: p.kind, applied: p.applied || null, collapse: this.collapseToJSON(), filters: more.filters ? cleanFilters(this.filters) : null, params: more.params ? this.captureParams() : null };
      }
      return s;
    }

    arrangement() { return JSON.stringify([this.layout, this.cfg.colGroups]); }

    addUndo(s) {
      if (!s.more && s.seen === this.arrangement()) return;
      this.undos = (this.undos || []).concat(s).slice(-MAX_UNDO);
    }

    // Once a change is made: a step that changed nothing is dropped, and filters the change removed are kept with it.
    settleUndo(s) {
      if (!(this.undos || []).includes(s)) return;
      const m = s.more;
      if (m && s.seen === this.arrangement()) {
        const now = this.undoPoint('', { filters: m.filters, params: m.params }).more;
        if (JSON.stringify(m) === JSON.stringify(now)) { this.undos = this.undos.filter(x => x !== s); return this.renderBar(); }
      }
      s.dropped = m && m.filters ? [] : Object.keys(s.had).filter(k => !this.filters[k]).map(k => [k, s.had[k], (s.shown || {})[k]]);
    }

    undoLayout() {
      const s = (this.undos || []).pop();
      if (!s || !this.canEditLayout() || s.author !== this.authoring) return;
      const onButton = document.activeElement === this.el.querySelector('.tp-undo');
      this.closePop();
      this.range = null;
      if (this.authoring) {
        this.cfg.layout = JSON.parse(s.layout);
        this.cfg.colGroups = JSON.parse(s.groups);
        this.saveConfig();
      } else this.setLocal(JSON.parse(s.layout));
      const m = s.more;
      if (m) {
        if (this.presets) { Object.assign(this.presets, { active: m.active, kind: m.kind, applied: m.applied }); this.savePresets(); }
        this.collapse = this.collapseFrom(m.collapse);
        this.persistCollapse();
        if (m.filters) { this.filters = m.filters; this.filterShown = null; }
        if (m.params) this.restoring = true;
      }
      // Filters the change took away come back, unless the column has been switched to another field since.
      for (const [k, f, was] of s.dropped || []) {
        const c = this.colDef(k), p = c && this.paramFor(c);
        if (c && !this.filters[k] && (p ? p.value : '') === was) this.filters[k] = f;
      }
      this.refresh();
      if (onButton && !this.undos.length) this.scroller.focus({ preventScroll: true });
      this.say('Undid ' + s.name);
      if (m && m.params) return this.restoreParams(m.params);
    }

    updateLayout(patch) {
      if (!this.canEditLayout()) return;
      const before = this.undoPoint(UNDO_NAMES[Object.keys(patch)[0]] || 'the last change');
      // A saved order names the split field, not the chart column, so the field keeps its place when the split is off.
      const mxs = Object.values((this.store && this.store.mixes) || {});
      if (mxs.length && patch && Array.isArray(patch.order)) {
        const used = new Set();
        patch = Object.assign({}, patch, { order: patch.order.map(k => {
          const m = mxs.find(x => x.key === k && !x.key.startsWith(TREND_LINE));
          if (!m || used.has(m.field)) return k;
          used.add(m.field); return m.field;
        }) });
      }
      // Text fields in the row details keep their place too, after the column they followed.
      const dk = this.cfg.details.on && patch && Array.isArray(patch.order) && this.store && this.store.src ? this.store.src.columns.filter(c => !c.isNum && (this.cfg.details.by === c.key || this.inDetails(c.key)) && !patch.order.includes(c.key)).map(c => c.key) : [];
      if (dk.length) {
        const was = (this.layout.order || []).concat(this.store.src.columns.map(c => c.key)).filter((k, n, a) => a.indexOf(k) === n);
        const order = patch.order.slice();
        for (const k of dk) { const before = was.slice(0, was.indexOf(k)).reverse().find(x => order.includes(x)); order.splice(before ? order.indexOf(before) + 1 : 0, 0, k); }
        patch = Object.assign({}, patch, { order });
      }
      if (this.authoring) {
        this.cfg.layout = Object.assign({}, this.cfg.layout, patch);
        this.saveConfig();
      } else {
        this.local = Object.assign({}, this.local || {}, patch);
        try { localStorage.setItem(this.layoutKey(), JSON.stringify(this.local)); } catch (e) { /* storage blocked */ }
      }
      this.addUndo(before);
      this.refresh();
      this.settleUndo(before);
    }

    resetLocal() {
      const before = this.undoPoint('resetting the layout', {});
      this.addUndo(before);
      this.local = null;
      this.collapse = this.defaultCollapse();
      try { localStorage.removeItem(this.collapseKey()); } catch (e) { /* storage blocked */ }
      if (this.presets && this.presets.active) { this.presets.active = null; this.savePresets(); }
      try { localStorage.removeItem(this.layoutKey()); } catch (e) { /* storage blocked */ }
      this.refresh();
      this.settleUndo(before);
    }

    orderedKeys() {
      const all = this.store.columns.map(c => c.key);
      // Split rows: the chart column takes the split field's place in a saved order.
      // Further trend columns on the same date follow the last one placed.
      const order = (this.layout.order || []).slice();
      const mixes = Object.values(this.store.mixes || {}).filter(m => !m.key.startsWith(TREND_LINE));
      for (const mix of mixes) {
        if (order.includes(mix.key)) continue;
        const at = order.indexOf(mix.field);
        if (at >= 0) { order[at] = mix.key; continue; }
        let last = -1;
        order.forEach((k, j) => { if (mixes.some(m => m.key === k && m.field === mix.field)) last = j; });
        if (last >= 0) order.splice(last + 1, 0, mix.key);
      }
      const out = order.filter((k, j) => all.includes(k) && order.indexOf(k) === j);
      for (const c of this.store.columns) {
        if (out.includes(c.key)) continue;
        // A new % of total column goes right after the column it is based on.
        let at = c.virtual ? out.indexOf(c.srcKey) : -1;
        while (at >= 0 && at + 1 < out.length && (this.colDef(out[at + 1]) || {}).srcKey === c.srcKey) at++;
        if (at >= 0) out.splice(at + 1, 0, c.key); else out.push(c.key);
      }
      return out;
    }

    colDef(key) { return this.store.columns.find(c => c.key === key); }

    // ---------- split rows ----------

    // With "Split rows by" set, the sheet sends one row per combination of its text columns and the split field. Those
    // rows roll up into one per combination of the other text columns: each number column totals its split rows by its
    // own rule (ratios rebuild from their parts; anything that can't roll up stays blank), and a chart column holds each
    // row's mix of the split values. Everything after this works on the rolled-up rows as usual.
    rollUp(src) {
      const sp = this.cfg.split, tr = this.cfg.trend;
      const real = src.columns.filter(c => !c.virtual);
      const textCol = k => k ? real.find(c => c.key === k && !c.isNum) || null : null;
      const fc = textCol(sp.field);
      // A trend column needs a date field; it can sit next to the split's chart.
      let tc = textCol(tr.field);
      if (tc === fc) tc = null;
      const tDates = tc ? (tc.isDate ? src.raw[tc.key] : src.dates[tc.key] || null) : null;
      if (!tDates) tc = null;
      const scol = textCol(this.cfg.scope);
      const wcol = tc ? textCol(tr.window) : null;
      // A row filter whose field has left the sheet counts no rows, so the table never shows rows it was told to leave out.
      this.scopeLost = !!this.cfg.scope && !scol;
      const winLost = !!tc && !!tr.window && !wcol;
      // Text fields shown in the row details leave the table, so rows that differ only by them combine.
      const dcols = this.cfg.details.on ? this.cfg.details.fields.concat(this.cfg.details.by).map(textCol).filter(Boolean) : [];
      if (!fc && !tc && !scol && !this.scopeLost && !dcols.length) { this.rolled = null; return src; }
      const sig = JSON.stringify([sp, tr, this.cfg.details, this.cfg.scope, this.cfg.columnTypes, this.cfg.viewerWeights, this.cfg.hideWhen, this.cfg.autoHideNone, this.cfg.headerLinks, this.cfg.totalOverrides, this.cfg.rules && this.cfg.rules.doc, this.layout && this.layout.weights, (this.params || []).map(p => p.value), real.map(c => c.key)]);
      const was = this.rolled;
      if (was && was.src === src && was.n === src.n && was.sig === sig) return was.store;
      // The split field, the trend's date and the row filters become charts or row rules, not text columns.
      const drop = new Set([fc, tc, scol, wcol].filter(Boolean).concat(dcols));
      const keyCols = real.filter(c => !c.isNum && !drop.has(c));
      const numCols = real.filter(c => c.isNum);
      const specs = this.rollSpecs(src, numCols);
      const isOn = col => { const r = src.raw[col.key]; return i => r[i] != null && SCOPE_ON.has(String(r[i]).trim().toLowerCase()); };
      const none = () => false;
      const inScope = scol ? isOn(scol) : this.scopeLost ? none : null, inWin = wcol ? isOn(wcol) : winLost ? none : null;
      // Number columns, totals and the split's chart count only the rows in scope; a row with none is left out.
      // The trend uses all of its rows, or those in its own window.
      const list = [], whole = [];
      for (const g of this.splitGroups(src, keyCols)) {
        const s = inScope ? g.filter(inScope) : g;
        if (s.length) { list.push(s); whole.push(g); }
      }
      const sums = numCols.filter((c, j) => specs[j].type === 'sum');
      const mixes = [];
      if (fc) {
        const sf = src.fmt[fc.key];
        const seen = new Set();
        for (let i = 0; i < src.n; i++) if (!inScope || inScope(i)) seen.add(sf[i] == null ? MIX_BLANK : sf[i]);
        const values = Array.from(seen).sort(collator.compare);
        const vi = new Map(values.map((v, k) => [v, k]));
        const measure = (sums.find(c => c.key === sp.measure) || sums[0] || {}).key || null;
        const m = measure ? src.raw[measure] : null;
        const parts = list.map(g => {
          const a = new Float64Array(values.length);
          if (m) for (const i of g) { const v = m[i]; if (v === v) a[vi.get(sf[i] == null ? MIX_BLANK : sf[i])] += v; }
          return a;
        });
        // Sorting the chart column orders rows by one value's share: the chosen one, else the largest overall.
        let sortIdx = values.indexOf(sp.sortBy);
        if (sortIdx < 0) {
          const tot = new Float64Array(values.length);
          for (const a of parts) for (let k = 0; k < a.length; k++) if (a[k] > 0) tot[k] += a[k];
          sortIdx = tot.reduce((b, v, k) => v > tot[b] ? k : b, 0);
        }
        const mspec = (numCols.find(c => c.key === measure) || {}).spec;
        const col = { key: MIX_KEY, name: fc.name, field: fc.key, fieldId: fc.fieldId, index: fc.index, isNum: true, chart: true, dataType: 'float',
          spec: Object.assign({ cur: '', pct: true, dec: 0, group: false, scale: '', neg: 'minus' }, R.localeOf(mspec), { curPost: false, curSp: '' }), excelFmt: '0%' };
        mixes.push({ col, mx: { key: MIX_KEY, field: fc.key, name: fc.name, measure, values, parts, sortIdx, sortBy: values[sortIdx] || '', rows: src.n,
          width: values.length, trend: false, chart: sp.chart === 'bar' ? 'bar' : 'pie', ratio: false, mult: 1, scale: '' } });
      }
      if (tc) {
        // Periods in date order, from the rows the trend uses; rows with no date are left out of the chart.
        const sf = src.fmt[tc.key];
        const tm = new Map();
        for (let i = 0; i < src.n; i++) if (tDates[i] != null && sf[i] != null && (!inWin || inWin(i)) && !tm.has(sf[i])) tm.set(sf[i], tDates[i]);
        const values = Array.from(tm.keys()).sort((a, b) => tm.get(a) - tm.get(b) || collator.compare(a, b));
        const vi = new Map(values.map((v, k) => [v, k]));
        const P = values.length;
        // Each row's period, worked out once for every trend.
        const per = new Int32Array(src.n).fill(-1);
        for (let i = 0; i < src.n; i++) if ((!inWin || inWin(i)) && tDates[i] != null) { const k = vi.get(sf[i]); if (k !== undefined) per[i] = k; }
        // A sum, or a ratio rebuilt in each period from its parts. Trend columns are listed in Format; a trend line
        // under a column is that column's own trend.
        const fits = numCols.filter((c, j) => specs[j].type === 'sum' || specs[j].type === 'ratio');
        const want = [];
        for (const m of tr.columns) { const k = !m ? (sums[0] || fits[0] || {}).key || null : fits.some(c => c.key === m) ? m : null; if (!want.some(w => w.m === k)) want.push({ m: k, col: true }); }
        for (const [host, t] of Object.entries(this.cfg.columnTypes)) if (t.lines.some(l => l.field === TREND_LINE + host || l.field === CHG_LINE + host) && fits.some(c => c.key === host)) want.push({ m: host, col: false });
        for (const w of want) {
          const measure = w.m;
          const mt = measure ? specs[numCols.findIndex(c => c.key === measure)] : null;
          const ratio = !!mt && mt.type === 'ratio';
          const W = ratio ? P * 2 : P;
          const mN = measure ? src.raw[ratio ? mt.numKey : measure] : null, mD = ratio ? src.raw[mt.denKey] : null;
          const parts = whole.map(g => {
            const a = new Float64Array(W);
            if (mN) for (const i of g) {
              const k = per[i];
              if (k < 0) continue;
              const v = mN[i];
              if (v === v) a[k] += v;
              if (mD) { const y = mD[i]; if (y === y) a[P + k] += y; }
            }
            return a;
          });
          const mcol = numCols.find(c => c.key === measure) || {};
          const byValue = tr.sortBy !== 'change' && mcol.spec;
          const key = (w.col ? TREND_PFX : TREND_LINE) + (measure || '');
          const col = { key, trendOf: measure, field: tc.key, fieldId: tc.fieldId, index: tc.index, isNum: true, chart: true, dataType: 'float',
            spec: byValue ? Object.assign({}, mcol.spec) : Object.assign({ cur: '', pct: true, dec: 0, group: false, scale: '', neg: 'minus' }, R.localeOf(mcol.spec), { curPost: false, curSp: '' }), excelFmt: byValue ? mcol.excelFmt : '0%' };
          const self = this;
          Object.defineProperty(col, 'name', { enumerable: true, configurable: true, get() { const m = measure && self.colDef(measure); return m ? self.labelFor(m) + ' trend' : tc.name; } });
          const mx = { key, field: tc.key, name: tc.name, measure, values, parts, sortIdx: -1, sortBy: tr.sortBy === 'change' ? 'change' : '', rows: src.n,
            width: W, trend: true, chart: tr.chart === 'cols' ? 'cols' : 'line', ratio, mult: ratio ? mt.multiplier || 1 : 1, scale: tr.scale === 'shared' ? 'shared' : '', zero: tr.empty === 'zero' };
          // One scale for all rows comes from the rows themselves; totals and subtotals keep their own.
          let lo = Infinity, hi = -Infinity;
          for (const a of parts) for (const v of this.trendSeries(a, mx)) if (v != null && v === v) { if (v < lo) lo = v; if (v > hi) hi = v; }
          mx.range = lo <= hi ? [lo, hi] : null;
          mixes.push({ col, mx, line: !w.col });
        }
      }
      // Number columns get their own copies, starting from Tableau's format, so format overrides apply to the rolled-up
      // rows on their own and the sheet's rows keep theirs.
      const own = new Map(numCols.map(c => {
        const x = Object.assign({}, c, { spec: c.baseSpec !== undefined ? c.baseSpec : c.spec, excelFmt: c.baseSpec !== undefined ? c.baseExcel : c.excelFmt });
        delete x.baseSpec; delete x.baseExcel; delete x.fmtSig;
        return [c, x];
      }));
      const chartFor = new Map();
      for (const x of mixes) if (!x.line) chartFor.set(x.mx.field, (chartFor.get(x.mx.field) || []).concat(x.col));
      const out = new TPData.Store(real.flatMap(c => chartFor.get(c.key) || (drop.has(c) ? [] : [own.get(c) || c])));
      out.n = list.length;
      out.complete = src.complete;
      out.total = src.total;
      for (const c of keyCols) {
        const r = src.raw[c.key], f = src.fmt[c.key], r2 = out.raw[c.key], f2 = out.fmt[c.key];
        for (const g of list) { r2.push(r[g[0]]); f2.push(f[g[0]]); }
      }
      for (const k of Object.keys(src.dates)) if (keyCols.some(c => c.key === k)) out.dates[k] = list.map(g => src.dates[k][g[0]]);
      const raw = k => src.raw[k];
      numCols.forEach((c0, j) => {
        const c = own.get(c0);
        const r = src.raw[c.key], f = (src.fmtBase && src.fmtBase[c.key]) || src.fmt[c.key], r2 = out.raw[c.key], f2 = out.fmt[c.key];
        for (const g of list) {
          // A row made of a single sheet row keeps that row's own value, exactly as Tableau sent it, in a column that rolls up.
          if (g.length === 1 && (specs[j].type !== 'none' || !fc)) { r2.push(r[g[0]]); f2.push(f[g[0]]); continue; }
          const v = R.computeTotal(specs[j], c.key, g, raw, null);
          const ok = v != null && v === v && isFinite(v);
          r2.push(ok ? v : NaN);
          f2.push(ok ? R.formatNumber(v, c.spec) : null);
        }
      });
      out.tuple = list.map(g => src.tuple[g[0]]);
      out.tupleAll = new Map(list.map(g => [src.tuple[g[0]], g.map(i => src.tuple[i])]));
      out.mixes = {};
      for (const { col, mx, line } of mixes) {
        out.mixes[mx.key] = mx;
        if (line) continue;
        for (let i = 0; i < out.n; i++) {
          const s = this.mixSortVal(mx.parts[i], mx);
          out.raw[mx.key].push(s == null ? NaN : s);
          out.fmt[mx.key].push(s == null ? null : R.formatNumber(s, col.spec));
        }
      }
      // The current chart: most code draws "the" chart, and a column switches to its own with onMix.
      out.mix = (mixes.find(x => !x.line) || mixes[0] || {}).mx || null;
      out.src = src;
      // Each row's sheet rows and how each number combines, for the row details.
      out.srcRows = list;
      out.rollSpec = new Map(numCols.map((c, j) => [c.key, specs[j]]));
      this.rolled = { src, n: src.n, sig, store: out };
      return out;
    }

    // The chart a column draws, and running code with it as the current one.
    mixOf(c) { return (this.store.mixes || {})[c.mixKey || c.key] || this.store.mix; }

    onMix(c, fn) {
      const st = this.store, prev = st.mix, mx = this.mixOf(c);
      st.mix = mx;
      try { return fn(mx); } finally { st.mix = prev; }
    }

    // How each number column rolls up split rows. Rolled-up rows never guess: only sums, minimums, maximums, ratios and
    // weighted averages give the right answer from rows that are already totals. An average, count, distinct count or
    // median of them would be wrong, so those stay blank, on every row.
    rollSpecs(src, numCols) {
      const prev = this.store;
      this.store = src;
      try {
        const all = src.columns.filter(x => !x.virtual).map(x => this.withShown(x));
        const ROLLS = ['sum', 'min', 'max', 'ratio', 'wavg'];
        return numCols.map(c => { const wk = this.weightFor(c); const t = wk ? { type: 'wavg', weightKey: wk } : R.resolveTotal(this.withShown(c), all, this.cfg.rules && this.cfg.rules.doc, this.cfg.totalOverrides[c.key], 'safe'); return t && ROLLS.includes(t.type) ? t : { type: 'none' }; });
      } finally { this.store = prev; }
    }

    // Split rows that share their other text values, in first-seen order. The key is a JSON list, so no text value can
    // run into the next one, and a blank never matches the text "null".
    splitGroups(src, keyCols) {
      const groups = new Map(), list = [];
      const kf = keyCols.map(c => src.fmt[c.key]);
      const vals = new Array(kf.length);
      for (let i = 0; i < src.n; i++) {
        for (let j = 0; j < kf.length; j++) vals[j] = kf[j][i];
        const k = JSON.stringify(vals);
        let g = groups.get(k);
        if (!g) { groups.set(k, g = []); list.push(g); }
        g.push(i);
      }
      return list;
    }

    // A row's (or group's) amount per split value.
    mixParts(rows, mx) {
      mx = mx || this.store.mix;
      if (!mx) return null;
      this.mixCache = this.mixCache || new WeakMap();
      if (Array.isArray(rows) && this.mixCache.has(rows) && this.mixCache.get(rows).mx === mx) return this.mixCache.get(rows).a;
      const a = new Float64Array(mx.width || mx.values.length);
      for (const i of rows) { const p = mx.parts[i]; for (let k = 0; k < a.length; k++) a[k] += p[k]; }
      if (Array.isArray(rows)) this.mixCache.set(rows, { mx, a });
      return a;
    }

    // What sorting the chart column uses: a value's share, or for a trend its latest period or change over the range.
    mixSortVal(a, mx) {
      mx = mx || this.store.mix;
      return mx && mx.trend ? this.trendSortVal(a, mx) : this.mixShare(a, mx);
    }

    // A trend's value in each period: a sum's amount (0 with no rows), or a ratio from its parts (none without a denominator).
    trendSeries(a, mx) {
      mx = mx || this.store.mix;
      const P = mx.values.length, out = new Array(P);
      for (let k = 0; k < P; k++) {
        if (!a) { out[k] = null; continue; }
        // A denominator that adds up to almost nothing (credits cancelling charges) has no ratio, not a huge one.
        // With Show as 0, a ratio with no denominator is 0, as ZN() gives in Tableau.
        if (mx.ratio) { const d = a[P + k]; out[k] = Math.abs(d) > 1e-9 ? a[k] / d * mx.mult : mx.zero ? 0 : null; } else out[k] = a[k];
        if (out[k] != null && !isFinite(out[k])) out[k] = null;
      }
      return out;
    }

    // The first and last periods with a value, the highest and lowest, and the change over the range.
    trendStats(s) {
      let first = -1, last = -1, hi = -1, lo = -1;
      s.forEach((v, k) => { if (v == null) return; if (first < 0) first = k; last = k; if (hi < 0 || v > s[hi]) hi = k; if (lo < 0 || v < s[lo]) lo = k; });
      let prev = -1;
      for (let k = last - 1; k >= 0; k--) if (s[k] != null) { prev = k; break; }
      const change = first >= 0 && last > first && Math.abs(s[first]) > 1e-9 ? (s[last] - s[first]) / Math.abs(s[first]) : null;
      const step = prev >= 0 && Math.abs(s[prev]) > 1e-9 ? (s[last] - s[prev]) / Math.abs(s[prev]) : null;
      return { first, last, hi, lo, prev, change, step };
    }

    trendSortVal(a, mx) {
      const s = this.trendSeries(a, mx), t = this.trendStats(s);
      if (mx.sortBy === 'change') return t.change;
      return t.last >= 0 ? s[t.last] : null;
    }

    // The sort value's share of the positive amounts; negative amounts are left out of the chart.
    mixShare(a, mx) {
      mx = mx || this.store.mix;
      if (!a || !mx) return null;
      let pos = 0;
      for (const v of a) if (v > 0) pos += v;
      return pos > 0 ? Math.max(0, a[mx.sortIdx]) / pos : null;
    }

    // Each value keeps its color: pinned colors first, then the palette in value order, skipping pinned colors.
    mixColors() {
      const mx = this.store.mix;
      const cc = this.cfg.chartColors;
      const sig = JSON.stringify(cc);
      if (this.mixColorMemo && this.mixColorMemo.mx === mx && this.mixColorMemo.sig === sig) return this.mixColorMemo.list;
      const pal = (cc.colors.length ? cc.colors : MIX_PALETTE).filter(c => !Object.values(cc.pins).includes(c));
      const use = pal.length ? pal : (cc.colors.length ? cc.colors : MIX_PALETTE);
      let n = 0;
      const list = mx.values.map(v => cc.pins[v] || use[n++ % use.length]);
      this.mixColorMemo = { mx, sig, list };
      return list;
    }

    // "Segment: Consumer 50%, Corporate 30%, Home Office 20%", for screen readers and tooltips.
    mixItems(a) {
      const mx = this.store.mix;
      let pos = 0, neg = false;
      for (const v of a) { if (v > 0) pos += v; else if (v < 0) neg = true; }
      const ms = (this.colDef(mx.measure) || {}).spec;
      const items = pos > 0 ? mx.values.map((v, k) => ({ k, v, amt: a[k], share: a[k] / pos })).filter(x => x.amt > 0) : [];
      return { items, neg, pos, text: x => x.v + ' ' + Math.round(x.share * 100) + '%', amt: x => R.formatNumber(x.amt, ms) };
    }

    // "Sales by Order Month: 12 periods, January 2026 $1,200 to December 2026 $1,500, up 25%. Highest ..., lowest ...".
    trendLabel(a) {
      const mx = this.store.mix;
      const mcol = this.colDef(mx.measure) || {};
      const s = this.trendSeries(a), t = this.trendStats(s);
      const f = k => mx.values[k] + ' ' + R.formatNumber(s[k], mcol.spec);
      const head = (mcol.key ? this.labelFor(mcol) : '') + ' by ' + mx.name + ': ';
      if (!mx.measure || t.last < 0) return head + 'nothing to show';
      const gaps = s.filter(v => v == null).length;
      return head + s.length + (s.length === 1 ? ' period' : ' periods') + ', ' + (t.first === t.last ? f(t.last) : f(t.first) + ' to ' + f(t.last) + this.trendChangeText(t.change)) + '. ' +
        (t.first === t.last ? '' : 'Highest ' + f(t.hi) + ', lowest ' + f(t.lo) + '.') + (gaps ? ' ' + gaps + (gaps === 1 ? ' period has' : ' periods have') + ' no value.' : '');
    }

    trendChangeText(c) {
      if (c == null) return '';
      const p = Math.round(Math.abs(c) * 100);
      return p === 0 ? ', about the same' : (c > 0 ? ', up ' : ', down ') + p + '%';
    }

    mixLabel(a) {
      if (this.store.mix.trend) return this.trendLabel(a);
      const m = this.mixItems(a);
      const items = m.items.slice().sort((x, y) => y.share - x.share);
      const more = items.slice(MIX_LIST);
      const rest = more.length ? ', and ' + more.length + ' more ' + Math.round(more.reduce((t, x) => t + x.share, 0) * 100) + '%' : '';
      return this.store.mix.name + ': ' + (items.length ? items.slice(0, MIX_LIST).map(m.text).join(', ') + rest : 'nothing to show') + (m.neg ? ' (negative values left out)' : '');
    }

    // The colors, for the header: "Segment colors: Consumer blue, ..." isn't useful, so screen readers hear the values
    // and their overall shares.
    mixKeyText() {
      const mx = this.store.mix;
      if (!mx) return '';
      if (!mx.measure) return 'chart by ' + mx.name + '. ' + (mx.trend ? TREND_NONE : MIX_NONE);
      if (mx.trend) return 'trend of ' + this.labelFor(this.colDef(mx.measure) || { name: '' }) + ' by ' + mx.name + ', ' + this.trendScaleText() + ' ' + this.trendLabel(this.mixParts(this.view.idx || []));
      return 'chart of ' + (this.colDef(mx.measure) || {}).name + ' by ' + mx.name + '. ' + this.mixLabel(this.mixParts(this.view.idx || []));
    }

    // Hovering a chart cell (or focusing it with the keyboard) shows its breakdown; the chart column's header shows the
    // colors. Tableau's own tooltip can't, since a rolled-up row is several marks.
    mixTipAt(e) {
      const dt = e.target.closest && e.target.closest('[data-dtr]');
      if (dt) return this.detailTip(dt);
      if (!this.store || !this.store.mix) return this.mixTipHide();
      const tl = e.target.closest && e.target.closest('.tp-ln[data-mk]');
      if (tl && this.store.mixes[tl.dataset.mk]) return this.onMix({ mixKey: tl.dataset.mk }, () => this.mixTipShow(tl.closest('.tp-c'), { x: e.clientX, y: e.clientY }));
      const cell = e.target.closest && e.target.closest('.tp-c.mix, .tp-h');
      if (!cell) return this.mixTipHide();
      const c = this.view.cols[+(cell.classList.contains('tp-h') ? cell.dataset.i : cell.dataset.c != null ? cell.dataset.c : cell.dataset.tc)];
      if (!c || !c.chart) return this.mixTipHide();
      this.onMix(c, () => this.mixTipShow(cell, { x: e.clientX, y: e.clientY }));
    }

    mixTipShow(cell, at) {
      const head = cell.classList.contains('tp-h');
      let a, isRow = false;
      if (head || cell.closest('.tp-trow')) a = this.mixParts(this.view.idx);
      else {
        const d = this.view.disp[this.rowAt(cell)];
        isRow = typeof d === 'number';
        a = typeof d === 'object' ? this.mixParts(d.rows) : typeof d === 'number' ? this.store.mix.parts[d] : null;
      }
      if (!a) return this.mixTipHide();
      const mx = this.store.mix;
      this.tipPlace(cell, at, mx.trend ? this.trendTipHtml(a, head, isRow) : this.mixTipHtml(a, head));
    }

    // The split or trend field as the table labels it.
    mixField(mx) { const c = (this.store.src || this.store).columns.find(x => x.key === mx.field); return c ? this.labelFor(c) : mx.name; }

    // A larger pie or bar with each value's share and amount.
    mixTipHtml(a, head) {
      const mx = this.store.mix;
      const m = this.mixItems(a);
      const colors = this.mixColors();
      const mcol = this.colDef(mx.measure), mname = mcol ? this.labelFor(mcol) : '', fname = this.mixField(mx);
      let h = `<div class="tp-ctip-h">${esc(head ? fname + ' colors' : fname)}<span> · ${esc(mname)}</span></div>`;
      if (!mx.measure) h += `<div class="tp-ctip-n">${esc(MIX_NONE)}</div>`;
      else if (!m.items.length) h += '<div class="tp-ctip-n">Nothing to show</div>';
      else {
        if (!head) h += `<div class="tp-ctip-c">${this.mixSvg(a).replace(/width="\d+" height="\d+"/, 'width="56" height="56"')}</div>`;
        // Largest first; past a dozen values the rest are summed up in one line.
        const rows = (head ? mx.values.map((v, k) => ({ k, v, it: m.items.find(x => x.k === k) })) : m.items.map(it => ({ k: it.k, v: it.v, it })))
          .sort((x, y) => (y.it ? y.it.share : -1) - (x.it ? x.it.share : -1));
        const more = rows.slice(MIX_LIST);
        h += '<table>' + rows.slice(0, MIX_LIST)
          .map(o => `<tr><td><span class="tp-chip" style="background:${colors[o.k]}"></span>${esc(o.v)}</td><td class="n">${o.it ? Math.round(o.it.share * 100) + '%' : ''}</td><td class="n">${o.it ? esc(m.amt(o.it)) : ''}</td></tr>`).join('') + '</table>';
        if (more.length) h += `<div class="tp-ctip-n">and ${more.length} more (${Math.round(more.reduce((t, o) => t + (o.it ? o.it.share : 0), 0) * 100)}%)</div>`;
        if (new Set(colors).size < mx.values.length) h += '<div class="tp-ctip-n">' + mx.values.length + ' values share ' + new Set(colors).size + ' colors, so some colors repeat</div>';
        if (m.neg) h += '<div class="tp-ctip-n">Negative values left out</div>';
      }
      return h;
    }

    tipPlace(cell, at, h, left) {
      let tip = this.mixTip;
      if (!tip) { tip = this.mixTip = document.createElement('div'); tip.className = 'tp-ctip'; tip.setAttribute('role', 'tooltip'); tip.setAttribute('aria-hidden', 'true'); this.el.appendChild(tip); }
      tip.innerHTML = h;
      tip.hidden = false;
      const r = cell.getBoundingClientRect();
      const x = at ? at.x + 14 : r.right + 6, y = at ? at.y + 16 : r.top;
      const w = tip.offsetWidth, ht = tip.offsetHeight;
      tip.style.left = Math.max(4, Math.min(left ? r.left - w - 8 : x, window.innerWidth - w - 4)) + 'px';
      tip.style.top = Math.max(4, y + ht > window.innerHeight - 4 ? (at ? at.y - ht - 8 : r.bottom - ht) : y) + 'px';
    }

    mixTipHide() { if (this.mixTip && !this.mixTip.hidden) this.mixTip.hidden = true; }

    trendScaleText() {
      return this.store.mix.scale === 'shared' ? 'all rows on one scale (the totals and subtotal rows on their own).' : 'each row on its own scale, so the trends show shape, not size.';
    }

    // A larger trend with its periods (the latest dozen past that), the change over the range and the highest and lowest.
    trendTipHtml(a, head, isRow) {
      const mx = this.store.mix;
      const mcol = this.colDef(mx.measure) || {};
      const P = mx.values.length;
      let h = `<div class="tp-ctip-h">${esc(this.mixField(mx) + (head ? ' trend' : ''))}<span> · ${esc(mcol.key ? this.labelFor(mcol) : '')}</span></div>`;
      if (!mx.measure) return h + `<div class="tp-ctip-n">${esc(TREND_NONE)}</div>`;
      if (head) {
        h += `<div class="tp-ctip-n">${P ? esc(mx.values[0] + ' to ' + mx.values[P - 1] + ' (' + P + (P === 1 ? ' period' : ' periods') + ')') : 'No dates to show'}</div>`;
        h += `<div class="tp-ctip-n">${esc(this.trendScaleText().replace(/^./, ch => ch.toUpperCase()))}</div>`;
        h += `<div class="tp-ctip-n">Sorting this column orders rows by ${mx.sortBy === 'change' ? 'the change over the range' : 'the latest period'}.</div>`;
        return h;
      }
      // A period's tooltip leads with the number: "Sales by Order Month".
      h = `<div class="tp-ctip-h">${esc(mcol.key ? this.labelFor(mcol) : '')}<span> by ${esc(this.mixField(mx))}</span></div>`;
      const s = this.trendSeries(a), t = this.trendStats(s);
      if (t.last < 0) return h + '<div class="tp-ctip-n">Nothing to show</div>';
      const f = v => v == null ? 'no value' : R.formatNumber(v, mcol.spec);
      h += `<div class="tp-ctip-c">${this.trendSvg(a, isRow, true)}</div>`;
      const from = P > MIX_LIST + 1 ? P - MIX_LIST : 0;
      h += '<table>' + s.slice(from).map((v, n) => `<tr${from + n === t.last ? ' class="hl"' : ''}><td>${esc(mx.values[from + n])}</td><td class="n">${esc(f(v))}</td><td class="tag">${from + n === t.last ? 'Latest' : ''}</td></tr>`).join('') + '</table>';
      if (from) h += `<div class="tp-ctip-n">and ${from} earlier ${from === 1 ? 'period' : 'periods'}</div>`;
      if (t.last > t.first) {
        h += '<div class="tp-ctip-sum">';
        if (t.change != null) h += `<div class="tp-ctip-n">${esc(mx.values[t.first] + ' to ' + mx.values[t.last])}: ${esc(this.trendChangeText(t.change).slice(2))}</div>`;
        if (this.cfg.trend.change === 'step' && t.step != null && t.prev !== t.first) h += `<div class="tp-ctip-n tp-ctip-n2">${esc(mx.values[t.prev] + ' to ' + mx.values[t.last])}: ${esc(this.trendChangeText(t.step).slice(2))}</div>`;
        h += `<div class="tp-ctip-n">High: ${esc(f(s[t.hi]) + ' (' + mx.values[t.hi] + ')')}</div><div class="tp-ctip-n tp-ctip-n2">Low: ${esc(f(s[t.lo]) + ' (' + mx.values[t.lo] + ')')}</div></div>`;
      }
      return h;
    }

    // A small line or column chart. Rows can share one scale; totals and subtotals always use their own.
    trendSvg(a, shared, big) {
      const mx = this.store.mix;
      if (!mx.measure) return '';
      const s = this.trendSeries(a, mx), t = this.trendStats(s);
      if (t.last < 0) return '';
      let lo = Infinity, hi = -Infinity;
      if (shared && mx.scale === 'shared' && mx.range) [lo, hi] = mx.range;
      else for (const v of s) if (v != null) { if (v < lo) lo = v; if (v > hi) hi = v; }
      const cols = mx.chart === 'cols';
      if (cols) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
      // Zero is marked only when the values really go both sides of it, not when a flat trend is padded around it.
      const cross = lo < 0 && hi > 0;
      if (hi === lo) { hi += Math.abs(hi) || 1; lo -= Math.abs(lo) || 1; }
      const H = 20, pad = 2, P = s.length;
      const y = v => (pad + (hi - v) / (hi - lo) * (H - 2 * pad)).toFixed(2);
      // Trends have their own color, else the first chart color.
      const color = this.cfg.chartColors.trend || this.cfg.chartColors.colors[0] || MIX_PALETTE[0];
      let body = '';
      // Columns that are all 0 have no bars, so a baseline shows the 0s, as a flat line does.
      const flat0 = cols && s.every(v => v == null || v === 0);
      if (cross || flat0) body += `<line x1="0" x2="100" y1="${y(0)}" y2="${y(0)}" stroke="#8c959f" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
      if (cols) {
        const bw = 100 / P, y0 = +y(0);
        s.forEach((v, k) => {
          if (v == null || v === 0) return;
          const yv = +y(v), top = Math.min(yv, y0), ht = Math.max(Math.abs(yv - y0), 0.4);
          body += `<rect x="${(k * bw + bw * 0.15).toFixed(3)}" y="${top.toFixed(2)}" width="${(bw * 0.7).toFixed(3)}" height="${ht.toFixed(2)}" fill="${color}"${k === t.last ? '' : ' fill-opacity="0.7"'}/>`;
        });
      } else {
        const x = k => (P === 1 ? 50 : k / (P - 1) * 100).toFixed(3);
        let d = '', open = false;
        s.forEach((v, k) => { if (v == null) { open = false; return; } d += (open ? 'L' : 'M') + x(k) + ' ' + y(v); open = true; });
        body += `<path d="${d}" fill="none" stroke="${color}" stroke-width="${big ? 2 : 1.5}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
        // A period with gaps on both sides has no line to sit on, so it gets a small dot.
        // The larger chart in a tooltip marks every period, to match the list under it.
        const lone = s.map((v, k) => v != null && k !== t.last && (big || ((k === 0 || s[k - 1] == null) && (k === P - 1 || s[k + 1] == null))) ? 'M' + x(k) + ' ' + y(v) + 'h0' : '').join('');
        if (lone) body += `<path d="${lone}" stroke="${color}" stroke-width="${big ? 5 : 3.5}" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
        body += `<path d="M${x(t.last)} ${y(s[t.last])}h0" stroke="${color}" stroke-width="${big ? 7 : 5}" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
      }
      return `<svg class="tp-mixc trend" viewBox="0 0 100 ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(this.trendLabel(a))}">${body}</svg>`;
    }

    // Each text column's values, for Format's "Sort by share of" and color pins; fields with too many values are left out.
    mixValuesForFormat() {
      const src = this.store.src || this.store, out = {};
      for (const c of src.columns) {
        if (c.isNum || c.virtual) continue;
        const seen = new Set(), f = src.fmt[c.key];
        for (let i = 0; i < src.n && seen.size <= 60; i++) seen.add(f[i] == null ? MIX_BLANK : f[i]);
        if (seen.size <= 60) out[c.key] = Array.from(seen).sort(collator.compare);
      }
      return out;
    }

    // For Format: which number columns total as a Sum (the chart can split those), and for every text field how many
    // values it has and how many table rows its split would leave from the rows Tableau sends. Table filters, search and
    // Top N are not counted. Fields past 60 values are counted too; only their value lists are left out. Each row count
    // groups the whole table once, so on a large table only the field being split by is counted, keeping Format quick.
    splitInfoForFormat() {
      const src = this.store.src || this.store;
      const real = src.columns.filter(c => !c.virtual);
      const nums = real.filter(c => c.isNum);
      const specs = this.rollSpecs(src, nums);
      const sumKeys = nums.filter((c, j) => specs[j].type === 'sum').map(c => c.key);
      const counts = {}, nValues = {}, onCounts = {};
      const text = real.filter(c => !c.isNum);
      const all = src.n * text.length <= 250000;
      for (const c of text) {
        const seen = new Set(), f = src.fmt[c.key];
        for (let i = 0; i < src.n; i++) seen.add(f[i] == null ? MIX_BLANK : f[i]);
        nValues[c.key] = seen.size;
        // How many rows a True/Current field would keep, for fields that look like one.
        if (seen.size <= 4 && Array.from(seen).every(v => v === MIX_BLANK || FLAG_WORDS.has(String(v).trim().toLowerCase()))) { let on = 0; const r = src.raw[c.key]; for (let i = 0; i < src.n; i++) if (r[i] != null && SCOPE_ON.has(String(r[i]).trim().toLowerCase())) on++; onCounts[c.key] = on; }
        if (src.complete && (all || c.key === this.cfg.split.field)) counts[c.key] = this.splitGroups(src, text.filter(x => x.key !== c.key)).length;
      }
      const ratioKeys = nums.filter((c, j) => specs[j].type === 'ratio').map(c => c.key);
      const dateKeys = text.filter(c => c.isDate || src.dates[c.key]).map(c => c.key);
      // For each date field: the level Tableau gives it, and the levels its dates fit.
      const dateLevels = {};
      for (const c of text) if (dateKeys.includes(c.key)) {
        const v = c.isDate ? src.raw[c.key] : src.dates[c.key], auto = datePeriod(c.key, v);
        dateLevels[c.key] = { auto: auto ? auto.unit : '', fits: LEVEL_NAMES.filter(u => u !== 'exact' && datePeriod(c.key, v, u)) };
      }
      return { sumKeys, ratioKeys, dateKeys, dateLevels, source: src.n, counts, nValues, onCounts, complete: !!src.complete };
    }

    // A chart can't go in a spreadsheet cell, so copies and downloads get one column per value, with its amount.
    mixSliceCols(c) {
      const mx = this.mixOf(c);
      if (!mx.measure) return [];
      const m = this.colDef(mx.measure) || {};
      return mx.values.map((v, k) => ({ key: '__slice:' + c.key + ':' + k, slice: k, mixKey: c.key, label: c.label + ' ' + v, name: c.label + ' ' + v, isNum: true, spec: m.spec, excelFmt: m.excelFmt, w: 100 }));
    }

    // A value column's amount: the split value's amount, or a trend period's value (blank for a ratio with no value).
    mixSliceVal(a, k, mx) {
      if (!a) return null;
      mx = mx || this.store.mix;
      return mx.trend ? this.trendSeries(a, mx)[k] : a[k];
    }

    // A pie, or a 100% bar, of the positive amounts.
    mixSvg(a, shared) {
      if (!a) return '';
      if (this.store.mix.trend) return this.trendSvg(a, shared);
      const m = this.mixItems(a);
      if (!m.items.length) return '';
      const colors = this.mixColors();
      const label = esc(this.mixLabel(a));
      if (this.store.mix.chart === 'bar') {
        let x = 0;
        const rects = m.items.map(it => { const w = it.share * 100; const r = `<rect x="${x.toFixed(3)}" y="0" width="${w.toFixed(3)}" height="10" fill="${colors[it.k]}"/>`; x += w; return r; }).join('');
        return `<svg class="tp-mixc bar" viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label="${label}">${rects}</svg>`;
      }
      const s = Math.max(14, Math.min(28, (this.rowH || 26) - 8)), r = s / 2;
      let body = '';
      if (m.items.length === 1) body = `<circle cx="${r}" cy="${r}" r="${r}" fill="${colors[m.items[0].k]}"/>`;
      else {
        let a0 = -Math.PI / 2;
        for (const it of m.items) {
          const a1 = a0 + 2 * Math.PI * it.share;
          const p = t => (r + r * Math.cos(t)).toFixed(2) + ',' + (r + r * Math.sin(t)).toFixed(2);
          body += `<path d="M${r},${r} L${p(a0)} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)} Z" fill="${colors[it.k]}"/>`;
          a0 = a1;
        }
      }
      return `<svg class="tp-mixc" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" role="img" aria-label="${label}">${body}</svg>`;
    }

    // ---------- stacked cells ----------

    // Which columns show more fields under their value, and the set of those fields. A field shown under
    // another column is hidden as a column of its own; a column that is itself shown under another loses its lines.
    stackMap() {
      const st = this.store;
      // A hidden column gives its lines back as columns of their own, so hiding it never hides them too.
      const hidden = new Set(this.layout.hidden || []);
      const off = Object.keys(this.cfg.columnTypes).filter(k => { const c = this.colDef(k); return !c || hidden.has(k) || this.inDetails(k) || this.ownHidden(c); });
      const sig = JSON.stringify([this.cfg.columnTypes, this.cfg.details]) + '|' + off.join('\u0001');
      if (this.stackFor === st && this.stackSig === sig && this.stackN === st.columns.length) return this.stackRes;
      const cand = new Map();
      for (const c of st.columns) {
        const t = !c.virtual && !off.includes(c.key) && this.cfg.columnTypes[c.key];
        if (!t) continue;
        const list = [];
        for (const l of t.lines) {
          if (l.field === TREND_LINE + c.key) { if (st.mixes && st.mixes[l.field]) list.push(this.trendLineDef(c)); continue; }
          if (l.field === CHG_LINE + c.key) { if (st.mixes && st.mixes[TREND_LINE + c.key]) list.push(Object.defineProperty(Object.assign(this.trendLineDef(c), { key: l.field, chg: true }), 'label', { get: () => this.labelFor(c) + ' change' })); continue; }
          const x = this.colDef(l.field);
          const ok = x && !this.inDetails(l.field) && (!x.virtual || ((x.vkind === 'pct' || x.vkind === 'pgrp') && x.srcKey === c.key && this.addsUp(c)));
          if (ok && x.key !== c.key && !list.includes(x)) list.push(x);
        }
        if (list.length) cand.set(c.key, list);
      }
      const used = new Set();
      for (const list of cand.values()) for (const x of list) used.add(x.key);
      const map = new Map(), ins = new Set();
      for (const [k, list] of cand) if (!used.has(k)) { map.set(k, list); for (const x of list) ins.add(x.key); }
      this.stackFor = st; this.stackSig = sig; this.stackN = st.columns.length;
      this.stackRes = { map, ins };
      return this.stackRes;
    }

    // A trend line under a number column: not a column of its own, drawn from that column's trend.
    trendLineDef(c) {
      const self = this, key = TREND_LINE + c.key;
      return { key, mixKey: key, tline: true, isNum: false, get label() { return self.labelFor(c) + ' trend'; }, get name() { return this.label; } };
    }

    // A trend line's text for a stacked cell: the chart, and its summary for screen readers.
    trendLineItem(x, a, shared) {
      const attr = ` data-mk="${esc(x.mixKey)}"`;
      if (x.chg) return this.onMix(x, () => { const g = a && this.changeOf(a); return { label: x.label, h: g ? g.h : '', sr: g ? esc(g.text) : '', cls: ' tc', attr }; });
      return this.onMix(x, () => {
        if (!a) return { label: x.label, h: '', cls: ' tl' };
        const g = this.cfg.trend.beside && this.changeOf(a), svg = this.mixSvg(a, shared);
        return { label: x.label, h: g ? g.h + svg : svg, sr: esc(this.trendLabel(a)), cls: ' tl' + (this.cfg.trend.beside ? ' bs' : ''), attr };
      });
    }

    // A trend's change as "▲ 12%": the first period to the latest, or the one before to the latest. A trend that starts
    // at 0, or has one period, has no change to show. The arrow says the direction; color only adds good or bad.
    changeOf(a) {
      const mx = this.store.mix, t = this.trendStats(this.trendSeries(a, mx));
      const step = this.cfg.trend.change === 'step', v = step ? t.step : t.change;
      if (v == null || !isFinite(v)) return null;
      const p = Math.round(Math.abs(v) * 100), tone = this.cfg.trend.tone[mx.measure];
      const cls = p && tone ? (v > 0) === (tone === 'up') ? ' good' : ' bad' : '';
      const text = (p ? (v > 0 ? 'up ' : 'down ') + p.toLocaleString() + '%' : 'about the same') + ', ' + mx.values[step ? t.prev : t.first] + ' to ' + mx.values[t.last] + (cls ? ',' + cls : '');
      return { text, h: `<span class="tp-chg${cls}"><span aria-hidden="true">${p ? (v > 0 ? '▲ ' : '▼ ') + p.toLocaleString() + '%' : '0%'}</span><span class="tp-sr">${esc(text)}</span></span>` };
    }

    // The columns that need totals: those on screen and the fields stacked under them.
    withStackIns(cols) {
      const m = this.stackMap().map;
      const out = cols.slice();
      for (const c of cols) for (const x of m.get(c.key) || []) if (!x.tline && !out.includes(x)) out.push(x);
      return out;
    }

    // A stacked cell's inner HTML: line 1, then each extra line in smaller text. Lines that don't fit the row
    // height are still read by screen readers, as are the extra lines' names.
    stackHtml(first, lines, isNum) {
      const fit = this.lineFit || 1;
      // Text in line 1 may wrap onto the space the other lines leave, like a long product name. Numbers never wrap.
      const room = fit - lines.length;
      return (room > 1 && !isNum ? `<span class="tp-ln w" style="-webkit-line-clamp:${room}">${first}</span>` : `<span class="tp-ln">${first}</span>`) + lines.map((l, k) => {
        const sr = `<span class="tp-sr">, ${esc(l.label)}: </span>`;
        return k + 1 < fit ? `<span class="tp-ln s${l.cls || ''}"${l.attr || ''}>${sr}${l.h}</span>` : `<span class="tp-sr">, ${esc(l.label)}: ${l.sr || l.h}</span>`;
      }).join('');
    }

    // The column a field is shown under, if any.
    stackHostOf(key) {
      for (const [h, list] of this.stackMap().map) if (list.some(x => x.key === key)) return h;
      return null;
    }

    // Extra lines for a total or subtotal row, from each field's own total.
    // notSet: in the totals row, authors get the "Not set" button for a line whose total nobody has chosen.
    stackTotals(list, tot, notSet, rows) {
      return list.map(x => {
        if (x.tline) return this.trendLineItem(x, rows ? this.onMix(x, () => this.mixParts(rows)) : null);
        const v = this.hasTotal(x) ? tot[x.key] : null;
        return { label: x.label || this.labelFor(x), h: v != null ? esc(this.totText(x, v)) : notSet && x.total && x.total.unset ? this.unsetBtn(x) : '', sr: v == null && notSet && x.total && x.total.unset ? 'Not set' : null, cls: this.negCls(x, v) };
      });
    }

    unsetBtn(c) {
      return `<button type="button" class="tp-unset" data-k="${esc(c.key)}" title="${esc('Set how ' + this.labelFor(c) + ' totals in Format → Columns')}">Not set</button>`;
    }

    // A share of the total only means something for a column whose total is a sum.
    addsUp(c) {
      return R.resolveTotal(this.withShown(c), this.store.columns.filter(x => !x.virtual).map(x => this.withShown(x)), this.cfg.rules && this.cfg.rules.doc, this.cfg.totalOverrides[c.key], this.cfg.totalsDefaults).type === 'sum';
    }

    // The weight column chosen for a number column's total, when the author allows weighted averages.
    weightFor(c) {
      if (!this.cfg.viewerWeights || c.virtual) return null;
      const k = this.layout.weights && this.layout.weights[c.key];
      const w = k && k !== c.key && this.colDef(k);
      // A field shown as a line under another column still counts; only a parameter or Hide when rule rules it out.
      return w && w.isNum && !w.virtual && !this.ownHidden(w) ? k : null;
    }

    // Sorts are a list of { key, dir }, first one wins; older layouts stored a single object.
    sortList() { const s = this.layout.sort; return !s ? [] : Array.isArray(s) ? s : s.key ? [s] : []; }

    // Subtotal levels, outermost first; older layouts stored a single column key.
    groupKeys() { const g = this.layout.groupBy; return !g ? [] : Array.isArray(g) ? g.slice(0, MAX_LEVELS) : [g]; }

    // ---------- % of total columns ----------

    // Table calculation columns: % of total (layout.pct), plus rank, running total, difference and
    // % difference (layout.calc). Each sits right after the column it is based on.
    virtualDefs() {
      const lay = this.layout;
      const num = k => { const c = k && this.colDef(k); return !!(c && c.isNum && !c.virtual); };
      const out = [];
      for (const k of lay.pct || []) if (num(k)) out.push({ kind: 'pct', src: k, key: '__pct:' + k });
      for (const d of lay.calc || []) {
        if (!num(d.src) || ((d.kind === 'diff' || d.kind === 'pdiff') && !num(d.other))) continue;
        out.push(Object.assign({ key: calcKey(d) }, d));
      }
      // A stacked line can be a column's own % of total or % of group.
      for (const [host, t] of Object.entries(this.cfg.columnTypes)) {
        for (const l of t.lines) {
          const m = /^__(pct|pgrp):(.+)$/.exec(l.field);
          if (m && m[2] === host && num(host) && !out.some(d => d.key === l.field)) out.push({ kind: m[1], src: host, key: l.field });
        }
      }
      return out;
    }

    syncVirtual() {
      const st = this.store;
      const defs = this.virtualDefs();
      const want = new Set(defs.map(d => d.key));
      st.columns = st.columns.filter(c => !c.virtual || want.has(c.key));
      for (const d of defs) {
        if (st.columns.some(c => c.key === d.key)) continue;
        const src = this.colDef(d.src);
        const loc = R.localeOf(src.spec);
        const spec = d.kind === 'pct' || d.kind === 'pgrp' ? Object.assign({ cur: '', pct: true, dec: 2, group: false, scale: '', neg: 'minus' }, loc, { curPost: false, curSp: '' })
          : d.kind === 'pdiff' ? Object.assign({ cur: '', pct: true, dec: 1, group: false, scale: '', neg: 'minus' }, loc, { curPost: false, curSp: '' })
          : d.kind === 'rank' ? Object.assign({ cur: '', pct: false, dec: 0, group: true, scale: '', neg: 'minus' }, loc, { curPost: false, curSp: '' }) : src.spec;
        const excelFmt = d.kind === 'pct' || d.kind === 'pgrp' ? '0.00%;-0.00%' : d.kind === 'pdiff' ? '0.0%;-0.0%' : d.kind === 'rank' ? '#,##0' : src.excelFmt;
        const col = { key: d.key, name: '', virtual: true, vkind: d.kind, srcKey: d.src, otherKey: d.other, dir: d.dir, isNum: true, dataType: 'float', spec, excelFmt, ownSpec: spec, ownExcel: excelFmt };
        st.columns.push(col);
        col.name = this.labelFor(col);
        st.raw[d.key] = new Array(st.n).fill(NaN);
        st.fmt[d.key] = new Array(st.n).fill(null);
      }
    }

    // Shares are of the filtered total, so they always add up to 100% of what is on screen. Ranks cover the
    // filtered rows. Running totals are filled later, once the final row order is known.
    fillVirtual(idx, cols) {
      const st = this.store;
      // % of group divides by the subtotal of the innermost group a row sits in (the whole table when there are none).
      const gks = this.groupKeys().filter(k => (cols || []).some(c => c.key === k));
      const rowGroup = i => gks.map(k => { const f = st.fmt[k][i]; return f == null ? NUL : f; }).join('\u0001');
      for (const c of st.columns) {
        if (!c.virtual || c.vkind === 'run') continue;
        const src = st.raw[c.srcKey], raw = st.raw[c.key], fmt = st.fmt[c.key];
        if (raw.length !== st.n) { raw.length = st.n; fmt.length = st.n; }
        raw.fill(NaN);
        if (c.vkind === 'rank') {
          const dir = c.dir === 'asc' ? 1 : -1;
          // A zero usually means no activity ($0 Sales for a city with no orders), so zeros always rank last,
          // tied with each other, whichever direction is best. Blanks get no rank.
          const rows = idx.filter(i => src[i] === src[i]).sort((a, b) => {
            const za = src[a] === 0, zb = src[b] === 0;
            return za !== zb ? (za ? 1 : -1) : dir * (src[a] - src[b]);
          });
          rows.forEach((i, k) => { raw[i] = k && src[i] === src[rows[k - 1]] ? raw[rows[k - 1]] : k + 1; });
        } else if (c.vkind === 'diff' || c.vkind === 'pdiff') {
          const oth = st.raw[c.otherKey];
          for (let i = 0; i < st.n; i++) {
            const a = src[i], b = oth[i];
            if (a !== a || b !== b) continue;
            raw[i] = c.vkind === 'diff' ? a - b : b ? (a - b) / b : NaN;
          }
        } else if (c.vkind === 'pgrp') {
          const sums = new Map();
          for (const i of idx) { const v = src[i]; if (v !== v) continue; const g = rowGroup(i); sums.set(g, (sums.get(g) || 0) + v); }
          for (const i of idx) { const v = src[i], t = sums.get(rowGroup(i)); raw[i] = v === v && t ? v / t : NaN; }
        } else {
          let total = 0;
          for (const i of idx) { const v = src[i]; if (v === v) total += v; }
          for (let i = 0; i < st.n; i++) { const v = src[i]; raw[i] = v === v && total ? v / total : NaN; }
        }
        for (let i = 0; i < st.n; i++) fmt[i] = raw[i] === raw[i] ? R.formatNumber(raw[i], c.spec) : null;
      }
    }

    // Running totals follow the rows in the order shown (inside subtotal groups, in group order).
    fillRunning(cols, idx) {
      const st = this.store;
      const runs = cols.filter(c => c.vkind === 'run');
      if (!runs.length) return;
      const order = this.groups ? this.orderedRows(this.groups)
        : this.topRoot ? this.topRoot.shown.concat(this.topRoot.node ? this.topRoot.node.rows : []) : idx;
      for (const c of runs) {
        const src = st.raw[c.srcKey], raw = st.raw[c.key], fmt = st.fmt[c.key];
        raw.fill(NaN); fmt.fill(null);
        let acc = 0;
        for (const i of order) { const v = src[i]; if (v === v) acc += v; raw[i] = acc; fmt[i] = R.formatNumber(acc, c.spec); }
      }
    }

    // ---------- links ----------

    safeUrl(s) {
      if (!s) return null;
      try {
        const u = new URL(String(s).trim());
        return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
      } catch (e) { return null; }
    }

    linkFor(c) {
      const l = this.cfg.links[c.key] || {};
      if (c.isUrl) return l.mode === 'off' ? null : { urlKey: c.key, label: l.label || '' };
      if (l.linkTo && this.colDef(l.linkTo)) return { urlKey: l.linkTo, label: '' };
      return null;
    }

    // The text a cell shows: a link's label when one is set, otherwise the value.
    shownText(c, i) {
      const l = this.linkFor(c);
      if (l && l.label && this.safeUrl(this.store.fmt[l.urlKey][i])) return l.label;
      return this.store.fmt[c.key][i];
    }

    // The column as rules see it: a header that follows a parameter adds the value it shows.
    withShown(col) {
      const p = this.paramFor(col);
      return p ? { key: col.key, name: col.name, isNum: col.isNum, shown: p.value } : col;
    }

    paramFor(col) {
      const link = this.cfg.headerLinks[col.field || col.key];
      if (link === '') return null;
      if (link) return this.params.find(p => p.name.toLowerCase() === String(link).toLowerCase()) || null;
      const names = this.params.map(p => p.name);
      const picked = Object.keys(this.cfg.headerLinks).map(k => { const d = this.store && this.colDef(k); return d ? [d.name, this.cfg.headerLinks[k]] : null; }).filter(Boolean);
      const hit = R.matchParam(col.name, names, picked);
      return hit ? this.params[names.indexOf(hit)] : null;
    }

    labelFor(col) {
      const lay = this.layout;
      const l = lay.labels && lay.labels[col.key];
      const when = l && lay.labelWhen && lay.labelWhen[col.key];
      if (l && (when == null || !this.paramFor(col) || this.paramFor(col).value === when)) return l;
      if (col.virtual) {
        const src = this.colDef(col.srcKey), oth = col.otherKey && this.colDef(col.otherKey);
        const s = src ? this.labelFor(src) : col.srcKey, o = oth ? this.labelFor(oth) : '';
        return { pct: s + ' % of total', pgrp: s + ' % of group', rank: s + ' rank', run: s + ' running total', diff: s + ' − ' + o, pdiff: s + ' vs ' + o + ' %' }[col.vkind || 'pct'];
      }
      const p = this.paramFor(col);
      return p ? p.value : col.name;
    }

    // A column hides itself when its header parameter is set to "(none)", or when its "Hide when" rule matches the
    // chosen parameter's current value. Table calculation columns follow the column they're based on.
    autoHidden(col) {
      if (col.virtual && this.stackMap().ins.has(col.key)) return true;
      // A table calculation stays when its field moves under another column as a line; only a hidden field hides it.
      if (col.virtual) {
        const src = this.colDef(col.srcKey), oth = col.otherKey && this.colDef(col.otherKey);
        return (!!src && this.ownHidden(src)) || (!!oth && this.ownHidden(oth));
      }
      // A trend column hides with the number it shows.
      if (col.chart && col.trendOf) { const m = this.colDef(col.trendOf); if (m && this.ownHidden(m)) return true; }
      return this.inDetails(col.key) || this.stackMap().ins.has(col.key) || this.ownHidden(col);
    }

    // Hidden by its own parameter or "Hide when" rule; a stacked line hidden this way is left out of its cell.
    ownHidden(col) {
      // The chart column follows the settings made on its split field.
      const rule = this.cfg.hideWhen && this.cfg.hideWhen[col.field || col.key];
      if (rule && rule.param && rule.values) {
        const p = this.params.find(x => x.name.toLowerCase() === String(rule.param).toLowerCase());
        if (p) {
          const cur = [String(p.value).trim().toLowerCase(), String(p.raw).trim().toLowerCase()];
          if (String(rule.values).split(',').map(v => v.trim().toLowerCase()).filter(Boolean).some(v => cur.includes(v))) return true;
        }
      }
      if (!this.cfg.autoHideNone) return false;
      const p = this.paramFor(col);
      if (!p) return false;
      const v = p.value.trim().toLowerCase();
      return v === '' || this.cfg.noneValues.some(n => n.toLowerCase() === v);
    }

    // ---------- pipeline ----------

    // A viewer on a shared layout they haven't changed gets the author's newer version of it.
    followShared() {
      const ps = this.presets;
      if (this.authoring || !ps || ps.kind !== 'shared' || !ps.applied) return;
      const p = this.activePreset();
      if (!p) return;
      const now = normLayout(p.layout);
      if (now === ps.applied || normLayout(this.currentLayout()) !== ps.applied) return;
      this.setLocal(p.layout);
      ps.applied = now;
      this.savePresets();
      if (p.params) this.restoreParams(p.params);
    }

    refresh() {
      if (!this.store) return;
      if (this.src) {
        const was = this.store;
        this.store = this.rollUp(this.src);
        // Turning the split on or off changes the rows: drop the cell range and any selected mark without a row now.
        if (was !== this.store && (was.src || this.store.src)) {
          this.range = null;
          if (this.selected && this.selected.size) { const have = new Set(this.store.tuple); for (const t of Array.from(this.selected)) if (!have.has(t)) this.selected.delete(t); }
        }
      }
      this.followShared();
      const t0 = performance.now();
      this.computeView();
      this.renderHead();
      this.renderBody(true);
      this.renderBar();
      if (this.timing) this.timing.draw = performance.now() - t0;
      this.renderBar();
    }

    computeView() {
      const st = this.store;
      const lay = this.layout;
      this.syncVirtual();
      this.applyFormats();
      const hidden = new Set(lay.hidden || []);
      const cols = [];
      for (const k of this.orderedKeys()) {
        const c = this.colDef(k);
        if (!c || hidden.has(k) || this.autoHidden(c)) continue;
        cols.push(c);
      }
      const widths = lay.widths || {};
      let left = 0;
      const nFrozen = this.frozenCount(cols);
      cols.forEach((c, i) => {
        c.w = Math.max(MIN_W, widths[c.key] || (c.chart ? (this.mixOf(c).chart === 'pie' ? 96 : 150) : c.isNum ? 110 : 140));
        c.label = this.labelFor(c);
        c.frozen = i < nFrozen;
        c.left = left;
        if (c.frozen) left += c.w;
      });
      this.frozenWidth = left;
      const sm = this.stackMap().map;
      const stk = cols.map(c => {
        const list = (sm.get(c.key) || []).filter(x => x.virtual || x.tline || !this.ownHidden(x));
        list.forEach(x => { if (!x.tline) x.label = this.labelFor(x); });
        return list.length ? list : null;
      });
      // A field shown as a line still sorts and ranks the table: moving it under a column changes how it looks, not what it does.
      const live = new Set(cols.map(c => c.key));
      stk.forEach(l => { if (l) l.forEach(x => live.add(x.key)); });
      this.liveKeys = live;
      // Table filters belong to what a column shows: hiding the column, or switching its field with a parameter, drops them.
      const shownNow = {};
      for (const c of cols) if (!c.virtual) { const p = this.paramFor(c); shownNow[c.key] = p ? p.value : ''; }
      // Not while a saved layout is still setting its parameters: its filters belong to what the columns will show.
      if (!this.restoring) for (const k of Object.keys(this.filters)) {
        if (!(k in shownNow) || (this.filterShown && k in this.filterShown && this.filterShown[k] !== shownNow[k])) delete this.filters[k];
      }
      if (!this.restoring) this.filterShown = shownNow;

      const idx = this.filterRows(cols);
      this.fillVirtual(idx, cols);
      this.sortRows(idx, this.sortList(), cols);
      this.viewCols = cols;
      const totals = this.computeTotals(cols, idx);
      this.computeCfStats(cols, idx);
      const disp = this.groupRows(cols, idx, this.groupKeys());
      this.fillRunning(cols, idx);
      this.view = { cols, idx, disp, totals, nFrozen, stk, spans: this.groupSpans(cols) };
      this.viewStore = st;
      this.detailDrawn = null;
    }

    // ---------- column groups ----------

    // Membership is set by the author and never changes when columns move; the header spans each run of
    // adjacent members, so a member moved away shows the label again in its new spot.
    groupOf(c) { return (c.virtual ? this.cfg.colGroups[c.srcKey] : this.cfg.colGroups[c.key] || (c.field && this.cfg.colGroups[c.field])) || ''; }

    groupNames() {
      const seen = [];
      for (const k of this.orderedKeys()) {
        const c = this.colDef(k);
        const g = c && this.groupOf(c);
        if (g && !seen.includes(g)) seen.push(g);
      }
      return seen;
    }

    groupSpans(cols) {
      if (this.layout.hideGroups || !cols.some(c => this.groupOf(c))) return null;
      const spans = [];
      cols.forEach((c, i) => {
        const g = this.groupOf(c), last = spans[spans.length - 1];
        if (last && last.label === g && last.frozen === c.frozen) last.end = i;
        else spans.push({ label: g, start: i, end: i, frozen: c.frozen });
      });
      return spans;
    }

    // The full run of adjacent columns in the same group (a header split by the freeze line is one group).
    groupRun(start, end) {
      const cols = this.view.cols;
      const g = this.groupOf(cols[start]);
      while (start > 0 && this.groupOf(cols[start - 1]) === g) start--;
      while (end < cols.length - 1 && this.groupOf(cols[end + 1]) === g) end++;
      return { start, end };
    }

    setGroups(change) {
      if (!this.authoring) return;
      const before = this.undoPoint('changing column groups');
      const g = Object.assign({}, this.cfg.colGroups);
      change(g);
      Object.keys(g).forEach(k => { if (!g[k]) delete g[k]; });
      this.cfg.colGroups = g;
      this.addUndo(before);
      this.saveConfig();
      this.refresh();
    }

    frozenCount(cols) {
      const f = this.layout.freeze;
      let n;
      if (typeof f === 'number') n = f;
      else {
        n = 0;
        while (n < cols.length && this.paramFor(cols[n])) n++;
        if (!n) while (n < cols.length && !cols[n].isNum) n++;
      }
      n = Math.max(0, Math.min(n, cols.length));
      const width = cols.slice(0, n).reduce((s, c) => s + Math.max(MIN_W, (this.layout.widths || {})[c.key] || (c.isNum ? 110 : 140)), 0);
      this.freezePaused = n > 0 && width > this.scroller.clientWidth * FREEZE_MAX;
      return this.freezePaused ? 0 : n;
    }

    filterRows(cols) {
      const st = this.store;
      const n = st.n;
      const tests = [];
      const mode = this.cfg.filterMode;
      for (const c of cols) {
        const f = !c.virtual && !c.chart && this.filters[c.key];
        if (!f) continue;
        if (c.isNum && (f.min !== '' && f.min != null || f.max !== '' && f.max != null)) {
          const lo = f.min === '' || f.min == null ? -Infinity : Number(f.min);
          const hi = f.max === '' || f.max == null ? Infinity : Number(f.max);
          const raw = st.raw[c.key];
          const scale = this.shownFactor(c);
          tests.push(i => { const v = raw[i] * scale; return v >= lo && v <= hi; });
        } else if (!c.isNum && f.text) {
          const q = f.text.toLowerCase();
          const fmt = st.fmt[c.key];
          if (mode === 'startswith') tests.push(i => fmt[i] != null && fmt[i].toLowerCase().startsWith(q));
          else if (mode === 'exact') tests.push(i => fmt[i] != null && fmt[i].toLowerCase() === q);
          else tests.push(i => fmt[i] != null && fmt[i].toLowerCase().indexOf(q) >= 0);
        }
        const span = this.isDateCol(c) && this.dateSpan(f);
        if (span) {
          const d = c.isDate ? st.raw[c.key] : st.dates[c.key];
          const per = this.datePeriodOf(c);
          // A week, month, quarter or year shows when any of its days is in the range; other dates match exactly.
          if (per) tests.push(i => d[i] != null && d[i] < span[1] && per.end(d[i]) > span[0]);
          else tests.push(i => d[i] != null && d[i] >= span[0] && d[i] < span[1]);
        }
        if (f.keep || f.exclude) {
          const fmt = st.fmt[c.key], raw = st.raw[c.key];
          const v = c.isNum ? i => (raw[i] === raw[i] && raw[i] != null ? raw[i] : NUL) : i => fmt[i] == null ? NUL : fmt[i];
          if (f.keep) { const s = new Set(f.keep); tests.push(i => s.has(v(i))); }
          if (f.exclude) { const s = new Set(f.exclude); tests.push(i => !s.has(v(i))); }
        }
      }
      if (this.search) {
        const q = this.search.toLowerCase();
        // Matches what each cell shows, so a link labeled "View" isn't found by its hidden address.
        const shown = this.withStackIns(cols).filter(c => !c.virtual && !c.chart).map(c => {
          const l = this.linkFor(c);
          return l && l.label ? i => this.shownText(c, i) : (f => i => f[i])(st.fmt[c.key]);
        });
        tests.push(i => shown.some(get => { const v = get(i); return v != null && v.toLowerCase().indexOf(q) >= 0; }));
      }
      const idx = [];
      outer: for (let i = 0; i < n; i++) {
        for (let t = 0; t < tests.length; t++) if (!tests[t](i)) continue outer;
        idx.push(i);
      }
      return idx;
    }

    sortKeyArray(c) {
      const st = this.store;
      if (c.isNum || c.isDate) return { arr: st.raw[c.key], num: true };
      if (st.dates[c.key]) return { arr: st.dates[c.key], num: true };
      return { arr: st.fmt[c.key], num: false };
    }

    // With no sort chosen, order rows A to Z by the text columns on the left, like a crosstab.
    defaultSort(idx, cols) {
      const keys = [];
      for (const c of cols) { if (c.isNum) break; keys.push(Object.assign(this.sortKeyArray(c), { last: this.lastFlags(c) })); }
      if (!keys.length) return;
      // "Shown last" values sort after the other values of their own column, so a city called "Texas Other"
      // ends up last among the Texas cities rather than at the bottom of the table.
      idx.sort((a, b) => {
        for (const { arr, num, last } of keys) {
          if (last && last[a] !== last[b]) return last[a] ? 1 : -1;
          const x = arr[a], y = arr[b];
          const xn = x == null || x !== x, yn = y == null || y !== y;
          if (xn || yn) { if (xn !== yn) return xn ? 1 : -1; continue; }
          const d = num ? (x < y ? -1 : x > y ? 1 : 0) : collator.compare(x, y);
          if (d) return d;
        }
        return a - b;
      });
    }

    // A test for the "shown last" values as whole words, ignoring case: "Other" matches "Other" and
    // "Texas Other" but not "Mother". Null when the setting is empty.
    lastMatcher() {
      const vals = String((this.cfg.lastRows && this.cfg.lastRows.values) || '').split(',').map(v => v.trim()).filter(Boolean);
      if (!vals.length) return null;
      const sig = vals.join('\u0001');
      if (this.lastSig !== sig) {
        const words = vals.map(v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
        this.lastRe = new RegExp('(?:^|[^\\p{L}\\p{N}])(?:' + words + ')(?=$|[^\\p{L}\\p{N}])', 'iu');
        this.lastSig = sig;
      }
      const re = this.lastRe;
      return s => s != null && re.test(String(s));
    }

    // Per text column, which rows hold a "shown last" value (null for columns with none).
    lastFlags(c) {
      const isLast = this.lastMatcher();
      if (!isLast || c.isNum || c.isDate) return null;
      const fmt = this.store.fmt[c.key];
      let any = false;
      const flags = fmt.map(v => { const f = isLast(v); if (f) any = true; return f; });
      return any ? flags : null;
    }

    // Each sort breaks ties left by the one before it; empty values always go last.
    sortRows(idx, sorts, cols) {
      const live = this.liveKeys || new Set(cols.map(x => x.key));
      const keys = sorts.filter(s => live.has(s.key)).map(s => {
        const c = this.colDef(s.key);
        return c && c.vkind !== 'run' && Object.assign(this.sortKeyArray(c), { dir: s.dir === 'desc' ? -1 : 1 });
      }).filter(Boolean);
      if (!keys.length) return this.defaultSort(idx, cols);
      // When the author keeps them last even when sorted, rows holding a "shown last" value in any visible text
      // column go after the rest, which are sorted as usual.
      let lastRow = null;
      if (this.cfg.lastRows.always) {
        const lead = [];
        for (const c of cols) { if (c.isNum) break; lead.push(c); }
        const flags = lead.map(c => this.lastFlags(c)).filter(Boolean);
        if (flags.length) lastRow = i => flags.some(f => f[i]);
      }
      idx.sort((a, b) => {
        if (lastRow) { const la = lastRow(a), lb = lastRow(b); if (la !== lb) return la ? 1 : -1; }
        for (const { arr, num, dir } of keys) {
          const x = arr[a], y = arr[b];
          const xn = x == null || x !== x, yn = y == null || y !== y;
          if (xn || yn) { if (xn !== yn) return xn ? 1 : -1; continue; }
          const d = num ? (x < y ? -1 : x > y ? 1 : 0) : collator.compare(x, y);
          if (d) return dir * d;
        }
        return a - b;
      });
    }

    totalSpec(c) {
      if (c.chart && this.store.mix !== this.mixOf(c)) return this.onMix(c, () => this.totalSpec(c));
      if (c.chart && this.store.mix.trend) return { type: 'mix', source: 'chart', text: 'The trend of ' + this.labelFor(this.colDef(this.store.mix.measure) || { name: '' }) + ' by ' + this.store.mix.name + '; sorts by ' + (this.store.mix.sortBy === 'change' ? 'the change over the range' : 'the latest period') };
      if (c.chart) return { type: 'mix', source: 'chart', text: 'The mix of ' + this.labelFor(this.colDef(this.store.mix.measure) || { name: '' }) + ' by ' + c.name + (this.store.mix.sortBy ? '; sorts by the share of ' + this.store.mix.sortBy : '') };
      if (c.virtual) {
        if (c.vkind === 'rank') return { type: 'none', source: 'calc', text: 'No total for a rank; zeros rank last and blanks are not ranked' };
        if (c.vkind === 'run') return { type: 'none', source: 'calc', text: 'No total for a running total' };
        if (c.vkind === 'diff' || c.vkind === 'pdiff') {
          const a = this.colDef(c.srcKey), b = this.colDef(c.otherKey);
          a.total = this.totalSpec(a); b.total = this.totalSpec(b);
          return { type: 'diff', mode: c.vkind, a, b, source: 'calc', text: c.vkind === 'diff' ? 'Total of ' + this.labelFor(a) + ' − total of ' + this.labelFor(b) : '(Total of ' + this.labelFor(a) + ' − total of ' + this.labelFor(b) + ') ÷ total of ' + this.labelFor(b) };
        }
        if (c.vkind === 'pgrp') return { type: 'pgrp', source: 'calc', text: this.groupKeys().some(k => (this.viewCols || []).some(x => x.key === k)) ? 'Share of its group' : 'Share of total (no groups)' };
        return { type: 'sum', source: 'pct', text: 'Share of the filtered total' };
      }
      const wk = this.weightFor(c);
      if (wk) return { type: 'wavg', weightKey: wk, source: 'weight', text: 'Average weighted by ' + this.labelFor(this.colDef(wk)) };
      const t = R.resolveTotal(this.withShown(c), this.store.columns.filter(x => !x.virtual).map(x => this.withShown(x)), this.cfg.rules && this.cfg.rules.doc, this.cfg.totalOverrides[c.key], this.cfg.totalsDefaults);
      // A part hidden by its parameter is never named by that parameter's "(none)" value.
      t.text = R.describeTotal(t, this.store.columns.map(x => ({ key: x.key, name: !x.virtual && this.autoHidden(x) && !this.stackMap().ins.has(x.key) ? 'a hidden column' : this.labelFor(x) })));
      return t;
    }

    computeTotals(cols, idx) {
      const out = {};
      for (const c of this.withStackIns(cols)) {
        if (!c.isNum && c.virtual) continue;
        c.total = this.totalSpec(c);
        if (c.isNum || R.isCountTotal(c.total)) out[c.key] = this.totalOf(c, idx);
      }
      // "Total" goes in the first text column that isn't showing a count.
      out.__label = (cols.find(c => !c.isNum && !R.isCountTotal(c.total)) || {}).key || null;
      return out;
    }

    // Columns that show a value on total and subtotal rows: number columns, and text columns set to count.
    hasTotal(c) { return c.isNum || R.isCountTotal(c.total); }

    // Counts are whole numbers, whatever the column's own format.
    totText(c, v) { return R.formatNumber(v, this.isCountCol(c) ? Object.assign({}, COUNT_SPEC, R.localeOf(c.spec)) : c.spec); }

    // A count total, or a difference between two count totals: both are whole numbers.
    isCountCol(c) {
      const t = c.total;
      return R.isCountTotal(t) || !!(t && t.type === 'diff' && t.mode === 'diff' && R.isCountTotal(t.a.total) && R.isCountTotal(t.b.total));
    }

    // Difference columns total from their two columns' own totals, so ratio columns compare correctly.
    totalOf(c, rows, parentRows) {
      if (c.chart) return this.onMix(c, () => this.mixSortVal(this.mixParts(rows)));
      const t = c.total;
      if (t && t.type === 'pgrp') {
        const src = this.store.raw[c.srcKey];
        const sum = list => { let s = 0; for (const i of list) { const v = src[i]; if (v === v) s += v; } return s; };
        // The parent's sum is shared by all its groups, so it is worked out once per parent.
        this.pgrpCache = this.pgrpCache || new WeakMap();
        let byKey = parentRows && this.pgrpCache.get(parentRows);
        if (parentRows && !byKey) this.pgrpCache.set(parentRows, byKey = new Map());
        const a = sum(rows);
        let b = a;
        if (parentRows) { b = byKey.get(c.srcKey); if (b === undefined) byKey.set(c.srcKey, b = sum(parentRows)); }
        return b ? a / b : null;
      }
      if (t && t.type === 'diff') {
        const A = this.totalOf(t.a, rows), B = this.totalOf(t.b, rows);
        if (A == null || B == null) return null;
        return t.mode === 'diff' ? A - B : B ? (A - B) / B : null;
      }
      // A number that went blank on some combined rows has no total: averaging or counting the rest would be wrong.
      const st = this.store, roll = c.isNum && st.rollSpec && st.rollSpec.get(c.key);
      if (roll && roll.type === 'none' && rows.some(i => st.srcRows[i].length > 1)) return null;
      return R.computeTotal(t, c.key, rows, k => this.store.raw[k], c.isNum ? null : k => this.store.fmt[k]);
    }

    // Builds up to three nested subtotal levels. Group keys are paths, so the same city under two states
    // collapses separately.
    groupRows(cols, idx, keys) {
      const gcs = keys.map(k => cols.find(c => c.key === k)).filter(Boolean);
      this.groups = null;
      this.groupCols = gcs;
      this.topRoot = null;
      this.runStart = new Set();
      if (!gcs.length) {
        if (!this.topNActive()) return idx;
        this.topRoot = this.topFor(idx, '', 0, cols);
        const flat = [];
        this.emitTop(flat, this.topRoot, idx);
        return flat;
      }
      const sorts = this.sortList();
      const firstNum = sorts.map(s => (this.liveKeys && this.liveKeys.has(s.key)) ? this.colDef(s.key) : null).find(c => c && c.isNum);
      const numDir = firstNum && sorts.find(s => s.key === firstNum.key).dir === 'desc' ? -1 : 1;
      // Date columns order their groups by date, not by the text of the date.
      const byLabel = (a, b) => a.sv != null && b.sv != null ? a.sv - b.sv : collator.compare(a.label, b.label);
      const nullLast = (a, b) => (a.isNull ? 1 : 0) - (b.isNull ? 1 : 0);
      const tcols = this.withStackIns(cols);
      const build = (rows, level, prefix) => {
        const gc = gcs[level];
        const fmt = this.store.fmt[gc.key];
        const dateArr = gc.isDate ? this.store.raw[gc.key] : this.store.dates[gc.key] || null;
        const map = new Map();
        for (const i of rows) {
          const k = fmt[i] == null ? '\u0000null' : fmt[i];
          let g = map.get(k);
          if (!g) map.set(k, g = { type: 'group', key: prefix + k, label: fmt[i] == null ? this.nullFor(gc) : fmt[i], isNull: fmt[i] == null, rows: [], level, colKey: gc.key, sv: dateArr ? dateArr[i] : null });
          g.rows.push(i);
        }
        const list = Array.from(map.values());
        for (const g of list) {
          g.totals = {};
          for (const c of tcols) if (this.hasTotal(c)) g.totals[c.key] = this.totalOf(c, g.rows, rows);
          if (level + 1 < gcs.length) g.children = build(g.rows, level + 1, g.key + '\u0001');
          else g.top = this.topFor(g.rows, g.key, level + 1, cols);
        }
        // A sort on this level's own column orders its groups by name. Otherwise the first number sort orders
        // the groups at every level by their subtotal, as well as the rows inside them.
        const own = sorts.find(s => s.key === gc.key);
        if (own) {
          const d = own.dir === 'desc' ? -1 : 1;
          list.sort((a, b) => nullLast(a, b) || d * byLabel(a, b));
        } else if (firstNum && list.some(g => g.totals[firstNum.key] != null)) {
          list.sort((a, b) => {
            const x = a.totals[firstNum.key], y = b.totals[firstNum.key];
            if (x == null || y == null) return x == null && y == null ? byLabel(a, b) : x == null ? 1 : -1;
            return x === y ? byLabel(a, b) : (x < y ? -numDir : numDir);
          });
        } else list.sort((a, b) => nullLast(a, b) || byLabel(a, b));
        // Groups named like "Other" go after the others at their level (only in the default order unless
        // the author keeps them last when sorted).
        const isLast = this.lastMatcher();
        if (isLast && (!sorts.length || this.cfg.lastRows.always)) {
          const keep = list.filter(g => !isLast(g.label));
          if (keep.length !== list.length) return keep.concat(list.filter(g => isLast(g.label)));
        }
        return list;
      };
      this.groups = build(idx, 0, '');
      const disp = [];
      const below = this.subBelow();
      const walk = list => {
        for (const g of list) {
          const skip = this.skipGroup(g);
          if (!skip) {
            if (this.isCollapsed(g)) { disp.push(g); continue; }
            if (!below) disp.push(g);
          } else if (!g.children) this.runStart.add(g.rows[0]);
          if (g.children) walk(g.children);
          else this.emitTop(disp, g.top, g.rows);
          if (!skip && below) disp.push(g);
        }
      };
      walk(this.groups);
      return disp;
    }

    // ---------- top N ----------

    // The active Top N, if its column is on screen.
    topNActive() {
      const t = this.layout.topN;
      if (!t || !t.key || !(t.n > 0)) return null;
      const c = this.colDef(t.key);
      return c && c.isNum && this.view && this.liveKeys && this.liveKeys.has(t.key) ? t : null;
    }

    // Splits rows (already in display order) into the top N by the chosen column and the rest. Zeros and blanks
    // never make the top; ties at the cutoff follow the display order.
    topSplit(rows, t) {
      const v = this.store.raw[t.key];
      const dir = t.dir === 'bottom' ? 1 : -1;
      const cand = rows.map((i, pos) => ({ i, pos })).filter(o => v[o.i] === v[o.i] && v[o.i] != null && v[o.i] !== 0);
      cand.sort((a, b) => dir * (v[a.i] - v[b.i]) || a.pos - b.pos);
      const keep = new Set(cand.slice(0, t.n).map(o => o.i));
      return { shown: rows.filter(i => keep.has(i)), other: rows.filter(i => !keep.has(i)) };
    }

    // Works out the top rows and the "Other" row (which totals the rest with the usual rules) for a group or the
    // whole table. Null when Top N is off.
    topFor(rows, key, level, cols) {
      const t = this.topNActive();
      if (!t) return null;
      const { shown, other } = this.topSplit(rows, t);
      if (!other.length) return { shown, node: null };
      const node = { type: 'group', isOther: true, key: '\u0002other\u0001' + key, label: 'Other', rows: other, level, colKey: this.otherLabelKey(cols), totals: {} };
      for (const c of this.withStackIns(cols)) if (this.hasTotal(c)) node.totals[c.key] = this.totalOf(c, other, rows);
      return { shown, node };
    }

    // Adds the rows to the display: all of them, or the top rows, then Other (and its rows when it is open).
    emitTop(disp, top, rows) {
      if (!top) { for (const i of rows) disp.push(i); return; }
      for (const i of top.shown) disp.push(i);
      if (!top.node) return;
      const below = this.subBelow();
      if (!below) disp.push(top.node);
      if (this.otherOpen.has(top.node.key)) {
        // Below the rows, Other's own rows follow the top rows directly, so they start a new run of repeated values.
        if (below && top.node.rows.length) this.runStart.add(top.node.rows[0]);
        for (const i of top.node.rows) disp.push(i);
      }
      if (below) disp.push(top.node);
    }

    subBelow() { return this.cfg.totals.subtotals === 'below'; }

    // A subtotal row below its rows reads "Cable Total"; above them it just names the group.
    grpLabel(d) { return d.isOther || !this.subBelow() ? d.label : d.label + ' ' + this.totalWord(); }

    // A group of one row has no subtotal row when the author turns that on; its row shows as if open.
    skipGroup(g) { return !!this.cfg.totals.skipSingle && !g.isOther && g.rows.length === 1 && !(g.top && g.top.node); }

    flagsDups(c) { const r = this.cfg.cf[c.key]; return !!(r && r.type === 'dups') && !(this.layout.cfOff || []).includes(c.key); }

    totalWord() { return this.cfg.totals.label || 'Total'; }

    // Data rows of groups in display order: nested groups in turn, and with Top N the top rows before Other's.
    orderedRows(list) {
      const out = [];
      const walk = l => {
        for (const g of l) {
          if (g.children) walk(g.children);
          else if (g.top) { out.push(...g.top.shown); if (g.top.node) out.push(...g.top.node.rows); }
          else out.push(...g.rows);
        }
      };
      walk(list);
      return out;
    }

    // The Other label goes in the first text column that isn't a subtotal column.
    otherLabelKey(cols) {
      const g = new Set((this.groupCols || []).map(c => c.key));
      const c = cols.find(x => !x.isNum && !g.has(x.key) && !this.hasTotal(x)) || cols.find(x => !x.isNum && !this.hasTotal(x)) || cols.find(x => !x.isNum) || cols[0];
      return c ? c.key : null;
    }

    groupsAtLevel(level) {
      const out = [];
      const walk = list => { for (const g of list || []) { if (g.level === level) out.push(g); else if (g.level < level) walk(g.children); } };
      walk(this.groups);
      return out;
    }

    nullFor(c) {
      const t = this.cfg.nullText;
      return c.isNum ? t.number : c.isDate ? t.date : t.string;
    }

    // A number that couldn't be combined from several sheet rows is blank, not Null: the sheet did have values.
    notCombined(c, i) {
      const st = this.store, t = c.isNum && st.rollSpec && st.rollSpec.get(c.key);
      return !!t && t.type === 'none' && st.srcRows[i].length > 1;
    }

    // ---------- DOM ----------

    buildDom() {
      this.el.innerHTML = `
        <div class="tp-bar">
          <input class="tp-search" type="search" placeholder="Search" aria-label="Search table" hidden>
          <span class="tp-status" role="status" aria-live="polite"></span>
          <span class="tp-vfs"></span>
          <span class="tp-spacer"></span>
          <button class="tp-chip tp-lchip" type="button" hidden title="Your column changes are saved in this browser only">Custom layout · Reset</button>
          <button class="tp-icon tp-undo" type="button" hidden>${ICONS.undo}</button>
          <button class="tp-icon tp-lay" type="button" title="Saved layouts" aria-label="Layouts" aria-haspopup="dialog" hidden>${ICONS.lay}<span class="tp-lword">Layouts</span></button>
          <button class="tp-icon tp-cols" type="button" title="Show and hide columns" aria-label="Show and hide columns" aria-haspopup="dialog">${ICONS.cols}</button>
          <button class="tp-icon tp-dl" type="button" title="Download" aria-label="Download" aria-haspopup="menu">${ICONS.dl}</button>
          <button class="tp-icon tp-gear" type="button" title="Format table" aria-label="Format table" hidden>${ICONS.gear}</button>
          <button class="tp-icon tp-info" type="button" aria-label="Load timing">${ICONS.info}</button>
        </div>
        <div class="tp-main">
        <div class="tp-scroll" tabindex="0" role="grid" aria-multiselectable="true" aria-label="Table" aria-describedby="tp-kbhelp">
          <div class="tp-grid" role="presentation">
            <div class="tp-top" role="presentation"><div class="tp-head" role="rowgroup"></div><div class="tp-tot tp-tot-top" role="rowgroup"></div></div>
            <div class="tp-body" role="presentation"><div class="tp-pad" aria-hidden="true"></div><div class="tp-rows" role="rowgroup"></div></div>
            <div class="tp-tot tp-tot-bottom" role="rowgroup"></div>
          </div>
        </div>
        <aside class="tp-detail" aria-label="Row details" hidden></aside>
        </div>
        <span id="tp-kbhelp" class="tp-sr">Arrow keys move between cells. Enter sorts a column, opens a column group's menu, or opens and closes a subtotal row. Space selects a row. Shift with arrow keys selects cells to copy. Alt+Down Arrow opens a column's menu, and Shift+F10 opens a cell's menu.</span>
        <span class="tp-sr tp-say" aria-live="polite"></span>
        <div class="tp-pop" hidden></div>`;
      const q = s => this.el.querySelector(s);
      this.scroller = q('.tp-scroll');
      this.grid = q('.tp-grid');
      this.head = q('.tp-head');
      this.totTop = q('.tp-tot-top');
      this.totBottom = q('.tp-tot-bottom');
      this.body = q('.tp-body');
      this.pad = q('.tp-pad');
      this.rowsEl = q('.tp-rows');
      this.pop = q('.tp-pop');
      this.statusEl = q('.tp-status');
      this.searchEl = q('.tp-search');

      this.el.addEventListener('click', e => { const b = e.target.closest('.tp-unset'); if (b) { e.stopPropagation(); this.openFormat({ tab: 'columns', col: b.dataset.k }); } });
      this.scroller.addEventListener('scroll', () => { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.renderBody(false); }); });
      window.addEventListener('resize', () => this.refresh());
      this.searchEl.addEventListener('input', () => { clearTimeout(this.searchT); this.searchT = setTimeout(() => { this.search = this.searchEl.value.trim(); this.range = null; this.refresh(); }, 150); });
      q('.tp-lchip').addEventListener('click', e => { if (e.currentTarget.dataset.mode === 'menu') this.openPresets(e.currentTarget); else this.resetLocal(); });
      q('.tp-undo').addEventListener('click', () => { this.undoLayout(); if (!(this.undos || []).length) this.scroller.focus({ preventScroll: true }); });
      q('.tp-lay').addEventListener('click', e => this.openPresets(e.currentTarget));
      q('.tp-vfs').addEventListener('click', e => {
        if (e.target.closest('button[data-all]')) { this.clearFilters(); this.scroller.focus({ preventScroll: true }); return; }
        if (e.target.closest('button[data-top]')) {
          if (this.canEditLayout()) return this.updateLayout({ topN: null });
          this.sessionTopN = null;
          return this.refresh();
        }
        const b = e.target.closest('button[data-k]');
        if (b) this.clearValueFilter(b.dataset.k, !!b.dataset.d);
      });
      q('.tp-cols').addEventListener('click', e => this.openColumnsPicker(e.currentTarget));
      q('.tp-dl').addEventListener('click', e => this.onDownloadClick(e.currentTarget));
      q('.tp-gear').addEventListener('click', () => this.openFormat());
      document.addEventListener('mousedown', e => { this.setKb(false); if (!this.pop.hidden && !this.pop.contains(e.target)) this.closePop(); });
      document.addEventListener('keydown', e => { if (NAV_KEYS.has(e.key)) this.setKb(true); this.onKey(e); });
      this.scroller.addEventListener('keydown', e => { if (e.target === this.scroller) this.onGridKey(e); });
      this.scroller.addEventListener('focus', () => { if (!this.kc) this.kc = { k: this.navPre().indexOf('h'), c: 0 }; this.syncActive(); });
      this.scroller.addEventListener('blur', () => this.syncActive());
      this.sayEl = q('.tp-say');
      // Any native drag would hand text to Tableau, which tries to open it as a new data source.
      document.addEventListener('dragstart', e => e.preventDefault());
      this.wireHead();
      this.wireBody();
      this.detailEl = q('.tp-detail');
      this.detailEl.addEventListener('click', e => {
        if (e.target.closest('.tp-dx')) return this.closeDetail(true);
        const w = e.target.closest('.tp-dmore') && this.detailEl.querySelector('.tp-dtw');
        if (w) w.scrollLeft += Math.max(80, w.clientWidth - w.querySelector('th').offsetWidth);
      });
      // Scroll events don't bubble, so this listens on the way down.
      this.detailEl.addEventListener('scroll', () => { this.mixTipHide(); this.detailCue(); }, { capture: true, passive: true });
      for (const n of ['mouseover', 'focusin']) this.detailEl.addEventListener(n, e => this.detailTip(e.target.closest('[data-dtr]')));
      for (const n of ['mouseleave', 'focusout']) this.detailEl.addEventListener(n, () => this.mixTipHide());
    }

    setStatus(msg, isError) {
      this.statusMsg = msg;
      this.statusErr = !!isError;
      this.renderBar();
    }

    flash(msg) {
      this.setStatus(msg, true);
      clearTimeout(this.flashT);
      this.flashT = setTimeout(() => this.setStatus(null), 5000);
    }

    renderBar() {
      const q = s => this.el.querySelector(s);
      const st = this.store;
      let text = this.statusMsg;
      if (!text && st) {
        const shown = this.view.idx.length;
        const rows = n => n.toLocaleString() + (n === 1 ? ' row' : ' rows');
        text = shown === st.n ? rows(st.n) : shown.toLocaleString() + ' of ' + rows(st.n);
        if (this.search) text = (shown ? shown.toLocaleString() + (shown === 1 ? ' row matches' : ' rows match') : 'No rows match') + ' "' + this.search + '"' + (shown ? ' (of ' + st.n.toLocaleString() + ')' : '');
        if (!st.complete) text = 'Loading ' + st.n.toLocaleString() + ' of ' + (st.total || 0).toLocaleString() + '…';
      }
      if (this.statusEl.textContent !== (text || '')) this.statusEl.textContent = text || '';
      this.statusEl.setAttribute('aria-busy', st && !st.complete ? 'true' : 'false');
      // One chip per column filtered with Keep only / Exclude; clicking it removes that filter.
      const chips = [];
      if (st) {
        for (const c of this.view.cols) {
          const f = this.filters[c.key];
          const dt = f && this.isDateCol(c) && this.dateFilterText(f);
          if (dt) chips.push(`<button type="button" class="tp-chip tp-vchip" data-k="${esc(c.key)}" data-d="1" title="${esc(c.label + ': ' + dt + '\nClick to remove this filter')}">${esc(c.label + ': ' + dt)} ✕</button>`);
          if (!f || !(f.keep || f.exclude)) continue;
          const name = v => this.valueText(c, v);
          const list = (f.keep || f.exclude).map(name);
          const text = c.label + (f.keep ? ': only ' : ': not ') + (list.length > 2 ? list.slice(0, 2).join(', ') + ' +' + (list.length - 2) : list.join(', '));
          chips.push(`<button type="button" class="tp-chip tp-vchip" data-k="${esc(c.key)}" title="${esc(c.label + (f.keep ? ' kept: ' : ' excluded: ') + list.join(', ') + '\nClick to remove this filter')}">${esc(text.length > 48 ? text.slice(0, 47) + '…' : text)} ✕</button>`);
        }
      }
      // Two or more filters, counting the filter row's boxes and search, get one chip that clears them together.
      const active = st ? this.view.cols.reduce((n, c) => { const f = this.filters[c.key] || {}; return n + (f.text || f.min || f.max ? 1 : 0); }, chips.length + (this.search ? 1 : 0)) : 0;
      if (active > 1) chips.unshift(`<button type="button" class="tp-chip tp-vchip" data-all="1" title="Clear the ${active} table filters and search. Tableau's own filters stay.">Clear all filters ✕</button>`);
      const top = st && this.topNActive();
      if (top) {
        const tc = this.colDef(top.key);
        chips.push(`<button type="button" class="tp-chip tp-vchip" data-top="1" title="Showing the ${top.dir === 'bottom' ? 'smallest' : 'largest'} ${top.n} rows${this.groups ? ' in each group' : ''}; the rest are in Other.\nClick to show all rows">${esc((top.dir === 'bottom' ? 'Bottom ' : 'Top ') + top.n + ' by ' + this.labelFor(tc))} ✕</button>`);
      }
      this.syncDetail();
      const vfs = q('.tp-vfs');
      const html = chips.join('');
      if (vfs.innerHTML !== html) vfs.innerHTML = html;
      this.statusEl.classList.toggle('err', !!this.statusErr);
      this.searchEl.hidden = !this.cfg.showSearch;
      q('.tp-gear').hidden = !this.authoring;
      q('.tp-cols').hidden = !this.canEditLayout();
      const chip = q('.tp-lchip');
      const act = this.presets && this.activePreset();
      const last = this.canEditLayout() && (this.undos || []).slice(-1)[0];
      q('.tp-undo').hidden = !last;
      if (last) { q('.tp-undo').title = 'Undo ' + last.name + ' (Ctrl+Z)'; q('.tp-undo').setAttribute('aria-label', 'Undo ' + last.name); }
      q('.tp-lay').hidden = !this.presets || !(this.authoring || this.cfg.allowViewerLayout);
      q('.tp-lay').title = this.authoring ? 'Shared layouts' : 'Saved layouts';
      if (act) {
        chip.hidden = false;
        chip.dataset.mode = 'menu';
        chip.textContent = 'Layout: ' + act.name + (this.presetEdited(act) ? ' (edited)' : '');
        chip.title = chip.textContent + '. Click for layouts.';
      } else {
        chip.hidden = !(this.local && Object.keys(this.local).length) || this.authoring;
        chip.dataset.mode = 'reset';
        chip.textContent = 'Custom layout · Reset';
        chip.title = 'Your column changes are saved in this browser only';
      }
      const t = this.timing;
      q('.tp-info').title = 'Totals Table ' + VERSION + (t ? '\n' : '') + (t ? 'Tableau query ' + (t.query / 1000).toFixed(2) + 's · all rows loaded ' + ((t.fetch || 0) / 1000).toFixed(2) + 's · last draw ' + Math.round(t.draw || 0) + ' ms' + (this.freezePaused ? '\nFreeze paused: frozen columns are wider than 60% of the table.' : '') : '');
    }

    template() { return this.view.cols.map(c => c.w + 'px').join(' '); }

    negCls(c, v) { return c.spec && c.spec.red && v < 0 ? ' neg' : ''; }

    cellAttrs(c, extra, extraStyle, role) {
      let cls = 'tp-c' + (c.isNum ? ' num' : '') + (c.cls || '') + (extra ? ' ' + extra : '');
      let style = extraStyle || '';
      if (c.frozen) {
        cls += ' fz';
        style = 'left:' + c.left + 'px;' + style;
        if (c === this.view.cols[this.view.nFrozen - 1]) cls += ' fz-edge';
      }
      return `role="${role || 'gridcell'}" class="${cls}"` + (style ? ` style="${style}"` : '');
    }

    // ---------- conditional formatting ----------

    paramNumber(name) {
      const p = this.params.find(x => x.name.toLowerCase() === String(name).toLowerCase());
      if (!p) return null;
      const parsed = R.parseFormatted(p.value);
      if (parsed) return parsed.spec.pct ? parsed.value * 100 : parsed.value;
      const n = Number(p.raw);
      return isFinite(n) ? n : null;
    }

    cutValue(def) {
      if (!def) return null;
      if (def.param) return this.paramNumber(def.param);
      if (def.value === '' || def.value == null) return null;
      const n = Number(def.value);
      return isFinite(n) ? n : null;
    }

    // Thresholds compare in the units shown on screen, so 5 means 5% on a percent column.
    // Typed numbers (filters, thresholds) are in the units the column shows: 12 means 12% or 12K when shown that way.
    shownFactor(c) {
      const s = c.spec || {};
      return (s.pct ? 100 : 1) / (UNIT[s.scale] || 1);
    }

    cfLevel(rule, c, v) {
      const x = v * this.shownFactor(c);
      // A parameter's value is a real number, so it is brought into the column's K/M/B units like the cell.
      const unit = UNIT[(c.spec || {}).scale] || 1;
      const cut = d => { const n = this.cutValue(d); return n != null && d.param ? n / unit : n; };
      const lo = cut(rule.low), hi = cut(rule.high);
      if (rule.better === 'lower') {
        if (lo != null && x <= lo) return 'good';
        if (hi != null && x > hi) return 'bad';
      } else {
        if (lo != null && x < lo) return 'bad';
        if (hi != null && x >= hi) return 'good';
      }
      return lo != null && hi != null ? 'warn' : null;
    }

    computeCfStats(cols, idx) {
      this.cfStats = {};
      for (const c of cols) {
        const dr = this.cfg.cf[c.key];
        if (dr && dr.type === 'dups' && !c.isDate && !this.store.dates[c.key]) {
          const counts = new Map();
          for (const i of idx) { const k = this.dupKey(c, i); if (k != null) counts.set(k, (counts.get(k) || 0) + 1); }
          this.cfStats[c.key] = { counts };
          continue;
        }
        const rule = c.isNum && this.cfg.cf[c.key];
        if (!rule || (rule.type !== 'scale' && rule.type !== 'bars')) continue;
        const raw = this.store.raw[c.key];
        const vals = [];
        for (const i of idx) { const v = raw[i]; if (v === v) vals.push(v); }
        if (!vals.length) continue;
        vals.sort((x, y) => x - y);
        const min = vals[0], max = vals[vals.length - 1];
        // Color scales span the 5th to 95th percentile, so a few extreme rows don't wash out everything else.
        const p = q => vals[Math.min(vals.length - 1, Math.max(0, Math.round(q * (vals.length - 1))))];
        this.cfStats[c.key] = { min, max, lo: p(0.05), hi: p(0.95), maxAbs: Math.max(Math.abs(min), Math.abs(max)) };
      }
    }

    // Duplicates match numbers by value and text by what the cell shows, ignoring capitals and outer spaces.
    dupKey(c, i) {
      if (c.isNum) { const v = this.store.raw[c.key][i]; return v === v ? v : null; }
      const f = this.store.fmt[c.key][i];
      return f == null || !String(f).trim() ? null : String(f).trim().toLowerCase();
    }

    // Returns { style, cls, sym, word } for one numeric cell, or null when no formatting applies.
    cellFormat(c, v, isTotal) {
      const rule = this.cfg.cf[c.key];
      if (!rule || !rule.type || v == null || v !== v) return null;
      if ((this.layout.cfOff || []).includes(c.key)) return null;
      if (rule.type === 'dups') {
        const st = this.cfStats[c.key];
        if (isTotal || !st) return null;
        const n = st.counts.get(c.isNum ? v : String(v).trim().toLowerCase());
        return n > 1 ? { style: 'background-color:' + DUP_BG + ';', cls: 'cf', fill: DUP_BG, dup: n, word: 'Appears ' + n.toLocaleString() + ' times' } : null;
      }
      if (!c.isNum && rule.type !== 'values') return null;
      if (isTotal && R.isCountTotal(c.total)) return null;
      if (!isTotal && rule.totalsOnly) return null;
      if (rule.type === 'values') {
        if (c.isNum || isTotal) return null;
        const s = String(v).trim().toLowerCase();
        const hit = (rule.values || []).find(x => x.v.trim().toLowerCase() === s);
        const col = hit && Object.prototype.hasOwnProperty.call(TEXT_COLORS, hit.color) && TEXT_COLORS[hit.color];
        if (!col) return null;
        if (rule.target === 'row') return { style: '', cls: 'cf', rowFill: col.bg };
        return rule.target === 'text' ? { style: 'color:' + col.text + ';', cls: 'cf', font: col.text } : { style: 'background-color:' + col.bg + ';', cls: 'cf', fill: col.bg };
      }
      if (isTotal && !rule.totals) return null;
      if (rule.type === 'threshold') {
        const lvl = this.cfLevel(rule, c, v);
        if (!lvl) return null;
        const sym = rule.symbols !== false ? CF.sym[lvl] : '';
        // A whole-row rule tints the row; the cell that triggered it keeps its symbol and screen reader word.
        if (rule.target === 'row') return { style: '', cls: 'cf', sym, word: CF.word[lvl], level: lvl, rowFill: CF.bg[lvl] };
        const style = rule.target === 'text' ? 'color:' + CF.text[lvl] + ';' : 'background-color:' + CF.bg[lvl] + ';';
        return { style, cls: 'cf', sym, word: CF.word[lvl], level: lvl, fill: rule.target === 'text' ? null : CF.bg[lvl], font: rule.target === 'text' ? CF.text[lvl] : null };
      }
      const st = this.cfStats[c.key];
      if (!st) return null;
      if (rule.type === 'scale') {
        const t = st.hi === st.lo ? 0.5 : Math.max(0, Math.min(1, (v - st.lo) / (st.hi - st.lo)));
        let color;
        if (rule.better === 'none') color = mix('#FFFFFF', CF.bar, t);
        else {
          const u = rule.better === 'lower' ? 1 - t : t;
          color = u < 0.5 ? mix(CF.bg.bad, '#FFFFFF', u * 2) : mix('#FFFFFF', CF.bg.good, (u - 0.5) * 2);
        }
        return { style: 'background-color:' + color + ';', cls: 'cf', fill: color };
      }
      if (rule.type === 'bars') {
        const pct = st.maxAbs ? Math.min(100, Math.abs(v) / st.maxAbs * 100) : 0;
        const col = v < 0 ? CF.bg.bad : CF.bar;
        return { style: `background-image:linear-gradient(to right,${col} ${pct.toFixed(1)}%,transparent ${pct.toFixed(1)}%);`, cls: 'cf', bar: pct };
      }
      return null;
    }

    cfInner(f, text) {
      if (!f || !f.word) return text;
      if (f.dup) return `<span class="tp-sr">${f.word}: </span><span class="tp-dup" aria-hidden="true">×${f.dup.toLocaleString()}</span>` + text;
      return (f.sym ? `<span class="tp-sym tp-sym-${f.level}" aria-hidden="true">${f.sym}</span>` : '') + `<span class="tp-sr">${f.word}: </span>` + text;
    }

    cfDescribe(c) {
      const r = this.cfg.cf[c.key];
      if (!r || !r.type) return '';
      if ((this.layout.cfOff || []).includes(c.key)) return '\nColors: hidden' + (this.canEditLayout() ? ' (column menu → Show colors)' : '');
      if (r.type === 'bars') return '\nFormatting: data bars';
      if (r.type === 'values') return '\nFormatting: colors by value';
      if (r.type === 'dups') return '\nFormatting: flags values that appear more than once';
      if (r.totalsOnly) return '\nFormatting: thresholds on totals and subtotals only';
      if (r.type === 'scale') return '\nFormatting: color scale' + (r.better === 'none' ? '' : r.better === 'lower' ? ', lower is better' : ', higher is better');
      const name = d => {
        if (d && d.param) {
          const v = this.cutValue(d);
          return this.authoring ? d.param + (v != null ? ' (' + v + ')' : '') : v;
        }
        return d && d.value !== '' && d.value != null ? d.value : null;
      };
      const lo = name(r.low), hi = name(r.high);
      return '\nFormatting: ' + (r.better === 'lower'
        ? [lo != null ? '✓ at or below ' + lo : '', hi != null ? '✕ above ' + hi : ''].filter(Boolean).join(', ')
        : [lo != null ? '✕ below ' + lo : '', hi != null ? '✓ at or above ' + hi : ''].filter(Boolean).join(', ')) + (lo != null && hi != null ? ', ! in between' : '');
    }

    // How a number column totals, in words, for the header tooltip. Plain sums say nothing.
    formulaLine(c) {
      const t = this.hasTotal(c) && c.total;
      if (!t) return '';
      if (c.vkind === 'pct') return 'Share of the filtered total';
      if (c.vkind === 'pgrp' || t.type === 'wavg') return t.text;
      if (c.vkind === 'rank' || c.vkind === 'run') return '';
      if (t.problem && !this.authoring) return '';
      const problem = t.problem ? ' (total blank: ' + t.problem + ')' : '';
      if (t.type === 'ratio' || t.type === 'diff') return t.text + problem;
      if (t.type === 'avg' || t.type === 'min' || t.type === 'max' || t.type === 'median') return 'Totals as the ' + { avg: 'average', min: 'minimum', max: 'maximum', median: 'median' }[t.type];
      if (t.type === 'count') return 'Totals as the number of rows with a value';
      if (t.type === 'countd') return 'Totals as the number of different values';
      if (t.type === 'none') return 'No total';
      return '';
    }

    renderHead() {
      const { cols, totals } = this.view;
      this.grid.style.setProperty('--cols', this.template());
      this.grid.style.width = cols.reduce((s, c) => s + c.w, 0) + 'px';
      const sorts = this.sortList().filter(s => (this.liveKeys || new Set(cols.map(c => c.key))).has(s.key));
      const canEdit = this.canEditLayout();
      let h = '';
      const pre = this.navPre();
      const ri = t => ` role="row" aria-rowindex="${pre.indexOf(t) + 1}"`;
      if (this.view.spans) {
        h += `<div class="tp-grow"${ri('g')}>`;
        for (const s of this.view.spans) {
          const c0 = cols[s.start];
          const cls = 'tp-c tp-g' + (s.label ? (canEdit ? ' mv' : '') : ' empty') + (s.frozen ? ' fz' : '') + (s.frozen && s.end === this.view.nFrozen - 1 ? ' fz-edge' : '');
          const style = `grid-column:${s.start + 1} / ${s.end + 2};` + (s.frozen ? 'left:' + c0.left + 'px;' : '');
          h += `<div role="columnheader" aria-colspan="${s.end - s.start + 1}" class="${cls}" style="${style}" data-s="${s.start}" data-e="${s.end}"` +
            (s.label ? ` aria-label="${esc(s.label)}" title="${esc(s.label + (canEdit ? '\nDrag to move this group' : ''))}">` +
              `<span class="tp-gl">${esc(s.label)}</span><button class="tp-hm tp-gm" type="button" tabindex="-1" data-s="${s.start}" aria-label="Group menu for ${esc(s.label)}">▾</button>` : '>') + '</div>';
        }
        h += '</div>';
      }
      h += `<div class="tp-hrow"${ri('h')}>`;
      cols.forEach((c, i) => {
        const si = sorts.findIndex(s => s.key === c.key);
        const sort = sorts[si];
        const arrow = sort ? (sort.dir === 'desc' ? ' ▼' : ' ▲') + (sorts.length > 1 ? `<span class="tp-sn">${si + 1}</span>` : '') : '';
        const sortTip = c.vkind === 'run' ? '\nFollows the row order' : sort
          ? '\nSorted ' + (c.isNum ? (sort.dir === 'desc' ? 'largest to smallest' : 'smallest to largest') : this.isDateCol(c) ? (sort.dir === 'desc' ? 'newest to oldest' : 'oldest to newest') : (sort.dir === 'desc' ? 'Z to A' : 'A to Z')) + (sorts.length > 1 ? ' (sort ' + (si + 1) + ' of ' + sorts.length + ')' : '') + ' · Shift-click to add a sort'
          : '\nClick to sort';
        const how = this.formulaLine(c);
        const p = this.paramFor(c);
        const ariaSort = sort && si === 0 ? ` aria-sort="${sort.dir === 'desc' ? 'descending' : 'ascending'}"` : '';
        const wtd = c.isNum && c.total && c.total.type === 'wavg';
        const desc = !c.virtual && this.cfg.descriptions[c.key];
        const sl = this.view.stk[i];
        const under = sl ? sl.map(x => x.label).join(', ') : '';
        // Rows sorted by one of this column's lines: a faint arrow here, and the tooltip says which line.
        const ls = !sort && sl ? sorts.find(s => sl.some(x => x.key === s.key)) : null;
        const lc = ls && sl.find(x => x.key === ls.key);
        const lineSort = lc ? (lc.isNum ? (ls.dir === 'desc' ? 'largest to smallest' : 'smallest to largest') : (ls.dir === 'desc' ? 'Z to A' : 'A to Z')) : '';
        const head = `${esc(c.label)}${wtd ? '<span class="tp-wtd" aria-hidden="true">wtd</span>' : ''}<span aria-hidden="true">${arrow}${lc ? `<span class="tp-lsort"> ${ls.dir === 'desc' ? '▼' : '▲'} ${esc(lc.label)}</span>` : ''}</span>`;
        // A stacked column's header shows its own name only, unless the author asks for every line's name.
        const fit = this.lineFit || 1;
        const all = sl && fit > 1 && (this.cfg.columnTypes[c.key] || {}).header === 'all';
        h += `<div ${this.cellAttrs(c, 'tp-h' + (all ? ' stk' : ''), '', 'columnheader')} data-i="${i}" aria-label="${esc(c.label + (c.chart ? ', ' + this.onMix(c, () => this.mixKeyText()) : '') + (under ? ', with ' + under : '') + (wtd ? ', weighted average total' : '') + (sort && sorts.length > 1 ? ', sort ' + (si + 1) + ' of ' + sorts.length : '') + (lc ? ', rows sorted by ' + lc.label + ', ' + lineSort : ''))}"${ariaSort}${desc ? ` aria-description="${esc(desc)}"` : ''} title="${c.chart ? '' : esc(c.label + (p && this.authoring ? ' (from parameter ' + p.name + ')' : '') + (under ? '\nUnder it: ' + under : '') + (desc ? '\n' + desc : '') + (how ? '\n' + how : '') + (lc ? '\nRows sorted by ' + lc.label + ', ' + lineSort : '') + sortTip)}">` +
          `<span class="tp-hl">${all ? `<span class="tp-ln">${head}</span>` + sl.slice(0, fit - 1).map(x => `<span class="tp-ln s" aria-hidden="true">${esc(x.label)}</span>`).join('') : head}</span>` +
          `<button class="tp-hm" type="button" tabindex="-1" data-i="${i}" aria-label="Column menu for ${esc(c.label)}">▾</button>` +
          (canEdit ? `<span class="tp-rz" data-i="${i}"></span>` : '') + '</div>';
      });
      h += '</div>';
      if (this.cfg.showFilters) {
        h += `<div class="tp-frow"${ri('f')}>`;
        cols.forEach((c, i) => {
          const f = this.filters[c.key] || {};
          if (c.virtual || c.chart) { h += `<div ${this.cellAttrs(c, 'tp-f')}></div>`; return; }
          if (this.isDateCol(c)) {
            const t = this.dateFilterText(f);
            h += `<div ${this.cellAttrs(c, 'tp-f')}><button type="button" class="tp-fd${t ? ' on' : ''}" data-fd="${i}" aria-haspopup="dialog" aria-label="${esc('Date range for ' + c.label + ': ' + (t || 'any date'))}">${esc(t || 'Any date')}<span aria-hidden="true">▾</span></button></div>`;
            return;
          }
          const list = !c.isNum && this.cfg.filterLists ? `<button type="button" class="tp-fl${f.keep || f.exclude ? ' on' : ''}" data-fl="${i}" aria-haspopup="dialog" aria-label="${esc('Pick ' + c.label + ' values' + (f.keep || f.exclude ? ', filtered' : ''))}">▾</button>` : '';
          h += `<div ${this.cellAttrs(c, 'tp-f')}>` + (c.isNum
            ? `<input data-i="${i}" data-k="min" type="number" step="any" placeholder="min" value="${esc(f.min || '')}" aria-label="Minimum ${esc(c.label)}"><input data-i="${i}" data-k="max" type="number" step="any" placeholder="max" value="${esc(f.max || '')}" aria-label="Maximum ${esc(c.label)}">`
            : `<input data-i="${i}" data-k="text" type="search" placeholder="Filter" value="${esc(f.text || '')}" aria-label="Filter ${esc(c.label)}">${list}`) + '</div>';
        });
        h += '</div>';
      }
      this.head.innerHTML = h;
      if (canEdit && cols.length) {
        const n = this.view.nFrozen;
        const host = this.head.querySelectorAll('.tp-h')[n ? n - 1 : 0];
        const fz = document.createElement('span');
        fz.className = 'tp-fzh' + (n ? '' : ' at-start');
        fz.title = 'Drag to change frozen columns';
        fz.setAttribute('aria-hidden', 'true');
        host.appendChild(fz);
      }

      const show = this.totalsShown();
      const loc = this.cfg.totals.location;
      const totHtml = show ? this.totalsHtml(totals, this.totalWord(), 'tp-trow') : '';
      this.totTop.innerHTML = loc === 'top' ? totHtml : '';
      this.totBottom.innerHTML = loc === 'bottom' ? totHtml : '';
      this.syncActive();
    }

    totalsHtml(tot, label, cls) {
      const { cols } = this.view;
      const loading = !this.store.complete;
      const k = this.cfg.totals.location === 'top' ? this.navPre().indexOf('tt') : this.navPre().length + Math.max(1, this.view.disp.length);
      let h = `<div class="${cls}" role="row" aria-rowindex="${k + 1}">`;
      const tint = loading ? '' : this.rowTint(cols.map(c => this.hasTotal(c) ? this.cellFormat(c, tot[c.key], true) : null));
      const notSet = this.authoring && cls === 'tp-trow';
      cols.forEach((c, j) => {
        const sl = !loading && this.view.stk[j];
        if (c.key === tot.__label || (!tot.__label && c === cols[0] && !this.hasTotal(c))) {
          h += sl ? `<div ${this.cellAttrs(c, (this.lineFit || 1) > 1 ? 'stk' : '', tint)}>${this.stackHtml(esc(label), this.stackTotals(sl, tot, notSet, this.view.idx))}</div>` : `<div ${this.cellAttrs(c, '', tint)}>${esc(label)}</div>`;
        } else if (c.chart) {
          h += `<div ${this.cellAttrs(c, 'mix', tint)} data-tc="${j}">${loading ? '…' : this.onMix(c, () => this.mixSvg(this.mixParts(this.view.idx)))}</div>`;
        } else if (sl) {
          const v = this.hasTotal(c) ? tot[c.key] : null;
          const f = v == null ? null : this.cellFormat(c, v, true);
          const lead = !tot.__label && c === cols[0];
          const first = v == null ? (notSet && c.total && c.total.unset ? (lead ? esc(label) + ' · ' : '') + this.unsetBtn(c) : lead ? esc(label) : '') : this.cfInner(f, (!tot.__label && c === cols[0] ? esc(label) + ' · ' : '') + esc(this.totText(c, v)));
          const title = [c].concat(sl).filter(x => this.hasTotal(x)).map(x => this.totTitle(x) && x.label + ': ' + this.totTitle(x)).filter(Boolean).join('\n');
          h += `<div ${this.cellAttrs(c, ((this.lineFit || 1) > 1 ? 'stk' : '') + (f ? ' cf' : '') + this.negCls(c, v), tint + ((f && f.style) || ''))} title="${esc(title)}">${this.stackHtml(first, this.stackTotals(sl, tot, notSet, this.view.idx), true)}</div>`;
        } else if (this.hasTotal(c)) {
          const v = tot[c.key];
          // A total nobody has chosen yet: authors get a button to set it, viewers a blank cell.
          if (!loading && v == null && c.total && c.total.unset && this.authoring && cls === 'tp-trow') {
            h += `<div ${this.cellAttrs(c, 'unset', tint)}>${!tot.__label && c === cols[0] ? esc(label) + ' · ' : ''}${this.unsetBtn(c)}</div>`;
            return;
          }
          const text = loading ? '…' : v == null ? '' : (!tot.__label && c === cols[0] ? label + ' · ' : '') + this.totText(c, v);
          const title = this.totTitle(c);
          const f = loading ? null : this.cellFormat(c, v, true);
          h += `<div ${this.cellAttrs(c, (c.total && c.total.problem ? 'warn' : '') + (f ? ' cf' : '') + (loading ? '' : this.negCls(c, v)), tint + ((f && f.style) || ''))} title="${esc(title)}">${this.cfInner(f, esc(text))}</div>`;
        } else {
          h += `<div ${this.cellAttrs(c, '', tint)}></div>`;
        }
      });
      return h + '</div>';
    }

    // Which rule produced a total, and why one is blank, are author notes.
    totTitle(c) {
      const t = c.total;
      if (!t) return '';
      if (!this.authoring) return t.problem ? '' : t.text;
      return t.text + (t.problem ? ': ' + t.problem : '') + (t.note ? '. ' + t.note : '') + (t.source === 'override' || t.source === 'rule' ? ', ' + R.whyTotal(t, this.cfg.rules && this.cfg.rules.doc) : '');
    }

    // The row color from the leftmost column with a whole-row rule, as a style; '' when none applies.
    rowTint(fs) {
      const f = fs.find(x => x && x.rowFill);
      return f ? 'background-color:' + f.rowFill + ';' : '';
    }

    renderBody(force) {
      const { disp, cols } = this.view;
      const total = disp.length;
      const viewH = this.scroller.clientHeight;
      const top = Math.max(0, this.scroller.scrollTop - this.body.offsetTop);
      const rowH = this.rowH || 26;
      const start = Math.max(0, Math.floor(top / rowH) - OVERSCAN);
      const end = Math.min(total, Math.ceil((top + viewH) / rowH) + OVERSCAN);
      // The first body row not hidden behind the sticky header.
      const topH = this.el.querySelector('.tp-top').offsetHeight;
      const firstVis = Math.max(0, Math.floor((this.scroller.scrollTop + topH - this.body.offsetTop) / rowH));
      const repCols = cols.map(c => !c.isNum && !c.virtual && !!this.cfg.hideRepeats[c.key] && !this.flagsDups(c));
      const anyRep = repCols.some(Boolean);
      // With repeated values shown once, the first row on screen always shows its values, so redraw when it changes.
      if (!force && start === this.rStart && end === this.rEnd && (!anyRep || firstVis === this.rFirst)) return;
      this.rFirst = firstVis;
      this.rStart = start;
      this.rEnd = end;
      this.body.style.height = total * rowH + 'px';
      this.pad.style.height = start * rowH + 'px';
      const st = this.store;
      const nulls = cols.map(c => esc(this.nullFor(c)));
      const fmts = cols.map(c => st.fmt[c.key]);
      const links = cols.map(c => { const l = this.linkFor(c); return l ? { urls: st.fmt[l.urlKey], label: l.label } : null; });
      const cfCols = cols.map(c => { const r = this.cfg.cf[c.key]; return !!(r && r.type && (c.isNum ? r.type !== 'values' : r.type === 'values' || r.type === 'dups')); });
      const reds = cols.map(c => !!(c.isNum && c.spec && c.spec.red));
      const rg = this.normRange();
      const stk = this.view.stk;
      const stkCls = (this.lineFit || 1) > 1 ? 'stk ' : '';
      const q = this.search ? this.search.toLowerCase() : '';
      const mark = (j, v) => {
        if (!q || cols[j].virtual) return esc(v);
        const lo = v.toLowerCase();
        if (lo.length !== v.length) return esc(v);
        let out = '', at = 0, k;
        while ((k = lo.indexOf(q, at)) >= 0) { out += esc(v.slice(at, k)) + '<mark>' + esc(v.slice(k, k + q.length)) + '</mark>'; at = k + q.length; }
        return out + esc(v.slice(at));
      };
      const base = this.navPre().length + 1;
      const dj = this.detailCol(), dAt = this.detail ? this.detail.at : -1;
      // A ticked text value is hidden when it and every text column to its left match the row above (links must
      // match too). Group and Other rows, and the first row on screen, start a new run.
      const repMemo = new Map();
      const repHidden = r => {
        if (!anyRep || r <= 0 || r >= total || r === firstVis) return null;
        if (repMemo.has(r)) return repMemo.get(r);
        const d = disp[r], p = disp[r - 1];
        let out = null;
        if (typeof d !== 'object' && typeof p === 'object' && this.subBelow()) {
          // Below their rows, subtotal rows close groups: the next row compares with the last row above them, so an
          // outer group's name still shows once per group.
          let k = r - 1;
          while (k >= firstVis && typeof disp[k] === 'object') k--;
          if (k >= firstVis && !(this.runStart && this.runStart.has(d))) {
            const q = disp[k];
            let chain = true;
            out = cols.map((c, j) => {
              if (c.isNum) return false;
              chain = chain && fmts[j][d] === fmts[j][q] && (!links[j] || links[j].urls[d] === links[j].urls[q]);
              return repCols[j] && chain;
            });
          }
        } else if (typeof d !== 'object' && typeof p === 'object') {
          // The first row under subtotal rows on screen: a ticked column that one of them is grouped by is named there already.
          const heads = new Set();
          for (let k = r - 1; k >= firstVis && typeof disp[k] === 'object' && !disp[k].isOther; k--) heads.add(disp[k].colKey);
          if (heads.size) out = cols.map((c, j) => repCols[j] && heads.has(c.key));
        } else if (typeof d !== 'object' && typeof p !== 'object' && !(this.runStart && this.runStart.has(d))) {
          let chain = true;
          out = cols.map((c, j) => {
            if (c.isNum) return false;
            chain = chain && fmts[j][d] === fmts[j][p] && (!links[j] || links[j].urls[d] === links[j].urls[p]);
            return repCols[j] && chain;
          });
        }
        repMemo.set(r, out);
        return out;
      };
      let h = '';
      for (let r = start; r < end; r++) {
        const d = disp[r];
        if (typeof d === 'object') {
          const open = d.isOther ? this.otherOpen.has(d.key) : !this.isCollapsed(d);
          const gTint = this.rowTint(cols.map(c => this.hasTotal(c) && c.key !== d.colKey ? this.cellFormat(c, d.totals[c.key], true) : null));
          h += `<div class="tp-row tp-grp l${d.level}${d.isOther ? ' tp-other' : ''}${gTint ? ' rowcf' : ''}" role="row" aria-rowindex="${base + r}" data-r="${r}"${gTint ? ` style="--tp-rowcf:${gTint.slice(17, -1)}"` : ''}>`;
          cols.forEach((c, j) => {
            if (c.key === d.colKey) {
              const lab = `<span class="tp-caret" aria-hidden="true">${open ? '▾' : '▸'}</span>${esc(this.grpLabel(d))} <span class="tp-cnt">(${d.rows.length.toLocaleString()})</span>`;
              h += `<div ${this.cellAttrs(c, stk[j] ? stkCls : '')} aria-expanded="${open}" data-c="${j}">${stk[j] ? this.stackHtml(lab, this.stackTotals(stk[j], d.totals, false, d.rows)) : lab}</div>`;
            }
            else if (c.chart) h += `<div ${this.cellAttrs(c, 'mix')} data-c="${j}">${this.onMix(c, mx => this.mixSvg(this.mixParts(d.rows)))}</div>`;
            else if (stk[j]) {
              const gv = this.hasTotal(c) ? d.totals[c.key] : null;
              const f = gv == null ? null : this.cellFormat(c, gv, true);
              const first = gv == null ? '' : this.cfInner(f, esc(this.totText(c, gv)));
              h += `<div ${this.cellAttrs(c, stkCls + (f ? ' cf' : '') + this.negCls(c, gv), f && f.style)} data-c="${j}">${this.stackHtml(first, this.stackTotals(stk[j], d.totals, false, d.rows), true)}</div>`;
            }
            else if (this.hasTotal(c)) {
              const gv = d.totals[c.key];
              const f = this.cellFormat(c, gv, true);
              h += `<div ${this.cellAttrs(c, (f ? 'cf' : '') + this.negCls(c, gv), f && f.style)} data-c="${j}">${this.cfInner(f, esc(gv == null ? '' : this.totText(c, gv)))}</div>`;
            }
            else h += `<div ${this.cellAttrs(c)} data-c="${j}"></div>`;
          });
          h += '</div>';
          continue;
        }
        const sel = st.tuple[d] != null && this.selected.has(st.tuple[d]);
        const fs = cols.map((c, j) => cfCols[j] ? this.cellFormat(c, c.isNum ? st.raw[c.key][d] : fmts[j][d], false) : null);
        const tint = this.rowTint(fs);
        const hid = repHidden(r), nextHid = repHidden(r + 1);
        h += `<div class="tp-row${sel ? ' sel' : ''}${r % 2 ? ' odd' : ''}${tint ? ' rowcf' : ''}" role="row" aria-rowindex="${base + r}"${sel ? ' aria-selected="true"' : ''} data-r="${r}"${tint ? ` style="--tp-rowcf:${tint.slice(17, -1)}"` : ''}>`;
        for (let j = 0; j < cols.length; j++) {
          const inRange = rg && r >= rg.r0 && r <= rg.r1 && j >= rg.c0 && j <= rg.c1;
          if (cols[j].chart) { h += `<div ${this.cellAttrs(cols[j], 'mix' + (inRange ? ' rg' : ''))} data-c="${j}">${this.onMix(cols[j], mx => this.mixSvg(mx.parts[d], true))}</div>`; continue; }
          const v = fmts[j][d];
          const f = fs[j];
          let inner = v == null ? this.notCombined(cols[j], d) ? '' : nulls[j] : this.cfInner(f, mark(j, v));
          const lk = links[j];
          const url = lk && this.safeUrl(lk.urls[d]);
          if (url && (v != null || lk.label)) {
            const a = `<a class="tp-link" tabindex="-1" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(url)}">${mark(j, lk.label || v)}</a>`;
            inner = f && f.dup ? this.cfInner(f, a) : a;
          }
          // A repeated value is hidden on screen but still read by screen readers.
          const rep = hid && hid[j];
          if (rep) inner = `<span class="tp-sr tp-repv">${v == null ? nulls[j] : esc(v)}</span>`;
          if (stk[j]) inner = this.stackHtml(v == null && !rep ? `<span class="tp-nulv">${inner}</span>` : inner, stk[j].map(x => {
            if (x.tline) return this.trendLineItem(x, this.mixOf(x).parts[d], true);
            const xv = st.fmt[x.key][d];
            return { label: x.label, h: xv == null ? this.notCombined(x, d) ? '' : esc(this.nullFor(x)) : esc(xv), cls: (xv == null ? ' nul' : '') + (x.isNum ? this.negCls(x, st.raw[x.key][d]) : '') };
          }), cols[j].isNum);
          h += `<div ${this.cellAttrs(cols[j], (stk[j] ? stkCls : '') + (j === dj ? 'dt ' : '') + (v == null && !stk[j] ? 'nul' : '') + (inRange ? ' rg' : '') + (f && !rep ? ' cf' : '') + (rep ? ' rep' : '') + (nextHid && nextHid[j] ? ' rpn' : '') + (reds[j] ? this.negCls(cols[j], st.raw[cols[j].key][d]) : ''), f && !rep ? f.style : '')} data-c="${j}">${inner}${j === dj ? `<button type="button" class="tp-dbtn${d === dAt ? ' on' : ''}" tabindex="-1" aria-hidden="true" title="${d === dAt ? 'Close details' : 'Show details'}">${d === dAt ? '‹' : '›'}</button>` : ''}</div>`;
        }
        h += '</div>';
      }
      if (!total && this.store.complete) {
        h = `<div class="tp-empty" role="row" aria-rowindex="${base}"><div role="gridcell">${this.store.n ? 'No rows match these filters. <button type="button" data-a="clear-filters">Clear filters</button>' : this.scopeLost ? esc(this.authoring ? 'No rows to show: the field picked under Rows the numbers count (' + this.cfg.scope + ') is no longer on the sheet. Pick it again in Format → Charts and details → Two date ranges.' : 'No rows to show: this table\'s settings need updating by its author.') : 'No rows to show.'}</div></div>`;
      }
      this.rowsEl.innerHTML = h;
      const tb = this.totBottom.querySelector('.tp-trow');
      if (tb) tb.setAttribute('aria-rowindex', this.navCount() + (total ? 0 : 1));
      this.scroller.setAttribute('aria-rowcount', this.navCount() + (total ? 0 : 1));
      this.scroller.setAttribute('aria-colcount', cols.length);
      this.syncActive();
    }

    // ---------- header interactions ----------

    wireHead() {
      this.head.addEventListener('click', e => {
        const gm = e.target.closest('.tp-gm');
        if (gm) { this.openGroupMenu(+gm.dataset.s, gm); return; }
        const menu = e.target.closest('.tp-hm');
        if (menu) { this.openColumnMenu(+menu.dataset.i, menu); return; }
        const fl = e.target.closest('.tp-fl');
        if (fl) { this.openValueList(+fl.dataset.fl, fl); return; }
        const fd = e.target.closest('.tp-fd');
        if (fd) { this.openDateFilter(+fd.dataset.fd, fd); return; }
        if (this.suppressClick || e.target.closest('.tp-rz,.tp-fzh,input')) return;
        const cell = e.target.closest('.tp-h');
        if (!cell) return;
        this.kc = { k: this.navPre().indexOf('h'), c: +cell.dataset.i };
        this.sortByHeader(+cell.dataset.i, e.shiftKey);
      });
      this.head.addEventListener('keydown', e => {
        // Filter boxes: Enter, Esc, Up and Down go back to moving around the table.
        const btn = e.target.closest('button[data-fl],button[data-fd]');
        // Alt+Down opens a column's value list or date range, from its box or its button.
        if (e.altKey && e.key === 'ArrowDown') {
          const b = btn || (e.target.closest('.tp-f') && e.target.closest('.tp-f').querySelector('button[data-fl]'));
          if (b) { e.preventDefault(); b.click(); }
          return;
        }
        const inp = btn || e.target.closest('input[data-i]');
        if (!inp) return;
        // Number boxes keep Up and Down for stepping, and Esc first clears a box that has text. Buttons keep Enter.
        const upDown = (e.key === 'ArrowUp' || e.key === 'ArrowDown') && inp.type !== 'number';
        if (!((e.key === 'Enter' && !btn) || upDown || (e.key === 'Escape' && !inp.value))) return;
        e.preventDefault();
        this.kc = { k: this.navPre().indexOf('f'), c: +(btn ? btn.dataset.fl || btn.dataset.fd : inp.dataset.i) };
        this.scroller.focus({ preventScroll: true });
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') this.moveTo(this.kc.k + (e.key === 'ArrowUp' ? -1 : 1), this.kc.c);
        else this.syncActive();
      });
      this.head.addEventListener('input', e => {
        const inp = e.target.closest('input[data-i]');
        if (!inp) return;
        const c = this.view.cols[+inp.dataset.i];
        const f = this.filters[c.key] = Object.assign({}, this.filters[c.key]);
        f[inp.dataset.k] = inp.value;
        clearTimeout(this.filterT);
        this.filterT = setTimeout(() => {
          const focusKey = inp.dataset.i + ':' + inp.dataset.k;
          this.range = null;
          this.computeView();
          this.renderBody(true);
          this.renderTotalsOnly();
          this.renderBar();
          const again = this.head.querySelector(`input[data-i="${focusKey.split(':')[0]}"][data-k="${focusKey.split(':')[1]}"]`);
          if (again && document.activeElement !== again && document.activeElement !== this.scroller) again.focus();
        }, 200);
      });
      this.head.addEventListener('dblclick', e => {
        const rz = e.target.closest('.tp-rz');
        if (rz) this.autoFit(+rz.dataset.i);
      });
      this.head.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        const rz = e.target.closest('.tp-rz');
        if (rz) return this.startResize(e, +rz.dataset.i);
        if (e.target.closest('.tp-fzh')) return this.startFreezeDrag(e);
        if (e.target.closest('.tp-hm,input')) return;
        const grp = e.target.closest('.tp-g.mv');
        if (grp) { const r = this.groupRun(+grp.dataset.s, +grp.dataset.e); return this.startColumnDrag(e, r.start, r.end); }
        const cell = e.target.closest('.tp-h, .tp-g');
        if (cell) this.scroller.focus({ preventScroll: true });
        if (cell && cell.matches('.tp-h') && this.canEditLayout()) this.startColumnDrag(e, +cell.dataset.i);
      });
    }

    // Click or Enter on a header sorts by it. With Shift it adds the column as the next sort, flips it, then takes it out again.
    sortByHeader(i, shift) {
      const c = this.view.cols[i];
      if (!c) return;
      if (c.vkind === 'run') return this.flash('Running totals follow the row order, so they can\'t be sorted.');
      const sorts = this.sortList();
      const def = c.isNum ? 'desc' : 'asc', alt = c.isNum ? 'asc' : 'desc';
      if (shift && sorts.length) {
        const next = sorts.slice();
        const at = next.findIndex(s => s.key === c.key);
        if (at < 0) next.push({ key: c.key, dir: def });
        else if (next[at].dir === def) next[at] = { key: c.key, dir: alt };
        else next.splice(at, 1);
        return this.setSort(next.length ? next : null);
      }
      const s = sorts.length === 1 ? sorts[0] : null;
      const next = !s || s.key !== c.key ? { key: c.key, dir: def } : s.dir === def ? { key: c.key, dir: alt } : null;
      this.setSort(next ? [next] : null);
    }

    // Pointer-based dragging; native HTML drag-and-drop hands text to Tableau, which tries to open it as a data file.
    // A group header drags its whole run of columns (from..last) as one block.
    startColumnDrag(e, from, last) {
      if (last == null) last = from;
      e.preventDefault();
      const x0 = e.clientX;
      const cols = this.view.cols;
      const nF = this.view.nFrozen;
      const frozenW = this.frozenWidth || 0;
      const sc = this.scroller;
      const mids = [];
      let acc = 0;
      cols.forEach(c => { mids.push(acc + c.w / 2); acc += c.w; });
      const bounds = [0];
      cols.forEach(c => bounds.push(bounds[bounds.length - 1] + c.w));
      let guide = null, gap = from, lastX = x0, raf = 0;
      const ok = g => this.dropOk(g, from, last);
      // Frozen columns stay pinned on the left, so the pointer maps to them there and to the scrolled columns elsewhere.
      const visible = g => g <= nF || bounds[g] >= frozenW + sc.scrollLeft - 1;
      const place = () => {
        const vx = lastX - sc.getBoundingClientRect().left;
        const x = nF && vx < frozenW ? vx : vx + sc.scrollLeft;
        gap = mids.filter(m => m < x).length;
        if (!ok(gap) || !visible(gap)) {
          let best = -1;
          bounds.forEach((b, g) => { if (ok(g) && visible(g) && (best < 0 || Math.abs(b - x) < Math.abs(bounds[best] - x))) best = g; });
          if (best >= 0) gap = best;
        }
        guide.style.left = (gap <= nF ? bounds[gap] + sc.scrollLeft : bounds[gap]) + 'px';
      };
      // Holding the pointer near either edge scrolls the table, so far-off positions can be reached.
      const EDGE = 48;
      const tick = () => {
        raf = 0;
        if (!guide) return;
        const r = sc.getBoundingClientRect();
        const vx = lastX - r.left;
        const leftEdge = nF ? frozenW : 0;
        let dx = 0;
        if (vx > sc.clientWidth - EDGE) dx = Math.ceil((vx - (sc.clientWidth - EDGE)) / 3);
        else if (vx >= leftEdge && vx < leftEdge + EDGE && sc.scrollLeft > 0) dx = -Math.ceil((leftEdge + EDGE - vx) / 3);
        if (dx) {
          sc.scrollLeft += dx;
          place();
          raf = setTimeout(tick, 16);
        }
      };
      const move = ev => {
        lastX = ev.clientX;
        if (!guide) {
          if (Math.abs(ev.clientX - x0) < 6) return;
          guide = document.createElement('div');
          guide.className = 'tp-guide';
          this.grid.appendChild(guide);
          this.grid.classList.add('tp-dragging');
        }
        place();
        if (!raf) raf = setTimeout(tick, 16);
      };
      const up = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
        if (raf) clearTimeout(raf);
        if (!guide) return;
        guide.remove();
        this.grid.classList.remove('tp-dragging');
        this.suppressClick = true;
        setTimeout(() => { this.suppressClick = false; }, 0);
        if (last !== from) return this.moveBlock(from, last, gap);
        const to = gap > from ? gap - 1 : gap;
        if (to !== from) this.moveColumn(from, to);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    }

    renderTotalsOnly() {
      const show = this.totalsShown();
      const html = show ? this.totalsHtml(this.view.totals, this.totalWord(), 'tp-trow') : '';
      this.totTop.innerHTML = this.cfg.totals.location === 'top' ? html : '';
      this.totBottom.innerHTML = this.cfg.totals.location === 'bottom' ? html : '';
      this.syncActive();
    }

    // Sorting always works; when viewers can't change the layout it lasts only for this session.
    setSort(sort) {
      this.range = null;
      const name = s => { const c = (this.view.cols || []).find(x => x.key === s.key); return c ? this.labelFor(c) + (c.isNum ? (s.dir === 'desc' ? ', largest first' : ', smallest first') : this.isDateCol(c) ? (s.dir === 'desc' ? ', newest first' : ', oldest first') : (s.dir === 'desc' ? ', Z to A' : ', A to Z')) : ''; };
      this.say(sort && sort.length ? 'Sorted by ' + sort.map(name).filter(Boolean).join(', then ') : 'Sort cleared');
      if (this.canEditLayout()) return this.updateLayout({ sort });
      this.sessionSort = sort;
      this.refresh();
    }

    moveColumn(fromVis, toVis) {
      const cols = this.view.cols;
      if (fromVis === toVis || !cols[fromVis] || !cols[toVis]) return;
      const order = this.orderedKeys();
      const k = cols[fromVis].key;
      const target = cols[toVis].key;
      order.splice(order.indexOf(k), 1);
      const ti = order.indexOf(target);
      order.splice(fromVis < toVis ? ti + 1 : ti, 0, k);
      this.updateLayout({ order });
    }

    // A group (from..last) lands only between groups or among ungrouped columns, never inside another group.
    dropOk(g, from, last) {
      const cols = this.view.cols;
      return last === from || g <= 0 || g >= cols.length || (g > from && g <= last) ||
        !this.groupOf(cols[g - 1]) || this.groupOf(cols[g - 1]) !== this.groupOf(cols[g]);
    }

    // Moves visible columns from..last so they start at visible gap position `gap` (0..cols.length).
    moveBlock(from, last, gap) {
      const cols = this.view.cols;
      if (gap >= from && gap <= last + 1) return;
      const keys = cols.slice(from, last + 1).map(c => c.key);
      const order = this.orderedKeys().filter(k => !keys.includes(k));
      const at = gap < cols.length ? order.indexOf(cols[gap].key) : order.indexOf(cols[cols.length - 1].key) + 1;
      order.splice(at, 0, ...keys);
      this.updateLayout({ order });
    }

    startResize(e, i) {
      e.preventDefault();
      const c = this.view.cols[i];
      const x0 = e.clientX, w0 = c.w;
      const move = ev => {
        c.w = Math.max(MIN_W, w0 + ev.clientX - x0);
        this.grid.style.setProperty('--cols', this.template());
        this.grid.style.width = this.view.cols.reduce((s, x) => s + x.w, 0) + 'px';
        this.sizeDetail();
      };
      const up = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
        this.suppressClick = true;
        setTimeout(() => { this.suppressClick = false; }, 0);
        if (c.w !== w0) this.updateLayout({ widths: Object.assign({}, this.ownLayout().widths, { [c.key]: c.w }) });
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    }

    // Fits a column to its header, totals and the widest of the shown rows (up to 5,000 measured, capped at 600px).
    autoFit(i) {
      const c = this.view.cols[i];
      if (!c || !this.canEditLayout()) return;
      const ctx = (this.measureCtx = this.measureCtx || document.createElement('canvas').getContext('2d'));
      const fontOf = (el, weight, scale) => { const cs = getComputedStyle(el); return (weight || cs.fontWeight) + ' ' + parseFloat(cs.fontSize) * (scale || 1) + 'px ' + cs.fontFamily; };
      ctx.font = fontOf(this.el);
      const width = t => t ? ctx.measureText(String(t)).width : 0;
      let w = 0;
      const rows = this.view.idx;
      // Only lines that fit the row height show, and only then is the column's own value semibold at 1.08em (table.css).
      const fit = this.lineFit || 1;
      const sl = fit > 1 ? (this.view.stk[i] || []).slice(0, fit - 1) : [];
      if (sl.length) ctx.font = fontOf(this.el, 600, 1.08);
      for (let k = 0; k < rows.length && k < 5000; k++) { const v = this.shownText(c, rows[k]); w = Math.max(w, width(v == null ? this.nullFor(c) : v)); }
      // Lines stacked under the column are in smaller text (.88em, as in table.css).
      if (sl.length) {
        const st = this.store;
        ctx.font = fontOf(this.el, null, 0.88);
        for (const x of sl) if (!x.tline) for (let k = 0; k < rows.length && k < 5000; k++) { const v = st.fmt[x.key][rows[k]]; w = Math.max(w, width(v == null ? this.nullFor(x) : v)); }
        ctx.font = fontOf(this.el, 700, 0.88);
        const tl = this.view.totals || {};
        for (const x of sl) {
          if (!this.hasTotal(x)) continue;
          if (tl[x.key] != null) w = Math.max(w, width(this.totText(x, tl[x.key])));
          for (const d of this.view.disp) if (typeof d === 'object' && d.totals[x.key] != null) w = Math.max(w, width(this.totText(x, d.totals[x.key])));
        }
        ctx.font = fontOf(this.el);
      }
      // A trend line needs room to be read.
      if (sl.some(x => x.tline)) w = Math.max(w, sl.some(x => x.tline && !x.chg) ? this.cfg.trend.beside ? 150 : 110 : 60);
      const ds = this.flagsDups(c) && this.cfStats[c.key] && this.cfStats[c.key].counts;
      if (ds) { let mx = 0; for (const n of ds.values()) if (n > mx) mx = n; if (mx > 1) w += width('×' + mx.toLocaleString()) + 6; }
      if (i === this.detailCol()) w += 16;
      ctx.font = fontOf(this.el, 700, sl.length ? 1.08 : 1);
      const tot = this.view.totals && this.view.totals[c.key];
      if (tot != null) w = Math.max(w, width(this.totText(c, tot)));
      for (const d of this.view.disp) {
        if (typeof d !== 'object') continue;
        if (d.colKey === c.key) w = Math.max(w, 14 + width(this.grpLabel(d) + ' (' + d.rows.length.toLocaleString() + ')'));
        else if (this.hasTotal(c) && d.totals[c.key] != null) w = Math.max(w, width(this.totText(c, d.totals[c.key])));
      }
      const hc = this.head.querySelector(`.tp-h[data-i="${i}"]`), hl = hc && hc.querySelector('.tp-hl');
      // The label stretches to fill the header, so its text is measured rather than the element.
      if (hl) ctx.font = fontOf(hl);
      // A header that names every stacked line is as wide as its widest line.
      const parts = hl ? Array.from(hl.querySelectorAll(':scope > .tp-ln')) : [];
      const hw = hl ? (parts.length ? Math.max(...parts.map(p => { ctx.font = fontOf(p); return width(p.textContent); })) : width(hl.textContent)) : 0;
      const head = hl ? Math.ceil(hw) + (hc.offsetWidth - hl.clientWidth) + 2 : width(c.label) + 40;
      // A pie only needs its own size; a bar keeps a readable length.
      const cw = c.chart ? (this.mixOf(c).chart === 'pie' ? 44 : 140) : w + 18;
      const nw = Math.round(Math.max(MIN_W, Math.min(600, Math.max(cw, head))));
      if (nw !== c.w) this.updateLayout({ widths: Object.assign({}, this.ownLayout().widths, { [c.key]: nw }) });
    }

    startFreezeDrag(e) {
      e.preventDefault();
      e.stopPropagation();
      const bounds = [0];
      this.view.cols.forEach(c => bounds.push(bounds[bounds.length - 1] + c.w));
      let n = this.view.nFrozen;
      const n0 = n;
      // Frozen columns are pinned on the left, so edges up to the freeze line sit where they are drawn and the rest
      // shift with the scroll; only edges that are visible can be chosen.
      const sc = this.scroller, sl = sc.scrollLeft, frozenW = this.frozenWidth || 0;
      const vis = k => k <= n0 ? bounds[k] : bounds[k] - sl;
      const usable = k => k <= n0 || vis(k) >= frozenW;
      const guidePos = k => (k <= n0 ? bounds[k] + sl : bounds[k]) + 'px';
      const guide = document.createElement('div');
      guide.className = 'tp-guide';
      guide.style.left = guidePos(n);
      this.grid.appendChild(guide);
      // The hand closes while the freeze line is being moved.
      this.grid.classList.add('tp-dragging');
      const move = ev => {
        const x = ev.clientX - sc.getBoundingClientRect().left;
        let best = n0;
        bounds.forEach((b, k) => { if (usable(k) && Math.abs(vis(k) - x) < Math.abs(vis(best) - x)) best = k; });
        n = best;
        guide.style.left = guidePos(best);
      };
      const up = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
        guide.remove();
        this.grid.classList.remove('tp-dragging');
        this.suppressClick = true;
        setTimeout(() => { this.suppressClick = false; }, 0);
        if (n !== n0) this.updateLayout({ freeze: n });
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    }

    // ---------- body interactions ----------

    rowAt(target) {
      const row = target.closest('.tp-row');
      return row ? +row.dataset.r : -1;
    }

    wireBody() {
      this.rowsEl.addEventListener('mousedown', e => {
        // A link click opens the link and nothing else: no selection, no redraw that would swallow the click.
        if (e.button !== 0 || e.target.closest('a.tp-link, .tp-dbtn')) return;
        const r = this.rowAt(e.target);
        const cell = e.target.closest('[data-c]');
        if (r < 0 || !cell) return;
        this.dragStart = { r, c: +cell.dataset.c, moved: false };
        this.range = e.shiftKey && this.range ? { r0: this.range.r0, c0: this.range.c0, r1: r, c1: +cell.dataset.c } : null;
      });
      this.rowsEl.addEventListener('mousemove', e => {
        if (this.dragStart && e.buttons === 1) {
          const r = this.rowAt(e.target);
          const cell = e.target.closest('[data-c]');
          if (r >= 0 && cell && (r !== this.dragStart.r || +cell.dataset.c !== this.dragStart.c)) {
            this.dragStart.moved = true;
            const c1 = +cell.dataset.c;
            if (!this.range || this.range.r1 !== r || this.range.c1 !== c1 || this.range.r0 !== this.dragStart.r || this.range.c0 !== this.dragStart.c) {
              this.range = { r0: this.dragStart.r, c0: this.dragStart.c, r1: r, c1 };
              this.renderBody(true);
            }
          }
        }
        this.hover(e);
      });
      this.rowsEl.addEventListener('mouseup', e => {
        if (e.target.closest('a.tp-link, .tp-dbtn')) { this.dragStart = null; return; }
        const ds = this.dragStart;
        this.dragStart = null;
        if (!ds || ds.moved || e.shiftKey) { this.renderBody(true); return; }
        this.range = { r0: ds.r, c0: ds.c, r1: ds.r, c1: ds.c };
        this.kc = { k: this.navPre().length + ds.r, c: ds.c };
        this.clickRow(ds.r, e.ctrlKey || e.metaKey, { x: e.clientX, y: e.clientY });
      });
      this.rowsEl.addEventListener('mouseleave', () => this.unhover());
      this.el.addEventListener('mousemove', e => this.mixTipAt(e));
      this.el.addEventListener('mouseleave', () => this.mixTipHide());
      this.scroller.addEventListener('scroll', () => this.mixTipHide(), { passive: true });
      this.scroller.addEventListener('mousedown', e => {
        if (e.button !== 0 || e.target.closest('[data-c], .tp-top, .tp-tot, .tp-g, input, button, a')) return;
        // Ignore the scrollbars, which belong to the scroller itself.
        if (e.target === this.scroller && (e.offsetX >= this.scroller.clientWidth || e.offsetY >= this.scroller.clientHeight)) return;
        this.clearSelection();
      });
      this.el.querySelector('.tp-bar').addEventListener('mousedown', e => {
        if (e.button === 0 && !e.target.closest('button, input')) this.clearSelection();
      });
      this.rowsEl.addEventListener('click', e => {
        const d = e.target.closest('.tp-dbtn') && this.view.disp[this.rowAt(e.target)];
        if (typeof d !== 'number') return;
        // The redraw replaces the button, so focus goes to the table, on this row.
        this.kc = { k: this.navPre().length + this.rowAt(e.target), c: this.detailCol() };
        this.scroller.focus({ preventScroll: true });
        if (this.detail && this.detail.at === d) this.closeDetail(); else this.showDetail(d);
      });
      this.rowsEl.addEventListener('click', e => { if (e.target.closest('button[data-a="clear-filters"]')) this.clearFilters(); });
      // Right-click copy: Tableau Desktop keeps Ctrl+C for itself, so this is the reliable way to copy.
      this.rowsEl.addEventListener('contextmenu', e => {
        e.preventDefault();
        const r = this.rowAt(e.target);
        const cell = e.target.closest('[data-c]');
        this.openCellMenu(r, cell ? +cell.dataset.c : -1, e.clientX, e.clientY);
      });
      this.el.addEventListener('contextmenu', e => { if (!e.target.closest('input, textarea, .tp-detail')) e.preventDefault(); });
    }

    // The right-click menu for a body cell (also Shift+F10 or the Menu key): Keep only, Exclude and the copy options.
    openCellMenu(r, ci, x, y) {
      const rg = this.normRange();
      if (r >= 0 && ci >= 0 && !(rg && r >= rg.r0 && r <= rg.r1 && ci >= rg.c0 && ci <= rg.c1)) {
        this.range = { r0: r, c0: ci, r1: r, c1: ci };
        this.renderBody(true);
      }
      const g = this.normRange();
      const n = g ? (g.r1 - g.r0 + 1) * (g.c1 - g.c0 + 1) : 0;
      const what = n > 1 ? 'Copy ' + n.toLocaleString() + ' cells' : 'Copy cell';
      const pick = this.pickedValues();
      const short = s => s.length > 30 ? s.slice(0, 29) + '…' : s;
      const shown = pick && (pick.values.length === 1 ? '"' + short(this.valueText(pick.col, pick.values[0])) + '"' : pick.values.length + ' values');
      const dr = this.cfg.details.on && r >= 0 && typeof this.view.disp[r] === 'number' ? this.view.disp[r] : -1;
      const html = '<div class="tp-menu" role="menu">' +
        (dr >= 0 ? '<button type="button" role="menuitem" data-dt="1">' + (this.detail && this.detail.at === dr ? 'Close' : 'Show') + ' details</button><hr>' : '') +
        (pick ? `<button type="button" role="menuitem" data-v="keep">Keep only ${esc(shown)}</button><button type="button" role="menuitem" data-v="exclude">Exclude ${esc(shown)}</button><hr>` : '') +
        `<button type="button" role="menuitem" data-m="cells">${what}</button>` +
        '<button type="button" role="menuitem" data-m="headers">Copy with headers</button><hr>' +
        `<button type="button" role="menuitem" data-m="all">Copy whole table (${this.view.idx.length.toLocaleString()} rows)</button></div>`;
      this.openPop({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, html, pop => pop.addEventListener('click', ev => {
        if (ev.target.closest('button[data-dt]')) { this.closePop(); return this.detail && this.detail.at === dr ? this.closeDetail() : this.showDetail(dr); }
        const v = ev.target.closest('button[data-v]');
        if (v) { this.closePop(); return this.valueFilter(pick, v.dataset.v); }
        const b = ev.target.closest('button[data-m]');
        if (!b) return;
        this.closePop();
        const text = this.copyText(b.dataset.m);
        if (text) this.copyToClipboard(text, b.dataset.m === 'all' ? this.view.idx.length : null);
      }));
    }

    // ---------- row details ----------

    // Fields shown in the details leave the table as columns.
    inDetails(key) { const d = this.cfg.details; return d.on && d.fields.includes(key); }

    // The column whose rows carry the details button: the last of the leading text columns, which names the row.
    detailCol() {
      if (!this.cfg.details.on) return -1;
      const cols = this.view.cols, j = cols.findIndex(c => !c.isNum);
      if (j < 0) return cols.findIndex(c => !c.chart);
      let k = j;
      while (cols[k + 1] && !cols[k + 1].isNum && !cols[k + 1].chart) k++;
      return k;
    }

    rowTexts(i) { const st = this.store; return st.columns.filter(c => !c.isNum && !c.virtual).map(c => [c.key, st.fmt[c.key][i]]); }

    showDetail(i) {
      if (!this.cfg.details.on) return;
      const was = this.detail;
      this.detail = { at: i, st: this.store, texts: this.rowTexts(i) };
      this.detailEl.hidden = false;
      this.detailDrawn = null;
      // Opening narrows the table, so it redraws in full once; moving to another row only redraws the rows.
      if (!was) this.refresh(); else { this.syncDetail(); this.renderBody(true); }
      if (!this.detail) return;
      if (!was) this.say('Details open for ' + this.detailTitle(i) + '. Tab moves to them, Escape closes them.');
      // In a narrow window the panel covers the table, so focus moves into it.
      if (!was && getComputedStyle(this.detailEl).position === 'absolute') { const x = this.detailEl.querySelector('.tp-dx'); if (x) x.focus(); }
    }

    closeDetail(focus) {
      if (!this.detail) return;
      this.detail = null;
      this.detailEl.hidden = true;
      this.detailEl.innerHTML = '';
      this.detailW = 0;
      this.mixTipHide();
      this.refresh();
      if (focus) this.scroller.focus({ preventScroll: true });
      this.say('Details closed');
    }

    // After a filter or sort the open row keeps its place in the data. After new data it is found again by its text
    // values, if just one row has them. Otherwise the panel closes rather than show another row.
    syncDetail() {
      const o = this.detail, st = this.store;
      if (!o || !st || this.viewStore !== st) return;
      if (this.detailDrawn === st) return this.sizeDetail();
      if (!this.cfg.details.on) return this.closeDetail();
      const same = i => i < st.n && o.texts.every(([k, v]) => st.fmt[k] && st.fmt[k][i] === v);
      const idx = this.view.idx;
      let at = -1;
      if (o.st === st && o.at >= 0) { if (idx.includes(o.at)) at = o.at; }
      else { const f = idx.filter(same); if (f.length === 1) at = f[0]; }
      if (at < 0) { o.at = -1; if (st.complete) this.closeDetail(); return; }
      const moved = at !== o.at;
      o.at = at; o.st = st;
      this.detailDrawn = st;
      const el = this.detailEl, top = el.scrollTop, html = this.detailHtml(at);
      // Left alone when nothing changed, so selected text and focus stay.
      if (html !== this.detailWas || !el.firstChild) {
        const act = document.activeElement, tr = act && act.closest('[data-dtr]');
        const f = el.contains(act) && (tr ? `[data-dtr="${CSS.escape(tr.dataset.dtr)}"]` : act.closest('.tp-dtw') ? '.tp-dtw' : '.tp-dx');
        const w0 = el.querySelector('.tp-dtw'), sx = w0 ? w0.scrollLeft : 0, sy = w0 && !moved ? w0.scrollTop : 0;
        this.mixTipHide();
        el.innerHTML = this.detailWas = html;
        this.sizeDetail();
        el.scrollTop = top;
        const w1 = el.querySelector('.tp-dtw');
        if (w1) { w1.scrollLeft = sx; w1.scrollTop = sy; }
        const x = f && (el.querySelector(f) || el.querySelector('.tp-dx'));
        if (x) x.focus({ preventScroll: true });
      }
      this.sizeDetail();
      if (moved) this.renderBody(true);
    }

    // The panel widens into space the table leaves empty, never over it, and doesn't shrink again from row to row.
    sizeDetail() {
      const el = this.detailEl, w = el.querySelector('.tp-dtw'), sc = this.scroller;
      if (!this.detail) return;
      el.style.setProperty('--tp-dh', Math.max(180, Math.round(el.clientHeight * 0.6)) + 'px');
      const free = el.parentNode.clientWidth - (parseFloat(this.grid.style.width) || 0) - (sc.offsetWidth - sc.clientWidth);
      if (w && w.scrollWidth > w.clientWidth) this.detailW = Math.max(this.detailW || 0, w.scrollWidth + el.offsetWidth - w.clientWidth);
      el.style.setProperty('--tp-dw', Math.max(DETAIL_W, Math.min(free, this.detailW || 0)) + 'px');
      this.detailCue();
    }

    // Says how many breakdown columns are out of sight to the right.
    detailCue() {
      const b = this.detailEl.querySelector('.tp-dmore'), w = this.detailEl.querySelector('.tp-dtw');
      if (!b || !w) return;
      const right = w.getBoundingClientRect().left + w.clientWidth;
      const n = Array.from(w.querySelectorAll('thead .n')).filter(x => x.getBoundingClientRect().right > right + 1).length;
      b.textContent = n ? n + ' more ' + (n === 1 ? 'column' : 'columns') + ' →' : '';
      w.classList.toggle('more', n > 0);
    }

    // A trend line's periods, beside the panel.
    detailTip(tr) {
      const o = this.detail, mx = tr && o && this.store === o.st && (this.store.mixes || {})[tr.dataset.dtr];
      if (!mx) return this.mixTipHide();
      this.onMix({ mixKey: mx.key }, () => this.tipPlace(tr, null, this.trendTipHtml(mx.parts[o.at], false, true), true));
    }

    detailTitle(i) {
      const c = this.view.cols[this.detailCol()], v = c && this.store.fmt[c.key][i];
      return !c ? 'this row' : v == null ? this.nullFor(c) || 'this row' : v;
    }

    detailHtml(i) {
      const st = this.store, src = st.src || st, rows = st.srcRows ? st.srcRows[i] : [i], cfg = this.cfg.details;
      const named = this.view.cols[this.detailCol()];
      const texts = this.view.cols.filter(c => !c.isNum && !c.chart && !c.isUrl && c !== named && st.fmt[c.key][i] != null);
      const title = this.detailTitle(i);
      const up = texts.map(c => st.fmt[c.key][i]).join(' · ');
      let blank = false;
      const cant = k => { const t = st.rollSpec && st.rollSpec.get(k); return !!t && t.type === 'none' && (rows.length > 1 || (st.raw[k][i] !== st.raw[k][i] && src.raw[k][rows[0]] === src.raw[k][rows[0]])); };
      let h = `<div class="tp-dhead"><div><div class="tp-dt">${esc(title)}</div>${up ? `<div class="tp-dsub">${esc(up)}</div>` : ''}</div><button type="button" class="tp-icon tp-dx" title="Close details" aria-label="Close details">✕</button></div>`;

      // Extra fields: a number's value for the row, or a text field's different values in it.
      let f = '';
      for (const k of cfg.fields) {
        const c = st.columns.find(x => x.key === k && !x.virtual) || src.columns.find(x => x.key === k && !x.virtual);
        if (!c || this.ownHidden(c)) continue;
        let v;
        if (c.isNum) {
          if (cant(k)) { v = '–'; blank = true; } else { const x = st.fmt[k] && st.fmt[k][i]; v = esc(x == null ? this.nullFor(c) : x); }
        } else {
          const vals = this.detailValues(src, c, rows).map(([t]) => { const u = c.isUrl && this.safeUrl(t); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t); });
          v = vals.slice(0, 8).join(', ') + (vals.length > 8 ? ' and ' + (vals.length - 8).toLocaleString() + ' more' : '');
        }
        f += `<dt>${esc(this.labelFor(c))}</dt><dd>${v}</dd>`;
      }
      if (f) h += `<dl class="tp-dl2">${f}</dl>`;

      // The breakdown: the row's numbers for each value of one field, with the row's own numbers underneath.
      const by = cfg.by && src.columns.find(x => x.key === cfg.by && !x.isNum);
      if (by && st.srcRows && !this.ownHidden(by)) {
        const nums = [];
        this.view.cols.forEach((c, j) => { for (const x of [c].concat(this.view.stk[j] || [])) if (x.isNum && !x.virtual && !x.chart && !nums.includes(x)) nums.push(x); });
        const raw = k => src.raw[k];
        const val = (c, g) => { const t = st.rollSpec.get(c.key); return g.length === 1 ? src.raw[c.key][g[0]] : !t || t.type === 'none' ? null : R.computeTotal(t, c.key, g, raw, null); };
        const lead = nums.find(c => (st.rollSpec.get(c.key) || {}).type === 'sum') || nums[0];
        const groups = this.detailValues(src, by, rows);
        if (lead && !(by.isDate || src.dates[by.key])) { const m = new Map(groups.map(g => [g, val(lead, g[1])])); const n = g => { const v = m.get(g); return v == null || v !== v ? -Infinity : v; }; groups.sort((a, b) => n(b) === n(a) ? 0 : n(b) - n(a)); }
        const cell = (c, g) => { const v = val(c, g); if (v == null || v !== v || !isFinite(v)) { if (g.length > 1 && (st.rollSpec.get(c.key) || {}).type === 'none') { blank = true; return '–'; } return ''; } return esc(R.formatNumber(v, c.spec)); };
        const own = c => { if (cant(c.key)) { blank = true; return '–'; } const v = st.fmt[c.key][i]; return v == null ? '' : esc(v); };
        h += `<div class="tp-dhh"><h3 class="tp-dh">By ${esc(this.labelFor(by))}</h3><button type="button" class="tp-dmore" tabindex="-1" aria-hidden="true"></button></div>`;
        if (!nums.length) h += `<p class="tp-dn">${groups.slice(0, DETAIL_ROWS).map(g => esc(g[0])).join(', ')}</p>`;
        else h += `<div class="tp-dtw" tabindex="0" role="region" aria-label="By ${esc(this.labelFor(by))}"><table class="tp-dtab"><thead><tr><th scope="col">${esc(this.labelFor(by))}</th>${nums.map(c => `<th scope="col" class="n">${esc(this.labelFor(c))}</th>`).join('')}</tr></thead><tbody>` +
          groups.slice(0, DETAIL_ROWS).map(([t, g]) => `<tr><th scope="row" title="${esc(t)}">${esc(t)}</th>${nums.map(c => `<td class="n">${cell(c, g)}</td>`).join('')}</tr>`).join('') +
          `</tbody><tfoot><tr><th scope="row">${esc(title)}</th>${nums.map(c => `<td class="n">${own(c)}</td>`).join('')}</tr></tfoot></table></div>`;
        if (groups.length > DETAIL_ROWS) h += `<p class="tp-dn">and ${(groups.length - DETAIL_ROWS).toLocaleString()} more; the bottom row counts them all.</p>`;
      }
      if (blank) h += '<p class="tp-dn">– means this number can\'t be combined from several sheet rows.' + (this.authoring ? ' For a ratio, set its Total to Ratio (A ÷ B) in Format.' : '') + '</p>';

      // The row's charts, one per number: pies as their tooltips are, trends on a line each with the periods on hover or focus.
      const seen = new Set();
      let tl = '', per = '';
      for (const mx of Object.values(st.mixes || {})) {
        const id = (mx.trend ? 't:' : 'm:') + mx.measure, m = mx.measure && this.colDef(mx.measure);
        if (!m || seen.has(id) || this.ownHidden(m) || (mx.trend && (this.layout.hidden || []).includes(m.key))) continue;
        seen.add(id);
        if (mx.trend) {
          per = per || this.mixField(mx);
          tl += this.onMix({ mixKey: mx.key }, () => {
            const s = this.trendSeries(mx.parts[i]), t = this.trendStats(s), name = `<th scope="row">${esc(this.labelFor(m))}</th>`;
            if (s.every(v => !v)) return `<tr>${name}<td class="none" colspan="3">No activity in these periods</td></tr>`;
            const g = this.changeOf(mx.parts[i]);
            return `<tr data-dtr="${esc(mx.key)}" tabindex="0" aria-label="${esc(this.trendLabel(mx.parts[i]))}">${name}<td class="ch">${this.trendSvg(mx.parts[i], true)}</td><td class="n">${esc(R.formatNumber(s[t.last], m.spec))}</td><td class="n">${g ? g.h : ''}</td></tr>`;
          });
        } else h += `<div class="tp-dcard">${this.onMix({ mixKey: mx.key }, () => this.mixTipHtml(mx.parts[i], false))}</div>`;
      }
      if (tl) h += `<div class="tp-dcard"><h3 class="tp-dh">Trends by ${esc(per)}</h3><table class="tp-dtrs">${tl.includes('data-dtr=') ? '<thead><tr><td></td><td></td><th scope="col" class="n">Latest</th><th scope="col" class="n">Change</th></tr></thead>' : ''}<tbody>${tl}</tbody></table></div>`;
      if (!f && !by && !seen.size) h += `<p class="tp-dn">${this.authoring ? 'Nothing to show yet. Pick fields under Format → Charts and details → Row details.' : 'No more details for this row.'}</p>`;
      return h;
    }

    // A field's different values in these sheet rows, each with its rows: dates in order, text A to Z.
    detailValues(src, c, rows) {
      const m = new Map(), f = src.fmt[c.key], t = src.dates[c.key] || (c.isDate ? src.raw[c.key] : null);
      // Blanks are kept apart from text that reads the same, and come last.
      for (const j of rows) { const v = f[j] == null ? null : f[j]; if (!m.has(v)) m.set(v, []); m.get(v).push(j); }
      return Array.from(m).sort((a, b) => (a[0] == null) - (b[0] == null) || (t && a[0] != null ? (t[a[1][0]] || 0) - (t[b[1][0]] || 0) : 0) || collator.compare(a[0], b[0])).map(([v, g]) => [v == null ? this.nullFor(c) : v, g]);
    }

    // ---------- keep only / exclude ----------

    // The distinct shown values in the selected cells of one column (subtotal rows count as their group's value).
    pickedValues() {
      const g = this.normRange();
      if (!g || g.c0 !== g.c1) return null;
      const col = this.view.cols[g.c0];
      // A chart cell's value is a hidden share, not something to keep or exclude.
      if (!col || col.virtual || col.chart) return null;
      const fmt = this.store.fmt[col.key];
      const vals = new Set();
      for (let r = g.r0; r <= g.r1 && vals.size <= 50; r++) {
        const d = this.view.disp[r];
        let i = d;
        if (typeof d === 'object') { if (d.isOther || d.colKey !== col.key) continue; i = d.rows[0]; }
        if (typeof i !== 'number') continue;
        if (col.isNum) { const v = this.store.raw[col.key][i]; vals.add(v === v && v != null ? v : NUL); }
        else vals.add(fmt[i] == null ? NUL : fmt[i]);
      }
      return vals.size ? { col, values: Array.from(vals) } : null;
    }

    valueText(c, v) { return v === NUL ? this.nullFor(c) : typeof v === 'number' ? R.formatNumber(v, c.spec) : String(v); }

    // Table-only filters, like the filter row: they last for this session and never change Tableau's filters.
    valueFilter(pick, mode) {
      const f = this.filters[pick.col.key] = Object.assign({}, this.filters[pick.col.key]);
      if (mode === 'keep') { f.keep = pick.values.slice(); delete f.exclude; }
      else f.exclude = Array.from(new Set((f.exclude || []).concat(pick.values)));
      this.range = null;
      this.refresh();
    }

    // Clears every table-only filter: the filter row, search, and Keep only / Exclude.
    clearFilters() {
      this.filters = {};
      this.search = '';
      this.searchEl.value = '';
      this.refresh();
    }

    clearValueFilter(key, dates) {
      const f = this.filters[key];
      if (f && dates) { delete f.from; delete f.to; delete f.preset; } else if (f) { delete f.keep; delete f.exclude; }
      this.refresh();
    }

    // ---------- value lists and date ranges ----------

    isDateCol(c) { return !!c && !c.isNum && !c.virtual && !c.chart && (c.isDate || !!(this.store && this.store.dates[c.key])); }

    // A date range as [first day, day after the last) in the same UTC day numbers the data uses. Presets count back
    // from today in the viewer's browser, so a saved "Last 7 days" stays current.
    dateSpan(f) {
      if (!f) return null;
      const now = new Date(), y = now.getFullYear(), m = now.getMonth(), today = Date.UTC(y, m, now.getDate());
      const p = { '7d': [today - 6 * DAY, today + DAY], '30d': [today - 29 * DAY, today + DAY], month: [Date.UTC(y, m, 1), Date.UTC(y, m + 1, 1)], lastmonth: [Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1)] }[f.preset];
      if (p) return p;
      const day = s => { const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return x ? Date.UTC(+x[1], +x[2] - 1, +x[3]) : null; };
      const lo = day(f.from), hi = day(f.to);
      if (lo == null && hi == null) return null;
      return [lo == null ? -Infinity : lo, hi == null ? Infinity : hi + DAY];
    }

    datePeriodOf(c) {
      const st = this.store;
      if (!st.periods) st.periods = {};
      const set = this.cfg.dateLevels[c.key] || '', k = c.key + '\u0000' + set;
      if (!(k in st.periods)) st.periods[k] = datePeriod(c.key, c.isDate ? st.raw[c.key] : st.dates[c.key], set);
      return st.periods[k];
    }

    dateFilterText(f) {
      if (!f) return '';
      if (DATE_PRESETS[f.preset]) return DATE_PRESETS[f.preset];
      const show = s => { const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return x ? new Date(Date.UTC(+x[1], +x[2] - 1, +x[3])).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }) : ''; };
      const a = show(f.from), b = show(f.to);
      return a && b ? a + ' to ' + b : a ? 'From ' + a : b ? 'Up to ' + b : '';
    }

    // Applies a filter change at once, without redrawing the filter row a popup is anchored to.
    applyFilterNow(anchor, c) {
      this.range = null;
      this.computeView();
      this.renderBody(true);
      this.renderTotalsOnly();
      this.renderBar();
      if (!anchor || !anchor.isConnected) return;
      const f = this.filters[c.key] || {};
      if (anchor.dataset.fd != null) {
        const t = this.dateFilterText(f);
        anchor.classList.toggle('on', !!t);
        anchor.firstChild.textContent = t || 'Any date';
        anchor.setAttribute('aria-label', 'Date range for ' + c.label + ': ' + (t || 'any date'));
      } else {
        anchor.classList.toggle('on', !!(f.keep || f.exclude));
        anchor.setAttribute('aria-label', 'Pick ' + c.label + ' values' + (f.keep || f.exclude ? ', filtered' : ''));
      }
    }

    // A column's values with their row counts, from the rows every other filter keeps (as Tableau's "Only relevant values").
    valueCounts(c) {
      const st = this.store, keep = this.filters[c.key];
      const own = keep ? Object.assign({}, keep) : null;
      if (own) { delete own.keep; delete own.exclude; delete own.text; }
      if (own) this.filters[c.key] = own; else delete this.filters[c.key];
      let idx;
      try { idx = this.filterRows(this.viewCols || this.view.cols); } finally { if (keep) this.filters[c.key] = keep; else delete this.filters[c.key]; }
      const fmt = st.fmt[c.key], counts = new Map();
      for (const i of idx) { const v = fmt[i] == null ? NUL : fmt[i]; counts.set(v, (counts.get(v) || 0) + 1); }
      return Array.from(counts.entries()).sort((a, b) => (a[0] === NUL) - (b[0] === NUL) || collator.compare(a[0], b[0]));
    }

    openValueList(i, anchor) {
      const c = this.view.cols[i];
      if (!c) return;
      const all = this.valueCounts(c);
      const f = () => this.filters[c.key] = Object.assign({}, this.filters[c.key]);
      // No list means every value is in; ticks change a Keep only list, unticks an Exclude list.
      const ticked = v => { const x = this.filters[c.key] || {}; return x.keep ? x.keep.includes(v) : !(x.exclude || []).includes(v); };
      const set = (vals, on) => {
        const x = f();
        if (x.keep) x.keep = on ? Array.from(new Set(x.keep.concat(vals))) : x.keep.filter(v => !vals.includes(v));
        else { x.exclude = on ? (x.exclude || []).filter(v => !vals.includes(v)) : Array.from(new Set((x.exclude || []).concat(vals))); if (!x.exclude.length) delete x.exclude; }
        if (x.keep && all.every(([v]) => x.keep.includes(v))) delete x.keep;
      };
      let q = '';
      const shown = () => {
        const want = q.toLowerCase();
        const hit = all.filter(([v]) => !want || this.valueText(c, v).toLowerCase().includes(want));
        const x = this.filters[c.key] || {}, marked = new Set(x.keep || x.exclude || []);
        const out = hit.slice(0, LIST_MAX);
        for (const e of hit.slice(LIST_MAX)) if (marked.has(e[0])) out.push(e);
        return { hit, out };
      };
      const at = new Map(all.map((e, k) => [e[0], k]));
      const items = () => {
        const { hit, out } = shown();
        const rows = out.map(([v, n]) => { const t = this.valueText(c, v); return `<label class="tp-vi"><input type="checkbox" data-v="${at.get(v)}"${ticked(v) ? ' checked' : ''} aria-label="${esc(t + ', ' + n.toLocaleString() + (n === 1 ? ' row' : ' rows'))}"><span class="t">${esc(t)}</span><span class="n" aria-hidden="true">${n.toLocaleString()}</span></label>`; }).join('');
        const more = hit.length > out.length ? `<div class="tp-vln">Showing ${out.length.toLocaleString()} of ${hit.length.toLocaleString()} values. Search to find more.</div>` : '';
        return (rows || '<div class="tp-vln">No values match.</div>') + more;
      };
      const head = () => q ? 'Select the ' + shown().hit.length.toLocaleString() + ' shown' : 'Select all';
      const html = `<div class="tp-vlist" role="dialog" aria-label="${esc('Filter ' + c.label)}">
        <input type="search" class="tp-vls" placeholder="Search values" aria-label="${esc('Search ' + c.label + ' values')}">
        <div class="tp-vlb"><button type="button" data-va="all">Select all</button><button type="button" data-va="none">Clear</button></div>
        <div class="tp-vlx" role="group" aria-label="${esc(c.label + ' values')}">${items()}</div></div>`;
      this.openPop(anchor, html, pop => {
        const box = pop.querySelector('.tp-vlx'), all1 = pop.querySelector('[data-va="all"]'), none1 = pop.querySelector('[data-va="none"]');
        const redraw = () => { box.innerHTML = items(); all1.textContent = head(); none1.textContent = q ? 'Clear the ' + shown().hit.length.toLocaleString() + ' shown' : 'Clear'; };
        pop.querySelector('.tp-vls').addEventListener('input', e => { q = e.target.value; redraw(); });
        box.addEventListener('change', e => {
          const k = e.target.dataset.v;
          if (k == null) return;
          set([all[+k][0]], e.target.checked);
          this.applyFilterNow(anchor, c);
        });
        pop.querySelector('.tp-vlb').addEventListener('click', e => {
          const b = e.target.closest('button[data-va]');
          if (!b) return;
          const vals = shown().hit.map(x => x[0]);
          if (b.dataset.va === 'all') { if (q) set(vals, true); else { const x = f(); delete x.keep; delete x.exclude; } }
          else if (q) set(vals, false); else { const x = f(); delete x.exclude; x.keep = []; }
          redraw();
          this.applyFilterNow(anchor, c);
          this.say(b.dataset.va === 'all' ? 'Selected ' + vals.length + ' values' : 'Cleared ' + vals.length + ' values');
        });
        // Up and Down move between the values; Space ticks.
        box.addEventListener('keydown', e => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
          const boxes = Array.from(box.querySelectorAll('input'));
          const at = boxes.indexOf(e.target);
          if (at < 0) return;
          e.preventDefault();
          const to = e.key === 'Home' ? 0 : e.key === 'End' ? boxes.length - 1 : Math.max(0, Math.min(boxes.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
          boxes[to].focus();
        });
        all1.textContent = head();
      });
    }

    dateNote(c, lo, hi) {
      const per = this.datePeriodOf(c);
      const runs = ' Data runs ' + this.dateFilterText({ from: lo, to: hi }) + '.';
      const set = this.cfg.dateLevels[c.key];
      if (!per && set && set !== 'exact') return c.label + ' is set to go by ' + set + ', but its dates don\'t all fit, so they match exactly. Includes both days.' + runs;
      if (!per) return 'Includes both days.' + runs;
      return c.label + ' is by ' + per.unit + ': a ' + per.unit + ' shows when any of its days is in the range, with the whole ' + per.unit + '\'s numbers.' + runs;
    }

    openDateFilter(i, anchor) {
      const c = this.view.cols[i];
      if (!c) return;
      const d = c.isDate ? this.store.raw[c.key] : this.store.dates[c.key];
      let lo = Infinity, hi = -Infinity;
      for (const t of d) if (t != null) { if (t < lo) lo = t; if (t > hi) hi = t; }
      // A month's or week's data runs to its last day.
      const per = this.datePeriodOf(c);
      if (per && hi > -Infinity) hi = per.end(hi) - DAY;
      const iso = t => t === Infinity || t === -Infinity ? '' : new Date(t).toISOString().slice(0, 10);
      const f = () => this.filters[c.key] = Object.assign({}, this.filters[c.key]);
      const cur = () => this.filters[c.key] || {};
      const boxes = () => { const x = cur(), sp = this.dateSpan(x); return x.preset && sp ? [iso(sp[0]), iso(sp[1] - DAY)] : [x.from || '', x.to || '']; };
      const [a0, b0] = boxes();
      // Quick ranges count from today, so one that ends before the data starts, or starts after it ends, says so.
      const none = k => { const sp = this.dateSpan({ preset: k }); return !(lo <= hi) || !sp || sp[0] > hi || sp[1] <= lo; };
      const pre = Object.entries(DATE_PRESETS).map(([k, t]) => `<button type="button" data-dp="${k}" aria-pressed="${cur().preset === k}"${none(k) && cur().preset !== k ? ' disabled' : ''}>${esc(t)}${none(k) ? '<span class="tp-dnone"> · no data</span>' : ''}</button>`).join('') + '<button type="button" data-dp="">Any date</button>';
      const html = `<div class="tp-dfil" role="dialog" aria-label="${esc('Date range for ' + c.label)}">
        <div class="tp-dpre">${pre}</div>
        <div class="tp-dbox"><label>From <input type="date" data-dk="from" value="${esc(a0)}" min="${iso(lo)}" max="${iso(hi)}"></label><label>To <input type="date" data-dk="to" value="${esc(b0)}" min="${iso(lo)}" max="${iso(hi)}"></label></div>
        <div class="tp-vln">${lo <= hi ? esc(this.dateNote(c, iso(lo), iso(hi))) : 'No dates on the sheet.'}</div></div>`;
      this.openPop(anchor, html, pop => {
        const sync = () => {
          const [a, b] = boxes();
          pop.querySelector('[data-dk="from"]').value = a;
          pop.querySelector('[data-dk="to"]').value = b;
          pop.querySelectorAll('[data-dp]').forEach(x => x.setAttribute('aria-pressed', String(!!x.dataset.dp && cur().preset === x.dataset.dp)));
        };
        pop.querySelector('.tp-dpre').addEventListener('click', e => {
          const b = e.target.closest('button[data-dp]');
          if (!b) return;
          const x = f();
          delete x.from; delete x.to; delete x.preset;
          if (b.dataset.dp) x.preset = b.dataset.dp;
          sync();
          this.applyFilterNow(anchor, c);
          this.say(this.dateFilterText(x) || 'Any date');
        });
        pop.querySelector('.tp-dbox').addEventListener('change', e => {
          const k = e.target.dataset.dk;
          if (!k) return;
          const x = f();
          if (x.preset) { const [a, b] = boxes(); x.from = a; x.to = b; delete x.preset; }
          if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) x[k] = e.target.value; else delete x[k];
          sync();
          this.applyFilterNow(anchor, c);
        });
      });
    }

    // Clears selected rows (here and on the dashboard) and any highlighted cells.
    clearSelection() {
      const had = this.selected.size > 0;
      if (!had && !this.range) return;
      this.selected.clear();
      this.range = null;
      this.renderBody(true);
      if (had) {
        const ws = this.ws;
        const p = ws.clearSelectedMarksAsync ? ws.clearSelectedMarksAsync() : ws.selectTuplesAsync([], tableau.SelectOptions.Simple);
        Promise.resolve(p).catch(() => { /* selection is best effort */ });
      }
    }

    normRange() {
      const g = this.range;
      if (!g) return null;
      return { r0: Math.min(g.r0, g.r1), r1: Math.max(g.r0, g.r1), c0: Math.min(g.c0, g.c1), c1: Math.max(g.c0, g.c1) };
    }

    clickRow(r, toggle, point) {
      const d = this.view.disp[r];
      if (typeof d === 'object') {
        if (d.isOther) { if (this.otherOpen.has(d.key)) this.otherOpen.delete(d.key); else this.otherOpen.add(d.key); }
        else this.toggleGroup(d);
        this.computeView();
        // Below their rows, opening or closing a group moves its subtotal row; keep it under the pointer and in focus.
        const at = this.subBelow() ? this.view.disp.findIndex(x => typeof x === 'object' && x.key === d.key) : r;
        const pre = this.navPre().length;
        if (at >= 0 && at !== r && this.kc && this.kc.k === pre + r) this.kc = { k: pre + at, c: this.kc.c };
        this.renderBody(true);
        // Scrolled after drawing, once the table has its new height.
        if (at >= 0 && at !== r) {
          this.scroller.scrollTop += (at - r) * (this.rowH || 26);
          this.renderBody(true);
        }
        return;
      }
      // An open panel follows the row being clicked.
      if (this.detail) this.showDetail(d);
      const tid = this.store.tuple[d];
      if (tid == null) { this.renderBody(true); return; }
      if (toggle) { if (this.selected.has(tid)) this.selected.delete(tid); else this.selected.add(tid); }
      else if (this.selected.size === 1 && this.selected.has(tid)) { this.selected.clear(); this.range = null; }
      else { this.selected.clear(); this.selected.add(tid); }
      this.renderBody(true);
      const all = this.store.tupleAll;
      const ids = all ? Array.from(this.selected).flatMap(t => all.get(t) || [t]) : Array.from(this.selected);
      // Same shape as Tableau's samples: a real anchor point for the tooltip, or none at all (an empty object errors).
      const tip = this.cfg.showTooltips && point && ids.length ? { tooltipAnchorPoint: { x: point.x, y: point.y } } : undefined;
      const sel = this.ws.selectTuplesAsync(ids, tableau.SelectOptions.Simple, tip);
      Promise.resolve(sel).catch(() => { /* selection is best effort */ });
    }

    hover(e) {
      // A rolled-up row is several marks, and Tableau's tooltip describes one, so split rows show none.
      if (!this.cfg.showTooltips || this.store.src) return;
      const r = this.rowAt(e.target);
      const d = this.view.disp[r];
      const tid = typeof d === 'number' ? this.store.tuple[d] : null;
      if (tid == null) return this.unhover();
      if (tid === this.hoverTid) return;
      this.hoverTid = tid;
      clearTimeout(this.hoverT);
      const x = e.clientX, y = e.clientY;
      this.hoverT = setTimeout(() => {
        Promise.resolve(this.ws.hoverTupleAsync(tid, { tooltipAnchorPoint: { x, y } })).catch(() => { /* tooltips are best effort */ });
      }, 120);
    }

    unhover() {
      clearTimeout(this.hoverT);
      if (this.hoverTid == null) return;
      this.hoverTid = null;
      Promise.resolve(this.ws.hoverTupleAsync(null)).catch(() => { /* ignore */ });
    }

    // ---------- keyboard and screen readers ----------
    // The table is one Tab stop (the scroller, role grid). The active cell is tracked as kc = { k, c }: k counts rows
    // top to bottom (group headers, headers, filters, top totals, body rows, bottom totals), c is the column. Screen
    // readers follow it through aria-activedescendant, so it survives rows being redrawn while scrolling.

    setKb(on) {
      if (this.kbMode === on) return;
      this.kbMode = on;
      if (this.store) this.syncActive();
    }

    say(msg) {
      clearTimeout(this.sayT);
      this.sayEl.textContent = '';
      this.sayT = setTimeout(() => { this.sayEl.textContent = msg; }, 60);
    }

    // A totals row shows when any column, or any line stacked under one, has a total.
    totalsShown() { return this.cfg.totals.show && this.view.cols.some((c, j) => this.hasTotal(c) || (this.view.stk[j] || []).some(x => this.hasTotal(x))); }

    navPre() {
      const a = [];
      if (this.view.spans) a.push('g');
      a.push('h');
      if (this.cfg.showFilters) a.push('f');
      if (this.totalsShown() && this.cfg.totals.location === 'top') a.push('tt');
      return a;
    }

    navCount() { return this.navPre().length + this.view.disp.length + (this.totalsShown() && this.cfg.totals.location === 'bottom' ? 1 : 0); }

    navKind(k) {
      const pre = this.navPre();
      if (k < pre.length) return { t: pre[k] };
      const r = k - pre.length;
      return r < this.view.disp.length ? { t: 'b', r } : { t: 'tb' };
    }

    spanAt(c) { return (this.view.spans || []).find(s => c >= s.start && c <= s.end) || null; }

    cellEl(k, c) {
      const kind = this.navKind(k);
      switch (kind.t) {
        case 'g': { const s = this.spanAt(c); return s ? this.head.querySelector(`.tp-grow > [data-s="${s.start}"]`) : null; }
        case 'h': return this.head.querySelector(`.tp-hrow > [data-i="${c}"]`);
        case 'f': { const row = this.head.querySelector('.tp-frow'); return row ? row.children[c] || null : null; }
        case 'tt': case 'tb': { const row = (kind.t === 'tt' ? this.totTop : this.totBottom).querySelector('.tp-trow'); return row ? row.children[c] || null : null; }
        default: return this.rowsEl.querySelector(`.tp-row[data-r="${kind.r}"] > [data-c="${c}"]`);
      }
    }

    // Points aria-activedescendant at the active cell and shows its focus outline while the keyboard is in use.
    syncActive() {
      const sc = this.scroller;
      if (this.activeEl) { this.activeEl.classList.remove('kb'); this.activeEl.removeAttribute('id'); this.activeEl = null; }
      const n = this.navCount(), nc = this.view.cols.length;
      const pre = this.navPre();
      if (this.kc && this.kcPre && this.kcPre.join() !== pre.join()) {
        const was = this.kc.k < this.kcPre.length ? this.kcPre[this.kc.k] : null;
        const at = was ? pre.indexOf(was) : -1;
        this.kc = { k: was ? (at >= 0 ? at : pre.indexOf('h')) : this.kc.k - this.kcPre.length + pre.length, c: this.kc.c };
      }
      this.kcPre = pre;
      const keys = this.view.cols.map(c => c.key).join('\u0001');
      if (this.kc && this.kcCols && this.kcCols !== keys && this.kcKey) {
        const at = this.view.cols.findIndex(c => c.key === this.kcKey);
        if (at >= 0) this.kc = { k: this.kc.k, c: at };
      }
      this.kcCols = keys;
      if (!this.kc || !n || !nc) { sc.removeAttribute('aria-activedescendant'); sc.classList.remove('has-ad'); return; }
      this.kc = { k: Math.max(0, Math.min(n - 1, this.kc.k)), c: Math.max(0, Math.min(nc - 1, this.kc.c)) };
      this.kcKey = this.view.cols[this.kc.c].key;
      const el = this.cellEl(this.kc.k, this.kc.c);
      if (!el) { sc.removeAttribute('aria-activedescendant'); sc.classList.remove('has-ad'); return; }
      const id = 'tp-ad-' + this.kc.k + '-' + this.kc.c;
      el.id = id;
      if (this.kbMode && document.activeElement === sc) el.classList.add('kb');
      this.activeEl = el;
      sc.setAttribute('aria-activedescendant', id);
      sc.classList.add('has-ad');
      const tl = this.kbMode && el.querySelector('.tp-ln[data-mk]'), tk = tl && this.store.mixes && this.store.mixes[tl.dataset.mk] ? tl.dataset.mk : null;
      if (this.store.mix && this.kbMode && document.activeElement === sc && this.view.cols[this.kc.c].chart && (el.classList.contains('mix') || el.classList.contains('tp-h'))) this.onMix(this.view.cols[this.kc.c], () => this.mixTipShow(el, null));
      // A cell with a trend line under its value shows that trend's periods, as hovering the line does.
      else if (tk && document.activeElement === sc) this.onMix({ mixKey: tk }, () => this.mixTipShow(el, null));
      else if (this.kbMode) this.mixTipHide();
    }

    // Scrolls the active cell into view past the sticky header, totals and frozen columns, then draws it.
    revealActive() {
      const sc = this.scroller, { k, c } = this.kc;
      const kind = this.navKind(k);
      if (kind.t === 'b') {
        const rowH = this.rowH || 26;
        const y = this.body.offsetTop + kind.r * rowH;
        const topH = this.el.querySelector('.tp-top').offsetHeight;
        const botH = this.totBottom.offsetHeight;
        if (y < sc.scrollTop + topH) sc.scrollTop = y - topH;
        else if (y + rowH > sc.scrollTop + sc.clientHeight - botH) sc.scrollTop = y + rowH - sc.clientHeight + botH;
      }
      const cols = this.view.cols;
      const s = kind.t === 'g' ? this.spanAt(c) : null;
      const c0 = s ? s.start : c;
      if (cols[c0] && !cols[c0].frozen) {
        let x = 0;
        for (let j = 0; j < c0; j++) x += cols[j].w;
        const w = s ? cols.slice(s.start, s.end + 1).reduce((a, col) => a + col.w, 0) : cols[c].w;
        const fw = this.frozenWidth || 0;
        if (x < sc.scrollLeft + fw) sc.scrollLeft = x - fw;
        else if (x + w > sc.scrollLeft + sc.clientWidth) sc.scrollLeft = Math.min(x - fw, x + w - sc.clientWidth);
      }
      this.renderBody(false);
      this.syncActive();
    }

    moveTo(k, c, extend) {
      const n = this.navCount(), nc = this.view.cols.length;
      if (!n || !nc) return;
      k = Math.max(0, Math.min(n - 1, k));
      c = Math.max(0, Math.min(nc - 1, c));
      const pre = this.navPre().length;
      const was = this.kc;
      this.kc = { k, c };
      const inBody = kk => kk >= pre && kk < pre + this.view.disp.length;
      if (extend && inBody(k) && was && inBody(was.k)) {
        const a = this.range ? { r0: this.range.r0, c0: this.range.c0 } : { r0: was.k - pre, c0: was.c };
        this.range = { r0: a.r0, c0: a.c0, r1: k - pre, c1: c };
        this.renderBody(true);
      } else if (this.range) {
        this.range = null;
        this.renderBody(true);
      }
      this.revealActive();
      const d = this.detail && inBody(k) ? this.view.disp[k - pre] : null;
      if (typeof d === 'number' && d !== this.detail.at) this.showDetail(d);
    }

    onGridKey(e) {
      if (!this.store || !this.view.cols.length) return;
      if (!this.kc) this.kc = { k: this.navPre().indexOf('h'), c: 0 };
      const { k, c } = this.kc;
      const kind = this.navKind(k);
      const last = this.view.cols.length - 1;
      const ctrl = e.ctrlKey || e.metaKey;
      const span = kind.t === 'g' ? this.spanAt(c) : null;
      const page = Math.max(1, Math.floor((this.scroller.clientHeight - this.el.querySelector('.tp-top').offsetHeight - this.totBottom.offsetHeight) / (this.rowH || 26)) - 1);
      let handled = true;
      if ((e.altKey && e.key === 'ArrowDown') || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) this.menuAtActive();
      else if (e.key === 'ArrowRight') this.moveTo(k, span ? span.end + 1 : c + 1, e.shiftKey);
      else if (e.key === 'ArrowLeft') { const s = span && this.spanAt(span.start - 1); this.moveTo(k, span ? (s ? s.start : span.start) : c - 1, e.shiftKey); }
      else if (e.key === 'ArrowDown') this.moveTo(k + 1, c, e.shiftKey);
      else if (e.key === 'ArrowUp') this.moveTo(k - 1, c, e.shiftKey);
      else if (e.key === 'Home') this.moveTo(ctrl ? 0 : k, 0, e.shiftKey);
      else if (e.key === 'End') this.moveTo(ctrl ? this.navCount() - 1 : k, last, e.shiftKey);
      else if (e.key === 'PageDown') this.moveTo(k + page, c, e.shiftKey);
      else if (e.key === 'PageUp') this.moveTo(k - page, c, e.shiftKey);
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'F2') this.activateCell(e);
      else if (kind.t === 'f' && e.key.length === 1 && !ctrl && !e.altKey) { this.focusFilter(c); handled = false; }
      else handled = false;
      if (handled) e.preventDefault();
    }

    focusFilter(c) {
      const cell = this.cellEl(this.navPre().indexOf('f'), c);
      const inp = cell && cell.querySelector('input,button');
      if (inp) inp.focus();
    }

    activateCell(e) {
      const { k, c } = this.kc;
      const kind = this.navKind(k);
      if (kind.t === 'h') { if (e.key !== 'F2') this.sortByHeader(c, e.shiftKey); return; }
      if (kind.t === 'g') return this.menuAtActive();
      if (kind.t === 'f') return this.focusFilter(c);
      if (kind.t !== 'b') return;
      const d = this.view.disp[kind.r];
      if (typeof d === 'object') {
        if (e.key === 'F2') return;
        const wasOpen = d.isOther ? this.otherOpen.has(d.key) : !this.isCollapsed(d);
        this.clickRow(kind.r);
        return this.say((wasOpen ? 'Collapsed ' : 'Expanded ') + d.label);
      }
      const link = this.activeEl && this.activeEl.querySelector('a.tp-link');
      if (link && e.key === 'Enter') return link.click();
      if (e.key === 'Enter' && this.cfg.details.on) return this.detail && this.detail.at === d ? this.closeDetail() : this.showDetail(d);
      if (e.key !== ' ') return;
      const rect = this.activeEl ? this.activeEl.getBoundingClientRect() : null;
      this.range = { r0: kind.r, c0: c, r1: kind.r, c1: c };
      this.clickRow(kind.r, e.ctrlKey || e.metaKey, rect ? { x: rect.left + 8, y: rect.bottom } : null);
      const tid = this.store.tuple[d];
      const n = this.selected.size;
      this.say(tid != null && this.selected.has(tid) ? 'Row selected' + (n > 1 ? ', ' + n + ' selected' : '') : n ? n + ' selected' : 'Selection cleared');
    }

    // Opens the menu for the active cell: a column or group header's menu, or a body cell's right-click menu.
    menuAtActive() {
      const { k, c } = this.kc;
      const kind = this.navKind(k);
      if (!this.activeEl) this.revealActive();
      const el = this.activeEl;
      if (!el) return;
      if (kind.t === 'h') { const b = el.querySelector('.tp-hm'); if (b) this.openColumnMenu(c, b); }
      else if (kind.t === 'g') { const b = el.querySelector('.tp-gm'); if (b) this.openGroupMenu(+b.dataset.s, b); }
      else if (kind.t === 'b') { const r = el.getBoundingClientRect(); this.openCellMenu(kind.r, c, r.left + 8, r.bottom); }
    }

    onKey(e) {
      // Text boxes keep their own undo, and an open menu keeps the keyboard.
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && this.pop.hidden && (this.undos || []).length && !(e.target.closest && e.target.closest('input, textarea, select'))) {
        e.preventDefault();
        return this.undoLayout();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !e.target.closest('input')) {
        // Text selected in the details panel copies as usual.
        const ts = window.getSelection();
        if (ts && !ts.isCollapsed && this.detailEl.contains(ts.anchorNode)) return;
        // From the keyboard with nothing highlighted, the active cell is copied.
        const kind = this.kc && this.navKind(this.kc.k);
        if (!this.range && this.kbMode && !this.selected.size && kind && kind.t === 'b' && e.target === this.scroller) this.range = { r0: kind.r, c0: this.kc.c, r1: kind.r, c1: this.kc.c };
        const text = this.copyText();
        if (!text) return;
        e.preventDefault();
        this.copyToClipboard(text);
      } else if (e.key === 'Escape') {
        if (!this.pop.hidden) return this.closePop();
        if (!e.target.isConnected || (e.target.closest && e.target.closest('input, textarea, select'))) return;
        if (this.detail) return this.closeDetail(this.detailEl.contains(e.target));
        this.clearSelection();
      }
    }

    // mode: 'auto' adds headers for multi-cell copies, 'cells' never, 'headers' always, 'all' copies every visible row.
    copyText(mode) {
      const rg = this.normRange();
      const { disp, cols } = this.view;
      const st = this.store;
      let rows = [], c0 = 0, c1 = cols.length - 1;
      if (mode === 'all') {
        // Includes rows inside collapsed subtotal groups.
        const all = [];
        for (const d of disp) {
          if (typeof d === 'number') all.push(d);
          else if (d.isOther ? !this.otherOpen.has(d.key) : this.isCollapsed(d)) all.push(...(d.isOther ? d.rows : this.orderedRows([d])));
        }
        rows = all.map(i => ({ i }));
      } else if (rg && !(rg.r0 === rg.r1 && rg.c0 === rg.c1 && this.selected.size > 1)) {
        for (let r = rg.r0; r <= rg.r1; r++) rows.push(r);
        c0 = rg.c0; c1 = rg.c1;
      } else if (this.selected.size) {
        disp.forEach((d, r) => { if (typeof d === 'number' && this.selected.has(st.tuple[d])) rows.push(r); });
      }
      if (!rows.length) return '';
      const lines = [];
      const headers = mode === 'headers' || mode === 'all' || (mode !== 'cells' && (rows.length > 1 || c1 > c0));
      // Text that starts like a formula gets a leading apostrophe, so pasting into a spreadsheet can't run it.
      // Also behind a leading quote: Excel drops quotes around pasted text, which would leave a formula.
      const safe = t => /^[\s"]*[=+\-@]/.test(t) ? "'" + t : t;
      // A stacked cell's extra fields are copied as columns of their own, right after it.
      const ecols = [];
      for (let j = c0; j <= c1; j++) { if (cols[j].chart) ecols.push(...this.mixSliceCols(cols[j])); else ecols.push(cols[j], ...(this.view.stk[j] || []).filter(x => !x.tline)); }
      const sliceText = (c, d) => { const mx = this.mixOf(c), a = typeof d === 'number' ? mx.parts[d] : this.mixParts(d, mx); const v = this.mixSliceVal(a, c.slice, mx); return v != null ? R.formatNumber(v, c.spec) : ''; };
      if (headers) lines.push(ecols.map(c => safe(String(c.label).replace(/[\t\r\n]+/g, ' '))).join('\t'));
      for (const r of rows) {
        const d = typeof r === 'object' ? r.i : disp[r];
        if (d && typeof d === 'object') {
          const vals = [];
          for (const c of ecols) {
            const v = c.slice != null ? sliceText(c, d.rows) : c.key === d.colKey ? this.grpLabel(d) + (d.isOther ? ' (' + d.rows.length + ')' : '') : this.hasTotal(c) && d.totals[c.key] != null ? this.totText(c, d.totals[c.key]) : '';
            const t = String(v).replace(/[\t\r\n]+/g, ' ');
            vals.push(c.key === d.colKey ? safe(t) : t);
          }
          lines.push(vals.join('\t'));
          continue;
        }
        if (typeof d !== 'number') continue;
        const vals = [];
        for (const c of ecols) {
          const v = c.slice != null ? sliceText(c, d) : st.fmt[c.key][d];
          const t = v == null ? '' : v.replace(/[\t\r\n]+/g, ' ');
          vals.push(c.isNum ? t : safe(t));
        }
        lines.push(vals.join('\t'));
      }
      return lines.join('\n');
    }

    // execCommand first: it works inside embedded frames where the newer clipboard API is often blocked.
    copyToClipboard(text, rowCount) {
      const lines = text.split('\n').length;
      const done = () => {
        this.flashOk('Copied ' + (rowCount != null ? rowCount.toLocaleString() + ' rows' : lines > 1 ? lines + ' lines' : 'cell'));
        if (this.range) { this.range = null; this.renderBody(true); }
      };
      if (this.copyViaTextarea(text)) return done();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, () => this.flash('Copy is blocked here'));
      } else this.flash('Copy is blocked here');
    }

    copyViaTextarea(text) {
      const back = document.activeElement;
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;user-select:text';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (back && back !== document.body && back.isConnected) back.focus({ preventScroll: true });
      return ok;
    }

    note(msg, ms) {
      this.setStatus(msg, false);
      clearTimeout(this.flashT);
      this.flashT = setTimeout(() => this.setStatus(null), ms || 6000);
    }

    // ---------- viewer layouts (presets) ----------

    // Named layouts a viewer saves in their own browser, per worksheet and field list, like the working layout.
    presetKey() { return this.layoutKey().replace('tp-layout:', 'tp-presets:'); }
    collapseKey() { return this.layoutKey().replace('tp-layout:', 'tp-collapse:'); }

    loadPresets() {
      const prev = this.presets;
      this.presets = { list: [], active: null, kind: 'mine' };
      this.storageOk = true;
      try { localStorage.setItem('tp-test', '1'); localStorage.removeItem('tp-test'); } catch (e) { this.storageOk = false; }
      // Authors work with the shared layouts saved in the workbook; the one in use survives data refreshes.
      if (this.authoring) { if (prev && prev.kind === 'shared') { this.presets.active = prev.active; this.presets.kind = 'shared'; } return; }
      if (!this.cfg.allowViewerLayout) return;
      try {
        const p = JSON.parse(localStorage.getItem(this.presetKey()) || 'null');
        if (p && Array.isArray(p.list)) {
          const list = p.list.filter(x => x && typeof x.name === 'string' && x.name.trim()).map(cleanEntry);
          const kind = p.kind === 'shared' ? 'shared' : 'mine';
          const pool = kind === 'shared' ? this.sharedList() : list;
          this.presets = { list, active: pool.some(x => x.name === p.active) ? p.active : null, kind, applied: typeof p.applied === 'string' ? p.applied : null };
        }
      } catch (e) { /* keep empty */ }
    }

    // Presets stay in memory for the session even when the browser won't store them.
    savePresets() {
      if (this.authoring) return true;
      try { localStorage.setItem(this.presetKey(), JSON.stringify(this.presets)); return true; } catch (e) { return false; }
    }

    // Layouts an author saved in the workbook for everyone.
    sharedList() { return this.cfg.sharedLayouts || []; }

    activePreset() {
      if (!this.presets || !this.presets.active) return null;
      const pool = this.presets.kind === 'shared' ? this.sharedList() : this.presets.list;
      return pool.find(p => p.name === this.presets.active) || null;
    }

    // The arrangement that is compared and saved: the workbook's own for authors, the viewer's own for viewers.
    currentLayout() {
      if (!this.authoring) return this.local || {};
      const l = Object.assign({}, this.cfg.layout);
      delete l.collapseLevels;
      return l;
    }

    // A layout is edited when its arrangement or any of its saved column parameters has changed. Opening and
    // closing groups is not an edit; it is saved only when someone chooses Update or Save.
    presetEdited(p) {
      if (this.restoring) return false;
      if (normLayout(this.currentLayout()) !== normLayout(p.layout)) return true;
      const cur = this.captureParams();
      const saved = p.params || {};
      // A layout saved without a column setting (for example before layouts kept them) counts as edited,
      // so Update appears and saves it.
      return Object.keys(cur).some(n => !(n in saved) || String(cur[n]) !== String(saved[n]));
    }

    // Parameters that decide what a column shows: ones linked to a column header and ones used by Hide when
    // rules. Layouts save and restore only these, never date ranges or other dashboard settings.
    layoutParamNames() {
      const names = new Set();
      for (const c of this.store ? this.store.columns : []) {
        if (c.virtual) continue;
        const p = this.paramFor(c);
        if (p) names.add(p.name);
      }
      for (const r of Object.values(this.cfg.hideWhen || {})) if (r && r.param) names.add(String(r.param));
      return Array.from(names).filter(n => this.params.some(p => p.name.toLowerCase() === n.toLowerCase()));
    }

    captureParams() {
      const out = {};
      for (const n of this.layoutParamNames()) {
        const p = this.params.find(x => x.name.toLowerCase() === n.toLowerCase());
        const due = this.pendingParams && Object.keys(this.pendingParams).find(k => k.toLowerCase() === n.toLowerCase());
        const v = due ? this.pendingParams[due] : p.raw;
        if (v === null || v === undefined || typeof v === 'object') out[p.name] = p.value;
        else out[p.name] = v;
      }
      return out;
    }

    // Sets saved parameter values (only those that differ). Values no longer allowed are skipped with a note.
    // One set at a time: Undo during a layout switch waits for the switch, then sets the old values back.
    restoreParams(saved) {
      const turn = this.restoreTurn = (this.restoreTurn || 0) + 1;
      this.restoring = true;
      this.pendingParams = Object.assign({}, this.pendingParams, saved);
      const run = (this.restoreQueue || Promise.resolve()).then(() => this.setParams(saved, turn)).catch(e => { if (turn === this.restoreTurn) { this.restoring = false; this.pendingParams = null; } throw e; });
      this.restoreQueue = run.catch(() => {});
      return run;
    }

    async setParams(saved, turn) {
      let failed = 0, changed = 0;
      // Only parameters that decide what columns show today; anything else in a saved or imported layout is ignored.
      await this.loadParams();
      const allowed = new Set(this.layoutParamNames().map(n => n.toLowerCase()));
      for (const [name, value] of Object.entries(saved || {})) {
        if (!allowed.has(name.toLowerCase())) continue;
        const obj = (this.paramObjs || []).find(p => p.name.toLowerCase() === name.toLowerCase());
        const cur = this.params.find(p => p.name.toLowerCase() === name.toLowerCase());
        if (!obj || !obj.changeValueAsync) { failed++; continue; }
        if (cur && (String(cur.raw) === String(value) || String(cur.value) === String(value))) continue;
        try { await obj.changeValueAsync(value); changed++; } catch (e) { failed++; }
      }
      if (turn === this.restoreTurn) {
        if (changed) await this.loadParams();
        if (turn === this.restoreTurn) { this.restoring = false; this.pendingParams = null; this.refresh(); }
      }
      if (failed) this.flash('Some saved column settings could not be restored, so the dashboard keeps its current choice for them.');
    }

    setLocal(layout) {
      this.local = layout && Object.keys(layout).length ? JSON.parse(JSON.stringify(layout)) : null;
      try {
        if (this.local) localStorage.setItem(this.layoutKey(), JSON.stringify(this.local)); else localStorage.removeItem(this.layoutKey());
      } catch (e) { /* storage blocked */ }
    }

    // ---------- collapsed groups ----------

    // Collapse state is whole levels plus exceptions, so groups that appear in new data follow their level.
    emptyCollapse() { return { levels: new Set(), open: new Set(), closed: new Set() }; }

    // The levels an author set, in Format, to start collapsed.
    defaultCollapse() {
      const s = this.emptyCollapse();
      for (const k of this.cfg.layout.collapseLevels || []) s.levels.add(k);
      return s;
    }

    collapseFrom(o) {
      const c = cleanCollapse(o);
      if (!c) return this.defaultCollapse();
      return { levels: new Set(c.levels), open: new Set(c.open), closed: new Set(c.closed) };
    }

    collapseToJSON() {
      const s = this.collapse;
      return { levels: Array.from(s.levels), open: Array.from(s.open), closed: Array.from(s.closed) };
    }

    isCollapsed(g) {
      const s = this.collapse;
      return s.closed.has(g.key) || (s.levels.has(g.colKey) && !s.open.has(g.key));
    }

    // Viewers keep what they leave collapsed across visits, without it counting as a layout change.
    // Authors' collapsing lasts for the session; the default for viewers is set on purpose in Format.
    persistCollapse() {
      if (this.authoring || !this.cfg.allowViewerLayout) return;
      try { localStorage.setItem(this.collapseKey(), JSON.stringify(this.collapseToJSON())); } catch (e) { /* storage blocked */ }
    }

    loadCollapse() {
      if (!this.authoring && this.cfg.allowViewerLayout) {
        try {
          const o = JSON.parse(localStorage.getItem(this.collapseKey()) || 'null');
          if (o) return this.collapseFrom(o);
        } catch (e) { /* use the default */ }
      }
      return this.defaultCollapse();
    }

    toggleGroup(g) {
      const s = this.collapse;
      const byLevel = s.levels.has(g.colKey);
      if (this.isCollapsed(g)) { s.closed.delete(g.key); if (byLevel) s.open.add(g.key); }
      else { s.open.delete(g.key); if (!byLevel) s.closed.add(g.key); }
      this.persistCollapse();
    }

    // Collapse all on a level shows that level's subtotals (opening the levels above it);
    // Expand all opens that level and everything above it.
    setLevelCollapsed(level, collapse) {
      const s = this.collapse;
      const cols = this.groupCols || [];
      for (let l = 0; l <= level && l < cols.length; l++) {
        const key = cols[l].key;
        for (const g of this.groupsAtLevel(l)) { s.open.delete(g.key); s.closed.delete(g.key); }
        if (collapse && l === level) s.levels.add(key); else s.levels.delete(key);
      }
      this.persistCollapse();
    }

    // ---------- applying and saving layouts ----------

    applyPreset(name, kind) {
      kind = kind || 'mine';
      const pool = kind === 'shared' ? this.sharedList() : this.presets.list;
      const p = pool.find(x => x.name === name);
      if (!p) return;
      const setsParams = !!(p.params && Object.keys(p.params).length);
      const before = this.undoPoint('switching to layout "' + name + '"', { filters: !!p.filters || setsParams, params: setsParams });
      this.addUndo(before);
      if (this.authoring) {
        // For an author, a shared layout becomes the workbook's own arrangement, ready to adjust and update.
        this.cfg.layout = Object.assign(defaults().layout, JSON.parse(JSON.stringify(p.layout || {})), { collapseLevels: this.cfg.layout.collapseLevels || [] });
        this.saveConfig();
      } else this.setLocal(p.layout);
      this.presets.active = name;
      this.presets.kind = kind;
      this.presets.applied = !this.authoring && kind === 'shared' ? normLayout(p.layout) : null;
      this.savePresets();
      this.collapse = p.collapse ? this.collapseFrom(p.collapse) : this.defaultCollapse();
      this.persistCollapse();
      // Layouts saved with table filters bring them back; older ones leave the current filters alone.
      if (p.filters) { this.filters = cleanFilters(p.filters); this.filterShown = null; }
      // While its parameters are being set, the layout isn't shown as edited.
      if (setsParams) this.restoring = true;
      this.refresh();
      // Then set the column parameters the layout was saved with, which also updates the dashboard's controls.
      const done = setsParams ? this.restoreParams(p.params) : null;
      this.settleUndo(before);
      if (done) return done;
    }

    snapshotEntry(name) {
      return { name, layout: cleanLayout(JSON.parse(JSON.stringify(this.currentLayout()))), params: this.captureParams(), collapse: this.collapseToJSON(), filters: cleanFilters(this.filters), savedAt: new Date().toISOString() };
    }

    savePresetAs(name) {
      name = String(name || '').trim().slice(0, 60);
      if (!name) return;
      const entry = this.snapshotEntry(name);
      if (this.authoring) {
        const list = this.sharedList().slice();
        const at = list.findIndex(x => x.name === name);
        if (at >= 0) list[at] = entry; else list.push(entry);
        this.cfg.sharedLayouts = list;
        this.presets.active = name;
        this.presets.kind = 'shared';
        this.saveConfig();
        this.refresh();
        return this.flashOk('Saved shared layout "' + name + '"');
      }
      const at = this.presets.list.findIndex(x => x.name === name);
      if (at >= 0) this.presets.list[at] = entry; else this.presets.list.push(entry);
      this.presets.active = name;
      this.presets.kind = 'mine';
      this.savePresets();
      this.refresh();
      let tipped = false;
      try { tipped = !!localStorage.getItem('tp-presets-tip'); if (!tipped) localStorage.setItem('tp-presets-tip', '1'); } catch (e) { tipped = true; }
      if (!tipped) this.note('Saved "' + name + '". Tip: layouts live in this browser only, so export a backup if you\'d like to keep them safe.', 9000);
      else this.flashOk('Saved "' + name + '"');
    }

    exportList() {
      if (this.authoring) return this.sharedList();
      if (this.presets.list.length) return this.presets.list;
      return this.local && Object.keys(this.local).length ? [{ name: 'My layout', layout: this.local, collapse: this.collapseToJSON() }] : [];
    }

    exportPresets() {
      const list = this.exportList();
      if (!list.length) return;
      const doc = { type: 'totals-table-layouts', v: 1, sheet: this.ws.name, exportedAt: new Date().toISOString(), layouts: list };
      saveBlob(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), TPExport.buildFileName('Table layouts {sheet}', { sheet: this.ws.name }, 'json'));
    }

    // Viewers import into their own layouts; authors import into the workbook's shared layouts.
    importPresets(text) {
      let doc;
      try { doc = JSON.parse(text); } catch (e) { doc = null; }
      if (!doc || doc.type !== 'totals-table-layouts' || !Array.isArray(doc.layouts)) { this.flash('That file isn\'t a table layouts file.'); return; }
      const list = this.authoring ? this.sharedList().slice() : this.presets.list;
      let n = 0;
      for (const p of doc.layouts) {
        if (!p || typeof p.name !== 'string' || !p.name.trim() || typeof p.layout !== 'object') continue;
        const entry = cleanEntry(p);
        const at = list.findIndex(x => x.name === entry.name);
        if (at >= 0) list[at] = entry; else list.push(entry);
        n++;
      }
      if (this.authoring) { this.cfg.sharedLayouts = list; this.saveConfig(); } else this.savePresets();
      this.refresh();
      this.note(n + (n === 1 ? ' layout' : ' layouts') + (this.authoring ? ' added to the shared layouts.' : ' restored.'), 4000);
    }

    openPresets(anchor, mode, confirmDelete) {
      const author = this.authoring;
      const shared = this.sharedList();
      const L = author ? shared : this.presets.list;
      const act = this.activePreset();
      const kind = this.presets.kind;
      // The layout this person can change: shared ones for authors, their own for viewers.
      const own = act && (author ? kind === 'shared' : kind === 'mine') ? act : null;
      const edited = act && this.presetEdited(act);
      const hasLocal = !author && !!(this.local && Object.keys(this.local).length);
      const btn = (a, label, extra) => `<button type="button" data-a="${a}"${extra || ''}>${esc(label)}</button>`;
      const item = (p, k) => btn('apply', (act === p && kind === k ? '✓ ' : '') + p.name, ` data-name="${esc(p.name)}" data-kind="${k}"`);
      let h = '<div class="tp-menu tp-lays" role="dialog" aria-label="' + (author ? 'Shared layouts' : 'Layouts') + '"><div class="tp-ph">' + (author ? 'Shared layouts' : 'Saved layouts') + '</div>';
      if (author) {
        h += '<div class="tp-lnote tp-lnote-top">Saved in this workbook. Everyone who opens the dashboard can choose these from Layouts, above their own.</div>';
        L.forEach(p => { h += item(p, 'shared'); });
        if (!L.length) h += '<div class="tp-lnote tp-lnote-top">None yet. Arrange the table, then save it below.</div>';
      } else {
        h += btn('pub', (!act && !hasLocal ? '✓ ' : '') + 'Published layout');
        if (shared.length) {
          h += '<div class="tp-lsec">Shared</div>';
          shared.forEach(p => { h += item(p, 'shared'); });
          if (L.length) h += '<div class="tp-lsec">Yours</div>';
        }
        L.forEach(p => { h += item(p, 'mine'); });
      }
      h += '<hr><div class="tp-lsec">Save and change</div>';
      if (mode === 'save' || mode === 'rename') {
        const val = mode === 'rename' && own ? own.name : '';
        h += `<div class="tp-lname"><input type="text" maxlength="60" value="${esc(val)}" placeholder="Layout name" aria-label="Layout name"><button type="button" data-a="${mode}-ok">${mode === 'save' ? 'Save' : 'Rename'}</button></div>`;
      } else h += btn('save', author ? 'Save current layout as shared…' : 'Save current layout as…');
      if (own) h += btn('update', 'Update "' + own.name + '" with the current view');
      if (act && edited) h += btn('undo', 'Undo changes to "' + act.name + '"');
      if (own && mode !== 'rename') h += btn('rename', 'Rename "' + own.name + '"…') + btn('delete', (confirmDelete ? 'Click again to delete "' : 'Delete "') + own.name + '"');
      h += '<hr><div class="tp-lsec">Move to another computer or browser</div>' + btn('export', author ? 'Export shared layouts' : 'Export layouts', this.exportList().length ? '' : ' disabled') +
        btn('import', author ? 'Import into shared layouts…' : 'Import layouts…') + '<input type="file" accept=".json,application/json" hidden>';
      if (!author) {
        h += '<div class="tp-lnote">' + (this.storageOk
          ? 'Your layouts are saved in this browser. Private windows, other computers, and clearing cookies and site data won\'t have them. <button type="button" class="linkish" data-a="export">Export a backup</button> anytime.'
          : 'This browser isn\'t letting the table save layouts right now, often because of a privacy setting. You can still arrange the table, and Export will keep a copy.') + '</div>';
      }
      h += '</div>';
      this.openPop(anchor, h, pop => {
        const input = pop.querySelector('.tp-lname input');
        if (input) {
          input.focus();
          input.select();
          input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pop.querySelector('.tp-lname button').click(); } });
        }
        pop.querySelector('input[type="file"]').addEventListener('change', e => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          this.closePop();
          f.text().then(t => this.importPresets(t));
        });
        pop.addEventListener('click', e => {
          const b = e.target.closest('button[data-a]');
          if (!b || b.disabled) return;
          const a = b.dataset.a;
          // The data may have refreshed while the menu was open, which reloads the saved lists.
          const L = author ? this.sharedList() : this.presets.list, act = this.activePreset(), kind = this.presets.kind;
          const own = act && (author ? kind === 'shared' : kind === 'mine') ? act : null;
          const store = () => { if (author) this.saveConfig(); else this.savePresets(); };
          if (a === 'save' || a === 'rename') return this.openPresets(anchor, a);
          if (a === 'delete' && !confirmDelete) return this.openPresets(anchor, null, true);
          if (a === 'import') return pop.querySelector('input[type="file"]').click();
          this.closePop();
          if (a === 'pub') return this.resetLocal();
          if (a === 'apply') return this.applyPreset(b.dataset.name, b.dataset.kind);
          if (a === 'save-ok') {
            const name = input.value.trim().slice(0, 60);
            if (name && L.some(x => x.name === name) && this.confirmReplace !== name) {
              this.confirmReplace = name;
              this.openPresets(anchor, 'save');
              const box = this.pop.querySelector('.tp-lname input');
              if (box) box.value = name;
              this.flash('A layout named "' + name + '" already exists. Click Save again to replace it.');
              return;
            }
            this.confirmReplace = null;
            return this.savePresetAs(input.value);
          }
          if (a === 'rename-ok') {
            const name = input.value.trim().slice(0, 60);
            if (!name || !own) return;
            if (L.some(x => x !== own && x.name === name)) return this.flash('There is already a layout named "' + name + '". Pick another name.');
            own.name = name;
            this.presets.active = name;
            store();
            return this.refresh();
          }
          if (a === 'update' && own) {
            Object.assign(own, this.snapshotEntry(own.name));
            store();
            this.refresh();
            return this.flashOk('Updated "' + own.name + '"');
          }
          if (a === 'undo' && act) return this.applyPreset(act.name, kind);
          if (a === 'delete' && own) {
            if (author) this.cfg.sharedLayouts = L.filter(x => x !== own); else this.presets.list = L.filter(x => x !== own);
            this.presets.active = null;
            store();
            return this.refresh();
          }
          if (a === 'export') return this.exportPresets();
        });
      });
    }

    flashOk(msg) {
      this.setStatus(msg, false);
      clearTimeout(this.flashT);
      this.flashT = setTimeout(() => this.setStatus(null), 1500);
    }

    // ---------- popups ----------

    openPop(anchor, html, wire) {
      // Focus goes back here when the popup closes. A popup opened from another keeps the first one's return point.
      if (this.pop.hidden) this.popReturn = document.activeElement;
      // A fresh element each time, so listeners from earlier menus can't fire again.
      const fresh = this.pop.cloneNode(false);
      this.pop.replaceWith(fresh);
      this.pop = fresh;
      this.pop.innerHTML = html;
      this.pop.hidden = false;
      const r = anchor.getBoundingClientRect();
      const pw = this.pop.offsetWidth, ph = this.pop.offsetHeight;
      this.pop.style.left = Math.max(4, Math.min(r.left, window.innerWidth - pw - 4)) + 'px';
      this.pop.style.top = Math.max(4, Math.min(r.bottom + 2, window.innerHeight - ph - 4)) + 'px';
      wire(this.pop);
      // Up and Down move between a menu's buttons; Tab still moves through everything.
      this.pop.addEventListener('keydown', e => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) || !e.target.matches('button')) return;
        const items = Array.from(this.pop.querySelectorAll('button:not([disabled])')).filter(b => b.offsetParent);
        const at = items.indexOf(e.target);
        if (at < 0) return;
        e.preventDefault();
        const to = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[to].focus();
      });
      const first = this.pop.querySelector('button,input');
      if (first && !this.pop.contains(document.activeElement)) first.focus();
    }

    closePop() {
      const wasOpen = !this.pop.hidden;
      const hadFocus = wasOpen && (this.pop.contains(document.activeElement) || document.activeElement === document.body);
      this.pop.hidden = true;
      this.pop.innerHTML = '';
      if (!hadFocus) return;
      const back = this.popReturn && this.popReturn.isConnected && this.popReturn !== document.body ? this.popReturn : this.scroller;
      // A header menu button is redrawn by most menu actions, so the table itself takes focus instead. The filter row
      // isn't redrawn by its lists and date ranges, so focus goes back to the box or button that opened one.
      (back.closest && back.closest('.tp-head') && !back.closest('.tp-frow') ? this.scroller : back).focus({ preventScroll: true });
    }

    // How the current chart column sorts, for its menu.
    chartSortWords() {
      const mx = this.store.mix;
      if (mx.trend) return mx.sortBy === 'change' ? ['by change over the range, lowest first', 'by change over the range, highest first'] : ['by the latest period, smallest first', 'by the latest period, largest first'];
      return ['by share of ' + mx.sortBy + ', lowest first', 'by share of ' + mx.sortBy + ', highest first'];
    }

    openColumnMenu(i, anchor) {
      const c = this.view.cols[i];
      const lay = this.layout;
      const edit = this.canEditLayout();
      const last = this.view.cols.length - 1;
      const words = c.chart ? this.onMix(c, () => this.chartSortWords()) : c.isNum ? ['smallest to largest', 'largest to smallest'] : (c.isDate || this.store.dates[c.key]) ? ['oldest to newest', 'newest to oldest'] : ['A to Z', 'Z to A'];
      const sorts = this.sortList();
      const inSort = sorts.some(s => s.key === c.key);
      const others = sorts.some(s => s.key !== c.key);
      const canSort = c.vkind !== 'run';
      const items = [
        canSort ? ['sort-asc', 'Sort ' + words[0]] : null, canSort ? ['sort-desc', 'Sort ' + words[1]] : null,
        canSort && others ? ['then-asc', 'Then sort ' + words[0]] : null, canSort && others ? ['then-desc', 'Then sort ' + words[1]] : null,
        inSort && sorts.length > 1 ? ['sort-remove', 'Remove from sort'] : null,
        sorts.length ? ['sort-clear', sorts.length > 1 ? 'Clear all sorting' : 'Clear sort'] : null
      ];
      // The lines under a column can be sorted by too, since they have no header of their own.
      for (const x of this.view.stk[i] || []) {
        if (x.vkind === 'run' || x.tline) continue;
        const w = x.isNum ? ['smallest to largest', 'largest to smallest'] : ['A to Z', 'Z to A'];
        items.push(['lsort-' + (x.isNum ? 'desc' : 'asc') + ':' + x.key, 'Sort by ' + x.label + ', ' + w[x.isNum ? 1 : 0]], ['lsort-' + (x.isNum ? 'asc' : 'desc') + ':' + x.key, 'Sort by ' + x.label + ', ' + w[x.isNum ? 0 : 1]]);
      }
      const gk = this.groupKeys().filter(k => this.view.cols.some(x => x.key === k));
      const gl = gk.indexOf(c.key);
      const arrange = [], calculate = [], options = [];
      if (edit) {
        if (!c.virtual && c.isNum && !c.chart) items.push(['topn', 'Show top or bottom…'], lay.topN && lay.topN.key === c.key ? ['topn-off', 'Show all rows'] : null);
        arrange.push(
          i > 0 ? ['first', 'Move to first'] : null, i > 0 ? ['left', 'Move left'] : null,
          i < last ? ['right', 'Move right'] : null, i < last ? ['last', 'Move to last'] : null,
          ['hide', 'Hide column'],
          ['freeze', 'Freeze up to here'], this.view.nFrozen ? ['unfreeze', 'Unfreeze columns'] : null,
          !c.isNum && gl < 0 && gk.length < MAX_LEVELS ? ['group', gk.length ? 'Add subtotal level ' + (gk.length + 1) : 'Subtotal by this column'] : null,
          gl >= 0 ? ['ungroup', gk.length > 1 ? 'Remove subtotal level ' + (gl + 1) : 'Remove subtotals'] : null,
          gl >= 0 ? ['collapse-all', 'Collapse all'] : null,
          gl >= 0 ? ['expand-all', 'Expand all'] : null);
        options.push(['rename', 'Rename…'], (this.authoring ? lay.labels && lay.labels[c.key] : this.local && this.local.labels && this.local.labels[c.key]) ? ['unrename', 'Reset name'] : null);
        // Viewers can hide colors and data bars they find distracting; it's saved with their layout.
        if (this.cfg.cf[c.key] && this.cfg.cf[c.key].type) {
          const off = (lay.cfOff || []).includes(c.key);
          options.push([off ? 'cf-show' : 'cf-hide', off ? 'Show colors' : 'Hide colors']);
        }
        if (this.authoring && !c.virtual) {
          const cur = this.cfg.colGroups[c.key];
          arrange.push(...this.groupNames().filter(n => n !== cur).slice(0, 8).map(n => ['g-add:' + n, 'Add to group "' + n + '"']),
            ['g-new', 'New group…'], cur ? ['g-out', 'Remove from group "' + cur + '"'] : null);
        }
        const hasPct = (lay.pct || []).includes(c.key);
        const pctLine = this.stackHostOf('__pct:' + c.key) === c.key;
        if (c.virtual) calculate.push(['calc-remove', c.vkind === 'pct' ? 'Remove % of total column' : 'Remove this column']);
        else if (c.isNum && !c.chart) {
          // Shares and running totals only make sense for columns that add up; ranks and comparisons work for any number.
          const calc = lay.calc || [];
          const has = d => calc.some(x => calcKey(x) === calcKey(d));
          const sums = c.total && c.total.type === 'sum';
          calculate.push(
            pctLine ? null : hasPct || sums ? [hasPct ? 'pct-remove' : 'pct-add', hasPct ? 'Remove % of total column' : 'Add % of total column'] : null,
            sums && gk.length && !has({ kind: 'pgrp', src: c.key }) ? ['pgrp', 'Add % of group column'] : null,
            !has({ kind: 'rank', src: c.key, dir: 'desc' }) ? ['rank-desc', 'Add rank (largest = 1)'] : null,
            !has({ kind: 'rank', src: c.key, dir: 'asc' }) ? ['rank-asc', 'Add rank (smallest = 1)'] : null,
            sums && !has({ kind: 'run', src: c.key }) ? ['run', 'Add running total'] : null,
            ['compare', 'Compare with another column…'],
            this.cfg.viewerWeights ? ['weight', 'Total as weighted average…'] : null,
            this.weightFor(c) ? ['weight-off', 'Use the normal total'] : null);
        }
      }
      calculate.push(['stats', 'Column stats…']);
      if (this.hasTotal(c) && c.total) options.push(['info', 'Total: ' + (c.total.problem && !this.authoring ? 'not available' : c.total.text + (c.total.problem ? ' (' + c.total.problem + ')' : '')), true]);
      const cfText = this.cfDescribe(c).trim();
      if (cfText) options.push(['info', cfText, true]);
      // Field and parameter names are how the dashboard is built; only authors see them.
      if (this.authoring && !c.virtual && c.label !== c.name) options.push(['info', 'Field: ' + c.name, true]);
      if (this.authoring) options.push(['format', 'Format table…']);
      const html = '<div class="tp-menu" role="menu">' + [['Sort', items], ['Arrange', arrange], ['Calculate', calculate], ['Column options', options]].map(([name, list]) => [name, list.filter(Boolean)]).filter(x => x[1].length).map(([name, list]) =>
        `<div class="tp-mgrp" role="group" aria-label="${name}"><div class="tp-msec" aria-hidden="true">${name}</div>` + list.map(it =>
          `<button type="button" role="menuitem" data-a="${esc(it[0])}"${it[2] ? ' disabled' : ''}>${esc(it[1])}</button>`).join('') + '</div>').join('') + '</div>';
      this.openPop(anchor, html, pop => pop.addEventListener('click', e => {
        const b = e.target.closest('button[data-a]');
        if (!b) return;
        this.closePop();
        if (b.dataset.a === 'stats') return this.openStats(i, anchor);
        if (b.dataset.a === 'rename') {
          // On a parameter-driven column the new name is kept for the field it shows now.
          const p = !c.virtual && this.paramFor(c);
          return this.askName(anchor, 'Column name', c.label, name => {
            const own = this.ownLayout();
            const labelWhen = Object.assign({}, own.labelWhen);
            if (p) labelWhen[c.key] = p.value; else delete labelWhen[c.key];
            this.updateLayout({ labels: Object.assign({}, own.labels, { [c.key]: name }), labelWhen });
          });
        }
        if (b.dataset.a === 'g-new') return this.askName(anchor, 'Group name (shown above this column)', '', name => this.setGroups(g => { g[c.key] = name; }));
        if (b.dataset.a === 'compare') return this.openCompare(i, anchor);
        if (b.dataset.a === 'topn') return this.openTopN(i, anchor);
        if (b.dataset.a === 'weight') return this.openWeight(i, anchor);
        this.menuAction(b.dataset.a, i, c);
      }));
    }

    // ---------- column stats ----------

    // Summary of one column over the rows passing the current filters; data rows only, never totals or subtotals.
    columnStats(c) {
      const st = this.store;
      const idx = this.view.idx;
      const n = idx.length;
      const lines = [['Rows', n === st.n ? n.toLocaleString() : n.toLocaleString() + ' of ' + st.n.toLocaleString() + ' (filtered)']];
      if (!st.complete) lines.push(['Note', 'Still loading rows, so these numbers will change']);
      const textCols = this.view.cols.filter(x => !x.isNum && x !== c).slice(0, 2);
      const rowName = i => { const s = textCols.map(x => st.fmt[x.key][i]).filter(v => v != null).join(' · '); return s ? ', ' + s : ''; };
      const count = k => k.toLocaleString();
      if (c.isNum) {
        const raw = st.raw[c.key];
        const vals = [];
        let sum = 0, lo = -1, hi = -1;
        for (const i of idx) {
          const v = raw[i];
          if (v !== v) continue;
          vals.push(v); sum += v;
          if (lo < 0 || v < raw[lo]) lo = i;
          if (hi < 0 || v > raw[hi]) hi = i;
        }
        const f = v => R.formatNumber(v, c.spec);
        lines.push(['With a value', count(vals.length)], ['Blank', count(n - vals.length)]);
        if (vals.length) {
          vals.sort((a, b) => a - b);
          const m = vals.length >> 1;
          const med = vals.length % 2 ? vals[m] : (vals[m - 1] + vals[m]) / 2;
          // A sum of ratios or averages means nothing, so Sum only shows for columns that total by summing.
          if (!c.total || c.total.type === 'sum') lines.push(['Sum', f(sum)]);
          lines.push(['Average', f(sum / vals.length)], ['Median', f(med)],
            ['Min', f(raw[lo]) + rowName(lo)], ['Max', f(raw[hi]) + rowName(hi)]);
          const t = this.view.totals[c.key];
          if (c.total && t != null) lines.push(['Table total', this.totText(c, t) + ' (' + c.total.text + ')']);
        }
      } else if (c.isDate || st.dates[c.key]) {
        const arr = c.isDate ? st.raw[c.key] : st.dates[c.key];
        const fmt = st.fmt[c.key];
        let lo = -1, hi = -1, blank = 0;
        const days = new Set();
        for (const i of idx) {
          const v = arr[i];
          if (v == null || v !== v) { blank++; continue; }
          days.add(Math.floor(v / 86400000));
          if (lo < 0 || v < arr[lo]) lo = i;
          if (hi < 0 || v > arr[hi]) hi = i;
        }
        if (lo >= 0) lines.push(['Earliest', fmt[lo]], ['Latest', fmt[hi]]);
        lines.push(['Distinct days', count(days.size)], ['Blank', count(blank)]);
      } else {
        const fmt = st.fmt[c.key];
        const counts = new Map();
        let blank = 0;
        for (const i of idx) {
          const v = fmt[i];
          if (v == null || v === '') { blank++; continue; }
          counts.set(v, (counts.get(v) || 0) + 1);
        }
        lines.push(['Distinct values', count(counts.size)], ['Blank', count(blank)]);
        // Only worth showing when some value repeats; otherwise it would list five arbitrary names.
        const top = Array.from(counts).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0])).slice(0, 5);
        top.forEach(([v, k], j) => lines.push([j ? '' : 'Most common', v + ' (' + count(k) + ' rows)']));
      }
      return lines;
    }

    openTopN(i, anchor) {
      const c = this.view.cols[i];
      const cur = this.layout.topN && this.layout.topN.key === c.key ? this.layout.topN : null;
      const btn = (dir, n) => `<button type="button" data-dir="${dir}" data-n="${n}"${cur && cur.dir === dir && cur.n === n ? ' aria-pressed="true"' : ''}>${n}</button>`;
      const html = `<div class="tp-menu tp-topn"><div class="tp-ph">Show by ${esc(c.label)}</div>` +
        `<div class="tp-tnrow"><span>Top</span>${[5, 10, 20, 50].map(n => btn('top', n)).join('')}</div>` +
        `<div class="tp-tnrow"><span>Bottom</span>${[5, 10, 20, 50].map(n => btn('bottom', n)).join('')}</div>` +
        `<div class="tp-lname"><input type="number" min="1" step="1" placeholder="Other number" aria-label="Number of rows"><button type="button" data-custom="top">Top</button><button type="button" data-custom="bottom">Bottom</button></div>` +
        `<div class="tp-lnote">The rest of the rows${this.groups ? ' in each group' : ''} are combined into an Other row. Totals still include every row.</div></div>`;
      this.openPop(anchor, html, pop => pop.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        let dir = b.dataset.dir, n = +b.dataset.n;
        if (b.dataset.custom) { dir = b.dataset.custom; n = Math.floor(+pop.querySelector('input').value); }
        if (!dir || !(n >= 1)) return;
        this.closePop();
        // Turning it on also sorts by the same column, largest (or smallest) first, so the rows read as a ranking.
        // Any other sort can be chosen afterwards.
        this.updateLayout({ topN: { key: c.key, n: Math.min(n, 100000), dir }, sort: [{ key: c.key, dir: dir === 'bottom' ? 'asc' : 'desc' }] });
      }));
    }

    openWeight(i, anchor) {
      const c = this.view.cols[i];
      const others = this.store.columns.filter(x => x.isNum && !x.virtual && !x.chart && x.key !== c.key && !this.ownHidden(x));
      if (!others.length) return this.flash('There is no other number column to weight by.');
      const cur = this.weightFor(c);
      const html = `<div class="tp-menu tp-picker tp-compare"><div class="tp-ph">Total ${esc(c.label)} as an average weighted by</div>` +
        `<select aria-label="Weight column">${others.map(x => `<option value="${esc(x.key)}"${x.key === cur ? ' selected' : ''}>${esc(this.labelFor(x))}</option>`).join('')}</select>` +
        '<p class="tp-wnote">Pick what the number is "per": a discount per dollar of sales is weighted by sales.</p>' +
        '<hr><button type="button" data-a="ok">Use this weight</button></div>';
      this.openPop(anchor, html, pop => pop.addEventListener('click', e => {
        if (!e.target.closest('button[data-a="ok"]')) return;
        const k = pop.querySelector('select').value;
        this.closePop();
        this.updateLayout({ weights: Object.assign({}, this.layout.weights, { [c.key]: k }) });
      }));
    }

    openCompare(i, anchor) {
      const c = this.view.cols[i];
      const others = this.store.columns.filter(x => x.isNum && !x.virtual && !x.chart && x.key !== c.key && !this.autoHidden(x));
      if (!others.length) return this.flash('There is no other number column to compare with.');
      const html = `<div class="tp-menu tp-picker tp-compare"><div class="tp-ph">Compare ${esc(c.label)} with</div>` +
        `<select aria-label="Column to compare with">${others.map(x => `<option value="${esc(x.key)}">${esc(this.labelFor(x))}</option>`).join('')}</select>` +
        '<label><input type="radio" name="tp-cm" value="diff" checked> Difference (this − that)</label>' +
        '<label><input type="radio" name="tp-cm" value="pdiff"> % difference ((this − that) ÷ that)</label>' +
        '<hr><button type="button" data-a="add">Add column</button></div>';
      this.openPop(anchor, html, pop => pop.addEventListener('click', e => {
        if (!e.target.closest('button[data-a="add"]')) return;
        const other = pop.querySelector('select').value;
        const kind = pop.querySelector('input[name="tp-cm"]:checked').value;
        this.closePop();
        const d = { kind, src: c.key, other };
        const calc = (this.layout.calc || []).filter(x => calcKey(x) !== calcKey(d));
        this.updateLayout({ calc: calc.concat(d) });
      }));
    }

    openStats(i, anchor) {
      const c = this.view.cols[i];
      if (!c || !this.store) return;
      const lines = this.columnStats(c);
      const html = `<div class="tp-menu tp-stats"><div class="tp-ph">${esc(c.label)}</div><table>` +
        lines.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('') +
        '</table><hr><button type="button" data-a="copy">Copy stats</button></div>';
      this.openPop(anchor, html, pop => pop.addEventListener('click', e => {
        if (!e.target.closest('button[data-a="copy"]')) return;
        this.closePop();
        this.copyToClipboard([c.label].concat(lines.map(([k, v]) => k + '\t' + v)).join('\n'));
      }));
    }

    menuAction(a, i, c) {
      const cols = this.view.cols;
      const lay = this.layout;
      const ls = /^lsort-(asc|desc):(.+)$/.exec(a);
      if (ls) return this.setSort([{ key: ls[2], dir: ls[1] }]);
      switch (a) {
        case 'sort-asc': return this.setSort([{ key: c.key, dir: 'asc' }]);
        case 'sort-desc': return this.setSort([{ key: c.key, dir: 'desc' }]);
        case 'then-asc':
        case 'then-desc': {
          const dir = a === 'then-asc' ? 'asc' : 'desc';
          const next = this.sortList().slice();
          const k = next.findIndex(s => s.key === c.key);
          if (k >= 0) next[k] = { key: c.key, dir }; else next.push({ key: c.key, dir });
          return this.setSort(next);
        }
        case 'sort-remove': return this.setSort(this.sortList().filter(s => s.key !== c.key));
        case 'sort-clear': return this.setSort(null);
        case 'first': return this.moveColumn(i, 0);
        case 'left': return this.moveColumn(i, i - 1);
        case 'right': return this.moveColumn(i, i + 1);
        case 'last': return this.moveColumn(i, cols.length - 1);
        case 'hide': return this.updateLayout({ hidden: (lay.hidden || []).concat(c.key) });
        case 'freeze': return this.updateLayout({ freeze: i + 1 });
        case 'unfreeze': return this.updateLayout({ freeze: 0 });
        case 'group': return this.updateLayout({ groupBy: this.groupKeys().filter(k => cols.some(x => x.key === k)).concat(c.key).slice(0, MAX_LEVELS) });
        case 'ungroup': { const g = this.groupKeys().filter(k => k !== c.key); return this.updateLayout({ groupBy: g.length ? g : null }); }
        // Collapse all on a level shows that level's subtotals (opening the levels above it);
        // Expand all opens that level and everything above it.
        case 'collapse-all':
        case 'expand-all': {
          const level = (this.groupCols || []).findIndex(g => g.key === c.key);
          if (level < 0) return;
          this.setLevelCollapsed(level, a === 'collapse-all');
          this.computeView();
          this.renderBody(true);
          return;
        }
        case 'unrename': {
          const labels = Object.assign({}, this.authoring ? lay.labels : (this.local && this.local.labels) || {});
          delete labels[c.key];
          const labelWhen = Object.assign({}, this.layout.labelWhen);
          delete labelWhen[c.key];
          return this.updateLayout({ labels, labelWhen });
        }
        case 'format': return this.openFormat();
        case 'cf-hide': return this.updateLayout({ cfOff: (lay.cfOff || []).concat(c.key) });
        case 'cf-show': return this.updateLayout({ cfOff: (lay.cfOff || []).filter(k => k !== c.key) });
        case 'g-out': return this.setGroups(g => { delete g[c.key]; });
        case 'rank-desc':
        case 'rank-asc':
        case 'run': {
          const d = a === 'run' ? { kind: 'run', src: c.key } : { kind: 'rank', src: c.key, dir: a === 'rank-asc' ? 'asc' : 'desc' };
          return this.updateLayout({ calc: (lay.calc || []).concat(d) });
        }
        case 'calc-remove':
          if (c.vkind === 'pct') return this.updateLayout({ pct: (lay.pct || []).filter(k => k !== c.srcKey) });
          return this.updateLayout({ calc: (lay.calc || []).filter(d => calcKey(d) !== c.key) });
        case 'topn-off': return this.updateLayout({ topN: null });
        case 'pgrp': return this.updateLayout({ calc: (lay.calc || []).concat({ kind: 'pgrp', src: c.key }) });
        case 'weight-off': { const w = Object.assign({}, lay.weights); delete w[c.key]; return this.updateLayout({ weights: w }); }
        case 'pct-add': return this.updateLayout({ pct: (lay.pct || []).concat(c.key) });
        case 'pct-remove': {
          const src = c.virtual ? c.srcKey : c.key;
          return this.updateLayout({ pct: (lay.pct || []).filter(k => k !== src) });
        }
        default:
          if (a.startsWith('g-add:')) { const n = a.slice(6); return this.setGroups(g => { g[c.key] = n; }); }
      }
    }

    // A name box inside the menu; browser pop-up prompts are often blocked inside Tableau.
    askName(anchor, title, initial, onOk) {
      const html = `<div class="tp-menu tp-ask"><div class="tp-ph">${esc(title)}</div><div class="tp-lname">` +
        `<input type="text" maxlength="80" value="${esc(initial || '')}" aria-label="${esc(title)}"><button type="button" data-a="ok">OK</button></div></div>`;
      this.openPop(anchor, html, pop => {
        const input = pop.querySelector('input');
        const done = () => { const v = input.value.trim(); this.closePop(); if (v) onOk(v); };
        input.focus();
        input.select();
        input.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); done(); }
          else if (e.key === 'Escape') { e.preventDefault(); this.closePop(); }
        });
        pop.querySelector('button[data-a="ok"]').addEventListener('click', done);
      });
    }

    openGroupMenu(start, anchor) {
      const sp = (this.view.spans || []).find(x => x.start === start);
      if (!sp || !sp.label) return;
      // Moves act on the whole group, even where the freeze line splits its header.
      const run = this.groupRun(sp.start, sp.end);
      const s = { label: sp.label, frozen: sp.frozen, start: run.start, end: run.end };
      const items = [];
      const n = this.view.cols.length;
      const okGap = g => this.dropOk(g, s.start, s.end);
      const gaps = [];
      for (let g = 0; g <= n; g++) if (okGap(g) && (g < s.start || g > s.end + 1)) gaps.push(g);
      const first = s.frozen ? 0 : this.view.nFrozen;
      const moves = {
        'mv-start': gaps.find(g => g >= first && g < s.start),
        'mv-left': gaps.filter(g => g >= first && g < s.start).pop(),
        'mv-right': gaps.find(g => g > s.end + 1),
        'mv-end': s.end < n - 1 ? n : undefined
      };
      if (this.canEditLayout()) {
        items.push(moves['mv-start'] != null ? ['mv-start', 'Move group to start'] : null, moves['mv-left'] != null ? ['mv-left', 'Move group left'] : null,
          moves['mv-right'] != null ? ['mv-right', 'Move group right'] : null, moves['mv-end'] != null ? ['mv-end', 'Move group to end'] : null, '-');
        items.push(['hide', 'Hide group headers']);
      }
      if (this.authoring) items.push('-', ['rename', 'Rename group…'], ['remove', 'Remove group "' + s.label + '"']);
      if (!items.length) items.push(['none', s.label, true]);
      const html = '<div class="tp-menu" role="menu">' + items.filter(Boolean).map(it => it === '-' ? '<hr>' :
        `<button type="button" role="menuitem" data-a="${esc(it[0])}"${it[2] ? ' disabled' : ''}>${esc(it[1])}</button>`).join('') + '</div>';
      this.openPop(anchor, html, pop => pop.addEventListener('click', e => {
        const b = e.target.closest('button[data-a]');
        if (!b) return;
        this.closePop();
        const a = b.dataset.a;
        if (a in moves) return this.moveBlock(s.start, s.end, moves[a]);
        if (a === 'hide') return this.updateLayout({ hideGroups: true });
        if (a === 'remove') return this.setGroups(g => { Object.keys(g).forEach(k => { if (g[k] === s.label) delete g[k]; }); });
        if (a === 'rename') {
          return this.askName(anchor, 'Group name', s.label, name => this.setGroups(g => { Object.keys(g).forEach(k => { if (g[k] === s.label) g[k] = name; }); }));
        }
      }));
    }

    openColumnsPicker(anchor) {
      const hidden = new Set(this.layout.hidden || []);
      const keys = this.orderedKeys();
      // Columns hidden because their parameter is set to "(none)" aren't listed for viewers at all.
      const html = '<div class="tp-menu tp-picker"><div class="tp-ph">Show and hide columns</div>' + keys.filter(k => this.authoring || !this.autoHidden(this.colDef(k))).map(k => {
        const c = this.colDef(k);
        const auto = this.autoHidden(c);
        const under = auto && this.stackHostOf(k);
        const why = this.inDetails(k) ? 'Shown in the row details' : under ? 'Shown under ' + this.labelFor(this.colDef(under)) : 'Hidden by a parameter setting';
        return `<label${auto ? ` class="muted" title="${esc(why)}"` : ''}><input type="checkbox" data-k="${esc(k)}"${!hidden.has(k) ? ' checked' : ''}${auto ? ' disabled' : ''}> ${esc(this.labelFor(c))}</label>`;
      }).join('') + (this.groupNames().length ? `<hr><label><input type="checkbox" data-g="1"${this.layout.hideGroups ? '' : ' checked'}> Show group headers</label>` : '') +
        '<hr><button type="button" data-a="all">Show all</button></div>';
      this.openPop(anchor, html, pop => {
        pop.addEventListener('change', e => {
          if (e.target.dataset.g) return this.updateLayout({ hideGroups: !e.target.checked });
          const k = e.target.dataset.k;
          if (!k) return;
          const h = new Set(this.layout.hidden || []);
          if (e.target.checked) h.delete(k); else h.add(k);
          this.updateLayout({ hidden: Array.from(h) });
        });
        pop.addEventListener('click', e => {
          if (e.target.dataset.a === 'all') { this.updateLayout({ hidden: [] }); this.closePop(); }
        });
      });
    }

    // ---------- format dialog ----------

    // focus: { tab, col } opens Format on that tab with that column's row in view.
    async openFormat(focus) {
      if (!this.store) return;
      await this.loadParams();
      const payload = JSON.stringify({
        focus: focus || null,
        config: this.cfg,
        sheet: this.ws.name,
        params: this.params.map(p => p.name),
        // With split rows, Format lists the sheet's own columns (the split field included), not the chart column.
        values: this.mixValuesForFormat(),
        splitInfo: this.splitInfoForFormat(),
        columns: (this.store.src || this.store).columns.filter(c => !c.virtual).map(c => { const p = this.paramFor(c); return { key: c.key, name: c.name, isNum: c.isNum, isDate: !!(c.isDate || this.store.dates[c.key]), dataType: c.dataType, isUrl: !!c.isUrl, shown: p ? p.value : undefined }; })
      });
      const url = new URL('format.html' + window.location.search, window.location.href).href;
      return tableau.extensions.ui.displayDialogAsync(url, payload, { width: 1100, height: 760 })
        .then(() => { this.loadConfig(); this.refresh(); })
        .catch(err => {
          // Closed with the X: anything applied before that is already saved.
          this.loadConfig();
          this.refresh();
          if (!(tableau.ErrorCodes && err.errorCode === tableau.ErrorCodes.DialogClosedByUser)) this.flash(err.message);
        });
    }

    // ---------- export ----------

    onDownloadClick(anchor) {
      const f = this.cfg.export.formats;
      if (f === 'csv') return this.download('csv');
      if (f === 'excel') return this.download('xlsx');
      this.openPop(anchor, '<div class="tp-menu"><button type="button" data-f="xlsx">Excel (.xlsx)</button><button type="button" data-f="csv">CSV (.csv)</button></div>', pop =>
        pop.addEventListener('click', e => { const b = e.target.closest('button[data-f]'); if (b) { this.closePop(); this.download(b.dataset.f); } }));
    }

    snapshot(includeTotals) {
      const { cols, disp, nFrozen } = this.view;
      const totals = Object.assign({}, this.view.totals);
      const st = this.store;
      const value = (sc, i) => {
        if (sc.slice != null) { const mx = this.mixOf(sc), v = this.mixSliceVal(mx.parts[i], sc.slice, mx); return v == null ? { kind: 'null' } : { kind: 'num', v }; }
        const c = this.colDef(sc.key);
        if (c.isNum) { const v = st.raw[c.key][i]; return v === v ? { kind: 'num', v } : { kind: 'null' }; }
        if (c.isDate) { const v = st.raw[c.key][i]; return v == null ? { kind: 'null' } : { kind: 'date', v, time: c.dataType === 'date-time' }; }
        const d = st.dates[c.key];
        if (d) { const v = d[i]; return v == null ? { kind: 'null' } : { kind: 'date', v, time: /hh/.test(c.excelFmt || '') }; }
        const f = st.fmt[c.key][i];
        const lk = this.linkFor(c);
        const url = lk && this.safeUrl(st.fmt[lk.urlKey][i]);
        // Excel gets a real hyperlink; CSV keeps the plain address in URL columns and the plain text elsewhere.
        if (url && (f != null || lk.label)) return { kind: 'link', v: lk.label || f, url, csv: f };
        return f == null ? { kind: 'null' } : { kind: 'text', v: f };
      };
      // Every row is exported whatever is collapsed on screen; outline levels and hidden flags let Excel
      // start with the same groups collapsed. With Top N, the top rows come first, then the Other row with the
      // rest grouped under it (closed unless it is open on screen).
      let rows;
      const sub = this.cfg.export.subtotals;
      // Subtotal rows go above or below their rows, as on screen.
      const below = this.subBelow();
      const pushTop = (top, level, hid) => {
        for (const i of top.shown) rows.push({ type: 'data', i, level, hidden: hid });
        const n = top.node;
        const open = this.otherOpen.has(n.key);
        const orow = { type: 'group', isOther: true, label: 'Other (' + n.rows.length.toLocaleString() + (n.rows.length === 1 ? ' row)' : ' rows)'), totals: Object.assign({ __label: n.colKey }, n.totals), rows: n.rows, collapsed: !open, level, hidden: hid };
        if (!below) rows.push(orow);
        n.rows.forEach((i, k) => rows.push(below && !k ? { type: 'data', i, level: level + 1, hidden: hid || !open, newRun: true } : { type: 'data', i, level: level + 1, hidden: hid || !open }));
        if (below) rows.push(orow);
      };
      if (this.groups) {
        rows = [];
        const walk = (list, hiddenAbove) => {
          for (const g of list) {
            const skip = this.skipGroup(g);
            const collapsed = !skip && this.isCollapsed(g);
            const grow = skip ? null : { type: 'group', label: below ? g.label + ' ' + this.totalWord() : g.label + ' subtotal', totals: Object.assign({ __label: g.colKey }, g.totals), rows: g.rows, collapsed, level: g.level, hidden: hiddenAbove };
            if (grow && !below) rows.push(grow);
            // Without subtotal rows in the file, there is no group outline to open, so nothing is hidden by it.
            const hid = sub && (hiddenAbove || collapsed);
            const lv = sub ? g.level + (skip ? 0 : 1) : 0;
            if (g.children) walk(g.children, hid);
            else if (g.top && g.top.node) pushTop(g.top, lv, hid);
            else for (const i of g.rows) rows.push(skip ? { type: 'data', i, level: lv, hidden: hid, newRun: true } : { type: 'data', i, level: lv, hidden: hid });
            if (grow && below) rows.push(grow);
          }
        };
        walk(this.groups, false);
      } else if (this.topRoot && this.topRoot.node) {
        rows = [];
        pushTop(this.topRoot, 0, false);
      } else {
        rows = this.view.idx.map(i => ({ type: 'data', i }));
      }
      // A stacked cell's extra fields go out as columns of their own, right after it, with their own formats.
      const ecols = [], at = [];
      cols.forEach((c, j) => { at.push(ecols.length); if (c.chart) { ecols.push(...this.mixSliceCols(c)); return; } ecols.push(c); for (const x of this.view.stk[j] || []) if (!x.tline) ecols.push(x); });
      // Totals and subtotals of the value columns are their rows' amounts.
      const sliceCols = ecols.filter(c => c.slice != null);
      const withSlices = (t, rows) => { for (const c of sliceCols) { const mx = this.mixOf(c); t[c.key] = this.mixSliceVal(this.mixParts(rows, mx), c.slice, mx); } return t; };
      withSlices(totals, this.view.idx);
      for (const r of rows) if (r.type === 'group' && r.rows) withSlices(r.totals, r.rows);
      at.push(ecols.length);
      const lineKeys = new Set(ecols.filter(c => !cols.includes(c)).map(c => c.key));
      return {
        sheetName: this.ws.name,
        columns: ecols.map(c => { const o = (!c.virtual && this.cfg.colFormat[c.key]) || {}; return { key: c.key, mixKey: c.mixKey, slice: c.slice, label: c.label, spec: c.spec, excelFmt: c.excelFmt, totalFmt: this.isCountCol(c) ? '#,##0' : null, hideRepeats: !c.isNum && !c.virtual && !lineKeys.has(c.key) && !!this.cfg.hideRepeats[c.key] && !this.flagsDups(c), width: c.w || 110, isNum: c.isNum, align: o.align || null, bold: !!o.bold }; }),
        style: this.cfg.style,
        rows,
        value,
        totals,
        totalsLabelKey: totals.__label,
        totalsWord: this.totalWord(),
        includeTotals: includeTotals && this.totalsShown(),
        includeSubtotals: this.cfg.export.subtotals,
        totalsLocation: this.cfg.totals.location,
        subtotalsBelow: this.subBelow(),
        frozenCols: at[nFrozen],
        groupHeaders: this.view.spans ? this.view.spans.reduce((out, s) => {
          const last = out[out.length - 1];
          const start = at[s.start], end = at[s.end + 1] - 1;
          if (last && last.label === s.label && last.end + 1 === start) last.end = end;
          else out.push({ label: s.label, start, end });
          return out;
        }, []).filter(s => s.label && s.end >= s.start) : null,
        // Stacked lines get no conditional formatting on screen, so not in the file either.
        format: (sc, v, isTotal) => lineKeys.has(sc.key) || sc.slice != null ? null : this.cellFormat(this.colDef(sc.key), v, isTotal),
        info: this.cfg.export.infoSheet ? this.downloadInfo() : null,
        barColumns: cols.filter(c => c.isNum && this.cfg.cf[c.key] && this.cfg.cf[c.key].type === 'bars' && !(this.layout.cfOff || []).includes(c.key)).map(c => ({ key: c.key, totals: !!this.cfg.cf[c.key].totals }))
      };
    }

    // What the "Download info" tab lists: the table's own filters, sort, subtotals and layout, by column header.
    downloadInfo() {
      const out = [['Sheet', this.ws.name], ['Downloaded', new Date().toLocaleString()]];
      const act = this.presets && this.activePreset();
      out.push(['Layout', act ? act.name + (this.presetEdited(act) ? ' (edited)' : '') : !this.authoring && this.local && Object.keys(this.local).length ? 'Custom layout' : 'Published layout']);
      out.push(['Rows', this.view.idx.length.toLocaleString() + ' of ' + this.store.n.toLocaleString()]);
      const filt = [];
      const how = { startswith: 'starts with', exact: 'is' }[this.cfg.filterMode] || 'contains';
      for (const c of this.view.cols) {
        const f = !c.virtual && !c.chart && this.filters[c.key];
        if (!f) continue;
        const has = x => x !== '' && x != null;
        if (c.isNum && (has(f.min) || has(f.max))) filt.push(c.label + ': ' + (has(f.min) && has(f.max) ? f.min + ' to ' + f.max : has(f.min) ? 'at least ' + f.min : 'at most ' + f.max));
        if (!c.isNum && f.text) filt.push(c.label + ' ' + how + ' "' + f.text + '"');
        const dt = this.isDateCol(c) && this.dateFilterText(f);
        if (dt) filt.push(c.label + ': ' + dt);
        if (f.keep || f.exclude) filt.push(c.label + (f.keep ? ': only ' : ': not ') + (f.keep || f.exclude).map(v => this.valueText(c, v)).join(', '));
      }
      if (this.search) filt.push('Search: "' + this.search + '"');
      const top = this.topNActive();
      if (top) filt.push((top.dir === 'bottom' ? 'Bottom ' : 'Top ') + top.n + ' by ' + this.labelFor(this.colDef(top.key)) + (this.groups ? ' in each group' : ''));
      (filt.length ? filt : ['None']).forEach((t, i) => out.push([i ? '' : 'Table filters', t]));
      const sorts = this.sortList().map(s => { const c = this.liveKeys && this.liveKeys.has(s.key) ? this.colDef(s.key) : null; return c ? this.labelFor(c) + (c.isNum ? (s.dir === 'desc' ? ', largest first' : ', smallest first') : this.isDateCol(c) ? (s.dir === 'desc' ? ', newest first' : ', oldest first') : (s.dir === 'desc' ? ', Z to A' : ', A to Z')) : null; }).filter(Boolean);
      out.push(['Sorted by', sorts.length ? sorts.join('; ') : 'Original order']);
      const groups = this.groupKeys().map(k => this.view.cols.find(x => x.key === k)).filter(Boolean).map(c => this.labelFor(c));
      if (groups.length) out.push(['Subtotals by', groups.join(', then ')]);
      out.push(['', ''], ['Note', 'Dashboard filters set in Tableau are already applied to the data and are not listed here.']);
      return out;
    }

    async download(kind) {
      if (!this.store || !this.store.complete) { this.flash('Wait for all rows to load, then download.'); return; }
      const t0 = performance.now();
      const params = {};
      this.params.forEach(p => { params[p.name] = p.value; });
      const name = TPExport.buildFileName(this.cfg.export.filename, { sheet: this.ws.name, params }, kind);
      // The progress in the toolbar already shows a download is being prepared.
      if (this.exporting) return;
      this.exporting = true;
      try {
        this.setStatus('Preparing ' + (kind === 'csv' ? 'CSV' : 'Excel') + '…');
        await new Promise(r => setTimeout(r, 0));
        let blob;
        if (kind === 'csv') {
          blob = new Blob([TPExport.buildCsv(this.snapshot(false))], { type: 'text/csv;charset=utf-8' });
        } else {
          await loadScript('lib/exceljs.min.js?v=4.4.0', () => window.ExcelJS);
          const snap = this.snapshot(this.cfg.export.excelTotals);
          snap.onProgress = f => this.setStatus('Preparing Excel… ' + Math.round(f * 100) + '%');
          const buf = await TPExport.buildXlsx(snap, window.ExcelJS);
          blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        }
        saveBlob(blob, name);
        this.flashOk('Downloaded ' + name + ' (' + ((performance.now() - t0) / 1000).toFixed(1) + 's)');
      } catch (e) {
        this.flash('Download failed: ' + ((e && e.message) || e));
      } finally {
        this.exporting = false;
      }
    }
  }

  // Saved collapsed groups: levels (subtotal columns) collapsed, plus groups opened or closed by hand.
  function cleanCollapse(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const strs = v => Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 5000) : [];
    return { levels: strs(o.levels), open: strs(o.open), closed: strs(o.closed) };
  }

  function cleanEntry(x) {
    const out = { name: String(x.name).trim().slice(0, 60), layout: cleanLayout(x.layout), params: cleanParams(x.params), savedAt: typeof x.savedAt === 'string' ? x.savedAt : new Date().toISOString() };
    const c = cleanCollapse(x.collapse);
    if (c) out.collapse = c;
    if (x.filters && typeof x.filters === 'object') out.filters = cleanFilters(x.filters);
    return out;
  }

  // A date's level, from the name Tableau gives it (TMN(Order Date) is a month), used only when every value fits it:
  // weeks all start on the same weekday, months on the 1st, quarters and years in step with the first one (so fiscal
  // years work). Calculations, exact dates and anything that doesn't fit return null, and dates then match exactly.
  const DATE_LEVELS = { TWK: 'week', WK: 'week', WEEK: 'week', TMN: 'month', MN: 'month', MONTH: 'month', MY: 'month', TQR: 'quarter', QR: 'quarter', QUARTER: 'quarter', TYR: 'year', YR: 'year', YEAR: 'year' };
  // An author can also set the level (for a calculation such as DATETRUNC('week', [Order Date])) or turn it off; a
  // set level is still used only when every value fits it.
  const LEVEL_NAMES = ['exact', 'week', 'month', 'quarter', 'year'];
  function datePeriod(name, values, set) {
    const m = /^([A-Z]+)\(/i.exec(String(name || ''));
    const unit = set === 'exact' ? null : LEVEL_NAMES.includes(set) ? set : m && DATE_LEVELS[m[1].toUpperCase()];
    if (!unit || !values) return null;
    let first = null;
    for (const t of values) {
      if (t == null) continue;
      const d = new Date(t);
      if (t % DAY !== 0) return null;
      if (first == null) first = d;
      if (unit === 'week') { if (d.getUTCDay() !== first.getUTCDay()) return null; continue; }
      if (d.getUTCDate() !== 1) return null;
      if (unit === 'quarter' && (d.getUTCMonth() - first.getUTCMonth()) % 3 !== 0) return null;
      if (unit === 'year' && d.getUTCMonth() !== first.getUTCMonth()) return null;
    }
    if (first == null) return null;
    const months = { month: 1, quarter: 3, year: 12 }[unit];
    return { unit, end: unit === 'week' ? t => t + 7 * DAY : t => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1); } };
  }

  // Table filters saved with a layout: text, min and max, value lists and date ranges, nothing else.
  function cleanFilters(o) {
    const out = {};
    if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
    const str = v => typeof v === 'string' ? v.slice(0, 200) : typeof v === 'number' && isFinite(v) ? String(v) : null;
    const day = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
    const vals = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' || (typeof x === 'number' && isFinite(x))).slice(0, 5000) : null;
    for (const k of Object.keys(o).slice(0, 500)) {
      const f = o[k];
      if (k === '__proto__' || !f || typeof f !== 'object' || Array.isArray(f)) continue;
      const g = {};
      for (const n of ['text', 'min', 'max']) { const v = str(f[n]); if (v) g[n] = v; }
      for (const n of ['from', 'to']) { const v = day(f[n]); if (v) g[n] = v; }
      if (Object.prototype.hasOwnProperty.call(DATE_PRESETS, f.preset)) g.preset = f.preset;
      for (const n of ['keep', 'exclude']) { const v = vals(f[n]); if (v) g[n] = v; }
      if (Object.keys(g).length) out[k] = g;
    }
    return out;
  }

  // Saved parameter values: plain strings, numbers and true/false only.
  function cleanParams(o) {
    const out = {};
    if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
    for (const k of Object.keys(o)) { const v = o[k]; if (['string', 'number', 'boolean'].includes(typeof v)) out[k] = v; }
    return out;
  }

  // Layout settings compared without empty values, so "no sort" and a cleared sort count as the same.
  function normLayout(l) {
    const o = {};
    for (const k of Object.keys(l || {}).sort()) {
      const v = l[k];
      if (v == null || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) continue;
      o[k] = v;
    }
    return JSON.stringify(o);
  }

  function fieldOverlap(a, b) {
    const s = new Set(a);
    const shared = b.filter(k => s.has(k)).length;
    return shared / Math.max(a.length, b.length, 1);
  }

  // Keeps only well-formed layout settings, so a damaged or hand-edited layout can't break the table.
  function cleanLayout(l) {
    if (!l || typeof l !== 'object' || Array.isArray(l)) return {};
    const out = {};
    const strs = v => Array.isArray(v) ? v.filter(x => typeof x === 'string') : null;
    const map = (v, ok) => {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
      const o = {};
      for (const k of Object.keys(v)) if (ok(v[k])) o[k] = v[k];
      return o;
    };
    for (const k of ['order', 'hidden', 'pct', 'cfOff']) if (k in l) { const v = strs(l[k]); if (v) out[k] = v; }
    if ('widths' in l) { const v = map(l.widths, x => typeof x === 'number' && isFinite(x) && x > 0 && x < 5000); if (v) out.widths = v; }
    if ('labels' in l) { const v = map(l.labels, x => typeof x === 'string'); if (v) out.labels = v; }
    if ('labelWhen' in l) { const v = map(l.labelWhen, x => typeof x === 'string'); if (v) out.labelWhen = v; }
    if ('weights' in l) { const v = map(l.weights, x => typeof x === 'string'); if (v) out.weights = v; }
    if (l.freeze === 'auto') out.freeze = 'auto';
    else if (typeof l.freeze === 'number' && isFinite(l.freeze) && l.freeze >= 0) out.freeze = Math.floor(l.freeze);
    const okSort = x => x && typeof x.key === 'string' && (x.dir === 'asc' || x.dir === 'desc');
    if ('sort' in l) {
      if (l.sort === null) out.sort = null;
      else if (Array.isArray(l.sort)) out.sort = l.sort.filter(okSort).map(x => ({ key: x.key, dir: x.dir }));
      else if (okSort(l.sort)) out.sort = [{ key: l.sort.key, dir: l.sort.dir }];
    }
    if ('groupBy' in l) {
      if (l.groupBy === null) out.groupBy = null;
      else if (typeof l.groupBy === 'string') out.groupBy = [l.groupBy];
      else { const v = strs(l.groupBy); if (v) out.groupBy = v.slice(0, MAX_LEVELS); }
    }
    if (Array.isArray(l.calc)) {
      out.calc = l.calc.filter(d => d && typeof d.src === 'string' && (
        (d.kind === 'rank' && (d.dir === undefined || d.dir === 'asc' || d.dir === 'desc')) || d.kind === 'run' || d.kind === 'pgrp' ||
        ((d.kind === 'diff' || d.kind === 'pdiff') && typeof d.other === 'string')
      )).map(d => { const o = { kind: d.kind, src: d.src }; if (d.dir) o.dir = d.dir; if (d.other) o.other = d.other; return o; });
    }
    if ('hideGroups' in l) out.hideGroups = !!l.hideGroups;
    if (l.topN === null) out.topN = null;
    else if (l.topN && typeof l.topN.key === 'string' && (l.topN.dir === 'top' || l.topN.dir === 'bottom') && Number.isInteger(l.topN.n) && l.topN.n > 0) {
      out.topN = { key: l.topN.key, n: Math.min(l.topN.n, 100000), dir: l.topN.dir };
    }
    return out;
  }

  function hashStr(t) {
    let h = 0;
    for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function loadScript(src, ready) {
    if (ready()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Could not load ' + src));
      document.head.appendChild(s);
    });
  }

  function saveBlob(blob, name) {
    // __tpCapture and __tpApp are hooks for the local test harness (src/boot.js); Tableau never sets them.
    if (window.__tpCapture) { window.__tpCapture(blob, name); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  const ICONS = {
    undo: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M5.5 2.5 2.5 5.5l3 3M2.5 5.5H9a4 4 0 0 1 0 8H5.5"/></svg>',
    dl: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M8 1a.75.75 0 0 1 .75.75v6.69l2.22-2.22a.75.75 0 1 1 1.06 1.06l-3.5 3.5a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 1 1 1.06-1.06l2.22 2.22V1.75A.75.75 0 0 1 8 1ZM2.75 12a.75.75 0 0 1 .75.75v.75h9v-.75a.75.75 0 0 1 1.5 0v1.5a.75.75 0 0 1-.75.75H2.75a.75.75 0 0 1-.75-.75v-1.5a.75.75 0 0 1 .75-.75Z"/></svg>',
    lay: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M4 1.5h8A1.5 1.5 0 0 1 13.5 3v11.2a.6.6 0 0 1-.95.49L8 11.5l-4.55 3.19a.6.6 0 0 1-.95-.49V3A1.5 1.5 0 0 1 4 1.5Zm0 1.5v9.9l3.57-2.5a.75.75 0 0 1 .86 0L12 12.9V3Z"/></svg>',
    cols: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M1.75 2h12.5a.75.75 0 0 1 .75.75v10.5a.75.75 0 0 1-.75.75H1.75a.75.75 0 0 1-.75-.75V2.75A.75.75 0 0 1 1.75 2Zm.75 1.5v9h3v-9Zm4.5 0v9h2v-9Zm3.5 0v9h3v-9Z"/></svg>',
    gear: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM7 1h2l.4 1.9 1.3.6 1.7-1 1.4 1.4-1 1.7.6 1.3L15 7v2l-1.9.4-.6 1.3 1 1.7-1.4 1.4-1.7-1-1.3.6L9 15H7l-.4-1.9-1.3-.6-1.7 1-1.4-1.4 1-1.7-.6-1.3L1 9V7l1.9-.4.6-1.3-1-1.7 1.4-1.4 1.7 1 1.3-.6Z"/></svg>',
    info: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1Zm0 1.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM8.75 7v4.25h-1.5V7ZM8 4.25a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8Z"/></svg>'
  };

  window.TPDefaults = defaults;
  window.TPMergeConfig = mergeConfig;
  window.TPCleanFilters = cleanFilters;
  window.TPDatePeriod = datePeriod;
  window.TPRowPx = { rowPx, linesFit };
  if (document.getElementById('tp-root')) {
    const app = new TableApp(document.getElementById('tp-root'));
    window.__tpApp = app;
    app.start().catch(e => app.setStatus('Could not start: ' + ((e && e.message) || e), true));
  }
})();
