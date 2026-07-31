import fs from "node:fs/promises";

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
  for (const [index, values] of rows.entries()) {
    if (values.length !== headers.length) throw new Error(`CSV width mismatch at data row ${index + 1}: ${values.length} != ${headers.length}`);
  }
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index].trim()])));
}

function unique(rows, key) {
  const values = rows.map((row) => row[key]);
  if (new Set(values).size !== values.length) throw new Error(`${key} contains duplicates`);
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

const models = parseCSV(await fs.readFile(new URL("models.csv", ROOT), "utf8"));
const series = parseCSV(await fs.readFile(new URL("series.csv", ROOT), "utf8"));
const measurements = parseCSV(await fs.readFile(new URL("measurements.csv", ROOT), "utf8"));
const testsets = parseCSV(await fs.readFile(new URL("testsets.csv", ROOT), "utf8"));
const recentWorks = parseCSV(await fs.readFile(new URL("recent-works.csv", ROOT), "utf8"));

unique(models, "Model_ID");
unique(series, "Series_ID");
unique(measurements, "Measurement_ID");
unique(testsets, "Testset");

for (const [name, rows] of Object.entries({ models, series, measurements, testsets, recentWorks })) {
  for (const [index, row] of rows.entries()) {
    for (const [field, value] of Object.entries(row)) {
      if (!field.endsWith("URL") || !value) continue;
      let protocol = "";
      try { protocol = new URL(value).protocol; } catch {}
      requireCondition(["http:", "https:"].includes(protocol),
        `${name} row ${index + 2} has invalid ${field}: ${value}`);
    }
  }
}

const modelMap = new Map(models.map((row) => [row.Model_ID, row]));
const seriesMap = new Map(series.map((row) => [row.Series_ID, row]));
const testsetMap = new Map(testsets.map((row) => [row.Testset, row]));
const evidenceStates = new Set(["reported", "reproduced-upstream", "reproduced-by-us"]);

for (const model of models) {
  requireCondition(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(model.Model_ID), `Invalid Model_ID: ${model.Model_ID}`);
  requireCondition(Boolean(model.Model), `${model.Model_ID} lacks a concrete model name`);
  requireCondition(Boolean(model.Family), `${model.Model_ID} lacks a model family`);
  requireCondition(/^20\d{2}$/.test(model.Year), `${model.Model_ID} lacks a valid publication year`);
  requireCondition(Boolean(model.Paper_URL), `${model.Model_ID} lacks a paper URL`);
}

for (const row of measurements) {
  requireCondition(modelMap.has(row.Model_ID), `${row.Measurement_ID} references missing model ${row.Model_ID}`);
  requireCondition(seriesMap.has(row.Series_ID), `${row.Measurement_ID} references missing series ${row.Series_ID}`);
  requireCondition(
    seriesMap.get(row.Series_ID).Family === modelMap.get(row.Model_ID).Family,
    `${row.Measurement_ID} crosses family boundary via ${row.Series_ID}`,
  );
  requireCondition(testsetMap.has(row.Testset), `${row.Measurement_ID} references missing testset ${row.Testset}`);
  requireCondition(evidenceStates.has(row.Evidence_Status), `${row.Measurement_ID} has invalid evidence ${row.Evidence_Status}`);
  requireCondition(row.Hidden === "true" || row.Hidden === "false", `${row.Measurement_ID} has invalid Hidden value ${row.Hidden}`);
  const testset = testsetMap.get(row.Testset);
  if (row.bpp && row.Tokens && row.Bits_Per_Token_Nominal && testset.Input_Width && testset.Input_Height) {
    const computed = Number(row.Tokens) * Number(row.Bits_Per_Token_Nominal) /
      (Number(testset.Input_Width) * Number(testset.Input_Height));
    requireCondition(Math.abs(computed - Number(row.bpp)) < 1.1e-6, `${row.Measurement_ID} bpp mismatch: ${computed} vs ${row.bpp}`);
  }
  if (row.bpp) requireCondition(Boolean(row.Rate_Source), `${row.Measurement_ID} has bpp without Rate_Source`);
}

for (const row of series) {
  requireCondition(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.Series_ID), `Invalid Series_ID: ${row.Series_ID}`);
  requireCondition(Boolean(row.Series), `${row.Series_ID} lacks a series name`);
  requireCondition(Boolean(row.Family), `${row.Series_ID} lacks a family`);
  requireCondition(row.Hidden === "true" || row.Hidden === "false", `${row.Series_ID} has invalid Hidden value ${row.Hidden}`);
  const linked = measurements.filter((measurement) => measurement.Series_ID === row.Series_ID);
  requireCondition(linked.length > 0, `${row.Series_ID} is not referenced by any measurement`);
  if (row.Hidden === "true")
    requireCondition(linked.every((measurement) => measurement.Hidden === "true"), `${row.Series_ID} is hidden but contains visible points`);
}

const hiddenRows = measurements.filter((row) => row.Hidden === "true");
const isExpectedHiddenAblation = (row) => /^titok-[sbl]-prelim$/.test(row.Model_ID) ||
  /^reported-recent-00[1-4]$/.test(row.Measurement_ID) ||
  /^reported-recent-02[3-6]$/.test(row.Measurement_ID) ||
  row.Measurement_ID === "reported-recent-033" ||
  /^reported-recent-(03[5-9]|04[0-9])$/.test(row.Measurement_ID) ||
  /^reported-sweep-01[2-5]$/.test(row.Measurement_ID) ||
  /^reported-sweep-0(39|40|4[6-8])$/.test(row.Measurement_ID);
requireCondition(hiddenRows.length === 54, `Expected 54 hidden ablation rows, found ${hiddenRows.length}`);
requireCondition(hiddenRows.every(isExpectedHiddenAblation), "Only audited ablation rows may be hidden");

for (const testset of testsets) {
  for (const field of ["Testset", "Dataset", "Resolution_Policy"])
    requireCondition(Boolean(testset[field]), `${testset.Testset || "Unnamed testset"} lacks ${field}`);
}

const counts = measurements.reduce((acc, row) => {
  acc[row.Evidence_Status] = (acc[row.Evidence_Status] || 0) + 1;
  return acc;
}, {});

requireCondition(counts.reported >= 34, `Expected at least 34 reported rows, found ${counts.reported}`);
requireCondition(!counts["reproduced-upstream"], "Upstream benchmark rows are not part of this catalog");
requireCondition(
  measurements.filter((row) => row.Evidence_Status === "reported").every((row) => row.Source_Method === "Manual"),
  "Paper-reported rows must use the Manual ingestion path",
);
const recentReportedRows = measurements.filter((row) => row.Measurement_ID.startsWith("reported-recent-"));
requireCondition(recentReportedRows.every((row) => row.Source_URL && row.Paper_Table),
  "Recent paper-reported rows must include an original-paper URL and table/section locator");
requireCondition(recentReportedRows.filter((row) => row.bpp).every((row) =>
  row.Rate_Source && row.Rate_Source_URL && row.Rate_Derivation && row.Bits_Per_Token_Nominal),
  "Recent paper-reported rows with bpp must include a complete nominal-rate derivation");
console.log(JSON.stringify({
  models: models.length,
  series: series.length,
  measurements: measurements.length,
  testsets: testsets.length,
  recentWorks: recentWorks.length,
  evidence: counts,
  validation: "passed",
}, null, 2));
