// The theme's progressive-enhancement script, served at `<admin>/static/admin-theme.js` next to @ghuri/admin's
// admin.js (which still drives actions, inlines, prepopulated slugs, autocomplete and the searchable selects).
// Every page works without it. Browser state lives in localStorage under `ghuri.adminTheme.*`; the sidebar's
// scroll position and opened "Show more" lists live in sessionStorage, so each tab keeps its own.
import { ADMIN_THEME_LIB } from './lib'
import { ADMIN_THEME_WIDGETS_JS } from './widgets'

const SHELL_JS = `
(function () {
  'use strict';
  var KEY = 'ghuri.adminTheme.';
  var root = document.documentElement;
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  function $(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function load(k, d) { try { var v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }

  // ---- Light / Dark / Auto ------------------------------------------------------------------------
  function applyScheme(s) {
    if (s === 'light' || s === 'dark') root.setAttribute('data-theme', s); else root.removeAttribute('data-theme');
    $('[data-ga-theme]').forEach(function (b) { var on = b.getAttribute('data-ga-theme') === s; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    var names = { light: 'light', dark: 'dark', auto: 'follow the system' };
    $('[data-ga-theme-cycle]').forEach(function (b) {
      b.setAttribute('data-ga-current', s);
      b.title = 'Theme: ' + names[s] + ' (tap to change)';
      b.setAttribute('aria-label', 'Theme: ' + names[s] + '. Change theme');
      $('[data-ga-theme-icon]', b).forEach(function (i) { i.classList.toggle('hidden', i.getAttribute('data-ga-theme-icon') !== s); });
    });
  }
  function initScheme() {
    var s = 'auto'; try { s = localStorage.getItem(KEY + 'scheme') || 'auto'; } catch (e) {}
    applyScheme(s);
    $('[data-ga-js-only]').forEach(function (el) { el.classList.remove('hidden'); });
    function setScheme(v) {
      try { if (v === 'auto') localStorage.removeItem(KEY + 'scheme'); else localStorage.setItem(KEY + 'scheme', v); } catch (e) {}
      applyScheme(v);
    }
    $('[data-ga-theme-cycle]').forEach(function (b) {
      b.addEventListener('click', function () {
        var order = ['light', 'dark', 'auto'];
        setScheme(order[(order.indexOf(b.getAttribute('data-ga-current') || 'auto') + 1) % 3]);
      });
    });
    $('[data-ga-theme]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-ga-theme');
        try { if (v === 'auto') localStorage.removeItem(KEY + 'scheme'); else localStorage.setItem(KEY + 'scheme', v); } catch (e) {}
        applyScheme(v);
      });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var all = $('[data-ga-theme]', b.parentNode), i = all.indexOf(b);
        var next = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
        e.preventDefault(); next.focus(); next.click();
      });
    });
  }

  // ---- drawer (below lg) -------------------------------------------------------------------------
  function setNav(open) {
    root.classList.toggle('ga-nav-open', open);
    $('[data-ga-sidebar-toggle]').forEach(function (b) { b.setAttribute('aria-expanded', String(open)); });
  }
  function initDrawer() {
    var sidebar = document.getElementById('ga-sidebar');
    if (!sidebar) return;
    sidebar.setAttribute('tabindex', '-1');
    $('[data-ga-sidebar-toggle]').forEach(function (b) {
      b.addEventListener('click', function () { setNav(true); sidebar.focus({ preventScroll: true }); });
    });
    $('[data-ga-sidebar-close]').forEach(function (b) {
      b.addEventListener('click', function () { setNav(false); var t = document.querySelector('[data-ga-sidebar-toggle]'); if (t) t.focus(); });
    });
    $('[data-ga-open-user-menu]').forEach(function (b) {
      b.addEventListener('click', function () {
        setNav(true);
        var menu = document.querySelector('[data-ga-user-menu]');
        if (menu) { menu.open = true; var s = menu.querySelector('summary'); if (s) s.focus(); }
      });
    });
  }

  // ---- sidebar scroll: kept from page to page, per tab ----------------------------------------------
  // Runs after the apps and pins are restored, because both change the list's height.
  function initNavScroll() {
    var box = document.querySelector('.ga-sidebar-scroll');
    if (!box) return;
    var saved = null;
    try { saved = sessionStorage.getItem(KEY + 'navScroll'); } catch (e) {}
    if (saved !== null && !isNaN(parseInt(saved, 10))) box.scrollTop = parseInt(saved, 10);
    // Only moves the list when the current page's item is out of sight (a link followed from the page itself).
    var current = box.querySelector('.ga-nav [aria-current="page"]');
    if (current && current.scrollIntoView) current.scrollIntoView({ block: 'nearest' });
    function remember() { try { sessionStorage.setItem(KEY + 'navScroll', String(Math.round(box.scrollTop))); } catch (e) {} }
    var timer = null;
    box.addEventListener('scroll', function () { if (timer) clearTimeout(timer); timer = setTimeout(remember, 100); }, { passive: true });
    window.addEventListener('pagehide', remember);
  }

  // ---- nav: remembered app state, pins -------------------------------------------------------------
  function initNavState() {
    var state = load('apps', {});
    $('details[data-ga-app]').forEach(function (d) {
      var label = d.getAttribute('data-ga-app');
      if (d.hasAttribute('data-ga-current')) d.open = true;
      else if (label in state) d.open = !!state[label];
      d.addEventListener('toggle', function () { state[label] = d.open; save('apps', state); });
    });
    initNavMore();
  }
  // "Show N more" stays open from page to page (per tab), until its app is collapsed.
  function initNavMore() {
    var more = {};
    try { more = JSON.parse(sessionStorage.getItem(KEY + 'navMore') || '{}') || {}; } catch (e) {}
    function keep() { try { sessionStorage.setItem(KEY + 'navMore', JSON.stringify(more)); } catch (e) {} }
    $('details[data-ga-app]').forEach(function (app) {
      var label = app.getAttribute('data-ga-app');
      var d = app.querySelector('details.ga-nav-more');
      if (!d) { if (more[label]) { delete more[label]; keep(); } return; }
      if (more[label]) {
        d.open = true;
        // The server lifted the current page's item out of the hidden list; with the list open it goes back
        // to its own place, so the rows stay where they were when it was clicked.
        var at = parseInt(d.getAttribute('data-ga-current-at'), 10);
        var holder = d.parentNode, lifted = holder && holder.previousElementSibling, list = d.querySelector('ul');
        if (!isNaN(at) && lifted && list) list.insertBefore(lifted, list.children[at] || null);
      }
      d.addEventListener('toggle', function () { if (d.open) more[label] = true; else delete more[label]; keep(); });
      app.addEventListener('toggle', function (e) { if (e.target === app && !app.open && d.open) d.open = false; });
    });
  }
  function initPins() {
    var section = document.getElementById('ga-nav-pinned');
    if (!section) return;
    var list = section.querySelector('[data-ga-pinned-list]');
    var pins = load('pins', []);
    function render() {
      list.innerHTML = '';
      pins.forEach(function (key) {
        var src = document.querySelector('.ga-nav-apps [data-key="' + key + '"], .ga-nav-simple [data-key="' + key + '"]');
        if (!src) return;
        var li = src.cloneNode(true);
        li.removeAttribute('data-ga-nav-item');
        var a = li.querySelector('a'); if (a) a.removeAttribute('aria-current');
        list.appendChild(li);
      });
      section.classList.toggle('hidden', !list.children.length);
      $('[data-ga-pin]').forEach(function (b) {
        var on = pins.indexOf(b.getAttribute('data-ga-pin')) !== -1;
        var name = b.closest('li').getAttribute('data-name');
        b.classList.remove('hidden');
        b.setAttribute('aria-pressed', String(on));
        b.setAttribute('aria-label', (on ? 'Unpin ' : 'Pin ') + name);
        b.classList.toggle('is-pinned', on);
      });
    }
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ga-pin]');
      if (!b) return;
      e.preventDefault();
      var key = b.getAttribute('data-ga-pin'), i = pins.indexOf(key);
      if (i === -1) pins.push(key); else pins.splice(i, 1);
      save('pins', pins); render();
    });
    render();
  }

  // ---- nav search (⌘K) -------------------------------------------------------------------------------
  function initNavSearch() {
    var input = document.getElementById('ga-nav-search');
    var results = document.getElementById('ga-nav-results');
    var nav = document.getElementById('ga-nav');
    if (!input || !results || !nav) return;
    var list = results.querySelector('[data-ga-results-list]');
    var count = results.querySelector('[data-ga-results-count]');
    var empty = results.querySelector('[data-ga-results-empty]');
    var hint = document.querySelector('[data-ga-results-hint]');
    var kbd = document.querySelector('.ga-nav-search-kbd');
    if (kbd && !isMac) kbd.textContent = 'Ctrl K';
    var items = [], seen = {};
    $('[data-ga-nav-item]').forEach(function (li) {
      var key = li.getAttribute('data-key');
      if (seen[key] || !li.getAttribute('data-url')) return;
      seen[key] = 1;
      var svg = li.querySelector('.ga-nav-icon');
      items.push({ key: key, name: li.getAttribute('data-name'), app: li.getAttribute('data-app'), url: li.getAttribute('data-url'), svg: svg ? svg.outerHTML : '' });
    });
    var active = -1, shown = [];
    function setActive(i) {
      var opts = $('[role=option]', list);
      if (opts[active]) opts[active].classList.remove('is-active');
      active = i;
      if (opts[active]) { opts[active].classList.add('is-active'); input.setAttribute('aria-activedescendant', opts[active].id); opts[active].scrollIntoView({ block: 'nearest' }); }
      else input.removeAttribute('aria-activedescendant');
    }
    function run() {
      var q = input.value.trim().toLowerCase();
      var on = q !== '';
      nav.classList.toggle('hidden', on);
      results.classList.toggle('hidden', !on);
      if (hint) hint.classList.toggle('hidden', !on);
      input.setAttribute('aria-expanded', String(on));
      if (!on) { list.innerHTML = ''; return; }
      shown = items.filter(function (it) { return it.name.toLowerCase().indexOf(q) !== -1 || it.app.toLowerCase().indexOf(q) !== -1; });
      shown.sort(function (a, b) { return (a.name.toLowerCase().indexOf(q) === -1) - (b.name.toLowerCase().indexOf(q) === -1); });
      count.textContent = shown.length + (shown.length === 1 ? ' match' : ' matches');
      empty.classList.toggle('hidden', shown.length > 0);
      list.innerHTML = '';
      shown.forEach(function (it, i) {
        var li = document.createElement('li');
        li.id = 'ga-nav-opt-' + i; li.setAttribute('role', 'option'); li.className = 'ga-nav-result';
        var a = document.createElement('a'); a.href = it.url; a.tabIndex = -1;
        a.innerHTML = it.svg + '<span class="min-w-0"><span class="ga-nav-result-name"></span><span class="ga-nav-result-app"></span></span>';
        a.querySelector('.ga-nav-result-name').textContent = it.name;
        a.querySelector('.ga-nav-result-app').textContent = it.app;
        li.appendChild(a); list.appendChild(li);
      });
      active = -1; setActive(shown.length ? 0 : -1);
    }
    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (shown.length) setActive((active + 1) % shown.length); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) setActive((active - 1 + shown.length) % shown.length); }
      else if (e.key === 'Enter') { if (shown[active]) { e.preventDefault(); location.href = shown[active].url; } }
      else if (e.key === 'Escape') { if (input.value) { e.preventDefault(); e.stopPropagation(); input.value = ''; run(); } }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (window.matchMedia('(max-width: 63.99rem)').matches) setNav(true);
        input.focus(); input.select();
      }
    });
  }

  // ---- popovers (<details data-ga-popover>) ---------------------------------------------------------
  function closePopovers(except) {
    $('details[data-ga-popover][open]').forEach(function (d) { if (d !== except && !d.contains(except)) d.open = false; });
  }
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (d && d.matches && d.matches('details[data-ga-popover]') && d.open) closePopovers(d);
  }, true);
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('details[data-ga-popover], .ga-picker-pop')) closePopovers(null);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = $('details[data-ga-popover][open]').pop();
    if (open) { open.open = false; var s = open.querySelector('summary'); if (s) s.focus(); return; }
    if (root.classList.contains('ga-nav-open')) { setNav(false); var t = document.querySelector('[data-ga-sidebar-toggle]'); if (t) t.focus(); }
  });

  // ---- messages ------------------------------------------------------------------------------------
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ga-dismiss]');
    if (!b) return;
    var m = b.closest('[data-ga-message]'); if (!m) return;
    var list = m.parentNode; m.remove();
    if (list && !list.children.length) list.remove();
  });

  // ---- changelist selection (delegated, so it survives htmx swaps) ----------------------------------
  function updateSelection() {
    var form = document.getElementById('changelist-form');
    if (!form) return;
    var boxes = $('input.action-select', form), n = boxes.filter(function (b) { return b.checked; }).length;
    boxes.forEach(function (b) { var tr = b.closest('tr'); if (tr) tr.classList.toggle('selected', b.checked); });
    form.setAttribute('data-selected', String(n));
    var toggle = document.getElementById('action-toggle');
    if (toggle) { toggle.checked = n > 0 && n === boxes.length; toggle.indeterminate = n > 0 && n < boxes.length; }
    $('.action-counter', form).forEach(function (c) { if (!c.classList.contains('hidden')) c.textContent = n + ' of ' + boxes.length + ' selected'; });
    $('.actions .question', form).forEach(function (q) { var all = q.parentNode.querySelector('.all'); if (!all || all.classList.contains('hidden')) q.classList.toggle('hidden', !(n === boxes.length && n > 0)); });
    $('[data-ga-clear-selection]', form).forEach(function (b) { b.classList.toggle('hidden', n === 0); });
  }
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t.matches) return;
    if (t.matches('#action-toggle')) {
      $('#changelist-form input.action-select').forEach(function (b) { b.checked = t.checked; });
      updateSelection();
    } else if (t.matches('#changelist-form input.action-select')) updateSelection();
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ga-clear-selection]');
    if (b) {
      e.preventDefault();
      $('#changelist-form input.action-select').forEach(function (x) { x.checked = false; });
      $('#changelist-form input.select-across').forEach(function (x) { x.value = '0'; });
      $('#changelist-form .actions .all').forEach(function (x) { x.classList.add('hidden'); });
      $('#changelist-form .action-counter').forEach(function (x) { x.classList.remove('hidden'); });
      updateSelection();
      return;
    }
    var q = e.target.closest && e.target.closest('#changelist-form .actions .question a');
    if (q && !q.dataset.gaHandled) {
      e.preventDefault();
      $('#changelist-form input.select-across').forEach(function (x) { x.value = '1'; });
      $('#changelist-form .actions .all').forEach(function (x) { x.classList.remove('hidden'); });
      $('#changelist-form .actions .question').forEach(function (x) { x.classList.add('hidden'); });
      $('#changelist-form .action-counter').forEach(function (x) { x.classList.add('hidden'); });
    }
  });

  // ---- tabs ---------------------------------------------------------------------------------------
  function initTabs() {
    $('[data-ga-tabs]').forEach(function (list) {
      var tabs = $('[role=tab]', list);
      function select(tab, focus) {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
          var panel = document.getElementById(t.getAttribute('aria-controls'));
          if (panel) panel.hidden = !on;
        });
        if (focus) tab.focus();
      }
      list.classList.remove('hidden');
      tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { select(t, false); });
        t.addEventListener('keydown', function (e) {
          var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
          if (j === null) return;
          e.preventDefault(); select(tabs[(j + tabs.length) % tabs.length], true);
        });
      });
      select(list.querySelector('[data-ga-initial]') || tabs[0], false);
    });
  }

  // ---- change forms: unsaved changes, ⌘S ------------------------------------------------------------
  function initForms() {
    var form = document.querySelector('form[data-ga-form]');
    $('[data-ga-save-kbd]').forEach(function (k) { k.textContent = isMac ? '⌘S' : 'Ctrl S'; });
    if (!form) return;
    var dirty = false, submitting = false;
    var pill = document.querySelector('[data-ga-dirty]');
    function mark() { if (dirty) return; dirty = true; if (pill) pill.classList.remove('hidden'); }
    form.addEventListener('input', function (e) { if (!e.target.closest('[data-ga-no-dirty]')) mark(); });
    form.addEventListener('change', function (e) { if (!e.target.closest('[data-ga-no-dirty]')) mark(); });
    form.addEventListener('submit', function () { submitting = true; });
    window.addEventListener('beforeunload', function (e) { if (dirty && !submitting) { e.preventDefault(); e.returnValue = ''; } });
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        var btn = form.querySelector('button[name=_save], input[name=_save], button[type=submit]');
        if (form.requestSubmit) form.requestSubmit(btn || undefined); else if (btn) btn.click(); else form.submit();
      }
    });
  }

  // ---- multi-select chips (filter_horizontal / filter_vertical / select-multiple) --------------------
  function initChips(scope) {
    $('.ga-widget select[multiple]', scope).forEach(function (select) {
      if (select.disabled || select.dataset.gaChips || select.closest('.autocomplete-widget')) return;
      select.dataset.gaChips = '1';
      var widget = select.closest('.ga-widget');
      var label = document.querySelector('label[for="' + select.id + '"]');
      var noun = label ? label.textContent.trim().toLowerCase() : 'options';
      var box = document.createElement('div'); box.className = 'ga-chips';
      var chips = document.createElement('span'); chips.className = 'ga-chips-list';
      var input = document.createElement('input');
      input.type = 'text'; input.className = 'ga-chips-input'; input.placeholder = 'Search ' + noun + '…';
      input.setAttribute('role', 'combobox'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-autocomplete', 'list');
      input.setAttribute('aria-label', label ? 'Add ' + noun : 'Add an option');
      input.setAttribute('form', 'ghuri-no-submit'); input.setAttribute('data-ga-no-dirty', '');
      var pop = document.createElement('ul'); pop.className = 'ga-chips-pop ga-popover hidden'; pop.setAttribute('role', 'listbox');
      pop.id = select.id + '_chips'; input.setAttribute('aria-controls', pop.id);
      box.appendChild(chips); box.appendChild(input); box.appendChild(pop);
      var holder = select.closest('.selector') || select;
      holder.parentNode.insertBefore(box, holder);
      holder.classList.add('ga-chips-source');
      $('.help', widget).forEach(function (h) { h.textContent = 'Pick as many as you need.'; widget.appendChild(h); });
      var active = -1, opts = [];
      function sync() {
        chips.innerHTML = '';
        Array.prototype.forEach.call(select.options, function (o) {
          if (!o.selected) return;
          var c = document.createElement('span'); c.className = 'ga-chip';
          var t = document.createElement('span'); t.textContent = o.text;
          var x = document.createElement('button'); x.type = 'button'; x.className = 'ga-chip-x'; x.setAttribute('aria-label', 'Remove ' + o.text); x.innerHTML = '&times;';
          x.addEventListener('click', function () { o.selected = false; changed(); input.focus(); });
          c.appendChild(t); c.appendChild(x); chips.appendChild(c);
        });
      }
      function changed() { select.dispatchEvent(new Event('change', { bubbles: true })); sync(); render(); }
      function render() {
        var q = input.value.trim().toLowerCase();
        opts = Array.prototype.filter.call(select.options, function (o) { return !o.selected && (q === '' || o.text.toLowerCase().indexOf(q) !== -1); });
        pop.innerHTML = '';
        opts.slice(0, 100).forEach(function (o, i) {
          var li = document.createElement('li'); li.setAttribute('role', 'option'); li.id = pop.id + '_' + i; li.textContent = o.text;
          li.addEventListener('mousedown', function (e) { e.preventDefault(); o.selected = true; input.value = ''; changed(); });
          pop.appendChild(li);
        });
        if (!opts.length) { var n = document.createElement('li'); n.className = 'ga-chips-note'; n.textContent = q ? 'No matches' : 'Everything is selected'; pop.appendChild(n); }
        setActive(opts.length ? 0 : -1);
      }
      function setActive(i) {
        var items = $('[role=option]', pop);
        if (items[active]) items[active].classList.remove('is-active');
        active = i;
        if (items[active]) { items[active].classList.add('is-active'); input.setAttribute('aria-activedescendant', items[active].id); items[active].scrollIntoView({ block: 'nearest' }); }
      }
      function open() { if (!pop.classList.contains('hidden')) return; render(); pop.classList.remove('hidden'); input.setAttribute('aria-expanded', 'true'); }
      function close() { pop.classList.add('hidden'); input.setAttribute('aria-expanded', 'false'); }
      input.addEventListener('focus', open);
      input.addEventListener('blur', function () { setTimeout(close, 100); });
      input.addEventListener('input', function () { open(); render(); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); open(); if (opts.length) setActive((active + 1) % Math.min(opts.length, 100)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (opts.length) setActive((active - 1 + Math.min(opts.length, 100)) % Math.min(opts.length, 100)); }
        else if (e.key === 'Enter') { e.preventDefault(); if (opts[active]) { opts[active].selected = true; input.value = ''; changed(); } }
        else if (e.key === 'Escape') { if (!pop.classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); close(); } }
        else if (e.key === 'Backspace' && input.value === '') {
          var sel = Array.prototype.filter.call(select.options, function (o) { return o.selected; });
          if (sel.length) { sel[sel.length - 1].selected = false; changed(); }
        }
      });
      box.addEventListener('mousedown', function (e) { if (e.target === box || e.target === chips) { e.preventDefault(); input.focus(); } });
      select.addEventListener('change', function (e) { if (e.isTrusted || !box.contains(document.activeElement)) sync(); });
      sync();
    });
  }

  // A filter popover that would run past the right edge opens from the chip's right side instead
  // (an active filter makes its chip wider and pushes the ones after it towards the edge).
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!d || !d.open || !d.querySelector) return;
    var m = d.querySelector('.ga-filter-menu');
    if (!m) return;
    m.classList.remove('ga-menu-end');
    if (m.getBoundingClientRect().right > document.documentElement.clientWidth - 8) m.classList.add('ga-menu-end');
  }, true);

  // ---- change list summary: hidden per model, across the in-place list updates -------------------------
  function initSummary() {
    var d = document.getElementById('ga-list-summary');
    if (!d || d.getAttribute('data-ga-ready')) return;
    d.setAttribute('data-ga-ready', '1');
    var key = d.getAttribute('data-ga-summary') || '';
    var hidden = load('summaryHidden', {});
    if (hidden[key]) d.open = false;
    d.addEventListener('toggle', function () {
      var h = load('summaryHidden', {});
      if (d.open) delete h[key]; else h[key] = 1;
      save('summaryHidden', h);
    });
  }

  function init() {
    initScheme(); initDrawer(); initNavState(); initPins(); initNavScroll(); initNavSearch(); initTabs(); initForms(); initChips(document); initSummary();
    updateSelection();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  document.addEventListener('htmx:afterSettle', function () { updateSelection(); initChips(document); initSummary(); });
})();
`

/**
 * The theme's script, served at `<admin>/static/admin-theme.js`: the pure helpers (ADMIN_THEME_LIB), the shell and
 * the form widgets.
 */
export const ADMIN_THEME_JS: string = [ADMIN_THEME_LIB, SHELL_JS, ADMIN_THEME_WIDGETS_JS].join('\n')
