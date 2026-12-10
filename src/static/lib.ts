// Pure helpers shared by the theme's browser code: date maths and loose date/time parsing, a small safe Markdown
// renderer and JSON validation. Written once as browser JavaScript (no DOM access) so the tests evaluate exactly
// the code the browser runs: `new Function('window', ADMIN_THEME_LIB)(target)` defines `target.GhuriAdminTheme`.
export const ADMIN_THEME_LIB = `
(function (window) {
  'use strict';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var SHORT = MONTHS.map(function (m) { return m.slice(0, 3); });
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // ---- dates: plain { y, m (1-12), d } objects, no time zones ------------------------------------------
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) { return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  function valid(v) { return !!v && v.m >= 1 && v.m <= 12 && v.d >= 1 && v.y >= 1 && v.y <= 9999 && v.d <= daysInMonth(v.y, v.m); }
  /** 0 = Sunday … 6 = Saturday (Sakamoto's method). */
  function weekday(v) {
    var t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4], y = v.y - (v.m < 3 ? 1 : 0);
    return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[v.m - 1] + v.d) % 7;
  }
  /** Days since 0001-01-01 (proleptic Gregorian). */
  function toOrdinal(v) {
    var y = v.y - 1, n = y * 365 + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
    for (var m = 1; m < v.m; m++) n += daysInMonth(v.y, m);
    return n + v.d - 1;
  }
  function fromOrdinal(n) {
    var y = Math.floor(n / 365.2425) + 1;
    while (toOrdinal({ y: y, m: 1, d: 1 }) > n) y--;
    while (toOrdinal({ y: y + 1, m: 1, d: 1 }) <= n) y++;
    var rest = n - toOrdinal({ y: y, m: 1, d: 1 }), m = 1;
    while (rest >= daysInMonth(y, m)) { rest -= daysInMonth(y, m); m++; }
    return { y: y, m: m, d: rest + 1 };
  }
  function addDays(v, n) { return fromOrdinal(toOrdinal(v) + n); }
  /** Same day in another month, clamped to that month's length (Jan 31 + 1 month = Feb 28/29). */
  function addMonths(v, n) {
    var i = v.y * 12 + (v.m - 1) + n, y = Math.floor(i / 12), m = (i % 12 + 12) % 12 + 1;
    return { y: y, m: m, d: Math.min(v.d, daysInMonth(y, m)) };
  }
  function compare(a, b) { return toOrdinal(a) - toOrdinal(b); }
  function same(a, b) { return !!a && !!b && a.y === b.y && a.m === b.m && a.d === b.d; }
  /** The weeks shown for a month: rows of 7 days starting on weekStart (0 = Sunday), padded from the neighbours. */
  function weekRows(y, m, weekStart) {
    weekStart = weekStart || 0;
    var first = { y: y, m: m, d: 1 }, lead = (weekday(first) - weekStart + 7) % 7;
    var start = addDays(first, -lead), total = lead + daysInMonth(y, m), rows = Math.ceil(total / 7), out = [];
    for (var r = 0; r < rows; r++) {
      var week = [];
      for (var c = 0; c < 7; c++) { var day = addDays(start, r * 7 + c); day.inMonth = day.m === m; week.push(day); }
      out.push(week);
    }
    return out;
  }
  function toISODate(v) { return (v.y < 1000 ? ('000' + v.y).slice(-4) : v.y) + '-' + pad(v.m) + '-' + pad(v.d); }
  function parseISODate(s) {
    var x = /^\\s*(\\d{4})-(\\d{1,2})-(\\d{1,2})/.exec(s || '');
    if (!x) return null;
    var v = { y: +x[1], m: +x[2], d: +x[3] };
    return valid(v) ? v : null;
  }
  function formatDate(v) { return SHORT[v.m - 1] + ' ' + v.d + ', ' + v.y; }
  function monthIndex(word) {
    var w = word.toLowerCase();
    if (w.length < 3) return -1;
    for (var i = 0; i < 12; i++) if (MONTHS[i].toLowerCase().indexOf(w) === 0) return i + 1;
    return -1;
  }
  /**
   * A date from loose text: 2026-12-15, Dec 15 2026, 15 December 2026, 12/15/2026, 15.12.2026, today,
   * tomorrow, yesterday, "Dec 15" (this year). Returns null when it cannot be read.
   */
  function parseDate(text, today) {
    var s = String(text || '').trim().toLowerCase().replace(/,/g, ' ').replace(/\\s+/g, ' ');
    if (!s) return null;
    if (today) {
      if (s === 'today' || s === 'now') return { y: today.y, m: today.m, d: today.d };
      if (s === 'tomorrow') return addDays(today, 1);
      if (s === 'yesterday') return addDays(today, -1);
    }
    var v = parseISODate(s), x;
    if (v) return v;
    if ((x = /^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/.exec(s))) v = { y: +x[3], m: +x[1], d: +x[2] };
    else if ((x = /^(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4})$/.exec(s))) v = { y: +x[3], m: +x[2], d: +x[1] };
    else if ((x = /^([a-z]+)\\.? (\\d{1,2})(?:st|nd|rd|th)?(?: (\\d{4}))?$/.exec(s)) && monthIndex(x[1]) > 0)
      v = { y: x[3] ? +x[3] : today ? today.y : NaN, m: monthIndex(x[1]), d: +x[2] };
    else if ((x = /^(\\d{1,2})(?:st|nd|rd|th)? ([a-z]+)\\.?(?: (\\d{4}))?$/.exec(s)) && monthIndex(x[2]) > 0)
      v = { y: x[3] ? +x[3] : today ? today.y : NaN, m: monthIndex(x[2]), d: +x[1] };
    else if ((x = /^(\\d{4})(\\d{2})(\\d{2})$/.exec(s))) v = { y: +x[1], m: +x[2], d: +x[3] };
    return valid(v) ? v : null;
  }

  // ---- times: { h (0-23), mi (0-59), s? } -------------------------------------------------------------
  /** A time from loose text: 14:30, 1430, 930, 9, 2:30p, 2:30 pm, 2pm, 12am, noon, midnight, 14:30:15. */
  function parseTime(text) {
    var s = String(text || '').trim().toLowerCase().replace(/\\s+/g, '').replace(/\\./g, '');
    if (!s) return null;
    if (s === 'noon') return { h: 12, mi: 0 };
    if (s === 'midnight') return { h: 0, mi: 0 };
    var x = /^(\\d{1,2})(?::?(\\d{2}))?(?::(\\d{2}))?(a|am|p|pm)?$/.exec(s);
    if (!x) return null;
    var h = +x[1], mi = x[2] ? +x[2] : 0, sec = x[3] ? +x[3] : 0, ap = x[4];
    if (!x[2] && x[1].length > 2) return null;
    if (ap) {
      if (h < 1 || h > 12) return null;
      if (ap.charAt(0) === 'p' && h !== 12) h += 12;
      if (ap.charAt(0) === 'a' && h === 12) h = 0;
    }
    if (h > 23 || mi > 59 || sec > 59) return null;
    var t = { h: h, mi: mi };
    if (sec) t.s = sec;
    return t;
  }
  /** Four or three bare digits read as HHMM / HMM ("1430", "930"); used before parseTime by the fields. */
  function normalizeTimeDigits(text) {
    var s = String(text || '').trim();
    return /^\\d{3,4}$/.test(s) ? s.slice(0, s.length - 2) + ':' + s.slice(-2) : s;
  }
  function formatTime(t, format) {
    if (format === '24h') return pad(t.h) + ':' + pad(t.mi);
    var h = t.h % 12 || 12;
    return h + ':' + pad(t.mi) + ' ' + (t.h < 12 ? 'AM' : 'PM');
  }
  function toISOTime(t) { return pad(t.h) + ':' + pad(t.mi) + (t.s ? ':' + pad(t.s) : ''); }
  function parseISOTime(s) {
    var x = /^\\s*(\\d{2}):(\\d{2})(?::(\\d{2}))?/.exec(s || '');
    if (!x || +x[1] > 23 || +x[2] > 59) return null;
    var t = { h: +x[1], mi: +x[2] };
    if (x[3] && +x[3]) t.s = +x[3];
    return t;
  }
  /** Times of the day every step minutes (step clamped to 1-720). */
  function timeSlots(step) {
    step = Math.max(1, Math.min(720, Math.floor(step) || 30));
    var out = [];
    for (var m = 0; m < 24 * 60; m += step) out.push({ h: Math.floor(m / 60), mi: m % 60 });
    return out;
  }

  // ---- date-times: the admin posts and renders YYYY-MM-DDTHH:MM[:SS] in UTC ----------------------------
  function parseISODateTime(s) {
    var x = /^\\s*(\\d{4}-\\d{1,2}-\\d{1,2})[T ](\\d{2}:\\d{2}(?::\\d{2})?)/.exec(s || '');
    if (!x) return null;
    var d = parseISODate(x[1]), t = parseISOTime(x[2]);
    return d && t ? { date: d, time: t } : null;
  }
  function toISODateTime(v) { return toISODate(v.date) + 'T' + toISOTime(v.time); }
  function formatDateTime(v, format) { return formatDate(v.date) + ', ' + formatTime(v.time, format); }
  /** A date-time from loose text: the date as parseDate reads it, then a time (default midnight). */
  function parseDateTime(text, today) {
    var s = String(text || '').trim();
    if (!s) return null;
    var iso = parseISODateTime(s);
    if (iso) return iso;
    var x = /^(.*?)(?:,|\\s)\\s*(?:at\\s+)?(\\d{1,2}(?::\\d{2}){1,2}\\s*(?:[ap]\\.?m?\\.?)?|\\d{1,2}\\s*[ap]\\.?m?\\.?|\\d{3,4}|noon|midnight)\\s*$/i.exec(s);
    var date = parseDate(s, today), time = { h: 0, mi: 0 };
    if (!date && x && (date = parseDate(x[1].replace(/[,\\s]+$/, ''), today))) time = parseTime(normalizeTimeDigits(x[2]));
    if (!date) return null;
    return time ? { date: date, time: time } : null;
  }

  // ---- Markdown: escape first, then a small block + inline grammar ------------------------------------
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /** Only http(s), mailto and relative URLs survive; anything else (javascript:, data:, vbscript:) becomes '#'. */
  function safeUrl(escaped) {
    var raw = escaped.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    var probe = raw.replace(/[\\u0000-\\u0020\\u007f-\\u009f]/g, '').toLowerCase();
    var scheme = /^([a-z][a-z0-9+.-]*):/.exec(probe);
    if (scheme && ['http', 'https', 'mailto'].indexOf(scheme[1]) === -1) return '#';
    if (/^\\/\\\\/.test(probe)) return '#';
    return escapeHtml(raw);
  }
  function inline(text) {
    var codes = [];
    var s = escapeHtml(text).replace(/\`([^\`]+)\`/g, function (_, c) { codes.push(c); return '\\u0000' + (codes.length - 1) + '\\u0000'; });
    s = s.replace(/!\\[([^\\]]*)\\]\\(((?:[^()\\s]|\\([^()\\s]*\\))+)\\)/g, function (_, alt, url) {
      var u = safeUrl(url);
      return u === '#' || /^mailto:/i.test(u) ? alt : '<img src="' + u + '" alt="' + alt + '" loading="lazy">';
    });
    s = s.replace(/\\[([^\\]]+)\\]\\(((?:[^()\\s]|\\([^()\\s]*\\))+)\\)/g, function (_, label, url) {
      return '<a href="' + safeUrl(url) + '" rel="noopener noreferrer nofollow" target="_blank">' + label + '</a>';
    });
    s = s.replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>').replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\\w])\\*([^*\\s][^*]*?)\\*(?!\\w)/g, '$1<em>$2</em>').replace(/(^|[^_\\w])_([^_\\s][^_]*?)_(?!\\w)/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    return s.replace(/\\u0000(\\d+)\\u0000/g, function (_, i) { return '<code>' + codes[+i] + '</code>'; });
  }
  /** Markdown to HTML. All text is HTML-escaped before any markup is added, so raw HTML never passes through. */
  function renderMarkdown(src) {
    var lines = String(src || '').replace(/\\r\\n?/g, '\\n').split('\\n'), out = [], i = 0;
    function para(buf) { if (buf.length) out.push('<p>' + inline(buf.join(' ')) + '</p>'); }
    var buf = [];
    while (i < lines.length) {
      var line = lines[i], x;
      if ((x = /^\\s*(\`\`\`|~~~)\\s*([\\w-]*)\\s*$/.exec(line))) {
        para(buf); buf = [];
        var fence = x[1], code = [];
        i++;
        while (i < lines.length && lines[i].trim() !== fence) { code.push(lines[i]); i++; }
        i++;
        out.push('<pre><code' + (x[2] ? ' class="language-' + escapeHtml(x[2]) + '"' : '') + '>' + escapeHtml(code.join('\\n')) + '</code></pre>');
        continue;
      }
      if (!line.trim()) { para(buf); buf = []; i++; continue; }
      if ((x = /^(#{1,6})\\s+(.*?)\\s*#*\\s*$/.exec(line))) {
        para(buf); buf = [];
        out.push('<h' + x[1].length + '>' + inline(x[2]) + '</h' + x[1].length + '>');
        i++; continue;
      }
      if (/^\\s*([-*_])(\\s*\\1){2,}\\s*$/.test(line)) { para(buf); buf = []; out.push('<hr>'); i++; continue; }
      if (/^\\s*>/.test(line)) {
        para(buf); buf = [];
        var quote = [];
        while (i < lines.length && /^\\s*>/.test(lines[i])) { quote.push(lines[i].replace(/^\\s*>\\s?/, '')); i++; }
        out.push('<blockquote>' + renderMarkdown(quote.join('\\n')) + '</blockquote>');
        continue;
      }
      if ((x = /^\\s*([-*+]|\\d+[.)])\\s+/.exec(line))) {
        para(buf); buf = [];
        var ordered = /\\d/.test(x[1]), items = [];
        while (i < lines.length && (x = /^\\s*([-*+]|\\d+[.)])\\s+(.*)$/.exec(lines[i])) && /\\d/.test(x[1]) === ordered) { items.push('<li>' + inline(x[2]) + '</li>'); i++; }
        out.push((ordered ? '<ol>' : '<ul>') + items.join('') + (ordered ? '</ol>' : '</ul>'));
        continue;
      }
      buf.push(line.trim());
      i++;
    }
    para(buf);
    return out.join('\\n');
  }
  function wordCount(src) {
    var words = String(src || '').replace(/[#>*_\`~\\[\\]()!-]/g, ' ').trim();
    return words ? words.split(/\\s+/).filter(function (t) { return /[\\p{L}\\p{N}]/u.test(t); }).length : 0;
  }
  /**
   * An undo history of editor states ({ v: text, s, e: selection }). record() adds a state, or with merge
   * replaces the newest one when that one was merged too and nothing was undone since (a run of typing is one
   * step); a state with the
   * same text only moves the selection. undo() and redo() return the state to show, or null.
   */
  function history(first, limit) {
    var stack = [first], at = 0, max = limit || 200, live = false;
    return {
      record: function (state, merge) {
        if (state.v === stack[at].v) { stack[at].s = state.s; stack[at].e = state.e; return; }
        stack.length = at + 1;
        state.m = !!merge;
        if (merge && live && stack[at].m) stack[at] = state;
        else { stack.push(state); if (stack.length > max) stack.shift(); at = stack.length - 1; }
        live = true;
      },
      undo: function () { live = false; return at > 0 ? stack[--at] : null; },
      redo: function () { live = false; return at < stack.length - 1 ? stack[++at] : null; },
      canUndo: function () { return at > 0; },
      canRedo: function () { return at < stack.length - 1; },
    };
  }

  // ---- JSON ---------------------------------------------------------------------------------------
  /** { ok, empty } or { ok: false, line, column, message } for a JSON text (empty text is valid). */
  function checkJson(text) {
    var s = String(text == null ? '' : text);
    if (!s.trim()) return { ok: true, empty: true };
    var i = 0, err = null;
    function fail(msg) { if (!err) err = { at: i, message: msg }; throw err; }
    function ws() { while (i < s.length && ' \\t\\n\\r'.indexOf(s.charAt(i)) !== -1) i++; }
    function lit(word) { if (s.slice(i, i + word.length) !== word) fail('Unexpected ' + (s.charAt(i) ? '"' + s.charAt(i) + '"' : 'end of input')); i += word.length; }
    function str() {
      i++;
      while (i < s.length) {
        var c = s.charAt(i);
        if (c === '"') { i++; return; }
        if (c === '\\\\') { i++; var e = s.charAt(i); if (e === 'u') { if (!/^[0-9a-fA-F]{4}$/.test(s.slice(i + 1, i + 5))) fail('Bad unicode escape'); i += 5; continue; } if ('"\\\\/bfnrt'.indexOf(e) === -1) fail('Bad escape'); i++; continue; }
        if (c < ' ') fail('Control character in string');
        i++;
      }
      fail('Unterminated string');
    }
    function num() { var m = /^-?(0|[1-9]\\d*)(\\.\\d+)?([eE][+-]?\\d+)?/.exec(s.slice(i)); if (!m) fail('Unexpected "' + s.charAt(i) + '"'); i += m[0].length; }
    function value() {
      ws();
      var c = s.charAt(i);
      if (c === '{') {
        i++; ws();
        if (s.charAt(i) === '}') { i++; return; }
        for (;;) {
          ws(); if (s.charAt(i) !== '"') fail('Expected a property name in double quotes');
          str(); ws(); if (s.charAt(i) !== ':') fail('Expected ":" after a property name'); i++;
          value(); ws();
          if (s.charAt(i) === ',') { i++; continue; }
          if (s.charAt(i) === '}') { i++; return; }
          fail(s.charAt(i) ? 'Expected "," or "}"' : 'Unexpected end of input');
        }
      }
      if (c === '[') {
        i++; ws();
        if (s.charAt(i) === ']') { i++; return; }
        for (;;) {
          value(); ws();
          if (s.charAt(i) === ',') { i++; continue; }
          if (s.charAt(i) === ']') { i++; return; }
          fail(s.charAt(i) ? 'Expected "," or "]"' : 'Unexpected end of input');
        }
      }
      if (c === '"') return str();
      if (c === 't') return lit('true');
      if (c === 'f') return lit('false');
      if (c === 'n') return lit('null');
      if (c === '-' || (c >= '0' && c <= '9')) return num();
      fail(c ? 'Unexpected "' + c + '"' : 'Unexpected end of input');
    }
    try { value(); ws(); if (i < s.length) fail('Unexpected "' + s.charAt(i) + '" after the value'); } catch (e) {
      if (e !== err) throw e;
      var before = s.slice(0, err.at).split('\\n');
      return { ok: false, line: before.length, column: before[before.length - 1].length + 1, message: err.message };
    }
    return { ok: true, empty: false };
  }
  function formatJson(text) { return JSON.stringify(JSON.parse(text), null, 2); }

  window.GhuriAdminTheme = window.GhuriAdminTheme || {};
  window.GhuriAdminTheme.date = {
    MONTHS: MONTHS, SHORT: SHORT, pad: pad, isLeap: isLeap, daysInMonth: daysInMonth, valid: valid, weekday: weekday,
    addDays: addDays, addMonths: addMonths, compare: compare, same: same, weekRows: weekRows, toISODate: toISODate,
    parseISODate: parseISODate, formatDate: formatDate, parseDate: parseDate, parseTime: parseTime,
    normalizeTimeDigits: normalizeTimeDigits, formatTime: formatTime, toISOTime: toISOTime, parseISOTime: parseISOTime,
    timeSlots: timeSlots, parseISODateTime: parseISODateTime, toISODateTime: toISODateTime,
    formatDateTime: formatDateTime, parseDateTime: parseDateTime,
  };
  window.GhuriAdminTheme.md = { escapeHtml: escapeHtml, safeUrl: safeUrl, inline: inline, render: renderMarkdown, wordCount: wordCount, history: history };
  window.GhuriAdminTheme.json = { check: checkJson, format: formatJson };
})(window);
`
