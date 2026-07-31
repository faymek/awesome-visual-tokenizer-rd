# Visual Tokenizer R–D Index

### A rate–distortion view of visual tokenizers.

This repository collects author-reported results for image and video tokenizers and organizes them around representation rate, reconstruction quality, and efficiency.

The goal is not to establish a definitive leaderboard, but to offer a useful perspective on a basic question:

> How much visual information can a tokenizer preserve under a limited token budget and code space?

**[Explore the visual tokenizer index →](https://faymek.github.io/awesome-visual-tokenizer-rd/)** · [Browse the data](#data) · [Contribute](CONTRIBUTING.md)

<p align="center">
  <img src="assets/hero-rate-distortion-grid.webp" alt="A visual scene divided into an 8 by 8 token grid" width="680">
</p>

> [!IMPORTANT]
> Most values are transcribed from papers, supplementary material, official repositories, and benchmark pages. Because datasets, preprocessing, clip sampling, and metric implementations vary, this index should be used as a research reference rather than a protocol-controlled leaderboard.

## Why rate–distortion?

Visual tokenizers are often compared using reconstruction or generation scores alone. These scores are incomplete without the representation rate required to achieve them.

From a rate–distortion perspective, a finite token budget and code space limit how much information can pass through the bottleneck. Fewer tokens can make generation and downstream modeling more efficient, but they also place a tighter ceiling on reconstruction fidelity. Looking at rate and distortion together helps distinguish compression improvements from results obtained with a larger representation budget.

The index makes this trade-off visible while keeping the underlying evaluation conditions and missing information attached to each result.

## What the index provides

- An interactive explorer for image and video tokenizer operating points.
- Reconstruction metrics including rFID, rFVD, PSNR, SSIM, and LPIPS.
- A reproducible nominal `bpp` proxy for discrete representations when the required rate metadata is available.
- Model design, parameter count, token layout, quantizer, code-space, and evaluation metadata.
- Source links and explicit rate derivations for individual measurements.
- Visible gaps when a rate or metric cannot be derived safely.

The catalog includes grid-based tokenizers, compact 1D sequences, residual and multi-codebook quantization, adaptive token allocation, continuous latents, and causal video tokenizers. The broader research radar also records relevant methods whose results are not yet safe to place on a common rate–distortion chart.

## Current coverage

| Modality | Model configurations | Operating points | Evaluation contexts |
|---|---:|---:|---:|
| Image | 67 | 167 total / 113 visible | 10 |
| Video | 47 | 77 | 19 |

These counts describe the current source tables, not a claim of exhaustive coverage. A model may appear more than once when a paper reports distinct tokenizer configurations, code spaces, or causal variants.

## Nominal information-rate proxy

For `N` discrete tokens drawn from a code space of size `|C|`, the index uses the maximum-entropy uniform-coding proxy.

For an image with spatial resolution `H × W`:

```text
bpp = N × log₂|C| / (H × W)
```

For a video with `T` source frames:

```text
bpp = N × log₂|C| / (T × H × W)
```

Tokenizer training often encourages broad codebook utilization, so treating each token as `log₂|C|` bits provides a transparent proxy for the information capacity of the discrete bottleneck. Non-uniform symbol frequencies and spatial or temporal dependencies may reduce the entropy-coded rate of an actual bitstream. When an effective entropy-coded rate is reported, it is kept separate from nominal `bpp`.

### Causal video tokenizers

For a causal tokenizer with temporal compression factor `t`, the first frame is encoded without temporal compression. A clip of `T` frames therefore produces

```text
1 + ceil((T - 1) / t)
```

latent time steps. For example, 17 source frames at 4× temporal compression produce 5 latent time steps: one for the first frame and four for the remaining 16 frames.

Nominal `bpp` is intentionally left blank for continuous latents, ambiguous aggregate code spaces, and papers that report only token-to-pixel ratios. Missing rate metadata is not replaced by an estimate.

## Reading the comparisons

A line in the explorer connects operating points only when they belong to the same declared series. Even then, comparisons remain meaningful only under compatible evaluation conditions.

Before interpreting a result, check:

- dataset and input resolution;
- image or clip preprocessing;
- number of frames and sample FPS;
- causal versus noncausal encoding;
- metric implementation and feature extractor;
- whether the rate is nominal or entropy-coded;
- whether the value is paper-reported or independently reproduced.

In particular, rFID and rFVD values from different papers should not automatically be read as a single ranking.

## Data

The website reads normalized CSV files directly, so the public tables are also the project data interface.

### Image tokenizers

| File | Contents |
|---|---|
| [`models.csv`](models.csv) | Concrete model configurations and tokenizer metadata |
| [`series.csv`](series.csv) | Groups of operating points that may form an RD curve |
| [`measurements.csv`](measurements.csv) | Rates, reconstruction metrics, provenance, and system measurements |
| [`testsets.csv`](testsets.csv) | Dataset and resolution contexts |
| [`recent-works.csv`](recent-works.csv) | Broader source-checked research radar |

### Video tokenizers

| File | Contents |
|---|---|
| [`video-models.csv`](video-models.csv) | Continuous and discrete video tokenizer configurations |
| [`video-series.csv`](video-series.csv) | Coherent video checkpoint and rate sweeps |
| [`video-measurements.csv`](video-measurements.csv) | Video reconstruction metrics and rate derivations |
| [`video-testsets.csv`](video-testsets.csv) | Clip shape, sampling, and evaluation contexts |
| [`video-recent-works.csv`](video-recent-works.csv) | Foundational and recent video tokenizer work |

Stable IDs connect models, series, measurements, and testsets. Blank values are intentional: unknown metadata should remain unknown until a primary source supports it.

The root-level `image-tokenizers.csv` and `DiscreteTok.csv` files are retained as historical seed snapshots. The website and validators use the normalized tables listed above.

## Run locally

The explorer is a static website and does not require a build step. Browsers block CSV loading from `file://`, so serve the repository from a local HTTP server:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Validate the data

Run both validators before submitting a change:

```bash
node scripts/validate-data.mjs
node scripts/validate-video-data.mjs
```

The validators check stable identifiers, foreign-key relationships, evidence vocabulary, source provenance, series-family consistency, compression factors, and nominal rate arithmetic where the required inputs are available.

The optional landing-page image utilities require Pillow:

```bash
python3 -m pip install -r requirements-dev.txt
```

## Roadmap

- [x] Interactive image-tokenizer explorer
- [x] Video-tokenizer catalog
- [x] Source-level rate derivations
- [ ] Expand coverage of image and video tokenizers
- [ ] Add compute, latency, and parameter comparisons
- [ ] Improve evaluation-protocol annotations
- [ ] Add community-contributed model cards

## Contributing

Corrections and additions are welcome. The most useful contributions include:

- missing tokenizer configurations or operating points;
- corrections backed by a paper, appendix, or official repository;
- clearer evaluation-protocol annotations;
- parameter, compute, memory, and latency measurements;
- model cards that explain architecture choices and limitations.

Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a pull request. New measurements should preserve the distinction between reported values, upstream reproductions, and results reproduced by this project.

## Citation

If this index is useful in your research, report, or project, please link to the repository or cite it as:

```bibtex
@misc{visual_tokenizer_rd_index,
  title        = {Visual Tokenizer R--D Index},
  author       = {Feng, Faymek and Contributors},
  year         = {2026},
  url          = {https://github.com/faymek/awesome-visual-tokenizer-rd},
  note         = {Accessed: YYYY-MM-DD}
}
```

## Related paper

The rate–distortion perspective behind this index is developed in our paper
[*Revisiting Discrete Image Tokenization from a Rate-Distortion Perspective*](<Revisiting Discrete Image Tokenization from a Rate-Distortion Perspective.pdf>),
accepted at [ChinaMM 2026](https://chinamm.csig.org.cn/2026/). A public proceedings URL was not available when this repository was prepared and will be added once released.

## License and attribution

Website code, repository-authored content, and the curated CSV compilation are released under the [`MIT License`](LICENSE). Paper-reported values remain attributable to their original sources.

This repository extends the paper's perspective to a source-aware index of image and video tokenizers; it does not claim controlled reproduction of all reported results.
