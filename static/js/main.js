/**
 * Main Controller — "Me at 2 AM"
 * Orchestrates the cinematic reveal, 4 portrait rendering modes
 * (Particles, ASCII, Pixel, Original), smooth transitions,
 * image upload, ambient starfield, secret note, and optional audio.
 */
(function () {
  const configEl = document.getElementById("app-config");
  const CONFIG = configEl ? JSON.parse(configEl.textContent) : {};

  const portraitCanvas = document.getElementById("portrait-canvas");
  const portraitCtx = portraitCanvas.getContext("2d");
  const portraitContainer = document.getElementById("portrait-container");

  const ambientCanvas = document.getElementById("ambient-canvas");
  const ambientCtx = ambientCanvas.getContext("2d");

  const modeButtons = Array.from(document.querySelectorAll(".mode-btn"));
  const uploadInput = document.getElementById("portrait-upload");

  // Secret note elements
  const secretOverlay = document.getElementById("secret-overlay");
  const secretTitle = document.getElementById("secret-title");
  const secretBody = document.getElementById("secret-body");
  const secretSignature = document.getElementById("secret-signature");
  const secretClose = document.getElementById("secret-close");
  const secretClockTrigger = document.getElementById("secret-clock-trigger");
  const secretHeartTrigger = document.getElementById("secret-heart-trigger");
  const audioToggle = document.getElementById("audio-toggle");
  const saveSnapshotBtn = document.getElementById("save-snapshot");
  const cursorHalo = document.getElementById("cursor-halo");
  const codeWhisper = document.getElementById("code-whisper");
  const roseGlow = document.querySelector(".ambient-glow--rose");
  const chapterDotsEl = document.getElementById("chapter-dots");
  const songPromptBtn = document.getElementById("song-prompt");
  const conversionLoader = document.getElementById("conversion-loader");
  const conversionLabel = document.getElementById("conversion-label");
  const conversionSweep = conversionLoader
    ? conversionLoader.querySelector(".conversion-sweep")
    : null;

  // Code drawer elements
  const codeDrawerTrigger = document.getElementById("code-drawer-trigger");
  const codeOverlay = document.getElementById("code-overlay");
  const codeClose = document.getElementById("code-close");
  const poeticCodePre = document.getElementById("poetic-code-pre");

  // Surprise QR modal elements
  const surpriseTrigger = document.getElementById("surprise-modal-trigger");
  const surpriseOverlay = document.getElementById("surprise-overlay");
  const surpriseClose = document.getElementById("surprise-close");
  const surpriseForm = document.getElementById("surprise-form");
  const surpriseError = document.getElementById("surprise-error");
  const surpriseSubmit = document.getElementById("surprise-submit");
  const surpriseLoading = document.getElementById("surprise-loading");
  const surpriseResult = document.getElementById("surprise-result");
  const surpriseQrImg = document.getElementById("surprise-qr-img");
  const surpriseLinkText = document.getElementById("surprise-link-text");
  const copySurpriseBtn = document.getElementById("copy-surprise-link");
  const downloadQrBtn = document.getElementById("download-qr-btn");
  const createAnotherBtn = document.getElementById("create-another-btn");

  // Offscreen canvases for image processing & smooth mode transitions
  const sourceCanvas = document.createElement("canvas");
  const sourceCtx = sourceCanvas.getContext("2d", { willReadFrequently: true });
  const pixelCanvas = document.createElement("canvas");
  const pixelCtx = pixelCanvas.getContext("2d");
  const layerACanvas = document.createElement("canvas");
  const layerACtx = layerACanvas.getContext("2d");
  const layerBCanvas = document.createElement("canvas");
  const layerBCtx = layerBCanvas.getContext("2d");

  const asciiRenderer = new window.AsciiRenderer(CONFIG);
  const particleRenderer = new window.ParticleRenderer(CONFIG);

  const state = {
    mode: CONFIG.defaultMode || "particles",
    prevMode: null,
    transition: 1, // 0 -> 1 when switching modes
    logicalWidth: 480,
    logicalHeight: 580,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    image: null,
    imageData: null,
    mouse: { x: 0, y: 0, active: false },
    revealStart: null,
    revealProgress: 0,
    lastFrameTime: performance.now(),
    stars: [],
    keyBuffer: "",
    typewriterTimer: null,
    audioEnergy: 0,
    isCustomUpload: false,
    memories: Array.isArray(CONFIG.memories) && CONFIG.memories.length
      ? CONFIG.memories.slice()
      : [{ url: CONFIG.portraitUrl, whisper: "" }],
    memoryIndex: 0,
  };

  /* ------------------------------------------------------------------------
     1. Ambient Background Starfield
     ------------------------------------------------------------------------ */
  function initStars() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ambientCanvas.width = Math.floor(w * state.dpr);
    ambientCanvas.height = Math.floor(h * state.dpr);
    ambientCtx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    const count = Math.min(70, Math.max(30, Math.floor((w * h) / 24000)));
    state.stars = [];
    for (let i = 0; i < count; i++) {
      state.stars.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.5 + Math.random() * 1.2,
        alpha: 0.1 + Math.random() * 0.45,
        speedY: -0.04 - Math.random() * 0.08,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function renderStars(time) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ambientCtx.clearRect(0, 0, w, h);

    for (let i = 0; i < state.stars.length; i++) {
      const s = state.stars[i];
      s.y += s.speedY;
      if (s.y < -4) {
        s.y = h + 4;
        s.x = Math.random() * w;
      }
      const twinkle = 0.55 + 0.45 * Math.sin(time * 0.9 + s.phase);
      ambientCtx.fillStyle = `rgba(255, 255, 255, ${(s.alpha * twinkle).toFixed(3)})`;
      ambientCtx.beginPath();
      ambientCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ambientCtx.fill();
    }
  }

  /* ------------------------------------------------------------------------
     2. Portrait Sizing & Image Processing (Brightness / Contrast)
     ------------------------------------------------------------------------ */
  function computeTargetSize(img) {
    const isMobile = window.innerWidth <= 640;
    const horizontalPad = isMobile ? 76 : 32;
    const verticalReserve = isMobile ? 215 : 230;

    const maxW = Math.min(CONFIG.maxWidth || 540, window.innerWidth - horizontalPad);
    const maxH = Math.min(CONFIG.maxHeight || 660, window.innerHeight - verticalReserve);
    const safeMaxW = Math.max(200, maxW);
    const safeMaxH = Math.max(200, maxH);

    const ratio = Math.min(safeMaxW / img.width, safeMaxH / img.height);
    return {
      width: Math.max(150, Math.round(img.width * ratio)),
      height: Math.max(170, Math.round(img.height * ratio)),
    };
  }

  function processPortrait(img) {
    if (!img || !img.width || !img.height) return;
    const { width, height } = computeTargetSize(img);
    state.logicalWidth = width;
    state.logicalHeight = height;

    const dpr = state.dpr;
    portraitCanvas.width = Math.floor(width * dpr);
    portraitCanvas.height = Math.floor(height * dpr);
    portraitCanvas.style.width = `${width}px`;
    portraitCanvas.style.height = `${height}px`;

    [layerACanvas, layerBCanvas].forEach((c) => {
      c.width = Math.floor(width * dpr);
      c.height = Math.floor(height * dpr);
    });

    sourceCanvas.width = width;
    sourceCanvas.height = height;
    sourceCtx.clearRect(0, 0, width, height);
    sourceCtx.drawImage(img, 0, 0, width, height);

    // Apply brightness & contrast (plus gentle auto-contrast for uploaded photos)
    const imgData = sourceCtx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const brightness = CONFIG.brightness ?? 1.0;
    const contrast = CONFIG.contrast ?? 1.0;

    let minLum = 255;
    let maxLum = 0;
    if (state.isCustomUpload) {
      for (let i = 0; i < data.length; i += 16) {
        const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        if (lum < minLum) minLum = lum;
        if (lum > maxLum) maxLum = lum;
      }
    }
    const span = Math.max(40, maxLum - minLum);

    if (brightness !== 1.0 || contrast !== 1.0 || state.isCustomUpload) {
      for (let i = 0; i < data.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          let val = data[i + c];
          if (state.isCustomUpload) {
            val = ((val - minLum) / span) * 255;
          }
          val = val * brightness;
          val = (val - 128) * contrast + 128;
          data[i + c] = Math.max(0, Math.min(255, val));
        }
      }
      sourceCtx.putImageData(imgData, 0, 0);
    }

    state.imageData = imgData;

    // Prepare pixel mode offscreen buffer
    const pxSize = Math.max(3, CONFIG.pixelResolution || 10);
    const pw = Math.max(12, Math.floor(width / pxSize));
    const ph = Math.max(12, Math.floor(height / pxSize));
    pixelCanvas.width = pw;
    pixelCanvas.height = ph;
    pixelCtx.imageSmoothingEnabled = true;
    pixelCtx.clearRect(0, 0, pw, ph);
    pixelCtx.drawImage(sourceCanvas, 0, 0, pw, ph);

    // Rebuild ASCII and Particle representations
    asciiRenderer.build(imgData, width, height);
    particleRenderer.build(imgData, width, height);
  }

  const MODE_LABELS = {
    particles: "// mapping starlight particles...",
    constellation: "// weaving constellation...",
    ascii: "// encoding ascii luminance...",
    pixel: "// quantizing digital pixels...",
    original: "// restoring original frame...",
  };

  function triggerRiseAnimation() {
    if (!portraitContainer) return;
    portraitContainer.classList.remove("is-rising");
    void portraitContainer.offsetWidth;
    portraitContainer.classList.add("is-rising");
  }

  let loaderTimer = null;
  function showConversionLoader(label, durationMs = 750) {
    if (!conversionLoader) return;
    if (conversionLabel && label) {
      conversionLabel.textContent = label;
    }
    if (conversionSweep) {
      conversionSweep.style.animation = "none";
      void conversionSweep.offsetWidth;
      conversionSweep.style.animation = "";
    }
    conversionLoader.classList.add("is-active");
    clearTimeout(loaderTimer);
    loaderTimer = setTimeout(() => {
      conversionLoader.classList.remove("is-active");
    }, durationMs);
  }

  function loadPortrait(url, label = "// transforming portrait...") {
    showConversionLoader(label, 950);
    const img = new Image();
    if (!url.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      state.image = img;
      processPortrait(img);
      triggerRiseAnimation();
      if (state.revealStart === null) {
        state.revealStart = performance.now() + 950;
      }
    };
    img.onerror = () => {
      if (url !== "/static/images/portrait.jpg") {
        loadPortrait("/static/images/portrait.jpg", "// restoring fallback...");
      }
    };
    img.src = url;
  }

  /* ------------------------------------------------------------------------
     3. Pixel & Original Renderers
     ------------------------------------------------------------------------ */
  function renderPixelMode(ctx, time, alpha) {
    if (!state.imageData || alpha <= 0.01) return;
    const w = state.logicalWidth;
    const h = state.logicalHeight;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixelCanvas, 0, 0, w, h);

    // Subtle scanline shimmer for digital atmosphere
    ctx.fillStyle = "rgba(0, 0, 0, 0.12)";
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }

    // Gentle cursor highlight
    if (state.mouse.active) {
      const grad = ctx.createRadialGradient(
        state.mouse.x,
        state.mouse.y,
        4,
        state.mouse.x,
        state.mouse.y,
        CONFIG.mouseRadius || 95
      );
      grad.addColorStop(0, "rgba(244, 114, 182, 0.14)");
      grad.addColorStop(1, "rgba(244, 114, 182, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  function renderOriginalMode(ctx, time, alpha) {
    if (!state.imageData || alpha <= 0.01) return;
    const w = state.logicalWidth;
    const h = state.logicalHeight;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;

    // Subtle breathing zoom
    const scale = 1 + Math.sin(time * 0.45) * 0.004;
    const dx = ((1 - scale) * w) * 0.5;
    const dy = ((1 - scale) * h) * 0.5;
    ctx.drawImage(sourceCanvas, dx, dy, w * scale, h * scale);

    // Soft dark vignette
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.48,
      w * 0.25,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  function renderModeToContext(mode, ctx, time, alpha) {
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, state.logicalWidth, state.logicalHeight);

    if (mode === "particles") {
      particleRenderer.render(ctx, time, alpha, state.audioEnergy);
    } else if (mode === "constellation") {
      particleRenderer.renderConstellation(ctx, time, alpha, state.audioEnergy);
    } else if (mode === "ascii") {
      asciiRenderer.render(ctx, time, state.mouse, alpha);
    } else if (mode === "pixel") {
      renderPixelMode(ctx, time, alpha);
    } else if (mode === "original") {
      renderOriginalMode(ctx, time, alpha);
    }
  }

  function applyEdgeFeather(ctx) {
    const w = state.logicalWidth;
    const h = state.logicalHeight;
    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    const r = Math.max(w, h) * 0.54;
    const mask = ctx.createRadialGradient(w * 0.5, h * 0.48, r * 0.52, w * 0.5, h * 0.5, r);
    mask.addColorStop(0, "rgba(0,0,0,1)");
    mask.addColorStop(0.82, "rgba(0,0,0,0.88)");
    mask.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     4. Main Animation Loop
     ------------------------------------------------------------------------ */
  function animate(now) {
    const dt = Math.min(2.5, (now - state.lastFrameTime) / 16.667);
    state.lastFrameTime = now;
    const time = now * 0.001;

    renderStars(time);

    if (state.imageData) {
      // Orchestrate digital reveal progress (0 -> 1 over ~2.4s)
      if (state.revealStart !== null) {
        const elapsed = Math.max(0, now - state.revealStart);
        state.revealProgress = Math.min(1, elapsed / 2400);
        if (state.revealProgress >= 0.98 && CONFIG.songUrl && !songAutoTriggered) {
          songAutoTriggered = true;
          tryAutoPlaySong();
        }
      }

      // Always keep particles gently updated if active or transitioning
      const usesParticles = (m) => m === "particles" || m === "constellation";
      if (usesParticles(state.mode) || usesParticles(state.prevMode)) {
        particleRenderer.update(dt, time, state.mouse, state.revealProgress);
      }

      // Smooth mode cross-fade
      if (state.transition < 1) {
        state.transition = Math.min(1, state.transition + 0.045 * dt);
        if (state.transition >= 1) {
          state.prevMode = null;
        }
      }

      portraitCtx.setTransform(1, 0, 0, 1, 0, 0);
      portraitCtx.clearRect(0, 0, portraitCanvas.width, portraitCanvas.height);

      const revealAlpha = usesParticles(state.mode)
        ? Math.min(1, state.revealProgress * 2.2)
        : state.revealProgress;

      if (state.prevMode && state.transition < 1) {
        renderModeToContext(state.prevMode, layerACtx, time, (1 - state.transition) * revealAlpha);
        renderModeToContext(state.mode, layerBCtx, time, state.transition * revealAlpha);
        portraitCtx.drawImage(layerACanvas, 0, 0);
        portraitCtx.drawImage(layerBCanvas, 0, 0);
      } else {
        renderModeToContext(state.mode, portraitCtx, time, revealAlpha);
      }

      applyEdgeFeather(portraitCtx);
    }

    // Audio-reactive ambient pulse
    if (audioRunning && audioAnalyser && audioBins) {
      audioAnalyser.getByteFrequencyData(audioBins);
      let sum = 0;
      for (let i = 0; i < 12; i++) sum += audioBins[i];
      const targetEnergy = (sum / (12 * 255));
      state.audioEnergy += (targetEnergy - state.audioEnergy) * 0.12;
      if (roseGlow) {
        roseGlow.style.opacity = (0.85 + state.audioEnergy * 0.55).toFixed(3);
      }
    } else if (state.audioEnergy > 0.001) {
      state.audioEnergy *= 0.92;
      if (roseGlow) roseGlow.style.opacity = "";
    }

    requestAnimationFrame(animate);
  }

  /* ------------------------------------------------------------------------
     5. Mode Switching & Pointer Interaction
     ------------------------------------------------------------------------ */
  function setMode(nextMode) {
    if (nextMode === state.mode) return;
    if (nextMode === "particles" || state.mode === "particles" || nextMode === "constellation") {
      particleRenderer.scatterImpulse(9);
    }
    state.prevMode = state.mode;
    state.mode = nextMode;
    state.transition = 0;

    showConversionLoader(MODE_LABELS[nextMode] || "// converting...", 720);
    triggerRiseAnimation();

    modeButtons.forEach((btn) => {
      const active = btn.dataset.mode === nextMode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
    if (btn.dataset.mode === state.mode) {
      btn.classList.add("is-active");
      btn.setAttribute("aria-selected", "true");
    }
  });

  function updatePointer(clientX, clientY) {
    const rect = portraitCanvas.getBoundingClientRect();
    state.mouse.x = clientX - rect.left;
    state.mouse.y = clientY - rect.top;
    state.mouse.active = true;

    if (cursorHalo) {
      cursorHalo.style.transform = `translate3d(${state.mouse.x - 11}px, ${state.mouse.y - 11}px, 0) scale(1.15)`;
      cursorHalo.classList.add("is-active");
    }
  }

  function clearPointer() {
    state.mouse.active = false;
    if (cursorHalo) {
      cursorHalo.classList.remove("is-active");
    }
  }

  portraitCanvas.addEventListener("mousemove", (e) => updatePointer(e.clientX, e.clientY));
  portraitCanvas.addEventListener("mouseleave", clearPointer);

  portraitCanvas.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length > 0) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    },
    { passive: true }
  );
  portraitCanvas.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length > 0) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    },
    { passive: true }
  );
  portraitCanvas.addEventListener("touchend", clearPointer);
  portraitCanvas.addEventListener("touchcancel", clearPointer);

  /* ------------------------------------------------------------------------
     6. Image Upload (File Picker & Drag-and-Drop)
     ------------------------------------------------------------------------ */
  function handleImageFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    state.isCustomUpload = true;

    // Immediate local preview & add as a memory chapter
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      state.memories.push({ url: dataUrl, whisper: "// added just now" });
      state.memoryIndex = state.memories.length - 1;
      renderChapterDots();
      loadPortrait(dataUrl);
    };
    reader.readAsDataURL(file);

    // Persist to Flask backend in background
    const formData = new FormData();
    formData.append("portrait", file);
    fetch("/api/upload", { method: "POST", body: formData }).catch(() => {});
  }

  function renderChapterDots() {
    if (!chapterDotsEl) return;
    if (state.memories.length <= 1) {
      chapterDotsEl.hidden = true;
      return;
    }
    chapterDotsEl.hidden = false;
    chapterDotsEl.innerHTML = "";
    state.memories.forEach((mem, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "chapter-dot" + (idx === state.memoryIndex ? " is-active" : "");
      dot.setAttribute("aria-label", `Memory ${idx + 1}`);
      dot.addEventListener("click", () => selectMemory(idx));
      chapterDotsEl.appendChild(dot);
    });
  }

  function selectMemory(idx) {
    if (idx < 0 || idx >= state.memories.length) return;
    state.memoryIndex = idx;
    renderChapterDots();
    loadPortrait(state.memories[idx].url);
    if (state.memories[idx].whisper && codeWhisper) {
      codeWhisper.textContent = state.memories[idx].whisper;
    }
  }

  uploadInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      handleImageFile(e.target.files[0]);
    }
  });

  portraitContainer.addEventListener("dragover", (e) => {
    e.preventDefault();
    portraitContainer.classList.add("is-dragover");
  });

  portraitContainer.addEventListener("dragleave", () => {
    portraitContainer.classList.remove("is-dragover");
  });

  portraitContainer.addEventListener("drop", (e) => {
    e.preventDefault();
    portraitContainer.classList.remove("is-dragover");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleImageFile(e.dataTransfer.files[0]);
    }
  });

  /* ------------------------------------------------------------------------
     7. Secret Interaction (Click 02:00 AM / ♡ or Press "L" / Type "2am")
     ------------------------------------------------------------------------ */
  function openSecretNote() {
    const secret = CONFIG.secret || {};
    secretTitle.textContent = secret.title || "for you, at 2:00 AM";
    secretBody.textContent = "";
    secretSignature.textContent = secret.signature || "";
    secretSignature.classList.remove("is-shown");

    secretOverlay.hidden = false;
    requestAnimationFrame(() => {
      secretOverlay.classList.add("is-visible");
    });

    if (state.typewriterTimer) clearInterval(state.typewriterTimer);
    let fullText = secret.message || "";
    if (new Date().getHours() === 2 && CONFIG.twoAmEgg) {
      fullText += `\n\n${CONFIG.twoAmEgg}`;
    }
    let idx = 0;
    state.typewriterTimer = setInterval(() => {
      idx += 1;
      secretBody.textContent = fullText.slice(0, idx);
      if (idx >= fullText.length) {
        clearInterval(state.typewriterTimer);
        state.typewriterTimer = null;
        secretSignature.classList.add("is-shown");
      }
    }, 26);
  }

  function closeSecretNote() {
    if (state.typewriterTimer) {
      clearInterval(state.typewriterTimer);
      state.typewriterTimer = null;
    }
    secretOverlay.classList.remove("is-visible");
    setTimeout(() => {
      if (!secretOverlay.classList.contains("is-visible")) {
        secretOverlay.hidden = true;
      }
    }, 450);
  }

  secretClockTrigger.addEventListener("click", openSecretNote);
  secretHeartTrigger.addEventListener("click", openSecretNote);
  secretClose.addEventListener("click", closeSecretNote);
  secretOverlay.addEventListener("click", (e) => {
    if (e.target === secretOverlay) closeSecretNote();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !secretOverlay.hidden) {
      closeSecretNote();
      return;
    }
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;

    const key = e.key.toLowerCase();
    if (key === "l") {
      if (secretOverlay.hidden) openSecretNote();
      else closeSecretNote();
      return;
    }

    state.keyBuffer = (state.keyBuffer + key).slice(-4);
    if (state.keyBuffer.endsWith("2am") || state.keyBuffer.endsWith("love")) {
      openSecretNote();
      state.keyBuffer = "";
    }
  });

  /* ------------------------------------------------------------------------
     8. Custom Song Auto-Play (on Portrait Complete) & Ambient Pad
     ------------------------------------------------------------------------ */
  let audioCtx = null;
  let audioGain = null;
  let audioAnalyser = null;
  let audioBins = null;
  let songElement = null;
  let songSourceConnected = false;
  let songAutoTriggered = false;
  let audioRunning = false;

  if (CONFIG.songUrl) {
    const label = audioToggle.querySelector(".pill-label");
    if (label) label.textContent = "song";
    songElement = new Audio(CONFIG.songUrl);
    songElement.preload = "auto";
    songElement.loop = true;
    songElement.volume = 0.85;
    songElement.setAttribute("playsinline", "");
    songElement.addEventListener("error", () => {
      // Fallback to built-in ambient pad if remote song is unavailable
      songElement = null;
      if (label) label.textContent = "ambient";
      if (songPromptBtn) songPromptBtn.hidden = true;
    });
  }

  function ensureAnalyserForSong() {
    if (songSourceConnected || !songElement) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!audioCtx) audioCtx = new AudioContext();
      if (audioCtx.state === "suspended") audioCtx.resume();
      if (!audioAnalyser) {
        audioAnalyser = audioCtx.createAnalyser();
        audioAnalyser.fftSize = 64;
        audioBins = new Uint8Array(audioAnalyser.frequencyBinCount);
      }
      const source = audioCtx.createMediaElementSource(songElement);
      source.connect(audioAnalyser);
      audioAnalyser.connect(audioCtx.destination);
      songSourceConnected = true;
    } catch (_) {
      // Fallback: HTML5 <audio> continues playing directly without analyser
    }
  }

  function initAmbientPadGraph() {
    if (audioCtx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;

    audioCtx = new AudioContext();
    audioGain = audioCtx.createGain();
    audioGain.gain.value = 0.0001;

    audioAnalyser = audioCtx.createAnalyser();
    audioAnalyser.fftSize = 64;
    audioBins = new Uint8Array(audioAnalyser.frequencyBinCount);

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;

    // Soft warm major-9th late-night chord (C3, G3, B3, D4)
    const freqs = [130.81, 196.0, 246.94, 293.66];
    freqs.forEach((f, idx) => {
      const osc = audioCtx.createOscillator();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = f;
      osc.detune.value = (idx - 1.5) * 4;
      const oscGain = audioCtx.createGain();
      oscGain.gain.value = 0.08;
      osc.connect(oscGain);
      oscGain.connect(filter);
      osc.start();
    });

    filter.connect(audioGain);
    audioGain.connect(audioAnalyser);
    audioAnalyser.connect(audioCtx.destination);
  }

  function unlockSongOnFirstGesture() {
    const onGesture = () => {
      document.removeEventListener("pointerdown", onGesture);
      document.removeEventListener("touchstart", onGesture);
      document.removeEventListener("keydown", onGesture);
      if (songElement && !audioRunning) {
        toggleAmbientAudio(true);
      }
    };
    document.addEventListener("pointerdown", onGesture, { once: true });
    document.addEventListener("touchstart", onGesture, { once: true, passive: true });
    document.addEventListener("keydown", onGesture, { once: true });
  }

  function tryAutoPlaySong() {
    if (!songElement) return;
    songElement.volume = 0.85;
    const playPromise = songElement.play();
    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(() => {
          audioRunning = true;
          audioToggle.setAttribute("aria-pressed", "true");
          if (songPromptBtn) songPromptBtn.hidden = true;
          ensureAnalyserForSong();
        })
        .catch(() => {
          // Browser blocked unmuted autoplay until first tap
          if (songPromptBtn) songPromptBtn.hidden = false;
          unlockSongOnFirstGesture();
        });
    }
  }

  function toggleAmbientAudio(forcePlay = false) {
    if (songElement) {
      const nextState = forcePlay ? true : !audioRunning;
      if (nextState) {
        songElement.volume = 0.85;
        songElement
          .play()
          .then(() => {
            audioRunning = true;
            audioToggle.setAttribute("aria-pressed", "true");
            if (songPromptBtn) songPromptBtn.hidden = true;
            ensureAnalyserForSong();
          })
          .catch(() => {
            if (songPromptBtn) songPromptBtn.hidden = false;
          });
      } else {
        songElement.pause();
        audioRunning = false;
        audioToggle.setAttribute("aria-pressed", "false");
      }
      return;
    }

    initAmbientPadGraph();
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    audioRunning = forcePlay ? true : !audioRunning;
    audioToggle.setAttribute("aria-pressed", audioRunning ? "true" : "false");
    const now = audioCtx.currentTime;
    audioGain.gain.cancelScheduledValues(now);
    audioGain.gain.setTargetAtTime(audioRunning ? 0.18 : 0.0001, now, 0.6);
  }

  audioToggle.addEventListener("click", () => toggleAmbientAudio(false));
  if (songPromptBtn) {
    songPromptBtn.addEventListener("click", () => toggleAmbientAudio(true));
  }

  /* ------------------------------------------------------------------------
     9. Snapshot Export & Rotating Code Whispers
     ------------------------------------------------------------------------ */
  function saveSnapshot() {
    if (!portraitCanvas.width || !portraitCanvas.height) return;
    const snap = document.createElement("canvas");
    snap.width = portraitCanvas.width;
    snap.height = portraitCanvas.height;
    const sCtx = snap.getContext("2d");

    sCtx.fillStyle = "#050507";
    sCtx.fillRect(0, 0, snap.width, snap.height);
    sCtx.drawImage(portraitCanvas, 0, 0);

    sCtx.fillStyle = "rgba(255, 255, 255, 0.35)";
    sCtx.font = `${Math.round(11 * state.dpr)}px "JetBrains Mono", monospace`;
    sCtx.textAlign = "right";
    sCtx.fillText("me at 2 am", snap.width - 16 * state.dpr, snap.height - 14 * state.dpr);

    const link = document.createElement("a");
    link.download = `me-at-2am-${state.mode}.png`;
    link.href = snap.toDataURL("image/png");
    link.click();
  }

  if (saveSnapshotBtn) {
    saveSnapshotBtn.addEventListener("click", saveSnapshot);
  }

  function startWhispers() {
    const list = CONFIG.whispers || [];
    if (!codeWhisper || !list.length) return;
    let idx = 0;
    codeWhisper.textContent = list[0];
    setInterval(() => {
      codeWhisper.classList.add("is-fading");
      setTimeout(() => {
        idx = (idx + 1) % list.length;
        codeWhisper.textContent = list[idx];
        codeWhisper.classList.remove("is-fading");
      }, 700);
    }, 5200);
  }

  /* ------------------------------------------------------------------------
     10. Poetic Code Drawer (</>) & Surprise QR Creator Modal
     ------------------------------------------------------------------------ */
  function openModal(overlay) {
    if (!overlay) return;
    overlay.hidden = false;
    requestAnimationFrame(() => overlay.classList.add("is-visible"));
  }

  function closeModal(overlay) {
    if (!overlay) return;
    overlay.classList.remove("is-visible");
    setTimeout(() => {
      if (!overlay.classList.contains("is-visible")) overlay.hidden = true;
    }, 450);
  }

  if (codeDrawerTrigger && codeOverlay) {
    codeDrawerTrigger.addEventListener("click", () => {
      if (poeticCodePre) poeticCodePre.textContent = CONFIG.poeticCode || "";
      openModal(codeOverlay);
    });
    if (codeClose) codeClose.addEventListener("click", () => closeModal(codeOverlay));
    codeOverlay.addEventListener("click", (e) => {
      if (e.target === codeOverlay) closeModal(codeOverlay);
    });
  }

  if (surpriseTrigger && surpriseOverlay && surpriseForm) {
    surpriseTrigger.addEventListener("click", () => openModal(surpriseOverlay));
    if (surpriseClose) surpriseClose.addEventListener("click", () => closeModal(surpriseOverlay));
    surpriseOverlay.addEventListener("click", (e) => {
      if (e.target === surpriseOverlay) closeModal(surpriseOverlay);
    });

    surpriseForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (surpriseError) surpriseError.hidden = true;

      const photoInput = document.getElementById("surprise-photo");
      const songInput = document.getElementById("surprise-song");
      const totalBytes =
        (photoInput?.files?.[0]?.size || 0) + (songInput?.files?.[0]?.size || 0);
      if (location.hostname.endsWith(".vercel.app") && totalBytes > 4.2 * 1024 * 1024) {
        if (surpriseError) {
          surpriseError.textContent =
            "Photo + song exceed 4.2 MB (Vercel limit). Please use a smaller/trimmed MP3.";
          surpriseError.hidden = false;
        }
        return;
      }

      surpriseSubmit.disabled = true;
      surpriseForm.hidden = true;
      if (surpriseLoading) surpriseLoading.hidden = false;

      const minDelay = new Promise((r) => setTimeout(r, 650));

      try {
        const formData = new FormData(surpriseForm);
        const [res] = await Promise.all([
          fetch("/api/surprise", { method: "POST", body: formData }),
          minDelay,
        ]);
        const isJson = res.headers.get("content-type")?.includes("application/json");
        const data = isJson ? await res.json() : {};
        if (!res.ok) {
          throw new Error(
            data.error ||
              (res.status === 413
                ? "File too large for server limit. Please use a smaller song."
                : "Could not create surprise.")
          );
        }

        if (surpriseLoading) surpriseLoading.hidden = true;
        surpriseResult.hidden = false;
        surpriseQrImg.src = data.qrUrl;
        surpriseLinkText.textContent = data.shareUrl;
        downloadQrBtn.href = data.qrUrl;
      } catch (err) {
        if (surpriseLoading) surpriseLoading.hidden = true;
        surpriseForm.hidden = false;
        if (surpriseError) {
          surpriseError.textContent = err.message;
          surpriseError.hidden = false;
        }
      } finally {
        surpriseSubmit.disabled = false;
      }
    });

    if (copySurpriseBtn) {
      copySurpriseBtn.addEventListener("click", () => {
        const url = surpriseLinkText.textContent;
        if (!url) return;
        const onCopied = () => {
          copySurpriseBtn.textContent = "Copied!";
          setTimeout(() => {
            copySurpriseBtn.textContent = "Copy Link";
          }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(onCopied).catch(() => {});
        } else {
          const ta = document.createElement("textarea");
          ta.value = url;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try {
            document.execCommand("copy");
            onCopied();
          } catch (_) {}
          document.body.removeChild(ta);
        }
      });
    }

    if (createAnotherBtn) {
      createAnotherBtn.addEventListener("click", () => {
        surpriseForm.reset();
        surpriseResult.hidden = true;
        surpriseForm.hidden = false;
      });
    }
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (codeOverlay && !codeOverlay.hidden) closeModal(codeOverlay);
      if (surpriseOverlay && !surpriseOverlay.hidden) closeModal(surpriseOverlay);
    }
  });

  /* ------------------------------------------------------------------------
     11. Resize Handling & Initialization
     ------------------------------------------------------------------------ */
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      initStars();
      if (state.image) {
        processPortrait(state.image);
      }
    }, 150);
  });

  // Boot sequence
  initStars();
  startWhispers();
  renderChapterDots();
  loadPortrait(CONFIG.portraitUrl);
  requestAnimationFrame(() => {
    document.body.classList.remove("is-loading");
    document.body.classList.add("is-ready");
  });
  requestAnimationFrame(animate);
})();
