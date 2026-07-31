const state = {
  modality: "image",
  datasets: {},
  videoRadar: [],
  models: new Map(),
  series: new Map(),
  testsets: new Map(),
  measurements: [],
  filtered: [],
  visible: [],
  cards: [],
  sortKey: "bpp",
  sortDirection: 1,
  points: [],
  plotBounds: null,
  selectionIds: null,
  brush: null,
};

const measurementNumericFields = new Set([
  "Tokens", "Tokens_Min", "Tokens_Max", "Tokens_Mean", "Codebook_Size", "Num_Codebooks",
  "Bits_Per_Token_Nominal", "bpp", "bppe", "rFID", "PSNR", "SSIM", "LPIPS", "FID",
  "CER", "WER", "CER_Chinese", "CER_Hindi", "CER_Japanese", "CER_Korean",
  "Encode_Latency_ms", "Decode_Latency_ms", "Peak_Memory_MB", "Encoder_GMACs",
  "Decoder_GMACs", "Codebook_Utilization",
]);

const videoMeasurementNumericFields = new Set([
  "Input_Frames", "Input_Width", "Input_Height", "Sample_FPS", "Temporal_Compression",
  "Spatial_Compression_H", "Spatial_Compression_W", "Total_Subsampling", "Codebook_Size",
  "Bits_Per_Token_Nominal", "Nominal_Bits_Per_Pixel", "rFVD", "PSNR", "SSIM", "LPIPS",
  "Encode_Decode_Time_ms_Per_Frame",
]);

const metricDirection = {
  rFID: "lower", rFVD: "lower", PSNR: "higher", SSIM: "higher", LPIPS: "lower", FID: "lower",
  CER: "lower", WER: "lower", bppe: "lower", Encode_Latency_ms: "lower",
  Decode_Latency_ms: "lower", Peak_Memory_MB: "lower", Decoder_GMACs: "lower",
  Codebook_Utilization: "higher",
};

const metricLabels = {
  rFID: "rFID ↓", rFVD: "rFVD ↓", PSNR: "PSNR ↑", SSIM: "SSIM ↑", LPIPS: "LPIPS ↓", FID: "FID ↓",
  CER: "CER ↓", WER: "WER ↓", bppe: "bppe ↓", Encode_Latency_ms: "Encode latency ↓",
  Decode_Latency_ms: "Decode latency ↓", Peak_Memory_MB: "Peak memory ↓",
  Decoder_GMACs: "Decoder GMACs ↓", Codebook_Utilization: "Codebook utilization ↑",
};

const controls = {};

document.addEventListener("DOMContentLoaded", async () => {
  for (const id of [
    "search", "metric", "testset-filter", "layout-filter", "year-min", "year-max",
    "params-max", "complexity-filter", "verified-only", "log-scale", "reset-filters",
    "download-filtered", "clear-selection", "rd-chart", "brush-selection", "tooltip", "chart-empty", "data-table",
    "image-tab", "video-tab",
  ]) controls[id] = document.getElementById(id);

  try {
    const responses = await Promise.all([
      "models.csv", "series.csv", "measurements.csv", "testsets.csv",
      "video-models.csv", "video-series.csv", "video-measurements.csv", "video-testsets.csv",
      "video-recent-works.csv",
    ].map((path) => fetch(path)));
    if (responses.some((response) => !response.ok)) throw new Error("Data-layer request failed");
    const texts = await Promise.all(responses.map((response) => response.text()));
    const imageModels = parseCSV(texts[0]).map(normalizeModel);
    const imageSeries = parseCSV(texts[1]).map(normalizeSeries);
    const imageTestsets = parseCSV(texts[3]).map(normalizeTestset);
    const videoModels = parseCSV(texts[4]).map(normalizeVideoModel);
    const videoSeries = parseCSV(texts[5]).map(normalizeSeries);
    const videoTestsets = parseCSV(texts[7]).map(normalizeVideoTestset);
    state.datasets = {
      image: buildDataset(imageModels, imageSeries, imageTestsets, parseCSV(texts[2]).map(normalizeMeasurement)),
      video: buildDataset(videoModels, videoSeries, videoTestsets, parseCSV(texts[6]).map(normalizeVideoMeasurement)),
    };
    state.videoRadar = parseCSV(texts[8]);

    bindEvents();
    bindCardEvents();
    activateModality("image");
  } catch (error) {
    document.getElementById("chart-summary").textContent =
      "Could not load the image and video data layers. Serve the repository over HTTP.";
    console.error(error);
  }
});

function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i], next = text[i + 1];
    if (char === '"' && quoted && next === '"') { field += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(field); field = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(field); field = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
    } else field += char;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift().map((header) => header.trim());
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, (values[index] || "").trim()])));
}

function normalizeModel(row) {
  return {
    ...row,
    Year: row.Year === "" ? null : Number(row.Year),
    Params_M: row.Params_M === "" ? null : Number(row.Params_M),
  };
}

function normalizeVideoModel(row) {
  const numeric = ["Year", "Params_M", "Temporal_Compression", "Spatial_Compression_H", "Spatial_Compression_W", "Latent_Channels", "Codebook_Size"];
  const normalized = { ...row };
  for (const key of numeric) normalized[key] = row[key] === "" ? null : Number(row[key]);
  normalized.Causal = String(row.Causal).toLowerCase() === "true";
  return normalized;
}

function normalizeTestset(row) {
  return {
    ...row,
    Input_Width: row.Input_Width === "" ? null : Number(row.Input_Width),
    Input_Height: row.Input_Height === "" ? null : Number(row.Input_Height),
  };
}

function normalizeVideoTestset(row) {
  const normalized = { ...row };
  for (const key of ["Input_Frames", "Input_Width", "Input_Height", "Sample_FPS"])
    normalized[key] = row[key] === "" ? null : Number(row[key]);
  return normalized;
}

function normalizeSeries(row) {
  return { ...row, Hidden: String(row.Hidden || "").toLowerCase() === "true" };
}

function normalizeMeasurement(row) {
  const normalized = { ...row };
  for (const key of measurementNumericFields) normalized[key] = row[key] === "" ? null : Number(row[key]);
  normalized.Testset_Verified = row.Testset_Verified.toLowerCase() === "true";
  normalized.Hidden = String(row.Hidden || "").toLowerCase() === "true";
  return normalized;
}

function normalizeVideoMeasurement(row) {
  const normalized = { ...row };
  for (const key of videoMeasurementNumericFields) normalized[key] = row[key] === "" ? null : Number(row[key]);
  normalized.Testset_Verified = String(row.Testset_Verified).toLowerCase() === "true";
  normalized.Hidden = String(row.Hidden).toLowerCase() === "true";
  normalized.bpp = normalized.Nominal_Bits_Per_Pixel;
  return normalized;
}

function buildDataset(models, series, testsets, measurements) {
  const modelMap = new Map(models.map((row) => [row.Model_ID, row]));
  const seriesMap = new Map(series.map((row) => [row.Series_ID, row]));
  const testsetMap = new Map(testsets.map((row) => [row.Testset, row]));
  return {
    models: modelMap,
    series: seriesMap,
    testsets: testsetMap,
    measurements: measurements.map((measurement) => joinMeasurement(measurement, modelMap, seriesMap)),
  };
}

function joinMeasurement(measurement, modelMap = state.models, seriesMap = state.series) {
  const model = modelMap.get(measurement.Model_ID) || {};
  const series = seriesMap.get(measurement.Series_ID) || {};
  const layoutDetail = model.Token_Layout || "";
  return {
    ...measurement,
    Model: model.Model || measurement.Model_ID,
    Family: model.Family || "",
    Series: series.Series || measurement.Series_ID || "",
    Year: model.Year ?? null,
    Params_M: model.Params_M ?? null,
    Token_Layout: layoutCategoryLabel(layoutDetail),
    Token_Layout_Detail: layoutDetail,
    Quantizer_Type: model.Quantizer_Type || "",
    Representation_Class: model.Representation_Class || "",
    Causal: model.Causal ?? null,
  };
}

function activateModality(modality) {
  state.modality = modality;
  const dataset = state.datasets[modality];
  state.models = dataset.models;
  state.series = dataset.series;
  state.testsets = dataset.testsets;
  state.measurements = dataset.measurements;
  state.selectionIds = null;
  state.brush = null;
  state.sortKey = "bpp";
  state.sortDirection = 1;
  controls.search.value = "";
  controls["layout-filter"].value = "all";
  controls["params-max"].value = "Infinity";
  controls["complexity-filter"].value = "all";
  controls["verified-only"].checked = false;
  controls["log-scale"].checked = true;
  configureModalityUI();
  initializeFilters();
  initializeModelCards();
  renderVideoRadar();
  update();
}

function initializeFilters() {
  const years = [...state.models.values()].map((row) => row.Year).filter(Number.isFinite);
  controls["year-min"].value = Math.min(...years);
  controls["year-max"].value = Math.max(...years);
  document.getElementById("family-count").textContent = new Set(
    [...state.models.values()].map((row) => row.Family).filter(Boolean),
  ).size;
  document.getElementById("point-count").textContent = state.measurements.filter((row) => !row.Hidden).length;
  document.getElementById("testset-count").textContent = new Set(
    state.measurements.map((row) => row.Testset).filter(Boolean),
  ).size;
  const testsetSelect = controls["testset-filter"];
  testsetSelect.innerHTML = '<option value="all">All testsets</option>';
  [...new Set(state.measurements.map((row) => row.Testset).filter(Boolean))]
    .sort(compareTestsets)
    .forEach((testset) => {
      const option = document.createElement("option");
      option.value = testset;
      option.textContent = testset;
      testsetSelect.append(option);
    });
  if ([...testsetSelect.options].some((option) => option.value === "ImageNet-256")) {
    testsetSelect.value = "ImageNet-256";
  } else if ([...testsetSelect.options].some((option) => option.value === "MCL-JCV-256")) {
    testsetSelect.value = "MCL-JCV-256";
  }
}

function configureModalityUI() {
  const video = state.modality === "video";
  controls["image-tab"].classList.toggle("active", !video);
  controls["video-tab"].classList.toggle("active", video);
  controls["image-tab"].setAttribute("aria-pressed", String(!video));
  controls["video-tab"].setAttribute("aria-pressed", String(video));
  document.getElementById("explorer-title").textContent = video ? "Video tokenizers" : "Image tokenizers";
  document.getElementById("image-formula").hidden = video;
  document.getElementById("video-formula").hidden = !video;
  controls.metric.innerHTML = video
    ? '<option value="rFVD">rFVD ↓</option><option value="PSNR">PSNR ↑</option><option value="SSIM">SSIM ↑</option><option value="LPIPS">LPIPS ↓</option>'
    : '<option value="rFID">rFID ↓</option><option value="PSNR">PSNR ↑</option><option value="SSIM">SSIM ↑</option><option value="LPIPS">LPIPS ↓</option><option value="FID">FID ↓</option><option value="CER">CER ↓</option><option value="WER">WER ↓</option><option value="bppe">Entropy-coded bppe ↓</option><option value="Encode_Latency_ms">Encode latency ↓</option><option value="Decode_Latency_ms">Decode latency ↓</option><option value="Peak_Memory_MB">Peak memory ↓</option><option value="Decoder_GMACs">Decoder GMACs ↓</option><option value="Codebook_Utilization">Codebook utilization ↑</option>';
  document.getElementById("complexity-filter-wrap").hidden = video;
  document.getElementById("complexity-data-wrap").hidden = video;
  document.getElementById("log-scale-label").textContent = "Log bpp";
  document.querySelector(".filter-note").textContent = video
    ? "Compare reconstruction metrics only within one testset and source protocol. rFVD implementations and clip sampling differ across papers."
    : "Paper-reported results are shown for reference, but evaluation protocols may differ across papers.";
  document.getElementById("legend-1d").hidden = video;
  document.getElementById("legend-2d").hidden = video;
  document.getElementById("legend-multi").hidden = video;
  document.getElementById("legend-3d").hidden = !video;
  document.getElementById("budget-column").textContent = video ? "Compression" : "Tokens";
  document.getElementById("budget-column").dataset.sort = video ? "Total_Subsampling" : "Tokens";
  document.getElementById("rate-column").textContent = "bpp";
  const primary = document.getElementById("primary-metric-column");
  primary.textContent = video ? "rFVD ↓" : "rFID ↓";
  primary.dataset.sort = video ? "rFVD" : "rFID";
  document.querySelector(".table-heading p").textContent = video
    ? "Video bpp is total nominal token bits / (T × H × W). Causal rates retain the uncompressed first temporal step; blank values are intentional for continuous or underspecified tokenizers."
    : "Family groups methods; Series defines curve membership; Model and Operating point identify each result.";
  document.getElementById("card-search").placeholder = video ? "e.g. Cosmos, FSQ, causal" : "e.g. TiTok, FSQ, multi-scale";
}

function bindEvents() {
  for (const id of [
    "search", "metric", "testset-filter", "layout-filter", "year-min", "year-max",
    "params-max", "complexity-filter", "verified-only", "log-scale",
  ]) controls[id].addEventListener("input", () => {
    clearBrushSelection(false);
    update();
  });
  controls["image-tab"].addEventListener("click", () => activateModality("image"));
  controls["video-tab"].addEventListener("click", () => activateModality("video"));
  controls["reset-filters"].addEventListener("click", resetFilters);
  controls["clear-selection"].addEventListener("click", () => clearBrushSelection(true));
  controls["download-filtered"].addEventListener("click", downloadFilteredCSV);
  document.querySelectorAll("th button[data-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.sort;
      state.sortDirection = state.sortKey === key ? -state.sortDirection : 1;
      state.sortKey = key;
      renderTable();
    });
  });
  window.addEventListener("resize", debounce(drawChart, 120));
  controls["rd-chart"].addEventListener("mousemove", showTooltip);
  controls["rd-chart"].addEventListener("mouseleave", () => { controls.tooltip.hidden = true; });
  controls["rd-chart"].addEventListener("pointerdown", beginBrushSelection);
  controls["rd-chart"].addEventListener("pointermove", moveBrushSelection);
  controls["rd-chart"].addEventListener("pointerup", finishBrushSelection);
  controls["rd-chart"].addEventListener("pointercancel", cancelBrushSelection);
  document.addEventListener("click", (event) => {
    const link = event.target.closest(".family-card-link");
    if (!link) return;
    event.preventDefault();
    navigateToFamilyCard(link.dataset.family);
  });
}

function filteredRows() {
  const query = controls.search.value.trim().toLowerCase();
  const minYear = Number(controls["year-min"].value) || -Infinity;
  const maxYear = Number(controls["year-max"].value) || Infinity;
  const maxParams = Number(controls["params-max"].value);
  const layout = controls["layout-filter"].value;
  const complexity = controls["complexity-filter"].value;
  const testset = controls["testset-filter"].value;

  return state.measurements.filter((row) => {
    if (row.Hidden) return false;
    if (query && !`${row.Family} ${row.Series} ${row.Model} ${row.Operating_Point}`.toLowerCase().includes(query)) return false;
    if (testset !== "all" && row.Testset !== testset) return false;
    if (layout !== "all" && layoutCategory(row.Token_Layout) !== layout) return false;
    if (row.Year !== null && (row.Year < minYear || row.Year > maxYear)) return false;
    if (Number.isFinite(maxParams) && row.Params_M !== null && row.Params_M > maxParams) return false;
    if (state.modality === "image" && complexity === "reported" && row.Decoder_GMACs === null) return false;
    if (state.modality === "image" && complexity === "missing" && row.Decoder_GMACs !== null) return false;
    if (controls["verified-only"].checked && !row.Testset_Verified) return false;
    return true;
  });
}

function update() {
  state.filtered = filteredRows();
  state.visible = state.selectionIds
    ? state.filtered.filter((row) => state.selectionIds.has(row.Measurement_ID))
    : state.filtered;
  controls["clear-selection"].hidden = state.selectionIds === null;
  if (state.selectionIds !== null) controls["clear-selection"].textContent = `Clear selection (${state.visible.length})`;
  drawChart();
  renderTable();
}

function clearBrushSelection(render = true) {
  state.selectionIds = null;
  state.brush = null;
  controls["brush-selection"].hidden = true;
  controls.tooltip.hidden = true;
  if (render) update();
}

function resetFilters() {
  controls.search.value = "";
  controls.metric.value = state.modality === "video" ? "rFVD" : "rFID";
  controls["testset-filter"].value = state.modality === "video" ? "MCL-JCV-256" : "ImageNet-256";
  controls["layout-filter"].value = "all";
  controls["params-max"].value = "Infinity";
  controls["complexity-filter"].value = "all";
  controls["verified-only"].checked = false;
  controls["log-scale"].checked = true;
  const years = [...state.models.values()].map((row) => row.Year).filter(Number.isFinite);
  controls["year-min"].value = Math.min(...years);
  controls["year-max"].value = Math.max(...years);
  state.sortKey = "bpp";
  state.sortDirection = 1;
  clearBrushSelection(false);
  update();
}

function drawChart() {
  const canvas = controls["rd-chart"];
  const metric = controls.metric.value;
  const rows = state.visible.filter((row) => Number.isFinite(row.bpp) && row.bpp > 0 && Number.isFinite(row[metric]));
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const width = rect.width, height = rect.height;
  ctx.clearRect(0, 0, width, height);
  controls["chart-empty"].hidden = rows.length > 0;
  const rateLabel = "bpp";
  document.getElementById("chart-title").textContent = `${rateLabel} vs ${metricLabels[metric].replace(/[↑↓]/g, "").trim()}`;
  const selectionSummary = state.selectionIds === null ? "" : ` · ${state.visible.length} box-selected from ${state.filtered.length}`;
  document.getElementById("chart-summary").textContent = rows.length
    ? `${rows.length} rate-ready points${selectionSummary} · ${metricDirection[metric]} is better`
    : `${state.visible.length} measurements selected, but none contain both ${rateLabel} and ${metric}`;
  state.points = [];
  state.plotBounds = null;
  if (!rows.length) return;

  const margin = { top: 24, right: 28, bottom: 58, left: 68 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  state.plotBounds = { left: margin.left, top: margin.top, right: margin.left + plotWidth, bottom: margin.top + plotHeight };
  const isLog = controls["log-scale"].checked;
  const xValues = rows.map((row) => isLog ? Math.log10(row.bpp) : row.bpp);
  const yValues = rows.map((row) => row[metric]);
  const xExtent = paddedExtent(xValues, 0.08);
  const yExtent = paddedExtent(yValues, 0.12);
  const xAt = (value) => margin.left + ((value - xExtent[0]) / (xExtent[1] - xExtent[0])) * plotWidth;
  const yAt = (value) => margin.top + (1 - (value - yExtent[0]) / (yExtent[1] - yExtent[0])) * plotHeight;

  ctx.strokeStyle = "#d9d5ca";
  ctx.fillStyle = "#74736b";
  ctx.lineWidth = 1;
  ctx.font = "11px Inter, system-ui, sans-serif";
  for (let i = 0; i <= 5; i += 1) {
    const ratio = i / 5;
    const x = margin.left + ratio * plotWidth;
    const y = margin.top + ratio * plotHeight;
    ctx.beginPath(); ctx.moveTo(x, margin.top); ctx.lineTo(x, margin.top + plotHeight); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(margin.left, y); ctx.lineTo(margin.left + plotWidth, y); ctx.stroke();
    const xRaw = xExtent[0] + ratio * (xExtent[1] - xExtent[0]);
    const yRaw = yExtent[1] - ratio * (yExtent[1] - yExtent[0]);
    ctx.textAlign = "center"; ctx.fillText(formatTick(isLog ? 10 ** xRaw : xRaw), x, height - 31);
    ctx.textAlign = "right"; ctx.fillText(formatTick(yRaw), margin.left - 10, y + 4);
  }
  ctx.fillStyle = "#4f4f48"; ctx.textAlign = "center"; ctx.font = "12px Inter, system-ui, sans-serif";
  const axisLabel = state.modality === "video" ? "Nominal bits / pixel / frame" : "Nominal bpp";
  ctx.fillText(isLog ? `${axisLabel} (log scale)` : axisLabel, margin.left + plotWidth / 2, height - 6);
  ctx.save(); ctx.translate(15, margin.top + plotHeight / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(metric, 0, 0); ctx.restore();

  const grouped = groupBy(rows.filter((row) => row.Series_ID), (row) => `${row.Series_ID}|${row.Testset}|${row.Evidence_Status}`);
  for (const seriesRows of grouped.values()) {
    const sorted = [...seriesRows].sort((a, b) => a.bpp - b.bpp);
    if (sorted.length > 1) {
      ctx.beginPath();
      sorted.forEach((row, index) => {
        const x = xAt(isLog ? Math.log10(row.bpp) : row.bpp), y = yAt(row[metric]);
        index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.strokeStyle = "rgba(23,23,19,.23)"; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }

  rows.forEach((row) => {
    const x = xAt(isLog ? Math.log10(row.bpp) : row.bpp), y = yAt(row[metric]);
    const radius = row.Params_M ? Math.min(11, 4.5 + Math.sqrt(row.Params_M) / 9) : 5.5;
    drawEvidenceMarker(ctx, x, y, radius, row.Evidence_Status, layoutColor(row.Token_Layout));
    state.points.push({ x, y, radius: radius + 7, row, metric });
  });
}

function canvasPoint(event) {
  const rect = controls["rd-chart"].getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function clampToPlot(point) {
  const bounds = state.plotBounds;
  return {
    x: Math.max(bounds.left, Math.min(bounds.right, point.x)),
    y: Math.max(bounds.top, Math.min(bounds.bottom, point.y)),
  };
}

function beginBrushSelection(event) {
  if (event.button !== 0 || !state.plotBounds || !state.points.length) return;
  const point = canvasPoint(event);
  const bounds = state.plotBounds;
  if (point.x < bounds.left || point.x > bounds.right || point.y < bounds.top || point.y > bounds.bottom) return;
  controls.tooltip.hidden = true;
  state.brush = { pointerId: event.pointerId, start: point, current: point };
  controls["rd-chart"].setPointerCapture?.(event.pointerId);
  updateBrushBox();
  event.preventDefault();
}

function moveBrushSelection(event) {
  if (!state.brush || event.pointerId !== state.brush.pointerId) return;
  state.brush.current = clampToPlot(canvasPoint(event));
  updateBrushBox();
  event.preventDefault();
}

function finishBrushSelection(event) {
  if (!state.brush || event.pointerId !== state.brush.pointerId) return;
  state.brush.current = clampToPlot(canvasPoint(event));
  const { start, current } = state.brush;
  const left = Math.min(start.x, current.x), right = Math.max(start.x, current.x);
  const top = Math.min(start.y, current.y), bottom = Math.max(start.y, current.y);
  state.brush = null;
  controls["brush-selection"].hidden = true;
  if (right - left < 5 || bottom - top < 5) {
    const point = state.points.find((candidate) =>
      Math.hypot(candidate.x - current.x, candidate.y - current.y) <= candidate.radius,
    );
    if (point) navigateToFamilyCard(point.row.Family);
    return;
  }
  state.selectionIds = new Set(state.points
    .filter((point) => point.x >= left && point.x <= right && point.y >= top && point.y <= bottom)
    .map((point) => point.row.Measurement_ID));
  update();
  event.preventDefault();
}

function cancelBrushSelection() {
  state.brush = null;
  controls["brush-selection"].hidden = true;
}

function updateBrushBox() {
  const { start, current } = state.brush;
  const box = controls["brush-selection"];
  box.style.left = `${Math.min(start.x, current.x)}px`;
  box.style.top = `${Math.min(start.y, current.y)}px`;
  box.style.width = `${Math.abs(current.x - start.x)}px`;
  box.style.height = `${Math.abs(current.y - start.y)}px`;
  box.hidden = false;
}

function drawEvidenceMarker(ctx, x, y, radius, evidence, color) {
  ctx.beginPath();
  if (evidence === "reproduced-by-us") {
    ctx.rect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = "#171713"; ctx.lineWidth = 2; ctx.stroke();
  } else {
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.2; ctx.stroke();
  }
}

function showTooltip(event) {
  if (state.brush) { controls.tooltip.hidden = true; return; }
  const canvasRect = controls["rd-chart"].getBoundingClientRect();
  const x = event.clientX - canvasRect.left, y = event.clientY - canvasRect.top;
  const point = state.points.find((candidate) => Math.hypot(candidate.x - x, candidate.y - y) <= candidate.radius);
  controls["rd-chart"].style.cursor = point ? "pointer" : "crosshair";
  if (!point) { controls.tooltip.hidden = true; return; }
  const { row, metric } = point;
  const rateLabel = "bpp";
  controls.tooltip.innerHTML = `<strong>${escapeHTML(row.Model)}</strong><span class="tooltip-family">${escapeHTML(row.Family || "Unassigned")} · ${escapeHTML(row.Series || "No series")} · click for card</span>${row.bpp.toFixed(6)} ${rateLabel} · ${escapeHTML(metricLabels[metric])} ${formatMetric(row[metric], metric)}<br>${escapeHTML(row.Operating_Point)} · ${escapeHTML(row.Testset)}`;
  controls.tooltip.style.left = `${Math.min(x + 14, canvasRect.width - 285)}px`;
  controls.tooltip.style.top = `${Math.max(8, y - 88)}px`;
  controls.tooltip.hidden = false;
}

function renderTable() {
  const rows = [...state.visible].sort((a, b) =>
    compare(a[state.sortKey], b[state.sortKey]) * state.sortDirection,
  );

  const html = [];
  for (const row of rows) {
    const seriesLabel = row.Series && row.Series !== row.Family
      ? `<span class="family-series" title="Curve series">${escapeHTML(row.Series)}</span>`
      : "";
    html.push(`
      <tr>
        <td>${row.Family ? `<a class="family-card-link" data-family="${escapeHTML(row.Family)}" href="#${familyCardId(row.Family)}">${escapeHTML(row.Family)}</a>${seriesLabel}` : "—"}</td>
        <td><strong>${escapeHTML(row.Model)}</strong></td>
        <td>${row.Year === null ? "—" : String(Math.trunc(row.Year))}</td>
        <td>${escapeHTML(row.Testset) || "—"}</td>
        <td>${escapeHTML(row.Token_Layout) || "—"}</td>
        <td>${state.modality === "video" ? formatVideoCompression(row) : formatTokenCount(row)}</td>
        <td>${row.Params_M === null ? "—" : `${formatValue(row.Params_M)}M`}</td>
        <td title="${escapeHTML(row.Rate_Derivation || "Rate source not recorded")}">${formatFixed(row.bpp, 6)}</td>
        <td>${formatMetric(state.modality === "video" ? row.rFVD : row.rFID, state.modality === "video" ? "rFVD" : "rFID")}</td>
        <td>${formatMetric(row.PSNR, "PSNR")}</td>
        <td>${formatMetric(row.SSIM, "SSIM")}</td>
        <td>${formatMetric(row.LPIPS, "LPIPS")}</td>
      </tr>`);
  }
  controls["data-table"].innerHTML = html.join("");
}

function compareTestsets(a, b) {
  const [, datasetA = a, resolutionA = "Native"] = a.match(/^(.*)-(\d+|Native)$/) || [];
  const [, datasetB = b, resolutionB = "Native"] = b.match(/^(.*)-(\d+|Native)$/) || [];
  const datasetOrder = datasetA.localeCompare(datasetB);
  if (datasetOrder) return datasetOrder;
  const numericA = Number(resolutionA), numericB = Number(resolutionB);
  if (Number.isFinite(numericA) && Number.isFinite(numericB)) return numericA - numericB;
  return resolutionA.localeCompare(resolutionB);
}

function downloadFilteredCSV() {
  const measurementKeys = Object.keys(state.measurements[0]).filter((key) => ![
    "Model", "Family", "Series", "Year", "Params_M", "Token_Layout", "Token_Layout_Detail", "Quantizer_Type", "Representation_Class",
  ].includes(key));
  const headers = ["Family", "Series", "Model", "Year", "Params_M", "Token_Layout", ...measurementKeys];
  const csv = [headers.join(","), ...state.visible.map((row) => headers.map((key) => csvEscape(row[key])).join(","))].join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = `visual-tokenizer-rd-index-${state.modality}-filtered-measurements.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function initializeModelCards() {
  const grouped = groupBy([...state.models.values()].filter((model) => model.Family), (model) => model.Family);
  state.cards = [...grouped.entries()].map(([family, models]) => {
    const modelIds = new Set(models.map((model) => model.Model_ID));
    const familyMeasurements = state.measurements.filter((row) => modelIds.has(row.Model_ID));
    const measurements = familyMeasurements.filter((row) => !row.Hidden);
    const visibleModels = models.filter((model) => {
      const rows = familyMeasurements.filter((row) => row.Model_ID === model.Model_ID);
      return rows.length === 0 || rows.some((row) => !row.Hidden);
    });
    const years = unique(visibleModels.map((model) => model.Year).filter(Number.isFinite)).sort((a, b) => b - a);
    const layouts = unique(visibleModels.map((model) => layoutCategory(model.Token_Layout)));
    const layoutLabels = unique(visibleModels.map((model) => layoutCategoryLabel(model.Token_Layout)));
    const quantizers = unique(visibleModels.map((model) => model.Quantizer_Type).filter(Boolean));
    const paperURLs = unique(visibleModels.map((model) => model.Paper_URL).filter(Boolean));
    const codeURLs = unique(visibleModels.map((model) => model.Code_URL).filter(Boolean));
    const licenses = unique(visibleModels.map((model) => model.License).filter(Boolean));
    const notes = visibleModels.map((model) => model.Notes).filter(Boolean).sort((a, b) => b.length - a.length)[0] || "Long-form model card pending.";
    return {
      family, models: visibleModels, measurements, years, layouts, layoutLabels, quantizers,
      paperURL: paperURLs[0] || "", codeURL: codeURLs[0] || "", licenses, notes,
      testsets: unique(measurements.map((row) => row.Testset).filter(Boolean)),
      seriesNames: unique(measurements.map((row) => row.Series).filter(Boolean)),
      hidden: visibleModels.length === 0,
    };
  }).filter((card) => !card.hidden);

  const yearSelect = document.getElementById("card-year");
  yearSelect.innerHTML = '<option value="all">All years</option>';
  unique(state.cards.flatMap((card) => card.years)).sort((a, b) => b - a).forEach((year) => {
    yearSelect.insertAdjacentHTML("beforeend", `<option value="${year}">${year}</option>`);
  });
  const quantizerSelect = document.getElementById("card-quantizer");
  quantizerSelect.innerHTML = '<option value="all">All quantizers</option>';
  unique(state.cards.flatMap((card) => card.quantizers)).sort().forEach((quantizer) => {
    quantizerSelect.insertAdjacentHTML("beforeend", `<option value="${escapeHTML(quantizer)}">${escapeHTML(quantizer)}</option>`);
  });
  resetCardFilters(false);
  renderModelCards();
  const initialCard = state.cards.find((card) => familyCardId(card.family) === location.hash.slice(1));
  if (initialCard) requestAnimationFrame(() => navigateToFamilyCard(initialCard.family));
}

function bindCardEvents() {
  for (const id of ["card-search", "card-year", "card-layout", "card-quantizer"])
    document.getElementById(id).addEventListener("input", renderModelCards);
  document.getElementById("reset-card-filters").addEventListener("click", () => resetCardFilters(true));
}

function renderModelCards() {
  const query = document.getElementById("card-search").value.trim().toLowerCase();
  const year = document.getElementById("card-year").value;
  const layout = document.getElementById("card-layout").value;
  const quantizer = document.getElementById("card-quantizer").value;
  const cards = state.cards
    .filter((card) => !query || [
      card.family, card.notes, ...card.seriesNames, ...card.quantizers, ...card.layoutLabels,
      ...card.models.flatMap((model) => [model.Model, model.Variant]),
    ].join(" ").toLowerCase().includes(query))
    .filter((card) => year === "all" || card.years.includes(Number(year)))
    .filter((card) => layout === "all" || card.layouts.includes(layout))
    .filter((card) => quantizer === "all" || card.quantizers.includes(quantizer))
    .sort((a, b) => (b.years[0] || 0) - (a.years[0] || 0) || a.family.localeCompare(b.family));

  document.getElementById("card-summary").textContent = `${cards.length} of ${state.cards.length} model families`;
  document.getElementById("model-card-grid").innerHTML = cards.length ? cards.map((card) => {
    const variants = unique(card.models.map((model) => model.Model)).join(" · ");
    const meta = [card.layoutLabels.join(" + "), card.quantizers.join(" + ")].filter(Boolean).join(" · ");
    const links = [
      card.paperURL ? `<a class="work-link" href="${escapeHTML(card.paperURL)}" target="_blank" rel="noreferrer">Paper ↗</a>` : "",
      card.codeURL ? `<a class="work-link secondary" href="${escapeHTML(card.codeURL)}" target="_blank" rel="noreferrer">Code ↗</a>` : "",
    ].filter(Boolean).join("");
    return `
      <article class="work-card model-card" id="${familyCardId(card.family)}" tabindex="-1">
        <div class="work-meta">
          <span class="work-year">${card.years.join(" / ") || "Year unknown"}</span>
          ${card.layoutLabels.map((value) => `<span class="work-theme">${escapeHTML(value)}</span>`).join("")}
          ${card.licenses.map((value) => `<span class="work-status">${escapeHTML(value)}</span>`).join("")}
        </div>
        <h3>${escapeHTML(card.family)}</h3>
        <p class="work-venue">${escapeHTML(meta || "Quantizer details pending")}</p>
        <p class="card-variants"><strong>Series</strong>${escapeHTML(card.seriesNames.join(" · ") || "No visible RD series")}</p>
        <p class="card-variants"><strong>Models</strong>${escapeHTML(variants)}</p>
        <p class="work-contribution">${escapeHTML(card.notes)}</p>
        <dl class="card-stats">
          <div><dt>Models</dt><dd>${card.models.length}</dd></div>
          <div><dt>Series</dt><dd>${card.seriesNames.length}</dd></div>
          <div><dt>${state.modality === "video" ? "Results" : "RD points"}</dt><dd>${card.measurements.length}</dd></div>
          <div><dt>Testsets</dt><dd>${card.testsets.length}</dd></div>
        </dl>
        <div class="card-links">${links || '<span class="source-pending">Source links pending</span>'}</div>
      </article>`;
  }).join("") : '<p class="recent-empty">No model cards match these filters.</p>';
}

function resetCardFilters(render = true) {
  document.getElementById("card-search").value = "";
  document.getElementById("card-year").value = "all";
  document.getElementById("card-layout").value = "all";
  document.getElementById("card-quantizer").value = "all";
  if (render) renderModelCards();
}

function navigateToFamilyCard(family) {
  if (!family) return;
  resetCardFilters(true);
  const id = familyCardId(family);
  history.replaceState(null, "", `#${id}`);
  const card = document.getElementById(id);
  if (!card) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
  card.focus({ preventScroll: true });
  card.classList.remove("card-target");
  requestAnimationFrame(() => card.classList.add("card-target"));
  window.setTimeout(() => card.classList.remove("card-target"), 1800);
}

function familyCardId(family) {
  return `card-${String(family || "unassigned").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`;
}

function renderVideoRadar() {
  const section = document.getElementById("video-radar");
  section.hidden = state.modality !== "video";
  if (section.hidden) return;
  document.getElementById("video-radar-grid").innerHTML = state.videoRadar
    .sort((a, b) => Number(b.Year) - Number(a.Year) || a.Model.localeCompare(b.Model))
    .map((work) => `
      <article class="radar-card">
        <div class="work-meta">
          <span class="work-year">${escapeHTML(work.Year)}</span>
          <span class="work-status ${work.Status === "Preprint" ? "preprint" : ""}">${escapeHTML(work.Status)}</span>
        </div>
        <h4>${escapeHTML(work.Model)}</h4>
        <p class="work-venue">${escapeHTML(work.Venue)} · ${escapeHTML(work.Theme)}</p>
        <p class="radar-token-form">${escapeHTML(work.Token_Form)}</p>
        <p>${escapeHTML(work.Contribution)}</p>
        <a class="work-link" href="${escapeHTML(work.Paper_URL)}" target="_blank" rel="noreferrer">Primary source ↗</a>
      </article>`).join("");
}

function layoutCategory(value) {
  const lower = String(value || "").trim().toLowerCase();
  if (!lower || lower === "unknown" || lower === "undisclosed") return "unknown";
  if (lower.includes("3d") || lower.includes("spatiotemporal")) return "3d";
  if (lower.includes("multi-scale") || lower.includes("multiscale") || lower.includes("multi-level") || lower.includes("hierarchical") || lower === "multi-scale") return "multi-scale";
  if (lower.includes("1d") || lower.includes("one-dimensional") || lower.includes("compact")) return "1d";
  if (lower.includes("2d") || lower.includes("grid") || lower.includes("spatial") || lower.includes("channel-wise")) return "2d";
  return "unknown";
}

function layoutCategoryLabel(value) {
  const category = layoutCategory(value);
  if (category === "1d") return "1D";
  if (category === "2d") return "2D";
  if (category === "multi-scale") return "Multi-scale";
  if (category === "3d") return "3D grid";
  return "Unknown";
}

function layoutColor(value) {
  const category = layoutCategory(value);
  if (category === "1d") return "#c13d2c";
  if (category === "multi-scale") return "#8a5c16";
  if (category === "2d") return "#246b78";
  if (category === "3d") return "#6750a4";
  return "#77766f";
}

function formatTokenCount(row) {
  if (Number.isFinite(row.Tokens)) return formatValue(row.Tokens);
  if (Number.isFinite(row.Tokens_Mean)) return `μ ${formatValue(row.Tokens_Mean)}`;
  if (Number.isFinite(row.Tokens_Min) || Number.isFinite(row.Tokens_Max))
    return `${formatValue(row.Tokens_Min)}–${formatValue(row.Tokens_Max)}`;
  return "—";
}

function formatVideoCompression(row) {
  if (![row.Temporal_Compression, row.Spatial_Compression_H, row.Spatial_Compression_W].every(Number.isFinite)) return "—";
  return `${formatValue(row.Temporal_Compression, 0)}×${formatValue(row.Spatial_Compression_H, 0)}×${formatValue(row.Spatial_Compression_W, 0)}`;
}

function formatMetric(value, metric) {
  if (!Number.isFinite(value)) return "—";
  if (metric === "Codebook_Utilization") return `${(value * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
  return formatValue(value, metric === "bpp" || metric === "bppe" ? 6 : 4);
}

function paddedExtent(values, padding) {
  let min = Math.min(...values), max = Math.max(...values);
  if (min === max) { min -= Math.abs(min || 1) * 0.1; max += Math.abs(max || 1) * 0.1; }
  const pad = (max - min) * padding;
  return [min - pad, max + pad];
}

function formatTick(value) { return value < 0.01 ? value.toExponential(1) : value.toFixed(value < 1 ? 3 : 1); }
function formatValue(value, precision = 3) { return value === null || value === "" || !Number.isFinite(Number(value)) ? "—" : Number(value).toLocaleString(undefined, { maximumFractionDigits: precision }); }

function formatFixed(value, precision) {
  return value === null || value === "" || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(precision);
}
function compare(a, b) { if (a === null || a === "") return 1; if (b === null || b === "") return -1; return typeof a === "number" ? a - b : String(a).localeCompare(String(b)); }
function groupBy(items, getKey) { const map = new Map(); items.forEach((item) => { const key = getKey(item); map.set(key, [...(map.get(key) || []), item]); }); return map; }
function unique(items) { return [...new Set(items)]; }
function debounce(fn, wait) { let timeout; return (...args) => { clearTimeout(timeout); timeout = setTimeout(() => fn(...args), wait); }; }
function escapeHTML(value) { const div = document.createElement("div"); div.textContent = value ?? ""; return div.innerHTML; }
function csvEscape(value) { const string = value === null ? "" : String(value); return /[",\n]/.test(string) ? `"${string.replaceAll('"', '""')}"` : string; }
