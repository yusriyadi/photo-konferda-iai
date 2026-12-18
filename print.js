/**
 * Operator Print Studio — Portrait Paper (A4 / F4 / Legal)
 * 100% local drag-and-drop photo strip imposition sheet.
 */

const PAPER_SIZES = {
  a4: {
    label: "A4",
    widthMm: 210,
    heightMm: 297,
  },
  f4: {
    label: "F4",
    widthMm: 215,
    heightMm: 330,
  },
  legal: {
    label: "Legal",
    widthMm: 215.9,
    heightMm: 355.6,
  },
};

const GRAVITY_V_PRESETS = {
  top: { label: "Atas", cssAlign: "start" },
  center: { label: "Tengah", cssAlign: "center" },
  bottom: { label: "Bawah", cssAlign: "end" },
};

const GRAVITY_H_PRESETS = {
  left: { label: "Kiri", cssJustify: "start" },
  center: { label: "Tengah", cssJustify: "center" },
  right: { label: "Kanan", cssJustify: "end" },
};

const SETTINGS_STORAGE_KEY = "iai_print_studio_settings_v1";

const DEFAULT_STRIP_RATIO = 0.5; // 1:2 (matches template.jpeg 800x1600)

const MARGIN_PRESETS = {
  none: { label: "Tanpa", marginMm: 0 },
  small: { label: "Kecil", marginMm: 5 },
  medium: { label: "Sedang", marginMm: 8 },
  large: { label: "Besar", marginMm: 12 },
};

const GAP_PRESETS = {
  none: { label: "Tanpa", gapMm: 0 },
  tight: { label: "Rapat", gapMm: 3 },
  medium: { label: "Sedang", gapMm: 6 },
  wide: { label: "Lega", gapMm: 10 },
};

const LAYOUT_PRESETS = {
  "4": { portrait: [2, 2], landscape: [4, 1], isCustomHeight: false },
  "6": { portrait: [3, 2], landscape: [3, 2], isCustomHeight: false },
  "8": { portrait: [4, 2], landscape: [4, 2], isCustomHeight: false },
  "12": { portrait: [4, 3], landscape: [6, 2], isCustomHeight: false },
  customHeight: { portrait: null, landscape: null, isCustomHeight: true },
};

const CUSTOM_HEIGHT_LIMITS = {
  minCm: 4,
  maxCm: 35,
  stepCm: 0.5,
  defaultCm: 15,
};

const elements = {
  dynamicPageStyle: document.getElementById("dynamicPageStyle"),
  paperSubtitle: document.getElementById("paperSubtitle"),
  paperDimMeta: document.getElementById("paperDimMeta"),
  paperButtons: Array.from(document.querySelectorAll(".paper-btn")),
  orientButtons: Array.from(document.querySelectorAll(".orient-btn")),
  dropzone: document.getElementById("dropzone"),
  fileInput: document.getElementById("fileInput"),
  presetButtons: Array.from(document.querySelectorAll(".preset-btn")),
  presetLabels: {
    "4": document.getElementById("presetLabel4"),
    "6": document.getElementById("presetLabel6"),
    "8": document.getElementById("presetLabel8"),
    "12": document.getElementById("presetLabel12"),
  },
  customHeightBtnTitle: document.getElementById("customHeightBtnTitle"),
  customHeightPanel: document.getElementById("customHeightPanel"),
  customHeightMax: document.getElementById("customHeightMax"),
  customHeightInput: document.getElementById("customHeightInput"),
  heightDecBtn: document.getElementById("heightDecBtn"),
  heightIncBtn: document.getElementById("heightIncBtn"),
  marginButtons: Array.from(document.querySelectorAll(".margin-btn")),
  marginDetail: document.getElementById("marginDetail"),
  gapButtons: Array.from(document.querySelectorAll(".gap-btn")),
  gapDetail: document.getElementById("gapDetail"),
  gravityVButtons: Array.from(document.querySelectorAll(".gravity-v-btn")),
  gravityHButtons: Array.from(document.querySelectorAll(".gravity-h-btn")),
  gravityDetail: document.getElementById("gravityDetail"),
  cutMarksToggle: document.getElementById("cutMarksToggle"),
  actualSizeText: document.getElementById("actualSizeText"),
  sheetSummaryLabel: document.getElementById("sheetSummaryLabel"),
  sheetSummaryText: document.getElementById("sheetSummaryText"),
  ratioNotice: document.getElementById("ratioNotice"),
  queueCount: document.getElementById("queueCount"),
  queueList: document.getElementById("queueList"),
  fillSheetBtn: document.getElementById("fillSheetBtn"),
  clearAllBtn: document.getElementById("clearAllBtn"),
  printBtn: document.getElementById("printBtn"),
  printBtnLabel: document.getElementById("printBtnLabel"),
  printTipPaper: document.getElementById("printTipPaper"),
  sheetsContainer: document.getElementById("sheetsContainer"),
};

let nextStripId = 1;

const state = {
  paperKey: "a4",
  orientation: "portrait", // 'portrait' | 'landscape'
  presetKey: "4",
  customHeightCm: CUSTOM_HEIGHT_LIMITS.defaultCm,
  marginKey: "medium",
  gapKey: "medium",
  gravityVKey: "top", // 'top' | 'center' | 'bottom'
  gravityHKey: "center", // 'left' | 'center' | 'right'
  showCutMarks: false,
  strips: [], // { id, name, url, width, height, ratio }
};

function getOrientedPaper(paperKey, orientation) {
  const base = PAPER_SIZES[paperKey] || PAPER_SIZES.a4;
  const isLandscape = orientation === "landscape";
  const widthMm = isLandscape ? base.heightMm : base.widthMm;
  const heightMm = isLandscape ? base.widthMm : base.heightMm;
  const orientLabel = isLandscape ? "Landscape" : "Portrait";
  const dimText = `${Math.round(widthMm)} × ${Math.round(heightMm)} mm`;

  return {
    label: base.label,
    orientLabel,
    fullLabel: `${base.label} ${orientLabel}`,
    widthMm,
    heightMm,
    dimText,
    isLandscape,
  };
}

/**
 * Computes exact physical cell dimensions (in mm) for selected paper, orientation, preset, margin, gap, and aspect ratio.
 */
function computeLayoutGeometry(
  paperKey,
  orientation,
  presetKey,
  marginKey,
  gapKey,
  sampleRatio = DEFAULT_STRIP_RATIO,
  customHeightCm = CUSTOM_HEIGHT_LIMITS.defaultCm
) {
  const paper = getOrientedPaper(paperKey, orientation);
  const preset = LAYOUT_PRESETS[presetKey] || LAYOUT_PRESETS["4"];
  const margin = MARGIN_PRESETS[marginKey] || MARGIN_PRESETS.medium;
  const gap = GAP_PRESETS[gapKey] || GAP_PRESETS.medium;
  const innerW = paper.widthMm - 2 * margin.marginMm;
  const innerH = paper.heightMm - 2 * margin.marginMm;
  const safeRatio = sampleRatio > 0 ? sampleRatio : DEFAULT_STRIP_RATIO;

  // Maximum height that still fits both innerH and innerW (so strip never overflows paper width)
  const maxHeightMm = Math.min(innerH, innerW / safeRatio);

  let cols;
  let rows;
  let cellW;
  let cellH;

  if (preset.isCustomHeight) {
    const requestedMm = Math.max(
      CUSTOM_HEIGHT_LIMITS.minCm * 10,
      Math.min(maxHeightMm, customHeightCm * 10)
    );
    const stripWAtH = requestedMm * safeRatio;
    const maxCols = Math.floor((innerW + gap.gapMm) / (stripWAtH + gap.gapMm));
    const maxRows = Math.floor((innerH + gap.gapMm) / (requestedMm + gap.gapMm));
    cols = Math.max(1, Math.min(10, maxCols));
    rows = Math.max(1, Math.min(8, maxRows));
    cellW = Math.min(stripWAtH, (innerW - (cols - 1) * gap.gapMm) / cols);
    cellH = Math.min(requestedMm, (innerH - (rows - 1) * gap.gapMm) / rows);
  } else {
    const dims = paper.isLandscape ? preset.landscape : preset.portrait;
    cols = dims[0];
    rows = dims[1];
    cellW = (innerW - (cols - 1) * gap.gapMm) / cols;
    cellH = (innerH - (rows - 1) * gap.gapMm) / rows;
  }

  return {
    paper,
    cols,
    rows,
    perSheet: cols * rows,
    marginMm: margin.marginMm,
    gapMm: gap.gapMm,
    cellW,
    cellH,
    maxHeightMm,
  };
}

/**
 * Fits an image of given aspect ratio (w / h) inside a cell (cellW x cellH mm) without distortion.
 */
function fitStripInCell(ratio, cellW, cellH) {
  const safeRatio = ratio > 0 ? ratio : DEFAULT_STRIP_RATIO;
  const cellRatio = cellW / cellH;

  if (safeRatio > cellRatio) {
    const widthMm = cellW;
    const heightMm = cellW / safeRatio;
    return { widthMm, heightMm };
  }

  const heightMm = cellH;
  const widthMm = cellH * safeRatio;
  return { widthMm, heightMm };
}

function formatCm(mm) {
  return (mm / 10).toFixed(1);
}

function getReferenceRatio() {
  if (state.strips.length === 0) return DEFAULT_STRIP_RATIO;
  return state.strips[0].ratio;
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 800;
      const height = img.naturalHeight || 1600;
      resolve({
        id: nextStripId++,
        name: file.name,
        url,
        width,
        height,
        ratio: width / height,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Gagal membaca file: ${file.name}`));
    };
    img.src = url;
  });
}

async function handleFiles(fileList) {
  const validFiles = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
  if (validFiles.length === 0) return;

  const loaded = await Promise.allSettled(validFiles.map(readImageFile));
  loaded.forEach((result) => {
    if (result.status === "fulfilled") {
      state.strips.push(result.value);
    }
  });

  renderAll();
}

function duplicateStrip(id) {
  const idx = state.strips.findIndex((s) => s.id === id);
  if (idx === -1) return;
  const source = state.strips[idx];
  const copy = {
    ...source,
    id: nextStripId++,
  };
  state.strips.splice(idx + 1, 0, copy);
  renderAll();
}

function removeStrip(id) {
  const idx = state.strips.findIndex((s) => s.id === id);
  if (idx === -1) return;
  const [removed] = state.strips.splice(idx, 1);

  // Only revoke object URL if no other duplicated strip references it
  const stillUsed = state.strips.some((s) => s.url === removed.url);
  if (!stillUsed) {
    URL.revokeObjectURL(removed.url);
  }
  renderAll();
}

function fillCurrentSheet() {
  if (state.strips.length === 0) return;
  const geo = computeLayoutGeometry(
    state.paperKey,
    state.orientation,
    state.presetKey,
    state.marginKey,
    state.gapKey,
    getReferenceRatio(),
    state.customHeightCm
  );
  const remainder = state.strips.length % geo.perSheet;
  const needed = remainder === 0 ? geo.perSheet : geo.perSheet - remainder;
  const lastStrip = state.strips[state.strips.length - 1];

  for (let i = 0; i < needed; i++) {
    state.strips.push({
      ...lastStrip,
      id: nextStripId++,
    });
  }
  renderAll();
}

function clearAllStrips() {
  const uniqueUrls = new Set(state.strips.map((s) => s.url));
  uniqueUrls.forEach((url) => URL.revokeObjectURL(url));
  state.strips = [];
  renderAll();
}

function applyPaperCss(paper) {
  document.documentElement.style.setProperty("--paper-w", String(paper.widthMm));
  document.documentElement.style.setProperty("--paper-h", String(paper.heightMm));
  if (elements.dynamicPageStyle) {
    elements.dynamicPageStyle.textContent = `@page { size: ${paper.widthMm}mm ${paper.heightMm}mm; margin: 0; }`;
  }
}

function renderControls(geo) {
  const { paper } = geo;
  const margin = MARGIN_PRESETS[state.marginKey];
  const gap = GAP_PRESETS[state.gapKey];
  const gravityV = GRAVITY_V_PRESETS[state.gravityVKey];
  const gravityH = GRAVITY_H_PRESETS[state.gravityHKey];

  applyPaperCss(paper);

  elements.paperSubtitle.textContent = `${paper.fullLabel} (${paper.dimText})`;
  elements.paperDimMeta.textContent = paper.dimText;
  elements.marginDetail.textContent = `${margin.marginMm} mm`;
  elements.gapDetail.textContent = `${gap.gapMm} mm`;
  elements.gravityDetail.textContent = `${gravityV.label} · ${gravityH.label}`;
  if (elements.cutMarksToggle) {
    elements.cutMarksToggle.checked = state.showCutMarks;
  }
  elements.sheetSummaryLabel.textContent = `Total Strip / Lembar ${paper.label}`;
  elements.printBtnLabel.textContent = `Cetak Lembar ${paper.label}`;
  elements.printTipPaper.textContent = paper.fullLabel;

  // Update preset labels dynamically for Portrait vs Landscape
  ["4", "6", "8", "12"].forEach((key) => {
    const dims = paper.isLandscape ? LAYOUT_PRESETS[key].landscape : LAYOUT_PRESETS[key].portrait;
    if (elements.presetLabels[key]) {
      elements.presetLabels[key].textContent = `${key} Strip (${dims[0]}×${dims[1]})`;
    }
  });

  const maxCm = Math.floor((geo.maxHeightMm / 10) * 10) / 10;
  const isCustom = state.presetKey === "customHeight";
  elements.customHeightBtnTitle.textContent = `Tinggi Custom (${state.customHeightCm.toFixed(1)} cm)`;
  elements.customHeightPanel.classList.toggle("hidden", !isCustom);
  elements.customHeightMax.textContent = `Maks ${maxCm.toFixed(1)} cm · ${geo.cols}×${geo.rows} (${geo.perSheet}/lembar)`;
  elements.customHeightInput.max = String(maxCm.toFixed(1));
  if (document.activeElement !== elements.customHeightInput) {
    elements.customHeightInput.value = String(state.customHeightCm);
  }

  elements.paperButtons.forEach((btn) => {
    const selected = btn.dataset.paper === state.paperKey;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });

  elements.orientButtons.forEach((btn) => {
    const selected = btn.dataset.orientation === state.orientation;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });

  elements.presetButtons.forEach((btn) => {
    const selected = btn.dataset.preset === state.presetKey;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });

  elements.marginButtons.forEach((btn) => {
    const selected = btn.dataset.margin === state.marginKey;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });

  elements.gapButtons.forEach((btn) => {
    const selected = btn.dataset.gap === state.gapKey;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });

  elements.gravityVButtons.forEach((btn) => {
    const selected = btn.dataset.gravityV === state.gravityVKey;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });

  elements.gravityHButtons.forEach((btn) => {
    const selected = btn.dataset.gravityH === state.gravityHKey;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });

  const refRatio = getReferenceRatio();
  const sampleFit = fitStripInCell(refRatio, geo.cellW, geo.cellH);
  elements.actualSizeText.textContent = `${formatCm(sampleFit.widthMm)} × ${formatCm(sampleFit.heightMm)} cm`;

  const sheetCount = Math.max(1, Math.ceil(state.strips.length / geo.perSheet));
  elements.sheetSummaryText.textContent = `${state.strips.length} strip · ${sheetCount} lembar`;

  if (state.presetKey === "customHeight") {
    elements.ratioNotice.textContent =
      `Tinggi ${formatCm(sampleFit.heightMm)} cm → ukuran cetak ${formatCm(sampleFit.widthMm)} × ${formatCm(sampleFit.heightMm)} cm (${geo.cols}×${geo.rows} = ${geo.perSheet} strip/lembar ${paper.label}).`;
    elements.ratioNotice.classList.remove("hidden");
  } else if (state.strips.length === 0) {
    elements.ratioNotice.textContent =
      "Pratinjau ukuran memakai rasio 1:2 (template.jpeg) dan otomatis menyesuaikan file PNG yang di-upload.";
    elements.ratioNotice.classList.remove("hidden");
  } else {
    elements.ratioNotice.classList.add("hidden");
  }

  const hasStrips = state.strips.length > 0;
  elements.queueCount.textContent = String(state.strips.length);
  elements.fillSheetBtn.disabled = !hasStrips;
  elements.clearAllBtn.disabled = !hasStrips;
  elements.printBtn.disabled = !hasStrips;
}

function renderQueue() {
  elements.queueList.innerHTML = "";

  if (state.strips.length === 0) {
    const empty = document.createElement("li");
    empty.className = "queue-empty";
    empty.textContent = "Belum ada file strip yang ditambahkan.";
    elements.queueList.appendChild(empty);
    return;
  }

  state.strips.forEach((strip, idx) => {
    const li = document.createElement("li");
    li.className = "queue-item";

    const img = document.createElement("img");
    img.className = "queue-thumb";
    img.src = strip.url;
    img.alt = strip.name;

    const info = document.createElement("div");
    info.className = "queue-info";

    const name = document.createElement("span");
    name.className = "queue-name";
    name.textContent = `#${idx + 1} · ${strip.name}`;

    const meta = document.createElement("span");
    meta.className = "queue-meta";
    meta.textContent = `${strip.width}×${strip.height} px`;

    info.append(name, meta);

    const actions = document.createElement("div");
    actions.className = "queue-actions";

    const dupBtn = document.createElement("button");
    dupBtn.type = "button";
    dupBtn.className = "icon-btn";
    dupBtn.title = "Duplikat strip ini (+1)";
    dupBtn.textContent = "+1";
    dupBtn.addEventListener("click", () => duplicateStrip(strip.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "icon-btn is-remove";
    delBtn.title = "Hapus strip ini";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => removeStrip(strip.id));

    actions.append(dupBtn, delBtn);
    li.append(img, info, actions);
    elements.queueList.appendChild(li);
  });
}

function renderSheets(geo) {
  elements.sheetsContainer.innerHTML = "";
  const sheetCount = Math.max(1, Math.ceil(state.strips.length / geo.perSheet));
  const refRatio = getReferenceRatio();
  const emptyFit = fitStripInCell(refRatio, geo.cellW, geo.cellH);

  for (let sheetIdx = 0; sheetIdx < sheetCount; sheetIdx++) {
    const wrapper = document.createElement("div");
    wrapper.className = "sheet-wrapper";

    const label = document.createElement("div");
    label.className = "sheet-label";
    label.textContent = `LEMBAR ${sheetIdx + 1} / ${sheetCount} · ${geo.paper.fullLabel.toUpperCase()} (${geo.paper.dimText.toUpperCase()})`;

    const sheet = document.createElement("section");
    sheet.className = "a4-sheet";
    if (state.showCutMarks) sheet.classList.add("show-cut-marks");

    const gravityV = GRAVITY_V_PRESETS[state.gravityVKey] || GRAVITY_V_PRESETS.top;
    const gravityH = GRAVITY_H_PRESETS[state.gravityHKey] || GRAVITY_H_PRESETS.center;
    sheet.style.setProperty("--cols", String(geo.cols));
    sheet.style.setProperty("--rows", String(geo.rows));
    sheet.style.setProperty("--margin-mm", String(geo.marginMm));
    sheet.style.setProperty("--gap-mm", String(geo.gapMm));
    sheet.style.setProperty("--gravity-align", gravityV.cssAlign);
    sheet.style.setProperty("--gravity-justify", gravityH.cssJustify);

    const grid = document.createElement("div");
    grid.className = "a4-grid";

    const startIdx = sheetIdx * geo.perSheet;
    for (let slotOffset = 0; slotOffset < geo.perSheet; slotOffset++) {
      const strip = state.strips[startIdx + slotOffset];
      const slotEl = document.createElement("div");
      slotEl.className = "print-slot";

      if (strip) {
        const fit = fitStripInCell(strip.ratio, geo.cellW, geo.cellH);
        const frame = document.createElement("div");
        frame.className = "strip-frame";
        frame.style.setProperty("--strip-w-mm", fit.widthMm.toFixed(2));
        frame.style.setProperty("--strip-h-mm", fit.heightMm.toFixed(2));

        const img = document.createElement("img");
        img.src = strip.url;
        img.alt = strip.name;

        const toolbar = document.createElement("div");
        toolbar.className = "slot-toolbar";

        const dupBtn = document.createElement("button");
        dupBtn.type = "button";
        dupBtn.className = "slot-mini-btn";
        dupBtn.textContent = "+1";
        dupBtn.title = "Duplikat strip ini";
        dupBtn.addEventListener("click", () => duplicateStrip(strip.id));

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "slot-mini-btn is-remove";
        delBtn.textContent = "×";
        delBtn.title = "Hapus strip ini";
        delBtn.addEventListener("click", () => removeStrip(strip.id));

        toolbar.append(dupBtn, delBtn);
        frame.append(img, toolbar);
        slotEl.appendChild(frame);
      } else {
        const emptyBtn = document.createElement("button");
        emptyBtn.type = "button";
        emptyBtn.className = "slot-empty";
        emptyBtn.style.setProperty("--empty-w-mm", emptyFit.widthMm.toFixed(2));
        emptyBtn.style.setProperty("--empty-h-mm", emptyFit.heightMm.toFixed(2));
        emptyBtn.innerHTML = `+ Slot ${startIdx + slotOffset + 1}<span>${formatCm(emptyFit.widthMm)}×${formatCm(emptyFit.heightMm)} cm</span>`;
        emptyBtn.addEventListener("click", () => elements.fileInput.click());
        slotEl.appendChild(emptyBtn);
      }

      grid.appendChild(slotEl);
    }

    sheet.appendChild(grid);
    wrapper.append(label, sheet);
    elements.sheetsContainer.appendChild(wrapper);
  }
}

function saveSettings() {
  try {
    const payload = {
      paperKey: state.paperKey,
      orientation: state.orientation,
      presetKey: state.presetKey,
      customHeightCm: state.customHeightCm,
      marginKey: state.marginKey,
      gapKey: state.gapKey,
      gravityVKey: state.gravityVKey,
      gravityHKey: state.gravityHKey,
      showCutMarks: state.showCutMarks,
    };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

function clampCustomHeightCm(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return CUSTOM_HEIGHT_LIMITS.defaultCm;
  return Math.round(Math.max(CUSTOM_HEIGHT_LIMITS.minCm, Math.min(CUSTOM_HEIGHT_LIMITS.maxCm, num)) * 10) / 10;
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return;

    if (saved.paperKey && PAPER_SIZES[saved.paperKey]) state.paperKey = saved.paperKey;
    if (saved.orientation === "portrait" || saved.orientation === "landscape") {
      state.orientation = saved.orientation;
    }
    if (saved.presetKey === "exact15") {
      state.presetKey = "customHeight";
    } else if (saved.presetKey && LAYOUT_PRESETS[saved.presetKey]) {
      state.presetKey = saved.presetKey;
    }
    if (saved.customHeightCm !== undefined) {
      state.customHeightCm = clampCustomHeightCm(saved.customHeightCm);
    }
    if (saved.marginKey && MARGIN_PRESETS[saved.marginKey]) state.marginKey = saved.marginKey;
    if (saved.gapKey && GAP_PRESETS[saved.gapKey]) state.gapKey = saved.gapKey;
    if (saved.gravityVKey && GRAVITY_V_PRESETS[saved.gravityVKey]) {
      state.gravityVKey = saved.gravityVKey;
    }
    if (saved.gravityHKey && GRAVITY_H_PRESETS[saved.gravityHKey]) {
      state.gravityHKey = saved.gravityHKey;
    }
    if (typeof saved.showCutMarks === "boolean") {
      state.showCutMarks = saved.showCutMarks;
    }
  } catch {
    // Keep defaults if saved settings cannot be read
  }
}

function renderAll() {
  const geo = computeLayoutGeometry(
    state.paperKey,
    state.orientation,
    state.presetKey,
    state.marginKey,
    state.gapKey,
    getReferenceRatio(),
    state.customHeightCm
  );
  renderControls(geo);
  renderQueue();
  renderSheets(geo);
}

/* Event Listeners */
elements.dropzone.addEventListener("click", () => elements.fileInput.click());
elements.dropzone.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    elements.fileInput.click();
  }
});

elements.fileInput.addEventListener("change", (event) => {
  handleFiles(event.target.files);
  elements.fileInput.value = "";
});

// Support drag-and-drop onto dropzone or anywhere on the window
["dragenter", "dragover"].forEach((evtName) => {
  window.addEventListener(evtName, (event) => {
    event.preventDefault();
    elements.dropzone.classList.add("is-dragover");
  });
});

["dragleave", "drop"].forEach((evtName) => {
  window.addEventListener(evtName, (event) => {
    event.preventDefault();
    if (evtName === "drop" || event.target === document.documentElement) {
      elements.dropzone.classList.remove("is-dragover");
    }
  });
});

window.addEventListener("drop", (event) => {
  elements.dropzone.classList.remove("is-dragover");
  if (event.dataTransfer?.files?.length) {
    handleFiles(event.dataTransfer.files);
  }
});

elements.paperButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.paperKey = btn.dataset.paper;
    saveSettings();
    renderAll();
  });
});

elements.orientButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.orientation = btn.dataset.orientation;
    saveSettings();
    renderAll();
  });
});

elements.presetButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.presetKey = btn.dataset.preset;
    saveSettings();
    renderAll();
  });
});

function updateCustomHeight(nextCm) {
  const geo = computeLayoutGeometry(
    state.paperKey,
    state.orientation,
    "customHeight",
    state.marginKey,
    state.gapKey,
    getReferenceRatio(),
    state.customHeightCm
  );
  const maxAllowedCm = Math.floor((geo.maxHeightMm / 10) * 10) / 10;
  const clamped = Math.round(Math.max(CUSTOM_HEIGHT_LIMITS.minCm, Math.min(maxAllowedCm, nextCm)) * 10) / 10;
  state.presetKey = "customHeight";
  state.customHeightCm = clamped;
  saveSettings();
  renderAll();
}

elements.heightDecBtn.addEventListener("click", () => {
  updateCustomHeight(state.customHeightCm - CUSTOM_HEIGHT_LIMITS.stepCm);
});

elements.heightIncBtn.addEventListener("click", () => {
  updateCustomHeight(state.customHeightCm + CUSTOM_HEIGHT_LIMITS.stepCm);
});

elements.customHeightInput.addEventListener("input", () => {
  const val = parseFloat(elements.customHeightInput.value);
  if (!Number.isFinite(val) || val < CUSTOM_HEIGHT_LIMITS.minCm) return;
  updateCustomHeight(val);
});

elements.customHeightInput.addEventListener("change", () => {
  const val = parseFloat(elements.customHeightInput.value);
  updateCustomHeight(Number.isFinite(val) ? val : CUSTOM_HEIGHT_LIMITS.defaultCm);
});

elements.marginButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.marginKey = btn.dataset.margin;
    saveSettings();
    renderAll();
  });
});

elements.gapButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.gapKey = btn.dataset.gap;
    saveSettings();
    renderAll();
  });
});

elements.gravityVButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.gravityVKey = btn.dataset.gravityV;
    saveSettings();
    renderAll();
  });
});

elements.gravityHButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.gravityHKey = btn.dataset.gravityH;
    saveSettings();
    renderAll();
  });
});

elements.cutMarksToggle.addEventListener("change", () => {
  state.showCutMarks = elements.cutMarksToggle.checked;
  saveSettings();
  renderAll();
});

elements.fillSheetBtn.addEventListener("click", fillCurrentSheet);
elements.clearAllBtn.addEventListener("click", clearAllStrips);
elements.printBtn.addEventListener("click", () => window.print());

if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.warn("Service worker registration failed:", err);
    });
  });
}

loadSettings();
renderAll();
