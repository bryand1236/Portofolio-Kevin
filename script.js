// Kevin H — Portfolio Interactive Scripts

// ── Interactive Dot Background ──────────────────────────────────────
(function initDotBackground() {
  const canvas = document.getElementById('dot-bg');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  function isMobile() {
    return window.innerWidth <= 820 || (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  }

  let animId = null;
  let isRunning = false;

  // Config (Antigravity-style fine reactive dot grid)
  const DOT_SPACING = 22;
  const DOT_RADIUS = 1.5;
  const ACTIVE_DOT_RADIUS = 1.5;
  const DOT_COLOR = getComputedStyle(document.documentElement).getPropertyValue('--dot-color').trim() || '#000000';
  const ACTIVE_DOT_COLOR = '#000000';
  const DOT_ALPHA = 0.2;
  const REPEL_RADIUS = 160;
  const REPEL_STRENGTH = 32;
  const RETURN_SPEED = 0.06; // elastic return factor per frame

  let cols, rows, dots;
  let mouseX = -9999, mouseY = -9999;
  let prevMouseX = -9999, prevMouseY = -9999;
  const mouseTrail = [];
  const MAX_TRAIL_POINTS = 16;
  let cursorCharge = 1.0; // shrinks when shedding trail, grows back as trail is absorbed

  // Dynamic wandering repeller points moving slowly around the canvas
  const NUM_WANDERERS = 40;
  let wanderers = [];

  // Spatial binning grid for 60fps performance with 100+ wandering points
  const BIN_SIZE = 180;
  let binCols = 0;
  let binRows = 0;
  let bins = [];

  function initWanderers(w, h) {
    wanderers = [];
    for (let i = 0; i < NUM_WANDERERS; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.3 + Math.random() * 0.55; // Smooth slow organic drift
      wanderers.push({
        x: Math.random() * (w - 80) + 40,
        y: Math.random() * (h - 80) + 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 90 + Math.random() * 60,    // 90 - 150px repel radius
        strength: 22 + Math.random() * 16,   // 22 - 38px repel strength
        noiseOff: Math.random() * 1000
      });
    }
  }

  let cachedDocHeight = 0;

  function getDocHeight() {
    return Math.max(
      document.body.scrollHeight,
      document.body.offsetHeight,
      document.documentElement.scrollHeight,
      document.documentElement.offsetHeight
    );
  }

  function resize() {
    if (isMobile()) {
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      isRunning = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    cachedDocHeight = getDocHeight();
    const h = cachedDocHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildGrid(w, h);
    if (wanderers.length === 0) {
      initWanderers(w, h);
    }
    if (!isRunning && !document.hidden) {
      isRunning = true;
      animId = requestAnimationFrame(animate);
    }
  }

  function buildGrid(w, h) {
    cols = Math.ceil(w / DOT_SPACING) + 2;
    rows = Math.ceil(h / DOT_SPACING) + 2;
    const offsetX = (w - (cols - 1) * DOT_SPACING) / 2;
    const offsetY = (h - (rows - 1) * DOT_SPACING) / 2;
    dots = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const homeX = offsetX + c * DOT_SPACING;
        const homeY = offsetY + r * DOT_SPACING;
        dots.push({ homeX, homeY, x: homeX, y: homeY });
      }
    }

    // Prepare spatial bins for wanderers
    binCols = Math.ceil(w / BIN_SIZE) + 1;
    binRows = Math.ceil(h / BIN_SIZE) + 1;
    bins = new Array(binCols * binRows);
    for (let k = 0; k < bins.length; k++) {
      bins[k] = [];
    }
  }

  function animate() {
    if (isMobile() || document.hidden) {
      isRunning = false;
      animId = null;
      return;
    }

    const w = window.innerWidth;
    const h = cachedDocHeight || window.innerHeight;
    const scrollY = window.scrollY;
    const viewTop = scrollY - 120;
    const viewBottom = scrollY + window.innerHeight + 120;

    ctx.clearRect(0, 0, w, h);

    // Clear and re-populate spatial bins for wanderers
    for (let k = 0; k < bins.length; k++) {
      bins[k].length = 0;
    }

    // Update wandering points with smooth drifting and boundary bounce
    const time = performance.now() * 0.001;
    for (let j = 0; j < wanderers.length; j++) {
      const wander = wanderers[j];
      // Gentle sine-wave heading variation for natural fluid drift
      wander.x += wander.vx + Math.sin(time * 0.8 + wander.noiseOff) * 0.35;
      wander.y += wander.vy + Math.cos(time * 0.7 + wander.noiseOff) * 0.35;

      // Soft bounce on page edges
      const pad = 40;
      if (wander.x < pad) { wander.x = pad; wander.vx = Math.abs(wander.vx); }
      if (wander.x > w - pad) { wander.x = w - pad; wander.vx = -Math.abs(wander.vx); }
      if (wander.y < pad) { wander.y = pad; wander.vy = Math.abs(wander.vy); }
      if (wander.y > h - pad) { wander.y = h - pad; wander.vy = -Math.abs(wander.vy); }

      // Assign wanderer into spatial bins it can reach
      const minBx = Math.max(0, Math.floor((wander.x - wander.radius) / BIN_SIZE));
      const maxBx = Math.min(binCols - 1, Math.floor((wander.x + wander.radius) / BIN_SIZE));
      const minBy = Math.max(0, Math.floor((wander.y - wander.radius) / BIN_SIZE));
      const maxBy = Math.min(binRows - 1, Math.floor((wander.y + wander.radius) / BIN_SIZE));

      for (let by = minBy; by <= maxBy; by++) {
        for (let bx = minBx; bx <= maxBx; bx++) {
          bins[by * binCols + bx].push(wander);
        }
      }
    }

    // Convert mouse position from viewport to page coordinates
    const mx = mouseX;
    const my = mouseY + scrollY;
    const mouseActive = mx > -1000 && my > -1000;

    // Shed trail points at previous position while moving; absorb trail back when still
    if (mouseActive && (mouseX !== prevMouseX || mouseY !== prevMouseY)) {
      const moved = prevMouseX > -1000 ? Math.hypot(mouseX - prevMouseX, mouseY - prevMouseY) : 0;
      if (moved > 8) {
        const prevPageX = prevMouseX;
        const prevPageY = prevMouseY + scrollY;
        const shed = Math.min(0.12, moved * 0.0025);
        cursorCharge = Math.max(0.35, cursorCharge - shed);
        mouseTrail.push({ x: prevPageX, y: prevPageY, life: 1.0, mass: shed, age: 0 });
        if (mouseTrail.length > MAX_TRAIL_POINTS) mouseTrail.shift();
      }
      prevMouseX = mouseX;
      prevMouseY = mouseY;
    }

    for (let t = mouseTrail.length - 1; t >= 0; t--) {
      const tp = mouseTrail[t];
      tp.age++;
      if (mouseActive && tp.age > 8) {
        // Trail points are pulled back toward the cursor to be absorbed
        tp.x += (mx - tp.x) * 0.06;
        tp.y += (my - tp.y) * 0.06;
        if (Math.hypot(mx - tp.x, my - tp.y) < 16) {
          cursorCharge = Math.min(1.0, cursorCharge + (tp.mass || 0.08));
          mouseTrail.splice(t, 1);
          continue;
        }
      }
      tp.life *= 0.96;
      if (tp.life < 0.05) mouseTrail.splice(t, 1);
    }

    // Gentle fallback recovery if trail evaporated off-screen
    if (mouseTrail.length === 0) {
      cursorCharge = Math.min(1.0, cursorCharge + 0.015);
    }
    const currentCursorRadius = REPEL_RADIUS * cursorCharge;

    // Batched rendering: resting dots + highlighted cursor-reactive dots
    const activeDots = [];
    ctx.fillStyle = DOT_COLOR;
    ctx.globalAlpha = DOT_ALPHA;
    ctx.beginPath();

    for (let i = 0, len = dots.length; i < len; i++) {
      const d = dots[i];

      // Viewport culling: only process and draw visible dots!
      if (d.homeY < viewTop || d.homeY > viewBottom) {
        continue;
      }

      let totalPushX = 0;
      let totalPushY = 0;
      let isRepelled = false;
      let isMouseNear = false;

      // 1. Mouse + absorbed trail repulsion (circle shrinks while shedding trail, reforms as trail is absorbed)
      if (mouseActive) {
        const dx = d.homeX - mx;
        const dy = d.homeY - my;
        const distSq = dx * dx + dy * dy;
        const mouseRepelSq = currentCursorRadius * currentCursorRadius;

        if (distSq < mouseRepelSq && distSq > 0) {
          const dist = Math.sqrt(distSq);
          const force = (1 - dist / currentCursorRadius) * (REPEL_STRENGTH * (0.5 + 0.5 * cursorCharge));
          totalPushX += (dx / dist) * force;
          totalPushY += (dy / dist) * force;
          isRepelled = true;
          isMouseNear = true;
        }
      }

      for (let t = 0; t < mouseTrail.length; t++) {
        const tp = mouseTrail[t];
        const tRadius = REPEL_RADIUS * (0.45 + 0.55 * tp.life);
        const tdx = d.homeX - tp.x;
        const tdy = d.homeY - tp.y;
        const tDistSq = tdx * tdx + tdy * tdy;
        if (tDistSq < tRadius * tRadius && tDistSq > 0) {
          const tDist = Math.sqrt(tDistSq);
          const tForce = (1 - tDist / tRadius) * (REPEL_STRENGTH * 0.65 * tp.life);
          totalPushX += (tdx / tDist) * tForce;
          totalPushY += (tdy / tDist) * tForce;
          isRepelled = true;
          isMouseNear = true;
        }
      }

      // 2. Wandering points repulsion: look up ONLY wanderers in this dot's bin
      const bx = Math.floor(d.homeX / BIN_SIZE);
      const by = Math.floor(d.homeY / BIN_SIZE);
      if (bx >= 0 && bx < binCols && by >= 0 && by < binRows) {
        const localWanderers = bins[by * binCols + bx];
        const numLocal = localWanderers.length;
        for (let j = 0; j < numLocal; j++) {
          const wander = localWanderers[j];
          const wdx = d.homeX - wander.x;
          const wdy = d.homeY - wander.y;
          const r = wander.radius;

          if (wdx > r || wdx < -r || wdy > r || wdy < -r) continue;

          const wdistSq = wdx * wdx + wdy * wdy;
          const wRepelSq = r * r;

          if (wdistSq < wRepelSq && wdistSq > 0) {
            const wdist = Math.sqrt(wdistSq);
            const wforce = (1 - wdist / r) * (wander.strength * 0.55);
            totalPushX += (wdx / wdist) * wforce;
            totalPushY += (wdy / wdist) * wforce;
            isRepelled = true;
          }
        }
      }

      if (isRepelled) {
        d.x += (d.homeX + totalPushX - d.x) * 0.22;
        d.y += (d.homeY + totalPushY - d.y) * 0.22;
      } else {
        // Elastic return to base grid position
        d.x += (d.homeX - d.x) * RETURN_SPEED;
        d.y += (d.homeY - d.y) * RETURN_SPEED;
      }

      if (isMouseNear) {
        activeDots.push(d);
      } else {
        ctx.moveTo(d.x + DOT_RADIUS, d.y);
        ctx.arc(d.x, d.y, DOT_RADIUS, 0, Math.PI * 2);
      }
    }

    ctx.fill();

    if (activeDots.length > 0) {
      ctx.fillStyle = ACTIVE_DOT_COLOR;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      for (let i = 0; i < activeDots.length; i++) {
        const d = activeDots[i];
        ctx.moveTo(d.x + ACTIVE_DOT_RADIUS, d.y);
        ctx.arc(d.x, d.y, ACTIVE_DOT_RADIUS, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    animId = requestAnimationFrame(animate);
  }

  // Track mouse (use document so it works even though canvas has pointer-events:none)
  document.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });
  document.addEventListener('mouseleave', function () {
    mouseX = -9999;
    mouseY = -9999;
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      isRunning = false;
    } else if (!isRunning && !isMobile()) {
      isRunning = true;
      animId = requestAnimationFrame(animate);
    }
  });

  window.addEventListener('resize', resize);
  // Wait for DOM + images to settle so document height is accurate
  window.addEventListener('load', function () {
    resize();
  });
  // Also run on DOMContentLoaded for faster first paint
  if (document.readyState === 'complete') {
    resize();
  }
})();

document.addEventListener('DOMContentLoaded', () => {

  // ── Cinematic Opening Text Reveal Controller ─────────────────────
  (function initCinematicOpening() {
    const openingScreen = document.getElementById('opening-screen');
    if (!openingScreen) return;

    window.scrollTo(0, 0);

    const openingTitleWrap = document.getElementById('opening-title-wrap');
    let openingDismissed = false;

    function dismissOpening() {
      if (openingDismissed) return;
      openingDismissed = true;

      // Soft cinematic exit glide
      if (openingTitleWrap) {
        openingTitleWrap.classList.add('fade-out');
      }

      // Smooth backdrop dissolve
      setTimeout(() => {
        openingScreen.classList.add('is-hidden');
      }, 250);

      // Cleanup & restore full page interactivity
      setTimeout(() => {
        openingScreen.style.display = 'none';
        document.body.classList.remove('is-loading');
        window.dispatchEvent(new Event('resize'));
      }, 850);
    }

    // Auto-advance after cinematic intro hold (~1.4 seconds)
    const autoDismissTimer = setTimeout(dismissOpening, 1400);

    // Fast-skip on any user click or key press (Space / Enter / Escape)
    function handleSkip() {
      if (!openingDismissed) {
        clearTimeout(autoDismissTimer);
        dismissOpening();
      }
    }

    openingScreen.addEventListener('click', handleSkip);
    window.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        handleSkip();
      }
    });
  })();

  // ── Side Drawer Navbar ─────────────────────────────────────────
  const sideNavbar = document.getElementById('side-navbar');
  const sideNavToggleTab = document.getElementById('side-nav-toggle-tab');
  const sideNavClose = document.getElementById('side-nav-close');
  const sideNavOverlay = document.getElementById('side-nav-overlay');
  const sideNavLinks = document.querySelectorAll('.side-nav-link[data-section]');

  function openNav() {
    sideNavbar.classList.add('open');
    sideNavOverlay.classList.add('open');
  }

  function closeNav() {
    sideNavbar.classList.remove('open');
    sideNavOverlay.classList.remove('open');
  }

  function toggleNav() {
    if (sideNavbar.classList.contains('open')) {
      closeNav();
    } else {
      openNav();
    }
  }

  // Toggle button on the protruding tab
  if (sideNavToggleTab) {
    sideNavToggleTab.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNav();
    });
  }

  // Close button inside header
  if (sideNavClose) {
    sideNavClose.addEventListener('click', (e) => {
      e.stopPropagation();
      closeNav();
    });
  }

  // Click on background overlay closes
  if (sideNavOverlay) {
    sideNavOverlay.addEventListener('click', closeNav);
  }

  // Click the visible edge of the closed navbar to open
  sideNavbar.addEventListener('click', (e) => {
    if (!sideNavbar.classList.contains('open')) {
      openNav();
    }
  });

  // Smooth scroll & close on nav link click
  sideNavLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      const targetId = link.getAttribute('href');
      if (targetId && targetId.startsWith('#')) {
        const isLockedSection = document.body.classList.contains('page-locked-below-about') &&
          (targetId === '#works' || targetId === '#achievement' || targetId === '#contact');
        const targetEl = isLockedSection
          ? document.getElementById('about')
          : document.querySelector(targetId);
        if (targetEl) {
          e.preventDefault();
          e.stopPropagation();
          closeNav();
          targetEl.scrollIntoView({ behavior: 'smooth' });
          return;
        }
      }
      closeNav();
    });
  });

  // Auto-close after initial delay
  setTimeout(() => closeNav(), 2500);

  // Scroll Spy
  const navSections = Array.from(sideNavLinks).map(link => ({
    link,
    target: document.getElementById(link.dataset.section)
  })).filter(s => s.target);

  function updateActiveNav() {
    const scrollY = window.scrollY + window.innerHeight / 3;
    let current = navSections[0];
    for (const s of navSections) {
      if (s.target.offsetParent === null) continue;
      if (s.target.offsetTop <= scrollY) current = s;
    }
    sideNavLinks.forEach(l => l.classList.remove('active'));
    if (current) current.link.classList.add('active');
  }

  window.addEventListener('scroll', updateActiveNav, { passive: true });
  updateActiveNav();

  // ── Notebook Paper Cover: Interactive Real-Time Paper Tear ──────────────
  const profilePaperCover = document.getElementById('profile-paper-cover');
  const aboutSection = document.getElementById('about');
  const aboutContent = document.getElementById('about-profile-content');
  const leftHalf = profilePaperCover ? profilePaperCover.querySelector('.nb-paper-left') : null;
  const rightHalf = profilePaperCover ? profilePaperCover.querySelector('.nb-paper-right') : null;
  const tearSpine = document.getElementById('nb-tear-spine');
  const tearGrip = document.getElementById('nb-tear-grip');

  if (profilePaperCover && aboutSection && aboutContent) {
    let hasTriggered = false;
    let pointerStartX = 0;
    let pointerStartY = 0;
    let isPointerActive = false;
    let tearProgress = 0;
    let didDrag = false;
    let lastScrollY = window.scrollY;
    let hasSnappedToAbout = false;
    let isAutoSnapping = false;
    let snapAnimId = null;
    let snapSettleTimer = null;
    let isGateLocked = false;
    let lockedScrollY = 0;
    let targetGateTearProgress = 0;
    let tearAnimId = null;
    let gateTouchStartY = null;
    let isHandwritingBusy = false;
    let handwritingLockTimer = null;
    const handwritingAudio = document.getElementById('handwriting-audio');
    if (handwritingAudio) handwritingAudio.volume = 0.78;

    let hasPlayedHandwritingAudio = false;
    let pendingHandwritingReplay = false;
    let hasPlayedTearAudio = false;
    let tearAudioCtx = null;
    let tearNoiseBuffer = null;

    function getTearAudioContext() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!tearAudioCtx) tearAudioCtx = new AudioCtx();
      return tearAudioCtx;
    }

    function getTearNoiseBuffer(ctx) {
      if (tearNoiseBuffer) return tearNoiseBuffer;
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.0990460;
        b1 = 0.96300 * b1 + white * 0.2965164;
        b2 = 0.57000 * b2 + white * 1.0526913;
        const sample = (b0 + b1 + b2 + white * 0.28) * 0.72;
        data[i] = Math.max(-0.95, Math.min(0.95, sample));
      }
      tearNoiseBuffer = buffer;
      return buffer;
    }

    function primeMediaElement(el) {
      if (!el || el.dataset.primed === '1') return Promise.resolve(true);
      const prevMuted = el.muted;
      el.muted = true;
      const p = el.play();
      if (!p || typeof p.then !== 'function') {
        el.muted = prevMuted;
        el.dataset.primed = '1';
        return Promise.resolve(true);
      }
      return p.then(() => {
        el.pause();
        el.currentTime = 0;
        el.muted = prevMuted;
        el.dataset.primed = '1';
        return true;
      }).catch(() => {
        el.muted = prevMuted;
        return false;
      });
    }

    const unlockEvents = ['pointerdown', 'click', 'keydown', 'touchstart'];
    function removeUnlockListeners() {
      unlockEvents.forEach((evt) => window.removeEventListener(evt, unlockPaperAudio));
    }

    function unlockPaperAudio() {
      const ctx = getTearAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      primeMediaElement(handwritingAudio).then((hwOk) => {
        if (hwOk) {
          if (!ctx || ctx.state === 'running') {
            removeUnlockListeners();
          }
          if (pendingHandwritingReplay && !hasPlayedHandwritingAudio && !hasTriggered && !aboutSection.classList.contains('open')) {
            pendingHandwritingReplay = false;
            aboutSection.classList.remove('paper-text-revealed');
            void aboutSection.offsetWidth;
            aboutSection.classList.add('paper-text-revealed');
            playHandwritingSound();
          }
        }
      });
    }

    unlockEvents.forEach((evt) => {
      window.addEventListener(evt, unlockPaperAudio, { passive: true });
    });

    function stopHandwritingSound() {
      pendingHandwritingReplay = false;
      if (handwritingAudio && !handwritingAudio.paused) {
        handwritingAudio.pause();
        handwritingAudio.currentTime = 0;
      }
    }

    function playPaperTearSound() {
      if (hasPlayedTearAudio) return;
      const ctx = getTearAudioContext();
      if (!ctx) return;
      hasPlayedTearAudio = true;

      const triggerRip = () => {
        if (ctx.state !== 'running') {
          hasPlayedTearAudio = false;
          return;
        }
        const buffer = getTearNoiseBuffer(ctx);
        const now = ctx.currentTime + 0.01;
        const dur = 0.42;

        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2800, now);
        filter.frequency.exponentialRampToValueAtTime(900, now + dur);
        filter.Q.value = 1.1;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.55, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        src.start(now, 0, dur + 0.02);
        src.stop(now + dur + 0.03);
      };

      if (ctx.state === 'suspended') {
        ctx.resume().then(triggerRip).catch(() => {
          hasPlayedTearAudio = false;
        });
      } else {
        triggerRip();
      }
    }

    function playHandwritingSound() {
      if (hasPlayedHandwritingAudio || !handwritingAudio) return;
      if (hasTriggered || aboutSection.classList.contains('open')) return;
      handwritingAudio.currentTime = 0;
      const p = handwritingAudio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          hasPlayedHandwritingAudio = true;
          pendingHandwritingReplay = false;
          handwritingAudio.dataset.primed = '1';
        }).catch(() => {
          pendingHandwritingReplay = true;
        });
      } else {
        hasPlayedHandwritingAudio = true;
      }
    }

    function revealPaperText() {
      if (!aboutSection.classList.contains('paper-text-revealed')) {
        aboutSection.classList.add('paper-text-revealed');
        playHandwritingSound();

        const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!prefersReduced) {
          isHandwritingBusy = true;
          if (handwritingLockTimer) clearTimeout(handwritingLockTimer);
          handwritingLockTimer = setTimeout(() => {
            isHandwritingBusy = false;
            handwritingLockTimer = null;
          }, 5450);
        }
      }
    }

    function smoothSnapTo(targetY, duration = 1400, onComplete) {
      if (snapAnimId) cancelAnimationFrame(snapAnimId);
      const startY = window.scrollY;
      const distance = targetY - startY;
      const startTime = performance.now();

      function easeInOutCubic(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      }

      function step(now) {
        if (!isAutoSnapping) {
          snapAnimId = null;
          return;
        }
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        window.scrollTo({
          top: startY + distance * easeInOutCubic(t),
          behavior: 'instant'
        });
        lastScrollY = window.scrollY;

        if (t < 1) {
          snapAnimId = requestAnimationFrame(step);
        } else {
          snapAnimId = null;
          isAutoSnapping = false;
          if (typeof onComplete === 'function') onComplete();
        }
      }

      snapAnimId = requestAnimationFrame(step);
    }

    function applyTearProgress(p) {
      tearProgress = Math.max(0, Math.min(1, p));
      if (leftHalf) {
        leftHalf.style.transform = `translate3d(${-tearProgress * 26}%, ${tearProgress * 22}px, 0) rotate(${-tearProgress * 10}deg)`;
      }
      if (rightHalf) {
        rightHalf.style.transform = `translate3d(${tearProgress * 26}%, ${tearProgress * 22}px, 0) rotate(${tearProgress * 10}deg)`;
      }
      if (tearGrip) {
        tearGrip.style.transform = `translateY(${tearProgress * 180}px)`;
        tearGrip.style.opacity = String(Math.max(0, 1 - tearProgress * 1.4));
      }
    }

    function resetTearProgress() {
      profilePaperCover.classList.remove('is-tearing');
      if (leftHalf) leftHalf.style.transform = '';
      if (rightHalf) rightHalf.style.transform = '';
      if (tearGrip) {
        tearGrip.style.transform = '';
        tearGrip.style.opacity = '';
      }
      tearProgress = 0;
      targetGateTearProgress = 0;
      hasPlayedTearAudio = false;
    }

    function completePaperTear() {
      if (hasTriggered || aboutSection.classList.contains('open')) return;
      hasTriggered = true;
      isPointerActive = false;
      isAutoSnapping = false;
      isGateLocked = false;
      isHandwritingBusy = false;
      if (handwritingLockTimer) {
        clearTimeout(handwritingLockTimer);
        handwritingLockTimer = null;
      }
      if (tearAnimId) {
        cancelAnimationFrame(tearAnimId);
        tearAnimId = null;
      }
      stopHandwritingSound();
      playPaperTearSound();
      if (snapAnimId) {
        cancelAnimationFrame(snapAnimId);
        snapAnimId = null;
      }
      profilePaperCover.classList.remove('is-tearing');

      const lockedTop = window.scrollY + aboutSection.getBoundingClientRect().top;

      if (leftHalf) leftHalf.style.transform = '';
      if (rightHalf) rightHalf.style.transform = '';
      if (tearGrip) {
        tearGrip.style.transform = '';
        tearGrip.style.opacity = '';
      }
      if (tearSpine) tearSpine.style.opacity = '0';

      aboutSection.classList.add('open');
      profilePaperCover.setAttribute('aria-expanded', 'true');
      aboutContent.removeAttribute('aria-hidden');
      aboutContent.inert = false;

      document.body.classList.remove('page-locked-below-about');
      if (window.scrollY > lockedTop) {
        window.scrollTo({ top: lockedTop, behavior: 'instant' });
      }
      window.dispatchEvent(new Event('resize'));
      updateActiveNav();
    }

    function lockScrollGate() {
      if (hasTriggered || aboutSection.classList.contains('open')) return;
      lockedScrollY = Math.max(0, Math.round(window.scrollY + aboutSection.getBoundingClientRect().top));
      isGateLocked = true;
      window.scrollTo({ top: lockedScrollY, behavior: 'instant' });
      lastScrollY = lockedScrollY;
      revealPaperText();
    }

    function stepGateTear() {
      if (hasTriggered || !isGateLocked || isPointerActive) {
        tearAnimId = null;
        return;
      }

      const diff = targetGateTearProgress - tearProgress;
      const nextProgress = Math.abs(diff) < 0.002
        ? targetGateTearProgress
        : tearProgress + diff * 0.14;

      if (nextProgress > 0.001) {
        profilePaperCover.classList.add('is-tearing');
        applyTearProgress(nextProgress);
        if (nextProgress >= 0.12) {
          playPaperTearSound();
        }
        if (nextProgress >= 0.8) {
          tearAnimId = null;
          completePaperTear();
          return;
        }
      } else {
        resetTearProgress();
      }

      if (Math.abs(targetGateTearProgress - tearProgress) >= 0.002) {
        tearAnimId = requestAnimationFrame(stepGateTear);
      } else {
        tearAnimId = null;
      }
    }

    function applyGateDelta(deltaY) {
      if (!isGateLocked || hasTriggered) return false;
      if (deltaY < 0 && targetGateTearProgress <= 0 && tearProgress <= 0.005) {
        // Always allow scrolling back up to hero when tear hasn't started
        isGateLocked = false;
        isHandwritingBusy = false;
        hasSnappedToAbout = false;
        if (handwritingLockTimer) {
          clearTimeout(handwritingLockTimer);
          handwritingLockTimer = null;
        }
        return false;
      }
      if (isHandwritingBusy) {
        return true;
      }

      targetGateTearProgress = Math.max(0, Math.min(1, targetGateTearProgress + deltaY / 520));
      if (!tearAnimId) {
        tearAnimId = requestAnimationFrame(stepGateTear);
      }
      return true;
    }

    function handleScrollTear() {
      if (hasTriggered || aboutSection.classList.contains('open')) return;

      if (isGateLocked) {
        const diff = window.scrollY - lockedScrollY;
        if (diff !== 0) {
          window.scrollTo({ top: lockedScrollY, behavior: 'instant' });
          lastScrollY = lockedScrollY;
          if (diff > 0) applyGateDelta(diff);
        }
        return;
      }

      const currentScrollY = window.scrollY;
      const scrollingDown = currentScrollY > lastScrollY;
      lastScrollY = currentScrollY;

      const rect = aboutSection.getBoundingClientRect();

      if (rect.top > window.innerHeight * 0.55) {
        hasSnappedToAbout = false;
        if (snapSettleTimer) {
          clearTimeout(snapSettleTimer);
          snapSettleTimer = null;
        }
      }

      if (isAutoSnapping) {
        return;
      }

      if (snapSettleTimer) {
        clearTimeout(snapSettleTimer);
        snapSettleTimer = null;
      }

      if (!isPointerActive && !hasSnappedToAbout && scrollingDown && rect.top < window.innerHeight * 0.45 && rect.top > 12) {
        snapSettleTimer = setTimeout(() => {
          snapSettleTimer = null;
          if (hasTriggered || isPointerActive || isGateLocked || aboutSection.classList.contains('open')) return;
          const curRect = aboutSection.getBoundingClientRect();
          if (curRect.top < window.innerHeight * 0.48 && curRect.top > 12) {
            hasSnappedToAbout = true;
            isAutoSnapping = true;
            smoothSnapTo(window.scrollY + curRect.top, 750, lockScrollGate);
          }
        }, 140);
        return;
      }

      if (scrollingDown && rect.top <= 12) {
        hasSnappedToAbout = true;
        lockScrollGate();
      }
    }

    function cancelAutoSnap() {
      if (snapSettleTimer) {
        clearTimeout(snapSettleTimer);
        snapSettleTimer = null;
      }
      if (isAutoSnapping) {
        isAutoSnapping = false;
        if (snapAnimId) {
          cancelAnimationFrame(snapAnimId);
          snapAnimId = null;
        }
      }
    }

    window.addEventListener('wheel', (e) => {
      if (hasTriggered || aboutSection.classList.contains('open')) return;
      if (isAutoSnapping) {
        if (e.deltaY < 0) {
          cancelAutoSnap();
          hasSnappedToAbout = false;
          return;
        }
        e.preventDefault();
        return;
      }
      if (isGateLocked) {
        const consumed = applyGateDelta(e.deltaY);
        if (consumed) {
          e.preventDefault();
        }
      }
    }, { passive: false });

    window.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 0) {
        gateTouchStartY = e.touches[0].clientY;
      }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (hasTriggered || aboutSection.classList.contains('open')) return;
      if (e.touches && e.touches.length > 0) {
        const currentY = e.touches[0].clientY;
        const deltaY = gateTouchStartY !== null ? (gateTouchStartY - currentY) : 0;
        gateTouchStartY = currentY;
        if (isAutoSnapping) {
          if (deltaY < -4) {
            cancelAutoSnap();
            hasSnappedToAbout = false;
            return;
          }
          e.preventDefault();
          return;
        }
        if (isGateLocked) {
          const consumed = applyGateDelta(deltaY);
          if (consumed) {
            e.preventDefault();
          }
        }
      }
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (hasTriggered || aboutSection.classList.contains('open') || !isGateLocked) return;
      const downKeys = ['ArrowDown', 'PageDown', ' ', 'End'];
      const upKeys = ['ArrowUp', 'PageUp', 'Home'];
      if (downKeys.includes(e.key)) {
        e.preventDefault();
        applyGateDelta(90);
      } else if (upKeys.includes(e.key)) {
        const consumed = applyGateDelta(-90);
        if (consumed) e.preventDefault();
      }
    });

    window.addEventListener('scroll', handleScrollTear, { passive: true });
    handleScrollTear();

    profilePaperCover.addEventListener('pointerdown', (e) => {
      if (hasTriggered || aboutSection.classList.contains('open')) return;
      isPointerActive = true;
      didDrag = false;
      pointerStartX = e.clientX;
      pointerStartY = e.clientY;
      profilePaperCover.classList.add('is-tearing');
    });

    window.addEventListener('pointermove', (e) => {
      if (!isPointerActive || hasTriggered) return;
      const dx = e.clientX - pointerStartX;
      const dy = e.clientY - pointerStartY;
      if (Math.hypot(dx, dy) > 6) didDrag = true;

      // Pulling down along the seam or pulling apart horizontally tears the paper progressively
      const progress = Math.max(dy / 200, Math.abs(dx) / 180);
      applyTearProgress(progress);
      if (progress >= 0.12) {
        playPaperTearSound();
      }

      if (progress >= 0.45) {
        isPointerActive = false;
        completePaperTear();
      }
    });

    window.addEventListener('pointerup', () => {
      if (!isPointerActive || hasTriggered) return;
      isPointerActive = false;
      if (!didDrag || tearProgress >= 0.35) {
        completePaperTear();
      } else {
        resetTearProgress();
        handleScrollTear();
      }
    });

    window.addEventListener('pointercancel', () => {
      if (!isPointerActive || hasTriggered) return;
      isPointerActive = false;
      handleScrollTear();
    });

    profilePaperCover.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        completePaperTear();
      }
    });
  }

  // ── Typewriter Effect for "Hello, Kevin Hermando Rama." (Looping) ──
  const typewriterTarget = document.getElementById('typewriter-text');
  if (typewriterTarget) {
    const fullText = "Hello, Kevin Hernando.";
    let charIndex = 0;
    let isDeleting = false;
    const typeSpeed = 80;
    const deleteSpeed = 45;
    const pauseAtEnd = 2200; // Pause when fully typed
    const pauseAtStart = 500;  // Pause when empty before retyping

    function typeWriterLoop() {
      if (!isDeleting) {
        // Typing forward
        typewriterTarget.textContent = fullText.substring(0, charIndex + 1);
        charIndex++;

        if (charIndex === fullText.length) {
          isDeleting = true;
          setTimeout(typeWriterLoop, pauseAtEnd);
          return;
        }
        setTimeout(typeWriterLoop, typeSpeed);
      } else {
        // Deleting backward
        typewriterTarget.textContent = fullText.substring(0, charIndex - 1);
        charIndex--;

        if (charIndex === 0) {
          isDeleting = false;
          setTimeout(typeWriterLoop, pauseAtStart);
          return;
        }
        setTimeout(typeWriterLoop, deleteSpeed);
      }
    }

    setTimeout(typeWriterLoop, 400);
  }

  // 1. Interactive TO-DO List
  const todoList = document.getElementById('todo-list');
  const todoCounter = document.getElementById('todo-counter');

  function updateTodoCount() {
    const total = todoList.querySelectorAll('li').length;
    const completed = todoList.querySelectorAll('li.completed').length;
    todoCounter.textContent = `${completed}/${total}`;
  }

  todoList.addEventListener('click', (e) => {
    const li = e.target.closest('li');
    if (!li) return;
    li.classList.toggle('completed');
    const checkbox = li.querySelector('.todo-checkbox');
    if (li.classList.contains('completed')) {
      checkbox.innerHTML = '<i class="bi bi-check-lg"></i>';
    } else {
      checkbox.innerHTML = '';
    }
    updateTodoCount();
  });

  // 2. Toolbar Tools Switcher & Cursors
  const dockButtons = document.querySelectorAll('.dock-btn');
  dockButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      dockButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const tool = btn.dataset.tool;

      // Update cursor without clobbering existing body classes
      Array.from(document.body.classList)
        .filter((cls) => cls.startsWith('tool-'))
        .forEach((cls) => document.body.classList.remove(cls));
      document.body.classList.add(`tool-${tool}`);
      if (tool === 'grid') {
        document.body.classList.toggle('dense-grid');
      } else if (tool === 'spin') {
        const box = document.getElementById('portfolio-box');
        box.style.transition = 'transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)';
        box.style.transform = 'rotate(-5deg) scale(1.08)';
        setTimeout(() => {
          box.style.transform = 'none';
        }, 600);
      }
    });
  });

  // ── 4. Works 3D Cylindrical Carousel ─────────────────────────────────
  const WORKS_DATA = [
    {
      id: 1,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'Ramadan Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-ramadan.jpg'
    },
    {
      id: 2,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'Smartwatch Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-smartwatch.jpg'
    },
    {
      id: 3,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'EU Care ',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-history.jpg'
    },
    {
      id: 4,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'Serum Bottle Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-eu-glycerin.jpg'
    },
    {
      id: 5,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'Hydration Wave Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-eu-ripple.jpg'
    },
    {
      id: 6,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'Skincare Formula Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-eu-alcohol.jpg'
    },
    {
      id: 7,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'Monochrome Mood Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-drop.jpg'
    },
    {
      id: 8,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'Teh Pucuk Beverage Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-teh-pucuk.png'
    },
    {
      id: 9,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'Cosmetics Campaign Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-eu-hello.jpg'
    },
    {
      id: 10,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'AirPods Audio Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-airpods.jpg'
    },
    {
      id: 11,
      cat: 'feed',
      catLabel: 'Poster',
      title: 'Fashion Editorial Poster',
      subtitle: 'Poster',
      desc: 'Poster',
       
      img: 'assets/images/works/feed-closmain.jpg'
    },
    {
      id: 12,
      cat: 'story',
      catLabel: 'Instagram Story',
      title: 'Hand Sanitizer Story',
      subtitle: 'Instagram Story',
      desc: 'Instagram Story',
       
      img: 'assets/images/works/story-eu-bottle.jpg',
      isContain: true
    },
    {
      id: 13,
      cat: 'story',
      catLabel: 'Instagram Story',
      title: 'Sold Out Announcement Story',
      subtitle: 'Instagram Story',
      desc: 'Instagram Story',
       
      img: 'assets/images/works/story-eu-soldout.jpg',
      isContain: true
    },
    {
      id: 14,
      cat: 'idcard',
      catLabel: 'ID Card',
      title: 'ID Card Badge',
      subtitle: 'ID Card',
      desc: 'ID Card',
       
      img: 'assets/images/works/idcard-msp.jpg',
      isContain: true
    },
    {
      id: 15,
      cat: 'idcard',
      catLabel: 'Lanyard',
      title: 'Lanyard Strap',
      subtitle: 'Lanyard',
      desc: 'Lanyard',
       
      img: 'assets/images/works/lanyard-msp.png',
      isContain: false
    },
    {
      id: 16,
      cat: 'mockup',
      catLabel: 'Mockup',
      title: 'Bus Stop Advertisement Mockup',
      subtitle: 'Mockup',
      desc: 'Mockup',
       
      img: 'assets/images/works/mockup-bus-stop.jpg'
    },
    {
      id: 17,
      cat: 'brochure',
      catLabel: 'Infografis',
      title: 'Malaysia Climate Infographic',
      subtitle: 'Infografis',
      desc: 'Infografis',
       
      img: 'assets/images/works/infographic-iklim-malaysia.jpg',
      isContain: true
    },
    {
      id: 18,
      cat: 'brochure',
      catLabel: 'Infografis',
      title: 'MSP Recruitment Infographic',
      subtitle: 'Infografis',
      desc: 'Infografis',
       
      img: 'assets/images/works/infographic-msp.jpg',
      isContain: true
    },
    {
      id: 19,
      cat: 'brochure',
      catLabel: 'Brosur',
      title: 'Tri-Fold Brochure',
      subtitle: 'Brosur',
      desc: 'Brosur',
       
      img: 'assets/images/works/brochure-metschool-trifold.jpg',
      isContain: true
    }
  ];

  const carouselScene = document.getElementById('carousel-scene');
  const carouselRing = document.getElementById('carousel-ring');
  const carouselPrevBtn = document.getElementById('carousel-prev');
  const carouselNextBtn = document.getElementById('carousel-next');
  const filterBtns = document.querySelectorAll('.filter-btn');

  // Details elements
  const detailsCounter = document.getElementById('details-counter');
  const detailsCatTag = document.getElementById('details-cat-tag');
  const detailsWorkTitle = document.getElementById('details-work-title');
  const detailsWorkDesc = document.getElementById('details-work-desc');
  const detailsZoomBtn = document.getElementById('details-zoom-btn');

  // Lightbox / Spotlight View elements
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lb-img');
  const lbTitle = document.getElementById('lb-title');
  const lbSubtitle = document.getElementById('lb-subtitle');
  const lbDesc = document.getElementById('lb-desc');
  const lbCat = document.getElementById('lb-cat');
  const lbClose = document.getElementById('lb-close');

  let lightboxOpenedAt = 0;

  function openLightbox(item) {
    if (!lightbox || !item) return;
    lightboxOpenedAt = Date.now();

    if (lbImg) {
      lbImg.src = item.img;
      lbImg.alt = item.title;
    }
    if (lbTitle) lbTitle.textContent = item.title;
    if (lbSubtitle) lbSubtitle.textContent = item.subtitle || item.catLabel;
    if (lbDesc) {
      lbDesc.textContent = item.desc || '';
      lbDesc.style.display = item.desc ? 'block' : 'none';
    }
    if (lbCat) lbCat.textContent = item.catLabel;

    lightbox.classList.add('active');
  }

  function closeLightbox(force = false) {
    if (!lightbox) return;
    // Debounce to prevent synthetic touch / ghost click from immediately closing modal on mobile
    if (!force && Date.now() - lightboxOpenedAt < 400) return;

    lightbox.classList.remove('active');
  }

  if (lbClose) {
    lbClose.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeLightbox(true);
    });
  }

  const spotlightCard = document.getElementById('spotlight-card');
  if (spotlightCard) {
    spotlightCard.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }

  if (lightbox) {
    lightbox.addEventListener('click', (e) => {
      // Ignore click if it fired within 400ms of opening (synthetic touch/ghost click)
      if (Date.now() - lightboxOpenedAt < 400) return;
      if (e.target === lightbox) {
        e.preventDefault();
        closeLightbox(true);
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lightbox && lightbox.classList.contains('active')) {
      closeLightbox(true);
    }
  });

  if (detailsZoomBtn) {
    detailsZoomBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activeCardsData && activeCardsData[currentIndex]) {
        openLightbox(activeCardsData[currentIndex]);
      }
    });
  }

  // ── Achievement Section Filter & Lightbox Inspection ─────────────
  (function initAchievementSection() {
    const filterBtns = document.querySelectorAll('.achieve-filter-btn');
    const certCards = document.querySelectorAll('.cert-card');

    if (filterBtns.length > 0 && certCards.length > 0) {
      filterBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          filterBtns.forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');

          const filterVal = btn.getAttribute('data-filter');
          certCards.forEach((card) => {
            const cardYear = card.getAttribute('data-year');
            if (filterVal === 'all' || cardYear === filterVal) {
              card.classList.remove('is-hidden');
            } else {
              card.classList.add('is-hidden');
            }
          });
        });
      });
    }

    function openCertModal(card) {
      if (!card) return;
      const imgEl = card.querySelector('.cert-img');
      const title = card.getAttribute('data-title') || card.querySelector('.cert-title')?.textContent?.trim() || 'Sertifikat Penghargaan';
      const ref = card.getAttribute('data-ref') || '';
      const date = card.getAttribute('data-date') || '';
      const summaryEl = card.querySelector('.cert-summary');
      const desc = summaryEl ? summaryEl.textContent.trim() : '';

      if (imgEl && typeof openLightbox === 'function') {
        openLightbox({
          img: imgEl.getAttribute('src') || imgEl.src,
          title: title,
          subtitle: `Sertifikat Penghargaan • REF: #${ref} • ${date}`,
          desc: desc,
          catLabel: 'CERTIFICATE • MSP'
        });
      }
    }

    // Attach explicit click & touch handlers for View Full Screen and Inspect buttons
    const achievementGrid = document.getElementById('achievement-grid');
    if (achievementGrid) {
      achievementGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.cert-card');
        if (!card) return;
        if (e.target.closest('.cert-action-btn') || e.target.closest('.cert-view-pill') || e.target.closest('.cert-image-wrap')) {
          e.preventDefault();
          e.stopPropagation();
        }
        openCertModal(card);
      });
    }
  })();

  // Carousel State
  let currentCategory = 'all';
  let activeCardsData = [];
  let currentIndex = 0;
  let currentAngle = 0;
  let currentRadius = 400;

  function buildActiveCards(category) {
    let filtered = category === 'all'
      ? WORKS_DATA
      : WORKS_DATA.filter((item) => item.cat === category);

    if (filtered.length === 0) filtered = WORKS_DATA;

    // Ensure a rich 3D cylindrical ring (minimum 6 cards)
    let cards = [];
    if (filtered.length === 1) {
      for (let i = 0; i < 6; i++) {
        cards.push({ ...filtered[0], virtualIdx: i, totalOriginal: 1, origIdx: 0 });
      }
    } else if (filtered.length === 2) {
      for (let cycle = 0; cycle < 3; cycle++) {
        filtered.forEach((item, idx) => {
          cards.push({ ...item, virtualIdx: cards.length, totalOriginal: 2, origIdx: idx });
        });
      }
    } else if (filtered.length === 3) {
      for (let cycle = 0; cycle < 2; cycle++) {
        filtered.forEach((item, idx) => {
          cards.push({ ...item, virtualIdx: cards.length, totalOriginal: 3, origIdx: idx });
        });
      }
    } else {
      cards = filtered.map((item, idx) => ({
        ...item,
        virtualIdx: idx,
        totalOriginal: filtered.length,
        origIdx: idx
      }));
    }

    return { cards, totalUnique: filtered.length };
  }

  function updateCarouselTransform(smooth = true) {
    if (!carouselRing) return;
    if (smooth) {
      carouselRing.style.transition = 'transform 0.65s cubic-bezier(0.2, 0.8, 0.25, 1)';
    } else {
      carouselRing.style.transition = 'none';
    }
    carouselRing.style.transform = `translateZ(-${currentRadius}px) rotateY(${currentAngle}deg)`;

    // Update active, neighbor, and distant highlights on cards for strong 3D depth
    const cardEls = carouselRing.querySelectorAll('.carousel-card');
    const count = activeCardsData.length;
    cardEls.forEach((card, idx) => {
      let dist = Math.abs(idx - currentIndex);
      dist = Math.min(dist, count - dist); // shortest distance along ring

      card.classList.remove('is-active', 'is-neighbor', 'is-distant');
      if (dist === 0) {
        card.classList.add('is-active');
      } else if (dist === 1) {
        card.classList.add('is-neighbor');
      } else {
        card.classList.add('is-distant');
      }
    });
  }

  function updateDetailsCard() {
    if (!activeCardsData || activeCardsData.length === 0) return;
    const currentItem = activeCardsData[currentIndex];
    if (!currentItem) return;

    const detailsCard = document.getElementById('carousel-details-card');

    if (detailsCounter) {
      const currentNum = (currentItem.origIdx + 1).toString().padStart(2, '0');
      const totalNum = currentItem.totalOriginal.toString().padStart(2, '0');
      detailsCounter.textContent = `${currentNum} / ${totalNum}`;
    }

    if (detailsCatTag) detailsCatTag.textContent = currentItem.catLabel;
    if (detailsWorkTitle) detailsWorkTitle.textContent = currentItem.title;
    if (detailsWorkDesc) detailsWorkDesc.textContent = currentItem.desc;

    if (detailsToolsList) {
      detailsToolsList.innerHTML = '';
      if (Array.isArray(currentItem.tools) && currentItem.tools.length > 0) {
        currentItem.tools.forEach((t, idx) => {
          const pill = document.createElement('span');
          pill.className = 'details-tool-pill';
          pill.style.animationDelay = `${0.04 + idx * 0.04}s`;
          pill.textContent = t;
          detailsToolsList.appendChild(pill);
        });
      }
    }

    if (detailsZoomBtn) {
      detailsZoomBtn.onclick = () => openLightbox(currentItem);
    }

    // Trigger smooth entrance animation on details update
    if (detailsCard) {
      detailsCard.classList.remove('is-updating');
      void detailsCard.offsetWidth; // Force CSS reflow to replay animations
      detailsCard.classList.add('is-updating');
    }
  }

  function renderCarousel(category, initialIndex = 0, isCategorySwitch = false) {
    if (!carouselRing) return;

    currentCategory = category;
    const { cards } = buildActiveCards(category);
    activeCardsData = cards;
    currentIndex = initialIndex;

    const count = cards.length;
    const stepAngle = 360 / count;

    // Calculate cylinder radius dynamically based on screen width & count
    const isMobile = window.innerWidth <= 640;
    const cardWidth = isMobile ? 250 : 310;
    currentRadius = Math.max(isMobile ? 270 : 380, Math.round((cardWidth / 2) / Math.tan(Math.PI / count)) + 25);

    carouselRing.innerHTML = '';

    cards.forEach((item, i) => {
      const cardEl = document.createElement('article');
      cardEl.className = 'carousel-card';
      if (isCategorySwitch) {
        cardEl.classList.add('is-entering-category');
      }
      if (i === currentIndex) cardEl.classList.add('is-active');

      const cardAngle = i * stepAngle;
      cardEl.style.transform = `rotateY(${cardAngle}deg) translateZ(${currentRadius}px)`;

      const delaySec = isCategorySwitch ? (Math.min(i, 8) * 0.042).toFixed(3) : 0;

      const cardInner = document.createElement('div');
      cardInner.className = 'carousel-card-inner';
      if (isCategorySwitch) {
        cardInner.style.animationDelay = `${delaySec}s`;
      }

      const cardFront = document.createElement('div');
      cardFront.className = 'carousel-card-front';

      const mediaWrap = document.createElement('div');
      mediaWrap.className = 'carousel-media-wrap';

      const badge = document.createElement('span');
      badge.className = 'carousel-card-badge';
      badge.textContent = item.catLabel || '';

      const zoomHint = document.createElement('div');
      zoomHint.className = 'carousel-zoom-hint';
      zoomHint.title = 'Zoom In';
      const zoomIcon = document.createElement('i');
      zoomIcon.className = 'bi bi-zoom-in';
      zoomHint.appendChild(zoomIcon);

      const imgEl = document.createElement('img');
      imgEl.src = item.img || '';
      imgEl.alt = item.title || '';
      if (item.isContain) imgEl.className = 'contain';
      imgEl.loading = 'lazy';

      mediaWrap.append(badge, zoomHint, imgEl);

      const cardMeta = document.createElement('div');
      cardMeta.className = 'carousel-card-meta';
      const cardTitle = document.createElement('h4');
      cardTitle.className = 'carousel-card-title';
      cardTitle.textContent = item.title || '';
      const cardDesc = document.createElement('span');
      cardDesc.className = 'carousel-card-desc';
      cardDesc.textContent = item.subtitle || item.catLabel || '';
      cardMeta.append(cardTitle, cardDesc);

      cardFront.append(mediaWrap, cardMeta);

      const cardBack = document.createElement('div');
      cardBack.className = 'carousel-card-back';
      cardBack.innerHTML = `
        <div class="back-stamp">
          <span class="back-logo">KEVIN. H</span>
          <span class="back-tag">STUDIO ARCHIVE • 2026</span>
          <i class="bi bi-grid-3x3 back-grid-icon"></i>
        </div>
      `;

      cardInner.append(cardFront, cardBack);
      cardEl.appendChild(cardInner);

      cardEl.addEventListener('click', (e) => {
        if (i === currentIndex) {
          openLightbox(item);
        } else {
          // Rotate to click target
          goToIndex(i);
        }
      });

      carouselRing.appendChild(cardEl);
    });

    currentAngle = -currentIndex * stepAngle;
    updateCarouselTransform(false);
    updateDetailsCard();

    if (isCategorySwitch) {
      setTimeout(() => {
        const enteredCards = carouselRing.querySelectorAll('.carousel-card.is-entering-category');
        enteredCards.forEach((c) => c.classList.remove('is-entering-category'));
      }, 650);
    }
  }

  function goToIndex(newIndex) {
    if (!activeCardsData || activeCardsData.length === 0) return;
    const count = activeCardsData.length;
    currentIndex = ((newIndex % count) + count) % count;
    const stepAngle = 360 / count;
    currentAngle = -currentIndex * stepAngle;
    updateCarouselTransform(true);
    updateDetailsCard();
  }

  function rotateCarousel(delta) {
    goToIndex(currentIndex + delta);
  }

  // Prev / Next Controls
  if (carouselPrevBtn) {
    carouselPrevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      rotateCarousel(-1);
    });
  }

  if (carouselNextBtn) {
    carouselNextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      rotateCarousel(1);
    });
  }

  // Filter Buttons with Category Switch Transition
  let categorySwitchTimeout = null;

  function switchCategory(targetCategory) {
    if (targetCategory === currentCategory && activeCardsData && activeCardsData.length > 0) return;

    document.querySelectorAll('.filter-btn').forEach((b) => {
      if (b.dataset.filter === targetCategory) {
        b.classList.add('active');
      } else {
        b.classList.remove('active');
      }
    });

    if (categorySwitchTimeout) {
      clearTimeout(categorySwitchTimeout);
    }

    const worksContainer = document.getElementById('works-3d-container');
    if (worksContainer) {
      worksContainer.classList.add('is-switching-category');
    }

    categorySwitchTimeout = setTimeout(() => {
      categorySwitchTimeout = null;
      renderCarousel(targetCategory, 0, true);
      if (worksContainer) {
        worksContainer.classList.remove('is-switching-category');
      }
    }, 180);
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchCategory(btn.dataset.filter);
    });
  });

  // Drag & Swipe Interaction
  if (carouselScene) {
    let isDragging = false;
    let dragStartX = 0;
    let dragStartAngle = 0;
    let hasDragged = false;

    carouselScene.addEventListener('pointerdown', (e) => {
      // Don't drag if clicking buttons
      if (e.target.closest('.carousel-arrow') || e.target.closest('.carousel-details-card')) return;
      isDragging = true;
      hasDragged = false;
      dragStartX = e.clientX;
      dragStartAngle = currentAngle;
      carouselScene.classList.add('is-dragging');
      carouselRing.style.transition = 'none';
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartX;
      if (Math.abs(dx) > 6) {
        hasDragged = true;
      }
      const count = activeCardsData.length;
      const isMobile = window.innerWidth <= 640;
      const cardWidth = isMobile ? 250 : 310;
      const sensitivity = 360 / (count * cardWidth);
      currentAngle = dragStartAngle + dx * sensitivity * 1.1;
      carouselRing.style.transform = `translateZ(-${currentRadius}px) rotateY(${currentAngle}deg)`;
    });

    window.addEventListener('pointerup', () => {
      if (!isDragging) return;
      isDragging = false;
      carouselScene.classList.remove('is-dragging');

      if (hasDragged) {
        const count = activeCardsData.length;
        const stepAngle = 360 / count;
        let snapIdx = Math.round(-currentAngle / stepAngle);
        goToIndex(snapIdx);
      }
    });

    window.addEventListener('pointercancel', () => {
      if (!isDragging) return;
      isDragging = false;
      carouselScene.classList.remove('is-dragging');
    });

    // Mouse wheel horizontal rotation
    let wheelTimer = null;
    carouselScene.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || Math.abs(e.deltaY) > 20) {
        e.preventDefault();
        if (wheelTimer) return;
        const dir = e.deltaX !== 0 ? Math.sign(e.deltaX) : Math.sign(e.deltaY);
        rotateCarousel(dir);
        wheelTimer = setTimeout(() => { wheelTimer = null; }, 320);
      }
    }, { passive: false });
  }

  // Keyboard navigation when works section is in view
  window.addEventListener('keydown', (e) => {
    if (lightbox && lightbox.classList.contains('active')) return;
    const worksSection = document.getElementById('works');
    if (!worksSection) return;
    const rect = worksSection.getBoundingClientRect();
    const isVisible = rect.top < window.innerHeight && rect.bottom > 0;
    if (!isVisible) return;

    if (e.key === 'ArrowLeft') {
      rotateCarousel(-1);
    } else if (e.key === 'ArrowRight') {
      rotateCarousel(1);
    }
  });

  // Initialize Works 3D Carousel on Load
  renderCarousel('all', 0);

  // Resize handler to recalculate radius smoothly
  window.addEventListener('resize', () => {
    if (activeCardsData && activeCardsData.length > 0) {
      const isMobile = window.innerWidth <= 640;
      const cardWidth = isMobile ? 250 : 310;
      const count = activeCardsData.length;
      currentRadius = Math.max(isMobile ? 270 : 380, Math.round((cardWidth / 2) / Math.tan(Math.PI / count)) + 25);
      
      const stepAngle = 360 / count;
      const cardEls = carouselRing.querySelectorAll('.carousel-card');
      cardEls.forEach((card, i) => {
        card.style.transform = `rotateY(${i * stepAngle}deg) translateZ(${currentRadius}px)`;
      });
      updateCarouselTransform(false);
    }
  });

  // Current Year
  const currentYearEl = document.getElementById("currentYear");
  if (currentYearEl) {
    currentYearEl.innerText = new Date().getFullYear();
  }

  // 6. Copy Buttons
  document.querySelectorAll('.copy-pill').forEach((pill) => {
    pill.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const text = pill.dataset.copy;
      if (text) {
        navigator.clipboard.writeText(text);
        const origHTML = pill.innerHTML;
        pill.innerHTML = '<i class="bi bi-check2"></i> Copied!';
        pill.style.background = 'var(--accent-blue-light)';
        setTimeout(() => {
          pill.innerHTML = origHTML;
          pill.style.background = '';
        }, 1800);
      }
    });
  });

  // 7. Back to Top Button
  const backToTop = document.getElementById('back-to-top');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 400) {
      backToTop.classList.add('visible');
    } else {
      backToTop.classList.remove('visible');
    }
  }, { passive: true });

  backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // 7b. Fade-In on Scroll (IntersectionObserver)
  (function initScrollReveal() {
    const revealTargets = document.querySelectorAll(
      '#works .works-header, #works .filter-tabs, #works .works-3d-container, #achievement .achievement-header, #achievement .achievement-stats-ribbon, #achievement .achieve-filter-tabs, #achievement .achievement-grid, #contact'
    );
    if (!revealTargets.length) return;

    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !('IntersectionObserver' in window)) {
      revealTargets.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    revealTargets.forEach((el) => el.classList.add('scroll-reveal'));

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.02,
      rootMargin: '0px 0px -40px 0px'
    });

    revealTargets.forEach((el) => observer.observe(el));
  })();

  // 8. Interactive Autonomous Animated Resize Box
  const portfolioBox = document.getElementById('portfolio-box');
  const resizeBox = document.getElementById('resize-box');
  const dimTag = document.getElementById('handle-dim-tag');
  const handles = document.querySelectorAll('.handle');

  if (resizeBox && portfolioBox && handles.length > 0) {
    const IDLE_RESET_MS = 3000; // Return to original after 3 seconds of not being touched
    const AUTO_CYCLE_MS = 7500; // Makes itself larger every so often (~7.5s)
    let resetTimer = null;
    let autoCycleTimer = null;
    let isHovered = false;
    let isResizing = false;

    function updateDimensions() {
      if (dimTag) {
        const rect = resizeBox.getBoundingClientRect();
        dimTag.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)} px`;
      }
    }

    function returnToOriginal() {
      resizeBox.classList.remove('is-expanded');
      resizeBox.classList.remove('is-dragging');
      resizeBox.classList.remove('show-dims');
      // Re-enable smooth spring transition for return
      resizeBox.style.transition = 'top 0.8s cubic-bezier(0.34, 1.56, 0.64, 1), bottom 0.8s cubic-bezier(0.34, 1.56, 0.64, 1), left 0.8s cubic-bezier(0.34, 1.56, 0.64, 1), right 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)';
      resizeBox.style.setProperty('--box-top', '0px');
      resizeBox.style.setProperty('--box-bottom', '0px');
      resizeBox.style.setProperty('--box-left', '0px');
      resizeBox.style.setProperty('--box-right', '0px');

      const startTime = performance.now();
      const animDuration = 800;
      function stepAnim(time) {
        updateDimensions();
        if (time - startTime < animDuration) {
          requestAnimationFrame(stepAnim);
        } else {
          updateDimensions();
        }
      }
      requestAnimationFrame(stepAnim);
    }

    function scheduleReset() {
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        returnToOriginal();
      }, IDLE_RESET_MS);
    }

    // Automatically make itself larger every so often
    function makeLarger(targetPadX = 60, targetPadY = 24) {
      if (isResizing) return;
      resizeBox.classList.add('show-dims');
      resizeBox.classList.add('is-expanded');
      resizeBox.style.transition = 'top 0.9s cubic-bezier(0.34, 1.56, 0.64, 1), bottom 0.9s cubic-bezier(0.34, 1.56, 0.64, 1), left 0.9s cubic-bezier(0.34, 1.56, 0.64, 1), right 0.9s cubic-bezier(0.34, 1.56, 0.64, 1)';
      resizeBox.style.setProperty('--box-top', `${targetPadY}px`);
      resizeBox.style.setProperty('--box-bottom', `${targetPadY}px`);
      resizeBox.style.setProperty('--box-left', `${targetPadX}px`);
      resizeBox.style.setProperty('--box-right', `${targetPadX}px`);

      const startTime = performance.now();
      const animDuration = 900;
      function stepAnim(time) {
        updateDimensions();
        if (time - startTime < animDuration) {
          requestAnimationFrame(stepAnim);
        } else {
          updateDimensions();
          setTimeout(() => {
            if (!isResizing && !isHovered) {
              resizeBox.classList.remove('show-dims');
            }
          }, 600);
          scheduleReset();
        }
      }
      requestAnimationFrame(stepAnim);
    }

    function startAutoCycle() {
      stopAutoCycle();
      autoCycleTimer = setInterval(() => {
        if (!isResizing && !isHovered) {
          makeLarger(60, 24);
        }
      }, AUTO_CYCLE_MS);
    }

    function stopAutoCycle() {
      if (autoCycleTimer) {
        clearInterval(autoCycleTimer);
        autoCycleTimer = null;
      }
    }

    // Initialize dimensions
    updateDimensions();

    // 1. Initial autonomous expand on page load, then begins recurring cycle
    setTimeout(() => {
      makeLarger(60, 24);
      startAutoCycle();
    }, 700);

    window.addEventListener('resize', updateDimensions);

    // Cancel reset and pause auto-cycle while actively hovering
    portfolioBox.addEventListener('pointerenter', () => {
      isHovered = true;
      clearTimeout(resetTimer);
    });

    portfolioBox.addEventListener('pointerleave', () => {
      isHovered = false;
      if (!isResizing) {
        scheduleReset();
      }
    });

    // 2. Interactive Single-Corner/Edge Dragging (Non-Shift: only picked corner resizes)
    let hasDragged = false;
    let startX = 0;
    let startY = 0;
    let startBox = { top: 0, bottom: 0, left: 0, right: 0 };
    let activeHandle = null;

    handles.forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        clearTimeout(resetTimer);
        stopAutoCycle();

        isResizing = true;
        hasDragged = false;
        activeHandle = handle;
        startX = e.clientX;
        startY = e.clientY;

        // Current independent edge padding values
        const computed = getComputedStyle(resizeBox);
        startBox = {
          top: parseFloat(computed.getPropertyValue('--box-top')) || (resizeBox.classList.contains('is-expanded') ? 24 : 0),
          bottom: parseFloat(computed.getPropertyValue('--box-bottom')) || (resizeBox.classList.contains('is-expanded') ? 24 : 0),
          left: parseFloat(computed.getPropertyValue('--box-left')) || (resizeBox.classList.contains('is-expanded') ? 60 : 0),
          right: parseFloat(computed.getPropertyValue('--box-right')) || (resizeBox.classList.contains('is-expanded') ? 60 : 0)
        };

        resizeBox.classList.remove('is-expanded');
        resizeBox.classList.add('is-dragging');
        resizeBox.classList.add('show-dims');
        handle.classList.add('is-dragging');

        resizeBox.style.setProperty('--box-top', `${startBox.top}px`);
        resizeBox.style.setProperty('--box-bottom', `${startBox.bottom}px`);
        resizeBox.style.setProperty('--box-left', `${startBox.left}px`);
        resizeBox.style.setProperty('--box-right', `${startBox.right}px`);

        document.body.style.userSelect = 'none';
        updateDimensions();
      });
    });

    window.addEventListener('pointermove', (e) => {
      if (!isResizing || !activeHandle) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (Math.hypot(dx, dy) > 3) {
        hasDragged = true;
      }

      const h = activeHandle.dataset.handle || '';

      // Non-Shift resize: ONLY resize the specific picked corner or edge!
      // Opposite edges/corners remain completely pinned and stationary.
      if (h.includes('r')) {
        const newRight = Math.max(-10, Math.min(260, startBox.right + dx));
        resizeBox.style.setProperty('--box-right', `${newRight}px`);
      }
      if (h.includes('l')) {
        const newLeft = Math.max(-10, Math.min(260, startBox.left - dx));
        resizeBox.style.setProperty('--box-left', `${newLeft}px`);
      }
      if (h.includes('b')) {
        const newBottom = Math.max(-10, Math.min(120, startBox.bottom + dy));
        resizeBox.style.setProperty('--box-bottom', `${newBottom}px`);
      }
      if (h.includes('t')) {
        const newTop = Math.max(-10, Math.min(120, startBox.top - dy));
        resizeBox.style.setProperty('--box-top', `${newTop}px`);
      }

      updateDimensions();
    });

    window.addEventListener('pointerup', () => {
      if (!isResizing) return;
      isResizing = false;
      document.body.style.userSelect = '';
      if (activeHandle) {
        activeHandle.classList.remove('is-dragging');
        activeHandle = null;
      }
      resizeBox.classList.remove('is-dragging');
      resizeBox.classList.remove('show-dims');

      if (!hasDragged) {
        // Clicked handle -> spring bounce on the resize box ONLY
        resizeBox.classList.remove('handle-bounce');
        void resizeBox.offsetWidth; // re-flow
        resizeBox.classList.add('handle-bounce');
      }
      updateDimensions();

      // Return to original after 3 seconds of being untouched, then resume auto-cycle
      scheduleReset();
      startAutoCycle();
    });
  }

  // ── Profile Archive Defaults & Renderer ────────────────────────────────
  const DEFAULT_PROFILE_IMG = 'assets/images/profile-kevin.jpg';
  const DEFAULT_LANGUAGES = [
    { name: 'Indonesian', level: 'Native', flag: 'assets/images/flags/id.png' },
    { name: 'Mandarin', level: 'Basic', flag: 'assets/images/flags/cn.png' },
    { name: 'English', level: '', flag: 'assets/images/flags/gb.png' }
  ];
  const DEFAULT_TOOLS = [
    { name: 'Adobe Illustrator', icon: 'assets/images/softwares/illustrator.png' },
    { name: 'Adobe Photoshop', icon: 'assets/images/softwares/photoshop.png' },
    { name: 'Canva Pro', icon: 'assets/images/softwares/canva.png' },
    { name: 'Adobe Premiere Pro', icon: 'assets/images/softwares/premiere.png' },
    { name: 'Adobe InDesign', icon: 'assets/images/softwares/indesign.png' },
    { name: 'Adobe Lightroom', icon: 'assets/images/softwares/lightroom.png' },
    { name: 'Capcut', icon: 'assets/images/softwares/capcut.png' }
  ];

  let currentProfileState = {
    profile_img: null,
    languages: [...DEFAULT_LANGUAGES],
    tools: [...DEFAULT_TOOLS]
  };

  function applyProfileSettings(data) {
    if (!data || typeof data !== 'object') return;
    currentProfileState = {
      profile_img: data.profile_img || null,
      languages: Array.isArray(data.languages) ? data.languages : [...DEFAULT_LANGUAGES],
      tools: Array.isArray(data.tools) ? data.tools : [...DEFAULT_TOOLS]
    };

    const portraitImg = document.getElementById('profile-portrait-img') || document.querySelector('.photo-portrait-card .portrait-img');
    if (portraitImg) {
      portraitImg.src = currentProfileState.profile_img || DEFAULT_PROFILE_IMG;
    }

    if (Array.isArray(data.languages)) {
      const langContainer = document.getElementById('profile-lang-badges') || document.querySelector('.lang-badges');
      if (langContainer) {
        langContainer.innerHTML = '';
        data.languages.forEach((lang) => {
          const chip = document.createElement('span');
          chip.className = 'lang-chip';
          if (lang.flag) {
            const img = document.createElement('img');
            img.src = lang.flag;
            img.alt = lang.name || '';
            img.className = 'flag-icon';
            img.width = 40;
            img.height = 27;
            img.loading = 'lazy';
            img.decoding = 'async';
            chip.appendChild(img);
          }
          const textSpan = document.createElement('span');
          textSpan.className = 'lang-text';
          textSpan.appendChild(document.createTextNode(lang.name || ''));
          if (lang.level) {
            textSpan.appendChild(document.createTextNode(' '));
            const subSpan = document.createElement('span');
            subSpan.className = 'lang-sub';
            subSpan.textContent = `(${lang.level})`;
            textSpan.appendChild(subSpan);
          }
          chip.appendChild(textSpan);
          langContainer.appendChild(chip);
        });
      }
    }

    if (Array.isArray(data.tools)) {
      const toolsContainer = document.getElementById('profile-software-grid') || document.querySelector('.software-tools-grid');
      if (toolsContainer) {
        toolsContainer.innerHTML = '';
        data.tools.forEach((tool) => {
          const card = document.createElement('div');
          card.className = 'software-card';

          const frame = document.createElement('div');
          frame.className = 'software-icon-frame';
          if (tool.icon) {
            const img = document.createElement('img');
            img.src = tool.icon;
            img.alt = tool.name || '';
            img.width = 512;
            img.height = 512;
            img.loading = 'lazy';
            img.decoding = 'async';
            frame.appendChild(img);
          }
          card.appendChild(frame);

          const meta = document.createElement('div');
          meta.className = 'software-meta';
          const nameSpan = document.createElement('span');
          nameSpan.className = 'software-name';
          nameSpan.textContent = tool.name || '';
          meta.appendChild(nameSpan);
          card.appendChild(meta);

          toolsContainer.appendChild(card);
        });
      }
    }
  }

  // ── Load dynamic projects, certificates & profile from Supabase API ────
  (async function loadDynamicPortfolio() {
    const [projSettled, certSettled, profSettled] = await Promise.allSettled([
      fetch('/api/projects'),
      fetch('/api/certificates'),
      fetch('/api/profile')
    ]);

    try {
      const profRes = profSettled.status === 'fulfilled' ? profSettled.value : null;
      if (profRes && profRes.ok) {
        const dbProfile = await profRes.json();
        applyProfileSettings(dbProfile);
      }
    } catch (e) {
      console.warn('Could not load dynamic profile:', e);
    }

    try {
      const projRes = projSettled.status === 'fulfilled' ? projSettled.value : null;
      if (projRes && projRes.ok) {
        const dbProjects = await projRes.json();
        if (Array.isArray(dbProjects) && dbProjects.length > 0) {
          const filterTabs = document.querySelector('.filter-tabs');
          dbProjects.forEach((p) => {
            WORKS_DATA.push({
              id: `db-${p.id}`,
              cat: p.cat,
              catLabel: p.cat_label || p.cat,
              title: p.title,
              subtitle: p.subtitle || p.cat_label || '',
              desc: p.desc,
              img: p.img || ''
            });
            if (filterTabs && !filterTabs.querySelector(`[data-filter="${CSS.escape(p.cat)}"]`)) {
              const btn = document.createElement('button');
              btn.className = 'filter-btn';
              btn.dataset.filter = p.cat;
              btn.textContent = p.cat_label || p.cat;
              btn.addEventListener('click', () => {
                switchCategory(p.cat);
              });
              filterTabs.appendChild(btn);
            }
          });
          const counts = WORKS_DATA.reduce((acc, item) => {
            acc[item.cat] = (acc[item.cat] || 0) + 1;
            return acc;
          }, {});
          if (filterTabs) {
            filterTabs.querySelectorAll('.filter-btn').forEach((btn) => {
              const cat = btn.dataset.filter;
              const baseLabel = btn.textContent.replace(/\s*\(\d+\)$/, '');
              const count = cat === 'all' ? WORKS_DATA.length : (counts[cat] || 0);
              btn.textContent = `${baseLabel} (${count})`;
            });
          }
          renderCarousel('all', 0, false);
          window.dispatchEvent(new Event('resize'));
        }
      }
    } catch (e) {
      console.warn('Could not load dynamic projects:', e);
    }

    try {
      const certRes = certSettled.status === 'fulfilled' ? certSettled.value : null;
      if (certRes && certRes.ok) {
        const dbCerts = await certRes.json();
        const grid = document.getElementById('achievement-grid');
        if (grid && Array.isArray(dbCerts) && dbCerts.length > 0) {
          dbCerts.forEach((c) => {
            const article = document.createElement('article');
            article.className = 'cert-card';
            article.dataset.year = c.issuer || 'Penghargaan';
            article.dataset.title = c.title || '';
            article.dataset.ref = c.ref || '';
            article.dataset.date = c.date || '';

            const clip = document.createElement('div');
            clip.className = 'cert-hanger-clip';
            clip.setAttribute('aria-hidden', 'true');
            clip.innerHTML = '<span class="clip-ring"></span><span class="clip-body"></span>';

            const innerFrame = document.createElement('div');
            innerFrame.className = 'cert-inner-frame';

            const imageWrap = document.createElement('div');
            imageWrap.className = 'cert-image-wrap';
            const certImg = document.createElement('img');
            certImg.src = c.img || '';
            certImg.alt = c.title || '';
            certImg.className = 'cert-img';
            certImg.loading = 'lazy';
            certImg.decoding = 'async';

            const badge = document.createElement('div');
            badge.className = 'cert-badge-floating gold';
            const badgeIcon = document.createElement('i');
            badgeIcon.className = 'bi bi-patch-check-fill';
            const badgeText = document.createElement('span');
            badgeText.textContent = c.issuer || 'VERIFIED';
            badge.append(badgeIcon, badgeText);

            const overlay = document.createElement('div');
            overlay.className = 'cert-hover-overlay';
            overlay.innerHTML = '<span class="cert-view-pill"><i class="bi bi-arrows-fullscreen"></i><span>INSPECT FULL-RES</span></span>';

            imageWrap.append(certImg, badge, overlay);

            const dossier = document.createElement('div');
            dossier.className = 'cert-dossier';

            const dossierTop = document.createElement('div');
            dossierTop.className = 'cert-dossier-top';
            const dateChip = document.createElement('span');
            dateChip.className = 'cert-date-chip';
            const calIcon = document.createElement('i');
            calIcon.className = 'bi bi-calendar3';
            dateChip.append(calIcon, document.createTextNode(` ${c.date || ''}`));
            const refStamp = document.createElement('span');
            refStamp.className = 'cert-ref-stamp';
            refStamp.textContent = c.ref ? `REF: #${c.ref}` : '';
            dossierTop.append(dateChip, refStamp);

            const certTitle = document.createElement('h3');
            certTitle.className = 'cert-title';
            certTitle.textContent = c.title || '';

            const footerMeta = document.createElement('div');
            footerMeta.className = 'cert-footer-meta';
            const issuerInfo = document.createElement('div');
            issuerInfo.className = 'cert-issuer-info';
            const awardIcon = document.createElement('i');
            awardIcon.className = 'bi bi-award-fill';
            const issuerSpan = document.createElement('span');
            issuerSpan.textContent = c.issuer || 'Penghargaan';
            issuerInfo.append(awardIcon, issuerSpan);

            const inspectBtn = document.createElement('button');
            inspectBtn.className = 'cert-action-btn';
            inspectBtn.type = 'button';
            inspectBtn.title = 'Inspect Certificate Details';
            inspectBtn.innerHTML = '<span>Inspect</span><i class="bi bi-arrow-up-right-circle"></i>';

            footerMeta.append(issuerInfo, inspectBtn);
            dossier.append(dossierTop, certTitle, footerMeta);
            innerFrame.append(imageWrap, dossier);
            article.append(clip, innerFrame);
            grid.appendChild(article);
          });
          window.dispatchEvent(new Event('resize'));
        }
        if (grid) {
          const total = grid.querySelectorAll('.cert-card').length;
          const allCertBtn = document.querySelector('.achieve-filter-btn[data-filter="all"]');
          if (allCertBtn) {
            allCertBtn.textContent = `All Certificates (${total})`;
          }
          const statNum = document.querySelector('.achievement-stats-ribbon .stat-pill-num');
          if (statNum) {
            statNum.textContent = String(total).padStart(2, '0');
          }
        }
      }
    } catch (e) {
      console.warn('Could not load dynamic certificates:', e);
    }
  })();

  // ── Subtle Admin Login Trigger & Session Toggle ────────────────────────
  (function initAdminTrigger() {
    const trigger = document.getElementById('admin-login-trigger');
    const modal = document.getElementById('admin-login-modal');
    const closeBtn = document.getElementById('admin-modal-close');
    const form = document.getElementById('admin-login-form');
    const secretInput = document.getElementById('admin-secret-input');
    const loggedInActions = document.getElementById('admin-logged-in-actions');
    const logoutBtn = document.getElementById('admin-logout-btn');
    if (!trigger || !modal) return;

    function syncAdminUI() {
      const isLoggedIn = Boolean(sessionStorage.getItem('admin_secret'));
      document.querySelectorAll('.admin-only-btn').forEach((el) => {
        el.style.display = isLoggedIn ? 'inline-flex' : 'none';
      });
      trigger.style.opacity = isLoggedIn ? '0.85' : '0.25';
      trigger.innerHTML = isLoggedIn ? '<i class="bi bi-unlock-fill"></i>' : '<i class="bi bi-lock-fill"></i>';
      if (form && loggedInActions) {
        form.style.display = isLoggedIn ? 'none' : 'grid';
        loggedInActions.style.display = isLoggedIn ? 'grid' : 'none';
      }
    }

    trigger.addEventListener('click', () => {
      syncAdminUI();
      modal.style.display = 'flex';
    });
    if (closeBtn) closeBtn.addEventListener('click', () => { modal.style.display = 'none'; });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.style.display = 'none';
    });

    if (form) {
      const loginErr = document.getElementById('admin-login-error');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const val = secretInput.value.trim();
        if (!val) return;
        if (loginErr) loginErr.style.display = 'none';
        try {
          const res = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'x-admin-secret': val }
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            if (loginErr) {
              loginErr.textContent = err.error || 'Invalid admin secret';
              loginErr.style.display = 'block';
            }
            return;
          }
          sessionStorage.setItem('admin_secret', val);
          secretInput.value = '';
          syncAdminUI();
          modal.style.display = 'none';
        } catch (err) {
          if (loginErr) {
            loginErr.textContent = 'Could not verify secret';
            loginErr.style.display = 'block';
          }
        }
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        sessionStorage.removeItem('admin_secret');
        syncAdminUI();
        modal.style.display = 'none';
      });
    }

    syncAdminUI();

    // ── Inline Add Project / Certificate Popup ───────────────────────────
    const itemModal = document.getElementById('admin-item-modal');
    const itemModalTitle = document.getElementById('admin-item-modal-title');
    const itemModalClose = document.getElementById('admin-item-modal-close');
    const inlineStatus = document.getElementById('inline-admin-status');
    const inlineProjForm = document.getElementById('inline-project-form');
    const inlineCertForm = document.getElementById('inline-cert-form');
    const inlineManagePanel = document.getElementById('inline-manage-panel');
    const inlineProfilePanel = document.getElementById('inline-profile-panel');
    const openProjBtn = document.getElementById('open-add-project-modal');
    const openCertBtn = document.getElementById('open-add-cert-modal');
    const openManageBtn = document.getElementById('open-manage-modal');
    const openManageCertsBtn = document.getElementById('open-manage-certs-modal');
    const openProfileAdminBtn = document.getElementById('open-profile-admin-modal');
    let inlineEditProjectId = null;
    let inlineEditCertId = null;
    let inlineEditLangIdx = null;
    let inlineEditToolIdx = null;

    function openItemModal(type) {
      if (!itemModal) return;
      inlineStatus.textContent = '';
      inlineProjForm.style.display = type === 'project' ? 'grid' : 'none';
      inlineCertForm.style.display = type === 'cert' ? 'grid' : 'none';
      if (inlineManagePanel) inlineManagePanel.style.display = type === 'manage' ? 'grid' : 'none';
      if (inlineProfilePanel) inlineProfilePanel.style.display = type === 'profile' ? 'grid' : 'none';
      if (type === 'project') {
        if (!inlineEditProjectId) inlineProjForm.reset();
        inlineProjForm.querySelector('button[type="submit"]').textContent = inlineEditProjectId ? 'Save Changes' : 'Add Project';
        itemModalTitle.textContent = inlineEditProjectId ? 'Edit Project' : 'Add Project';
      } else if (type === 'cert') {
        if (!inlineEditCertId) inlineCertForm.reset();
        inlineCertForm.querySelector('button[type="submit"]').textContent = inlineEditCertId ? 'Save Changes' : 'Add Certificate';
        itemModalTitle.textContent = inlineEditCertId ? 'Edit Certificate' : 'Add Certificate';
      } else if (type === 'profile') {
        itemModalTitle.textContent = 'Edit Profile Archive';
        renderInlineProfilePanel();
      } else {
        itemModalTitle.textContent = 'Manage Projects & Certificates';
        loadManageLists();
      }
      itemModal.style.display = 'flex';
    }

    async function loadManageLists() {
      const projBox = document.getElementById('inline-manage-projects');
      const certBox = document.getElementById('inline-manage-certs');
      if (!projBox || !certBox) return;
      const [pRes, cRes] = await Promise.all([fetch('/api/projects'), fetch('/api/certificates')]);
      const projects = pRes.ok ? await pRes.json() : [];
      const certs = cRes.ok ? await cRes.json() : [];

      const renderRow = (item, type, endpoint) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.5rem;border:1px solid #334155;border-radius:6px;background:#0f172a;';
        const titleSpan = document.createElement('span');
        titleSpan.style.cssText = 'font-size:0.85rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        titleSpan.textContent = item.title || '';
        row.appendChild(titleSpan);
        const btns = document.createElement('div');
        btns.style.cssText = 'display:flex;gap:0.35rem;flex-shrink:0;';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.textContent = 'Edit';
        editBtn.style.cssText = 'padding:0.25rem 0.55rem;font-size:0.75rem;border:none;border-radius:4px;background:#38bdf8;color:#0f172a;font-weight:600;cursor:pointer;';
        editBtn.addEventListener('click', () => {
          if (type === 'project') {
            inlineEditProjectId = item.id;
            inlineProjForm.category.value = item.cat || item.cat_label || '';
            inlineProjForm.title.value = item.title || '';
            inlineProjForm.subtitle.value = item.subtitle || '';
            inlineProjForm.desc.value = item.desc || '';
            openItemModal('project');
          } else {
            inlineEditCertId = item.id;
            inlineCertForm.title.value = item.title || '';
            inlineCertForm.issuer.value = item.issuer || '';
            inlineCertForm.ref.value = item.ref || '';
            inlineCertForm.date.value = item.date || '';
            openItemModal('cert');
          }
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = 'Delete';
        delBtn.style.cssText = 'padding:0.25rem 0.55rem;font-size:0.75rem;border:none;border-radius:4px;background:#ef4444;color:#fff;font-weight:600;cursor:pointer;';
        delBtn.addEventListener('click', async () => {
          const secret = sessionStorage.getItem('admin_secret') || '';
          const res = await fetch(`${endpoint}?id=${item.id}`, {
            method: 'DELETE',
            headers: { 'x-admin-secret': secret }
          });
          if (res.ok) {
            location.reload();
          } else {
            const err = await res.json();
            inlineStatus.style.color = '#ef4444';
            inlineStatus.textContent = err.error || 'Delete failed';
          }
        });

        btns.appendChild(editBtn);
        btns.appendChild(delBtn);
        row.appendChild(btns);
        return row;
      };

      projBox.innerHTML = '';
      projects.forEach((p) => projBox.appendChild(renderRow(p, 'project', '/api/projects')));
      certBox.innerHTML = '';
      certs.forEach((c) => certBox.appendChild(renderRow(c, 'cert', '/api/certificates')));
    }

    if (openProjBtn) openProjBtn.addEventListener('click', (e) => { e.stopPropagation(); inlineEditProjectId = null; openItemModal('project'); });
    if (openCertBtn) openCertBtn.addEventListener('click', (e) => { e.stopPropagation(); inlineEditCertId = null; openItemModal('cert'); });
    if (openManageBtn) openManageBtn.addEventListener('click', (e) => { e.stopPropagation(); openItemModal('manage'); });
    if (openManageCertsBtn) openManageCertsBtn.addEventListener('click', (e) => { e.stopPropagation(); openItemModal('manage'); });
    if (openProfileAdminBtn) openProfileAdminBtn.addEventListener('click', (e) => { e.stopPropagation(); openItemModal('profile'); });

    function renderInlineProfilePanel() {
      const picPreview = document.getElementById('inline-profile-pic-preview');
      const picLabel = document.getElementById('inline-profile-pic-label');
      const langBox = document.getElementById('inline-manage-langs');
      const toolBox = document.getElementById('inline-manage-tools');
      if (picPreview) picPreview.src = currentProfileState.profile_img || DEFAULT_PROFILE_IMG;
      if (picLabel) picLabel.textContent = currentProfileState.profile_img || `Default (${DEFAULT_PROFILE_IMG})`;

      const makeRow = (label, imgSrc, onEdit, onDelete) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.45rem 0.55rem;border:1px solid #334155;border-radius:6px;background:#0f172a;';
        const left = document.createElement('div');
        left.style.cssText = 'display:flex;align-items:center;gap:0.5rem;min-width:0;';
        if (imgSrc) {
          const img = document.createElement('img');
          img.src = imgSrc;
          img.alt = '';
          img.style.cssText = 'width:24px;height:24px;object-fit:cover;border-radius:4px;flex-shrink:0;';
          left.appendChild(img);
        }
        const span = document.createElement('span');
        span.style.cssText = 'font-size:0.82rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        span.textContent = label;
        left.appendChild(span);

        const btns = document.createElement('div');
        btns.style.cssText = 'display:flex;gap:0.35rem;flex-shrink:0;';
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.textContent = 'Edit';
        editBtn.style.cssText = 'padding:0.2rem 0.5rem;font-size:0.72rem;border:none;border-radius:4px;background:#38bdf8;color:#0f172a;font-weight:600;cursor:pointer;';
        editBtn.addEventListener('click', onEdit);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = 'Delete';
        delBtn.style.cssText = 'padding:0.2rem 0.5rem;font-size:0.72rem;border:none;border-radius:4px;background:#ef4444;color:#fff;font-weight:600;cursor:pointer;';
        delBtn.addEventListener('click', onDelete);

        btns.appendChild(editBtn);
        btns.appendChild(delBtn);
        row.appendChild(left);
        row.appendChild(btns);
        return row;
      };

      if (langBox) {
        langBox.innerHTML = '';
        currentProfileState.languages.forEach((lang, idx) => {
          const label = lang.level ? `${lang.name} (${lang.level})` : lang.name;
          langBox.appendChild(makeRow(
            label,
            lang.flag,
            () => {
              inlineEditLangIdx = idx;
              const form = document.getElementById('inline-lang-form');
              form.name.value = lang.name || '';
              form.level.value = lang.level || '';
              form.flag_url.value = lang.flag || '';
              document.getElementById('inline-lang-submit-btn').textContent = 'Save Language';
              document.getElementById('inline-lang-cancel-btn').style.display = 'inline-block';
            },
            async () => {
              const next = currentProfileState.languages.filter((_, i) => i !== idx);
              await patchInlineProfile({ languages: next }, 'Language removed!');
            }
          ));
        });
      }

      if (toolBox) {
        toolBox.innerHTML = '';
        currentProfileState.tools.forEach((tool, idx) => {
          toolBox.appendChild(makeRow(
            tool.name,
            tool.icon,
            () => {
              inlineEditToolIdx = idx;
              const form = document.getElementById('inline-tool-form');
              form.name.value = tool.name || '';
              form.icon_url.value = tool.icon || '';
              document.getElementById('inline-tool-submit-btn').textContent = 'Save Tool';
              document.getElementById('inline-tool-cancel-btn').style.display = 'inline-block';
            },
            async () => {
              const next = currentProfileState.tools.filter((_, i) => i !== idx);
              await patchInlineProfile({ tools: next }, 'Tool removed!');
            }
          ));
        });
      }
    }

    async function patchInlineProfile(patch, successMsg) {
      const secret = sessionStorage.getItem('admin_secret') || '';
      try {
        inlineStatus.style.color = '#38bdf8';
        inlineStatus.textContent = 'Saving...';
        const res = await fetch('/api/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
          body: JSON.stringify(patch)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save profile settings');
        applyProfileSettings(data);
        renderInlineProfilePanel();
        inlineStatus.style.color = '#38bdf8';
        inlineStatus.textContent = successMsg;
      } catch (err) {
        inlineStatus.style.color = '#ef4444';
        inlineStatus.textContent = err.message;
      }
    }

    const inlinePicForm = document.getElementById('inline-profile-pic-form');
    const inlinePicReset = document.getElementById('inline-profile-pic-reset');
    const inlineLangForm = document.getElementById('inline-lang-form');
    const inlineLangCancel = document.getElementById('inline-lang-cancel-btn');
    const inlineToolForm = document.getElementById('inline-tool-form');
    const inlineToolCancel = document.getElementById('inline-tool-cancel-btn');

    if (inlinePicForm) {
      inlinePicForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const secret = sessionStorage.getItem('admin_secret') || '';
        const fd = new FormData(e.target);
        try {
          inlineStatus.style.color = '#38bdf8';
          inlineStatus.textContent = 'Uploading...';
          const uploaded = await uploadInlineImage(fd.get('img_file'), secret);
          const urlVal = (fd.get('img_url') || '').trim();
          const nextImg = uploaded || urlVal;
          if (!nextImg) throw new Error('Please choose an image or enter a URL.');
          await patchInlineProfile({ profile_img: nextImg }, 'Profile picture updated!');
          e.target.reset();
        } catch (err) {
          inlineStatus.style.color = '#ef4444';
          inlineStatus.textContent = err.message;
        }
      });
    }

    if (inlinePicReset) {
      inlinePicReset.addEventListener('click', () => {
        patchInlineProfile({ profile_img: null }, 'Profile picture reset to default!');
      });
    }

    if (inlineLangCancel) {
      inlineLangCancel.addEventListener('click', () => {
        inlineEditLangIdx = null;
        if (inlineLangForm) inlineLangForm.reset();
        document.getElementById('inline-lang-submit-btn').textContent = 'Add Language';
        inlineLangCancel.style.display = 'none';
      });
    }

    if (inlineLangForm) {
      inlineLangForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const secret = sessionStorage.getItem('admin_secret') || '';
        const fd = new FormData(e.target);
        try {
          inlineStatus.style.color = '#38bdf8';
          inlineStatus.textContent = 'Saving...';
          const uploadedFlag = await uploadInlineImage(fd.get('flag_file'), secret);
          const flagUrl = uploadedFlag || (fd.get('flag_url') || '').trim();
          const entry = {
            name: (fd.get('name') || '').trim(),
            level: (fd.get('level') || '').trim(),
            flag: flagUrl
          };
          const next = [...currentProfileState.languages];
          if (inlineEditLangIdx !== null) {
            next[inlineEditLangIdx] = entry;
          } else {
            next.push(entry);
          }
          await patchInlineProfile({ languages: next }, inlineEditLangIdx !== null ? 'Language updated!' : 'Language added!');
          inlineEditLangIdx = null;
          e.target.reset();
          document.getElementById('inline-lang-submit-btn').textContent = 'Add Language';
          if (inlineLangCancel) inlineLangCancel.style.display = 'none';
        } catch (err) {
          inlineStatus.style.color = '#ef4444';
          inlineStatus.textContent = err.message;
        }
      });
    }

    if (inlineToolCancel) {
      inlineToolCancel.addEventListener('click', () => {
        inlineEditToolIdx = null;
        if (inlineToolForm) inlineToolForm.reset();
        document.getElementById('inline-tool-submit-btn').textContent = 'Add Tool';
        inlineToolCancel.style.display = 'none';
      });
    }

    if (inlineToolForm) {
      inlineToolForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const secret = sessionStorage.getItem('admin_secret') || '';
        const fd = new FormData(e.target);
        try {
          inlineStatus.style.color = '#38bdf8';
          inlineStatus.textContent = 'Saving...';
          const uploadedIcon = await uploadInlineImage(fd.get('icon_file'), secret);
          const iconUrl = uploadedIcon || (fd.get('icon_url') || '').trim();
          const entry = {
            name: (fd.get('name') || '').trim(),
            icon: iconUrl
          };
          const next = [...currentProfileState.tools];
          if (inlineEditToolIdx !== null) {
            next[inlineEditToolIdx] = entry;
          } else {
            next.push(entry);
          }
          await patchInlineProfile({ tools: next }, inlineEditToolIdx !== null ? 'Tool updated!' : 'Tool added!');
          inlineEditToolIdx = null;
          e.target.reset();
          document.getElementById('inline-tool-submit-btn').textContent = 'Add Tool';
          if (inlineToolCancel) inlineToolCancel.style.display = 'none';
        } catch (err) {
          inlineStatus.style.color = '#ef4444';
          inlineStatus.textContent = err.message;
        }
      });
    }
    if (itemModalClose) itemModalClose.addEventListener('click', () => { itemModal.style.display = 'none'; });
    if (itemModal) {
      itemModal.addEventListener('click', (e) => {
        if (e.target === itemModal) itemModal.style.display = 'none';
      });
    }

    async function uploadInlineImage(file, secret) {
      if (!file || !file.size) return null;
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
        body: JSON.stringify({ filename: file.name, contentType: file.type, data: dataUrl })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Image upload failed');
      return data.url;
    }

    if (inlineProjForm) {
      inlineProjForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const secret = sessionStorage.getItem('admin_secret') || '';
        const fd = new FormData(e.target);
        try {
          inlineStatus.style.color = '#38bdf8';
          inlineStatus.textContent = 'Uploading...';
          const imgUrl = await uploadInlineImage(fd.get('img_file'), secret);
          const categoryVal = (fd.get('category') || '').trim();
          const payload = {
            cat: categoryVal.toLowerCase(),
            cat_label: categoryVal,
            title: fd.get('title'),
            subtitle: fd.get('subtitle') || null,
            desc: fd.get('desc')
          };
          if (imgUrl) payload.img = imgUrl;
          const isEdit = inlineEditProjectId !== null;
          const res = await fetch(isEdit ? `/api/projects?id=${inlineEditProjectId}` : '/api/projects', {
            method: isEdit ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to add project');
          location.reload();
        } catch (err) {
          inlineStatus.style.color = '#ef4444';
          inlineStatus.textContent = err.message;
        }
      });
    }

    if (inlineCertForm) {
      inlineCertForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const secret = sessionStorage.getItem('admin_secret') || '';
        const fd = new FormData(e.target);
        try {
          inlineStatus.style.color = '#38bdf8';
          inlineStatus.textContent = 'Uploading...';
          const imgUrl = await uploadInlineImage(fd.get('img_file'), secret);
          const payload = {
            title: fd.get('title'),
            issuer: fd.get('issuer'),
            ref: fd.get('ref') || null,
            date: fd.get('date') || null
          };
          if (imgUrl) payload.img = imgUrl;
          const isEdit = inlineEditCertId !== null;
          const res = await fetch(isEdit ? `/api/certificates?id=${inlineEditCertId}` : '/api/certificates', {
            method: isEdit ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to add certificate');
          location.reload();
        } catch (err) {
          inlineStatus.style.color = '#ef4444';
          inlineStatus.textContent = err.message;
        }
      });
    }
  })();
});
