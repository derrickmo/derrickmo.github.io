// demos/watershed.jsx — Marker-controlled watershed segmentation. A handful of
//
// overlapping blobs ("touching coins") are separated by flooding the inverted distance transform
// from automatically-placed markers (regional maxima of the distance map). Meyer's priority-queue
// flooding grows each basin; where two basins meet, a watershed line is drawn — the cut that splits
// touching objects.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, ControlGroup, Legend,
} = window;

const W = 176, H = 136;

// deterministic RNG
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// build a foreground mask = union of several overlapping disks
function buildScene(seed, overlap) {
  const rand = rng(seed * 2654435761 + 11);
  // objects touch or overlap a little, but never sit inside each other
  const n = 5 + Math.floor(rand() * 3), disks = [];
  for (let t = 0; disks.length < n && t < 4000; t++) {
    const d = { cx: 26 + rand() * (W - 52), cy: 24 + rand() * (H - 48), r: 14 + rand() * 9 };
    const gap = disks.map((q) => Math.hypot(q.cx - d.cx, q.cy - d.cy) / (q.r + d.r));
    const want = 1 - overlap / 100;
    if (gap.every((g) => g > want - 0.04) && (!disks.length || gap.some((g) => g < want + 0.06))) disks.push(d);
  }
  const mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    for (const d of disks) { const dx = x - d.cx, dy = y - d.cy; if (dx * dx + dy * dy <= d.r * d.r) { mask[y * W + x] = 1; break; } }
  }
  return { mask, disks };
}

// two-pass chamfer (3,4) distance transform, scaled to ~pixels (inside foreground)
function distanceTransform(mask) {
  const INF = 1e9, D = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) D[i] = mask[i] ? INF : 0;
  const rd = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : D[y * W + x];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!mask[y * W + x]) continue;
    let v = D[y * W + x];
    v = Math.min(v, rd(x - 1, y) + 3, rd(x, y - 1) + 3, rd(x - 1, y - 1) + 4, rd(x + 1, y - 1) + 4);
    D[y * W + x] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    if (!mask[y * W + x]) continue;
    let v = D[y * W + x];
    v = Math.min(v, rd(x + 1, y) + 3, rd(x, y + 1) + 3, rd(x + 1, y + 1) + 4, rd(x - 1, y + 1) + 4);
    D[y * W + x] = v;
  }
  for (let i = 0; i < W * H; i++) D[i] /= 3;   // back to ~pixel units
  return D;
}

function boxBlur(src, passes) {
  let a = Float32Array.from(src), b = new Float32Array(W * H);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        s += a[yy * W + xx]; c++;
      }
      b[y * W + x] = s / c;
    }
    [a, b] = [b, a];
  }
  return a;
}

// minimal binary min-heap keyed by float priority
function makeHeap() {
  const idx = [], pri = [];
  const up = (i) => { while (i > 0) { const p = (i - 1) >> 1; if (pri[p] <= pri[i]) break; [pri[p], pri[i]] = [pri[i], pri[p]];[idx[p], idx[i]] = [idx[i], idx[p]]; i = p; } };
  const down = (i) => { const n = pri.length; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < n && pri[l] < pri[m]) m = l; if (r < n && pri[r] < pri[m]) m = r; if (m === i) break;[pri[m], pri[i]] = [pri[i], pri[m]];[idx[m], idx[i]] = [idx[i], idx[m]]; i = m; } };
  return {
    push(id, pr) { idx.push(id); pri.push(pr); up(pri.length - 1); },
    pop() { const id = idx[0], n = pri.length - 1;[idx[0], idx[n]] = [idx[n], idx[0]];[pri[0], pri[n]] = [pri[n], pri[0]]; idx.pop(); pri.pop(); if (pri.length) down(0); return id; },
    get size() { return pri.length; },
  };
}

// full marker-controlled watershed; returns final labels + the flood order for replay
function watershed(mask, blurPasses) {
  const D = distanceTransform(mask);
  const Ds = boxBlur(D, blurPasses);
  // markers = regional maxima of the smoothed distance (one+ per blob)
  const peakR = 2 + blurPasses;
  const isSeed = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x; if (!mask[p] || Ds[p] < 2) continue;
    let max = true;
    for (let dy = -peakR; dy <= peakR && max; dy++) for (let dx = -peakR; dx <= peakR; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      if (Ds[yy * W + xx] > Ds[p] + 1e-4) { max = false; break; }
    }
    if (max) isSeed[p] = 1;
  }
  // label connected seed components (8-conn) -> basin ids 1..k ; background = 0
  const labels = new Int16Array(W * H).fill(-1);   // -1 unlabeled, -2 watershed, >=0 basin
  for (let i = 0; i < W * H; i++) if (!mask[i]) labels[i] = -3; // outside: never flooded, so every line is a cut between objects
  let next = 1;
  const stack = [];
  for (let p = 0; p < W * H; p++) {
    if (!isSeed[p] || labels[p] >= 1) continue;
    const id = next++; labels[p] = id; stack.length = 0; stack.push(p);
    while (stack.length) {
      const q = stack.pop(), qx = q % W, qy = (q / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = qx + dx, yy = qy + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const r = yy * W + xx; if (isSeed[r] && labels[r] === -1) { labels[r] = id; stack.push(r); }
      }
    }
  }
  const basins = next - 1;
  // flood the surface Hs = -Ds (deep basins at blob centers). Meyer priority queue.
  const Hs = new Float32Array(W * H); for (let i = 0; i < W * H; i++) Hs[i] = -Ds[i];
  const heap = makeHeap(), inq = new Uint8Array(W * H);
  const order = [];                 // pixels in the sequence they get assigned (for replay)
  const pushNbrs = (p) => {
    const px = p % W, py = (p / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const xx = px + dx, yy = py + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const r = yy * W + xx; if (labels[r] === -1 && !inq[r]) { inq[r] = 1; heap.push(r, Hs[r]); }
    }
  };
  for (let p = 0; p < W * H; p++) if (labels[p] >= 0) pushNbrs(p);
  while (heap.size) {
    const p = heap.pop(); if (labels[p] !== -1) continue;
    const px = p % W, py = (p / W) | 0;
    let found = -1, water = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const xx = px + dx, yy = py + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const lab = labels[yy * W + xx];
      if (lab >= 0) { if (found === -1) found = lab; else if (lab !== found) water = true; }
    }
    labels[p] = water ? -2 : (found === -1 ? -1 : found);
    if (labels[p] !== -1) { order.push(p); if (!water) pushNbrs(p); }
  }
  // distinct hue per basin (background stays neutral)
  const hues = []; for (let i = 0; i <= basins; i++) hues.push((i * 67) % 360);
  // what a plain connected-component count would say
  const seen = new Uint8Array(W * H); let blobs = 0;
  for (let i = 0; i < W * H; i++) { if (!mask[i] || seen[i]) continue; blobs++; const st = [i]; seen[i] = 1; while (st.length) { const q = st.pop(), x = q % W; for (const r of [x ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W]) if (r >= 0 && r < W * H && mask[r] && !seen[r]) { seen[r] = 1; st.push(r); } } }
  return { mask, D, Ds, isSeed, labels, order, basins, hues, blobs };
}

function WatershedDemo() {
  const cvRef = _useRef(null), distRef = _useRef(null);
  const [seed, setSeed] = _useState(3);
  const [blur, setBlur] = _useState(3);
  const [overlap, setOverlap] = _useState(20);
  const [playing, setPlaying] = _useState(true);
  const scene = _useMemo(() => buildScene(seed, overlap), [seed, overlap]);
  const ws = _useMemo(() => watershed(scene.mask, blur), [scene, blur]);
  const progRef = _useRef(0);
  const [done, setDone] = _useState(false);
  _useEffect(() => { progRef.current = 0; setDone(false); }, [ws]);

  // the landscape that gets flooded
  _useEffect(() => {
    const { mask, Ds, isSeed } = ws; let dmax = 1e-6; for (const v of Ds) if (v > dmax) dmax = v;
    window.paintPixels(distRef.current.getContext("2d"), W, H, 2, (p) => { if (isSeed[p]) return [251, 191, 36]; if (!mask[p]) return [5, 6, 14]; const t = Ds[p] / dmax, band = Math.floor(t * 9) % 2 ? 1 : 0.8; return [(40 + 120 * t) * band, (60 + 120 * t) * band, (120 + 130 * t) * band]; });
  }, [ws]);

  _useEffect(() => {
    const ctx = cvRef.current.getContext("2d"), { mask, isSeed, labels, order, hues } = ws, col = hues.map((h) => parseHsl(`hsl(${h},70%,52%)`)); let raf, before = null;
    const paint = () => { const shown = new Uint8Array(W * H); for (let k = 0; k < Math.min(progRef.current, order.length); k++) shown[order[k]] = 1; window.paintPixels(ctx, W, H, 2, (p) => (!mask[p] ? [5, 6, 14] : isSeed[p] ? [255, 255, 255] : shown[p] ? (labels[p] === -2 ? [235, 240, 255] : col[labels[p]] || [40, 44, 60]) : [40, 44, 60])); };
    const frame = (t) => { const n = before == null ? 0 : Math.round((t - before) / 3000 * order.length); before = t; if (playing && progRef.current < order.length && n) { progRef.current += n; paint(); if (progRef.current >= order.length) setDone(true); } raf = requestAnimationFrame(frame); };
    paint(); raf = requestAnimationFrame(frame); return () => cancelAnimationFrame(raf);
  }, [ws, playing]);

  const real = scene.disks.length;
  const verdict = ws.basins === real ? "one marker each" : ws.basins > real ? "cut too often" : "some still joined";
  const stage = (<window.PixelPanes panes={[
    { label: "HOW FAR EACH PIXEL IS FROM THE EDGE. PEAKS IN AMBER", ref: distRef, w: W, h: H, k: 2, min: 300 },
    { label: "FLOODING FROM THE PEAKS", ref: cvRef, w: W, h: H, k: 2, min: 300 },
  ]} />);

  const controls = (
    <ControlGroup>
      <Slider label="// OVERLAP" min={5} max={55} step={5} value={overlap} onChange={setOverlap} suffix="%"
        help="How far neighboring objects reach into each other." />
      <Slider label="// SMOOTHING" min={0} max={12} step={1} value={blur} onChange={setBlur} tone="blue"
        help="Blurs the distance map before the peaks are searched. Every peak becomes one region." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { if (done) { progRef.current = 0; setDone(false); setPlaying(true); } else setPlaying(p => !p); }} tone="violet" primary>{done ? "FLOOD AGAIN" : playing ? "PAUSE" : "PLAY"}</DemoButton>
        <DemoButton onClick={() => setSeed(s => s + 1)} tone="blue">NEW SCENE</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="REAL OBJECTS" value={real} accent="var(--blue-lt)" />
        <StatReadout label="COUNTED WITHOUT CUTTING" value={ws.blobs} accent="#94a3b8" />
        <StatReadout label="COUNTED BY WATERSHED" value={ws.basins} accent={ws.basins === real ? "#34d399" : "#f87171"} />
        <StatReadout label="RESULT" value={verdict} accent={ws.basins === real ? "#34d399" : "#fbbf24"} />
      </div>
      <Legend items={[{ label: "peak, start of a flood", color: "#fbbf24" }, { label: "line where two floods meet", color: "#eef2ff" }]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        Watershed treats an image as a <b>topographic surface</b> and floods it. Here
        the objects overlap, so a simple threshold would glue them into one blob. The
        trick is to flood the <b>distance transform</b> instead: every foreground
        pixel is colored by how far it sits from the background, so the center of
        each object becomes a deep basin and the thin necks where objects touch
        become high ridges. The left picture shows that surface.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Drop a <b>marker</b> in each basin, the regional maxima of the distance
          map, and let water rise from them simultaneously.
        </DemoLI>
        <DemoLI>
          Meyer priority flooding always fills the lowest unflooded pixel next.
        </DemoLI>
        <DemoLI>
          When two rising basins are about to merge a <b>dam</b> is built. That is
          the white <b>watershed line</b>, exactly the cut that separates touching
          objects.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Now tune <b>SMOOTHING</b>. Too little and noise spawns extra markers, so
        objects shatter into over-segmentation. Too much and markers merge, so
        objects fuse into under-segmentation. With a large <b>OVERLAP</b>, no setting is right:
        the neck between two objects is gone, and with it the second peak.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Marker-controlled watershed is a classic <b>segmentation</b> workhorse: separating touching cells under a microscope, counting coins or grains,
        splitting overlapping objects before measurement. Its famous weakness,
        over-segmentation from noisy gradients, is exactly why the marker-controlled
        variant shown here exists: you constrain the flood with seeds instead of
        flooding every local minimum. The flood surface is built from the same image
        gradients as <a href={`${window.__DM_BASE || "../../"}visualize/edge-detection/`}>edge detection</a>,
        and the distance-map version generalizes that to "distance to a boundary."
      </DemoP>
      <DemoP>
        The deeper idea, grow regions from seeds and cut where they collide, recurs
        across graph cuts, region growing, and superpixels (SLIC), and modern instance
        segmentation networks (Mask R-CNN and friends) learn the same object-vs-object
        boundaries that watershed draws by hand. It also rhymes with
        <a href={`${window.__DM_BASE || "../../"}visualize/dbscan/`}> density clustering</a>:
        both expand connected regions and leave the thin low-density seams between
        clusters as the natural boundary.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Watershed Segmentation"
      subtitle="Count objects that touch each other: turn the shape into a landscape and flood it from the peaks."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// helpers used inside paint
function parseHsl(str) {
  // "hsl(h,s%,l%)" -> [r,g,b]
  const m = /hsl\(([-\d.]+),([\d.]+)%,([\d.]+)%\)/.exec(str);
  let h = +m[1], s = +m[2] / 100, l = +m[3] / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), mm = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [Math.round((r + mm) * 255), Math.round((g + mm) * 255), Math.round((b + mm) * 255)];
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: every pixel shows how far it is from the edge of the shape, with peaks in amber. Right: water rises from each peak, and a line is drawn where two floods meet.",
  tries: [
    { ask: "Run the flood. How many objects would you have counted without it?",
      set: { "// OVERLAP": 20, "// SMOOTHING": 3 }, do: ["PLAY"], after: 4200, check: ["COUNTED BY WATERSHED = 5", "COUNTED WITHOUT CUTTING = 1"],
      see: "One connected blob becomes five separate objects.",
      why: "Where two discs touch there is a narrow neck. It is close to the edge, so the floods reach it last and meet exactly there." },
    { ask: "Switch the smoothing off.",
      set: { "// OVERLAP": 20, "// SMOOTHING": 0 }, do: ["PLAY"], after: 4200, check: ["COUNTED BY WATERSHED > 5"],
      see: "It counts seven. Some objects are cut although they are whole.",
      why: "Every tiny bump in the distance map counts as a peak and starts its own flood. Too many cuts are the usual problem of this method." },
    { ask: "Let the objects overlap by 45%.",
      set: { "// OVERLAP": 45, "// SMOOTHING": 3 }, do: ["PLAY"], after: 4200, check: ["COUNTED BY WATERSHED < 5"],
      see: "Some neighbors stay joined, whatever smoothing you choose.",
      why: "There is no neck between them anymore, and so there is only one peak. The outline alone does not contain the answer. You need color, texture or a trained model." },
  ],
  math: [String.raw`D(p)=\min_{q\notin\text{object}}\|p-q\|`, "The distance map. Its peaks become the starting points, and the flood runs over −D, from the deepest point up."],
  trap: "Running it on raw image gradients. Noise then creates hundreds of regions. Always provide markers.",
  say: "Marker-based watershed separates touching objects. I threshold, compute the distance transform, take its smoothed peaks as markers and flood. Too many markers cut objects apart, too few leave them joined. In practice I often let a network predict the markers or the distance map and keep watershed as the last step.",
};

window.mountDemo(<WatershedDemo />);
