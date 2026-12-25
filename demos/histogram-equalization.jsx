// demos/histogram-equalization.jsx — spread a washed-out image's tones.
// Build the intensity histogram, integrate it into a CDF, and use that CDF as a
// transfer curve that remaps each pixel so the output histogram is roughly flat.
// A CLIP LIMIT clips tall histogram bins before equalizing (the CLAHE idea) to
// avoid over-amplifying noise. Real histogram -> CDF -> remap; the before/after
// images, histograms, and the transfer curve are all computed from the pixels.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const W = 720, H = 440, IW = 72, IH = 45, BINS = 64;
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(rng) { let u = 0, v = 0; while (u === 0) u = rng(); while (v === 0) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const clamp = (v) => Math.max(0, Math.min(1, v)), binOf = (v) => Math.floor(clamp(v) * (BINS - 1));

// A few soft shapes, squeezed into a narrow band of grays. In the "shadow" scene a narrow strip on the right is much darker.
function makeImage(seed, contrast, scene) {
  const rng = mulberry32(seed), img = Array.from({ length: IH }, () => new Array(IW).fill(0));
  const blobs = Array.from({ length: 7 }, (_, i) => ({ cx: (i + 0.5) * IW / 7, cy: 8 + rng() * (IH - 16), r: 4 + rng() * 5, a: (i % 2 ? -1 : 1) * (0.5 + rng() * 0.5) }));
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) { let v = 0; for (const b of blobs) v += b.a * Math.exp(-((((x - b.cx) ** 2 + (y - b.cy) ** 2) / (2 * b.r * b.r)) ** 2)); img[y][x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
    const n = (img[y][x] - lo) / (hi - lo) - 0.5;
    img[y][x] = scene === "shadow" ? (x < IW * 0.75 ? 0.72 : 0.16) + n * contrast * 0.6 : 0.5 + n * contrast;
    img[y][x] = clamp(img[y][x] + gauss(rng) * 0.01);
  }
  return img;
}

// The transfer curve of one rectangle: its histogram, clipped if asked, then summed up.
function curveOf(img, x0, y0, x1, y1, clip) {
  const h = new Array(BINS).fill(0); let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { h[binOf(img[y][x])]++; n++; }
  if (clip < 1) { const limit = Math.max(1, clip * n / 8); let extra = 0; for (let i = 0; i < BINS; i++) if (h[i] > limit) { extra += h[i] - limit; h[i] = limit; } for (let i = 0; i < BINS; i++) h[i] += extra / BINS; }
  let acc = 0; return h.map((v) => (acc += v) / n);
}
function equalize(img, clip, local) {
  if (!local) { const cdf = curveOf(img, 0, 0, IW, IH, clip); return { out: img.map((r) => r.map((v) => cdf[binOf(v)])), cdf }; }
  // CLAHE: one curve per tile, blended between the four nearest tile centers so no seams appear
  const nx = 6, ny = 3, tw = IW / nx, th = IH / ny, t = Array.from({ length: ny }, (_, j) => Array.from({ length: nx }, (_, i) => curveOf(img, i * tw, j * th, (i + 1) * tw, (j + 1) * th, clip)));
  const out = img.map((row, y) => row.map((v, x) => {
    const u = Math.max(0, Math.min(nx - 1, (x + 0.5) / tw - 0.5)), w = Math.max(0, Math.min(ny - 1, (y + 0.5) / th - 0.5)), i = Math.min(nx - 2, Math.floor(u)), j = Math.min(ny - 2, Math.floor(w)), a = u - i, b = w - j, q = binOf(v);
    return (t[j][i][q] * (1 - a) + t[j][i + 1][q] * a) * (1 - b) + (t[j + 1][i][q] * (1 - a) + t[j + 1][i + 1][q] * a) * b;
  }));
  return { out, cdf: null };
}
const histOf = (img) => { const h = new Array(BINS).fill(0); for (const r of img) for (const v of r) h[binOf(v)]++; return h; };
// average contrast inside small patches, so a bright half next to a dark half does not count as detail
function detail(img, from = 0) { let s = 0, n = 0; for (let y = 0; y < IH; y += 9) for (let x = from; x < IW; x += 9) { const p = []; for (let j = y; j < y + 9; j++) for (let i = x; i < x + 9; i++) p.push(img[j][i]); const m = p.reduce((a, b) => a + b, 0) / p.length; s += Math.sqrt(p.reduce((a, b) => a + (b - m) ** 2, 0) / p.length); n++; } return s / n; }
// pixel-to-pixel jitter that is left after removing the local slope: mostly noise
function grain(img) { const d = []; for (let y = 0; y < IH; y++) for (let x = 1; x < IW - 1; x++) d.push(Math.abs(img[y][x] - (img[y][x - 1] + img[y][x + 1]) / 2)); d.sort((a, b) => a - b); return d[d.length >> 1]; }

function HistogramEqualizationDemo() {
  const canvasRef = _useRef(null);
  const [scene, setScene] = _useState("flat");
  const [contrast, setContrast] = _useState(0.3);
  const [clip, setClip] = _useState(1);
  const [local, setLocal] = _useState(false);
  const [seed, setSeed] = _useState(3);
  const { img, out, cdf, m } = _useMemo(() => {
    const img = makeImage(seed, contrast, scene), { out, cdf } = equalize(img, clip, local);
    return { img, out, cdf, m: { before: detail(img), after: detail(out), dark: detail(out, IW * 0.75), noise: grain(out) / Math.max(1e-4, grain(img)) } };
  }, [seed, contrast, scene, clip, local]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const pw = 348, ph = pw * IH / IW, x2 = W - pw;
    const panel = (ox, grid, title) => {
      ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "left"; ctx.fillText(title, ox, 10);
      const off = document.createElement("canvas"); off.width = IW; off.height = IH; window.paintPixels(off.getContext("2d"), IW, IH, 1, (i) => clamp(grid[(i / IW) | 0][i % IW]) * 255);
      ctx.imageSmoothingEnabled = false; ctx.drawImage(off, ox, 18, pw, ph);
    };
    panel(0, img, "BEFORE"); panel(x2, out, local ? "AFTER, EACH REGION ON ITS OWN" : "AFTER, ONE CURVE FOR ALL PIXELS");
    const top = 18 + ph + 26, bot = H - 26;
    const bars = (ox, h, col, title) => {
      ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "left"; ctx.fillText(title, ox, top - 8);
      const a = window.drawAxes(ctx, [ox + 16, top, ox + pw - 16, bot], { x: [0, 1], xTicks: [0, 0.5, 1], xFmt: (v) => (v === 0 ? "black" : v === 1 ? "white" : "gray") }), mx = Math.max(...h);
      ctx.fillStyle = col; h.forEach((v, i) => { const x = a.sx(i / BINS); ctx.fillRect(x, bot - (v / mx) * (bot - top - 4), (pw - 32) / BINS - 0.6, (v / mx) * (bot - top - 4)); });
      return a;
    };
    const a = bars(0, histOf(img), "rgba(96,165,250,0.75)", "HOW MANY PIXELS HAVE EACH GRAY, BEFORE"); bars(x2, histOf(out), "rgba(168,85,247,0.8)", "AFTER");
    if (cdf) { ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); cdf.forEach((v, i) => ctx.lineTo(a.sx((i + 0.5) / BINS), bot - v * (bot - top - 4))); ctx.stroke(); }
  }, [img, out, cdf, local]);

  const stage = (<canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />);

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// PICTURE" value={scene} onChange={setScene} options={[{ value: "flat", label: "Washed out" }, { value: "shadow", label: "Partly in shadow" }]} />
      <Slider label="// SOURCE CONTRAST" min={0.02} max={0.9} step={0.02} value={contrast} onChange={setContrast}
        help="How wide the band of grays is. At 0.02 there is almost only noise left." />
      <Toggle label="// LOCAL REGIONS" value={local} onChange={setLocal}
        help="Give every region of the picture its own curve and blend between them. Together with the clip limit this is CLAHE." />
      <Slider label="// CLIP LIMIT" min={0.1} max={1} step={0.05} value={clip} onChange={setClip} tone="violet"
        help="Cuts off tall bars before the curve is built, so it can never get too steep. 1 means no limit." />
      <DemoButton onClick={() => setSeed(s => s + 1)} primary>NEW PICTURE</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="DETAIL BEFORE" value={m.before.toFixed(3)} accent="#60a5fa" />
        <StatReadout label="DETAIL AFTER" value={m.after.toFixed(3)} accent="#a855f7" />
        <StatReadout label="DETAIL IN THE RIGHT QUARTER" value={m.dark.toFixed(3)} accent="#34d399" />
        <StatReadout label="NOISE AMPLIFIED" value={m.noise.toFixed(1) + "×"} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "pixels before" }, { color: "#a855f7", label: "pixels after" }, { color: "#34d399", label: "the curve: old gray to new gray" }]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        A washed-out image has all its pixels crammed into a narrow band of grays, so
        its histogram is a tall, skinny spike. <b>Histogram equalization</b> fixes
        this by using the <b>cumulative distribution</b> of the image itself, the
        green CDF curve, as a <b>transfer function</b>: each input intensity is
        mapped to its percentile.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Tones that are common get stretched apart, so more contrast where it
          matters.
        </DemoLI>
        <DemoLI>
          Tones that are rare get squeezed together, and the output histogram comes
          out roughly <b>flat</b>, using the full range.
        </DemoLI>
        <DemoLI>
          A picture with little contrast gains most, because its histogram leaves most
          of the range unused.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Two problems remain, and <b>CLAHE</b> solves both. It works on small{" "}
        <b>regions</b>, so a dark corner gets its own curve. And it{" "}
        <b>clips</b> tall bars first, which limits how steep the curve can get and so
        how much noise is amplified.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Histogram equalization is a staple of image preprocessing: it standardizes lighting before
        feature extraction and is routine in medical imaging (X-ray/CT), satellite and microscopy
        imagery, low-light photography, and thermal cameras. CLAHE specifically is the default contrast
        enhancer in OpenCV and shows up as a normalization step before
        <a href={`${window.__DM_BASE || "../../"}visualize/edge-detection/`}> edge detection</a> or feeding
        images to a CNN, so the model sees consistent contrast regardless of the capture conditions.
      </DemoP>
      <DemoP>
        The underlying trick, pushing a distribution through its own CDF to make it uniform,
        is the
        <b> probability integral transform</b>, the exact same identity behind inverse-transform sampling
        and quantile normalization in statistics and ML pipelines. It's a clean example of an
        information-preserving, monotonic remap: it never reorders pixel brightness, it just re-spaces it.
        The caveat is that it's global and can exaggerate noise, which is precisely why local, clip-limited
        variants exist.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Histogram Equalization"
      subtitle="Stretch the grays that many pixels share. Hidden detail appears, and so does hidden noise."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/advanced-cv/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the picture before and after. Bottom: how many pixels have each gray. The green curve translates old grays into new ones. Where it is steep, contrast grows.",
  tries: [
    { ask: "Look at the washed-out picture. What does the curve do to it?",
      set: { "// PICTURE": "Washed out", "// SOURCE CONTRAST": 0.3 }, do: [], after: 300, check: ["DETAIL AFTER > 0.1"],
      see: "Shapes appear that you could hardly see before. Detail grows about five times.",
      why: "The curve is the running total of the histogram. Grays that many pixels share are pulled apart, and unused grays cost nothing." },
    { ask: "What if there is nothing to see? Set the contrast to 0.02.",
      set: { "// PICTURE": "Washed out", "// SOURCE CONTRAST": 0.02 }, do: [], after: 300, check: ["NOISE AMPLIFIED > 15"],
      see: "The result is strong grain, about 25 times the original noise.",
      why: "The method cannot tell noise from detail. Now lower the clip limit to 0.2: the curve may no longer get that steep, and the grain shrinks to about a tenth." },
    { ask: "A picture with a shadow on the right. Compare one curve with local regions.",
      set: { "// PICTURE": "Partly in shadow", "// SOURCE CONTRAST": 0.3, "// LOCAL REGIONS": true }, do: [], after: 300, check: ["DETAIL IN THE RIGHT QUARTER > 0.1"],
      see: "With local regions the shadow shows as much detail as the rest. With a single curve it stays almost black.",
      why: "A single curve gives the range to the majority, here the bright part. Local curves let every region use the full range." },
  ],
  math: [String.raw`T(v)=\frac{1}{N}\sum_{u\le v}h(u)`, "The new gray is the share of pixels that are as dark or darker. It sends any distribution to a nearly flat one."],
  trap: "Equalizing the three color channels separately. That changes the colors. Convert to a space with a lightness channel, such as LAB, and equalize only that.",
  say: "Histogram equalization maps each gray value through the image's own cumulative distribution. It has no parameters, but amplifies noise and ignores local differences. CLAHE does it per tile with a clip limit and blends the tiles. I use it for medical images and bad lighting, and I apply the same step in training and in production.",
};

window.mountDemo(<HistogramEqualizationDemo />);
