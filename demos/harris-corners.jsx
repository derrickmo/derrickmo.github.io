// demos/harris-corners.jsx — the Harris corner detector. Gradients -> structure
// tensor (Gaussian-windowed products) -> corner response R = det(M) - k*tr(M)^2
// -> threshold + non-max suppression. A corner is where BOTH eigenvalues of the
// local gradient covariance are large (intensity changes in two directions).

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, ControlGroup, Legend,
} = window;

const W = 180, H = 150, K = 3;
const at = (x, y) => Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x));

// build a grayscale scene rich in corners: a checkerboard patch + a rotated
// square + a triangle (lots of clean L-junctions to detect)
function buildGray() {
  const off = document.createElement("canvas"); off.width = W; off.height = H;
  const c = off.getContext("2d");
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#202020"); g.addColorStop(1, "#5a5a5a");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // checkerboard block
  const cs = 15;
  for (let r = 0; r < 4; r++) for (let cc = 0; cc < 4; cc++) {
    c.fillStyle = (r + cc) % 2 ? "#f2f2f2" : "#0d0d0d";
    c.fillRect(16 + cc * cs, 22 + r * cs, cs, cs);
  }
  // rotated square
  c.save(); c.translate(132, 50); c.rotate(0.5); c.fillStyle = "#efefef"; c.fillRect(-22, -22, 44, 44); c.restore();
  // triangle
  c.fillStyle = "#101010"; c.beginPath(); c.moveTo(60, 138); c.lineTo(120, 138); c.lineTo(90, 92); c.closePath(); c.fill();
  const img = c.getImageData(0, 0, W, H).data;
  const gray = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) gray[i] = (0.299 * img[i * 4] + 0.587 * img[i * 4 + 1] + 0.114 * img[i * 4 + 2]) / 255;
  return gray;
}

function gaussBlur(src, sigma) {
  const r = Math.max(1, Math.ceil(sigma * 2.5));
  const k = []; let ks = 0;
  for (let i = -r; i <= r; i++) { const w = Math.exp(-(i * i) / (2 * sigma * sigma)); k.push(w); ks += w; }
  for (let i = 0; i < k.length; i++) k[i] /= ks;
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let i = -r; i <= r; i++) a += src[at(x + i, y)] * k[i + r]; tmp[y * W + x] = a; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let i = -r; i <= r; i++) a += tmp[at(x, y + i)] * k[i + r]; out[y * W + x] = a; }
  return out;
}

// Where the corners really are: 25 on the checkerboard, 4 on the square, 3 on the triangle.
const REAL = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) REAL.push([16 + i * 15, 22 + j * 15]);
for (const [a, b] of [[-22, -22], [22, -22], [22, 22], [-22, 22]]) REAL.push([132 + a * Math.cos(0.5) - b * Math.sin(0.5), 50 + a * Math.sin(0.5) + b * Math.cos(0.5)]);
REAL.push([60, 138], [120, 138], [90, 92]);
const isNear = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 4;

function HarrisDemo() {
  const srcRef = _useRef(null);
  const respRef = _useRef(null);

  const [k, setK] = _useState(0.05);
  const [thr, setThr] = _useState(12);     // percent of max response
  const [sigma, setSigma] = _useState(1.4); // structure-tensor window
  const [view, setView] = _useState("response");
  const gradRef = _useRef(null);
  const [pick, setPick] = _useState([123, 21]);

  const gray = _useMemo(() => buildGray(), []);

  const { response, corners, maxR, Ix, Iy, S } = _useMemo(() => {
    // Sobel gradients
    const Ix = new Float32Array(W * H), Iy = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const tl = gray[at(x - 1, y - 1)], tc = gray[at(x, y - 1)], tr = gray[at(x + 1, y - 1)];
      const ml = gray[at(x - 1, y)], mr = gray[at(x + 1, y)];
      const bl = gray[at(x - 1, y + 1)], bc = gray[at(x, y + 1)], br = gray[at(x + 1, y + 1)];
      Ix[y * W + x] = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
      Iy[y * W + x] = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
    }
    // products, then Gaussian-window them -> structure tensor entries
    const Ixx = new Float32Array(W * H), Iyy = new Float32Array(W * H), Ixy = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { Ixx[i] = Ix[i] * Ix[i]; Iyy[i] = Iy[i] * Iy[i]; Ixy[i] = Ix[i] * Iy[i]; }
    const Sxx = gaussBlur(Ixx, sigma), Syy = gaussBlur(Iyy, sigma), Sxy = gaussBlur(Ixy, sigma);
    // Harris response R = det(M) - k*trace(M)^2
    const response = new Float32Array(W * H); let maxR = 1e-9;
    for (let i = 0; i < W * H; i++) {
      const det = Sxx[i] * Syy[i] - Sxy[i] * Sxy[i];
      const trace = Sxx[i] + Syy[i];
      const R = det - k * trace * trace;
      response[i] = R; if (R > maxR) maxR = R;
    }
    // threshold + 3x3 non-max suppression -> corner list
    const t = (thr / 100) * maxR;
    const corners = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const v = response[y * W + x];
      if (v < t) continue;
      let isMax = true;
      for (let dy = -4; dy <= 4 && isMax; dy++) for (let dx = -4; dx <= 4; dx++) {
        const X = x + dx, Y = y + dy; if ((dx === 0 && dy === 0) || X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const q = response[Y * W + X]; if (q > v || (q === v && (dy < 0 || (dy === 0 && dx < 0)))) { isMax = false; break; }   // on a tie the first one wins
      }
      if (isMax) corners.push([x, y]);
    }
    return { response, corners, maxR, Ix, Iy, S: [Sxx, Syy, Sxy] };
  }, [gray, k, thr, sigma]);

  // left canvas: grayscale image + corner markers
  _useEffect(() => {
    const c = srcRef.current.getContext("2d"); window.paintPixels(c, W, H, K, (i) => gray[i] * 255);
    for (const p of corners) { c.strokeStyle = REAL.some((q) => isNear(p, q)) ? "#c084fc" : "#f87171"; c.lineWidth = 1.1; c.beginPath(); c.arc(p[0] + 0.5, p[1] + 0.5, 3.4, 0, Math.PI * 2); c.stroke(); }
    const r = Math.ceil(sigma * 2.5); c.strokeStyle = "#fbbf24"; c.lineWidth = 1; c.strokeRect(pick[0] - r, pick[1] - r, 2 * r + 1, 2 * r + 1);
  }, [gray, corners, pick, sigma]);

  // right canvas: response heatmap (signed: corners hot, edges cold)
  _useEffect(() => {
    const c = respRef.current.getContext("2d");
    window.paintPixels(c, W, H, K, (i) => { const R = response[i] / maxR; if (R > 0) { const v = Math.sqrt(R); return view === "response" ? [11 + v * 244, 18 + v * 150, 48 + v * 100] : v * 255; } const v = Math.sqrt(Math.min(1, -R * 4)); return view === "response" ? [11 + v * 49, 18 + v * 112, 48 + v * 198] : 0; });
    const r = Math.ceil(sigma * 2.5); c.strokeStyle = "#fff"; c.lineWidth = 1; c.strokeRect(pick[0] - r, pick[1] - r, 2 * r + 1, 2 * r + 1);

    // the gradients inside the marked window, and the ellipse of their spread
    const g = gradRef.current.getContext("2d"), GW = 220, GH = 183, q = 2; g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, GW, GH); const cx = GW / 2, cy = GH / 2, u = 20;
    g.strokeStyle = "rgba(148,163,184,0.3)"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, cy); g.lineTo(GW, cy); g.moveTo(cx, 0); g.lineTo(cx, GH); g.stroke();
    g.fillStyle = "rgba(251,191,36,0.75)"; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = at(pick[0] + dx, pick[1] + dy); g.beginPath(); g.arc(cx + Ix[i] * u, cy + Iy[i] * u, 2, 0, 7); g.fill(); }
    const e = eig(at(pick[0], pick[1])); g.save(); g.translate(cx, cy); g.rotate(e.angle); g.strokeStyle = "#c084fc"; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 0, 2 * Math.sqrt(e.l1) * u, 2 * Math.sqrt(e.l2) * u, 0, 0, 7); g.stroke(); g.restore();
    g.fillStyle = "#64748b"; g.font = "8px JetBrains Mono, monospace"; g.fillText("change in x →", GW - 68, cy - 4); g.fillText("change in y ↓", cx + 5, GH - 5);
  }, [response, maxR, corners, view, pick, sigma]);

  function eig(i) { const a = S[0][i], b = S[1][i], c = S[2][i], m = (a + b) / 2, d = Math.sqrt(((a - b) / 2) ** 2 + c * c); return { l1: m + d, l2: Math.max(0, m - d), angle: 0.5 * Math.atan2(2 * c, a - b) }; }
  const spot = eig(at(pick[0], pick[1])), kind = spot.l1 < 0.08 ? "FLAT" : spot.l2 < 0.15 * spot.l1 ? "EDGE" : "CORNER";
  const onPick = (e) => { if (e.type === "pointermove" && !e.buttons && e.pointerType !== "mouse") return; setPick(window.pixelAt(e, W, H)); };
  const on = { onPointerDown: onPick, onPointerMove: onPick };
  const stage = (
    <window.PixelPanes panes={[
      { label: "IMAGE: POINT AT ANY SPOT", ref: srcRef, w: W, h: H, k: K, min: 240, on },
      { label: "RESPONSE: WARM = CORNER, BLUE = EDGE", ref: respRef, w: W, h: H, k: K, min: 240, on },
      { label: "GRADIENTS IN THE WINDOW", ref: gradRef, w: 220, h: 183, k: 2, min: 240 },
    ]} />
  );

  const controls = (
    <ControlGroup>
      <Slider label="// SENSITIVITY k" min={0.02} max={0.12} step={0.005} value={k} onChange={setK} tone="violet"
        help="The Harris constant in R = det(M) - k*trace(M)^2. Smaller k makes the detector fire more easily (more corners, including weak ones); larger k is stricter. Classic range is 0.04-0.06." />
      <Slider label="// RESPONSE THRESHOLD" min={0.1} max={40} step={0.1} value={thr} onChange={setThr} suffix="%" tone="blue"
        help="Keep only corners whose response R exceeds this percent of the maximum. Lower it to detect fainter corners; raise it to keep only the sharpest." />
      <Slider label="// WINDOW sigma" min={0.8} max={3} step={0.1} value={sigma} onChange={setSigma} tone="violet"
        help="Size of the Gaussian window that sums gradient products into the structure tensor. Larger windows are more robust to noise but blur nearby corners together." />
      <SegmentedControl label="// RIGHT VIEW" value={view} onChange={setView} tone="blue"
        options={[{ value: "response", label: "Signed R" }, { value: "mag", label: "Corner heat" }]}
        help="Signed R colors corners hot (violet/white) and edges cold (blue), showing why Harris separates the two; Corner heat shows only the positive corner response." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setPick([150, 110])}>FLAT SPOT</DemoButton>
        <DemoButton onClick={() => setPick([90, 137])}>EDGE</DemoButton>
        <DemoButton onClick={() => setPick([123, 21])}>CORNER</DemoButton>
      </div>
      <StatReadout label="REAL CORNERS FOUND" value={REAL.filter((q) => corners.some((p) => isNear(p, q))).length + " of 32"} accent="#34d399" />
      <StatReadout label="FALSE CORNERS" value={corners.filter((p) => !REAL.some((q) => isNear(p, q))).length} accent="#f87171" />
      <StatReadout label="EIGENVALUES HERE" value={spot.l1.toFixed(2) + " / " + spot.l2.toFixed(2)} accent="#c084fc" />
      <StatReadout label="THIS SPOT IS" value={kind} accent="#fbbf24" />
      <Legend items={[
        { label: "corner", color: "#a855f7" },
        { label: "edge (R<0)", color: "#3b82f6" },
      ]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        A good feature point to track is a <b>corner</b>, a spot where the image
        looks different no matter which way you nudge the window. Harris measures
        this with the <b>structure tensor</b> M: at each pixel it sums the gradient
        products (I<sub>x</sub>&sup2;, I<sub>y</sub>&sup2;, I<sub>x</sub>I<sub>y</sub>)
        over a small Gaussian window, and the two eigenvalues of M say how much the
        intensity changes in the two principal directions.
      </DemoP>
      <DemoUL>
        <DemoLI><b>Flat</b> regions give two tiny eigenvalues.</DemoLI>
        <DemoLI>
          An <b>edge</b> gives one large and one small, because you can slide along
          the edge without change.
        </DemoLI>
        <DemoLI>A <b>corner</b> gives two large ones.</DemoLI>
      </DemoUL>
      <DemoP>
        The response R = det(M) − k·trace(M)&sup2; is a cheap eigenvalue-free way to
        find that "both large" case: positive at corners, negative at edges, near
        zero on flat areas. The right panel paints corners hot and edges cold so you
        can see the separation directly. Tune <b>k</b> and the <b>threshold</b> and
        watch the L-junctions of the checkerboard light up.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Corners are the workhorse <i>keypoints</i> of classical vision: they're what
        you track across video frames (optical flow), match between two photos to
        stitch a panorama or estimate camera motion (structure-from-motion, SLAM),
        and calibrate cameras with a checkerboard.
        Harris reads straight out of the same Sobel gradients used in
        <a href={`${window.__DM_BASE || "../../"}visualize/edge-detection/`}> edge detection</a>, because corners are just where edges of two orientations meet.
      </DemoP>
      <DemoP>
        The structure tensor's eigen-analysis is the same "how much does it vary, and
        in which directions" question that
        <a href={`${window.__DM_BASE || "../../"}visualize/pca/`}> PCA</a> asks of a data cloud, here applied to a tiny window of gradients. Modern detectors (SIFT,
        ORB, FAST) refine the idea with scale and rotation invariance, and deep
        networks now learn keypoints end-to-end, but they all chase the same target
        Harris defined: distinctive, repeatable, well-localized points.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Harris Corner Detector"
      subtitle="Why is a corner easy to find again while an edge is not? Point at any spot and see the answer."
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
  read: "Point at a spot in the picture. The third panel shows how brightness changes inside the marked window, one dot per pixel. The ellipse sums it up: a dot is flat, a thin line is an edge, a wide shape is a corner.",
  tries: [
    { ask: "Look at an edge first. What shape do the dots form?",
      set: {  }, do: ["EDGE"], after: 400, check: ["THIS SPOT IS has EDGE"],
      see: "All dots lie on one line. The second eigenvalue is 0.",
      why: "Brightness changes in one direction only. If you slide along the edge nothing changes, so you could not say where on the edge you are." },
    { ask: "Now a corner.",
      set: {  }, do: ["CORNER"], after: 400, check: ["THIS SPOT IS has CORNER"],
      see: "The dots spread in two directions and both eigenvalues are large.",
      why: "The window contains two edges at an angle. Any movement changes the picture, so the spot can be found again in the next frame." },
    { ask: "The corners of the dark triangle are not found. Lower the response threshold to 0.1%.",
      set: { "// RESPONSE THRESHOLD": 0.1 }, do: [], after: 500, check: ["REAL CORNERS FOUND has 31"],
      see: "Now 31 of 32 are found.",
      why: "The response grows with the fourth power of the contrast. Half the contrast gives a sixteenth of the response, so one threshold for the whole picture favors bright areas." },
  ],
  math: [String.raw`R=\det M-k\,(\operatorname{tr}M)^2,\qquad M=\sum_w\begin{bmatrix}I_x^2&I_xI_y\\I_xI_y&I_y^2\end{bmatrix}`, "R is large only if both eigenvalues of M are large. It avoids computing them, which was expensive in 1988."],
  trap: "Expecting it to work across zoom levels. A corner seen from close up looks like a gentle curve. Harris handles rotation but not scale. SIFT was made for that.",
  say: "Harris looks at the gradient covariance in a small window. Two large eigenvalues mean a corner, one an edge, none a flat area. Corners are good points to track because they can be located in both directions. It is invariant to rotation, not to scale.",
};

window.mountDemo(<HarrisDemo />);
