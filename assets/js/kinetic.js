/*
 * kinetic.js — motion layer for the site.
 *
 *   1. Hero canvas: a 3-link planar arm solving analytic IK toward a
 *      spring-damped target. Follows the pointer over .hero-stage, otherwise
 *      patrols a figure-8. Theme-aware, DPR-correct, pauses off-screen, and
 *      draws a single still frame under prefers-reduced-motion.
 *   2. Cursor spotlight: sets --mx / --my on [data-spotlight] and .card.
 *   3. Scroll reveal: adds .is-visible to [data-reveal] (optional
 *      data-reveal-delay in ms). CSS only hides these under html.js-kinetic,
 *      with a timed failsafe, so content is never stranded if this fails.
 *   4. Mobile drawer toggle and the top scroll-progress bar.
 *
 * Loaded as an external file so the compress layout never touches it.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  /* ------------------------------------------------------------------ */
  /* Theme palette, read from CSS custom properties                      */
  /* ------------------------------------------------------------------ */

  function readPalette() {
    var cs = getComputedStyle(root);
    function v(name, fallback) {
      var value = cs.getPropertyValue(name).trim();
      return value || fallback;
    }
    return {
      text: v('--text', '#12151c'),
      muted: v('--text-muted', '#525a69'),
      faint: v('--text-faint', '#7d8594'),
      border: v('--border-strong', '#c6cbd6'),
      surface: v('--surface', '#fcfcfd'),
      accent: v('--accent', '#b01b2e'),
      accent2: v('--accent-2', '#0284c7')
    };
  }

  function onThemeChange(callback) {
    if (window.MutationObserver) {
      new MutationObserver(callback).observe(root, {
        attributes: true,
        attributeFilter: ['data-theme']
      });
    }
    if (darkQuery) {
      if (darkQuery.addEventListener) { darkQuery.addEventListener('change', callback); }
      else if (darkQuery.addListener) { darkQuery.addListener(callback); }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 1. Hero IK canvas                                                   */
  /* ------------------------------------------------------------------ */

  function initHeroCanvas() {
    var canvas = document.getElementById('hero-canvas');
    var stage = canvas && canvas.closest('.hero-stage');
    if (!canvas || !stage || !canvas.getContext) { return; }

    var ctx = canvas.getContext('2d');
    var palette = readPalette();
    var W = 0, H = 0, dpr = 1;
    var base = { x: 0, y: 0 };
    var L1 = 0, L2 = 0, L3 = 0;
    var target = { x: 0, y: 0, vx: 0, vy: 0 };
    var patrolC = { x: 0, y: 0, ax: 0, ay: 0 };
    var portrait = stage.querySelector('.portrait-frame');
    var goal = { x: 0, y: 0 };
    var pointer = null;
    var trail = [];
    var TRAIL_MAX = 90;
    var running = false;
    var visible = true;
    var rafId = 0;
    var last = 0;
    var t = 0;

    /* Layout: base sits right-of-centre so the arm frames the text rather
       than running through it. On narrow screens it moves down and right. */
    function layout() {
      var rect = canvas.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var narrow = W < 768 || !portrait;
      var reach;
      if (narrow) {
        /* Stacked layout: tuck the base bottom-right, sweep behind the text. */
        reach = Math.min(H * 0.45, W * 0.6);
        base.x = W * 0.84;
        base.y = H * 0.96;
        patrolC.x = base.x - reach * 0.45;
        patrolC.y = base.y - reach * 0.6;
        patrolC.ax = reach * 0.35;
        patrolC.ay = reach * 0.18;
      } else {
        /* Desktop: plant the base just below-left of the portrait card and
           work the open band between the text column and the card, so the
           arm is never hidden behind the photo. */
        var pr = portrait.getBoundingClientRect();
        var left = pr.left - rect.left;
        var top = pr.top - rect.top;
        reach = Math.min(pr.height * 1.05, 380);
        base.x = left - 18;
        base.y = top + pr.height + 70;
        patrolC.x = left - reach * 0.24;
        patrolC.y = top + pr.height * 0.8;
        patrolC.ax = reach * 0.2;
        patrolC.ay = reach * 0.24;
      }
      L1 = reach * 0.46;
      L2 = reach * 0.38;
      L3 = reach * 0.16;
      if (!target.x) {
        patrol(0);
        target.x = goal.x;
        target.y = goal.y;
      }
    }

    /* Figure-8 inspection sweep inside the reachable workspace. */
    function patrol(time) {
      goal.x = patrolC.x + Math.sin(time * 0.45) * patrolC.ax;
      goal.y = patrolC.y + Math.sin(time * 0.9) * patrolC.ay;
    }

    /* Analytic IK. The tool link keeps a fixed approach direction (pointing
       away from the base), so the wrist position is known and the first two
       links reduce to the classic 2-link solution. */
    function solve(px, py) {
      var dx = px - base.x;
      var dy = py - base.y;
      var phi = Math.atan2(dy, dx);
      var wx = px - L3 * Math.cos(phi);
      var wy = py - L3 * Math.sin(phi);

      var rx = wx - base.x;
      var ry = wy - base.y;
      var d = Math.sqrt(rx * rx + ry * ry);
      var minR = Math.abs(L1 - L2) + 2;
      var maxR = L1 + L2 - 1;
      if (d > maxR || d < minR) {
        var clamped = Math.max(minR, Math.min(maxR, d));
        var s = clamped / (d || 1);
        rx *= s;
        ry *= s;
        d = clamped;
        wx = base.x + rx;
        wy = base.y + ry;
      }

      var cos2 = (d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2);
      cos2 = Math.max(-1, Math.min(1, cos2));
      var q2 = -Math.acos(cos2);               /* elbow-up */
      var q1 = Math.atan2(ry, rx) - Math.atan2(L2 * Math.sin(q2), L1 + L2 * Math.cos(q2));

      var ex = base.x + L1 * Math.cos(q1);
      var ey = base.y + L1 * Math.sin(q1);

      return {
        q1: q1,
        q2: q2,
        phi: phi,
        elbow: { x: ex, y: ey },
        wrist: { x: wx, y: wy },
        tool: { x: wx + L3 * Math.cos(phi), y: wy + L3 * Math.sin(phi) }
      };
    }

    function step(dt) {
      t += dt;
      if (pointer) {
        goal.x = pointer.x;
        goal.y = pointer.y;
      } else {
        patrol(t);
      }
      /* Critically-damped-ish spring toward the goal. */
      var k = pointer ? 60 : 28;
      var c = pointer ? 13 : 9;
      target.vx += (k * (goal.x - target.x) - c * target.vx) * dt;
      target.vy += (k * (goal.y - target.y) - c * target.vy) * dt;
      target.x += target.vx * dt;
      target.y += target.vy * dt;
    }

    function drawGrid() {
      var spacing = 40;
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.faint;
      ctx.globalAlpha = 0.07;
      ctx.beginPath();
      for (var x = (base.x % spacing); x < W; x += spacing) {
        ctx.moveTo(Math.round(x) + 0.5, 0);
        ctx.lineTo(Math.round(x) + 0.5, H);
      }
      for (var y = (base.y % spacing); y < H; y += spacing) {
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(W, Math.round(y) + 0.5);
      }
      ctx.stroke();

      /* Polar workspace rings around the base. */
      var reach = L1 + L2 + L3;
      ctx.globalAlpha = 0.14;
      ctx.setLineDash([2, 6]);
      for (var i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.arc(base.x, base.y, reach * i / 4, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      /* Angular ticks every 15 degrees on the outer ring. */
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      for (var a = 0; a <= 12; a++) {
        var ang = Math.PI + a * Math.PI / 12;
        var r0 = reach;
        var r1 = reach + (a % 3 === 0 ? 10 : 5);
        ctx.moveTo(base.x + r0 * Math.cos(ang), base.y + r0 * Math.sin(ang));
        ctx.lineTo(base.x + r1 * Math.cos(ang), base.y + r1 * Math.sin(ang));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function drawTrail() {
      if (trail.length < 2) { return; }
      ctx.lineCap = 'round';
      for (var i = 1; i < trail.length; i++) {
        var f = i / trail.length;
        ctx.globalAlpha = f * 0.85;
        ctx.strokeStyle = f > 0.5 ? palette.accent : palette.accent2;
        ctx.lineWidth = 0.6 + f * 2.2;
        ctx.beginPath();
        var p0 = trail[i - 1];
        var p1 = trail[i];
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function joint(x, y, r) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = palette.surface;
      ctx.fill();
      ctx.stroke();
    }

    /* Arc from one direction to another, always the short way round. */
    function angleTick(x, y, from, to, r) {
      var delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.accent2;
      ctx.beginPath();
      ctx.arc(x, y, r, from, from + delta, delta < 0);
      ctx.stroke();
      ctx.restore();
    }

    function drawArm(sol) {
      var tool = sol.tool;

      /* Sensor cone from the tool tip. */
      var cone = Math.PI / 9;
      var range = L3 * 2.6;
      var grad = ctx.createRadialGradient(tool.x, tool.y, 0, tool.x, tool.y, range);
      grad.addColorStop(0, palette.accent2);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(tool.x, tool.y);
      ctx.arc(tool.x, tool.y, range, sol.phi - cone, sol.phi + cone);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = palette.accent2;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(tool.x, tool.y, range * 0.8, sol.phi - cone, sol.phi + cone);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      /* Base plate. */
      ctx.strokeStyle = palette.muted;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(base.x - 26, base.y + 10);
      ctx.lineTo(base.x + 26, base.y + 10);
      ctx.stroke();
      ctx.beginPath();
      for (var h = -22; h <= 22; h += 8) {
        ctx.moveTo(base.x + h, base.y + 10);
        ctx.lineTo(base.x + h - 6, base.y + 17);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      /* Links: soft wide underlay, then a crisp core line. */
      var pts = [base, sol.elbow, sol.wrist, tool];
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = palette.text;
      ctx.globalAlpha = 0.08;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) { ctx.lineTo(pts[i].x, pts[i].y); }
      ctx.stroke();

      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var j = 1; j < pts.length; j++) { ctx.lineTo(pts[j].x, pts[j].y); }
      ctx.stroke();
      ctx.globalAlpha = 1;

      /* Joint angle ticks. */
      angleTick(base.x, base.y, -Math.PI / 2, sol.q1, 18);
      var link1 = Math.atan2(sol.elbow.y - base.y, sol.elbow.x - base.x);
      var link2 = Math.atan2(sol.wrist.y - sol.elbow.y, sol.wrist.x - sol.elbow.x);
      angleTick(sol.elbow.x, sol.elbow.y, link1, link2, 14);

      /* Joints. */
      ctx.strokeStyle = palette.text;
      ctx.lineWidth = 1.5;
      joint(base.x, base.y, 7);
      joint(sol.elbow.x, sol.elbow.y, 5.5);
      joint(sol.wrist.x, sol.wrist.y, 4.5);

      /* End effector with a soft glow. */
      ctx.save();
      ctx.shadowColor = palette.accent;
      ctx.shadowBlur = 14;
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(tool.x, tool.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      /* Target reticle. */
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(goal.x, goal.y, 7, 0, Math.PI * 2);
      ctx.moveTo(goal.x - 12, goal.y); ctx.lineTo(goal.x - 4, goal.y);
      ctx.moveTo(goal.x + 4, goal.y); ctx.lineTo(goal.x + 12, goal.y);
      ctx.moveTo(goal.x, goal.y - 12); ctx.lineTo(goal.x, goal.y - 4);
      ctx.moveTo(goal.x, goal.y + 4); ctx.lineTo(goal.x, goal.y + 12);
      ctx.stroke();
      ctx.restore();
    }

    function render() {
      ctx.clearRect(0, 0, W, H);
      drawGrid();
      drawTrail();
      drawArm(solve(target.x, target.y));
    }

    function frame(now) {
      if (!running) { return; }
      var dt = Math.min(0.033, (now - (last || now)) / 1000);
      last = now;
      step(dt);
      var tip = solve(target.x, target.y).tool;
      trail.push({ x: tip.x, y: tip.y });
      if (trail.length > TRAIL_MAX) { trail.shift(); }
      render();
      rafId = requestAnimationFrame(frame);
    }

    function start() {
      if (running || reduceMotion || !visible) { return; }
      running = true;
      last = 0;
      rafId = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(rafId);
    }

    /* Reduced motion: one still frame with a pre-traced patrol path. */
    function renderStill() {
      trail = [];
      for (var i = 0; i < TRAIL_MAX; i++) {
        patrol(i * 0.06 + 1.2);
        trail.push({ x: goal.x, y: goal.y });
      }
      target.x = goal.x;
      target.y = goal.y;
      render();
    }

    layout();

    if ('ResizeObserver' in window) {
      new ResizeObserver(function () {
        layout();
        if (!running) { reduceMotion ? renderStill() : render(); }
      }).observe(canvas);
    } else {
      window.addEventListener('resize', function () { layout(); render(); });
    }

    onThemeChange(function () {
      palette = readPalette();
      if (!running) { reduceMotion ? renderStill() : render(); }
    });

    if (reduceMotion) {
      renderStill();
      return;
    }

    stage.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') { return; }
      var rect = canvas.getBoundingClientRect();
      pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    });
    stage.addEventListener('pointerleave', function () { pointer = null; });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) { start(); } else { stop(); }
      }).observe(stage);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stop(); } else { start(); }
    });

    render();
    start();
  }

  /* ------------------------------------------------------------------ */
  /* 2. Cursor spotlight                                                 */
  /* ------------------------------------------------------------------ */

  function initSpotlight() {
    if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) { return; }
    var els = document.querySelectorAll('[data-spotlight], .card');
    Array.prototype.forEach.call(els, function (el) {
      el.addEventListener('pointermove', function (e) {
        var rect = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - rect.left) + 'px');
        el.style.setProperty('--my', (e.clientY - rect.top) + 'px');
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* 3. Scroll reveal                                                    */
  /* ------------------------------------------------------------------ */

  function initReveal() {
    var els = document.querySelectorAll('[data-reveal]');
    if (!els.length) { return; }

    function show(el) {
      var delay = parseInt(el.getAttribute('data-reveal-delay'), 10) || 0;
      if (delay && !reduceMotion) {
        el.style.transitionDelay = delay + 'ms';
        /* Drop the stagger once revealed, or hover transitions inherit it. */
        el.addEventListener('transitionend', function clear() {
          el.style.transitionDelay = '';
          el.removeEventListener('transitionend', clear);
        });
      }
      el.classList.add('is-visible');
    }

    if (reduceMotion || !('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(els, show);
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          show(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    Array.prototype.forEach.call(els, function (el) { io.observe(el); });
  }

  /* ------------------------------------------------------------------ */
  /* 4. Mobile drawer + scroll progress                                  */
  /* ------------------------------------------------------------------ */

  function initDrawer() {
    var btn = document.getElementById('mobile-menu-toggle');
    var wrap = document.getElementById('site-nav-wrap');
    if (!btn || !wrap) { return; }

    function set(open) {
      wrap.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }

    btn.addEventListener('click', function () {
      set(!wrap.classList.contains('is-open'));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && wrap.classList.contains('is-open')) {
        set(false);
        btn.focus();
      }
    });
    document.addEventListener('click', function (e) {
      if (wrap.classList.contains('is-open') && !wrap.contains(e.target)) { set(false); }
    });

    /* Leaving mobile width with the drawer open should not leave it stuck. */
    if (window.matchMedia) {
      var wide = window.matchMedia('(min-width: 56.01em)');
      var onWide = function () { if (wide.matches) { set(false); } };
      if (wide.addEventListener) { wide.addEventListener('change', onWide); }
      else if (wide.addListener) { wide.addListener(onWide); }
    }
  }

  function initProgress() {
    var bar = document.getElementById('scroll-progress');
    if (!bar) { return; }
    var ticking = false;

    function update() {
      ticking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.transform = 'scaleX(' + p + ')';
      bar.classList.toggle('is-active', max > 200 && p > 0);
    }

    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  function init() {
    root.classList.add('kinetic-ready');
    initHeroCanvas();
    initSpotlight();
    initReveal();
    initDrawer();
    initProgress();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
