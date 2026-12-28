/* Jacko Cursor — a cat that replaces the mouse pointer on this site.
   From scratch: a rigged walk cycle (body plate + tail + 4 leg layers on hip
   pivots) plus sit / swat / roll / nap poses of Jacko, Melantha's cat, all
   driven by a springy "liquid body" layer: the body stretches at speed,
   squashes on landing, wobbles like jelly and slowly melts when it sits.
   Inspired by Bitan Paul's Cat Cursor. Activates only for fine pointers
   (mouse/trackpad); touch devices and reduced-motion keep the normal cursor. */
(function () {
  'use strict';
  if (window.__jackoCursor) return;
  window.__jackoCursor = true;
  if (!window.matchMedia) return;
  if (window.matchMedia('(hover: none), (pointer: coarse)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var script = document.currentScript;
  var BASE = script && script.src ? script.src.replace(/jacko-cursor\.js.*$/, '') : '/jacko-cursor/';
  var A = function (n) { return BASE + 'assets/' + n + '.png'; };

  // pivots: fractions of the walk canvas, origin top-left
  var PIVOTS = {
    tail: [0.200, 0.595], leg_ln: [0.200, 0.718], leg_lf: [0.298, 0.758],
    leg_fn: [0.588, 0.718], leg_ff: [0.668, 0.660]
  };
  var ORDER = ['tail', 'body', 'leg_lf', 'leg_ff', 'leg_ln', 'leg_fn'];
  var RIG_W = 150; // small, like she asked

  var css = document.createElement('style');
  css.textContent =
    'html.jc-on, html.jc-on *{cursor:none!important}' +
    '#jc-root{position:fixed;left:0;top:0;width:0;height:0;z-index:2147483000;pointer-events:none}' +
    '#jc-ring{position:fixed;width:26px;height:26px;margin:-13px 0 0 -13px;border:1.6px solid rgba(60,60,60,.55);' +
    'border-radius:50%;pointer-events:none;transition:transform .12s ease-out,border-color .12s;will-change:left,top}' +
    '#jc-ring:after{content:"";position:absolute;left:50%;top:50%;width:3.4px;height:3.4px;margin:-1.7px 0 0 -1.7px;' +
    'border-radius:50%;background:rgba(60,60,60,.75)}' +
    '#jc-ring.jc-down{transform:scale(.82)}' +
    '#jc-ring.jc-link{transform:scale(1.45);border-color:rgba(60,60,60,.9)}' +
    '#jc-cat{position:fixed;pointer-events:none;will-change:left,top}' +
    '#jc-flip,#jc-inner{position:absolute;left:0;top:0;width:100%;height:100%}' +
    '#jc-inner{transform-origin:50% 100%;will-change:transform}' +
    '.jc-layer,.jc-pose{position:absolute;pointer-events:none;user-select:none;-webkit-user-drag:none}' +
    '.jc-layer{left:0;top:0;width:100%;height:100%;will-change:transform}' +
    '.jc-pose{bottom:0;left:50%;transform:translateX(-50%)}' +
    '.jc-zzz{position:absolute;font:700 13px Georgia,serif;color:rgba(90,90,90,.85);opacity:0;pointer-events:none}';
  document.head.appendChild(css);

  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  var root = el('div', null, document.body); root.id = 'jc-root';
  var ring = el('div', null, root); ring.id = 'jc-ring';
  var cat = el('div', null, root); cat.id = 'jc-cat';
  var inner = el('div', null, cat); inner.id = 'jc-inner';
  var flip = el('div', null, inner); flip.id = 'jc-flip';
  var rig = el('div', null, flip);
  rig.style.cssText = 'position:absolute;left:50%;bottom:0;transform:translateX(-50%)';
  var layers = {};
  ORDER.forEach(function (name) {
    var img = el('img', 'jc-layer', rig);
    img.src = A(name); img.alt = '';
    if (PIVOTS[name]) img.style.transformOrigin = (PIVOTS[name][0] * 100) + '% ' + (PIVOTS[name][1] * 100) + '%';
    layers[name] = img;
  });
  function pose(name) {
    var img = el('img', 'jc-pose', flip);
    img.src = A(name); img.alt = ''; img.style.display = 'none';
    return img;
  }
  var swatImg = pose('swat'), sleepImg = pose('sleep'), backImg = pose('back');
  var sitImg = el('img', 'jc-pose', inner);
  sitImg.src = A('sit'); sitImg.alt = 'Jacko';
  var zzz = el('div', 'jc-zzz', inner); zzz.textContent = 'Z';

  var rigH = 0, winW = 0, winH = 0, ready = false;
  function nat(img) { return img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.745; }
  function layout() {
    rigH = RIG_W * nat(layers.body);
    rig.style.width = RIG_W + 'px'; rig.style.height = rigH + 'px';
    sitImg.style.height = rigH + 'px';
    swatImg.style.height = rigH + 'px';
    var slH = rigH * 0.58; sleepImg.style.height = slH + 'px';
    var bkH = rigH * 0.62; backImg.style.height = bkH + 'px';
    winW = Math.max(RIG_W, slH * (sleepImg.naturalWidth / Math.max(1, sleepImg.naturalHeight)),
                         bkH * (backImg.naturalWidth / Math.max(1, backImg.naturalHeight))) + 8;
    winH = rigH;
    cat.style.width = winW + 'px'; cat.style.height = winH + 'px';
    ready = true;
  }
  var pending = 0;
  [layers.body, sitImg, swatImg, sleepImg, backImg].forEach(function (img) {
    pending++;
    if (img.complete && img.naturalWidth) { if (--pending === 0) layout(); }
    else {
      img.addEventListener('load', function () { if (--pending === 0) layout(); });
      img.addEventListener('error', function () { if (--pending === 0) layout(); });
    }
  });

  document.documentElement.classList.add('jc-on');

  var mx = innerWidth / 2, my = innerHeight / 2, hasMouse = false;
  var cx = mx, cy = my, facing = 1, prevFacing = 1, gait = 0, gaitAmp = 0;
  var lastMove = performance.now(), swatUntil = 0, dizzyUntil = 0;
  var rollStart = -1, rollUntil = 0, lastRollEnd = 0, rollPhase = -1;
  var lastDir = 0, reversals = [];
  var wasMoving = false, arrived = true;
  // liquid-body state
  var prevX = cx, prevY = cy, velX = 0, velY = 0;
  var sx = 1, jelly = 0, jellyV = 0, melt = 0, skew = 0, pvx = 0;
  var tailA = 0, tailV = 0, bobY = 0, bobV = 0;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  addEventListener('mousemove', function (e) {
    mx = e.clientX; my = e.clientY; hasMouse = true;
    ring.style.left = mx + 'px'; ring.style.top = my + 'px';
  }, { passive: true });
  addEventListener('mousedown', function () {
    swatUntil = performance.now() + 330;
    jellyV -= 2.2; // anticipation squash
    ring.classList.add('jc-down');
  }, { passive: true });
  addEventListener('mouseup', function () { ring.classList.remove('jc-down'); }, { passive: true });
  addEventListener('mouseover', function (e) {
    ring.classList.toggle('jc-link', !!(e.target && e.target.closest && e.target.closest('a,button,[role="button"]')));
  }, { passive: true });
  addEventListener('wheel', function () {
    var n = performance.now();
    if (rollStart < 0 && n > rollUntil && n - lastRollEnd > 2500) { rollStart = n; rollUntil = n + 950; rollPhase = -1; }
  }, { passive: true });

  function show(which) {
    rig.style.display = which === 'walk' ? 'block' : 'none';
    sitImg.style.display = which === 'sit' ? 'block' : 'none';
    swatImg.style.display = which === 'swat' ? 'block' : 'none';
    sleepImg.style.display = which === 'sleep' ? 'block' : 'none';
    backImg.style.display = which === 'back' ? 'block' : 'none';
    if (which !== 'sleep') zzz.style.opacity = '0';
  }

  var last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dtMs = now - last; last = now;
    if (dtMs > 100) dtMs = 100;
    var dt = dtMs / 1000;
    if (!ready || dt <= 0) return;
    var t = now / 1000;

    // --- chase ---
    var dx = mx - cx, dy = my - cy, dist = Math.hypot(dx, dy);
    var moving = false;
    if (hasMouse && dist > 10) {
      moving = true;
      if (Math.abs(dx) > 6) {
        var d = dx > 0 ? 1 : -1;
        if (lastDir !== 0 && d !== lastDir) reversals.push(now);
        lastDir = d;
      }
      var sp = Math.min(1500, 170 + dist * 4.4);
      var step = Math.min(dist, sp * dt);
      cx += dx / dist * step; cy += dy / dist * step;
      if (Math.abs(dx) > 6) facing = dx > 0 ? 1 : -1;
      gait += step * 0.055;
      gaitAmp = Math.min(1, gaitAmp + dt * 7);
      lastMove = now;
    } else {
      gaitAmp = Math.max(0, gaitAmp - dt * 6);
    }
    reversals = reversals.filter(function (x) { return now - x < 1000; });
    if (reversals.length >= 5 && now > dizzyUntil) { dizzyUntil = now + 950; reversals = []; }

    // --- velocity (smoothed) ---
    var ivx = (cx - prevX) / dt, ivy = (cy - prevY) / dt;
    prevX = cx; prevY = cy;
    var blend = Math.min(1, dt * 14);
    velX += (ivx - velX) * blend; velY += (ivy - velY) * blend;
    var spd = Math.hypot(velX, velY);

    // --- jelly impulses ---
    if (moving && !wasMoving) { jellyV += 2.6; arrived = false; }         // launch stretch
    if (!moving && wasMoving && !arrived) { jellyV -= 5.5; arrived = true; } // landing squash
    if (facing !== prevFacing) { if (spd > 150) jellyV -= 3.2; prevFacing = facing; }
    wasMoving = moving;

    // --- pose decision ---
    var which = 'sit', flipNow = facing, rollOff = 0, crouch = 1;
    if (rollStart > 0) {
      var rt = now - rollStart, prog = Math.min(1, rt / 950);
      rollOff = Math.round(48 * facing * (0.3 * prog + 0.7 * prog * prog));
      var ph = rt < 140 ? 0 : rt < 360 ? 1 : rt < 600 ? 2 : rt < 820 ? 3 : 4;
      if (ph !== rollPhase) { rollPhase = ph; jellyV -= 2.2; }
      if (rt < 140) { which = 'sit'; crouch = 0.93; }
      else if (rt < 360) { which = 'sleep'; }
      else if (rt < 600) { which = 'back'; }
      else if (rt < 820) { which = 'sleep'; flipNow = -facing; }
      else { which = 'sit'; }
      if (rt >= 950) { cx += 48 * facing; rollStart = -1; lastRollEnd = now; rollOff = 0; jellyV -= 3.4; }
    } else if (now < swatUntil) which = 'swat';
    else if (moving || gaitAmp > 0.25) which = 'walk';
    else if (now - lastMove > 7000) which = 'sleep';

    // --- liquid body: stretch, jelly spring, melt, breath ---
    var sxT = which === 'walk' ? 1 + Math.min(0.30, spd * 0.0002) : 1;
    sx += (sxT - sx) * Math.min(1, dt * 9);
    var jA = -95 * jelly - 7.5 * jellyV;
    jellyV += jA * dt; jelly += jellyV * dt;
    jelly = clamp(jelly, -0.30, 0.30);
    if (which === 'sit' && !moving) melt = Math.min(1, melt + dt / 2.5);
    else melt = Math.max(0, melt - dt * 3);
    var breath = which === 'sit' ? 1 + 0.022 * Math.sin(t * 2.244)
               : which === 'sleep' ? 1 + 0.03 * Math.sin(t * 1.365) : 1;
    var sy = (1 + jelly * 0.6) * (1 - (sx - 1) * 0.7) * (1 - 0.08 * melt) * breath * crouch;
    var sxF = sx * (1 - jelly * 0.45) * (1 + 0.09 * melt);
    var lean = facing * Math.min(6, spd * 0.009);
    var ax = dt > 0 ? (velX - pvx) / dt : 0; pvx = velX;
    var skT = clamp(-ax * 0.0011, -7, 7);
    skew += (skT - skew) * Math.min(1, dt * 10);
    var dizzyAng = 0;
    if (now < dizzyUntil && rollStart < 0) {
      var k = 950 - (dizzyUntil - now);
      dizzyAng = Math.sin(k * 0.022) * 5.7 * Math.max(0, 1 - k / 950);
    }
    inner.style.transform =
      'translateX(' + rollOff + 'px) rotate(' + (lean + dizzyAng).toFixed(2) + 'deg) skewX(' + skew.toFixed(2) + 'deg)' +
      ' scale(' + sxF.toFixed(4) + ',' + sy.toFixed(4) + ')';
    flip.style.transform = 'scaleX(' + flipNow + ')';

    // --- gait (legs keep their decisive step; tiny per-leg offsets so it feels alive) ---
    var A6 = 6.5 * gaitAmp;
    layers.leg_ln.style.transform = 'rotate(' + (A6 * Math.sin(gait - 0.08)).toFixed(2) + 'deg)';
    layers.leg_ff.style.transform = 'rotate(' + (A6 * Math.sin(gait + 0.12)).toFixed(2) + 'deg)';
    layers.leg_lf.style.transform = 'rotate(' + (-A6 * Math.sin(gait + 0.05)).toFixed(2) + 'deg)';
    layers.leg_fn.style.transform = 'rotate(' + (-A6 * Math.sin(gait - 0.03)).toFixed(2) + 'deg)';

    // --- tail: springy lag, whips behind the body ---
    var tailTarget = 5.5 * Math.sin(gait * 0.5 + 1) * Math.max(gaitAmp, 0.25)
      + (which === 'sleep' ? Math.sin(t * 1.365) * 1.5 : Math.sin(t * 0.9) * 1.2)
      - facing * Math.min(9, spd * 0.006) * (flipNow === facing ? 1 : -1);
    var tA = 70 * (tailTarget - tailA) - 9 * tailV;
    tailV += tA * dt; tailA += tailV * dt;
    layers.tail.style.transform = 'rotate(' + tailA.toFixed(2) + 'deg)';

    // --- bob: spring, not a sine ---
    var bobTarget = -Math.abs(Math.sin(gait)) * 3.2 * gaitAmp;
    var bA = 160 * (bobTarget - bobY) - 15 * bobV;
    bobV += bA * dt; bobY += bobV * dt;
    rig.style.marginBottom = (-bobY).toFixed(2) + 'px';
    rig.style.transform = 'translateX(-50%) rotate(' + (Math.round(1.4 * Math.sin(gait) * gaitAmp * 2) / 2) + 'deg)';

    if (which === 'sleep') {
      var phz = (t * 0.45) % 1;
      zzz.style.right = '6px'; zzz.style.bottom = (winH * 0.55 + phz * 16) + 'px';
      zzz.style.opacity = (Math.sin(phz * Math.PI) * 0.9).toFixed(2);
      zzz.style.fontSize = (12 + phz * 6) + 'px';
    }
    show(which);

    cat.style.left = (cx - winW / 2) + 'px';
    cat.style.top = (cy - winH + 2) + 'px';
  }
  requestAnimationFrame(frame);
})();
