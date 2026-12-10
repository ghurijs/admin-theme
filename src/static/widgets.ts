// Browser behaviour of the theme's form widgets, served inside admin-theme.js after ADMIN_THEME_LIB:
// date / time / date-time pickers, file drop and selection, the JSON editor and the Markdown editor.
// Every enhancement keeps the real form control, so posting, server validation and no-JavaScript use are unchanged.
export const ADMIN_THEME_WIDGETS_JS = `
(function () {
  'use strict';
  var G = window.GhuriAdminTheme, D = G.date;
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  function $(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function icon(name) {
    var t = document.getElementById('ga-icons'), s = t && t.content.querySelector('[data-icon="' + name + '"] svg');
    return s ? s.cloneNode(true) : document.createTextNode('');
  }
  function fire(input) {
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function settings() {
    var b = document.body;
    return { format: b.getAttribute('data-ga-time-format') === '24h' ? '24h' : '12h', step: +(b.getAttribute('data-ga-time-step') || 30) || 30 };
  }
  function todayUTC() { var n = new Date(); return { y: n.getUTCFullYear(), m: n.getUTCMonth() + 1, d: n.getUTCDate() }; }
  function nowUTC() { var n = new Date(); return { h: n.getUTCHours(), mi: n.getUTCMinutes() }; }
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // ---- date, time and date-time pickers ----------------------------------------------------------------
  var openPicker = null;
  function closePicker(focusInput) {
    if (!openPicker) return;
    var p = openPicker; openPicker = null;
    p.pop.remove();
    p.text.setAttribute('aria-expanded', 'false');
    if (focusInput) p.text.focus();
  }
  document.addEventListener('mousedown', function (e) {
    if (openPicker && !openPicker.pop.contains(e.target) && !openPicker.wrap.contains(e.target)) { openPicker.commitText(); closePicker(false); }
  });
  window.addEventListener('resize', function () { if (openPicker) openPicker.place(); });

  function enhancePicker(real) {
    if (real.dataset.gaPicker || real.disabled || real.readOnly || !real.closest('.ga')) return;
    var kind = real.type === 'date' ? 'date' : real.type === 'time' ? 'time' : real.type === 'datetime-local' ? 'datetime' : null;
    if (!kind) return;
    real.dataset.gaPicker = kind;
    var cfg = settings();
    var wrap = el('span', 'ga-picker ga-picker-' + kind);
    real.parentNode.insertBefore(wrap, real);
    var text = el('input', 'ga-picker-input');
    text.type = 'text';
    text.autocomplete = 'off';
    text.spellcheck = false;
    text.setAttribute('data-ga-picker-text', '');
    text.placeholder = kind === 'date' ? 'Choose or type a date' : kind === 'time' ? 'Choose or type a time' : 'Choose or type a date and time';
    if (real.id) { text.id = real.id; real.id = real.id + '_value'; }
    ['aria-describedby', 'aria-invalid', 'aria-label'].forEach(function (a) { if (real.hasAttribute(a)) text.setAttribute(a, real.getAttribute(a)); });
    if (real.required) text.setAttribute('aria-required', 'true');
    text.setAttribute('aria-haspopup', 'dialog');
    text.setAttribute('aria-expanded', 'false');
    real.type = 'hidden';
    wrap.appendChild(text);
    wrap.appendChild(real);
    if (kind === 'datetime') { var utc = el('span', 'ga-picker-utc', 'UTC'); utc.title = 'Date-times are in UTC'; wrap.appendChild(utc); }
    var btn = el('button', 'ga-picker-btn');
    btn.type = 'button';
    btn.setAttribute('aria-label', kind === 'time' ? 'Choose a time' : kind === 'date' ? 'Choose a date' : 'Choose a date and time');
    btn.appendChild(icon(kind === 'time' ? 'clock' : 'calendar'));
    wrap.appendChild(btn);

    function readReal() {
      if (kind === 'date') return D.parseISODate(real.value);
      if (kind === 'time') return D.parseISOTime(real.value);
      return D.parseISODateTime(real.value);
    }
    function show() {
      var v = readReal();
      if (!v) { if (!real.value) text.value = ''; else text.value = real.value; return; }
      text.value = kind === 'date' ? D.formatDate(v) : kind === 'time' ? D.formatTime(v, cfg.format) : D.formatDateTime(v, cfg.format);
    }
    function setValue(v) {
      var iso = v === null ? '' : kind === 'date' ? D.toISODate(v) : kind === 'time' ? D.toISOTime(v) : D.toISODateTime(v);
      text.classList.remove('is-invalid');
      if (real.value !== iso) { real.value = iso; fire(real); }
      show();
    }
    function commitText() {
      var s = text.value.trim(), v;
      if (!s) { setValue(null); return; }
      if (kind === 'date') v = D.parseDate(s, todayUTC());
      else if (kind === 'time') v = D.parseTime(D.normalizeTimeDigits(s));
      else v = D.parseDateTime(s, todayUTC());
      if (v) { setValue(v); return; }
      // Unreadable: post the text as typed, so the server reports it, and mark the field.
      text.classList.add('is-invalid');
      if (real.value !== s) { real.value = s; fire(real); }
    }
    show();
    text.addEventListener('change', commitText);
    text.addEventListener('blur', function () { if (!openPicker || openPicker.text !== text) commitText(); });
    text.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commitText(); closePicker(false); }
      else if (e.key === 'ArrowDown' && (e.altKey || !openPicker)) { e.preventDefault(); commitText(); open(true); }
      else if (e.key === 'Escape' && openPicker && openPicker.text === text) { e.preventDefault(); e.stopPropagation(); closePicker(true); }
    });
    btn.addEventListener('click', function () {
      if (openPicker && openPicker.text === text) { closePicker(true); return; }
      commitText(); open(true);
    });

    function open(focusInside) {
      closePicker(false);
      var state = { mode: 'days' }, current = readReal(), today = todayUTC();
      var date = kind === 'date' ? current : kind === 'datetime' && current ? current.date : null;
      var time = kind === 'time' ? current : kind === 'datetime' && current ? current.time : null;
      var focus = date || today, view = { y: focus.y, m: focus.m };
      var pop = el('div', 'ga-picker-pop ga-popover ga-picker-pop-' + kind);
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', kind === 'time' ? 'Choose a time' : kind === 'date' ? 'Choose a date' : 'Choose a date and time');
      var cal = kind === 'time' ? null : el('div', 'ga-cal');
      var times = kind === 'date' ? null : el('div', 'ga-times');
      var foot = el('div', 'ga-picker-foot');
      if (cal) pop.appendChild(cal);
      if (times) pop.appendChild(times);
      pop.appendChild(foot);

      function apply(close) {
        if (kind === 'date') setValue(date);
        else if (kind === 'time') setValue(time);
        else setValue(date ? { date: date, time: time || { h: 0, mi: 0 } } : null);
        if (close) closePicker(true);
      }
      function renderCal(focusGrid) {
        cal.innerHTML = '';
        var head = el('div', 'ga-cal-head');
        var prev = el('button', 'ga-cal-nav'); prev.type = 'button'; prev.appendChild(icon('chevron-left'));
        var next = el('button', 'ga-cal-nav'); next.type = 'button'; next.appendChild(icon('chevron-right'));
        var title = el('button', 'ga-cal-title'); title.type = 'button';
        title.setAttribute('aria-expanded', String(state.mode === 'months'));
        title.appendChild(document.createTextNode(state.mode === 'months' ? String(view.y) : D.MONTHS[view.m - 1] + ' ' + view.y));
        title.appendChild(icon('chevron-down'));
        title.setAttribute('aria-label', state.mode === 'months' ? 'Back to the days of ' + D.MONTHS[view.m - 1] + ' ' + view.y : D.MONTHS[view.m - 1] + ' ' + view.y + ', choose month and year');
        prev.setAttribute('aria-label', state.mode === 'months' ? 'Previous year' : 'Previous month');
        next.setAttribute('aria-label', state.mode === 'months' ? 'Next year' : 'Next month');
        prev.addEventListener('click', function () { if (state.mode === 'months') view.y--; else { var v = D.addMonths({ y: view.y, m: view.m, d: 1 }, -1); view.y = v.y; view.m = v.m; focus = D.addMonths(focus, -1); } renderCal(false); });
        next.addEventListener('click', function () { if (state.mode === 'months') view.y++; else { var v = D.addMonths({ y: view.y, m: view.m, d: 1 }, 1); view.y = v.y; view.m = v.m; focus = D.addMonths(focus, 1); } renderCal(false); });
        title.addEventListener('click', function () { state.mode = state.mode === 'months' ? 'days' : 'months'; renderCal(true); });
        head.appendChild(prev); head.appendChild(title); head.appendChild(next);
        cal.appendChild(head);
        var live = el('p', 'sr-only'); live.setAttribute('aria-live', 'polite'); live.textContent = D.MONTHS[view.m - 1] + ' ' + view.y;
        cal.appendChild(live);
        if (state.mode === 'months') {
          var grid = el('div', 'ga-cal-months');
          D.SHORT.forEach(function (name, i) {
            var b = el('button', 'ga-cal-month', name); b.type = 'button';
            b.setAttribute('aria-label', D.MONTHS[i] + ' ' + view.y);
            if (i + 1 === view.m) b.setAttribute('aria-current', 'true');
            b.addEventListener('click', function () { view.m = i + 1; focus = { y: view.y, m: view.m, d: Math.min(focus.d, D.daysInMonth(view.y, view.m)) }; state.mode = 'days'; renderCal(true); });
            grid.appendChild(b);
          });
          cal.appendChild(grid);
          if (focusGrid) (grid.querySelector('[aria-current]') || grid.firstChild).focus();
          return;
        }
        var table = el('table', 'ga-cal-grid');
        table.setAttribute('role', 'grid');
        table.setAttribute('aria-label', D.MONTHS[view.m - 1] + ' ' + view.y);
        var thead = el('thead'), hr = el('tr');
        WEEKDAYS.forEach(function (w) { var th = el('th', null, w.slice(0, 2)); th.setAttribute('abbr', w); th.setAttribute('scope', 'col'); hr.appendChild(th); });
        thead.appendChild(hr); table.appendChild(thead);
        var tbody = el('tbody');
        if (focus.y !== view.y || focus.m !== view.m) focus = { y: view.y, m: view.m, d: Math.min(focus.d, D.daysInMonth(view.y, view.m)) };
        D.weekRows(view.y, view.m, 0).forEach(function (week) {
          var tr = el('tr');
          week.forEach(function (day) {
            var td = el('td'); td.setAttribute('role', 'gridcell');
            var b = el('button', 'ga-day' + (day.inMonth ? '' : ' is-other'), String(day.d)); b.type = 'button';
            b.setAttribute('data-date', D.toISODate(day));
            b.setAttribute('aria-label', WEEKDAYS[D.weekday(day)] + ', ' + D.MONTHS[day.m - 1] + ' ' + day.d + ', ' + day.y);
            var chosen = D.same(day, date);
            td.setAttribute('aria-selected', String(chosen));
            if (chosen) b.classList.add('is-selected');
            if (D.same(day, today)) { b.classList.add('is-today'); b.setAttribute('aria-current', 'date'); }
            b.tabIndex = D.same(day, focus) ? 0 : -1;
            b.addEventListener('click', function () {
              date = { y: day.y, m: day.m, d: day.d }; focus = date;
              if (kind === 'date') { apply(true); return; }
              apply(false);
              view = { y: day.y, m: day.m }; renderCal(true);
            });
            td.appendChild(b); tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        table.addEventListener('keydown', function (e) {
          var n = null;
          if (e.key === 'ArrowLeft') n = D.addDays(focus, -1);
          else if (e.key === 'ArrowRight') n = D.addDays(focus, 1);
          else if (e.key === 'ArrowUp') n = D.addDays(focus, -7);
          else if (e.key === 'ArrowDown') n = D.addDays(focus, 7);
          else if (e.key === 'PageUp') n = D.addMonths(focus, e.shiftKey ? -12 : -1);
          else if (e.key === 'PageDown') n = D.addMonths(focus, e.shiftKey ? 12 : 1);
          else if (e.key === 'Home') n = D.addDays(focus, -D.weekday(focus));
          else if (e.key === 'End') n = D.addDays(focus, 6 - D.weekday(focus));
          if (!n) return;
          e.preventDefault();
          focus = n; view = { y: n.y, m: n.m };
          renderCal(true);
        });
        cal.appendChild(table);
        if (focusGrid) { var f = table.querySelector('button[tabindex="0"]'); if (f) f.focus(); }
      }
      function renderTimes() {
        times.innerHTML = '';
        if (kind === 'datetime') times.appendChild(el('p', 'ga-times-label', 'Time'));
        var list = el('ul', 'ga-times-list');
        list.setAttribute('role', 'listbox');
        list.setAttribute('aria-label', 'Times (UTC)');
        list.tabIndex = 0;
        var slots = D.timeSlots(cfg.step);
        if (time && !slots.some(function (s) { return s.h === time.h && s.mi === time.mi; })) {
          slots.push({ h: time.h, mi: time.mi });
          slots.sort(function (a, b) { return a.h * 60 + a.mi - (b.h * 60 + b.mi); });
        }
        var active = -1, items = [];
        slots.forEach(function (t, i) {
          var li = el('li', 'ga-time', D.formatTime(t, cfg.format));
          li.id = (text.id || 'ga-picker') + '_t' + i;
          li.setAttribute('role', 'option');
          var on = !!time && t.h === time.h && t.mi === time.mi;
          li.setAttribute('aria-selected', String(on));
          if (on) active = i;
          li.addEventListener('mousedown', function (e) { e.preventDefault(); });
          li.addEventListener('click', function () { choose(i); });
          list.appendChild(li); items.push(li);
        });
        if (active < 0) { var nowMin = (time || nowUTC()).h * 60 + (time || nowUTC()).mi; active = Math.max(0, slots.findIndex(function (s) { return s.h * 60 + s.mi >= nowMin; })); }
        function setActive(i) {
          if (items[active]) items[active].classList.remove('is-active');
          active = (i + items.length) % items.length;
          items[active].classList.add('is-active');
          list.setAttribute('aria-activedescendant', items[active].id);
          items[active].scrollIntoView({ block: 'nearest' });
        }
        function choose(i) {
          time = { h: slots[i].h, mi: slots[i].mi };
          if (kind === 'time') { apply(true); return; }
          apply(false);
          items.forEach(function (li, j) { li.setAttribute('aria-selected', String(j === i)); });
        }
        list.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
          else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
          else if (e.key === 'End') { e.preventDefault(); setActive(items.length - 1); }
          else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
        });
        times.appendChild(list);
        setTimeout(function () { setActive(active); var a = items[active]; if (a) list.scrollTop = a.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop - list.clientHeight / 2 + a.offsetHeight / 2; }, 0);
        return list;
      }
      function link(label, cls, fn) { var b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', fn); foot.appendChild(b); return b; }
      link(kind === 'date' ? 'Today' : 'Now', 'ga-link ga-picker-now', function () {
        var t = todayUTC(), n = nowUTC();
        if (kind !== 'time') date = t;
        if (kind !== 'date') time = n;
        apply(kind !== 'datetime');
        if (kind === 'datetime') { view = { y: t.y, m: t.m }; focus = t; renderCal(false); renderTimes(); }
      });
      link('Clear', 'ga-picker-clear', function () { date = null; time = null; setValue(null); closePicker(true); });
      if (kind === 'datetime') { foot.appendChild(el('span', 'flex-1')); link('Done', 'ga-btn ga-btn-primary ga-btn-sm', function () { apply(true); }); }

      pop.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePicker(true); }
      });
      pop.addEventListener('focusout', function () {
        setTimeout(function () {
          if (openPicker && openPicker.pop === pop && !pop.contains(document.activeElement) && !wrap.contains(document.activeElement)) closePicker(false);
        }, 0);
      });
      document.body.appendChild(pop);
      function place() {
        var r = wrap.getBoundingClientRect(), h = pop.offsetHeight, w = pop.offsetWidth;
        var below = r.bottom + 6 + h <= window.innerHeight || r.top < h + 6;
        pop.style.top = (window.scrollY + (below ? r.bottom + 6 : r.top - h - 6)) + 'px';
        pop.style.left = (window.scrollX + Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8))) + 'px';
      }
      openPicker = { pop: pop, text: text, wrap: wrap, place: place, commitText: commitText };
      text.setAttribute('aria-expanded', 'true');
      if (cal) renderCal(focusInside);
      var list = times ? renderTimes() : null;
      place();
      if (focusInside && list && !cal) list.focus();
    }
  }

  // ---- file fields: drop zone and the selected-file row ------------------------------------------------
  function humanSize(n) {
    if (n < 1024) return n + ' B';
    var u = ['KB', 'MB', 'GB'], i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
    return (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10) + ' ' + u[i];
  }
  function enhanceFile(box) {
    if (box.dataset.gaInit) return;
    box.dataset.gaInit = '1';
    var input = box.querySelector('input[type=file]'), row = box.querySelector('[data-ga-file-selected]'), zone = box.querySelector('[data-ga-dropzone]');
    if (!input || !row) return;
    function render() {
      row.innerHTML = '';
      var f = input.files && input.files[0];
      row.classList.toggle('hidden', !f);
      box.classList.toggle('has-selection', !!f);
      if (!f) return;
      row.appendChild(icon('file-text'));
      var info = el('span', 'min-w-0 flex-1');
      info.appendChild(el('span', 'ga-file-sel-name', f.name));
      info.appendChild(el('span', 'ga-file-sel-meta', humanSize(f.size) + ' · ready to upload when you save'));
      row.appendChild(info);
      var x = el('button', 'ga-icon-btn ga-file-sel-x'); x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + f.name); x.appendChild(icon('x'));
      x.addEventListener('click', function () { input.value = ''; fire(input); render(); input.focus(); });
      row.appendChild(x);
    }
    input.addEventListener('change', render);
    if (zone) {
      ['dragenter', 'dragover'].forEach(function (t) { zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.add('is-over'); }); });
      ['dragleave', 'drop'].forEach(function (t) { zone.addEventListener(t, function () { zone.classList.remove('is-over'); }); });
      zone.addEventListener('drop', function (e) {
        e.preventDefault();
        if (!e.dataTransfer || !e.dataTransfer.files.length) return;
        try { var dt = new DataTransfer(); dt.items.add(e.dataTransfer.files[0]); input.files = dt.files; } catch (err) { input.files = e.dataTransfer.files; }
        fire(input); render();
      });
    }
    render();
  }

  // ---- JSON editor ---------------------------------------------------------------------------------
  function enhanceJson(box) {
    if (box.dataset.gaInit) return;
    var ta = box.querySelector('textarea');
    if (!ta) return;
    box.dataset.gaInit = '1';
    ta.classList.add('ga-json-text');
    ta.setAttribute('spellcheck', 'false');
    ta.setAttribute('wrap', 'off');
    var gutter = box.querySelector('[data-ga-json-gutter]'), badge = box.querySelector('[data-ga-json-badge]');
    function update() {
      var n = ta.value.split('\\n').length, lines = [];
      for (var i = 1; i <= n; i++) lines.push(i);
      gutter.textContent = lines.join('\\n');
      gutter.scrollTop = ta.scrollTop;
      var r = G.json.check(ta.value);
      box.classList.toggle('is-invalid', !r.ok);
      badge.className = 'ga-json-badge ' + (r.ok ? (r.empty ? 'is-empty' : 'is-valid') : 'is-invalid');
      badge.textContent = r.ok ? (r.empty ? 'Empty' : 'Valid JSON') : 'Invalid JSON · line ' + r.line;
      badge.title = r.ok ? '' : r.message + ' (line ' + r.line + ', column ' + r.column + ')';
      box.gaJson = r;
    }
    ta.addEventListener('input', update);
    ta.addEventListener('scroll', function () { gutter.scrollTop = ta.scrollTop; });
    var fmt = box.querySelector('[data-ga-json-format]'), copy = box.querySelector('[data-ga-json-copy]');
    if (fmt) fmt.addEventListener('click', function () {
      var r = G.json.check(ta.value);
      if (!r.ok || r.empty) { ta.focus(); return; }
      ta.value = G.json.format(ta.value); fire(ta); update();
    });
    if (copy) copy.addEventListener('click', function () {
      var done = function () { copy.textContent = 'Copied'; setTimeout(function () { copy.textContent = 'Copy'; }, 1500); };
      if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(done, function () {});
      else { ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} }
    });
    update();
  }
  /** An invalid JSON field blocks the submit and is focused (the server still validates every post). */
  document.addEventListener('submit', function (e) {
    var bad = $('[data-ga-json].is-invalid', e.target)[0];
    if (!bad) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    var ta = bad.querySelector('textarea'), r = bad.gaJson;
    var panel = bad.closest('[data-ga-tabpanel]');
    if (panel && panel.hidden) { var tab = document.getElementById(panel.getAttribute('aria-labelledby')); if (tab) tab.click(); }
    if (ta) {
      ta.focus();
      if (r && r.line) { var lines = ta.value.split('\\n'), pos = 0; for (var i = 0; i < r.line - 1; i++) pos += lines[i].length + 1; ta.setSelectionRange(pos + r.column - 1, pos + r.column - 1); }
    }
  }, true);

  // ---- Markdown editor -----------------------------------------------------------------------------
  function enhanceMarkdown(box) {
    if (box.dataset.gaInit) return;
    var ta = box.querySelector('textarea');
    if (!ta) return;
    box.dataset.gaInit = '1';
    var preview = box.querySelector('[data-ga-md-preview]'), words = box.querySelector('[data-ga-md-words]');
    var tabs = $('[data-ga-md-tab]', box);
    function count() { if (words) words.textContent = String(G.md.wordCount(ta.value)); }
    // The toolbar edits with setRangeText, which empties the browser's own undo history, so the editor keeps one.
    function snap() { return { v: ta.value, s: ta.selectionStart, e: ta.selectionEnd }; }
    var hist = G.md.history(snap()), typedAt = 0, viaCmd = false;
    var undoBtn = box.querySelector('[data-ga-md-cmd="undo"]'), redoBtn = box.querySelector('[data-ga-md-cmd="redo"]');
    function syncHistory() {
      if (undoBtn) undoBtn.disabled = !hist.canUndo();
      if (redoBtn) redoBtn.disabled = !hist.canRedo();
    }
    function restore(st) {
      typedAt = 0;
      if (st) { ta.value = st.v; ta.setSelectionRange(st.s, st.e); fire(ta); }
      ta.focus(); syncHistory();
    }
    ta.addEventListener('beforeinput', function (e) {
      if (e.inputType === 'historyUndo') { e.preventDefault(); restore(hist.undo()); return; }
      if (e.inputType === 'historyRedo') { e.preventDefault(); restore(hist.redo()); return; }
      hist.record(snap(), false); // same text: only notes where the caret was before the edit
    });
    ta.addEventListener('input', function () {
      var now = Date.now(), merge = !viaCmd && now - typedAt < 800;
      hist.record(snap(), merge);
      typedAt = viaCmd ? 0 : now;
      syncHistory();
    });
    function surround(before, after, placeholder) {
      var s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, sel = v.slice(s, e) || placeholder;
      ta.setRangeText(before + sel + after, s, e, 'end');
      ta.setSelectionRange(s + before.length, s + before.length + sel.length);
      ta.focus(); fire(ta);
    }
    function prefixLines(prefix) {
      var v = ta.value, s = v.lastIndexOf('\\n', ta.selectionStart - 1) + 1, e = ta.selectionEnd;
      var block = v.slice(s, e) || '';
      var out = block.split('\\n').map(function (l) { return l.indexOf(prefix) === 0 ? l.slice(prefix.length) : prefix + l; }).join('\\n');
      ta.setRangeText(out, s, e, 'select');
      ta.focus(); fire(ta);
    }
    var cmds = {
      heading: function () { prefixLines('## '); },
      bold: function () { surround('**', '**', 'bold text'); },
      italic: function () { surround('_', '_', 'italic text'); },
      link: function () {
        var s = ta.selectionStart, e = ta.selectionEnd, label = ta.value.slice(s, e) || 'link text';
        ta.setRangeText('[' + label + '](https://)', s, e, 'end');
        var urlStart = s + label.length + 3; ta.setSelectionRange(urlStart, urlStart + 8); ta.focus(); fire(ta);
      },
      list: function () { prefixLines('- '); },
      quote: function () { prefixLines('> '); },
      code: function () {
        var sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
        if (sel.indexOf('\\n') !== -1) surround('\\n\`\`\`\\n', '\\n\`\`\`\\n', ''); else surround('\`', '\`', 'code');
      },
      image: function () { if (uploadTo && picker) picker.click(); else surround('![', '](https://)', 'description'); },
      undo: function () { restore(hist.undo()); },
      redo: function () { restore(hist.redo()); },
    };
    function run(cmd) {
      if (cmd === 'undo' || cmd === 'redo') { cmds[cmd](); return; }
      hist.record(snap(), false);
      viaCmd = true;
      try { cmds[cmd](); } finally { viaCmd = false; }
    }
    $('[data-ga-md-cmd]', box).forEach(function (b) {
      b.addEventListener('click', function () { setTab('write'); run(b.getAttribute('data-ga-md-cmd')); });
    });
    ta.addEventListener('keydown', function (e) {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      var k = e.key.toLowerCase();
      var cmd = k === 'b' ? 'bold' : k === 'i' ? 'italic' : k === 'k' ? 'link'
        : k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : k === 'y' && e.ctrlKey && !e.metaKey ? 'redo' : null;
      if (!cmd) return;
      e.preventDefault(); e.stopPropagation();
      run(cmd);
    });
    syncHistory();
    // Image uploads: the Image button, a drop and a paste send the file to the theme's upload view and put
    // its Markdown in the text. A placeholder holds the place meanwhile.
    var uploadTo = box.getAttribute('data-ga-md-upload'), maxSize = Number(box.getAttribute('data-ga-md-max')) || 0;
    var status = box.querySelector('[data-ga-md-status]'), picker = null, uploads = 0, pending = 0;
    var IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
    function say(text, bad) {
      if (!status) return;
      status.textContent = text || '';
      status.classList.toggle('is-error', !!bad);
    }
    function edit(text, from, to, mode) {
      viaCmd = true;
      try { ta.setRangeText(text, from, to, mode); fire(ta); } finally { viaCmd = false; }
    }
    function swap(mark, text) {
      var at = ta.value.indexOf(mark);
      if (at === -1) return false; // the placeholder was edited away: leave the text alone
      hist.record(snap(), false);
      edit(text, at, at + mark.length, 'preserve');
      return true;
    }
    function uploadImage(file) {
      if (IMAGE_TYPES.indexOf(file.type) === -1) { say('Only PNG, JPEG, GIF and WebP images can be uploaded.', true); return; }
      if (maxSize && file.size > maxSize) { say('The image is larger than ' + (Math.round(maxSize / 104857.6) / 10) + ' MB.', true); return; }
      var alt = String(file.name || 'image').replace(/\\.[^.]*$/, '').replace(/[\\[\\]\\s]+/g, ' ').trim() || 'image';
      var mark = '![Uploading ' + alt + '… #' + (++uploads) + ']()';
      hist.record(snap(), false);
      var s = ta.selectionStart, lead = s > 0 && ta.value.charAt(s - 1) !== '\\n' ? '\\n' : '';
      edit(lead + mark + '\\n', s, ta.selectionEnd, 'end');
      pending++; say('Uploading…');
      var form = new FormData(); form.append('file', file);
      var token = ta.form && ta.form.querySelector('[name="csrfmiddlewaretoken"]');
      fetch(uploadTo, { method: 'POST', body: form, credentials: 'same-origin', headers: { 'X-CSRFToken': token ? token.value : '', Accept: 'application/json' } })
        .then(function (res) {
          return res.json().then(function (data) { return { ok: res.ok, data: data }; }, function () { return { ok: false, data: {} }; });
        }, function () { return { ok: false, data: { error: 'The upload failed. Check your connection and try again.' } }; })
        .then(function (r) {
          pending--;
          if (r.ok && r.data && r.data.url) {
            swap(mark, '![' + alt + '](' + String(r.data.url).replace(/[()\\s]/g, encodeURIComponent) + ')');
            if (!pending) say('');
          } else {
            swap(mark + '\\n', '') || swap(mark, '');
            say((r.data && r.data.error) || 'The upload failed.', true);
          }
        });
    }
    function images(list) { return Array.prototype.filter.call(list || [], function (f) { return f.type.indexOf('image/') === 0; }); }
    if (uploadTo) {
      picker = document.createElement('input');
      picker.type = 'file'; picker.accept = IMAGE_TYPES.join(','); picker.multiple = true; picker.hidden = true;
      picker.setAttribute('aria-label', 'Upload images');
      box.appendChild(picker);
      picker.addEventListener('change', function () { ta.focus(); images(picker.files).forEach(uploadImage); picker.value = ''; });
      ta.addEventListener('dragover', function (e) {
        if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1) { e.preventDefault(); box.classList.add('is-drop'); }
      });
      ta.addEventListener('dragleave', function () { box.classList.remove('is-drop'); });
      ta.addEventListener('drop', function (e) {
        box.classList.remove('is-drop');
        var files = images(e.dataTransfer && e.dataTransfer.files);
        if (!files.length) return;
        e.preventDefault(); ta.focus(); files.forEach(uploadImage);
      });
      ta.addEventListener('paste', function (e) {
        var files = images(e.clipboardData && e.clipboardData.files);
        if (!files.length) return;
        e.preventDefault(); files.forEach(uploadImage);
      });
      var imageBtn = box.querySelector('[data-ga-md-cmd="image"]');
      if (imageBtn) { imageBtn.title = 'Upload image'; imageBtn.setAttribute('aria-label', 'Upload image'); }
    }
    function setTab(which) {
      tabs.forEach(function (t) { var on = t.getAttribute('data-ga-md-tab') === which; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
      var pv = which === 'preview';
      if (pv) {
        // The renderer escapes every character of the text before it adds markup, so this HTML holds no user HTML.
        preview.innerHTML = G.md.render(ta.value) || '<p class="ga-md-empty">Nothing to preview.</p>';
        preview.style.minHeight = ta.offsetHeight + 'px';
      }
      preview.hidden = !pv;
      ta.classList.toggle('hidden', pv);
      $('[data-ga-md-cmd]', box).forEach(function (b) { b.disabled = pv; });
      if (!pv) syncHistory();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { setTab(t.getAttribute('data-ga-md-tab')); });
      t.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault(); var n = tabs[(i + 1) % tabs.length]; n.focus(); n.click();
      });
    });
    ta.addEventListener('input', count);
    count();
  }


  // ---- related objects: change / add in a side drawer ----------------------------------------------
  function quote(v) { return String(v).replace(/[:/_#?;@&=+$,"[\\]<>%\\n\\\\]/g, function (ch) { var h = ch.charCodeAt(0).toString(16).toUpperCase(); return '_' + (h.length < 2 ? '0' + h : h); }); }
  function relatedSelect(wrap) { return wrap.querySelector('.ga-related-input select'); }
  function updateRelatedLinks(wrap) {
    var select = relatedSelect(wrap), value = select && !select.multiple ? select.value : '';
    $('[data-ga-related-link][data-href-template]', wrap).forEach(function (a) {
      if (value) { a.setAttribute('href', a.getAttribute('data-href-template').replace('__fk__', quote(value))); a.removeAttribute('aria-disabled'); }
      else { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); }
    });
  }
  var toasts = null;
  function toast(text) {
    if (!toasts) { toasts = el('div', 'ga-toasts'); toasts.setAttribute('role', 'status'); toasts.setAttribute('aria-live', 'polite'); document.body.appendChild(toasts); }
    var t = el('div', 'ga-toast');
    var mark = el('span', 'ga-toast-icon'); mark.appendChild(icon('check'));
    t.appendChild(mark); t.appendChild(el('span', null, text));
    toasts.appendChild(t);
    setTimeout(function () { t.classList.add('is-leaving'); setTimeout(function () { t.remove(); }, 300); }, 5000);
  }
  function applyResponse(select, data) {
    var options = Array.prototype.slice.call(select.options);
    if (data.action === 'add') {
      var existing = options.filter(function (o) { return o.value === data.value; })[0];
      if (!select.multiple) options.forEach(function (o) { o.selected = false; });
      if (existing) { existing.text = data.obj; existing.selected = true; }
      else select.appendChild(new Option(data.obj, data.value, true, true));
    } else if (data.action === 'change') {
      options.forEach(function (o) { if (o.value === data.value) { o.text = data.obj; if (data.newValue !== undefined) o.value = data.newValue; } });
    } else if (data.action === 'delete') {
      options.forEach(function (o) { if (o.value === data.value) o.remove(); });
    }
    fire(select);
  }
  var drawer = null;
  function closeDrawer(force) {
    if (!drawer) return;
    if (!force && drawer.dirty && !window.confirm('Discard the changes in this ' + drawer.model + '?')) return;
    var d = drawer; drawer = null;
    d.root.classList.remove('is-open');
    document.documentElement.classList.remove('ga-drawer-open');
    setTimeout(function () { d.root.remove(); }, 200);
    if (d.opener && d.opener.isConnected) d.opener.focus();
  }
  function openDrawer(wrap, link) {
    var select = relatedSelect(wrap), kind = link.getAttribute('data-ga-related-link');
    var href = link.getAttribute('href');
    if (!href) return;
    var url = href + (href.indexOf('?') === -1 ? '?' : '&') + wrap.getAttribute('data-popup-query');
    var model = wrap.getAttribute('data-model') || 'object', owner = wrap.getAttribute('data-owner'), field = wrap.getAttribute('data-field');
    var root = el('div', 'ga-drawer-root');
    var backdrop = el('div', 'ga-drawer-backdrop');
    var panel = el('section', 'ga-drawer');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'ga-drawer-title');
    var head = el('header', 'ga-drawer-head'), titles = el('div', 'min-w-0');
    var title = el('h2', 'ga-drawer-title', (kind === 'add' ? 'Add ' : 'Change ') + model); title.id = 'ga-drawer-title';
    var sub = el('p', 'ga-drawer-sub', 'for “' + field + '”' + (owner ? ' on this ' + owner : ''));
    titles.appendChild(title); titles.appendChild(sub);
    var x = el('button', 'ga-icon-btn ga-drawer-x'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.appendChild(icon('x'));
    head.appendChild(titles); head.appendChild(x);
    var body = el('div', 'ga-drawer-body');
    var frame = el('iframe', 'ga-drawer-frame'); frame.title = title.textContent; frame.src = url;
    var loading = el('p', 'ga-drawer-loading', 'Loading…');
    body.appendChild(loading); body.appendChild(frame);
    var foot = el('footer', 'ga-drawer-foot');
    var cancel = el('button', 'ga-btn ga-btn-secondary', 'Cancel'); cancel.type = 'button';
    var save = el('button', 'ga-btn ga-btn-primary', 'Save'); save.type = 'button'; save.disabled = true;
    foot.appendChild(cancel); foot.appendChild(save);
    panel.appendChild(head); panel.appendChild(body); panel.appendChild(foot);
    root.appendChild(backdrop); root.appendChild(panel);
    document.body.appendChild(root);
    drawer = { root: root, frame: frame, select: select, wrap: wrap, opener: link, model: model, kind: kind, dirty: false };
    document.documentElement.classList.add('ga-drawer-open');
    requestAnimationFrame(function () { root.classList.add('is-open'); });
    x.focus();
    backdrop.addEventListener('click', function () { closeDrawer(false); });
    x.addEventListener('click', function () { closeDrawer(false); });
    cancel.addEventListener('click', function () { closeDrawer(false); });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDrawer(false); }
      else if (e.key === 'Tab') {
        var f = [x, frame, cancel, save].filter(function (n) { return !n.disabled; });
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
    save.addEventListener('click', function () {
      var doc = frame.contentDocument, form = doc && doc.querySelector('form#post_form, form[data-ga-form]');
      if (!form) return;
      var btn = form.querySelector('button[name=_save], input[name=_save]');
      if (form.requestSubmit) form.requestSubmit(btn || undefined); else if (btn) btn.click(); else form.submit();
    });
    frame.addEventListener('load', function () {
      var doc = null;
      try { doc = frame.contentDocument; if (doc && doc.location.href === 'about:blank') doc = null; } catch (err) { doc = null; }
      if (!doc || !doc.body) {
        // Framing refused (X-Frame-Options): fall back to a popup window.
        closeDrawer(true);
        var win = window.open(url, 'ga_related_' + Date.now(), 'height=700,width=900,resizable=yes,scrollbars=yes');
        if (win) popups.push({ win: win, select: select, wrap: wrap, model: model }); else window.location.href = href;
        return;
      }
      loading.remove();
      doc.documentElement.classList.add('ga-in-drawer');
      var form = doc.querySelector('form#post_form, form[data-ga-form]');
      save.disabled = !form;
      if (drawer) drawer.dirty = false;
      doc.addEventListener('input', function () { if (drawer) drawer.dirty = true; });
      doc.addEventListener('change', function () { if (drawer) drawer.dirty = true; });
      doc.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !e.defaultPrevented && !doc.querySelector('.ga-picker-pop, details[data-ga-popover][open]')) { e.preventDefault(); closeDrawer(false); }
      });
      var first = doc.querySelector('.ga-errors input, [aria-invalid=true], form#post_form input:not([type=hidden]), form#post_form textarea, form#post_form select');
      if (first && first.focus) first.focus();
    });
  }
  var popups = [];
  function respond(target, data) {
    if (!target.select) return;
    applyResponse(target.select, data);
    updateRelatedLinks(target.wrap);
    var verb = data.action === 'add' ? (target.select.multiple ? 'was added' : 'was added and selected') : data.action === 'change' ? 'was changed' : 'was deleted';
    var model = target.model.charAt(0).toUpperCase() + target.model.slice(1);
    toast(model + ' “' + data.obj + '” ' + verb + '.');
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') return;
    if (drawer && drawer.wrap && e.source === drawer.frame.contentWindow && e.data.type === drawer.wrap.getAttribute('data-popup-message')) {
      var d = drawer;
      respond(d, e.data);
      closeDrawer(true);
      return;
    }
    for (var i = 0; i < popups.length; i++) {
      if (popups[i].win !== e.source || e.data.type !== popups[i].wrap.getAttribute('data-popup-message')) continue;
      respond(popups.splice(i, 1)[0], e.data);
      return;
    }
  });
  function enhanceRelated(wrap) {
    if (wrap.dataset.gaInit) return;
    wrap.dataset.gaInit = '1';
    var select = relatedSelect(wrap);
    if (select) select.addEventListener('change', function () { updateRelatedLinks(wrap); });
    wrap.addEventListener('click', function (e) {
      var a = e.target.closest('[data-ga-related-link][data-ga-drawer]');
      if (!a || !wrap.contains(a) || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      if (a.getAttribute('aria-disabled') === 'true') return;
      openDrawer(wrap, a);
    });
  }


  // ---- quick view: an object's details beside the change list (ModelAdmin.quickView) ---------------
  // Opened from a row's eye button or a click on the row's free space; ↑ ↓ move to the previous / next row.
  function quickRows() { return $('#result_list tr[data-ga-quick-url]'); }
  function openQuick(row) {
    if (drawer) closeDrawer(true);
    var rows = quickRows(), index = rows.indexOf(row);
    if (index < 0) return;
    var root = el('div', 'ga-drawer-root');
    var backdrop = el('div', 'ga-drawer-backdrop');
    var panel = el('section', 'ga-drawer is-quick');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', 'Quick view');
    var head = el('header', 'ga-drawer-head');
    var nav = el('div', 'ga-drawer-nav');
    var up = el('button', 'ga-icon-btn'); up.type = 'button'; up.setAttribute('aria-label', 'Previous'); up.appendChild(icon('chevron-up'));
    var down = el('button', 'ga-icon-btn'); down.type = 'button'; down.setAttribute('aria-label', 'Next'); down.appendChild(icon('chevron-down'));
    var where = el('span', 'ga-drawer-sub');
    nav.appendChild(up); nav.appendChild(down); nav.appendChild(where);
    var x = el('button', 'ga-icon-btn ga-drawer-x'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.appendChild(icon('x'));
    head.appendChild(nav); head.appendChild(x);
    var body = el('div', 'ga-drawer-body');
    var frame = el('iframe', 'ga-drawer-frame'); frame.title = 'Quick view';
    var loading = el('p', 'ga-drawer-loading', 'Loading…');
    body.appendChild(loading); body.appendChild(frame);
    panel.appendChild(head); panel.appendChild(body);
    root.appendChild(backdrop); root.appendChild(panel);
    document.body.appendChild(root);
    drawer = { root: root, frame: frame, select: null, wrap: null, opener: row.querySelector('[data-ga-quick-view]') || row, model: '', kind: 'quick', dirty: false };
    document.documentElement.classList.add('ga-drawer-open');
    function go(i) {
      rows = quickRows();
      if (i < 0 || i >= rows.length) return;
      rows.forEach(function (r) { r.classList.remove('is-peeked'); });
      index = i; rows[i].classList.add('is-peeked');
      rows[i].scrollIntoView({ block: 'nearest' });
      frame.src = rows[i].getAttribute('data-ga-quick-url');
      where.textContent = (i + 1) + ' of ' + rows.length + ' · ↑ ↓ to move';
      up.disabled = i === 0; down.disabled = i === rows.length - 1;
    }
    function close() { quickRows().forEach(function (r) { r.classList.remove('is-peeked'); }); closeDrawer(true); }
    function key(k) {
      if (k === 'ArrowUp') go(index - 1);
      else if (k === 'ArrowDown') go(index + 1);
      else if (k === 'Escape') close();
    }
    go(index);
    requestAnimationFrame(function () { root.classList.add('is-open'); });
    x.focus();
    backdrop.addEventListener('click', close);
    x.addEventListener('click', close);
    up.addEventListener('click', function () { go(index - 1); });
    down.addEventListener('click', function () { go(index + 1); });
    root.addEventListener('keydown', function (e) {
      if (['ArrowUp', 'ArrowDown', 'Escape'].indexOf(e.key) >= 0) { e.preventDefault(); e.stopPropagation(); key(e.key); }
    });
    frame.addEventListener('load', function () { loading.remove(); });
    drawer.quickKey = key;
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== window.location.origin || !e.data || e.data.type !== 'ga-quick-key') return;
    if (drawer && drawer.quickKey && e.source === drawer.frame.contentWindow) drawer.quickKey(e.data.key);
  });
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var t = e.target;
    var btn = t.closest && t.closest('[data-ga-quick-view]');
    var row = t.closest && t.closest('#result_list tr[data-ga-quick-url]');
    if (!row) return;
    // A click on the row itself, not on its links, buttons, checkboxes or menus, opens the quick view too.
    if (!btn && t.closest('a, button, input, select, textarea, label, summary, details')) return;
    if (window.getSelection && String(window.getSelection()).length) return;
    e.preventDefault();
    openQuick(row);
  });

  // ---- inside the quick-view frame: links open over the whole page; ↑ ↓ and Esc go to the drawer ---------
  if (document.body && document.body.classList.contains('ga-quick')) {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (a && !a.target) a.target = '_top';
    });
    document.addEventListener('keydown', function (e) {
      if (['ArrowUp', 'ArrowDown', 'Escape'].indexOf(e.key) < 0 || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (window.parent !== window) {
        e.preventDefault();
        window.parent.postMessage({ type: 'ga-quick-key', key: e.key }, window.location.origin);
      }
    });
  }

  // ---- row menus: the table scrolls sideways, so its menus are placed fixed over the page -------------
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!d.matches || !d.matches('.ga-row-menu') || !d.open) return;
    var list = d.querySelector('.ga-row-menu-list'), r = d.querySelector('summary').getBoundingClientRect();
    list.style.position = 'fixed';
    list.style.right = 'auto';
    var h = list.offsetHeight, w = list.offsetWidth;
    var top = r.bottom + 4 + h > window.innerHeight && r.top > h + 4 ? r.top - h - 4 : r.bottom + 4;
    list.style.top = top + 'px';
    list.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + 'px';
  }, true);
  window.addEventListener('scroll', function () { $('.ga-row-menu[open]').forEach(function (d) { d.open = false; }); }, { passive: true });

  // ---- multiple-choice filters: narrow the options as you type ------------------------------------
  document.addEventListener('input', function (e) {
    var input = e.target;
    if (!input.matches || !input.matches('[data-ga-filter-search]')) return;
    var q = input.value.trim().toLowerCase(), form = input.closest('form');
    $('.ga-filter-option', form).forEach(function (o) { o.hidden = q !== '' && (o.getAttribute('data-label') || '').indexOf(q) === -1; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-ga-filter-search]')) e.preventDefault();
  });
  // Range filters: leave empty bounds out of the URL (?views__lte=5, not ?views__gte=&views__lte=5).
  function dropEmpty(form) {
    $('.ga-filter-inputs input[name]', form).forEach(function (i) { if (!i.value.trim()) { i.disabled = true; setTimeout(function () { i.disabled = false; }, 0); } });
  }
  document.addEventListener('submit', function (e) { if (e.target.matches && e.target.matches('.ga-filter-form')) dropEmpty(e.target); }, true);
  document.addEventListener('htmx:configRequest', function (e) {
    var form = e.detail && e.detail.elt && e.detail.elt.closest && e.detail.elt.closest('.ga-filter-form');
    if (!form) return;
    $('.ga-filter-inputs input[name]', form).forEach(function (i) {
      if (!i.value.trim() && e.detail.parameters) { if (e.detail.parameters.delete) e.detail.parameters.delete(i.name); else delete e.detail.parameters[i.name]; }
    });
  });

  // ---- wiring: enhance on load and whenever the admin adds markup (inline rows, htmx swaps, drawers) ------
  function enhance(root) {
    if (!root || !root.querySelectorAll) return;
    $('input[type=date], input[type=time], input[type=datetime-local]', root).forEach(enhancePicker);
    if (root.matches && root.matches('input[type=date], input[type=time], input[type=datetime-local]')) enhancePicker(root);
    $('[data-ga-file]', root).forEach(enhanceFile);
    $('[data-ga-json]', root).forEach(enhanceJson);
    $('[data-ga-md]', root).forEach(enhanceMarkdown);
    $('[data-ga-related]', root).forEach(enhanceRelated);
    $('[data-ga-js-only]', root).forEach(function (n) { n.classList.remove('hidden'); });
  }
  function init() {
    $('[data-ga-save-kbd]').forEach(function (k) { k.textContent = isMac ? '⌘S' : 'Ctrl S'; });
    enhance(document);
    new MutationObserver(function (records) {
      records.forEach(function (r) { r.addedNodes.forEach(function (n) { if (n.nodeType === 1 && !n.closest('template')) enhance(n); }); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
`
