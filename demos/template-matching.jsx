// demos/template-matching.jsx — find a known patch by sliding-window matching.
// A grayscale image hides several copies of a small template under noise and a
// brightness shift; slide the template everywhere and score each location with
// SSD (sum of squared differences) or NCC (normalized cross-correlation). NCC
// subtracts the mean and divides by the norm, so it ignores brightness/contrast
// while SSD does not. Peaks of the score map = detections. Real correlation maps.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 720, H = 340, IW = 60, IH = 40, TS = 9; // image + template size
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(rng) { let u = 0, v = 0; while (u === 0) u = rng(); while (v === 0) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

// the template motif: a bright cross on dark
function makeTemplate() {
  const t = Array.from({ length: TS }, () => new Array(TS).fill(0.15)), c = (TS - 1) / 2;
  for (let i = 0; i < TS; i++) { t[c][i] = 0.9; t[i][c] = 0.9; }
  t[c - 1][c] = t[c + 1][c] = t[c][c - 1] = t[c][c + 1] = 1.0;
  return t;
}

function makeImage(seed, noise, shadow, nTargets, deg) {
  const rng = mulberry32(seed), img = Array.from({ length: IH }, () => new Array(IW).fill(0));
  for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) img[y][x] = 0.35 + gauss(rng) * 0.08; // textured background
  const T = makeTemplate(), locs = [];
  for (let k = 0; k < nTargets; k++) {
    let px, py, tries = 0; do { px = 3 + Math.floor(rng() * (IW - TS - 6)); py = 3 + Math.floor(rng() * (IH - TS - 6)); } while (tries++ < 200 && locs.some(([a, b]) => Math.abs(a - px - 4) < TS + 3 && Math.abs(b - py - 4) < TS + 3));
    const ca = Math.cos(deg * Math.PI / 180), sa = Math.sin(deg * Math.PI / 180), mid = (TS - 1) / 2;
    for (let dy = 0; dy < TS; dy++) for (let dx = 0; dx < TS; dx++) { const u = Math.round((dx - mid) * ca + (dy - mid) * sa + mid), v = Math.round(-(dx - mid) * sa + (dy - mid) * ca + mid); img[py + dy][px + dx] = u >= 0 && v >= 0 && u < TS && v < TS ? T[v][u] : 0.15; }
    locs.push([px + (TS - 1) / 2, py + (TS - 1) / 2]);
  }
  // a shadow that deepens toward the right, plus noise
  for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) img[y][x] = Math.max(0, Math.min(1, img[y][x] * (1 - shadow * Math.min(1, x / (0.55 * IW))) + gauss(rng) * noise));
  return { img, locs };
}

function scoreMap(img, T, method) {
  const map = Array.from({ length: IH }, () => new Array(IW).fill(method === "ncc" ? -1 : Infinity));
  let tMean = 0; for (let i = 0; i < TS; i++) for (let j = 0; j < TS; j++) tMean += T[i][j]; tMean /= TS * TS;
  let tNorm = 0; for (let i = 0; i < TS; i++) for (let j = 0; j < TS; j++) tNorm += (T[i][j] - tMean) ** 2; tNorm = Math.sqrt(tNorm) || 1e-6;
  for (let y = 0; y <= IH - TS; y++) for (let x = 0; x <= IW - TS; x++) {
    if (method === "ssd") {
      let s = 0; for (let i = 0; i < TS; i++) for (let j = 0; j < TS; j++) { const d = img[y + i][x + j] - T[i][j]; s += d * d; }
      map[y + (TS - 1) / 2][x + (TS - 1) / 2] = s;
    } else {
      let iMean = 0; for (let i = 0; i < TS; i++) for (let j = 0; j < TS; j++) iMean += img[y + i][x + j]; iMean /= TS * TS;
      let num = 0, iN = 0; for (let i = 0; i < TS; i++) for (let j = 0; j < TS; j++) { const a = img[y + i][x + j] - iMean, b = T[i][j] - tMean; num += a * b; iN += a * a; }
      map[y + (TS - 1) / 2][x + (TS - 1) / 2] = num / (Math.sqrt(iN) * tNorm + 1e-9);
    }
  }
  return map;
}
function peaks(map, method, k) {
  const cand = []; const better = method === "ncc" ? (a, b) => a > b : (a, b) => a < b;
  for (let y = 2; y < IH - 2; y++) for (let x = 2; x < IW - 2; x++) {
    const v = map[y][x]; if (!isFinite(v)) continue; let isMax = true;
    for (let dy = -2; dy <= 2 && isMax; dy++) for (let dx = -2; dx <= 2; dx++) { if (better(map[y + dy][x + dx], v)) { isMax = false; break; } }
    if (isMax) cand.push([x, y, v]);
  }
  cand.sort((a, b) => method === "ncc" ? b[2] - a[2] : a[2] - b[2]);
  return cand.slice(0, k);
}

function TemplateMatchingDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [method, setMethod] = _useState("ncc");
  const [noise, setNoise] = _useState(0.06);
  const [bright, setBright] = _useState(0.6);
  const [nTargets, setNTargets] = _useState(3);
  const [deg, setDeg] = _useState(0);
  const [seed, setSeed] = _useState(2);
  const [, setTick] = _useState(0);
  const metricRef = _useRef({ found: 0, total: 0 });

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const { img, locs } = makeImage(seed, noise, bright, nTargets, deg), T = makeTemplate();
    const map = scoreMap(img, T, method), pk = peaks(map, method, nTargets);
    const px = 5.85, py = 5.85, ix = 0, iy = 22, mx = W - IW * 5.85, my = 22, rr = (TS - 1) / 2;
    // image panel
    ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "left"; ctx.fillText("PICTURE AND THE BEST MATCHES", ix, 12);
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) { const g = Math.round(img[y][x] * 255); ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.fillRect(ix + x * px, iy + y * py, px + 0.5, py + 0.5); }
    // ground-truth (faint green) + detections (boxes)
    for (const [lx, ly] of locs) { ctx.strokeStyle = "rgba(52,211,153,0.4)"; ctx.lineWidth = 1; ctx.strokeRect(ix + (lx - rr) * px, iy + (ly - rr) * py, TS * px, TS * py); }
    let found = 0;
    pk.forEach(([cx, cy], i) => {
      const ok = locs.some(([lx, ly]) => Math.abs(lx - cx) < 3 && Math.abs(ly - cy) < 3); if (ok) found++;
      ctx.strokeStyle = ok ? "#34d399" : "#f87171"; ctx.lineWidth = 2.4; ctx.strokeRect(ix + (cx - rr) * px, iy + (cy - rr) * py, TS * px, TS * py);
    });
    
    // score map panel
    ctx.fillStyle = "#94a3b8"; ctx.fillText(method === "ncc" ? "SCORE AT EVERY POSITION: 1 = PERFECT" : "DIFFERENCE AT EVERY POSITION: BRIGHT = SMALL", mx, 12);
    const inside = (x, y) => x >= rr && y >= rr && x < IW - rr && y < IH - rr;
    let lo = Infinity, hi = -Infinity; for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) if (inside(x, y)) { const v = map[y][x]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    window.paintSurface(ctx, mx, my, IW * px, IH * py, (X, Y) => { const x = Math.min(IW - 1, Math.floor(X / px)), y = Math.min(IH - 1, Math.floor(Y / py)); if (!inside(x, y)) return 0; const v = map[y][x]; return method === "ssd" ? 1 - (v - lo) / (hi - lo + 1e-9) : Math.max(0, v); }, { lines: 0, step: px / 2 });
    // the score of a real target against the best score anywhere else
    const near = (x, y) => locs.some(([a, b]) => Math.abs(a - x) < 4 && Math.abs(b - y) < 4); let rest = method === "ncc" ? -1 : Infinity; for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) if (inside(x, y) && !near(x, y)) rest = method === "ncc" ? Math.max(rest, map[y][x]) : Math.min(rest, map[y][x]);
    const own = locs.map(([a, b]) => { let q = method === "ncc" ? -1 : Infinity; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = map[b + dy] && map[b + dy][a + dx]; if (v != null) q = method === "ncc" ? Math.max(q, v) : Math.min(q, v); } return q; });
    metricRef.current = { found, total: nTargets, own: method === "ncc" ? Math.min(...own) : Math.max(...own), rest };
    const ts = 7, ty = 22 + IH * py + 14; ctx.fillStyle = "#94a3b8"; ctx.fillText("THE TEMPLATE", ix, ty + 10); for (let i = 0; i < TS; i++) for (let j = 0; j < TS; j++) { const g = Math.round(T[i][j] * 255); ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.fillRect(ix + 84 + j * ts, ty + i * ts, ts + 0.3, ts + 0.3); }
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  }, []);
  _useEffect(() => { setTick(v => v + 1); draw(); }, [method, noise, bright, nTargets, seed, deg]);

  const m = metricRef.current;
  const stage = (<canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />);

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// SCORE" value={method} onChange={setMethod}
        options={[{ value: "ncc", label: "NCC" }, { value: "ssd", label: "SSD" }]}
        help="How each window is scored. SSD = sum of squared pixel differences (sensitive to brightness/contrast). NCC = normalized cross-correlation (subtracts the mean, divides by the norm) so it matches the PATTERN regardless of brightness. Turn the brightness shift up and watch SSD fail while NCC holds." />
      <Slider label="// SHADOW" min={0} max={0.9} step={0.05} value={bright} onChange={setBright}
        help="Darkens the picture toward the right edge. The pattern stays the same, only the light changes." />
      <Slider label="// NOISE" min={0} max={0.2} step={0.01} value={noise} onChange={setNoise}
        help="Pixel noise added to the image. Both scores degrade with noise, but matching survives moderate amounts because it integrates over the whole patch." />
      <Slider label="// TARGETS ROTATED BY" min={0} max={45} step={5} value={deg} onChange={setDeg} suffix="°"
        help="Turn the objects in the picture while the template stays upright." />
      <Slider label="// TARGETS" min={1} max={5} step={1} value={nTargets} onChange={setNTargets}
        help="How many copies of the template are hidden in the image (faint green = ground truth). The top peaks of the score map are reported as detections." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setSeed(s => s + 1)} primary>RESAMPLE</DemoButton>
        <DemoButton onClick={() => { setMethod("ncc"); setBright(0.3); setNoise(0.06); setNTargets(3); }}>RESET</DemoButton>
      </div>
      <StatReadout label="DETECTED" value={`${m.found} / ${m.total}`} accent={m.found === m.total ? "#34d399" : "#fb923c"} />
      <StatReadout label={method === "ncc" ? "WEAKEST REAL TARGET" : "LARGEST DIFFERENCE, REAL"} value={m.own != null ? m.own.toFixed(2) : "-"} accent="#34d399" />
      <StatReadout label={method === "ncc" ? "BEST FALSE MATCH" : "SMALLEST DIFFERENCE, FALSE"} value={m.rest != null ? m.rest.toFixed(2) : "-"} accent="#f87171" />
      <Legend items={[
        { color: "#34d399", label: "correct detection" },
        { color: "#f87171", label: "false peak" },
      ]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        The simplest way to find a known thing in an image: slide a <b>template</b>{" "}
        over every position and score how well it matches.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>SSD</b> sums squared pixel differences. Fast, but it treats a brighter
          or darker copy of the template as a bad match.
        </DemoLI>
        <DemoLI>
          <b>NCC</b> first subtracts the mean of each window and divides by its norm,
          so it compares the <i>shape</i> of the intensities rather than their
          absolute level, making it invariant to brightness and contrast.
        </DemoLI>
        <DemoLI>
          Put a <b>shadow</b> over the picture. SSD starts to prefer bright background
          to a dimmed target, while NCC barely changes.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The right panel is the score map. Bright spots are strong matches, and its
        peaks, after non-max suppression, become the detections: green correct, red
        false. The catch you can feel is that template matching only finds the
        pattern at the <i>same scale and rotation</i>. Tilt or resize the target and
        it fails, which is exactly the limitation that motivated scale- and
        rotation-invariant features.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Template matching (a.k.a. cross-correlation) is one of the oldest and still most-used tools in
        vision: OCR, manufacturing defect/QA inspection, medical landmark localization, GUI test
        automation, and the "find this icon on screen" of RPA all run NCC under the hood. It's literally a
        <a href={`${window.__DM_BASE || "../../"}visualize/convolution/`}> convolution</a> with the template as the kernel, which is why the first layers of a CNN can be read as <i>learned</i>{" "}
        template matchers, and why correlation is the workhorse of tracking and stereo matching.
      </DemoP>
      <DemoP>
        Its brittleness to scale and rotation is the whole reason the field moved to invariant local
        features (<a href={`${window.__DM_BASE || "../../"}visualize/harris-corners/`}>corners</a>,
        SIFT/ORB descriptors) and then to deep features that learn invariances from data. But for a rigid,
        fixed-scale target under controlled lighting, NCC is still the fastest, most reliable answer, a reminder that the simplest classical tool often wins when its assumptions hold.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Template Matching (NCC)"
      subtitle="Slide a small picture over a large one and look for the best fit. Then change the light, or turn the object."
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
  read: "Left: the picture with the best matches framed, green if correct. Right: the score at every position. Under a shadow the pattern stays the same while the pixel values change.",
  tries: [
    { ask: "Deep shadow, simple pixel differences.",
      set: { "// SHADOW": 0.85, "// SCORE": "SSD" }, do: [], after: 300, check: ["DETECTED has / 3", "LARGEST DIFFERENCE, REAL > 5"],
      see: "It misses targets in the dark and frames empty background instead.",
      why: "A dark target differs more from the template than plain gray does. The score measures brightness as much as shape." },
    { ask: "Same shadow, normalized correlation.",
      set: { "// SHADOW": 0.85, "// SCORE": "NCC" }, do: [], after: 300, check: ["DETECTED has 3 / 3"],
      see: "All targets are found.",
      why: "Each window has its mean removed and is scaled to unit length. A darker copy of the pattern then gives the same numbers." },
    { ask: "Turn the targets by 30°.",
      set: { "// TARGETS ROTATED BY": 30 }, do: [], after: 300, check: ["WEAKEST REAL TARGET < 0.5"],
      see: "They are lost, although you can still see them easily.",
      why: "The comparison is pixel by pixel. You would need a template for every angle and every size, which is why invariant features were invented." },
  ],
  math: [String.raw`\text{NCC}=\frac{\sum (I-\bar I)(T-\bar T)}{\|I-\bar I\|\,\|T-\bar T\|}`, "The cosine between window and template after removing the mean. 1 is a perfect match, whatever the brightness and contrast."],
  trap: "Applying it to flat areas. The denominator is close to zero there and noise can produce a high score. Require a minimum contrast in the window.",
  say: "Template matching slides a patch over the image and scores each position. Normalized cross-correlation handles changes in brightness and contrast, but not rotation, scale or deformation. It is a good choice for fixed setups such as screen automation or chip inspection. A convolution layer does the same with learned templates.",
};

window.mountDemo(<TemplateMatchingDemo />);
