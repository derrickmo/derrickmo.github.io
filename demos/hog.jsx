// demos/hog.jsx — Histogram of Oriented Gradients. Compute gradient magnitude +
// orientation, bin orientations per cell (magnitude-weighted, soft-voted), and
// draw the classic HOG "spoke" glyph per cell. A block-normalize toggle shows why
// HOG is robust to lighting. Real gradients + histograms in JS.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, Toggle, StatReadout, ControlGroup, Legend,
} = window;

const W = 128, H = 160, K = 5;
const at = (x, y) => Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x));

// a simple standing-figure silhouette — the textbook HOG / pedestrian subject
function buildGray() {
  const off = document.createElement("canvas"); off.width = W; off.height = H;
  const c = off.getContext("2d");
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#3a3a3a"); g.addColorStop(1, "#101418");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = "#e8e8e8";
  c.beginPath(); c.arc(64, 34, 16, 0, Math.PI * 2); c.fill();          // head
  c.beginPath();                                                        // torso
  c.moveTo(44, 52); c.lineTo(84, 52); c.lineTo(90, 104); c.lineTo(38, 104); c.closePath(); c.fill();
  c.fillRect(30, 56, 16, 44); c.fillRect(82, 56, 16, 44);              // arms
  c.fillRect(46, 104, 14, 48); c.fillRect(68, 104, 14, 48);            // legs
  const img = c.getImageData(0, 0, W, H).data;
  const gray = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) gray[i] = (0.299 * img[i * 4] + 0.587 * img[i * 4 + 1] + 0.114 * img[i * 4 + 2]) / 255;
  return gray;
}

function HogDemo() {
  const srcRef = _useRef(null);
  const hogRef = _useRef(null);

  const [cell, setCell] = _useState(8);
  const [bins, setBins] = _useState(9);
  const [blockNorm, setBlockNorm] = _useState(true);
  const [showMag, setShowMag] = _useState(false);
  const [light, setLight] = _useState(100);   // percent of the full contrast
  const [pick, setPick] = _useState([99, 76]);
  const histRef = _useRef(null);

  const base = _useMemo(() => buildGray(), []);
  const gray = _useMemo(() => base.map((v) => v * light / 100), [base, light]);

  const { mag, ori } = _useMemo(() => {
    const mag = new Float32Array(W * H), ori = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const gx = gray[at(x + 1, y)] - gray[at(x - 1, y)];
      const gy = gray[at(x, y + 1)] - gray[at(x, y - 1)];
      mag[y * W + x] = Math.hypot(gx, gy);
      let a = Math.atan2(gy, gx) * 180 / Math.PI;      // -180..180
      a = ((a % 180) + 180) % 180;                      // unsigned 0..180
      ori[y * W + x] = a;
    }
    return { mag, ori };
  }, [gray]);

  // cell histograms (magnitude-weighted, soft-voted between adjacent bins)
  const { cells, nx, ny } = _useMemo(() => {
    const nx = Math.floor(W / cell), ny = Math.floor(H / cell);
    const binW = 180 / bins;
    const cells = [];
    for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) {
      const hist = new Float32Array(bins);
      for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) {
        const x = cx * cell + i, y = cy * cell + j;
        const m = mag[y * W + x], a = ori[y * W + x];
        const f = a / binW - 0.5;                       // soft vote between two bins
        const b0 = Math.floor(f), frac = f - b0;
        const lo = ((b0 % bins) + bins) % bins, hi = (lo + 1) % bins;
        hist[lo] += m * (1 - frac); hist[hi] += m * frac;
      }
      cells.push({ cx, cy, hist });
    }
    return { cells, nx, ny };
  }, [mag, ori, cell, bins]);

  const pc = Math.min(nx - 1, Math.floor(pick[0] / cell)), pr = Math.min(ny - 1, Math.floor(pick[1] / cell));   // the marked cell

  // left canvas: image (or gradient magnitude)
  _useEffect(() => {
    const c = srcRef.current.getContext("2d");
    let mx = 1e-6; for (let i = 0; i < W * H; i++) if (mag[i] > mx) mx = mag[i];
    window.paintPixels(c, W, H, K, (i) => (showMag ? Math.min(255, (mag[i] / mx) * 255 * 1.5) : gray[i] * 255));
  }, [gray, mag, showMag, pc, pr, cell]);

  // Block normalization: every 2 x 2 group of cells is scaled to unit length, and a cell takes part
  // in up to four of them. The small constant keeps flat areas from being blown up.
  const { view, drift } = _useMemo(() => {
    const run = (src) => {
      const out = src.map(() => new Float32Array(bins)), all = [];
      if (!blockNorm) { src.forEach((q, i) => { out[i].set(q); all.push(...q); }); return { out, all }; }
      const cnt = new Float32Array(src.length);
      for (let y = 0; y + 1 < ny; y++) for (let x = 0; x + 1 < nx; x++) { const ids = [y * nx + x, y * nx + x + 1, (y + 1) * nx + x, (y + 1) * nx + x + 1]; let s = 0; for (const i of ids) for (const v of src[i]) s += v * v; const d = Math.sqrt(s + 0.3); for (const i of ids) { cnt[i]++; for (let b = 0; b < bins; b++) { const v = src[i][b] / d; out[i][b] += v; all.push(v); } } }
      out.forEach((h, i) => { for (let b = 0; b < bins; b++) h[b] /= cnt[i] || 1; }); return { out, all };
    };
    const now = run(cells.map((q) => q.hist)), full = run(cells.map((q) => q.hist.map((v) => v * 100 / light)));
    let d = 0, s = 0; full.all.forEach((v, i) => { d += (v - now.all[i]) ** 2; s += v * v; });
    return { view: now.out, drift: Math.sqrt(d / Math.max(1e-9, s)) };
  }, [cells, nx, ny, bins, blockNorm, light]);
  const hist = view[pr * nx + pc] || view[0];

  // middle: one star per cell, drawn along the edges (across the gradient). Right: the marked cell.
  _useEffect(() => {
    const c = hogRef.current.getContext("2d"), binW = 180 / bins, half = cell / 2; c.setTransform(K, 0, 0, K, 0, 0); c.fillStyle = "#05060f"; c.fillRect(0, 0, W, H);
    const top = blockNorm ? 0.6 : 2.6 * cell * 0.5;
    view.forEach((h, i) => { const ox = (i % nx) * cell + half, oy = Math.floor(i / nx) * cell + half; for (let b = 0; b < bins; b++) { const s = Math.min(1, h[b] / top); if (s < 0.03) continue; const a = ((b + 0.5) * binW + 90) * Math.PI / 180, L = half * 0.95; c.strokeStyle = `rgba(192,132,252,${0.12 + 0.88 * s})`; c.lineWidth = 0.4 + 0.7 * s; c.beginPath(); c.moveTo(ox - Math.cos(a) * L, oy - Math.sin(a) * L); c.lineTo(ox + Math.cos(a) * L, oy + Math.sin(a) * L); c.stroke(); } });
    for (const ref of [hogRef, srcRef]) { const g = ref.current.getContext("2d"); g.setTransform(K, 0, 0, K, 0, 0); g.strokeStyle = "#fbbf24"; g.lineWidth = 0.8; g.strokeRect(pc * cell, pr * cell, cell, cell); }
    const g = histRef.current.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 240, 300);
    const hi = Math.max(blockNorm ? 0.5 : 1, ...hist), a = window.drawAxes(g, [34, 26, 230, 150], { x: [0, 180], y: [0, hi], xTicks: [0, 90, 180], yTicks: [0, hi], yFmt: (v) => v.toFixed(1), xLabel: "direction of the change, degrees", yLabel: "VOTES IN THIS CELL" });
    g.fillStyle = "#c084fc"; hist.forEach((v, b) => g.fillRect(a.sx(b * binW) + 1, a.sy(v), 196 / bins - 2, 150 - a.sy(v)));
    // the cell itself, enlarged
    const z = 110 / cell; for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { const v = Math.round(gray[at(pc * cell + x, pr * cell + y)] * 255); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(34 + x * z, 186 + y * z, z + 0.5, z + 0.5); }
    g.strokeStyle = "#fbbf24"; g.lineWidth = 1.5; g.strokeRect(34, 186, 110, 110); g.fillStyle = "#94a3b8"; g.font = "9px JetBrains Mono, monospace"; g.fillText("ITS PIXELS", 152, 194);
  }, [view, hist, nx, ny, cell, bins, blockNorm, pc, pr, gray, showMag]);

  const featureDim = blockNorm ? (nx - 1) * (ny - 1) * 4 * bins : nx * ny * bins;
  const onPick = (e) => { if (e.type === "pointermove" && !e.buttons) return; setPick(window.pixelAt(e, W, H)); };

  const on = { onPointerDown: onPick, onPointerMove: onPick };
  const stage = (
    <window.PixelPanes panes={[
      { label: showMag ? "GRADIENT STRENGTH" : "IMAGE: CLICK A CELL", ref: srcRef, w: W, h: H, k: K, min: 200, on },
      { label: "WHAT HOG KEEPS", ref: hogRef, w: W, h: H, k: K, min: 200, on },
      { label: "THE MARKED CELL", ref: histRef, w: 240, h: 300, k: 2, min: 200 },
    ]} />
  );

  const controls = (
    <ControlGroup>
      <Slider label="// CELL SIZE" min={6} max={20} step={2} value={cell} onChange={setCell} suffix=" px" tone="violet"
        help="Pixels per cell. Each cell becomes one orientation histogram. Smaller cells capture fine shape but make a longer, noisier descriptor; larger cells are coarser but more robust." />
      <Slider label="// ORIENTATION BINS" min={4} max={12} step={1} value={bins} onChange={setBins} tone="blue"
        help="Number of angle buckets spanning 0-180 degrees (unsigned gradients). 9 bins is the classic Dalal-Triggs choice. More bins resolve angle finer at the cost of descriptor length." />
      <Slider label="// CONTRAST" min={10} max={100} step={5} value={light} onChange={setLight} suffix="%"
        help="Darken the whole picture, as in bad light." />
      <Toggle label="// BLOCK NORMALIZE (L2)" checked={blockNorm} onChange={setBlockNorm} tone="violet"
        help="Scale every 2 × 2 group of cells to unit length. Only the mix of directions counts then, not how strong the light is." />
      <Toggle label="// SHOW GRADIENT MAGNITUDE" checked={showMag} onChange={setShowMag} tone="blue"
        help="Swap the left panel between the original image and its gradient magnitude, the raw edge energy HOG summarizes." />
      <StatReadout label="DESCRIPTOR LENGTH" value={featureDim} accent="var(--violet-lt)" />
      <StatReadout label="CHANGED BY THE LIGHT" value={(drift * 100).toFixed(0) + "%"} accent={drift < 0.2 ? "#34d399" : "#f87171"} />
      <StatReadout label="CELL GRID" value={`${nx} x ${ny}`} accent="var(--blue-lt)" />
      <Legend items={[{ label: "edge direction, brighter = stronger", color: "#a855f7" }]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        HOG throws away exact pixel values and keeps only <b>where edges point</b>.
        It computes the gradient at every pixel, splits the image into small{" "}
        <b>cells</b>, and in each cell builds a{" "}
        <b>histogram of gradient orientations</b>, where each pixel votes for its
        angle weighted by how strong its gradient is.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The right panel draws that histogram as a star of spokes. A long spoke
          means lots of edge energy at that angle.
        </DemoLI>
        <DemoLI>
          Trace the figure and you can see its outline emerge purely from local edge
          directions.
        </DemoLI>
        <DemoLI>
          The crucial step is <b>block normalization</b>. Every group of 2 × 2 cells is
          scaled to unit length, so only the mix of directions counts and not how strong
          the light is.
        </DemoLI>
      </DemoUL>
      <DemoP>
        That single trick is why HOG works across shadows and exposure changes. The
        result is a fixed-length vector, the <b>descriptor length</b> here, that you
        can feed to a linear classifier.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        HOG + a linear <a href={`${window.__DM_BASE || "../../"}visualize/svm/`}>SVM</a> was
        the state-of-the-art pedestrian and object detector for years before deep
        learning (Dalal &amp; Triggs, 2005), and the descriptor still shows up where
        compute is tight or data is scarce. It's the hand-designed ancestor of what a
        <a href={`${window.__DM_BASE || "../../"}visualize/convolution/`}> CNN</a> learns:
        the first conv layers discover oriented-edge filters and pool them spatially, exactly the cells-of-oriented-gradients of HOG, only learned instead of specified.
      </DemoP>
      <DemoP>
        Every piece here reuses ideas from the rest of vision: the gradients are the
        same ones in <a href={`${window.__DM_BASE || "../../"}visualize/edge-detection/`}>edge detection</a>,
        the orientation histogram is a coarser cousin of the orientation assignment in
        SIFT keypoints from <a href={`${window.__DM_BASE || "../../"}visualize/harris-corners/`}>corner detection</a>,
        and the normalize-to-shape move is the recurring lesson that <i>relative</i>{" "}
        structure generalizes better than absolute values.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Histogram of Oriented Gradients"
      subtitle="Throw away the pixels and keep only which way the edges point. It is enough to recognize a person."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Middle: in each cell, the directions of the edges. Right: the histogram of the marked cell. Click any cell to inspect it. No pixel values are kept, only this.",
  tries: [
    { ask: "Dim the light to 30%. How much does the description change?",
      set: { "// CONTRAST": 30, "// BLOCK NORMALIZE (L2)": true }, do: [], after: 500, check: ["CHANGED BY THE LIGHT < 30%"],
      see: "Little. The outline of the figure stays as clear as before.",
      why: "Every block is scaled to unit length, so only the mix of directions is left." },
    { ask: "Same light without the normalization.",
      set: { "// CONTRAST": 30, "// BLOCK NORMALIZE (L2)": false }, do: [], after: 500, check: ["CHANGED BY THE LIGHT = 70%"],
      see: "All values shrink by 70%, exactly as much as the light.",
      why: "Gradients are differences of brightness, so they scale with it. A classifier trained by day would fail at dusk." },
    { ask: "Use cells of 20 pixels.",
      set: { "// CELL SIZE": 20 }, do: [], after: 500, check: ["DESCRIPTOR LENGTH < 1500"],
      see: "The description gets short, but head and arms can hardly be told apart.",
      why: "Everything in a cell goes into one histogram and its position is lost. That gives tolerance to small shifts at the price of detail." },
  ],
  math: [String.raw`v\leftarrow\frac{v}{\sqrt{\|v\|^2+\epsilon^2}}`, "Normalize each block of 2 × 2 cells. The small ε keeps noise in flat areas from being amplified."],
  trap: "Expecting invariance to rotation or size. HOG describes an upright object at a fixed scale. A detector has to slide it over an image pyramid.",
  say: "HOG describes a window by histograms of gradient directions in small cells, normalized over blocks. With a linear SVM it was the standard pedestrian detector from 2005 until CNNs. For a 64 by 128 window it gives 3,780 numbers. The first layers of a CNN learn similar edge detectors.",
};

window.mountDemo(<HogDemo />);
