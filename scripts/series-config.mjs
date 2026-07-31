const FAMILY_OVERRIDES = new Map([
  ["flextok-d18-d28", "FlexTok"],
  ["titok-s-prelim", "TiTok"],
  ["titok-b-prelim", "TiTok"],
  ["titok-l-prelim", "TiTok"],
  ["xqgan-vp2", "XQGAN"],
  ["xqgan-msvr10p2", "XQGAN"],
  ["xqgan-msbr10p2", "XQGAN"],
]);

function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function seriesSpec(row, model) {
  const hidden = String(row.Hidden).toLowerCase() === "true";
  if (model.Model_ID === "flextok") return ["flextok-legacy-secondary", "FlexTok secondary record", "Legacy secondary-source point; intentionally isolated from the official prefix curve."];
  if (model.Model_ID === "flextok-d18-d28") return ["flextok-d18-d28-in1k", "FlexTok d18-d28 · IN1K", "Official ImageNet-1K reconstruction curve from one flexible-length checkpoint."];
  if (["titok-l-32", "titok-b-64", "titok-s-128"].includes(model.Model_ID)) return ["titok-final", "TiTok final checkpoints", "Final TiTok L-32, B-64, and S-128 paper checkpoints."];
  if (/^titok-[sbl]-prelim$/.test(model.Model_ID)) {
    const size = model.Model_ID.split("-")[1].toUpperCase();
    return [`titok-${size.toLowerCase()}-preliminary`, `TiTok-${size} preliminary`, "Hidden stage-1 token-count ablation."];
  }
  if (model.Model_ID.startsWith("xqgan-")) {
    const variant = model.Model_ID.replace("xqgan-", "").toUpperCase();
    return [`xqgan-${variant.toLowerCase()}`, `XQGAN ${variant}`, `XQGAN ${variant} rate–distortion series.`];
  }
  if (/^onedpiece-[sbl]-256$/.test(model.Model_ID)) {
    const variant = model.Model_ID.split("-")[1].toUpperCase();
    return [model.Model_ID, `One-D-Piece ${variant}-256`, `Paper-reported ImageNet-1K prefix curve from the flexible-length ${variant}-256 checkpoint.`];
  }
  if (model.Model_ID === "spectral-sit-sc-5") return ["sit-scale-causal", "SIT scale-causal", "Scale-causal Spectral Image Tokenizer variant."];
  if (model.Model_ID.startsWith("spectral-sit-")) return ["sit-base", "SIT base", "Primary Spectral Image Tokenizer scale series."];
  if (model.Model_ID.includes("no-renderer")) return ["selftok-no-renderer-ablation", "SelfTok without one-step renderer", "Hidden decoder ablation without the one-step renderer."];
  if (model.Family === "SelfTok") return ["selftok-main", "SelfTok main", "Primary SelfTok token-count series."];
  if (model.Model_ID === "adatok") return hidden
    ? ["adatok-fixed-ablation", "AdaTok fixed-length ablation", "Hidden fixed-token-count ablation."]
    : ["adatok-adaptive", "AdaTok adaptive budget", "Primary image-conditioned adaptive-token operating point."];
  if (model.Model_ID === "tokenbridge") return hidden
    ? ["tokenbridge-train-ablation", "TokenBridge B-level train ablation", "Hidden quantization-level ablation evaluated on the training set."]
    : ["tokenbridge-main", "TokenBridge validation", "Primary validation-set TokenBridge result."];
  if (model.Model_ID === "ibq") return hidden
    ? ["ibq-codebook-ablation", "IBQ codebook ablation", "Hidden codebook-size ablation."]
    : ["ibq-main", "IBQ main", "Primary IBQ reconstruction series."];
  if (model.Model_ID === "vqgan-lc") return hidden
    ? ["vqgan-lc-codebook-ablation", "VQGAN-LC codebook ablation", "Hidden codebook-size ablation."]
    : ["vqgan-lc-main", "VQGAN-LC main", "Primary VQGAN-LC rate–distortion series."];
  if (model.Model_ID === "unitok") return ["unitok-initialization", "UniTok initialization", "Random and pretrained initialization comparison."];
  if (model.Model_ID === "vfmtok") return ["vfmtok-controlled-token-sweep", "VFMTok controlled token sweep", "Hidden controlled token-count study."];
  return [slug(model.Family), model.Family, `Primary ${model.Family} rate–distortion series.`];
}

export function applySeriesSchema(models, measurements, headers) {
  for (const model of models) if (FAMILY_OVERRIDES.has(model.Model_ID)) model.Family = FAMILY_OVERRIDES.get(model.Model_ID);
  const modelMap = new Map(models.map((model) => [model.Model_ID, model]));
  const catalog = new Map();
  for (const row of measurements) {
    const model = modelMap.get(row.Model_ID);
    if (!model) throw new Error(`Missing model: ${row.Model_ID}`);
    const [Series_ID, Series, Description] = seriesSpec(row, model);
    row.Series_ID = Series_ID;
    const entry = catalog.get(Series_ID) || { Series_ID, Series, Family: model.Family, Description, rows: [] };
    if (entry.Family !== model.Family) throw new Error(`${Series_ID} spans multiple families`);
    entry.rows.push(row);
    catalog.set(Series_ID, entry);
  }
  const measurementHeaders = [...headers];
  if (!measurementHeaders.includes("Series_ID")) measurementHeaders.splice(measurementHeaders.indexOf("Model_ID") + 1, 0, "Series_ID");
  const series = [...catalog.values()].map(({ rows, ...entry }) => ({
    ...entry,
    Hidden: rows.every((row) => String(row.Hidden).toLowerCase() === "true") ? "true" : "false",
  })).sort((a, b) => a.Family.localeCompare(b.Family) || a.Series.localeCompare(b.Series));
  return { measurementHeaders, series };
}

export const SERIES_HEADERS = ["Series_ID", "Series", "Family", "Description", "Hidden"];
