import fs from "node:fs/promises";
import { applySeriesSchema, SERIES_HEADERS } from "./series-config.mjs";

const ROOT = new URL("../", import.meta.url);

function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index], next = text[index + 1];
    if (char === '"' && quoted && next === '"') { field += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(field); field = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(field); field = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
    } else field += char;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift().map((header) => header.trim());
  return {
    headers,
    rows: rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, (values[index] || "").trim()]))),
  };
}

function csvEscape(value) {
  const string = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(string) ? `"${string.replaceAll('"', '""')}"` : string;
}

function toCSV(headers, rows) {
  return [headers.join(","), ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(","))].join("\n") + "\n";
}

function fmt(value, digits = 9) {
  if (value === "" || value === null || value === undefined) return "";
  return Number(value).toFixed(digits).replace(/0+$/, "").replace(/\.$/, "");
}

const modelData = parseCSV(await fs.readFile(new URL("models.csv", ROOT), "utf8"));
const measurementData = parseCSV(await fs.readFile(new URL("measurements.csv", ROOT), "utf8"));
const testsetData = parseCSV(await fs.readFile(new URL("testsets.csv", ROOT), "utf8"));
if (!measurementData.headers.includes("Hidden")) {
  measurementData.headers.splice(measurementData.headers.indexOf("Evidence_Status") + 1, 0, "Hidden");
}

const models = modelData.rows;
const modelMap = new Map(models.map((row) => [row.Model_ID, row]));
function upsertModel(model) {
  const existing = modelMap.get(model.Model_ID);
  const merged = { ...(existing || {}), ...model, Catalog_Status: "measured" };
  if (existing) Object.assign(existing, merged);
  else { models.push(merged); modelMap.set(model.Model_ID, merged); }
}

const testsets = testsetData.rows;
const testsetMap = new Map(testsets.map((row) => [row.Testset, row]));
function upsertTestset(testset) {
  const existing = testsetMap.get(testset.Testset);
  if (existing) Object.assign(existing, { ...existing, ...testset });
  else { testsets.push(testset); testsetMap.set(testset.Testset, testset); }
}

const papers = {
  cosmos: "https://arxiv.org/abs/2501.03575",
  flextok: "https://openreview.net/forum?id=DgdOkUUBzf",
  ibq: "https://arxiv.org/abs/2412.02692",
  openmagvit: "https://arxiv.org/abs/2409.04410",
  selftok: "https://arxiv.org/abs/2505.07538",
  titok: "https://arxiv.org/abs/2406.07550",
  vqgan: "https://arxiv.org/abs/2012.09841",
  vqganlc: "https://arxiv.org/abs/2406.11837",
  xqgan: "https://arxiv.org/abs/2412.01762",
};

// Fix a confirmed stale citation: arXiv:2402.03695 is an unrelated medical segmentation paper.
upsertModel({ Model_ID: "ibq", Model: "IBQ", Family: "IBQ", Year: 2024, Modality: "image", Token_Layout: "2D grid", Quantizer_Type: "IBQ", Representation_Class: "discrete", Paper_URL: papers.ibq, Code_URL: "https://github.com/TencentARC/SEED-Voken" });

upsertModel({ Model_ID: "flextok-d18-d28", Model: "FlexTok d18-d28", Family: "FlexTok", Variant: "d18-d28", Year: 2025, Modality: "image", Token_Layout: "Flexible 1D prefix", Quantizer_Type: "FSQ", Representation_Class: "discrete", Paper_URL: papers.flextok, Code_URL: "https://github.com/apple/ml-flextok", Notes: "Official FlexTok d18-d28 checkpoint trained on ImageNet-1K; one model supports the full 1–256-token prefix series." });
for (const [size, params] of [["S", 22], ["B", 86], ["L", 307]])
  upsertModel({ Model_ID: `titok-${size.toLowerCase()}-prelim`, Model: `TiTok-${size} preliminary sweep`, Family: "TiTok", Variant: `${size} preliminary sweep`, Year: 2024, Modality: "image", Token_Layout: "1D", Quantizer_Type: "VQ", Representation_Class: "discrete", Params_M: params, Params_Scope: "tokenizer; inherited from matching TiTok size", Params_Source: papers.titok, Paper_URL: papers.titok, Notes: "Stage-1 preliminary TiTok ablation; retained as a hidden Series within the TiTok family." });
for (const [id, name, variant, quantizer] of [
  ["xqgan-msvr10p2", "XQGAN-MSVR10P2", "MSVR10P2", "multi-scale residual VQ + product quantization"],
  ["xqgan-msbr10p2", "XQGAN-MSBR10P2", "MSBR10P2", "multi-scale residual BSQ + product quantization"],
]) upsertModel({ Model_ID: id, Model: name, Family: "XQGAN", Variant: variant, Year: 2024, Modality: "image", Token_Layout: "Multi-scale product tokens", Quantizer_Type: quantizer, Representation_Class: "discrete", Params_M: 258, Params_Scope: "tokenizer architecture family; variant-specific count not reported", Params_Source: papers.xqgan, Paper_URL: papers.xqgan, Code_URL: "https://github.com/lxa9867/ImageFolder" });

for (const [tokens, params] of [[512, ""], [1024, ""]])
  upsertModel({ Model_ID: `selftok-${tokens}-no-renderer`, Model: `SelfTok ${tokens} (no one-step renderer)`, Family: "SelfTok", Variant: `${tokens} tokens; no renderer`, Year: 2025, Modality: "image", Token_Layout: "1D", Quantizer_Type: "VQ", Representation_Class: "discrete", Params_M: params, Paper_URL: papers.selftok, Code_URL: "https://github.com/selftok-team/SelftokTokenizer", Notes: "Ablation checkpoint without the one-step renderer; separated from the final SelfTok variant." });

for (const ratio of [8, 16])
  upsertModel({ Model_ID: `cosmos-di${ratio}x${ratio}`, Model: `Cosmos-DI${ratio}×${ratio}`, Family: "Cosmos", Variant: `DI${ratio}×${ratio}`, Year: 2025, Modality: "image", Token_Layout: `2D grid; ${ratio}× spatial downsampling`, Quantizer_Type: "FSQ", Representation_Class: "discrete", Params_M: 79, Params_Scope: "discrete image tokenizer", Params_Source: papers.cosmos, Paper_URL: papers.cosmos, Code_URL: "https://github.com/NVIDIA/Cosmos-Tokenizer" });

for (const [codebook, label] of [[16384, "16K"], [262144, "262K"]])
  upsertModel({ Model_ID: `open-magvit2-pt-${label.toLowerCase()}`, Model: `Open-MAGVIT2-I-PT ${label}`, Family: "Open-MAGVIT2", Variant: `I-PT ${label}`, Year: 2024, Modality: "image", Token_Layout: "2D grid; 16× spatial downsampling", Quantizer_Type: "LFQ", Representation_Class: "discrete", Params_M: 115, Params_Scope: "tokenizer", Params_Source: papers.openmagvit, Paper_URL: papers.openmagvit, Code_URL: "https://github.com/TencentARC/Open-MAGVIT2", Notes: "Tokenizer pretrained on approximately 100M general-domain image-text examples." });
upsertModel({ Model_ID: "open-magvit2-in1k-128", Model: "Open-MAGVIT2-I-In1K 128", Family: "Open-MAGVIT2", Variant: "I-In1K 128", Year: 2024, Modality: "image", Token_Layout: "2D grid; 8× spatial downsampling", Quantizer_Type: "LFQ", Representation_Class: "discrete", Params_M: 115, Params_Scope: "tokenizer", Params_Source: papers.openmagvit, Paper_URL: papers.openmagvit, Code_URL: "https://github.com/TencentARC/Open-MAGVIT2" });

upsertTestset({ Testset: "ImageNet-128", Dataset: "ImageNet-1K", Input_Width: 128, Input_Height: 128, Resolution_Policy: "128×128", Evaluation_Details: "Paper-specific ImageNet validation reconstruction at 128×128.", Notes: "Testset combines dataset and input resolution; paper protocols remain heterogeneous." });
upsertTestset({ Testset: "ImageNet-Native", Dataset: "ImageNet-1K", Input_Width: "", Input_Height: "", Resolution_Policy: "original/native resolution", Evaluation_Details: "Paper-specific native-resolution ImageNet validation reconstruction.", Notes: "Nominal bpp can still be resolution-independent for fixed spatial downsampling." });
upsertTestset({ Testset: "COCO-256", Dataset: "MS-COCO 2017", Input_Width: 256, Input_Height: 256, Resolution_Policy: "resize/crop to 256×256", Evaluation_Details: "Paper-specific COCO val2017 reconstruction at 256×256.", Notes: "Protocol details are source-paper specific." });
upsertTestset({ Testset: "COCO-1024", Dataset: "MS-COCO 2017", Input_Width: "", Input_Height: 1024, Resolution_Policy: "height 1024; aspect ratio retained", Evaluation_Details: "Cosmos Tokenizer Table 8 evaluation on the 5,000-image COCO val2017 subset.", Notes: "Width varies; fixed-downsampling nominal bpp is resolution-independent." });
upsertTestset({ Testset: "COCO-Native", Dataset: "MS-COCO 2017", Input_Width: "", Input_Height: "", Resolution_Policy: "original/native resolution", Evaluation_Details: "Paper-specific native-resolution COCO val2017 reconstruction.", Notes: "Protocol details are source-paper specific." });
upsertTestset({ Testset: "FFHQ-256", Dataset: "FFHQ", Input_Width: 256, Input_Height: 256, Resolution_Policy: "256×256", Evaluation_Details: "VQGAN-LC paper reconstruction protocol on FFHQ.", Notes: "Paper-specific evaluation; not a strict comparison with ImageNet." });

const retained = measurementData.rows.filter((row) => !row.Measurement_ID.startsWith("reported-sweep-"));
for (const row of retained) {
  row.Hidden = row.Hidden === "true" ? "true" : "false";
  if (row.Model_ID === "ibq" && row.Evidence_Status === "reported") {
    row.Rate_Source_URL = papers.ibq;
    row.Source_URL = papers.ibq;
    row.Paper_Table = row.Paper_Table || "Table 1 / Table 3";
    row.Metric_Source = "Original paper authors";
    row.Testset_Verified = "true";
    row.Notes = "ImageNet-50K validation reconstruction; corrected source URL after citation audit.";
  }
}

const sweep = [];
let sequence = 1;
function add({ model, point, testset = "ImageNet-256", mode = "fixed", tokens = "", codebook = "", numCodebooks = 1, codebookSpec = "", bits = "", bpp = "", rFID = "", PSNR = "", SSIM = "", LPIPS = "", utilization = "", table, source, rateDerivation = "", notes = "", verified = true }) {
  const hidden = /^titok-[sbl]-prelim$/.test(model) ||
    (model === "vqgan-lc" && table === "Table 7") ||
    model === "ibq" || model.endsWith("-no-renderer");
  sweep.push({
    Measurement_ID: `reported-sweep-${String(sequence++).padStart(3, "0")}`,
    Model_ID: model, Operating_Point: point, Testset: testset, Evidence_Status: "reported",
    Hidden: hidden ? "true" : "false", Token_Count_Mode: mode,
    Tokens: tokens, Tokens_Min: "", Tokens_Max: "", Tokens_Mean: "", Codebook_Size: codebook, Num_Codebooks: numCodebooks,
    Codebook_Spec: codebookSpec, Bits_Per_Token_Nominal: bits, bpp: fmt(bpp), bppe: "",
    Rate_Source: bpp === "" ? "" : "Derived from paper-reported tokenization configuration", Rate_Source_URL: bpp === "" ? "" : source,
    Rate_Derivation: bpp === "" ? "" : rateDerivation, rFID, PSNR, SSIM, LPIPS, FID: "", CER: "", WER: "",
    CER_Chinese: "", CER_Hindi: "", CER_Japanese: "", CER_Korean: "", Encode_Latency_ms: "", Decode_Latency_ms: "",
    Peak_Memory_MB: "", Encoder_GMACs: "", Decoder_GMACs: "", Codebook_Utilization: utilization,
    Source_Method: "Manual", Metric_Source: "Original paper authors", Paper_Table: table, Source_URL: source,
    Testset_Verified: verified, Notes: notes,
  });
}

const rate = (tokens, bits, pixels = 256 * 256) => tokens * bits / pixels;
const spatialRate = (bits, downsample) => bits / (downsample * downsample);

// FlexTok peer-reviewed supplementary Table 8: one checkpoint, all supported prefix lengths.
for (const [tokens, rf, psnr, ssim, lpips] of [
  [1, 4.01, 9.35, 0.187, 0.701], [2, 3.09, 10.25, 0.222, 0.651], [4, 2.43, 11.51, 0.254, 0.582],
  [8, 1.90, 11.90, 0.269, 0.532], [16, 1.61, 13.05, 0.304, 0.462], [32, 1.45, 13.96, 0.330, 0.407],
  [64, 1.37, 14.34, 0.343, 0.380], [128, 1.20, 15.90, 0.407, 0.293], [256, 1.08, 17.70, 0.489, 0.219],
]) add({ model: "flextok-d18-d28", point: `${tokens}-token prefix`, mode: "flexible-prefix", tokens, codebook: 64000, codebookSpec: "FSQ vocabulary of 64,000", bits: Math.log2(64000), bpp: rate(tokens, Math.log2(64000)), rFID: rf, PSNR: psnr, SSIM: ssim, LPIPS: lpips, table: "Supplement Table 8", source: papers.flextok, rateDerivation: `${tokens} × log2(64000) / (256 × 256); nominal rate, distinct from the paper's 2-byte storage count.`, notes: "All rows are prefixes decoded from the same flexible-length d18-d28 tokenizer." });

// Original VQGAN Table 5 operating points absent from the legacy seed.
add({ model: "vqgan", point: "f16, 1K codebook", tokens: 256, codebook: 1024, codebookSpec: "1×1024", bits: 10, bpp: rate(256, 10), rFID: 7.94, table: "Table 5", source: papers.vqgan, rateDerivation: "16×16 indices × log2(1024) / (256×256).", notes: "Original Taming-VQGAN ImageNet validation operating point." });
add({ model: "vqgan", point: "f8, 8K codebook", tokens: 1024, codebook: 8192, codebookSpec: "1×8192", bits: 13, bpp: rate(1024, 13), rFID: 1.49, table: "Table 5", source: papers.vqgan, rateDerivation: "32×32 indices × log2(8192) / (256×256).", notes: "Original Taming-VQGAN ImageNet validation operating point." });

for (const [codebook, rf, lpips, psnr, ssim, utilization] of [[1000, 4.98, 0.17, 22.9, 0.553, 1.0], [10000, 3.80, 0.14, 23.3, 0.572, 0.998], [50000, 2.75, 0.13, 23.8, 0.584, 0.999], [200000, 2.66, 0.12, 23.9, 0.592, 0.998]]) {
  const bits = Math.log2(codebook);
  add({ model: "vqgan-lc", point: `256 tokens, ${codebook.toLocaleString("en-US")} codebook`, tokens: 256, codebook, codebookSpec: `1×${codebook}`, bits, bpp: rate(256, bits), rFID: rf, PSNR: psnr, SSIM: ssim, LPIPS: lpips, utilization, table: "Table 7", source: papers.vqganlc, rateDerivation: `256 × log2(${codebook}) / (256×256).`, notes: "VQGAN-LC codebook-size ablation; percentage SSIM and utilization converted to fractions." });
}
add({ model: "vqgan-lc", point: "1024 tokens, 100K codebook", tokens: 1024, codebook: 100000, codebookSpec: "1×100000", bits: Math.log2(100000), bpp: rate(1024, Math.log2(100000)), rFID: 1.29, PSNR: 27.0, SSIM: 0.716, LPIPS: 0.07, utilization: 0.995, table: "Table 2", source: papers.vqganlc, rateDerivation: "1024 × log2(100000) / (256×256).", notes: "Higher-spatial-rate VQGAN-LC operating point." });
add({ model: "vqgan-lc", point: "256 tokens, 100K codebook", testset: "FFHQ-256", tokens: 256, codebook: 100000, codebookSpec: "1×100000", bits: Math.log2(100000), bpp: rate(256, Math.log2(100000)), rFID: 3.81, PSNR: 26.1, SSIM: 0.694, LPIPS: 0.08, utilization: 0.995, table: "Table 3", source: papers.vqganlc, rateDerivation: "256 × log2(100000) / (256×256).", notes: "FFHQ reconstruction; do not rank with ImageNet rows." });

// TiTok Table 4 is a controlled stage-1 architecture × length sweep, not the final two-stage models.
const titokSweep = {
  S: [25.3, 16.2, 9.6, 6.9, 5.6, 4.3, 3.7],
  B: [16.8, 9.7, 5.9, 4.7, 3.8, 3.2, 2.9],
  L: [13.0, 6.6, 4.0, 3.4, 3.0, 2.6, 2.5],
};
const titokLengths = [16, 32, 64, 96, 128, 192, 256];
for (const [size, values] of Object.entries(titokSweep)) values.forEach((rf, index) => {
  const tokens = titokLengths[index];
  add({ model: `titok-${size.toLowerCase()}-prelim`, point: `${tokens} tokens`, tokens, codebook: 4096, codebookSpec: "1×4096", bits: 12, bpp: rate(tokens, 12), rFID: rf, table: "Supplement Table 4a", source: papers.titok, rateDerivation: `${tokens} × log2(4096) / (256×256).`, notes: "Controlled stage-1 preliminary experiment; not the final decoder-finetuned checkpoint." });
});

// IBQ Table 3 codebook sweep; 16K and 262K already exist in the legacy seed.
for (const [codebook, rf, lpips, utilization] of [[1024, 2.24, 0.2580, 0.99], [8192, 1.87, 0.2437, 0.98]]) {
  const bits = Math.log2(codebook);
  add({ model: "ibq", point: `${codebook.toLocaleString("en-US")} codebook`, tokens: 256, codebook, codebookSpec: `1×${codebook}`, bits, bpp: rate(256, bits), rFID: rf, LPIPS: lpips, utilization, table: "Table 3", source: papers.ibq, rateDerivation: `256 × log2(${codebook}) / (256×256).`, notes: "IBQ codebook-size ablation on ImageNet-50K validation." });
}

// XQ-GAN Table 2: total generator sequence length is 286 after two product branches.
for (const [codebook, rf] of [[4096, 0.80], [8192, 0.70], [16384, 0.67]]) {
  const bits = Math.log2(codebook);
  add({ model: "xqgan-msvr10p2", point: `286 indices, ${codebook / 1024}K`, mode: "multi-scale-multi-codebook", tokens: 286, codebook, numCodebooks: 2, codebookSpec: `10 multi-scale residual levels; 2 product branches; |C|=${codebook}`, bits, bpp: rate(286, bits), rFID: rf, utilization: 1, table: "Table 2", source: papers.xqgan, rateDerivation: `286 total product-branch indices × log2(${codebook}) / (256×256).`, notes: "The paper reports generator token length 286 for the P2 multi-scale configuration." });
}
for (const [codebook, rf] of [[4096, 0.86], [16384, 0.78]]) {
  const bits = Math.log2(codebook);
  add({ model: "xqgan-msbr10p2", point: `286 indices, ${codebook / 1024}K`, mode: "multi-scale-multi-codebook", tokens: 286, codebook, numCodebooks: 2, codebookSpec: `10 multi-scale residual levels; 2 product branches; |C|=${codebook}`, bits, bpp: rate(286, bits), rFID: rf, utilization: 1, table: "Table 2", source: papers.xqgan, rateDerivation: `286 total product-branch indices × log2(${codebook}) / (256×256).`, notes: "The paper reports generator token length 286 for the P2 multi-scale configuration." });
}

add({ model: "selftok-512-no-renderer", point: "512 tokens, 32K codebook", tokens: 512, codebook: 32768, codebookSpec: "1×32768", bits: 15, bpp: rate(512, 15), PSNR: 21.86, SSIM: 0.600, LPIPS: 0.150, table: "Table 3 / Table 4", source: papers.selftok, rateDerivation: "512 × log2(32768) / (256×256).", notes: "No one-step renderer; the paper does not report rFID for this ablation." });
add({ model: "selftok-512-no-renderer", point: "512 tokens, 64K codebook", tokens: 512, codebook: 65536, codebookSpec: "1×65536", bits: 16, bpp: rate(512, 16), PSNR: 22.12, SSIM: 0.618, LPIPS: 0.135, table: "Table 3", source: papers.selftok, rateDerivation: "512 × log2(65536) / (256×256).", notes: "Codebook-size ablation without the one-step renderer; no rFID reported." });
add({ model: "selftok-1024-no-renderer", point: "1024 tokens, 32K codebook", tokens: 1024, codebook: 32768, codebookSpec: "1×32768", bits: 15, bpp: rate(1024, 15), PSNR: 23.06, SSIM: 0.670, LPIPS: 0.119, table: "Table 4", source: papers.selftok, rateDerivation: "1024 × log2(32768) / (256×256).", notes: "No one-step renderer; the paper does not report rFID for this ablation." });

// Cosmos Table 8 evaluates height-1024 inputs; bpp is independent of width for a fixed 2D ratio.
for (const [ratio, model, metrics] of [
  [8, "cosmos-di8x8", { "COCO-1024": [3.710, 24.40, 0.704], "ImageNet-1024": [1.265, 24.48, 0.701] }],
  [16, "cosmos-di16x16", { "COCO-1024": [7.234, 20.45, 0.529], "ImageNet-1024": [2.518, 20.49, 0.518] }],
]) for (const [testset, [rf, psnr, ssim]] of Object.entries(metrics)) {
  const bits = Math.log2(64000);
  add({ model, point: `${ratio}× spatial downsampling`, testset, mode: "fixed-2d-ratio", codebook: 64000, codebookSpec: "FSQ vocabulary of 64,000", bits, bpp: spatialRate(bits, ratio), rFID: rf, PSNR: psnr, SSIM: ssim, table: "Table 8", source: papers.cosmos, rateDerivation: `For fixed ${ratio}×${ratio} downsampling, N/(H×W)=1/${ratio ** 2}; bpp=log2(64000)/${ratio ** 2}.`, notes: "Paper evaluation uses height 1024; width may vary with aspect ratio." });
}

// Open-MAGVIT2 Table 6: two codebooks, resized and native-resolution evaluations.
for (const [codebook, model, values] of [
  [16384, "open-magvit2-pt-16k", { "COCO-256": [7.93, 22.21, 0.62], "ImageNet-256": [2.55, 22.21, 0.62], "COCO-Native": [6.65, 21.61, 0.57], "ImageNet-Native": [1.39, 21.74, 0.56] }],
  [262144, "open-magvit2-pt-262k", { "COCO-256": [6.76, 22.31, 0.65], "ImageNet-256": [1.67, 22.70, 0.64], "COCO-Native": [5.10, 22.18, 0.60], "ImageNet-Native": [0.78, 22.24, 0.59] }],
]) for (const [testset, [rf, psnr, ssim]] of Object.entries(values)) {
  const bits = Math.log2(codebook);
  add({ model, point: `16× downsampling, ${codebook / 1024}K`, testset, mode: "fixed-2d-ratio", codebook, codebookSpec: `LFQ 2^${bits}`, bits, bpp: spatialRate(bits, 16), rFID: rf, PSNR: psnr, SSIM: ssim, table: "Table 6", source: papers.openmagvit, rateDerivation: `For fixed 16×16 downsampling, bpp=log2(${codebook})/256, independent of input resolution.`, notes: "Large-scale-pretrained tokenizer; native-resolution rows remain separate from resized-256 rows." });
}
add({ model: "open-magvit2-in1k-128", point: "16×16 grid at 128×128", testset: "ImageNet-128", tokens: 256, codebook: 262144, codebookSpec: "LFQ 2^18", bits: 18, bpp: rate(256, 18, 128 * 128), rFID: 1.18, table: "Table 3", source: papers.openmagvit, rateDerivation: "16×16 indices × 18 bits / (128×128).", notes: "Checkpoint trained and evaluated at 128×128; do not compare directly with ImageNet-256 rows." });

const finalMeasurements = [...retained, ...sweep];
const { measurementHeaders, series } = applySeriesSchema(models, finalMeasurements, measurementData.headers);
const sortedModels = models.sort((a, b) => a.Family.localeCompare(b.Family) || a.Model.localeCompare(b.Model));
const sortedTestsets = testsets.sort((a, b) => a.Testset.localeCompare(b.Testset));
await fs.writeFile(new URL("models.csv", ROOT), toCSV(modelData.headers, sortedModels));
await fs.writeFile(new URL("testsets.csv", ROOT), toCSV(testsetData.headers, sortedTestsets));
await fs.writeFile(new URL("measurements.csv", ROOT), toCSV(measurementHeaders, finalMeasurements));
await fs.writeFile(new URL("series.csv", ROOT), toCSV(SERIES_HEADERS, series));

console.log(JSON.stringify({ models: sortedModels.length, testsets: sortedTestsets.length, addedMeasurements: sweep.length, totalMeasurements: retained.length + sweep.length }, null, 2));
