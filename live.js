(function () {
  'use strict';

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

  var body = document.body;
  var entry = document.getElementById('entry');
  var starsCanvas = document.getElementById('stars');
  var sctx = starsCanvas.getContext('2d');
  var nameForm = document.getElementById('name-form');
  var nameInput = document.getElementById('name-input');
  var charCount = document.getElementById('char-count');
  var nameError = document.getElementById('name-error');
  var confirmBtn = document.getElementById('confirm-btn');
  var stage = document.getElementById('stage');
  var screen = document.getElementById('screen');
  var anim = document.getElementById('anim');
  var audio = document.getElementById('audio');
  var fx = document.getElementById('fx');
  var fctx = fx.getContext('2d');
  var controls = document.getElementById('controls');
  var toggleBtn = document.getElementById('toggle-btn');
  var muteBtn = document.getElementById('mute-btn');
  var changeBtn = document.getElementById('change-btn');
  var fullscreenBtn = document.getElementById('fullscreen-btn');
  var gate = document.getElementById('play-gate');
  var gatePlay = document.getElementById('gate-play');
  var veil = document.getElementById('veil');
  var prep = document.getElementById('prep');

  var MAX_CHARS = 16;
  var VIDEO_FPS = 30;
  var nameState = null;
  var endedAt = null;
  var composing = false;
  var controlsTimer = 0;
  var lastAnimT = -1;
  var animReady = false;
  var audioReady = false;
  var resourcesReady = false;
  var audioAttempts = 0;

  /* ============================================================
     entry page: drifting starfield
     ============================================================ */
  var starField = [];
  var starW = 0, starH = 0;

  function resizeStars() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    starW = window.innerWidth;
    starH = window.innerHeight;
    starsCanvas.width = Math.max(1, Math.round(starW * dpr));
    starsCanvas.height = Math.max(1, Math.round(starH * dpr));
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var count = Math.round(starW * starH / 8200);
    starField = [];
    var cols = [[255, 242, 255], [255, 202, 246], [214, 194, 255], [184, 160, 255], [255, 150, 230]];
    for (var i = 0; i < count; i++) {
      starField.push({
        x: Math.random() * starW,
        y: Math.random() * starH,
        r: 0.45 + Math.random() * 1.65,
        a: 0.16 + Math.random() * 0.62,
        ph: Math.random() * TAU,
        sp: 0.4 + Math.random() * 1.7,
        vx: (Math.random() - 0.5) * 2.4,
        vy: -(1.5 + Math.random() * 8),
        c: cols[Math.floor(Math.random() * cols.length)]
      });
    }
  }

  function drawStars(now) {
    if (body.classList.contains('watching')) return;
    var t = now / 1000;
    sctx.clearRect(0, 0, starW, starH);
    sctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < starField.length; i++) {
      var s = starField[i];
      var x = ((s.x + s.vx * t) % starW + starW) % starW;
      var y = ((s.y + s.vy * t) % starH + starH) % starH;
      var tw = 0.55 + 0.45 * Math.sin(s.ph + t * s.sp);
      sctx.fillStyle = 'rgba(' + s.c[0] + ',' + s.c[1] + ',' + s.c[2] + ',' + (s.a * tw).toFixed(3) + ')';
      sctx.beginPath();
      sctx.arc(x, y, s.r, 0, TAU);
      sctx.fill();
      if (s.r > 1.65) {
        sctx.fillStyle = 'rgba(' + s.c[0] + ',' + s.c[1] + ',' + s.c[2] + ',' + (s.a * tw * 0.18).toFixed(3) + ')';
        sctx.beginPath();
        sctx.arc(x, y, s.r * 3.2, 0, TAU);
        sctx.fill();
      }
    }
  }

  resizeStars();
  window.addEventListener('resize', resizeStars);
  (function starsLoop(now) {
    drawStars(now || 0);
    requestAnimationFrame(starsLoop);
  })(0);

  /* ============================================================
     glow sprites for name particles
     ============================================================ */
  var COLORS = {
    pink: [255, 110, 220],
    magenta: [255, 70, 225],
    purple: [190, 120, 255],
    violet: [138, 84, 255],
    softpink: [255, 165, 232],
    lavender: [226, 186, 255],
    white: [255, 244, 255]
  };
  var PICK = [['pink', 0.30], ['magenta', 0.16], ['purple', 0.20], ['violet', 0.09], ['softpink', 0.12], ['lavender', 0.07], ['white', 0.06]];

  function pickColor() {
    var x = Math.random(), acc = 0;
    for (var i = 0; i < PICK.length; i++) {
      acc += PICK[i][1];
      if (x <= acc) return PICK[i][0];
    }
    return 'pink';
  }

  function makeGlow(rgb, mode) {
    var s = 64;
    var c = document.createElement('canvas');
    c.width = c.height = s;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    function rgba(a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')'; }
    if (mode === 'halo') {
      gr.addColorStop(0, rgba(0.5));
      gr.addColorStop(0.3, rgba(0.26));
      gr.addColorStop(0.62, rgba(0.07));
      gr.addColorStop(1, rgba(0));
    } else {
      var core = 'rgba(' + Math.round(rgb[0] * 0.58 + 255 * 0.42) + ',' + Math.round(rgb[1] * 0.58 + 255 * 0.42) + ',' + Math.round(rgb[2] * 0.58 + 255 * 0.42) + ',1)';
      gr.addColorStop(0, core);
      gr.addColorStop(0.20, rgba(1));
      gr.addColorStop(0.36, rgba(0.72));
      gr.addColorStop(0.54, rgba(0.28));
      gr.addColorStop(0.74, rgba(0.06));
      gr.addColorStop(1, rgba(0));
    }
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    return c;
  }

  var SPR = {};
  var HALO = {};
  for (var ck in COLORS) {
    if (Object.prototype.hasOwnProperty.call(COLORS, ck)) {
      SPR[ck] = makeGlow(COLORS[ck], 'core');
      HALO[ck] = makeGlow(COLORS[ck], 'halo');
    }
  }

  /* ============================================================
     camera state — identical to the one used in index.html,
     so the name particles move with the scene while the video
     is still settling instead of floating over a moving frame.
     ============================================================ */
  function gaussPulse(t, center, width) {
    var x = (t - center) / width;
    return Math.exp(-x * x);
  }
  function cameraShakeEnv(t) {
    var base = 0.50
      + 0.90 * gaussPulse(t, 1.05, 0.12)
      + 0.60 * gaussPulse(t, 2.10, 0.18)
      + 1.25 * gaussPulse(t, 3.62, 0.15)
      + 0.85 * gaussPulse(t, 4.90, 0.17)
      + 1.45 * gaussPulse(t, 5.88, 0.12)
      + 0.55 * smooth(seg(t, 6.35, 6.95));
    var settle = 1 - smooth(seg(t, 6.95, 8.85));
    return base * settle;
  }
  function cameraState(t) {
    var e = cameraShakeEnv(t);
    var dx = (Math.sin(t * 9.7) + 0.55 * Math.sin(t * 15.3 + 1.2) + 0.35 * Math.sin(t * 21.1 + 2.3) + 0.22 * Math.sin(t * 27.7 + 0.9)) * 2.8 * e
      + Math.sin(t * 1.15 + 0.5) * 3.2 * e;
    var dy = (Math.sin(t * 11.3 + 0.6) + 0.50 * Math.sin(t * 16.7 + 2.0) + 0.30 * Math.sin(t * 24.2 + 0.4) + 0.20 * Math.sin(t * 29.3 + 1.7)) * 2.3 * e
      + Math.cos(t * 1.35 + 0.2) * 2.4 * e;
    var rot = Math.sin(t * 8.1 + 0.3) * 0.0022 * e + Math.sin(t * 2.7) * 0.0007 * e + Math.sin(t * 4.3) * 0.00035 * e;
    var zoom = 1 + 0.003 * Math.sin(t * 1.7) * e + 0.007 * Math.min(1.35, e * 0.55) + 0.002 * Math.sin(t * 3.1) * e;
    return { dx: dx, dy: dy, rot: rot, zoom: zoom };
  }

  /* ============================================================
     glyph sampling -> particle clouds
     ============================================================ */
  var GLYPH_FONT = '600 100px "Microsoft YaHei", "Segoe UI", "Noto Sans SC", sans-serif';
  var ORBIT = { cx: 1594, cy: 532, rx: 186, ry: 112 };

  function sampleGlyph(ch, step) {
    var S = 140;
    var c = document.createElement('canvas');
    c.width = c.height = S;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, S, S);
    g.font = GLYPH_FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    if (ch.trim() !== '') g.fillText(ch, S / 2, S / 2 + 2);
    var data = g.getImageData(0, 0, S, S).data;
    var pts = [];
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    var half = Math.floor(step / 2);
    for (var y = half; y < S; y += step) {
      for (var x = half; x < S; x += step) {
        if (data[(y * S + x) * 4 + 3] > 60) {
          pts.push([x, y]);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (!pts.length) return [];
    var ccx = (minX + maxX) / 2;
    var ccy = (minY + maxY) / 2;
    return pts.map(function (p) { return [(p[0] - ccx) / 100, (p[1] - ccy) / 100]; });
  }

  function buildName(raw) {
    var chars = Array.from(raw).slice(0, MAX_CHARS);
    var n = chars.length;
    var fontPx, step;
    if (n <= 1) fontPx = 120;
    else if (n <= 2) fontPx = 104;
    else if (n <= 4) fontPx = 88;
    else if (n <= 6) fontPx = 76;
    else if (n <= 8) fontPx = 64;
    else if (n <= 10) fontPx = 56;
    else if (n <= 12) fontPx = 48;
    else if (n <= 14) fontPx = 42;
    else fontPx = 38;
    step = n <= 8 ? 3 : 4;

    var glyphs = [];
    var total = 0;
    chars.forEach(function (ch, ci) {
      var pts = ch.trim() === '' ? [] : sampleGlyph(ch, step);
      total += pts.length;
      var particles = pts.map(function (p) {
        return {
          lx: p[0],
          ly: p[1],
          color: pickColor(),
          size: 0.88 + Math.random() * 0.52,
          alpha: 0.80 + Math.random() * 0.20,
          phase: Math.random() * TAU,
          tw: 1.1 + Math.random() * 2.4,
          startA: Math.random() * TAU,
          startR: 80 + Math.random() * 190,
          delay: ci * 0.018 + Math.random() * 0.36
        };
      });
      glyphs.push({ ch: ch, particles: particles });
    });

    var dust = [];
    for (var i = 0; i < 100; i++) {
      dust.push({
        a: Math.random() * TAU,
        rf: 0.95 + Math.random() * 0.12,
        color: pickColor(),
        size: 0.7 + Math.random() * 0.9,
        alpha: 0.25 + Math.random() * 0.55,
        phase: Math.random() * TAU,
        speed: 0.5 + Math.random() * 1.1
      });
    }

    return {
      name: chars.join(''),
      n: n,
      fontPx: fontPx,
      step: step,
      glyphs: glyphs,
      dust: dust,
      total: total
    };
  }

  /* ============================================================
     overlay renderer
     ============================================================ */
  function drawOrbitTrack(t, alpha) {
    if (alpha <= 0.003) return;
    var o = ORBIT;
    fctx.save();
    fctx.lineCap = 'round';
    fctx.strokeStyle = 'rgba(170,95,255,' + (0.10 * alpha).toFixed(4) + ')';
    fctx.lineWidth = 7;
    fctx.beginPath();
    fctx.ellipse(o.cx, o.cy, o.rx, o.ry, 0, 0, TAU);
    fctx.stroke();
    fctx.strokeStyle = 'rgba(255,150,238,' + (0.22 * alpha).toFixed(4) + ')';
    fctx.lineWidth = 2.0;
    fctx.beginPath();
    fctx.ellipse(o.cx, o.cy, o.rx, o.ry, 0, 0, TAU);
    fctx.stroke();
    fctx.strokeStyle = 'rgba(255,225,255,' + (0.30 * alpha).toFixed(4) + ')';
    fctx.lineWidth = 1.2;
    fctx.setLineDash([1.5, 13]);
    fctx.lineDashOffset = -t * 46;
    fctx.beginPath();
    fctx.ellipse(o.cx, o.cy, o.rx, o.ry, 0, 0, TAU);
    fctx.stroke();
    fctx.restore();
  }

  function renderOverlay(t) {
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.globalCompositeOperation = 'source-over';
    fctx.globalAlpha = 1;
    fctx.clearRect(0, 0, 1920, 1080);
    if (!nameState || !body.classList.contains('watching') || t < 5.52) return;

    var camT = Math.floor(t * VIDEO_FPS) / VIDEO_FPS;
    var cam = cameraState(camT);
    fctx.save();
    fctx.translate(960, 540);
    fctx.rotate(cam.rot);
    fctx.scale(cam.zoom, cam.zoom);
    fctx.translate(-960 + cam.dx, -540 + cam.dy);
    fctx.globalCompositeOperation = 'lighter';

    var o = ORBIT;
    var spin = (t - 5.5) * 0.44;
    var trackAlpha = smooth(clamp((t - 5.85) / 0.85, 0, 1));
    drawOrbitTrack(t, trackAlpha);

    // dust orbiting the name ring
    if (trackAlpha > 0.003) {
      for (var di = 0; di < nameState.dust.length; di++) {
        var d = nameState.dust[di];
        var da = d.a + t * d.speed * 0.72 + spin * 1.4;
        var dx = o.cx + Math.cos(da) * o.rx * d.rf;
        var dy = o.cy + Math.sin(da) * o.ry * d.rf;
        var da2 = trackAlpha * d.alpha * (0.65 + 0.35 * Math.sin(t * d.speed * 1.6 + d.phase));
        if (da2 < 0.012) continue;
        var ds = 1.8 + d.size * 2.7;
        fctx.globalAlpha = clamp(da2, 0, 1);
        fctx.drawImage(SPR[d.color], dx - ds / 2, dy - ds / 2, ds, ds);
      }
    }

    // characters arranged on the tilted orbit, drawn back to front
    var ordered = [];
    for (var ci = 0; ci < nameState.n; ci++) {
      var ang = spin + 0.35 + (ci * TAU) / nameState.n;
      ordered.push({ ci: ci, ang: ang, z: Math.sin(ang) });
    }
    ordered.sort(function (a, b) { return a.z - b.z; });

    var appear = smooth(clamp((t - 5.52) / 0.55, 0, 1));
    for (var oi = 0; oi < ordered.length; oi++) {
      var item = ordered[oi];
      var glyph = nameState.glyphs[item.ci];
      if (!glyph.particles.length) continue;
      var ca = Math.cos(item.ang), sa = Math.sin(item.ang);
      var pcx = o.cx + o.rx * ca;
      var pcy = o.cy + o.ry * sa;
      var depth = 0.5 + 0.5 * item.z;           // 0 = back, 1 = front
      var depthScale = 0.84 + 0.18 * depth;
      var depthAlpha = 0.76 + 0.24 * depth;
      var charSize = nameState.fontPx * depthScale;

      for (var pi = 0; pi < glyph.particles.length; pi++) {
        var p = glyph.particles[pi];
        var prog = smooth(clamp((t - 5.52 - p.delay) / 1.05, 0, 1));
        if (prog <= 0.002) continue;

        var tw = 0.78 + 0.22 * Math.sin(t * p.tw * 1.25 + p.phase);
        var alpha = p.alpha * depthAlpha * appear * tw * clamp(prog * 2.2, 0, 1);
        if (alpha < 0.012) continue;

        var jx = Math.sin(t * p.tw + p.phase) * 1.15;
        var jy = Math.cos(t * p.tw * 0.9 + p.phase * 1.3) * 1.15;

        var tx = pcx + p.lx * charSize + jx;
        var ty = pcy + p.ly * charSize + jy;

        // while assembling, swirl in from around the tree
        var startAng = p.startA + (1 - prog) * 2.2 + t * 0.35;
        var startR = p.startR + (1 - prog) * 90;
        var sx = 960 + Math.cos(startAng) * startR;
        var sy = 590 + Math.sin(startAng) * startR * 0.62;
        var x = sx + (tx - sx) * prog;
        var y = sy + (ty - sy) * prog;

        var psize = clamp((charSize * 0.050 + 0.75) * p.size, 1.8, 13);
        fctx.globalAlpha = clamp(alpha, 0, 1);
        fctx.drawImage(SPR[p.color], x - psize / 2, y - psize / 2, psize, psize);
      }
    }

    fctx.restore();
    fctx.globalAlpha = 1;
    fctx.globalCompositeOperation = 'source-over';
  }

  // Real-time playback: the audio is the clock. The animation iframe
  // renders at the same timeline position as the overlay, so the name
  // ring keeps its camera-synced shake while the tree is live.
  function renderAnimation(t) {
    if (!anim) return;
    var win = anim.contentWindow;
    if (!win || !win.__ready || typeof win.renderAt !== 'function') return;
    try { win.renderAt(t); } catch (e) {}
  }

  function setPrepMessage(msg) {
    if (prep) prep.textContent = msg || '';
  }

  function resourcesMayBeReady() {
    if (resourcesReady || !animReady || !audioReady) return;
    resourcesReady = true;
    if (confirmBtn) confirmBtn.disabled = false;
    if (prep) {
      prep.textContent = '';
      prep.style.display = 'none';
    }
  }

  // Fetch the complete soundtrack before enabling the button. This keeps
  // playback perfectly smooth: the audio is already in memory when it starts.
  function loadAudio() {
    if (audioAttempts >= 3) return;
    fetch('music-live.m4a', { cache: 'force-cache' }).then(function (resp) {
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return resp.blob();
    }).then(function (blob) {
      if (audio.dataset.blobUrl) URL.revokeObjectURL(audio.dataset.blobUrl);
      var url = URL.createObjectURL(blob);
      audio.dataset.blobUrl = url;
      audio.src = url;
      audio.load();
    }).catch(function () {
      audioAttempts++;
      if (audioAttempts < 3) {
        setPrepMessage('网络较慢，正在重新加载配乐…');
        setTimeout(loadAudio, 1500);
      } else {
        setPrepMessage('配乐加载失败，请刷新页面重试。');
      }
    });
  }

  (function liveLoop(now) {
    if (!animReady && anim && anim.contentWindow && anim.contentWindow.__ready) {
      animReady = true;
      renderAnimation(0);
      resourcesMayBeReady();
    }
    var watching = body.classList.contains('watching');
    var t;
    if (endedAt !== null) {
      t = 10 + (now - endedAt) / 1000;
    } else {
      t = audio.currentTime || 0;
    }
    var tAnim = Math.min(t, 10);
    if (watching && anim && anim.contentWindow && anim.contentWindow.__ready) {
      if (lastAnimT < 0 || Math.abs(tAnim - lastAnimT) > 0.0005) {
        try { anim.contentWindow.renderAt(tAnim); } catch (e) {}
        lastAnimT = tAnim;
      }
    }
    renderOverlay(t);
    requestAnimationFrame(liveLoop);
  })(0);

  /* ============================================================
     audio / experiment flow
     ============================================================ */
  function showError(msg) {
    nameError.textContent = msg || '';
  }

  function updateCount() {
    var chars = Array.from(nameInput.value);
    charCount.textContent = chars.length + '/' + MAX_CHARS;
  }

  function truncateName() {
    var chars = Array.from(nameInput.value);
    if (chars.length > MAX_CHARS) {
      nameInput.value = chars.slice(0, MAX_CHARS).join('');
      updateCount();
      showError('最多写 ' + MAX_CHARS + ' 个字符。');
      return true;
    }
    return false;
  }

  function updatePlayButton() {
    if (!toggleBtn) return;
    if (audio.ended) {
      toggleBtn.textContent = '↻';
      toggleBtn.title = '重新播放';
    } else if (audio.paused) {
      toggleBtn.textContent = '▶';
      toggleBtn.title = '播放';
    } else {
      toggleBtn.textContent = '⏸';
      toggleBtn.title = '暂停';
    }
  }

  function updateMuteButton() {
    if (!muteBtn) return;
    muteBtn.textContent = audio.muted ? '🔇' : '🔊';
    muteBtn.title = audio.muted ? '恢复声音' : '静音';
  }

  function showGate() {
    gate.hidden = false;
    gatePlay.textContent = '▶ 点击播放';
  }
  function hideGate() {
    gate.hidden = true;
  }

  function showControls(ms) {
    screen.classList.add('show-controls');
    clearTimeout(controlsTimer);
    if (ms > 0) {
      controlsTimer = setTimeout(function () {
        if (!body.classList.contains('ended')) screen.classList.remove('show-controls');
      }, ms);
    }
  }

  function retriggerVeil() {
    veil.classList.remove('go');
    void veil.offsetWidth;
    veil.classList.add('go');
  }

  function playAudio() {
    var p = audio.play();
    if (p && p.catch) {
      p.catch(function () { showGate(); });
    }
  }

  function startWithName() {
    var raw = nameInput.value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!raw) {
      showError('请输入名字或名字简写。');
      nameInput.focus();
      return;
    }
    if (Array.from(raw).length > MAX_CHARS) {
      showError('最多写 ' + MAX_CHARS + ' 个字符。');
      return;
    }

    var built = buildName(raw);
    if (built.total < 6) {
      showError('这个输入无法组成名字，请换一个试试。');
      return;
    }

    nameState = built;
    showError('');
    nameInput.blur();

    // reset audio and animation state
    endedAt = null;
    lastAnimT = -1;
    body.classList.remove('ended');
    audio.pause();
    try { audio.currentTime = 0; } catch (e) { /* not loaded yet */ }
    audio.muted = false;
    renderAnimation(0);
    updateMuteButton();
    updatePlayButton();
    hideGate();

    // transition into the stage
    body.classList.add('watching');
    retriggerVeil();
    showControls(2800);

    // play must be requested in the click gesture for audio to be allowed
    playAudio();
  }

  function resetToEntry() {
    audio.pause();
    try { audio.currentTime = 0; } catch (e) {}
    endedAt = null;
    lastAnimT = -1;
    nameState = null;
    body.classList.remove('watching');
    body.classList.remove('ended');
    screen.classList.remove('show-controls');
    hideGate();
    renderOverlay(0);
    renderAnimation(0);
    setTimeout(function () {
      nameInput.focus();
      nameInput.select();
    }, 280);
  }

  function replayVideo() {
    endedAt = null;
    lastAnimT = -1;
    body.classList.remove('ended');
    try { audio.currentTime = 0; } catch (e) {}
    renderAnimation(0);
    hideGate();
    updatePlayButton();
    showControls(2400);
    playAudio();
  }

  nameForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!resourcesReady) {
      showError('配乐与动画还在准备中，请稍候再试。');
      return;
    }
    startWithName();
  });

  nameInput.addEventListener('compositionstart', function () { composing = true; });
  nameInput.addEventListener('compositionend', function () { composing = false; updateCount(); });
  nameInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.isComposing || composing)) e.preventDefault();
  });
  nameInput.addEventListener('input', function () {
    if (!truncateName()) {
      updateCount();
      showError('');
    }
  });

  Array.prototype.forEach.call(document.querySelectorAll('.example'), function (btn) {
    btn.addEventListener('click', function () {
      nameInput.value = btn.getAttribute('data-name') || '';
      updateCount();
      showError('');
      nameInput.focus();
      nameInput.select();
    });
  });

  audio.addEventListener('play', function () {
    endedAt = null;
    body.classList.remove('ended');
    hideGate();
    updatePlayButton();
  });
  audio.addEventListener('playing', function () { hideGate(); updatePlayButton(); });
  audio.addEventListener('pause', function () { updatePlayButton(); });
  audio.addEventListener('loadeddata', function () {
    if (!audioReady) {
      audioReady = true;
      resourcesMayBeReady();
      updatePlayButton();
      updateMuteButton();
    }
  });
  audio.addEventListener('ended', function () {
    endedAt = performance.now();
    body.classList.add('ended');
    updatePlayButton();
    showControls(0);
  });
  audio.addEventListener('error', function () {
    showGate();
    gatePlay.textContent = '音乐加载失败，点击重试';
  });

  toggleBtn.addEventListener('click', function () {
    if (audio.ended || endedAt !== null) {
      replayVideo();
    } else if (audio.paused) {
      playAudio();
    } else {
      audio.pause();
    }
    updatePlayButton();
  });

  muteBtn.addEventListener('click', function () {
    audio.muted = !audio.muted;
    updateMuteButton();
  });

  changeBtn.addEventListener('click', resetToEntry);

  if (fullscreenBtn) {
    if (!stage.requestFullscreen) {
      fullscreenBtn.style.display = 'none';
    } else {
      fullscreenBtn.addEventListener('click', function () {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(function () {});
        } else {
          stage.requestFullscreen().catch(function () {});
        }
      });
    }
  }

  screen.addEventListener('pointermove', function () { showControls(1400); });
  screen.addEventListener('pointerdown', function () { showControls(1800); });

  gatePlay.addEventListener('click', function () {
    var p = audio.play();
    if (p && p.then) {
      p.then(hideGate).catch(function () { showGate(); });
    } else {
      hideGate();
    }
  });

  // initialise
  updateCount();
  updateMuteButton();
  updatePlayButton();
  nameInput.focus();
  if (confirmBtn) confirmBtn.disabled = true;
  setPrepMessage('正在准备配乐与动画…');
  setTimeout(function () {
    if (!resourcesReady && audioAttempts < 3) setPrepMessage('网络较慢，正在准备配乐与动画…');
  }, 8000);
  loadAudio();
  window.addEventListener('load', function () {
    // some browsers reflow fonts after first paint; not required for the system fonts used here
  });
})();
