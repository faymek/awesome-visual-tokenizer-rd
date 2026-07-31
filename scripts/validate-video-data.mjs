import fs from "node:fs/promises";

const ROOT = new URL("../", import.meta.url);

function parseCSV(text, name) {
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
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else field += char;
  }
  if (quoted) throw new Error(`${name} has an unterminated quoted field`);
  if (field || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift().map((header) => header.trim());
  return rows.map((values, index) => {
    if (values.length !== headers.length)
      throw new Error(`${name} row ${index + 2} has ${values.length} fields; expected ${headers.length}`);
    return Object.fromEntries(headers.map((header, column) => [header, values[column].trim()]));
  });
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function unique(rows, key, name) {
  const values = rows.map((row) => row[key]);
  requireCondition(new Set(values).size === values.length, `${name}.${key} contains duplicates`);
}

const load = async (name) => parseCSV(await fs.readFile(new URL(name, ROOT), "utf8"), name);
const [models, series, measurements, testsets, recentWorks] = await Promise.all([
  load("video-models.csv"),
  load("video-series.csv"),
  load("video-measurements.csv"),
  load("video-testsets.csv"),
  load("video-recent-works.csv"),
]);

unique(models, "Model_ID", "video-models.csv");
unique(series, "Series_ID", "video-series.csv");
unique(measurements, "Measurement_ID", "video-measurements.csv");
unique(testsets, "Testset", "video-testsets.csv");
unique(recentWorks, "Model", "video-recent-works.csv");

for (const [name, rows] of Object.entries({ models, series, measurements, testsets, recentWorks })) {
  for (const [index, row] of rows.entries()) {
    for (const [field, value] of Object.entries(row)) {
      if (!field.endsWith("URL") || !value) continue;
      let protocol = "";
      try { protocol = new URL(value).protocol; } catch {}
      requireCondition(["http:", "https:"].includes(protocol),
        `video-${name} row ${index + 2} has invalid ${field}: ${value}`);
    }
  }
}

const modelMap = new Map(models.map((row) => [row.Model_ID, row]));
const seriesMap = new Map(series.map((row) => [row.Series_ID, row]));
const testsetMap = new Map(testsets.map((row) => [row.Testset, row]));
const evidenceStates = new Set(["reported", "reproduced-upstream", "reproduced-by-us"]);

for (const model of models) {
  requireCondition(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(model.Model_ID), `Invalid Model_ID: ${model.Model_ID}`);
  requireCondition(model.Model && model.Family && /^20\d{2}$/.test(model.Year), `${model.Model_ID} lacks identity metadata`);
  requireCondition(Boolean(model.Paper_URL), `${model.Model_ID} lacks a paper URL`);
  requireCondition(["video", "image+video"].includes(model.Modality), `${model.Model_ID} has invalid modality`);
  requireCondition(["continuous", "discrete"].includes(model.Representation_Class), `${model.Model_ID} has invalid representation class`);
  requireCondition(["true", "false"].includes(model.Causal), `${model.Model_ID} has invalid Causal value`);
}

for (const item of series) {
  requireCondition(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.Series_ID), `Invalid Series_ID: ${item.Series_ID}`);
  requireCondition(["true", "false"].includes(item.Hidden), `${item.Series_ID} has invalid Hidden value`);
}

for (const row of measurements) {
  requireCondition(modelMap.has(row.Model_ID), `${row.Measurement_ID} references missing model ${row.Model_ID}`);
  requireCondition(seriesMap.has(row.Series_ID), `${row.Measurement_ID} references missing series ${row.Series_ID}`);
  requireCondition(testsetMap.has(row.Testset), `${row.Measurement_ID} references missing testset ${row.Testset}`);
  requireCondition(seriesMap.get(row.Series_ID).Family === modelMap.get(row.Model_ID).Family,
    `${row.Measurement_ID} crosses a family boundary`);
  requireCondition(evidenceStates.has(row.Evidence_Status), `${row.Measurement_ID} has invalid evidence state`);
  requireCondition(["true", "false"].includes(row.Hidden), `${row.Measurement_ID} has invalid Hidden value`);
  requireCondition(row.Source_URL && row.Paper_Table, `${row.Measurement_ID} lacks source provenance`);

  const factorFields = [row.Temporal_Compression, row.Spatial_Compression_H, row.Spatial_Compression_W];
  const factors = factorFields.map(Number);
  if (factorFields.every((value) => value !== "") && factors.every(Number.isFinite)) {
    const total = factors.reduce((product, value) => product * value, 1);
    requireCondition(Math.abs(total - Number(row.Total_Subsampling)) < 1e-9,
      `${row.Measurement_ID} has inconsistent Total_Subsampling`);
    if (row.Nominal_Bits_Per_Pixel) {
      const bitsPerToken = Number(row.Bits_Per_Token_Nominal);
      const inputFrames = Number(row.Input_Frames);
      const inputWidth = Number(row.Input_Width);
      const inputHeight = Number(row.Input_Height);
      let expected = bitsPerToken / total;

      const hasFiniteClipShape = [row.Input_Frames, row.Input_Width, row.Input_Height]
        .every((value) => value !== "");
      if (hasFiniteClipShape && [inputFrames, inputWidth, inputHeight].every(Number.isFinite)) {
        const model = modelMap.get(row.Model_ID);
        const temporalTokens = model.Causal === "true"
          ? 1 + Math.ceil((inputFrames - 1) / factors[0])
          : Math.ceil(inputFrames / factors[0]);
        const heightTokens = Math.ceil(inputHeight / factors[1]);
        const widthTokens = Math.ceil(inputWidth / factors[2]);
        expected = temporalTokens * heightTokens * widthTokens * bitsPerToken
          / (inputFrames * inputHeight * inputWidth);
      }

      requireCondition(Math.abs(expected - Number(row.Nominal_Bits_Per_Pixel)) < 1e-9,
        `${row.Measurement_ID} has inconsistent nominal video rate`);
    }
  }
}

console.log(JSON.stringify({
  models: models.length,
  series: series.length,
  measurements: measurements.length,
  testsets: testsets.length,
  recentWorks: recentWorks.length,
  validation: "passed",
}, null, 2));
