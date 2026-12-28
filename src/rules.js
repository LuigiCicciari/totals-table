(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TPRules = factory();
})(this, function () {
  'use strict';

  const TOTAL_TYPES = ['auto', 'sum', 'avg', 'min', 'max', 'median', 'count', 'countd', 'ratio', 'none'];
  // Counts can total text columns too ("87 customers"); they are whole numbers whatever the column's format.
  const COUNT_TYPES = ['count', 'countd'];
  function isCountTotal(t) { return !!t && COUNT_TYPES.includes(t.type); }

  // "AGG(Profit Ratio)" -> "Profit Ratio"; plain names pass through. Only Tableau's own aggregation and date
  // prefixes are removed, so a field named "Profit(Adj)" keeps its name.
  const AGG_PREFIX = /^(AGG|SUM|AVG|MIN|MAX|MEDIAN|COUNT|COUNTD|CNT|CNTD|ATTR|STDEV|STDEVP|VAR|VARP|PCT\d*|YEAR|QUARTER|MONTH|WEEK|DAY|WEEKDAY|HOUR|MINUTE|SECOND|MDY|MY|YR|QR|MN|DY|WK|TYR|TQR|TMN|TWK|TDY|USR|NONE)\((.*)\)$/i;
  function normName(fieldName) {
    const s = String(fieldName == null ? '' : fieldName).trim();
    const m = s.match(AGG_PREFIX);
    return (m ? m[2] : s).trim();
  }

  function eq(a, b) { return String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); }

  function nameVariants(n) {
    const s = String(n).trim();
    const out = [s, s + 's', s + 'es'];
    if (/ies$/i.test(s)) out.push(s.slice(0, -3) + 'y');
    if (/y$/i.test(s)) out.push(s.slice(0, -1) + 'ies');
    if (/es$/i.test(s)) out.push(s.slice(0, -2));
    if (/s$/i.test(s)) out.push(s.slice(0, -1));
    return out;
  }

  // Finds a column by display name, tolerating singular/plural differences.
  function findColumn(wanted, columns) {
    if (!wanted) return null;
    const exact = columns.find(c => eq(c.name, wanted) || eq(c.key, wanted));
    if (exact) return exact;
    for (const v of nameVariants(wanted)) {
      const hit = columns.find(c => eq(c.name, v));
      if (hit) return hit;
    }
    return null;
  }

  // The parameter a column's header follows: one with the same name first, otherwise one named like the column with
  // a dotted prefix ("east.Column 1" for "Column 1"). When several prefixes fit, the prefix the author chose for
  // another column wins (picked is a list of [column name, parameter name]); otherwise nothing is guessed.
  function matchParam(name, params, picked) {
    const lo = s => String(s).toLowerCase();
    const n = lo(name);
    const exact = params.find(p => lo(p) === n);
    if (exact) return exact;
    const prefixOf = (p, col) => { const a = lo(p), c = lo(col); return a.length > c.length + 1 && a.endsWith(c) && a[a.length - c.length - 1] === '.' ? a.slice(0, a.length - c.length) : null; };
    // A prefix only counts when it marks a set: at least two parameters share it, so "Target.Sales" alone isn't one.
    const fits = params.filter(p => { const pre = prefixOf(p, name); return pre !== null && params.filter(q => lo(q).startsWith(pre)).length > 1; });
    const chosen = new Set((picked || []).map(([col, p]) => p && prefixOf(p, col)).filter(Boolean));
    const hits = chosen.size ? fits.filter(p => chosen.has(prefixOf(p, name))) : fits;
    return hits.length === 1 ? hits[0] : null;
  }

  const FORMAT_KEYS = {
    dec: v => Number.isInteger(v) && v >= 0 && v <= 20,
    units: v => ['none', 'K', 'M', 'B', 'auto'].includes(v),
    kind: v => ['number', 'currency', 'percent'].includes(v),
    neg: v => ['minus', 'parens', 'red', 'redparens'].includes(v)
  };
  function badFormat(f) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return true;
    return Object.keys(f).some(k => !FORMAT_KEYS[k] || !FORMAT_KEYS[k](f[k]));
  }

  function validateRules(obj) {
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.rules)) throw new Error('Rules file must be JSON with a "rules" list.');
    obj.rules.forEach((r, i) => {
      const w = r && r.when;
      if (!w || !(w.equals || w.startsWith || w.endsWith || w.contains)) throw new Error('Rule ' + (i + 1) + ' needs "when" with equals, startsWith, endsWith or contains.');
      const t = r.total;
      if (!t || !TOTAL_TYPES.includes(t.type) || t.type === 'auto') throw new Error('Rule ' + (i + 1) + ' has an invalid total type.');
      if (t.type === 'ratio' && (!t.numerator || !t.denominator)) throw new Error('Rule ' + (i + 1) + ' is a ratio but is missing numerator or denominator.');
      if (t.type === 'ratio' && (typeof t.numerator !== 'string' || typeof t.denominator !== 'string')) throw new Error('Rule ' + (i + 1) + ' needs the numerator and denominator as text.');
      if (t.multiplier != null && !(Number(t.multiplier) > 0 && isFinite(Number(t.multiplier)))) throw new Error('Rule ' + (i + 1) + ' has a multiplier that is not a positive number.');
      if (['equals', 'startsWith', 'endsWith', 'contains'].some(k => w[k] != null && typeof w[k] !== 'string')) throw new Error('Rule ' + (i + 1) + ' needs its "when" value as text.');
      if (r.format != null && badFormat(r.format)) throw new Error('Rule ' + (i + 1) + ' has a format that is not understood. Use dec (0 to 20), units (none, K, M, B, auto), kind (number, currency, percent) or neg (minus, parens, red, redparens).');
    });
    const d = obj.default;
    if (d != null && (typeof d !== 'object' || !['sum', 'avg', 'min', 'max', 'median', 'count', 'countd', 'none'].includes(d.type))) throw new Error('"default" must have a type of sum, avg, min, max, median, count, countd or none.');
    return obj;
  }

  function matchRule(name, rule) {
    const w = rule.when;
    const n = String(name).trim();
    const lower = n.toLowerCase();
    if (w.equals != null) return eq(n, w.equals) ? '' : null;
    if (w.startsWith != null) {
      const p = String(w.startsWith).toLowerCase();
      return lower.startsWith(p) && n.length > p.length ? n.slice(p.length).trim() : null;
    }
    if (w.endsWith != null) {
      const p = String(w.endsWith).toLowerCase();
      return lower.endsWith(p) ? n.slice(0, n.length - p.length).trim() : null;
    }
    if (w.contains != null) return lower.indexOf(String(w.contains).toLowerCase()) >= 0 ? '' : null;
    return null;
  }

  // The rule a column follows. A column whose header shows a parameter's value (col.shown) matches rules on that
  // value first, then on its field name.
  function findRule(col, rules) {
    const names = col.shown && !eq(col.shown, col.name) ? [col.shown, col.name] : [col.name];
    for (const n of names) {
      for (let i = 0; i < rules.length; i++) {
        const rest = matchRule(n, rules[i]);
        if (rest !== null) return { i, rest, rule: rules[i] };
      }
    }
    return null;
  }

  // The number format from the rule a column follows, if that rule has one.
  function ruleFormat(col, rulesDoc) {
    if (!col.isNum) return null;
    const hit = findRule(col, (rulesDoc && rulesDoc.rules) || []);
    return hit && hit.rule.format && !badFormat(hit.rule.format) ? hit.rule.format : null;
  }

  // Tableau doesn't publish a size limit for extension settings, so very large settings get a warning.
  const SETTINGS_WARN_BYTES = 1000000;
  function settingsSizeNote(json) {
    const bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(json).length : String(json).length;
    if (bytes < SETTINGS_WARN_BYTES) return '';
    return 'This table\'s settings are ' + (bytes / 1e6).toFixed(1) + ' MB, which may be too large for Tableau to save. Delete shared layouts you no longer need.';
  }

  function fill(template, rest) {
    return String(template).replace(/\{rest\}/gi, rest || '').replace(/\s+/g, ' ').trim();
  }

  // With safe defaults, only aggregations whose displayed values add up get a total without a rule: sums and counts
  // add, minimums and maximums carry. Anything else (averages, AGG calculations, distinct counts, medians, or a
  // field with no recognized prefix) stays blank until the author chooses, rather than showing a plausible wrong number.
  function safeDefault(col) {
    const m = /^([A-Z]+)\(/i.exec(String(col.key || ''));
    const p = m ? m[1].toUpperCase() : '';
    if (p === 'SUM' || p === 'COUNT' || p === 'CNT') return { type: 'sum' };
    if (p === 'MIN') return { type: 'min' };
    if (p === 'MAX') return { type: 'max' };
    return null;
  }

  // Works out how one column totals: per-column override first, then the first matching rule, then the default.
  // policy 'safe' (tables from 1.8.1 on) leaves unknown totals blank; anything else keeps the old default of Sum.
  function resolveTotal(col, columns, rulesDoc, override, policy) {
    if (!col.isNum) {
      if (override && COUNT_TYPES.includes(override.type)) return { type: override.type, source: 'override' };
      const hit = findRule(col, (rulesDoc && rulesDoc.rules) || []);
      if (hit && COUNT_TYPES.includes(hit.rule.total.type)) return { type: hit.rule.total.type, source: 'rule', label: 'Rule ' + (hit.i + 1) };
      return { type: 'none', source: 'text' };
    }
    // Ratio parts named in a rule only match number columns. Columns picked in Format are used exactly as picked,
    // since two columns can share a name (SUM(Sales) and AVG(Sales) both show as Sales).
    const nums = columns.filter(c => c.isNum);
    // When a rule's name fits several number columns, only the single SUM among them is used; otherwise nothing is guessed.
    const byName = w => {
      const exact = w && nums.find(x => eq(x.key, w));
      if (exact) return { c: exact };
      if (!w) return { c: null };
      // Exact names first, then a column whose header shows that name through a parameter (only if just one does),
      // then singular/plural variants.
      let c = nums.find(x => eq(x.name, w));
      if (!c) {
        const shown = nums.filter(x => x.shown && eq(x.shown, w));
        if (shown.length > 1) return { c: null, unclear: w };
        if (shown.length) return { c: shown[0] };
        c = findColumn(w, nums);
      }
      if (!c) return { c };
      const same = nums.filter(x => eq(x.name, c.name));
      if (same.length < 2) return { c };
      const sums = same.filter(x => /^SUM\(/i.test(x.key));
      return sums.length === 1 ? { c: sums[0], chose: c.name } : { c: null, unclear: c.name };
    };
    const fromSpec = (t, source, label, picked) => {
      if (t.type !== 'ratio') return { type: t.type, source, label };
      const n = picked ? { c: picked.num } : byName(t.numerator);
      const d = picked ? { c: picked.den } : byName(t.denominator);
      const num = n.c, den = d.c;
      const out = { type: 'ratio', source, label, numKey: num && num.key, denKey: den && den.key, multiplier: safeMultiplier(t.multiplier), numerator: t.numerator, denominator: t.denominator };
      const unclear = n.unclear || d.unclear;
      if (unclear) out.problem = 'More than one number column is named "' + unclear + '". Choose this total\'s fields in Format';
      else if (!t.numerator || !t.denominator) out.problem = 'Choose both fields for this ratio';
      else if (!num || !den) out.problem = 'Needs ' + (!num ? '"' + t.numerator + '"' : '') + (!num && !den ? ' and ' : '') + (!den ? '"' + t.denominator + '"' : '') + ' on the Detail shelf';
      const chose = [n.chose && num, d.chose && den].filter(Boolean);
      if (!unclear && chose.length) out.note = chose.map(c => 'More than one number column is named "' + c.name + '", so ' + c.key + ' is used.').join(' ') + ' To choose another, set this total in Format.';
      return out;
    };
    if (override && override.type && override.type !== 'auto') {
      if (override.type === 'ratio') {
        const num = nums.find(c => c.key === override.numKey) || null;
        const den = nums.find(c => c.key === override.denKey) || null;
        return fromSpec({ type: 'ratio', numerator: num ? num.name : override.numKey || '', denominator: den ? den.name : override.denKey || '', multiplier: override.multiplier }, 'override', undefined, { num, den });
      }
      return { type: override.type, source: 'override' };
    }
    const rules = (rulesDoc && rulesDoc.rules) || [];
    const hit = findRule(col, rules);
    if (hit) {
      const t = hit.rule.total;
      const spec = t.type === 'ratio'
        ? { type: 'ratio', numerator: fill(t.numerator, hit.rest), denominator: fill(t.denominator, hit.rest), multiplier: t.multiplier }
        : t;
      return fromSpec(spec, 'rule', 'Rule ' + (hit.i + 1));
    }
    if (rulesDoc && rulesDoc.default && TOTAL_TYPES.includes(rulesDoc.default.type)) return fromSpec(rulesDoc.default, 'default');
    if (policy !== 'safe') return fromSpec({ type: 'sum' }, 'default');
    const safe = safeDefault(col);
    return safe ? fromSpec(safe, 'default') : { type: 'none', source: 'default', unset: true };
  }

  // Why a column totals the way it does, in words an author knows.
  function whyTotal(t, rulesDoc) {
    if (t.source === 'override') return 'set for this column';
    const n = t.source === 'rule' ? Number(String(t.label).replace(/\D/g, '')) : 0;
    const w = n && rulesDoc && rulesDoc.rules && rulesDoc.rules[n - 1] ? rulesDoc.rules[n - 1].when : null;
    if (!w) return 'automatic';
    const k = ['equals', 'startsWith', 'endsWith', 'contains'].find(x => w[x] != null);
    return 'set by your rule for' + { equals: '', startsWith: ' names starting with', endsWith: ' names ending with', contains: ' names containing' }[k] + ' "' + String(w[k]).trim() + '"';
  }

  function describeTotal(t, columns) {
    const nameOf = k => { const c = columns.find(x => x.key === k); return c ? c.name : k; };
    if (t.unset) return 'Not set';
    switch (t.type) {
      case 'sum': return 'Sum';
      case 'avg': return 'Average';
      case 'min': return 'Minimum';
      case 'max': return 'Maximum';
      case 'median': return 'Median';
      case 'count': return 'Count';
      case 'countd': return 'Distinct count';
      case 'none': return 'No total';
      case 'wavg': return 'Average weighted by ' + nameOf(t.weightKey);
      case 'ratio': {
        const a = t.numKey ? nameOf(t.numKey) : t.numerator, b = t.denKey ? nameOf(t.denKey) : t.denominator;
        if (!a && !b) return 'Ratio';
        const base = (a || '…') + ' ÷ ' + (b || '…');
        return base + (t.multiplier && t.multiplier !== 1 ? ' × ' + t.multiplier : '');
      }
      default: return '';
    }
  }

  // raw(key) returns the column's numeric array (NaN for nulls); idx is the list of row indices to total.
  // text(key), when given, returns the shown values, which counts use for text columns.
  function computeTotal(t, colKey, idx, raw, text) {
    if (!t || t.type === 'none') return null;
    if (COUNT_TYPES.includes(t.type)) {
      const shown = text ? text(colKey) : null;
      const v = raw(colKey);
      const isNum = !shown;
      const has = isNum ? i => typeof v[i] === 'number' && v[i] === v[i] : i => shown[i] != null && shown[i] !== '';
      if (t.type === 'count') { let n = 0; for (let k = 0; k < idx.length; k++) if (has(idx[k])) n++; return n; }
      const seen = new Set();
      for (let k = 0; k < idx.length; k++) { const i = idx[k]; if (has(i)) seen.add(isNum ? v[i] : shown[i]); }
      return seen.size;
    }
    if (t.type === 'median') {
      const v = raw(colKey);
      const vals = [];
      for (let k = 0; k < idx.length; k++) { const x = v[idx[k]]; if (x === x) vals.push(x); }
      if (!vals.length) return null;
      vals.sort((a, b) => a - b);
      const m = vals.length >> 1;
      return vals.length % 2 ? vals[m] : (vals[m - 1] + vals[m]) / 2;
    }
    if (t.type === 'ratio') {
      if (!t.numKey || !t.denKey) return null;
      const a = raw(t.numKey), b = raw(t.denKey);
      let sa = 0, sb = 0;
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k];
        const x = a[i], y = b[i];
        if (x === x) sa += x;
        if (y === y) sb += y;
      }
      if (!sb) return null;
      return (sa / sb) * (t.multiplier || 1);
    }
    // Weighted average: rows missing either value are left out; weights that add up to zero or less give no total.
    if (t.type === 'wavg') {
      const v = raw(colKey), w = raw(t.weightKey);
      let sw = 0, swx = 0;
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k];
        const x = v[i], y = w[i];
        if (x !== x || y !== y) continue;
        sw += y; swx += x * y;
      }
      return sw > 0 ? swx / sw : null;
    }
    const v = raw(colKey);
    let s = 0, n = 0, mn = Infinity, mx = -Infinity;
    for (let k = 0; k < idx.length; k++) {
      const x = v[idx[k]];
      if (x !== x) continue;
      s += x; n++;
      if (x < mn) mn = x;
      if (x > mx) mx = x;
    }
    if (!n) return null;
    switch (t.type) {
      case 'sum': return s;
      case 'avg': return s / n;
      case 'min': return mn;
      case 'max': return mx;
      default: return null;
    }
  }

  // ---- number formats ----

  const NUM_RE = /^(\()?\s*(-)?\s*([$€£¥])?\s*(-)?\s*(\d{1,3}(?:,\d{3})+|\d+)?(?:\.(\d+))?\s*([KMB])?\s*(%)?\s*(\))?$/;
  const SCALE = { K: 1e3, M: 1e6, B: 1e9 };
  // Separators and currency placement, set only for formats that aren't US style.
  const LOCALE_KEYS = ['dsep', 'gsep', 'curPost', 'curSp', 'pctSp'];
  // A ratio multiplier must be a positive, finite number; anything else means 1.
  function safeMultiplier(m) { const n = Number(m); return n > 0 && isFinite(n) ? n : 1; }

  function localeOf(spec) { const o = {}; if (spec) for (const k of LOCALE_KEYS) if (spec[k] !== undefined) o[k] = spec[k]; return o; }

  // US-style values ("$1,234.56") are read first. Others ("1.234,56 €", "12,5 %", "1 234,56", "CHF 1'234.50") are read
  // with their own separators and currency position; when "1.234" could be either, the raw number decides.
  function parseFormatted(fv, raw) {
    const us = parseUS(fv);
    if (us && (raw === undefined || closeEnough(us.value, raw, us.spec))) return us;
    const alt = parseIntl(fv, raw);
    return alt || us;
  }

  const SEP = ".,'\u00A0\u202F ";
  const SPACE = /^[ \u00A0\u202F]$/;
  function parseIntl(fv, raw) {
    if (typeof fv !== 'string') return null;
    let s = fv.trim().replace(/\u2212/g, '-');
    if (!s) return null;
    let paren = false, neg = false, pct = false, pctSp = '', cur = '', curPost = false, curSp = '', scale = '';
    if (/^\(.*\)$/.test(s)) { paren = true; s = s.slice(1, -1).trim(); }
    const strip = () => { let m; if ((m = s.match(/^-\s*/)) || (m = s.match(/\s*-$/))) { neg = true; s = m.index ? s.slice(0, m.index) : s.slice(m[0].length); return true; } return false; };
    strip();
    let m = s.match(/([ \u00A0\u202F]?)%$/);
    if (m) { pct = true; pctSp = m[1]; s = s.slice(0, m.index); }
    m = s.match(/^([^\d\s.,'\u00A0\u202F%()-]+)([ \u00A0\u202F]?)/);
    if (m) { cur = m[1]; curSp = m[2]; s = s.slice(m[0].length); }
    else {
      m = s.match(/([ \u00A0\u202F]?)([^\d\s.,'\u00A0\u202F%()-]+)$/);
      if (m && !m[1] && SCALE[m[2]]) { scale = m[2]; s = s.slice(0, m.index); }
      else if (m) { cur = m[2]; curSp = m[1]; curPost = true; s = s.slice(0, m.index); }
    }
    strip();
    if (!scale) { m = s.match(/([KMB])$/); if (m) { scale = m[1]; s = s.slice(0, -1); } }
    if (!/^\d[\d.,'\u00A0\u202F ]*$/.test(s) || !/\d$/.test(s)) return null;
    const seps = s.replace(/\d/g, '');
    const kinds = Array.from(new Set(seps));
    const build = (dsep, gsep) => {
      const parts = dsep ? s.split(dsep) : [s];
      if (parts.length > 2) return null;
      const intPart = parts[0], frac = parts[1] || '';
      if (gsep) {
        const groups = intPart.split(gsep);
        if (groups.some((g, k) => !/^\d+$/.test(g) || (k > 0 && g.length !== 3) || (k === 0 && g.length > 3))) return null;
      } else if (!/^\d+$/.test(intPart)) return null;
      if (frac && !/^\d+$/.test(frac)) return null;
      let v = Number(intPart.split(gsep || '\u0000').join('') + (frac ? '.' + frac : ''));
      if (scale) v *= SCALE[scale];
      if (pct) v /= 100;
      if (neg || paren) v = -v;
      return { value: v, spec: { cur, pct, dec: frac.length, group: !!gsep, scale, neg: paren ? 'paren' : 'minus', dsep: dsep || '', gsep: gsep || '', curPost, curSp, pctSp } };
    };
    let cands;
    if (!kinds.length) cands = [build('', '')];
    else if (kinds.length === 2) cands = [build(seps[seps.length - 1], kinds.find(k => k !== seps[seps.length - 1]))];
    else if (kinds.length === 1) {
      const c = kinds[0];
      const once = seps.length === 1, after = s.length - s.lastIndexOf(c) - 1;
      if (SPACE.test(c) || c === "'" || !once) cands = [build('', c)];
      else if (after !== 3) cands = [build(c, '')];
      else cands = [build('', c), build(c, '')];
    } else return null;
    cands = cands.filter(Boolean);
    if (!cands.length) return null;
    const hit = raw === undefined ? null : cands.find(p => closeEnough(p.value, raw, p.spec));
    return hit || (raw === undefined ? cands[0] : null);
  }

  function parseUS(fv) {
    if (typeof fv !== 'string') return null;
    const s = fv.trim();
    if (!s) return null;
    const m = s.match(NUM_RE);
    if (!m || (m[5] == null && m[6] == null)) return null;
    if (!!m[1] !== !!m[9]) return null;
    const intPart = (m[5] || '0').replace(/,/g, '');
    let v = Number(intPart + (m[6] ? '.' + m[6] : ''));
    const neg = !!(m[1] || m[2] || m[4]);
    if (m[7]) v *= SCALE[m[7]];
    if (m[8]) v /= 100;
    if (neg) v = -v;
    return {
      value: v,
      spec: { cur: m[3] || '', pct: !!m[8], dec: m[6] ? m[6].length : 0, group: !!(m[5] && m[5].indexOf(',') >= 0), scale: m[7] || '', neg: m[1] ? 'paren' : 'minus' }
    };
  }

  function closeEnough(a, b, spec) {
    if (!isFinite(a) || !isFinite(b)) return false;
    let unit = Math.pow(10, -spec.dec);
    if (spec.pct) unit /= 100;
    if (spec.scale) unit *= SCALE[spec.scale];
    return Math.abs(a - b) <= unit * 0.51 + 1e-9 * Math.max(1, Math.abs(b));
  }

  // Infers one display format per column from Tableau's formatted strings, checked against the raw numbers.
  function inferSpec(samples) {
    let best = null;
    let seen = 0;
    for (const s of samples) {
      if (seen >= 300) break;
      const p = parseFormatted(s.f, s.v);
      if (!p || !isFinite(s.v)) continue;
      if (!closeEnough(p.value, s.v, p.spec)) continue;
      seen++;
      if (!best) { best = Object.assign({}, p.spec); continue; }
      if (p.spec.cur !== best.cur || p.spec.pct !== best.pct || p.spec.scale !== best.scale) continue;
      // Values without a decimal part can't show which separator is decimal, so they don't count against it.
      if (p.spec.dsep && best.dsep && p.spec.dsep !== best.dsep) continue;
      if (p.spec.dsep && !best.dsep) best.dsep = p.spec.dsep;
      if (p.spec.gsep && !best.gsep) best.gsep = p.spec.gsep;
      best.dec = Math.max(best.dec, p.spec.dec);
      best.group = best.group || p.spec.group;
      if (p.spec.neg === 'paren') best.neg = 'paren';
    }
    // Small values never show a separator, so only treat grouping as off if a big value appeared without one.
    if (best && !best.group && !best.pct) {
      const bigPlain = samples.some(s => Math.abs(s.v) >= 1000 && typeof s.f === 'string' && /\d{4}/.test(s.f));
      best.group = !bigPlain;
    }
    // Non-US formats: a group separator never seen is assumed from the decimal one ("," decimal means "." groups).
    if (best && best.dsep !== undefined) {
      if (!best.dsep) best.dsep = best.gsep === ',' ? '.' : best.gsep === '.' ? ',' : '.';
      if (!best.gsep) best.gsep = best.dsep === ',' ? '.' : ',';
      if (best.dsep === '.' && best.gsep === ',' && !best.curPost && !best.curSp && !best.pctSp) for (const k of LOCALE_KEYS) delete best[k];
    }
    return best;
  }

  // Building a number formatter is slow, so one is kept per decimals and grouping choice.
  const FORMATTERS = new Map();
  function formatter(min, max, group) {
    const k = min + '|' + max + '|' + group;
    let f = FORMATTERS.get(k);
    if (!f) FORMATTERS.set(k, f = new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: group }));
    return f;
  }

  function formatNumber(v, spec) {
    if (v == null || !isFinite(v)) return '';
    if (!spec) return formatter(0, 2, true).format(v);
    let x = Math.abs(v);
    if (spec.pct) x *= 100;
    if (spec.scale) x /= SCALE[spec.scale];
    let body = formatter(spec.dec, spec.dec, !!spec.group).format(x);
    if ((spec.dsep && spec.dsep !== '.') || (spec.gsep && spec.gsep !== ',')) body = body.replace(/[.,]/g, ch => ch === '.' ? spec.dsep || '.' : spec.gsep || ',');
    body = body + (spec.scale || '') + (spec.pct ? (spec.pctSp || '') + '%' : '');
    if (spec.cur) body = spec.curPost ? body + (spec.curSp || '') + spec.cur : spec.cur + (spec.curSp || '') + body;
    const isNeg = v < 0 && Number(x.toFixed(spec.dec)) !== 0;
    if (!isNeg) return body;
    return spec.neg === 'paren' ? '(' + body + ')' : '-' + body;
  }

  function excelNumFmt(spec) {
    if (!spec) return null;
    const dec = spec.dec ? '.' + '0'.repeat(spec.dec) : '';
    let core = (spec.group ? '#,##0' : '0') + dec;
    if (spec.scale) core += ','.repeat({ K: 1, M: 2, B: 3 }[spec.scale]) + '"' + spec.scale + '"';
    // Excel shows "." and "," in the viewer's own separators, so only the currency position and spacing carry over.
    if (spec.pct) core += (spec.pctSp ? '" "' : '') + '%';
    const sp = spec.curSp ? ' ' : '';
    const pos = !spec.cur ? core : spec.curPost ? core + '"' + sp + spec.cur + '"' : '"' + spec.cur + sp + '"' + core;
    const neg = spec.neg === 'paren' ? '(' + pos + ')' : '-' + pos;
    return pos + ';' + neg;
  }

  // ---- dates ----

  // The whole value must be a date (or date and time), so codes like "2024-03-15_Spring" stay text.
  const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?Z?)?$/;

  function parseIsoDate(s) {
    const m = typeof s === 'string' && s.match(ISO_RE);
    if (!m) return null;
    if (+(m[4] || 0) > 23 || +(m[5] || 0) > 59 || +(m[6] || 0) > 59) return null;
    // setUTCFullYear keeps years below 100 as written; Date.UTC would read 0001 as 1901.
    const d = new Date(Date.UTC(2000, 0, 1, +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
    d.setUTCFullYear(+m[1], +m[2] - 1, +m[3]);
    const t = d.getTime();
    if (isNaN(t) || d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return { t, time: m[4] !== undefined };
  }

  function inferDateFmt(formattedSamples, hasTime) {
    const f = formattedSamples.find(x => typeof x === 'string' && x.trim());
    let d = 'yyyy-mm-dd';
    if (f && /^\d{1,2}\/\d{1,2}\/\d{4}/.test(f)) d = 'm/d/yyyy';
    else if (f && /^\d{1,2}\/\d{1,2}\/\d{2}\b/.test(f)) d = 'm/d/yy';
    if (!hasTime) return d;
    return d + (f && /[AP]M/i.test(f) ? ' h:mm:ss AM/PM' : ' hh:mm:ss');
  }

  return {
    TOTAL_TYPES,
    isCountTotal,
    normName,
    findColumn,
    matchParam,
    validateRules,
    ruleFormat,
    settingsSizeNote,
    resolveTotal,
    describeTotal,
    whyTotal,
    computeTotal,
    parseFormatted,
    localeOf,
    safeMultiplier,
    inferSpec,
    formatNumber,
    excelNumFmt,
    parseIsoDate,
    inferDateFmt
  };
});
