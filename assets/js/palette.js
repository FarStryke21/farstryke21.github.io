/*
 * palette.js — the ⌘K command palette.
 *
 * Opens on #cmdk-trigger, ⌘K / Ctrl+K, or "/" outside a text field. The
 * index (/search.json) is fetched on first open and cached. Filtering is
 * case-insensitive, multi-token substring matching over title, category,
 * tags and excerpt; title hits rank first. Quick actions (theme, CV, links)
 * are built in. Markup: _includes/command-palette.html.
 */
(function () {
  'use strict';

  var root = document.getElementById('cmdk');
  if (!root) { return; }

  var input = document.getElementById('cmdk-input');
  var list = document.getElementById('cmdk-list');
  var trigger = document.getElementById('cmdk-trigger');
  var html = document.documentElement;

  var GROUP_ORDER = ['Actions', 'Pages', 'Research', 'Projects', 'Blog', 'Writing'];
  var EMPTY_LIMIT = 5;

  var index = null;
  var loading = null;
  var results = [];
  var active = 0;
  var lastFocus = null;
  var closeTimer = 0;

  /* ---------------- data ---------------- */

  function currentTheme() {
    var set = html.getAttribute('data-theme');
    if (set === 'light' || set === 'dark') { return set; }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function actions() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    var items = [{
      category: 'Actions',
      title: 'Switch to ' + next + ' theme',
      excerpt: 'Toggle the colour scheme',
      keywords: 'theme dark light mode appearance colour color',
      run: function () {
        var btn = document.getElementById('theme-toggle');
        if (btn) { btn.click(); }
      }
    }];
    if (root.dataset.cv) {
      items.push({ category: 'Actions', title: 'Download CV (PDF)', excerpt: 'CV_Aman.pdf', keywords: 'cv resume pdf download curriculum vitae', url: root.dataset.cv, download: true });
    }
    if (root.dataset.github) {
      items.push({ category: 'Actions', title: 'GitHub', excerpt: 'Code and repositories', keywords: 'github code repos source', url: root.dataset.github, external: true });
    }
    if (root.dataset.scholar) {
      items.push({ category: 'Actions', title: 'Google Scholar', excerpt: 'Publications and citations', keywords: 'scholar papers publications citations', url: root.dataset.scholar, external: true });
    }
    if (root.dataset.email) {
      items.push({ category: 'Actions', title: 'Email Aman', excerpt: root.dataset.email, keywords: 'email contact mail reach', url: 'mailto:' + root.dataset.email });
    }
    return items;
  }

  function load() {
    if (index) { return Promise.resolve(index); }
    if (loading) { return loading; }
    loading = fetch(root.dataset.index, { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) { throw new Error('HTTP ' + res.status); }
        return res.json();
      })
      .then(function (data) {
        index = data.map(function (item) {
          item.hay = [item.title, item.category, (item.tags || []).join(' '), item.source || '', item.excerpt || '']
            .join(' ').toLowerCase();
          return item;
        });
        return index;
      })
      .catch(function () {
        index = [];
        loading = null;
        return index;
      });
    return loading;
  }

  /* ---------------- search ---------------- */

  function tokens(q) {
    return q.toLowerCase().split(/\s+/).filter(Boolean);
  }

  function search(q) {
    var toks = tokens(q);
    var pool = actions().map(function (a) {
      a.hay = (a.title + ' ' + a.category + ' ' + a.keywords + ' ' + a.excerpt).toLowerCase();
      return a;
    }).concat(index || []);

    var scored = [];
    pool.forEach(function (item, i) {
      var score = 0;
      if (toks.length) {
        var title = item.title.toLowerCase();
        for (var t = 0; t < toks.length; t++) {
          if (item.hay.indexOf(toks[t]) === -1) { return; }
          if (title.indexOf(toks[t]) === 0) { score += 4; }
          else if (title.indexOf(toks[t]) !== -1) { score += 2; }
          else { score += 1; }
        }
      }
      scored.push({ item: item, score: score, i: i });
    });

    /* Group in a fixed order; within a group, best score first. */
    var groups = {};
    scored.forEach(function (s) {
      (groups[s.item.category] = groups[s.item.category] || []).push(s);
    });

    var out = [];
    GROUP_ORDER.concat(Object.keys(groups).filter(function (g) {
      return GROUP_ORDER.indexOf(g) === -1;
    })).forEach(function (g) {
      var rows = groups[g];
      if (!rows) { return; }
      rows.sort(function (a, b) { return b.score - a.score || a.i - b.i; });
      if (!toks.length && g !== 'Actions' && g !== 'Pages') { rows = rows.slice(0, EMPTY_LIMIT); }
      out.push({ group: g, rows: rows.map(function (r) { return r.item; }) });
    });
    return out;
  }

  /* ---------------- render ---------------- */

  function highlight(el, text, toks) {
    if (!toks.length) { el.textContent = text; return; }
    var escaped = toks.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    var re = new RegExp('(' + escaped.join('|') + ')', 'ig');
    var last = 0;
    text.replace(re, function (m, _g, offset) {
      if (offset > last) { el.appendChild(document.createTextNode(text.slice(last, offset))); }
      var mark = document.createElement('mark');
      mark.textContent = m;
      el.appendChild(mark);
      last = offset + m.length;
      return m;
    });
    if (last < text.length) { el.appendChild(document.createTextNode(text.slice(last))); }
  }

  var ICONS = {
    Actions: 'M13 2L3 14h7l-1 8 10-12h-7z',
    Pages: 'M4 4h16v16H4zM4 9h16',
    Research: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
    Projects: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
    Blog: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
    Writing: 'M7 17L17 7M8 7h9v9'
  };

  function icon(cat) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'cmdk__icon');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICONS[cat] || ICONS.Pages);
    svg.appendChild(path);
    return svg;
  }

  function render() {
    var q = input.value.trim();
    var toks = tokens(q);
    var grouped = search(q);
    results = [];
    list.textContent = '';

    grouped.forEach(function (g) {
      var section = document.createElement('div');
      section.className = 'cmdk__group';
      section.setAttribute('role', 'group');

      var head = document.createElement('div');
      head.className = 'cmdk__group-label';
      head.textContent = g.group;
      head.id = 'cmdk-g-' + g.group.toLowerCase();
      section.setAttribute('aria-labelledby', head.id);
      section.appendChild(head);

      g.rows.forEach(function (item) {
        var idx = results.length;
        results.push(item);

        var opt = document.createElement('div');
        opt.className = 'cmdk__item';
        opt.id = 'cmdk-opt-' + idx;
        opt.setAttribute('role', 'option');
        opt.dataset.idx = idx;

        opt.appendChild(icon(item.category));

        var text = document.createElement('div');
        text.className = 'cmdk__text';
        var title = document.createElement('div');
        title.className = 'cmdk__title';
        highlight(title, item.title, toks);
        text.appendChild(title);
        if (item.excerpt) {
          var sub = document.createElement('div');
          sub.className = 'cmdk__sub';
          sub.textContent = item.excerpt;
          text.appendChild(sub);
        }
        opt.appendChild(text);

        var hint = document.createElement('span');
        hint.className = 'cmdk__hint';
        hint.setAttribute('aria-hidden', 'true');
        hint.textContent = item.external ? '↗' : '↵';
        opt.appendChild(hint);

        section.appendChild(opt);
      });
      list.appendChild(section);
    });

    if (!results.length) {
      var empty = document.createElement('p');
      empty.className = 'cmdk__empty';
      empty.textContent = index && !index.length && !loading
        ? 'Search index unavailable — try a quick action.'
        : 'No matches for “' + q + '”';
      list.appendChild(empty);
    }

    setActive(0, false);
  }

  function setActive(i, scroll) {
    if (!results.length) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    active = (i + results.length) % results.length;
    var opts = list.querySelectorAll('.cmdk__item');
    Array.prototype.forEach.call(opts, function (o) {
      var on = Number(o.dataset.idx) === active;
      o.classList.toggle('is-active', on);
      o.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on && scroll !== false) { o.scrollIntoView({ block: 'nearest' }); }
    });
    input.setAttribute('aria-activedescendant', 'cmdk-opt-' + active);
  }

  /* ---------------- open / close / run ---------------- */

  function isOpen() { return !root.hidden; }

  function open() {
    if (isOpen()) { return; }
    clearTimeout(closeTimer);
    lastFocus = document.activeElement;
    root.hidden = false;
    html.classList.add('cmdk-open');
    requestAnimationFrame(function () { root.classList.add('is-open'); });
    input.value = '';
    render();
    input.focus();
    load().then(function () { if (isOpen()) { render(); } });
  }

  function close() {
    if (!isOpen()) { return; }
    root.classList.remove('is-open');
    html.classList.remove('cmdk-open');
    closeTimer = setTimeout(function () { root.hidden = true; }, 160);
    if (lastFocus && lastFocus.focus) { lastFocus.focus(); }
  }

  function run(item, newTab) {
    if (!item) { return; }
    close();
    if (item.run) { item.run(); return; }
    if (!item.url) { return; }
    if (item.download) {
      var a = document.createElement('a');
      a.href = item.url;
      a.setAttribute('download', '');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    if (newTab || item.external) {
      window.open(item.url, '_blank', 'noopener');
    } else {
      window.location.href = item.url;
    }
  }

  /* ---------------- events ---------------- */

  input.addEventListener('input', render);

  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); setActive(0); }
    else if (e.key === 'Enter') { e.preventDefault(); run(results[active], e.metaKey || e.ctrlKey); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') { e.preventDefault(); setActive(active + (e.shiftKey ? -1 : 1)); }
  });

  list.addEventListener('mousemove', function (e) {
    var opt = e.target.closest('.cmdk__item');
    if (opt && Number(opt.dataset.idx) !== active) { setActive(Number(opt.dataset.idx), false); }
  });

  list.addEventListener('click', function (e) {
    var opt = e.target.closest('.cmdk__item');
    if (opt) { run(results[Number(opt.dataset.idx)], e.metaKey || e.ctrlKey); }
  });

  root.addEventListener('click', function (e) {
    if (e.target.hasAttribute('data-cmdk-close')) { close(); }
  });

  if (trigger) {
    trigger.addEventListener('click', function () { isOpen() ? close() : open(); });
  }

  function typingInField(el) {
    if (!el) { return false; }
    var tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  document.addEventListener('keydown', function (e) {
    var key = (e.key || '').toLowerCase();
    if (key === 'k' && (e.metaKey || e.ctrlKey) && !e.altKey) {
      e.preventDefault();
      isOpen() ? close() : open();
    } else if (key === '/' && !isOpen() && !typingInField(document.activeElement) && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      open();
    } else if (key === 'escape' && isOpen()) {
      close();
    }
  });

  /* Warm the index when the user shows intent, so the first open is instant. */
  if (trigger) {
    ['pointerenter', 'focus'].forEach(function (ev) {
      trigger.addEventListener(ev, function () { load(); }, { once: true });
    });
  }
})();
