/*
 * kinetic.js — motion layer for the site.
 *
 *   1. Hero canvas: a 3-joint arm with a parallel-jaw gripper, analytic IK
 *      plus per-joint angular springs. Follows the pointer over .hero-stage
 *      (pinches on click), otherwise patrols a figure-8. Theme-aware,
 *      DPR-correct, pauses off-screen, still frame under reduced motion.
 *   2. Cursor spotlight: sets --mx / --my on [data-spotlight] and .card.
 *   3. Scroll reveal: adds .is-visible to [data-reveal] (optional
 *      data-reveal-delay in ms). CSS only hides these under html.js-kinetic,
 *      with a timed failsafe, so content is never stranded if this fails.
 *   4. Mobile drawer toggle and the top scroll-progress bar.
 *   5. Copy buttons on code blocks in posts and detail pages.
 *   6. Sticky mini table of contents with scroll spy (toc: true).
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
  /* 1. Hero manipulator canvas (v2)                                     */
  /* ------------------------------------------------------------------ */
  /*
   * A 3-joint planar arm with a parallel-jaw gripper.
   *
   *   target  — Cartesian point, spring-damped toward the goal (pointer or
   *             figure-8 patrol).
   *   IK      — wrist = target - L3 * approach; 2-link analytic solve for the
   *             wrist with elbow-up branch selection plus hysteresis, so the
   *             elbow never flips when the wrist passes over the base.
   *             q3 closes the chain to the approach angle.
   *   joints  — each joint angle is its own angular spring toward the IK
   *             solution (wrapped the short way round), and forward
   *             kinematics on those smoothed angles is what gets drawn. This
   *             is what removes the snapping of v1.
   *   reach   — goals outside the annulus are projected onto it, and the
   *             gripper keeps pointing at the real cursor.
   */

  function initHeroCanvas() {
    var canvas = document.getElementById('hero-canvas');
    var stage = canvas && canvas.closest('.hero-stage');
    if (!canvas || !stage || !canvas.getContext) { return; }

    var ctx = canvas.getContext('2d');
    var palette = readPalette();
    var monoFont = (getComputedStyle(root).getPropertyValue('--font-mono') || 'monospace').trim();

    var W = 0, H = 0, dpr = 1;
    var narrow = false;
    var base = { x: 0, y: 0 };
    var L1 = 0, L2 = 0, L3 = 0, R = 0, rMin = 0;
    var target = { x: 0, y: 0, vx: 0, vy: 0 };
    var goal = { x: 0, y: 0 };
    var aim = { x: 0, y: 0 };
    var patrolC = { x: 0, y: 0, ax: 0, ay: 0 };
    var pointer = null;

    var J = [{ a: -1.9, v: 0 }, { a: 0.9, v: 0 }, { a: 0.4, v: 0 }];
    var elbowSign = 1;

    var grip = { a: 0.6, v: 0 };
    var pinchUntil = 0;
    var ripples = [];

    var trail = [];
    var TRAIL_MAX = 70;
    var running = false;
    var visible = true;
    var rafId = 0;
    var last = 0;
    var t = 0;
    var telemetry = '';
    var telemetryAt = 0;

    function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

    function layout() {
      var rect = canvas.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      narrow = W < 768;
      if (narrow) {
        R = Math.min(W * 0.72, H * 0.55);
        base.x = W * 0.82;
        base.y = H - 30;
        patrolC.x = base.x - R * 0.4;
        patrolC.y = base.y - R * 0.55;
        patrolC.ax = R * 0.3;
        patrolC.ay = R * 0.16;
      } else {
        /* Bottom-centre-right of the stage: the arm sweeps the open middle
           band and can still reach the headline on the left. */
        R = Math.min(W * 0.56, H * 0.92, 620);
        base.x = W * 0.56;
        base.y = H - 34;
        patrolC.x = base.x + R * 0.06;
        patrolC.y = base.y - R * 0.5;
        patrolC.ax = R * 0.32;
        patrolC.ay = R * 0.14;
      }
      L1 = R * 0.42;
      L2 = R * 0.36;
      L3 = R * 0.22;
      rMin = Math.max(L3 + Math.abs(L1 - L2) + 12, R * 0.3);

      if (!target.x) {
        patrol(0);
        target.x = goal.x;
        target.y = goal.y;
        aim.x = goal.x;
        aim.y = goal.y - 1;
        settle();
      }
    }

    function patrol(time) {
      goal.x = patrolC.x + Math.sin(time * 0.42) * patrolC.ax;
      goal.y = patrolC.y + Math.sin(time * 0.84) * patrolC.ay;
    }

    /* Keep a point inside the reachable annulus and above the floor. */
    function project(p) {
      var dx = p.x - base.x;
      var dy = Math.min(p.y - base.y, -24);
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var r = clamp(d, rMin, R - 2);
      return { x: base.x + dx / d * r, y: base.y + dy / d * r };
    }

    /* IK for a tool-tip point p with the tool pointing along phi. */
    function solveIK(p, phi) {
      var wx = p.x - L3 * Math.cos(phi) - base.x;
      var wy = p.y - L3 * Math.sin(phi) - base.y;
      var d = Math.sqrt(wx * wx + wy * wy);
      var lo = Math.abs(L1 - L2) + 1;
      var hi = L1 + L2 - 1;
      if (d > hi || d < lo) {
        var s = clamp(d, lo, hi) / (d || 1);
        wx *= s; wy *= s; d *= s;
      }
      var c2 = clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
      var q2abs = Math.acos(c2);

      function branch(sign) {
        var q2 = sign * q2abs;
        var q1 = Math.atan2(wy, wx) - Math.atan2(L2 * Math.sin(q2), L1 + L2 * Math.cos(q2));
        return { q1: q1, q2: q2, ey: base.y + L1 * Math.sin(q1) };
      }

      /* Prefer the branch whose elbow sits higher (smaller y); only switch
         when the other is clearly better, so it never chatters. */
      var cur = branch(elbowSign);
      var alt = branch(-elbowSign);
      if (alt.ey < cur.ey - L1 * 0.06) {
        elbowSign = -elbowSign;
        cur = alt;
      }
      return [cur.q1, cur.q2, wrap(phi - cur.q1 - cur.q2)];
    }

    /* Forward kinematics on the smoothed joint angles. */
    function fk() {
      var a1 = J[0].a;
      var a2 = a1 + J[1].a;
      var a3 = a2 + J[2].a;
      var e = { x: base.x + L1 * Math.cos(a1), y: base.y + L1 * Math.sin(a1) };
      var w = { x: e.x + L2 * Math.cos(a2), y: e.y + L2 * Math.sin(a2) };
      return { a1: a1, a2: a2, a3: a3, elbow: e, wrist: w };
    }

    function desiredJoints() {
      var p = project(target);
      var phi = Math.atan2(aim.y - p.y, aim.x - p.x);
      if (!isFinite(phi)) { phi = -Math.PI / 2; }
      return solveIK(p, phi);
    }

    function settle() {
      var q = desiredJoints();
      for (var i = 0; i < 3; i++) { J[i].a = q[i]; J[i].v = 0; }
    }

    function step(dt, now) {
      t += dt;
      if (pointer) {
        goal.x = pointer.x;
        goal.y = pointer.y;
      } else {
        patrol(t);
      }

      var k = pointer ? 70 : 26;
      var c = 2 * Math.sqrt(k) * 0.9;
      target.vx += (k * (goal.x - target.x) - c * target.vx) * dt;
      target.vy += (k * (goal.y - target.y) - c * target.vy) * dt;
      target.x += target.vx * dt;
      target.y += target.vy * dt;

      /* Approach direction. Well inside the workspace the jaws come in
         top-down, like a pick-and-place grasp, which keeps the wrist away
         from the base and the elbow comfortably open. Toward the edge of
         reach it blends to radial (the only way to get there), and out of
         reach it points at the real goal. Eased so the wrist swings. */
      var p = project(target);
      var outOfReach = Math.hypot(goal.x - p.x, goal.y - p.y) > 6;
      var ax, ay;
      if (outOfReach) {
        ax = goal.x; ay = goal.y;
      } else {
        var dx = p.x - base.x, dy = p.y - base.y;
        var d = Math.hypot(dx, dy) || 1;
        var blend = clamp((d - R * 0.55) / (R * 0.35), 0, 1);
        var rad = Math.atan2(dy, dx);
        var phi = Math.PI / 2 + wrap(rad - Math.PI / 2) * blend;
        ax = p.x + Math.cos(phi) * 60;
        ay = p.y + Math.sin(phi) * 60;
      }
      var ease = Math.min(1, dt * 8);
      aim.x += (ax - aim.x) * ease;
      aim.y += (ay - aim.y) * ease;

      var q = desiredJoints();
      var kj = 150, cj = 2 * Math.sqrt(kj) * 0.95;
      for (var i = 0; i < 3; i++) {
        var err = wrap(q[i] - J[i].a);
        J[i].v += (kj * err - cj * J[i].v) * dt;
        J[i].a = wrap(J[i].a + J[i].v * dt);
      }

      /* Gripper opens with speed, relaxes when settled, pinches on click. */
      var speed = Math.hypot(target.vx, target.vy);
      var want = clamp(0.32 + speed / 1100, 0.32, 1);
      var pinching = now < pinchUntil;
      if (pinching) { want = 0.04; }
      var kg = pinching ? 260 : 60;
      grip.v += (kg * (want - grip.a) - 2 * Math.sqrt(kg) * grip.v) * dt;
      grip.a = clamp(grip.a + grip.v * dt, 0, 1);
    }

    /* ---------------- drawing ---------------- */

    function drawBackdrop() {
      var spacing = 40;
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.faint;
      ctx.globalAlpha = 0.14;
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

      ctx.globalAlpha = 0.3;
      ctx.setLineDash([2, 7]);
      for (var i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.arc(base.x, base.y, R * i / 4, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      for (var a = 0; a <= 24; a++) {
        var ang = Math.PI + a * Math.PI / 24;
        var r1 = R + (a % 6 === 0 ? 12 : 5);
        ctx.moveTo(base.x + R * Math.cos(ang), base.y + R * Math.sin(ang));
        ctx.lineTo(base.x + r1 * Math.cos(ang), base.y + r1 * Math.sin(ang));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      /* Fade the backdrop radially in-canvas, so the arm drawn afterwards
         keeps full contrast all the way down to its pedestal. */
      ctx.globalCompositeOperation = 'destination-in';
      var cy = base.y - R * 0.45;
      var fade = ctx.createRadialGradient(base.x, cy, R * 0.2, base.x, cy, Math.max(W, H) * 0.62);
      fade.addColorStop(0, 'rgba(0,0,0,1)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }

    /* Tapered ribbon through the trail using midpoint quadratic curves:
       a wide faint glow pass, then a crisp core pass. */
    function drawTrail() {
      var n = trail.length;
      if (n < 3) { return; }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var pass = 0; pass < 2; pass++) {
        for (var i = 1; i < n - 1; i++) {
          var f = i / n;
          var p0 = trail[i - 1], p1 = trail[i], p2 = trail[i + 1];
          ctx.strokeStyle = f > 0.55 ? palette.accent : palette.accent2;
          if (pass === 0) {
            ctx.globalAlpha = f * 0.12;
            ctx.lineWidth = 2 + f * 9;
          } else {
            ctx.globalAlpha = f * 0.9;
            ctx.lineWidth = 0.5 + f * 2.2;
          }
          ctx.beginPath();
          ctx.moveTo((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
          ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    /* Rounded, tapered link housing between two joints. */
    function linkCasing(a, b, ra, rb) {
      var ang = Math.atan2(b.y - a.y, b.x - a.x);
      var nx = -Math.sin(ang), ny = Math.cos(ang);
      ctx.beginPath();
      ctx.moveTo(a.x + nx * ra, a.y + ny * ra);
      ctx.lineTo(b.x + nx * rb, b.y + ny * rb);
      ctx.arc(b.x, b.y, rb, ang + Math.PI / 2, ang - Math.PI / 2, true);
      ctx.lineTo(a.x - nx * ra, a.y - ny * ra);
      ctx.arc(a.x, a.y, ra, ang - Math.PI / 2, ang + Math.PI / 2, true);
      ctx.closePath();

      ctx.globalAlpha = 0.07;
      ctx.fillStyle = palette.text;
      ctx.fill();
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = palette.text;
      ctx.stroke();

      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x + Math.cos(ang) * ra * 1.4, a.y + Math.sin(ang) * ra * 1.4);
      ctx.lineTo(b.x - Math.cos(ang) * rb * 1.4, b.y - Math.sin(ang) * rb * 1.4);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    /* Concentric servo joint: housing, bearing, rotation tick, accent dot. */
    function servo(p, r, angle) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = palette.surface;
      ctx.fill();
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = palette.text;
      ctx.stroke();

      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.58, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = palette.accent2;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(angle) * r * 0.58, p.y + Math.sin(angle) * r * 0.58);
      ctx.lineTo(p.x + Math.cos(angle) * r * 0.95, p.y + Math.sin(angle) * r * 0.95);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.6, r * 0.18), 0, Math.PI * 2);
      ctx.fill();
    }

    function pedestal() {
      var w = Math.max(28, R * 0.09);
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = palette.text;
      ctx.beginPath();
      ctx.moveTo(base.x - w * 0.6, base.y - 4);
      ctx.lineTo(base.x + w * 0.6, base.y - 4);
      ctx.lineTo(base.x + w, base.y + 12);
      ctx.lineTo(base.x - w, base.y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = palette.text;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(base.x - w * 1.6, base.y + 12);
      ctx.lineTo(base.x + w * 1.6, base.y + 12);
      for (var h = -w * 1.5; h <= w * 1.5; h += 8) {
        ctx.moveTo(base.x + h, base.y + 12);
        ctx.lineTo(base.x + h - 6, base.y + 19);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    /* Parallel-jaw gripper at the wrist, pointing along a3. */
    function gripper(wrist, a3) {
      var ux = Math.cos(a3), uy = Math.sin(a3);
      var vx = -uy, vy = ux;
      var palmD = L3 * 0.42;
      var span = Math.max(14, R * 0.05);
      var finger = L3 * 0.6;
      var gap = 2 + (span - 4) * grip.a;
      var pc = { x: wrist.x + ux * palmD, y: wrist.y + uy * palmD };

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = palette.text;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wrist.x, wrist.y);
      ctx.lineTo(pc.x, pc.y);
      ctx.stroke();

      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(pc.x + vx * (span + 3), pc.y + vy * (span + 3));
      ctx.lineTo(pc.x - vx * (span + 3), pc.y - vy * (span + 3));
      ctx.stroke();

      [1, -1].forEach(function (side) {
        var bx = pc.x + vx * gap * side, by = pc.y + vy * gap * side;
        var tx = bx + ux * finger, ty = by + uy * finger;

        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = palette.text;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tx, ty);
        ctx.lineTo(tx - vx * 4 * side, ty - vy * 4 * side);
        ctx.stroke();

        var pad = side > 0 ? palette.accent : palette.accent2;
        var px0 = bx + ux * finger * 0.45 - vx * 2 * side;
        var py0 = by + uy * finger * 0.45 - vy * 2 * side;
        ctx.save();
        ctx.shadowColor = pad;
        ctx.shadowBlur = 10;
        ctx.strokeStyle = pad;
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(px0, py0);
        ctx.lineTo(px0 + ux * finger * 0.4, py0 + uy * finger * 0.4);
        ctx.stroke();
        ctx.restore();
      });

      /* Sensor cone out of the jaws. */
      var tx0 = pc.x + ux * finger, ty0 = pc.y + uy * finger;
      var cone = Math.PI / 10;
      var range = L3 * 1.8;
      var g = ctx.createRadialGradient(tx0, ty0, 0, tx0, ty0, range);
      g.addColorStop(0, palette.accent2);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(tx0, ty0);
      ctx.arc(tx0, ty0, range, a3 - cone, a3 + cone);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawRipples(now) {
      for (var i = ripples.length - 1; i >= 0; i--) {
        var r = ripples[i];
        var k = (now - r.t) / 750;
        if (k >= 1) { ripples.splice(i, 1); continue; }
        for (var ring = 0; ring < 2; ring++) {
          var kk = clamp(k - ring * 0.18, 0, 1);
          if (kk <= 0) { continue; }
          ctx.globalAlpha = (1 - kk) * 0.7;
          ctx.strokeStyle = ring ? palette.accent2 : palette.accent;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(r.x, r.y, 6 + kk * 34, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawReticle() {
      ctx.save();
      ctx.globalAlpha = pointer ? 0.55 : 0.3;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(goal.x, goal.y, 7, 0, Math.PI * 2);
      ctx.moveTo(goal.x - 13, goal.y); ctx.lineTo(goal.x - 4, goal.y);
      ctx.moveTo(goal.x + 4, goal.y); ctx.lineTo(goal.x + 13, goal.y);
      ctx.moveTo(goal.x, goal.y - 13); ctx.lineTo(goal.x, goal.y - 4);
      ctx.moveTo(goal.x, goal.y + 4); ctx.lineTo(goal.x, goal.y + 13);
      ctx.stroke();
      ctx.restore();
    }

    /* Screen angles are y-down; report them maths-style (CCW positive). */
    function deg(a) {
      var d = -a * 180 / Math.PI;
      return (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1) + '°';
    }

    function drawTelemetry(now) {
      if (!telemetry || now - telemetryAt > 66) {
        telemetryAt = now;
        telemetry = 'q₁ ' + deg(J[0].a) + '  ·  q₂ ' + deg(J[1].a) +
          '  ·  q₃ ' + deg(J[2].a) + '  ·  GRIP ' + Math.round(grip.a * 100) + '%';
      }
      ctx.save();
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = palette.muted;
      ctx.font = '500 ' + (narrow ? 10 : 11) + 'px ' + monoFont;
      ctx.textAlign = 'left';
      var pw = Math.max(28, R * 0.09);
      ctx.fillText(telemetry, narrow ? 16 : base.x + pw * 1.6 + 16, narrow ? H - 12 : base.y + 10);
      ctx.restore();
    }

    function render(now) {
      ctx.clearRect(0, 0, W, H);
      drawBackdrop();
      drawTrail();

      var s = fk();
      var rBase = Math.max(9, R * 0.03);
      var rElbow = rBase * 0.8;
      var rWrist = rBase * 0.62;

      pedestal();
      linkCasing(base, s.elbow, rBase * 0.95, rElbow * 0.9);
      linkCasing(s.elbow, s.wrist, rElbow * 0.85, rWrist * 0.9);
      gripper(s.wrist, s.a3);
      servo(base, rBase, s.a1);
      servo(s.elbow, rElbow, s.a2);
      servo(s.wrist, rWrist, s.a3);

      drawReticle();
      drawRipples(now);
      drawTelemetry(now);
    }

    function jawTip() {
      var s = fk();
      var d = L3 * 1.02;
      return { x: s.wrist.x + Math.cos(s.a3) * d, y: s.wrist.y + Math.sin(s.a3) * d };
    }

    function frame(now) {
      if (!running) { return; }
      var dt = Math.min(0.033, (now - (last || now)) / 1000);
      last = now;
      step(dt, now);
      trail.push(jawTip());
      if (trail.length > TRAIL_MAX) { trail.shift(); }
      render(now);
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

    /* Reduced motion: one composed still with a pre-traced patrol path. */
    function renderStill() {
      trail = [];
      for (var i = 0; i < TRAIL_MAX; i++) {
        patrol(i * 0.05 + 1.4);
        trail.push(project(goal));
      }
      target.x = goal.x;
      target.y = goal.y;
      aim.x = goal.x;
      aim.y = goal.y - 40;
      settle();
      render(0);
    }

    function redraw() {
      if (reduceMotion) { renderStill(); } else if (!running) { render(performance.now()); }
    }

    layout();

    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { layout(); redraw(); }).observe(canvas);
    } else {
      window.addEventListener('resize', function () { layout(); redraw(); });
    }

    onThemeChange(function () {
      palette = readPalette();
      redraw();
    });

    if (reduceMotion) {
      renderStill();
      return;
    }

    function local(e) {
      var rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    stage.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') { return; }
      pointer = local(e);
    });
    stage.addEventListener('pointerleave', function () { pointer = null; });
    stage.addEventListener('pointerdown', function (e) {
      var p = local(e);
      var now = performance.now();
      if (e.pointerType !== 'touch') { pointer = p; }
      pinchUntil = now + 380;
      ripples.push({ x: p.x, y: p.y, t: now });
      if (!running) { render(now); }
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) { start(); } else { stop(); }
      }).observe(stage);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stop(); } else { start(); }
    });

    render(performance.now());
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

  /* ------------------------------------------------------------------ */
  /* 5. Copy-code buttons on highlighted blocks                          */
  /* ------------------------------------------------------------------ */

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy') ? resolve() : reject(); }
      catch (err) { reject(err); }
      document.body.removeChild(ta);
    });
  }

  function initCodeCopy() {
    var blocks = document.querySelectorAll('.page__content div.highlighter-rouge, .page__content figure.highlight, .page__content pre');
    Array.prototype.forEach.call(blocks, function (block) {
      /* A bare <pre> inside a highlighter block is handled by its wrapper. */
      if (block.tagName === 'PRE' && block.closest('div.highlighter-rouge, figure.highlight')) { return; }
      if (block.querySelector('.code-copy')) { return; }
      var pre = block.tagName === 'PRE' ? block : block.querySelector('pre');
      if (!pre) { return; }

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy';
      btn.textContent = 'Copy';
      btn.setAttribute('aria-label', 'Copy code to clipboard');
      btn.addEventListener('click', function () {
        var code = pre.querySelector('code') || pre;
        copyText(code.innerText.replace(/\n$/, '')).then(function () {
          btn.textContent = 'Copied';
          btn.classList.add('is-copied');
          setTimeout(function () {
            btn.textContent = 'Copy';
            btn.classList.remove('is-copied');
          }, 1600);
        }, function () {
          btn.textContent = 'Press \u2318C';
        });
      });

      block.classList.add('has-copy');
      block.appendChild(btn);
    });
  }

  /* ------------------------------------------------------------------ */
  /* 6. Mini table of contents (posts with toc: true)                    */
  /* ------------------------------------------------------------------ */

  function slugify(text) {
    return text.toLowerCase().trim()
      .replace(/[\u2018\u2019'"]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section';
  }

  function initToc() {
    var toc = document.getElementById('post-toc');
    var content = document.querySelector('.page__content');
    if (!toc || !content) { return; }
    var nav = toc.querySelector('.post-toc__nav');
    var heads = Array.prototype.filter.call(content.querySelectorAll('h2, h3'), function (h) {
      return h.textContent.trim().length > 0;
    });
    if (heads.length < 2) { toc.hidden = true; return; }

    var used = {};
    var ol = document.createElement('ol');
    var links = [];
    heads.forEach(function (h) {
      if (!h.id) {
        var base = slugify(h.textContent), id = base, n = 2;
        while (used[id] || document.getElementById(id)) { id = base + '-' + n++; }
        h.id = id;
      }
      used[h.id] = true;
      var li = document.createElement('li');
      li.className = 'post-toc__' + h.tagName.toLowerCase();
      var a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent.trim();
      li.appendChild(a);
      ol.appendChild(li);
      links.push(a);
    });
    nav.appendChild(ol);
    toc.hidden = false;

    function setActive(i) {
      links.forEach(function (a, j) {
        a.classList.toggle('is-active', j === i);
        if (j === i) { a.setAttribute('aria-current', 'location'); } else { a.removeAttribute('aria-current'); }
      });
    }

    /* Scroll spy: the active section is the last heading above a line
       ~30% down the viewport. rAF-throttled, cheap enough for a few dozen
       headings and correct when scrolling in either direction. */
    var ticking = false;
    function spy() {
      ticking = false;
      var line = window.innerHeight * 0.3;
      var current = 0;
      for (var i = 0; i < heads.length; i++) {
        if (heads[i].getBoundingClientRect().top - line <= 0) { current = i; } else { break; }
      }
      setActive(current);
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(spy); }
    }, { passive: true });
    window.addEventListener('resize', spy);
    spy();
  }

  function init() {
    root.classList.add('kinetic-ready');
    initToc();
    initHeroCanvas();
    initCodeCopy();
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
