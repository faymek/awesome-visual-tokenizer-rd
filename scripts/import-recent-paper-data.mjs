import fs from "node:fs/promises";
import { applySeriesSchema, SERIES_HEADERS } from "./series-config.mjs";

const ROOT = new URL("../", import.meta.url);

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
  return { headers, rows: rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, (values[index] || "").trim()]))) };
}

function csvEscape(value) {
  const string = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(string) ? `"${string.replaceAll('"', '""')}"` : string;
}

function toCSV(headers, rows) {
  return [headers.join(","), ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(","))].join("\n") + "\n";
}

const modelData = parseCSV(await fs.readFile(new URL("models.csv", ROOT), "utf8"));
const measurementData = parseCSV(await fs.readFile(new URL("measurements.csv", ROOT), "utf8"));

const replacedModelIds = new Set(["gear", "gigatok", "mergetok", "spectral-image-tokenizer"]);
const models = modelData.rows.filter((row) => !replacedModelIds.has(row.Model_ID));
const modelMap = new Map(models.map((row) => [row.Model_ID, row]));

function upsertModel(model) {
  const existing = modelMap.get(model.Model_ID);
  const merged = { ...(existing || {}), ...model, Catalog_Status: "measured" };
  if (existing) Object.assign(existing, merged);
  else { models.push(merged); modelMap.set(merged.Model_ID, merged); }
}

const papers = {
  adatok: "https://arxiv.org/abs/2606.07185",
  atoken: "https://openaccess.thecvf.com/content/CVPR2026/html/Lu_AToken_A_Unified_Tokenizer_for_Vision_CVPR_2026_paper.html",
  coda: "https://openaccess.thecvf.com/content/ICCV2025/html/Liu_CODA_Repurposing_Continuous_VAEs_for_Discrete_Tokenization_ICCV_2025_paper.html",
  gear: "https://arxiv.org/abs/2606.32039",
  gigatok: "https://openaccess.thecvf.com/content/ICCV2025/html/Xiong_GigaTok_Scaling_Visual_Tokenizers_to_3_Billion_Parameters_for_Autoregressive_ICCV_2025_paper.html",
  mergetok: "https://arxiv.org/abs/2605.30904",
  onedpiece: "https://arxiv.org/abs/2501.10064",
  semhitok: "https://arxiv.org/abs/2503.06764",
  semtok: "https://arxiv.org/abs/2603.16373",
  spectral: "https://openaccess.thecvf.com/content/ICCV2025/html/Esteves_Spectral_Image_Tokenizer_ICCV_2025_paper.html",
  tatitok: "https://openaccess.thecvf.com/content/ICCV2025/html/Kim_Democratizing_Text-to-Image_Masked_Generative_Models_with_Compact_Text-Aware_One-Dimensional_Tokens_ICCV_2025_paper.html",
  tokenbridge: "https://openaccess.thecvf.com/content/ICCV2025/html/Wang_Bridging_Continuous_and_Discrete_Tokens_for_Autoregressive_Visual_Generation_ICCV_2025_paper.html",
  tokenflow: "https://openaccess.thecvf.com/content/CVPR2025/html/Qu_TokenFlow_Unified_Image_Tokenizer_for_Multimodal_Understanding_and_Generation_CVPR_2025_paper.html",
  unitok: "https://arxiv.org/abs/2502.20321",
  vfmtok: "https://arxiv.org/abs/2605.18390",
};

upsertModel({ Model_ID: "adatok", Model: "AdaTok", Family: "AdaTok", Variant: "", Year: 2026, Modality: "image", Token_Layout: "Adaptive 1D", Quantizer_Type: "VQ", Representation_Class: "discrete", Params_M: 97, Params_Scope: "tokenizer", Params_Source: papers.adatok, Paper_URL: papers.adatok });
upsertModel({ Model_ID: "atoken", Model: "AToken-So/D", Family: "AToken", Variant: "So/D", Year: 2026, Modality: "image", Token_Layout: "2D grid; multi-codebook", Quantizer_Type: "FSQ", Representation_Class: "discrete", Params_M: 800, Params_Scope: "encoder + decoder tokenizer", Params_Source: papers.atoken, Paper_URL: papers.atoken });
upsertModel({ Model_ID: "coda", Model: "CODA", Family: "CODA", Variant: "", Year: 2025, Modality: "image", Token_Layout: "2D residual multi-level", Quantizer_Type: "Residual attention quantization", Representation_Class: "discrete", Paper_URL: papers.coda });
upsertModel({ Model_ID: "semhitok", Model: "SemHiTok", Family: "SemHiTok", Variant: "", Year: 2026, Modality: "image", Token_Layout: "2D hierarchical", Quantizer_Type: "Semantic-guided hierarchical VQ", Representation_Class: "discrete", Paper_URL: papers.semhitok });
upsertModel({ Model_ID: "semtok", Model: "SemTok", Family: "SemTok", Variant: "", Year: 2026, Modality: "image", Token_Layout: "1D", Quantizer_Type: "BSQ", Representation_Class: "discrete", Paper_URL: papers.semtok });
upsertModel({ Model_ID: "ta-titok", Model: "TA-TiTok VQ", Family: "TA-TiTok", Variant: "VQ", Year: 2025, Modality: "image", Token_Layout: "1D", Quantizer_Type: "VQ", Representation_Class: "discrete", Paper_URL: papers.tatitok });
upsertModel({ Model_ID: "tokenbridge", Model: "TokenBridge", Family: "TokenBridge", Variant: "", Year: 2025, Modality: "image", Token_Layout: "2D channel-wise", Quantizer_Type: "Dimension-wise scalar quantization", Representation_Class: "discrete", Paper_URL: papers.tokenbridge });
upsertModel({ Model_ID: "tokenflow", Model: "TokenFlow", Family: "TokenFlow", Variant: "", Year: 2025, Modality: "image", Token_Layout: "2D multi-scale", Quantizer_Type: "Shared-index dual-codebook MSVQ", Representation_Class: "discrete", Paper_URL: papers.tokenflow, Code_URL: "https://github.com/ByteFlow-AI/TokenFlow" });
upsertModel({ Model_ID: "unitok", Model: "UniTok", Family: "UniTok", Variant: "8×4096", Year: 2025, Modality: "image", Token_Layout: "2D grid; multi-codebook", Quantizer_Type: "Multi-codebook VQ", Representation_Class: "discrete", Paper_URL: papers.unitok, Code_URL: "https://github.com/FoundationVision/UniTok" });
upsertModel({ Model_ID: "vfmtok", Model: "VFMTok (DINOv2)", Family: "VFMTok", Variant: "DINOv2", Year: 2026, Modality: "image", Token_Layout: "Region-adaptive 1D", Quantizer_Type: "VQ", Representation_Class: "discrete", Paper_URL: papers.vfmtok });

for (const [id, name, variant] of [
  ["onedpiece-s-256", "One-D-Piece-S-256", "S-256"],
  ["onedpiece-b-256", "One-D-Piece-B-256", "B-256"],
  ["onedpiece-l-256", "One-D-Piece-L-256", "L-256"],
]) upsertModel({
  Model_ID: id, Model: name, Family: "One-D-Piece", Variant: variant, Year: 2025,
  Modality: "image", Token_Layout: "Flexible 1D prefix", Quantizer_Type: "VQ",
  Representation_Class: "discrete", Paper_URL: papers.onedpiece,
  Code_URL: "https://github.com/turingmotors/One-D-Piece", License: "Apache-2.0",
  License_URL: "https://github.com/turingmotors/One-D-Piece/blob/main/LICENSE",
  Notes: "One checkpoint supports 1–256-token prefix decoding through Tail Token Drop; official weights are available.",
});

for (const [id, name, variant, params] of [
  ["gigatok-s-s", "GigaTok-S-S", "S-S", 136], ["gigatok-s-b", "GigaTok-S-B", "S-B", 232],
  ["gigatok-b-l", "GigaTok-B-L", "B-L", 622], ["gigatok-b-l-dino", "GigaTok-B-L (DINO disc.)", "B-L DINO discriminator", 622],
  ["gigatok-xl-xxl", "GigaTok-XL-XXL", "XL-XXL", 2900],
]) upsertModel({ Model_ID: id, Model: name, Family: "GigaTok", Variant: variant, Year: 2025, Modality: "image", Token_Layout: "1D", Quantizer_Type: "VQ", Representation_Class: "discrete", Params_M: params, Params_Scope: "tokenizer", Params_Source: papers.gigatok, Paper_URL: papers.gigatok, Code_URL: "https://github.com/SilentView/GigaTok", Notes: "Concrete GigaTok architecture variant." });

for (const [id, name, variant, params, quantizer] of [
  ["gear-b", "GEAR-B", "B", 71.9, "VQ"], ["gear-l", "GEAR-L", "L", 71.9, "VQ"], ["gear-xl", "GEAR-XL", "XL", 71.9, "VQ"],
  ["gear-lfq", "GEAR-LFQ", "LFQ", 115.1, "LFQ"], ["gear-ibq", "GEAR-IBQ", "IBQ", 111.0, "IBQ"],
]) upsertModel({ Model_ID: id, Model: name, Family: "GEAR", Variant: variant, Year: 2026, Modality: "image", Token_Layout: "2D", Quantizer_Type: quantizer, Representation_Class: "discrete", Params_M: params, Params_Scope: "tokenizer; excludes guiding AR model", Params_Source: papers.gear, Paper_URL: papers.gear, Notes: "Tokenizer weights are changed by end-to-end guidance; AR guide size is recorded at measurement level." });

for (const [id, name, variant, params] of [
  ["mergetok-sb", "MergeTok-SB", "SB", 105], ["mergetok-bl", "MergeTok-BL", "BL", 415], ["mergetok-bl-dino", "MergeTok-BL (DINO disc.)", "BL DINO discriminator", 415],
]) upsertModel({ Model_ID: id, Model: name, Family: "MergeTok", Variant: variant, Year: 2026, Modality: "image", Token_Layout: "1D", Quantizer_Type: "VQ branch of VAE+VQ tokenizer", Representation_Class: "discrete", Params_M: params, Params_Scope: "reported attention encoder + decoder; excludes shared CNN components", Params_Source: papers.mergetok, Paper_URL: papers.mergetok, Notes: "Only the discrete VQ branch is represented in measurements." });

for (const [id, name, variant] of [
  ["spectral-sit-4", "SIT-4", "SIT-4"], ["spectral-sit-5", "SIT-5", "SIT-5"],
  ["spectral-sit-sc-5", "SIT-SC-5", "SIT-SC-5"], ["spectral-sit-6", "SIT-6", "SIT-6"],
]) upsertModel({ Model_ID: id, Model: name, Family: "SIT", Variant: variant, Year: 2025, Modality: "image", Token_Layout: "Spectral multi-scale 1D", Quantizer_Type: "VQ with approximation/detail codebooks", Representation_Class: "discrete", Paper_URL: papers.spectral, Notes: "Spectral Image Tokenizer; each scale contributes 256 tokens in the main configuration." });

const measurementHeaders = measurementData.headers;
const retainedMeasurements = measurementData.rows.filter((row) => !row.Measurement_ID.startsWith("reported-recent-"));
for (const row of retainedMeasurements) row.Hidden = row.Hidden === "true" ? "true" : "false";
const recent = [];
let sequence = 1;

function fmt(value, digits = 9) {
  if (value === "" || value === null || value === undefined) return "";
  return Number(value).toFixed(digits).replace(/0+$/, "").replace(/\.$/, "");
}

function isHiddenAblation(model, point) {
  return (model === "adatok" && point.includes("(fixed)")) ||
    (model === "tokenbridge" && point.includes("ablation")) ||
    (model === "unitok" && point === "random initialization") ||
    model === "vfmtok";
}

function add({ model, point, testset = "ImageNet-256", mode = "fixed", tokens = "", tokensMin = "", tokensMax = "", tokensMean = "", codebook = "", numCodebooks = 1, codebookSpec = "", bits = "", bpp = "", rFID = "", PSNR = "", SSIM = "", LPIPS = "", utilization = "", table, source, rateSource = source, verified = true, notes = "" }) {
  recent.push({
    Measurement_ID: `reported-recent-${String(sequence++).padStart(3, "0")}`, Model_ID: model, Operating_Point: point, Testset: testset,
    Evidence_Status: "reported", Hidden: isHiddenAblation(model, point) ? "true" : "false", Token_Count_Mode: mode, Tokens: tokens, Tokens_Min: tokensMin, Tokens_Max: tokensMax, Tokens_Mean: tokensMean,
    Codebook_Size: codebook, Num_Codebooks: numCodebooks, Codebook_Spec: codebookSpec, Bits_Per_Token_Nominal: bits, bpp: fmt(bpp), bppe: "",
    Rate_Source: bpp === "" ? "" : "Derived from paper-reported tokenization configuration", Rate_Source_URL: bpp === "" ? "" : rateSource,
    Rate_Derivation: bpp === "" ? "" : notes.rate || "Nominal discrete-index bits divided by input pixels; no entropy coding.",
    rFID, PSNR, SSIM, LPIPS, FID: "", CER: "", WER: "", CER_Chinese: "", CER_Hindi: "", CER_Japanese: "", CER_Korean: "",
    Encode_Latency_ms: "", Decode_Latency_ms: "", Peak_Memory_MB: "", Encoder_GMACs: "", Decoder_GMACs: "", Codebook_Utilization: utilization,
    Source_Method: "Manual", Metric_Source: "Original paper authors", Paper_Table: table, Source_URL: source, Testset_Verified: verified,
    Notes: notes.text || "",
  });
}

const bpp = (tokens, bits, pixels = 256 * 256) => tokens * bits / pixels;

// AdaTok: fixed-budget RD sweep plus the learned dynamic operating point.
for (const [tokens, rf, psnr, ssim, lpips] of [[32, 4.60, 16.48, 0.366, 0.330], [64, 2.64, 17.27, 0.395, 0.262], [128, 1.63, 17.92, 0.421, 0.216], [256, 1.31, 18.42, 0.434, 0.196]])
  add({ model: "adatok", point: `${tokens} tokens (fixed)`, tokens, codebook: 4096, codebookSpec: "1×4096", bits: 12, bpp: bpp(tokens, 12), rFID: rf, PSNR: psnr, SSIM: ssim, LPIPS: lpips, utilization: 0.988, table: "Table 3", source: papers.adatok, notes: { rate: `${tokens} × log2(4096) / (256 × 256).`, text: "Fixed-budget non-adaptive evaluation on the standard 50K ImageNet-1K validation split." } });
add({ model: "adatok", point: "Adaptive (118 mean tokens)", mode: "dynamic-1d", tokensMin: 32, tokensMax: 256, tokensMean: 118, codebook: 4096, codebookSpec: "1×4096", bits: 12, bpp: bpp(118, 12), rFID: 1.50, PSNR: 17.78, utilization: 0.988, table: "Table 1", source: papers.adatok, notes: { rate: "Mean nominal bpp = 118 mean tokens × log2(4096) / (256 × 256).", text: "Dynamic allocation; bpp is based on the reported mean token count and is not an entropy-coded rate." } });

for (const [bits, rf, psnr, ssim, lpips] of [[18, 0.88, 22.19, 0.639, 0.128], [32, 0.67, 23.05, 0.684, 0.100]])
  add({ model: "semtok", point: `256 tokens, ${bits}-bit BSQ`, tokens: 256, codebook: 2 ** bits, codebookSpec: `2^${bits}`, bits, bpp: bpp(256, bits), rFID: rf, PSNR: psnr, SSIM: ssim, LPIPS: lpips, table: "Table 1", source: papers.semtok, notes: { rate: `256 × ${bits} / (256 × 256).`, text: "ImageNet-1K 256×256 reconstruction." } });

for (const [model, rf, psnr, ssim, lpips] of [
  ["gigatok-s-s", 1.01, 20.74, 0.670, 0.2226], ["gigatok-s-b", 0.89, 20.93, 0.677, 0.2121],
  ["gigatok-b-l", 0.81, 21.21, 0.685, 0.2059], ["gigatok-b-l-dino", 0.51, 21.32, 0.691, 0.2060], ["gigatok-xl-xxl", 0.79, 21.65, 0.699, 0.1947],
]) add({ model, point: "256 tokens", tokens: 256, codebook: 16384, codebookSpec: "1×16384", bits: 14, bpp: bpp(256, 14), rFID: rf, PSNR: psnr, SSIM: ssim, LPIPS: lpips, table: "Supplement Table 3", source: papers.gigatok, notes: { rate: "256 × log2(16384) / (256 × 256).", text: model.endsWith("dino") ? "Uses the frozen DINO discriminator variant." : "ImageNet 256×256 reconstruction." } });

add({ model: "mergetok-sb", point: "VQ branch, 256 tokens", tokens: 256, codebook: 16384, codebookSpec: "1×16384", bits: 14, bpp: bpp(256, 14), rFID: 0.96, PSNR: 21.1, SSIM: 0.678, utilization: 0.93, table: "Table A6", source: papers.mergetok, notes: { rate: "256 × log2(16384) / (256 × 256).", text: "Discrete VQ branch; appendix multi-metric evaluation." } });
for (const [model, rf, note] of [["mergetok-bl", 0.78, "default discriminator"], ["mergetok-bl-dino", 0.48, "frozen DINO discriminator"]])
  add({ model, point: "VQ branch, 256 tokens", tokens: 256, codebook: 16384, codebookSpec: "1×16384", bits: 14, bpp: bpp(256, 14), rFID: rf, table: "Table 1", source: papers.mergetok, notes: { rate: "256 × log2(16384) / (256 × 256).", text: `Discrete VQ branch; ${note}.` } });
for (const [testset, pixels, rf, psnr, ssim] of [["ImageNet-512", 512 * 512, 0.82, 21.0, 0.67], ["ImageNet-1024", 1024 * 1024, 1.87, 20.14, 0.67]])
  add({ model: "mergetok-bl", point: "VQ branch, 256-token extrapolation", testset, tokens: 256, codebook: 16384, codebookSpec: "1×16384", bits: 14, bpp: bpp(256, 14, pixels), rFID: rf, PSNR: psnr, SSIM: ssim, table: "Table A8", source: papers.mergetok, notes: { rate: `Fixed 256-token sequence × 14 bits / ${pixels} pixels.`, text: "Uses the ImageNet-256 checkpoint via positional-embedding tiling without fine-tuning." } });

add({ model: "tokenflow", point: "9-level MSVQ", mode: "multi-level", tokens: 680, codebook: 32768, numCodebooks: 1, codebookSpec: "shared 32768-entry codebook across 9 levels", bits: 15, bpp: bpp(680, 15), rFID: 1.37, PSNR: 21.41, SSIM: 0.687, table: "Table 2", source: papers.tokenflow, rateSource: papers.semhitok, notes: { rate: "680 reported multi-scale indices × log2(32768) / (256 × 256); code shape cross-checked in SemHiTok Table 1.", text: "Metrics are from TokenFlow Table 2; the 680-index rate configuration is cross-checked against a later comparison table." } });
add({ model: "tokenflow", point: "15-level MSVQ", testset: "ImageNet-384", mode: "multi-level", rFID: 0.63, PSNR: 22.77, SSIM: 0.731, table: "Table 2", source: papers.tokenflow, notes: { text: "Rate left blank because the paper reports 15 levels but not an unambiguous total discrete-index count for this operating point." } });

for (const [tokens, rf] of [[32, 3.95], [64, 2.43], [128, 1.53]])
  add({ model: "ta-titok", point: `${tokens} VQ tokens`, tokens, codebook: 8192, codebookSpec: "1×8192", bits: 13, bpp: bpp(tokens, 13), rFID: rf, table: "Table 3", source: papers.tatitok, notes: { rate: `${tokens} × log2(8192) / (256 × 256).`, text: "Zero-shot ImageNet validation reconstruction with text-aware decoder; captions use the class template." } });

for (const [levels, rf] of [[8, 3.69], [16, 1.33], [32, 1.12], [64, 1.11]]) {
  const bits = Math.log2(levels), tokens = 16 * 16 * 16;
  add({ model: "tokenbridge", point: `B=${levels}, ImageNet train ablation`, mode: "channel-wise", tokens, codebook: levels, numCodebooks: 16, codebookSpec: `16 dimensions × ${levels} levels`, bits, bpp: bpp(tokens, bits), rFID: rf, table: "Table 1a", source: papers.tokenbridge, verified: false, notes: { rate: `16 × 16 spatial positions × 16 channels × log2(${levels}) / (256 × 256).`, text: "Evaluated on the ImageNet training set; shown for reference and not directly comparable with validation-set rows." } });
}
add({ model: "tokenbridge", point: "B=64 validation best", mode: "channel-wise", tokens: 4096, codebook: 64, numCodebooks: 16, codebookSpec: "16 dimensions × 64 levels", bits: 6, bpp: bpp(4096, 6), rFID: 0.53, table: "Section 4.2", source: papers.tokenbridge, notes: { rate: "16 × 16 spatial positions × 16 channels × log2(64) / (256 × 256).", text: "Best validation-set rFID reported in text; same default B=64 quantizer configuration." } });

for (const [point, positions, codebook, rf, psnr, ssim] of [
  ["CODA-MAR, 16×, 16K", 256, 16384, 1.43, 22.0, 0.594], ["CODA-MAR, 16×, 65K", 256, 65536, 1.34, 22.2, 0.602],
  ["CODA-FLUX, 8×, 65K", 1024, 65536, 0.43, 25.9, 0.771],
]) {
  const bits = Math.log2(codebook), tokens = positions * 10;
  add({ model: "coda", point, mode: "residual-multi-level", tokens, codebook, numCodebooks: 10, codebookSpec: `10 residual levels × ${codebook}`, bits, bpp: bpp(tokens, bits), rFID: rf, PSNR: psnr, SSIM: ssim, utilization: 1.0, table: "Table 2", source: papers.coda, notes: { rate: `${positions} spatial positions × 10 residual levels × log2(${codebook}) / (256 × 256).`, text: "Nominal rate counts every residual-quantization index; the paper sets the quantization depth to 10." } });
}

const semHiBits = Math.log2(196608);
add({ model: "semhitok", point: "16×16 hierarchical codes", tokens: 256, codebook: 196608, codebookSpec: "flattened semantic-guided hierarchy: 196608", bits: semHiBits, bpp: bpp(256, semHiBits), rFID: 1.16, PSNR: 21.38, SSIM: 0.69, table: "Table 1 and Table 8", source: papers.semhitok, notes: { rate: "256 flattened hierarchical indices × log2(196608) / (256 × 256).", text: "ImageNet-50K validation; PSNR and SSIM are reported in the appendix comparison." } });
add({ model: "semhitok", point: "27×27 hierarchical codes", testset: "ImageNet-384", tokens: 729, codebook: 196608, codebookSpec: "flattened semantic-guided hierarchy: 196608", bits: semHiBits, bpp: bpp(729, semHiBits, 384 * 384), rFID: 0.66, table: "Table 1", source: papers.semhitok, notes: { rate: "729 flattened hierarchical indices × log2(196608) / (384 × 384).", text: "Only rFID is reported for this resolution in the main comparison table." } });

for (const [point, rf] of [["random initialization", 0.41], ["pretrained CLIP initialization", 0.38]])
  add({ model: "unitok", point, mode: "multi-codebook", tokens: 2048, codebook: 4096, numCodebooks: 8, codebookSpec: "8×4096 per 16×16 spatial grid", bits: 12, bpp: bpp(2048, 12), rFID: rf, table: "Table 1", source: papers.unitok, notes: { rate: "16 × 16 positions × 8 sub-codebooks × log2(4096) / (256 × 256).", text: "Each spatial token is split across eight independently quantized sub-codebooks." } });

for (const [tokens, rf, psnr, ssim] of [
  [36, 2.61, 17.0, 0.51], [64, 2.09, 18.0, 0.55], [100, 1.44, 18.9, 0.59], [121, 1.36, 19.2, 0.60], [144, 1.20, 19.5, 0.62],
  [169, 1.11, 19.9, 0.63], [196, 1.08, 20.0, 0.64], [225, 0.96, 20.4, 0.65], [256, 0.89, 20.6, 0.67], [289, 0.85, 20.9, 0.68],
  [324, 0.88, 20.8, 0.68], [361, 0.80, 21.3, 0.69], [400, 0.79, 21.3, 0.70], [441, 0.73, 21.5, 0.71], [576, 0.60, 22.3, 0.74],
]) add({ model: "vfmtok", point: `${tokens} region-adaptive tokens`, tokens, codebook: 16384, codebookSpec: "1×16384", bits: 14, bpp: bpp(tokens, 14), rFID: rf, PSNR: psnr, SSIM: ssim, table: "Table XIV", source: papers.vfmtok, notes: { rate: `${tokens} × log2(16384) / (256 × 256).`, text: "Controlled token-count study; each tokenizer variant is trained for 50 ImageNet epochs." } });

add({ model: "atoken", point: "AToken-So/D", mode: "multi-codebook", tokens: 2048, codebook: 4096, numCodebooks: 8, codebookSpec: "8×4096 per 16×16 spatial grid", bits: 12, bpp: bpp(2048, 12), rFID: 0.38, PSNR: 27.00, table: "Table 1", source: papers.atoken, notes: { rate: "16 × 16 positions × 8 FSQ codebooks × log2(4096) / (256 × 256).", text: "Discrete So400m variant; the paper's 0.21 rFID headline belongs to the continuous variant and is intentionally excluded." } });

for (const [model, point, rf, psnr, ssim] of [
  ["gear-b", "GEAR guided by AR-B", 1.658, 20.751, 0.556], ["gear-l", "GEAR guided by AR-L", 1.640, 20.779, 0.558], ["gear-xl", "GEAR guided by AR-XL", 1.624, 20.808, 0.559],
  ["gear-lfq", "GEAR-LFQ, bicubic", 2.13, 20.48, 0.55], ["gear-ibq", "GEAR-IBQ, bicubic", 1.72, 20.92, 0.57],
]) add({ model, point, tokens: 256, codebook: 16384, codebookSpec: "1×16384", bits: 14, bpp: bpp(256, 14), rFID: rf, PSNR: psnr, SSIM: ssim, table: model.includes("lfq") || model.includes("ibq") ? "Table 18" : "Table 9", source: papers.gear, notes: { rate: "16 × 16 indices × log2(16384) / (256 × 256).", text: "ImageNet validation reconstruction after end-to-end tokenizer–generator training; bicubic evaluation." } });

for (const [model, point, testset, tokens, rf, psnr, lpips] of [
  ["spectral-sit-4", "4 scales", "ImageNet-256", 1024, 1.20, 24.0, 0.144],
  ["spectral-sit-5", "5 scales", "ImageNet-256", 1280, 0.97, 24.5, 0.135],
  ["spectral-sit-sc-5", "5 scales, scale-causal", "ImageNet-256", 1280, 1.33, 24.1, 0.161],
  ["spectral-sit-5", "5 scales", "ImageNet-512", 1280, 2.65, 22.0, 0.260],
  ["spectral-sit-6", "6 scales", "ImageNet-512", 1536, 1.74, 23.1, 0.239],
]) {
  const pixels = testset === "ImageNet-512" ? 512 * 512 : 256 * 256;
  add({ model, point, testset, mode: "spectral-multi-scale", tokens, codebook: 8192, numCodebooks: 2, codebookSpec: "approximation/detail codebooks, 8192 entries each", bits: 13, bpp: bpp(tokens, 13, pixels), rFID: rf, PSNR: psnr, LPIPS: lpips, table: "Table 1", source: papers.spectral, notes: { rate: `${tokens} scale tokens × log2(8192) / ${pixels} pixels; each token selects from its scale-specific codebook.`, text: "The paper labels reconstruction FID as FID; stored here as rFID." } });
}

for (const [model, variant, values] of [
  ["onedpiece-s-256", "S-256", [[32, 7.36, ""], [64, 3.89, ""], [128, 1.96, ""], [256, 1.48, 18.28]]],
  ["onedpiece-b-256", "B-256", [[32, 4.36, ""], [64, 2.39, ""], [128, 1.48, ""], [256, 1.11, 18.77]]],
  ["onedpiece-l-256", "L-256", [[32, 3.23, ""], [64, 2.10, ""], [128, 1.42, ""], [256, 1.08, 19.04]]],
]) for (const [tokens, rf, psnr] of values) add({
  model, point: `${tokens}-token prefix`, mode: "flexible-prefix", tokens,
  codebook: 4096, codebookSpec: "1×4096", bits: 12, bpp: bpp(tokens, 12),
  rFID: rf, PSNR: psnr, table: tokens === 256 ? "Table 1" : "Table 2",
  source: papers.onedpiece,
  notes: {
    rate: `${tokens} × log2(4096) / (256 × 256).`,
    text: tokens === 256
      ? `Full ${variant} prefix; PSNR and rFID are both reported in the main reconstruction table.`
      : `Prefix decoded from the same ${variant} checkpoint; Tail Token Drop orders information toward the sequence head.`,
  },
});

const finalMeasurements = [...retainedMeasurements, ...recent];
const { measurementHeaders: finalMeasurementHeaders, series } = applySeriesSchema(models, finalMeasurements, measurementHeaders);
const sortedModels = models.sort((a, b) => a.Family.localeCompare(b.Family) || a.Model.localeCompare(b.Model));
await fs.writeFile(new URL("models.csv", ROOT), toCSV(modelData.headers, sortedModels));
await fs.writeFile(new URL("measurements.csv", ROOT), toCSV(finalMeasurementHeaders, finalMeasurements));
await fs.writeFile(new URL("series.csv", ROOT), toCSV(SERIES_HEADERS, series));

console.log(JSON.stringify({ models: sortedModels.length, addedMeasurements: recent.length, totalMeasurements: retainedMeasurements.length + recent.length }, null, 2));
