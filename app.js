/**
 * Photo Booth PD IAI Jawa Tengah 2026
 * 100% local, offline-ready vanilla JS photo booth using template.jpeg.
 */

const TEMPLATE_CONFIG = {
  src: "./template.jpeg",
  baseWidth: 800,
  baseHeight: 1600,
  exportScale: 2, // Output 1600 x 3200 PNG for sharp prints and sharing
  // Pixel-calibrated inner bounds inside the gold rounded borders of template.jpeg
  slots: [
    { x: 130, y: 304.5, width: 539.5, height: 326.5, radius: 32 },
    { x: 130, y: 687.0, width: 539.5, height: 324.5, radius: 32 },
    { x: 130, y: 1064.5, width: 539.5, height: 325.0, radius: 32 },
  ],
};

const SESSION_CONFIG = {
  allowedTimers: [0, 3, 5],
  defaultTimerSeconds: 3,
  timerStorageKey: "iai_photobooth_timer_seconds",
  cameraStorageKey: "iai_photobooth_camera_device_id",
  intermissionMs: 1100,
  manualCooldownMs: 280,
  smileHoldMs: 260,
};

/**
 * Offline synthesized sound effects using Web Audio API (no external audio files).
 */
class SoundFX {
  constructor() {
    this.ctx = null;
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  playBeep(isFinal = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(isFinal ? 920 : 640, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isFinal ? 0.19 : 0.12));

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playShutter() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Crisp mechanical shutter click using short filtered white noise + low thump
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.24));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2100, now);
    filter.Q.setValueAtTime(1.1, now);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.45, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    noise.start(now);

    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = "triangle";
    clickOsc.frequency.setValueAtTime(190, now);
    clickOsc.frequency.exponentialRampToValueAtTime(65, now + 0.055);
    clickGain.gain.setValueAtTime(0.24, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    clickOsc.connect(clickGain);
    clickGain.connect(this.ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.065);
  }

  playSuccess() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const start = now + idx * 0.09;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  }
}

/* DOM Elements */
const elements = {
  protocolWarning: document.getElementById("protocolWarning"),
  statusBadge: document.getElementById("statusBadge"),
  statusText: document.getElementById("statusText"),
  cameraVideo: document.getElementById("cameraVideo"),
  thirdsGrid: document.getElementById("thirdsGrid"),
  cameraSelect: document.getElementById("cameraSelect"),
  gridToggleBtn: document.getElementById("gridToggleBtn"),
  flipCameraBtn: document.getElementById("flipCameraBtn"),
  flipCameraLabel: document.getElementById("flipCameraLabel"),
  cameraState: document.getElementById("cameraState"),
  cameraSpinner: document.getElementById("cameraSpinner"),
  cameraStateTitle: document.getElementById("cameraStateTitle"),
  cameraStateHint: document.getElementById("cameraStateHint"),
  retryCameraBtn: document.getElementById("retryCameraBtn"),
  poseBanner: document.getElementById("poseBanner"),
  countdownOverlay: document.getElementById("countdownOverlay"),
  countdownText: document.getElementById("countdownText"),
  flashOverlay: document.getElementById("flashOverlay"),
  slotsCaption: document.getElementById("slotsCaption"),
  slotsHint: document.getElementById("slotsHint"),
  timerButtons: Array.from(document.querySelectorAll(".timer-btn")),
  slotButtons: Array.from(document.querySelectorAll(".slot-btn")),
  captureControls: document.getElementById("captureControls"),
  startBtn: document.getElementById("startBtn"),
  startBtnLabel: document.getElementById("startBtnLabel"),
  resultControls: document.getElementById("resultControls"),
  downloadBtn: document.getElementById("downloadBtn"),
  shareBtn: document.getElementById("shareBtn"),
  shareBtnLabel: document.getElementById("shareBtnLabel"),
  newSessionBtn: document.getElementById("newSessionBtn"),
  previewMeta: document.getElementById("previewMeta"),
  stripCard: document.getElementById("stripCard"),
  stripCanvas: document.getElementById("stripCanvas"),
};

/* Application State */
const state = {
  phase: "loading", // 'loading' | 'ready' | 'capturing' | 'result' | 'error'
  stream: null,
  facingMode: "user", // 'user' (depan) | 'environment' (belakang utama 1x)
  activeDeviceId: null,
  availableCameras: [], // videoinput MediaDeviceInfo[]
  hasRearCamera: false,
  showGrid: true,
  isSwitchingCamera: false,
  timerSeconds: SESSION_CONFIG.defaultTimerSeconds,
  templateImage: null,
  capturedPhotos: [null, null, null], // Array of HTMLCanvasElement / ImageBitmap
  activeSlotIndex: -1,
  cachedStripBlob: null,
};

const soundFX = new SoundFX();
const stripCtx = elements.stripCanvas.getContext("2d");

/* Utility Helpers */
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setStatus(type, message) {
  elements.statusBadge.className = `retro-status status-${type}`;
  elements.statusText.textContent = message;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat gambar: ${src}`));
    img.src = src;
  });
}

function addRoundedRectPath(ctx, x, y, width, height, radius) {
  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Draws a source image/canvas covering the destination rect (object-fit: cover).
 */
function drawImageCover(ctx, source, dx, dy, dw, dh) {
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  if (!sw || !sh) return;

  const sourceRatio = sw / sh;
  const targetRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sWidth = sw;
  let sHeight = sh;

  if (sourceRatio > targetRatio) {
    // Source is wider than slot -> crop horizontally
    sWidth = sh * targetRatio;
    sx = (sw - sWidth) / 2;
  } else {
    // Source is taller than slot -> crop vertically
    sHeight = sw / targetRatio;
    sy = (sh - sHeight) / 2;
  }

  ctx.drawImage(source, sx, sy, sWidth, sHeight, dx, dy, dw, dh);
}

/**
 * Renders the full 1600x3200 photo strip canvas (template + captured photos).
 */
function renderStrip(animatePop = false) {
  const scale = TEMPLATE_CONFIG.exportScale;
  const canvasW = TEMPLATE_CONFIG.baseWidth * scale;
  const canvasH = TEMPLATE_CONFIG.baseHeight * scale;

  if (elements.stripCanvas.width !== canvasW || elements.stripCanvas.height !== canvasH) {
    elements.stripCanvas.width = canvasW;
    elements.stripCanvas.height = canvasH;
  }

  stripCtx.clearRect(0, 0, canvasW, canvasH);
  stripCtx.imageSmoothingEnabled = true;
  stripCtx.imageSmoothingQuality = "high";

  if (state.templateImage) {
    stripCtx.drawImage(state.templateImage, 0, 0, canvasW, canvasH);
  } else {
    stripCtx.fillStyle = "#f4fbf7";
    stripCtx.fillRect(0, 0, canvasW, canvasH);
  }

  TEMPLATE_CONFIG.slots.forEach((slot, index) => {
    const photo = state.capturedPhotos[index];
    if (!photo) return;

    const x = slot.x * scale;
    const y = slot.y * scale;
    const w = slot.width * scale;
    const h = slot.height * scale;
    const r = slot.radius * scale;

    stripCtx.save();
    addRoundedRectPath(stripCtx, x, y, w, h, r);
    stripCtx.clip();
    drawImageCover(stripCtx, photo, x, y, w, h);
    stripCtx.restore();
  });

  const capturedCount = state.capturedPhotos.filter(Boolean).length;
  elements.previewMeta.textContent = `${capturedCount}/3 · 1600×3200`;

  // Pre-cache PNG blob when all 3 photos are ready so mobile Web Share API triggers instantly
  state.cachedStripBlob = null;
  if (capturedCount === TEMPLATE_CONFIG.slots.length) {
    refreshCachedStripBlob();
  }

  if (animatePop) {
    elements.stripCard.classList.remove("is-updated");
    void elements.stripCard.offsetWidth;
    elements.stripCard.classList.add("is-updated");
  }
}

function canvasToPngBlob() {
  return new Promise((resolve, reject) => {
    try {
      elements.stripCanvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Canvas menghasilkan blob kosong"));
        }
      }, "image/png");
    } catch (err) {
      reject(err);
    }
  });
}

function refreshCachedStripBlob() {
  canvasToPngBlob()
    .then((blob) => {
      state.cachedStripBlob = blob;
    })
    .catch(() => {
      state.cachedStripBlob = null;
    });
}

function setTimerSeconds(seconds) {
  if (!SESSION_CONFIG.allowedTimers.includes(seconds)) return;
  state.timerSeconds = seconds;
  try {
    localStorage.setItem(SESSION_CONFIG.timerStorageKey, String(seconds));
  } catch {
    // Ignore storage errors in private browsing
  }
  updateStepIndicators();
  updatePrimaryActionUI();
}

function loadSavedTimer() {
  state.timerSeconds = SESSION_CONFIG.defaultTimerSeconds;
  try {
    const raw = localStorage.getItem(SESSION_CONFIG.timerStorageKey);
    const parsed = Number(raw);
    if (raw !== null && SESSION_CONFIG.allowedTimers.includes(parsed)) {
      state.timerSeconds = parsed;
    }
  } catch {
    // Keep default timer (3d)
  }
  updateStepIndicators();
  updatePrimaryActionUI();
}

function getNextEmptySlotIndex() {
  return state.capturedPhotos.findIndex((photo) => !photo);
}

function updatePrimaryActionUI() {
  if (state.phase === "capturing" || state.phase === "result") return;

  const nextIdx = getNextEmptySlotIndex();
  const capturedCount = state.capturedPhotos.filter(Boolean).length;
  const remaining = TEMPLATE_CONFIG.slots.length - capturedCount;

  if (state.timerSeconds === 0) {
    const targetNum = nextIdx >= 0 ? nextIdx + 1 : 1;
    elements.startBtnLabel.textContent = `JEPRET FOTO ${targetNum}`;
  } else if (capturedCount > 0 && remaining > 0) {
    elements.startBtnLabel.textContent = `LANJUTKAN (${remaining} POSE)`;
  } else {
    elements.startBtnLabel.textContent = "MULAI FOTO (3 POSE)";
  }
}

function updateTimerUI() {
  const locked = state.phase === "capturing";
  elements.timerButtons.forEach((btn) => {
    const val = Number(btn.dataset.timer);
    const isSelected = val === state.timerSeconds;
    btn.classList.toggle("is-selected", isSelected);
    btn.setAttribute("aria-pressed", String(isSelected));
    btn.disabled = locked;
  });
}

function updateStepIndicators() {
  const canRetake =
    (state.phase === "result" || state.phase === "ready") &&
    Boolean(state.stream) &&
    !state.isSwitchingCamera;
  const nextEmptyIdx = getNextEmptySlotIndex();

  if (state.phase === "result") {
    elements.slotsCaption.textContent = "KETUK FRAME UNTUK ULANG";
  } else if (state.phase === "capturing") {
    elements.slotsCaption.textContent = "SESI BERLANGSUNG...";
  } else if (state.timerSeconds === 0) {
    elements.slotsCaption.textContent = "35MM · MODE MANUAL";
  } else {
    elements.slotsCaption.textContent = "35MM · 3 POSE";
  }

  updateTimerUI();

  elements.slotButtons.forEach((btn, index) => {
    const photo = state.capturedPhotos[index];
    const isDone = Boolean(photo);
    const isActive =
      (state.phase === "capturing" && state.activeSlotIndex === index) ||
      (state.phase === "ready" && state.timerSeconds === 0 && nextEmptyIdx === index);
    const isRetakeable = canRetake && isDone;

    btn.classList.toggle("is-done", isDone);
    btn.classList.toggle("is-active", isActive);
    btn.classList.toggle("is-retakeable", isRetakeable);
    btn.disabled = !isRetakeable;
    btn.title = isRetakeable ? `Ulang Foto ${index + 1}` : "";

    const thumbCanvas = btn.querySelector(".slot-thumb");
    if (thumbCanvas) {
      const tCtx = thumbCanvas.getContext("2d");
      tCtx.clearRect(0, 0, thumbCanvas.width, thumbCanvas.height);
      if (photo) {
        drawImageCover(tCtx, photo, 0, 0, thumbCanvas.width, thumbCanvas.height);
      }
    }
  });
}

function showCameraOverlay({ loading = false, title, hint, allowRetry = false }) {
  elements.cameraState.classList.remove("hidden");
  elements.cameraSpinner.classList.toggle("hidden", !loading);
  elements.cameraStateTitle.textContent = title;
  elements.cameraStateHint.textContent = hint;
  elements.retryCameraBtn.classList.toggle("hidden", !allowRetry);
}

function hideCameraOverlay() {
  elements.cameraState.classList.add("hidden");
}

function triggerFlash() {
  elements.flashOverlay.classList.remove("is-flashing");
  void elements.flashOverlay.offsetWidth;
  elements.flashOverlay.classList.add("is-flashing");
}

function showCountdownText(text, isSmile = false) {
  elements.countdownOverlay.classList.remove("hidden");
  elements.countdownText.classList.toggle("is-smile", isSmile);
  elements.countdownText.textContent = text;
  // Re-trigger pop animation cleanly
  elements.countdownText.style.animation = "none";
  void elements.countdownText.offsetWidth;
  elements.countdownText.style.animation = "";
}

function hideCountdown() {
  elements.countdownOverlay.classList.add("hidden");
}

/**
 * Returns whether the active camera should be mirrored (front = mirrored, rear = natural).
 */
function shouldMirrorActiveCamera() {
  return state.facingMode === "user";
}

function updateFlipCameraUI() {
  const isFront = state.facingMode === "user";
  elements.cameraVideo.classList.toggle("is-mirrored", isFront);
  elements.flipCameraLabel.textContent = isFront ? "BELAKANG" : "DEPAN";

  const isCapturing = state.phase === "capturing";
  const showFlip = state.hasRearCamera && !isCapturing;
  elements.flipCameraBtn.classList.toggle("hidden", !showFlip);
  elements.flipCameraBtn.disabled = state.isSwitchingCamera || !state.stream || isCapturing;

  const showSelect = state.availableCameras.length >= 2 && !isCapturing;
  elements.cameraSelect.classList.toggle("hidden", !showSelect);
  elements.cameraSelect.disabled = state.isSwitchingCamera || !state.stream || isCapturing;
}

function savePreferredCameraId(deviceId) {
  try {
    if (deviceId) {
      localStorage.setItem(SESSION_CONFIG.cameraStorageKey, deviceId);
    } else {
      localStorage.removeItem(SESSION_CONFIG.cameraStorageKey);
    }
  } catch {
    // Ignore storage errors
  }
}

function loadPreferredCameraId() {
  try {
    return localStorage.getItem(SESSION_CONFIG.cameraStorageKey) || null;
  } catch {
    return null;
  }
}

function isRearCameraDevice(device) {
  const label = (device?.label || "").toLowerCase();
  const caps = typeof device?.getCapabilities === "function" ? device.getCapabilities() : null;
  const capFacing = Array.isArray(caps?.facingMode) ? caps.facingMode : [];
  if (capFacing.includes("environment")) return true;
  if (capFacing.includes("user")) return false;
  if (/(front|user|selfie|depan|facetime|truedepth)/.test(label)) return false;
  return /(back|rear|environment|belakang)/.test(label);
}

/**
 * Builds human-friendly camera labels (Bahasa Indonesia for Android/iOS mobile lenses,
 * clean hardware names for desktop/USB webcams) with automatic deduplication.
 */
function buildFriendlyCameraLabels(videoInputs) {
  // Identify which rear lens is the primary 1x main camera
  const rearDevices = videoInputs.filter(isRearCameraDevice);
  let mainRearId = null;
  if (rearDevices.length > 0) {
    const bestRear = rearDevices
      .map((device, idx) => ({ device, score: scoreRearCamera(device, idx) }))
      .sort((a, b) => b.score - a.score)[0];
    mainRearId = bestRear?.device?.deviceId || null;
  }

  const baseLabels = videoInputs.map((device, index) => {
    const cleaned = (device.label || "")
      .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "")
      .trim();
    const lower = cleaned.toLowerCase();

    if (!cleaned) return `Kamera ${index + 1}`;

    const isAndroidRaw = /^camera2?\s*\d+/i.test(cleaned);
    const isGenericMobile =
      isAndroidRaw ||
      /^(front|back|rear|user|environment)\b.*\b(camera|facing)\b/i.test(cleaned) ||
      /^(facing\s+(front|back))$/i.test(cleaned);

    if (isGenericMobile) {
      if (isRearCameraDevice(device)) {
        if (/ultra[\s-]?wide|ultrawide|0[.,]5x?|super[\s-]?wide/.test(lower)) {
          return "Belakang (0.5× Wide)";
        }
        if (/telephoto|\btele\b|periscope/.test(lower)) {
          return "Belakang (Tele)";
        }
        if (/macro/.test(lower)) {
          return "Belakang (Macro)";
        }
        if (/dual|triple/.test(lower)) {
          return "Belakang (Multi)";
        }
        if (device.deviceId === mainRearId) {
          return "Kamera Belakang (Utama)";
        }
        return "Kamera Belakang";
      }

      if (/(front|user|selfie|depan|truedepth)/.test(lower)) {
        return "Kamera Depan";
      }
    }

    // Desktop / USB / External webcams keep their recognizable hardware name
    return cleaned;
  });

  // Deduplicate identical labels (e.g. multiple generic "Kamera Belakang" -> "Kamera Belakang 2", "3")
  const totals = new Map();
  baseLabels.forEach((lbl) => totals.set(lbl, (totals.get(lbl) || 0) + 1));

  const seen = new Map();
  return baseLabels.map((lbl) => {
    const count = (seen.get(lbl) || 0) + 1;
    seen.set(lbl, count);
    if ((totals.get(lbl) || 0) > 1) {
      // If "Kamera Belakang (Utama)" exists, number extra "Kamera Belakang" starting from 2
      if (lbl === "Kamera Belakang" && mainRearId) {
        return `Kamera Belakang ${count + 1}`;
      }
      return `${lbl} ${count}`;
    }
    if (lbl === "Kamera Belakang" && mainRearId) {
      return "Kamera Belakang 2";
    }
    return lbl;
  });
}

/**
 * Refreshes the list of connected videoinput devices and reveals the selector only if >= 2 cameras exist.
 */
async function refreshCameraList() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = devices.filter((d) => d.kind === "videoinput" && d.deviceId);
    state.availableCameras = videoInputs;
    state.hasRearCamera = videoInputs.some(isRearCameraDevice);

    const friendlyLabels = buildFriendlyCameraLabels(videoInputs);

    elements.cameraSelect.innerHTML = "";
    videoInputs.forEach((device, idx) => {
      const opt = document.createElement("option");
      opt.value = device.deviceId;
      opt.textContent = friendlyLabels[idx];
      elements.cameraSelect.appendChild(opt);
    });

    if (state.activeDeviceId && videoInputs.some((d) => d.deviceId === state.activeDeviceId)) {
      elements.cameraSelect.value = state.activeDeviceId;
    }

    updateFlipCameraUI();
  } catch (err) {
    console.warn("Gagal membaca daftar kamera:", err);
  }
}

function toggleGrid() {
  state.showGrid = !state.showGrid;
  elements.thirdsGrid.classList.toggle("is-off", !state.showGrid);
  elements.gridToggleBtn.classList.toggle("is-active", state.showGrid);
  elements.gridToggleBtn.setAttribute("aria-pressed", String(state.showGrid));
}

/**
 * Checks whether a camera label looks like an ultra-wide / 0.5x / macro / telephoto lens.
 */
function isNonMainRearLabel(label) {
  const lower = (label || "").toLowerCase();
  if (/ultra[\s-]?wide|ultrawide|super[\s-]?wide|0[.,]5x?|fisheye/.test(lower)) return true;
  if (/macro|depth|tof|infrared|\bir\b|mono|bokeh/.test(lower)) return true;
  if (/telephoto|\btele\b|periscope|\b[235]x\b|10x/.test(lower)) return true;
  // On Android, ultra-wide is sometimes labeled just "wide" (unlike iOS "Back Wide Angle Camera")
  if (/\bwide\b/.test(lower) && !/wide\s+angle/.test(lower)) return true;
  return false;
}

/**
 * Scores a rear videoinput device so the physical 1x main rear camera wins over 0.5x/wide/macro/tele.
 */
function scoreRearCamera(device, index) {
  const label = (device.label || "").toLowerCase().trim();
  let score = 0;

  // Strongly penalize ultra-wide (0.5x), macro, depth, telephoto
  if (/ultra[\s-]?wide|ultrawide|super[\s-]?wide|0[.,]5x?|fisheye/.test(label)) score -= 180;
  if (/macro|depth|tof|infrared|\bir\b|mono|bokeh/.test(label)) score -= 160;
  if (/telephoto|\btele\b|periscope|\b[235]x\b|10x/.test(label)) score -= 90;
  if (/\bwide\b/.test(label) && !/wide\s+angle/.test(label)) score -= 70;
  if (/dual[\s-]?wide|triple\s+camera|dual\s+camera/.test(label)) score -= 25;

  // Strongly reward primary 1x rear lenses on iOS & Android
  if (label === "back camera" || label === "rear camera") score += 100;
  if (/back\s+wide\s+angle\s+camera/.test(label)) score += 75; // iOS physical 1x main lens
  if (/\b(main|primary|utama|standard|1x)\b/.test(label)) score += 80;

  // Android Camera2 API: camera2 0 is almost always the primary 1x rear sensor
  const cam2Match = label.match(/camera2?\s*(\d+)/);
  if (cam2Match) {
    const camNum = Number(cam2Match[1]);
    if (camNum === 0) {
      score += 90;
    } else {
      score += Math.max(0, 20 - camNum * 8);
    }
  }

  // Slight tie-breaker favoring earlier enumerated rear device
  score -= index * 2;
  return score;
}

/**
 * Finds the best deviceId for the requested facingMode ('user' or 'environment').
 * For 'environment', specifically selects the 1x main rear lens and avoids 0.5x / ultra-wide lenses.
 */
async function findBestCameraDevice(targetFacingMode) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return null;

  const devices = await navigator.mediaDevices.enumerateDevices();
  const videoInputs = devices.filter((d) => d.kind === "videoinput" && d.deviceId);
  if (videoInputs.length === 0) return null;

  const matchesFacing = (device) => {
    const label = (device.label || "").toLowerCase();
    const caps = typeof device.getCapabilities === "function" ? device.getCapabilities() : null;
    const capFacing = Array.isArray(caps?.facingMode) ? caps.facingMode : [];

    if (targetFacingMode === "environment") {
      if (capFacing.includes("environment")) return true;
      if (capFacing.includes("user")) return false;
      if (/(front|user|selfie|depan|facetime|truedepth)/.test(label)) return false;
      return /(back|rear|environment|belakang)/.test(label);
    }

    if (capFacing.includes("user")) return true;
    if (capFacing.includes("environment")) return false;
    if (/(back|rear|environment|belakang)/.test(label)) return false;
    return /(front|user|selfie|depan|facetime|truedepth)/.test(label);
  };

  const candidates = videoInputs.filter(matchesFacing);
  if (candidates.length === 0) return null;

  if (targetFacingMode === "environment") {
    const ranked = candidates
      .map((device, idx) => ({ device, score: scoreRearCamera(device, idx) }))
      .sort((a, b) => b.score - a.score);
    return ranked[0].device;
  }

  return candidates[0];
}

/**
 * Locks virtual multi-lens rear cameras to 1.0x zoom so they never default to 0.5x wide.
 */
async function enforceMainLensZoom(stream) {
  const track = stream.getVideoTracks()[0];
  if (!track || typeof track.getCapabilities !== "function") return;

  try {
    const caps = track.getCapabilities();
    if (caps?.zoom && typeof caps.zoom.min === "number" && typeof caps.zoom.max === "number") {
      if (caps.zoom.min < 1 && caps.zoom.max >= 1) {
        await track.applyConstraints({ advanced: [{ zoom: 1 }] });
      }
    }
  } catch (err) {
    // Non-fatal: some browsers expose zoom capability as read-only
    console.debug("Zoom constraint skipped:", err);
  }
}

/**
 * Captures the current video frame into an offscreen canvas (matching mirror preview).
 */
function captureCurrentFrame() {
  const video = elements.cameraVideo;
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;

  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = width;
  frameCanvas.height = height;

  const ctx = frameCanvas.getContext("2d");
  if (shouldMirrorActiveCamera()) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, width, height);
  return frameCanvas;
}

/**
 * Runs a single 3-2-1 countdown and captures one shot.
 */
async function runSingleShot(slotIndex, isRetake = false) {
  state.activeSlotIndex = slotIndex;
  updateStepIndicators();

  elements.poseBanner.textContent = isRetake
    ? `Ulang Pose ${slotIndex + 1}`
    : `Pose ${slotIndex + 1} dari 3`;
  elements.poseBanner.classList.remove("hidden");
  setStatus(
    "capturing",
    isRetake ? `ULANG ${slotIndex + 1}` : `POSE ${slotIndex + 1}/3`
  );
  elements.startBtnLabel.textContent = isRetake
    ? `Mengulang Pose ${slotIndex + 1}...`
    : `Pose ${slotIndex + 1} dari 3...`;

  if (state.timerSeconds > 0) {
    for (let sec = state.timerSeconds; sec >= 1; sec--) {
      showCountdownText(String(sec), false);
      soundFX.playBeep(sec === 1);
      await wait(1000);
    }

    showCountdownText("Senyum!", true);
    await wait(SESSION_CONFIG.smileHoldMs);
    hideCountdown();
  }

  soundFX.playShutter();
  triggerFlash();

  state.capturedPhotos[slotIndex] = captureCurrentFrame();
  renderStrip(true);
  updateStepIndicators();
}

/**
 * Retakes a single photo slot without resetting the other captured photos.
 */
async function retakeSlot(slotIndex) {
  const allowedPhase = state.phase === "result" || state.phase === "ready";
  if (!allowedPhase || !state.stream || state.isSwitchingCamera) return;
  if (slotIndex < 0 || slotIndex >= TEMPLATE_CONFIG.slots.length) return;
  if (!state.capturedPhotos[slotIndex]) return;

  const returnToPhase = state.phase;
  soundFX.unlock();
  state.phase = "capturing";
  elements.startBtn.disabled = true;
  elements.resultControls.classList.add("hidden");
  elements.captureControls.classList.remove("hidden");
  updateFlipCameraUI();

  // On mobile, scroll viewfinder back into view smoothly so countdown is clearly visible
  if (window.innerWidth <= 920) {
    elements.cameraVideo.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  try {
    await runSingleShot(slotIndex, true);

    state.activeSlotIndex = -1;
    state.phase = returnToPhase;
    elements.poseBanner.classList.add("hidden");

    if (returnToPhase === "result") {
      elements.captureControls.classList.add("hidden");
      elements.resultControls.classList.remove("hidden");
      setStatus("done", "SELESAI");
      soundFX.playSuccess();
    } else {
      elements.resultControls.classList.add("hidden");
      elements.captureControls.classList.remove("hidden");
      elements.startBtn.disabled = false;
      updatePrimaryActionUI();
      setStatus("ready", "SIAP");
    }

    updateStepIndicators();
    updateFlipCameraUI();
  } catch (err) {
    console.error("Kesalahan saat mengulang foto:", err);
    state.activeSlotIndex = -1;
    state.phase = returnToPhase;
    hideCountdown();
    elements.poseBanner.classList.add("hidden");
    elements.captureControls.classList.toggle("hidden", returnToPhase === "result");
    elements.resultControls.classList.toggle("hidden", returnToPhase !== "result");
    elements.startBtn.disabled = returnToPhase !== "ready";
    updatePrimaryActionUI();
    updateStepIndicators();
    updateFlipCameraUI();
    setStatus(returnToPhase === "result" ? "done" : "ready", returnToPhase === "result" ? "SELESAI" : "SIAP");
  }
}

function enterResultState() {
  state.activeSlotIndex = -1;
  state.phase = "result";
  elements.poseBanner.classList.add("hidden");
  elements.captureControls.classList.add("hidden");
  elements.resultControls.classList.remove("hidden");
  updateStepIndicators();
  updateFlipCameraUI();
  setStatus("done", "SELESAI");
  soundFX.playSuccess();
}

/**
 * Executes either one manual snap (timer = 0d) or an automated countdown sequence (timer = 3d/5d).
 */
async function startSession() {
  if (state.phase !== "ready" || !state.stream || state.isSwitchingCamera) return;

  soundFX.unlock();

  // Manual trigger mode (0 detik): snap one photo per click/Space
  if (state.timerSeconds === 0) {
    const slotIndex = getNextEmptySlotIndex();
    if (slotIndex === -1) {
      enterResultState();
      return;
    }

    state.phase = "capturing";
    state.activeSlotIndex = slotIndex;
    elements.startBtn.disabled = true;
    updateStepIndicators();
    updateFlipCameraUI();

    try {
      soundFX.playShutter();
      triggerFlash();

      state.capturedPhotos[slotIndex] = captureCurrentFrame();
      renderStrip(true);

      await wait(SESSION_CONFIG.manualCooldownMs);

      if (getNextEmptySlotIndex() === -1) {
        enterResultState();
      } else {
        state.activeSlotIndex = -1;
        state.phase = "ready";
        elements.startBtn.disabled = false;
        updateStepIndicators();
        updatePrimaryActionUI();
        updateFlipCameraUI();
        const nextNum = getNextEmptySlotIndex() + 1;
        setStatus("ready", `${slotIndex + 1}/3 SIAP`);
      }
    } catch (err) {
      console.error("Kesalahan saat jepret manual:", err);
      state.activeSlotIndex = -1;
      state.phase = "ready";
      elements.startBtn.disabled = false;
      updateStepIndicators();
      updatePrimaryActionUI();
      updateFlipCameraUI();
    }
    return;
  }

  // Automated countdown mode (3d / 5d): fill all remaining empty slots in order
  state.phase = "capturing";
  if (getNextEmptySlotIndex() === -1) {
    state.capturedPhotos = [null, null, null];
    renderStrip(false);
  }
  updateStepIndicators();
  updateFlipCameraUI();

  elements.startBtn.disabled = true;
  elements.captureControls.classList.remove("hidden");
  elements.resultControls.classList.add("hidden");

  try {
    const remainingSlots = [];
    for (let i = 0; i < TEMPLATE_CONFIG.slots.length; i++) {
      if (!state.capturedPhotos[i]) remainingSlots.push(i);
    }

    for (let idx = 0; idx < remainingSlots.length; idx++) {
      const slotIndex = remainingSlots[idx];
      await runSingleShot(slotIndex, false);
      if (idx < remainingSlots.length - 1) {
        const nextSlotNum = remainingSlots[idx + 1] + 1;
        elements.startBtnLabel.textContent = `Ganti pose untuk Foto ${nextSlotNum}...`;
        await wait(SESSION_CONFIG.intermissionMs);
      }
    }

    enterResultState();
  } catch (err) {
    console.error("Kesalahan saat mengambil foto:", err);
    resetSession();
  }
}

function resetSession() {
  state.capturedPhotos = [null, null, null];
  state.activeSlotIndex = -1;
  state.phase = state.stream ? "ready" : "error";

  hideCountdown();
  elements.poseBanner.classList.add("hidden");
  elements.resultControls.classList.add("hidden");
  elements.captureControls.classList.remove("hidden");
  elements.startBtn.disabled = !state.stream;

  if (state.stream) {
    setStatus("ready", "SIAP");
  }

  renderStrip(false);
  updateStepIndicators();
  updatePrimaryActionUI();
  updateFlipCameraUI();
}

function formatTimestamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function downloadStrip() {
  const filename = `photobooth-iai-jateng-${formatTimestamp()}.png`;

  try {
    const blob = state.cachedStripBlob || (await canvasToPngBlob());
    triggerBlobDownload(blob, filename);
  } catch (err) {
    console.error("Gagal download strip:", err);
    alert(
      "Browser memblokir ekspor canvas karena dibuka lewat file://. Jalankan start.command atau python3 -m http.server 8080 lalu buka http://localhost:8080."
    );
  }
}

function flashShareButtonLabel(tempText) {
  const original = "Share Foto";
  elements.shareBtnLabel.textContent = tempText;
  setTimeout(() => {
    elements.shareBtnLabel.textContent = original;
  }, 2200);
}

async function shareStrip() {
  const filename = `photobooth-iai-jateng-${formatTimestamp()}.png`;

  try {
    const blob = state.cachedStripBlob || (await canvasToPngBlob());
    const file = new File([blob], filename, { type: "image/png" });

    // 1. Native Web Share API with pure image file (keeps "Save Image" / WhatsApp / IG clean on iOS & Android)
    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      await navigator.share({
        files: [file],
        title: "Photo Booth PD IAI Jawa Tengah 2026",
      });
      return;
    }

    // 2. Desktop fallback: copy PNG image to clipboard if supported
    if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      flashShareButtonLabel("Gambar Disalin!");
      return;
    }

    // 3. Final fallback: download the PNG directly
    triggerBlobDownload(blob, filename);
    flashShareButtonLabel("Foto Diunduh!");
  } catch (err) {
    // Ignore user cancelling the native share sheet
    if (err && err.name === "AbortError") return;
    console.error("Gagal share strip:", err);
    alert("Browser ini belum mendukung fitur Share langsung. Silakan gunakan tombol Download.");
  }
}

/**
 * Acquires a camera stream by explicit deviceId or facingMode (selecting 1x main lens for rear camera).
 */
async function acquireCameraStream(targetFacingMode, preferredDeviceId = null) {
  const baseVideo = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
  };

  // 0. If user explicitly picked a camera deviceId (e.g. external USB webcam), use it directly
  if (preferredDeviceId) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { ...baseVideo, deviceId: { exact: preferredDeviceId } },
        audio: false,
      });
      const track = stream.getVideoTracks()[0];
      if (track && isRearCameraDevice({ label: track.label, getCapabilities: () => track.getCapabilities?.() })) {
        await enforceMainLensZoom(stream);
      }
      return stream;
    } catch (err) {
      console.warn("Saved/selected camera device unavailable, falling back:", err);
    }
  }

  // 1. Try choosing the best explicit deviceId (especially to avoid 0.5x / ultra-wide rear lenses)
  const preferredDevice = await findBestCameraDevice(targetFacingMode);
  if (preferredDevice) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { ...baseVideo, deviceId: { exact: preferredDevice.deviceId } },
        audio: false,
      });
      if (targetFacingMode === "environment") {
        await enforceMainLensZoom(stream);
      }
      return stream;
    } catch (err) {
      console.warn("Preferred camera device failed, falling back to facingMode:", err);
    }
  }

  // 2. Fallback to facingMode (exact first, then ideal)
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { ...baseVideo, facingMode: { exact: targetFacingMode } },
      audio: false,
    });
  } catch {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { ...baseVideo, facingMode: { ideal: targetFacingMode } },
      audio: false,
    });
  }

  // 3. If rear camera landed on an ultra-wide/0.5x lens before labels were available, re-select 1x main
  if (targetFacingMode === "environment") {
    const activeTrack = stream.getVideoTracks()[0];
    const activeDeviceId = activeTrack?.getSettings?.().deviceId;
    if (activeTrack && isNonMainRearLabel(activeTrack.label)) {
      const betterDevice = await findBestCameraDevice("environment");
      if (betterDevice && betterDevice.deviceId !== activeDeviceId) {
        stream.getTracks().forEach((t) => t.stop());
        stream = await navigator.mediaDevices.getUserMedia({
          video: { ...baseVideo, deviceId: { exact: betterDevice.deviceId } },
          audio: false,
        });
      }
    }
    await enforceMainLensZoom(stream);
  }

  return stream;
}

/**
 * Initializes webcam stream with user-friendly error handling.
 */
async function initCamera(targetFacingMode = state.facingMode, preferredDeviceId = null) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    state.phase = "error";
    setStatus("error", "NO CAM");
    showCameraOverlay({
      loading: false,
      title: "Browser tidak mendukung akses kamera",
      hint: "Gunakan Chrome, Edge, atau Safari terbaru dan buka melalui http://localhost:8080.",
      allowRetry: false,
    });
    updateFlipCameraUI();
    return;
  }

  const preserveResultPhase = state.phase === "result";
  state.isSwitchingCamera = true;
  updateFlipCameraUI();

  setStatus("loading", "MEMUAT");
  showCameraOverlay({
    loading: true,
    title: preferredDeviceId
      ? "Beralih kamera..."
      : targetFacingMode === "environment"
        ? "Beralih ke kamera belakang (1×)..."
        : "Menghubungkan ke kamera...",
    hint: "Izinkan akses kamera pada browser untuk mulai berfoto.",
    allowRetry: false,
  });

  if (state.stream) {
    state.stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
  }

  try {
    const stream = await acquireCameraStream(targetFacingMode, preferredDeviceId);
    const activeTrack = stream.getVideoTracks()[0];
    const trackSettings = activeTrack?.getSettings?.() || {};
    const reportedFacing = trackSettings.facingMode;
    const trackLooksRear = activeTrack
      ? isRearCameraDevice({
          label: activeTrack.label,
          getCapabilities: () => activeTrack.getCapabilities?.(),
        })
      : false;

    state.activeDeviceId = trackSettings.deviceId || preferredDeviceId || null;
    if (reportedFacing === "user" || reportedFacing === "environment") {
      state.facingMode = reportedFacing;
    } else if (preferredDeviceId) {
      state.facingMode = trackLooksRear ? "environment" : "user";
    } else {
      state.facingMode = targetFacingMode;
    }

    state.stream = stream;
    elements.cameraVideo.srcObject = stream;
    await elements.cameraVideo.play();

    // Auto-recover if an external USB webcam gets unplugged while idle
    if (activeTrack) {
      activeTrack.addEventListener("ended", () => {
        if (state.stream === stream && state.phase !== "capturing") {
          savePreferredCameraId(null);
          initCamera("user", null);
        }
      });
    }

    hideCameraOverlay();
    state.isSwitchingCamera = false;
    state.phase = preserveResultPhase ? "result" : "ready";
    elements.startBtn.disabled = state.phase !== "ready";
    setStatus(
      state.phase === "result" ? "done" : "ready",
      state.phase === "result" ? "SELESAI" : "SIAP"
    );
    await refreshCameraList();
    updateStepIndicators();
    updatePrimaryActionUI();
    updateFlipCameraUI();
  } catch (err) {
    console.error("Camera init error:", err);
    state.isSwitchingCamera = false;
    state.phase = "error";
    elements.startBtn.disabled = true;
    setStatus("error", "OFFLINE");

    let hint = "Pastikan webcam terhubung dan tidak sedang digunakan aplikasi lain.";
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      hint = "Izin kamera ditolak. Klik ikon kamera di bilah alamat browser, izinkan akses, lalu klik Coba Lagi.";
    } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
      hint = "Perangkat kamera tidak ditemukan. Sambungkan webcam lalu klik Coba Lagi.";
    }

    showCameraOverlay({
      loading: false,
      title: "Tidak dapat mengakses kamera",
      hint,
      allowRetry: true,
    });
    updateFlipCameraUI();
  }
}

async function toggleCamera() {
  if (state.isSwitchingCamera || state.phase === "capturing") return;
  const nextFacing = state.facingMode === "user" ? "environment" : "user";
  await initCamera(nextFacing, null);
  if (state.activeDeviceId) {
    savePreferredCameraId(state.activeDeviceId);
  }
}

async function selectCameraById(deviceId) {
  if (!deviceId || state.isSwitchingCamera || state.phase === "capturing") return;
  if (deviceId === state.activeDeviceId) return;
  savePreferredCameraId(deviceId);
  await initCamera(state.facingMode, deviceId);
}

async function bootstrap() {
  if (window.location.protocol === "file:") {
    elements.protocolWarning.classList.remove("hidden");
  }

  loadSavedTimer();

  // Load template.jpeg immediately so live strip preview is visible right away
  try {
    state.templateImage = await loadImage(TEMPLATE_CONFIG.src);
    renderStrip(false);
  } catch (err) {
    console.error(err);
    setStatus("error", "ERROR");
  }

  const savedCameraId = loadPreferredCameraId();
  await initCamera("user", savedCameraId);

  if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === "function") {
    navigator.mediaDevices.addEventListener("devicechange", () => {
      refreshCameraList();
    });
  }
}

/* Event Listeners */
elements.startBtn.addEventListener("click", startSession);
elements.cameraSelect.addEventListener("change", () => {
  selectCameraById(elements.cameraSelect.value);
});
elements.gridToggleBtn.addEventListener("click", toggleGrid);
elements.flipCameraBtn.addEventListener("click", toggleCamera);
elements.retryCameraBtn.addEventListener("click", () => initCamera(state.facingMode, state.activeDeviceId));
elements.downloadBtn.addEventListener("click", downloadStrip);
elements.shareBtn.addEventListener("click", shareStrip);
elements.newSessionBtn.addEventListener("click", resetSession);

elements.timerButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.phase === "capturing") return;
    setTimerSeconds(Number(btn.dataset.timer));
  });
});

elements.slotButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.phase !== "result" && state.phase !== "ready") return;
    const slotIndex = Number(btn.dataset.slot);
    if (!state.capturedPhotos[slotIndex]) return;
    retakeSlot(slotIndex);
  });
});

document.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  if (event.code === "Space" || event.code === "Enter") {
    if (state.phase === "ready") {
      event.preventDefault();
      startSession();
    }
  }
});

function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || window.location.protocol === "file:") return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.warn("Service worker registration failed:", err);
    });
  });
}

registerServiceWorker();
bootstrap();
