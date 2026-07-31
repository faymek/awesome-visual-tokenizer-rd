# Contributing to Visual Tokenizer R–D Index

Thanks for helping make visual tokenizer comparisons more transparent.

## Add or correct a model

1. Add or update one stable configuration in `models.csv`.
2. Split architecture variants when parameter count or quantizer design differs; keep token-budget sweeps in `measurements.csv`.
3. Cite parameter scope and source. Leave license fields blank until verified from an official source.

## Add or correct a measurement

1. Add one operating point to `measurements.csv` and link an existing `Model_ID` and `Testset`.
2. Set `Evidence_Status` to exactly `reported`, `reproduced-upstream`, or `reproduced-by-us`.
3. Record the ingestion path in `Source_Method`, for example `Manual`, `Upstream benchmark`, or `Project run`.
4. Prefer a primary paper, official appendix, benchmark repository, or project run artifact as the source.
5. For dynamic tokenizers, use `Token_Count_Mode=dynamic` and record the available `Tokens_Min`, `Tokens_Max`, and/or `Tokens_Mean` rather than forcing one fixed token count.
6. For multi-codebook tokenizers, record `Codebook_Size`, `Num_Codebooks`, and a readable `Codebook_Spec`.
7. Leave unknown metrics blank. Do not infer values from a plot unless `Notes` marks them as digitized/estimated.

## Add or correct a testset

Add a row to `testsets.csv` using the same user-facing `Testset` value referenced by measurements, such as `ImageNet-256` or `COCO-1024`. Record the dataset, resolution policy, and evaluation details. Do not introduce a second protocol or comparison-group identifier.

## Add a recent paper without chart-ready metrics

Add it to `recent-works.csv` when the primary paper is verified but the RD fields are incomplete or not comparable. Use the official proceedings page for peer-reviewed work and the canonical arXiv abstract page for preprints. Keep `Contribution` descriptive and avoid unqualified “state of the art” claims.

## Comparison rules

- Do not call two scores directly comparable when dataset, image resolution, preprocessing, metric implementation, or decoder configuration differs.
- Do not compare or rank different `Evidence_Status` values by default.
- Keep reconstruction (`rFID`, PSNR, SSIM, LPIPS), generation, and understanding metrics separate.
- Parameter counts should state whether they cover the encoder, decoder, quantizer, and/or second-stage prior; use `Notes` when the paper's definition differs.
- Latency is milliseconds per image; memory is peak MB; utilization is a fraction in `[0,1]`. Record hardware, batch size, precision, and software environment in `Notes` or the linked testset definition.
- `Encoder_GMACs` and `Decoder_GMACs` cover reconstruction compute only; do not mix them with training FLOPs or generator-prior compute.

## Site changes

The site uses plain HTML, CSS, and JavaScript so GitHub Pages can publish it without a framework build. Keep the page usable on mobile and preserve keyboard-accessible form controls.

Before submitting, run both validators and serve the repository over HTTP to confirm that the image and video CSV layers load:

```bash
node scripts/validate-data.mjs
node scripts/validate-video-data.mjs
```

For video-tokenizer contributions, edit the corresponding `video-*.csv` layer. Record temporal and spatial compression factors separately. Do not translate a continuous latent tensor into a nominal bit rate, and do not compare rFVD values across different source protocols as if they came from one implementation.
