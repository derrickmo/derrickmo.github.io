// demos/sift.jsx — the full SIFT pipeline on a synthetic scene whose transform is
// known exactly, so every match can be scored right or wrong. Scale space, DoG
// extrema, edge rejection, orientation assignment, the 128-D descriptor, and Lowe's
// ratio test — with the orientation step switchable, because that is what buys
// rotation invariance and the demo should be able to prove it rather than claim it.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const TAU = Math.PI * 2;
const SZ = 130, W = 720, H = 372;

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; }

function gkernel(sigma) {
  const r = Math.max(1, Math.ceil(sigma * 3)), k = new Float64Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k[i + r] = v; s += v; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return { k, r };
}
function blur(img, w, h, sigma) {
  const { k, r } = gkernel(sigma);
  const t = new Float64Array(w * h), o = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let i = -r; i <= r; i++) a += k[i + r] * img[y * w + Math.min(w - 1, Math.max(0, x + i))];
    t[y * w + x] = a;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let i = -r; i <= r; i++) a += k[i + r] * t[Math.min(h - 1, Math.max(0, y + i)) * w + x];
    o[y * w + x] = a;
  }
  return o;
}

// DoG is a BLOB detector. A scene of a few large flat rectangles gives it almost
// nothing to fire on, so the scene is a field of blobs at assorted radii and
// polarities, which is what makes different levels of the scale space respond. They
// are packed close enough to touch: a lone round blob looks the same from every side, so
// neither the orientation nor the descriptor has anything to hold on to.
const BLOBS = [
  [-22, -16, 5, 0.86], [-46, -9, 7, 0.38], [6, 21, 7, 0.26], [13, 3, 5, 0.91], [-1, -13, 5, 0.22],
  [10, -8, 6, 0.19], [-9, -42, 6, 0.92], [-20, 18, 6, 0.35], [-21, -8, 4, 0.76], [-14, 44, 5, 0.32],
  [-30, -20, 4, 0.27], [39, 21, 3, 0.35], [-31, 25, 5, 0.22], [-1, -1, 3, 0.89], [-28, 13, 5, 0.24],
  [15, -22, 5, 0.36], [-13, -31, 3, 0.71], [6, 33, 6, 0.18], [-14, 8, 7, 0.3], [-40, -26, 6, 0.7],
  [41, -15, 5, 0.75], [38, -28, 3, 0.25], [41, -24, 3, 0.65], [-45, -17, 4, 0.63], [-35, -20, 3, 0.89],
  [-10, -6, 6, 0.27], [20, -39, 3, 0.72], [19, 13, 2, 0.89], [-15, 38, 3, 0.64], [19, -1, 3, 0.32],
  [-38, 16, 2, 0.18], [26, 24, 2, 0.72], [13, 19, 4, 0.28], [42, -5, 5, 0.24], [12, -42, 4, 0.33],
  [-3, 40, 5, 0.81], [23, -27, 3, 0.79], [46, 4, 6, 0.27], [28, 22, 2, 0.22], [-39, 21, 6, 0.74],
  [16, -33, 5, 0.29], [-15, -3, 3, 0.21], [-11, 25, 5, 0.8], [-4, -6, 3, 0.9],
];

// Shapes live in a canonical frame and are sampled through the INVERSE transform, so
// the same physical points exist in every rendering and ground truth is exact.
function scene(rotDeg, scl, noise) {
  const img = new Float64Array(SZ * SZ), rand = rng(5);
  for (let i = 0; i < img.length; i++) img[i] = 0.12 + rand() * noise;
  const rot = (rotDeg * Math.PI) / 180, cs = Math.cos(-rot), sn = Math.sin(-rot), c = SZ / 2;
  for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
    const ux = ((x - c) * cs - (y - c) * sn) / scl, uy = ((x - c) * sn + (y - c) * cs) / scl;
    let v = null;
    for (const [bx, by, br, bv] of BLOBS) if (Math.hypot(ux - bx, uy - by) < br) v = bv;
    if (ux > -46 && ux < -30 && uy > -46 && uy < -30) v = 0.88;
    if (v != null) img[y * SZ + x] = v;
  }
  return img;
}

function detect(img, contrast, edgeR) {
  const nScales = 7, s0 = 1.6, kf = Math.SQRT2;
  const scales = [], sigmas = [];
  for (let i = 0; i < nScales; i++) { const sg = s0 * Math.pow(kf, i); sigmas.push(sg); scales.push(blur(img, SZ, SZ, sg)); }
  const dog = [];
  for (let i = 0; i < nScales - 1; i++) {
    const d = new Float64Array(SZ * SZ);
    for (let j = 0; j < d.length; j++) d[j] = scales[i + 1][j] - scales[i][j];
    dog.push(d);
  }
  const kps = [];
  let rejectedEdge = 0, rejectedContrast = 0;
  for (let l = 1; l < dog.length - 1; l++) {
    for (let y = 6; y < SZ - 6; y++) for (let x = 6; x < SZ - 6; x++) {
      const v = dog[l][y * SZ + x];
      let isMax = true, isMin = true;
      for (let dl = -1; dl <= 1 && (isMax || isMin); dl++)
        for (let dy = -1; dy <= 1 && (isMax || isMin); dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dl && !dy && !dx) continue;
            const u = dog[l + dl][(y + dy) * SZ + x + dx];
            if (u >= v) isMax = false;
            if (u <= v) isMin = false;
          }
      if (!isMax && !isMin) continue;
      if (Math.abs(v) < contrast) { rejectedContrast++; continue; }
      // A ridge has one large and one small principal curvature. Those points slide
      // ALONG the edge between frames, so they are rejected however strong they look.
      const D = dog[l];
      const dxx = D[y * SZ + x + 1] + D[y * SZ + x - 1] - 2 * v;
      const dyy = D[(y + 1) * SZ + x] + D[(y - 1) * SZ + x] - 2 * v;
      const dxy = (D[(y + 1) * SZ + x + 1] - D[(y + 1) * SZ + x - 1] - D[(y - 1) * SZ + x + 1] + D[(y - 1) * SZ + x - 1]) / 4;
      const tr = dxx + dyy, det = dxx * dyy - dxy * dxy;
      if (det <= 0 || (tr * tr) / det > ((edgeR + 1) ** 2) / edgeR) { rejectedEdge++; continue; }
      kps.push({ x, y, l, sigma: sigmas[l] });
    }
  }
  return { kps, dog, scales, rejectedEdge, rejectedContrast };
}

function gradients(img) {
  const mag = new Float64Array(SZ * SZ), ang = new Float64Array(SZ * SZ);
  for (let y = 1; y < SZ - 1; y++) for (let x = 1; x < SZ - 1; x++) {
    const gx = img[y * SZ + x + 1] - img[y * SZ + x - 1];
    const gy = img[(y + 1) * SZ + x] - img[(y - 1) * SZ + x];
    mag[y * SZ + x] = Math.hypot(gx, gy);
    ang[y * SZ + x] = Math.atan2(gy, gx);
  }
  return { mag, ang };
}
// Every direction within 80% of the strongest gets its own copy of the keypoint, and each
// peak is refined below the 10-degree bin width by fitting a parabola, both as in the paper.
function orientations(mag, ang, kp) {
  const r = Math.round(3 * kp.sigma), hist = new Float64Array(36);
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = kp.x + dx, y = kp.y + dy;
    if (x < 1 || y < 1 || x >= SZ - 1 || y >= SZ - 1) continue;
    const wgt = Math.exp(-(dx * dx + dy * dy) / (2 * (1.5 * kp.sigma) ** 2));
    let b = Math.floor(((ang[y * SZ + x] + Math.PI) / TAU) * 36) % 36;
    if (b < 0) b += 36;
    hist[b] += wgt * mag[y * SZ + x];
  }
  const top = Math.max(...hist), out = [];
  for (let i = 0; i < 36; i++) {
    const L = hist[(i + 35) % 36], R = hist[(i + 1) % 36], C = hist[i];
    if (C < 0.8 * top || C < L || C <= R) continue;
    out.push(((i + 0.5 + (L - R) / (2 * (L - 2 * C + R) || 1)) / 36) * TAU - Math.PI);
  }
  return out;
}
function descriptor(mag, ang, kp, theta, useOrientation) {
  const rot = useOrientation ? theta : 0;
  const cos = Math.cos(-rot), sin = Math.sin(-rot), scale = kp.sigma * 3;
  // sqrt(2): the patch is a square that turns with the keypoint, and its corners reach further.
  const desc = new Float64Array(128), span = Math.ceil(scale * 2.5 * Math.SQRT2);
  for (let dy = -span; dy <= span; dy++) for (let dx = -span; dx <= span; dx++) {
    const x = kp.x + dx, y = kp.y + dy;
    if (x < 1 || y < 1 || x >= SZ - 1 || y >= SZ - 1) continue;
    const rx = (dx * cos - dy * sin) / scale, ry = (dx * sin + dy * cos) / scale;
    if (Math.abs(rx) >= 2.5 || Math.abs(ry) >= 2.5) continue;
    let a = ang[y * SZ + x] - rot;
    while (a < -Math.PI) a += TAU;
    while (a >= Math.PI) a -= TAU;
    // Each gradient is shared between the 8 nearest bins (2 columns, 2 rows, 2 directions). Put
    // whole into one bin, a tiny turn moves it to the next one and the descriptor jumps.
    const w = Math.exp(-(rx * rx + ry * ry) / 8) * mag[y * SZ + x];
    const fx = rx + 1.5, fy = ry + 1.5, fb = ((a + Math.PI) / TAU) * 8 - 0.5;
    const ix = Math.floor(fx), iy = Math.floor(fy), ib = Math.floor(fb);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) {
      const cx = ix + i, cy = iy + j;
      if (cx < 0 || cy < 0 || cx > 3 || cy > 3) continue;
      desc[(cy * 4 + cx) * 8 + ((ib + k + 8) % 8)] +=
        w * (i ? fx - ix : 1 - fx + ix) * (j ? fy - iy : 1 - fy + iy) * (k ? fb - ib : 1 - fb + ib);
    }
  }
  // normalise, clip at 0.2, renormalise: the clip stops a handful of huge gradients
  // dominating, which is what makes the descriptor tolerant of illumination change.
  let n = Math.hypot(...desc) || 1;
  for (let i = 0; i < 128; i++) desc[i] = Math.min(desc[i] / n, 0.2);
  n = Math.hypot(...desc) || 1;
  for (let i = 0; i < 128; i++) desc[i] /= n;
  return desc;
}
function features(img, useOrientation, contrast, edgeR) {
  const det = detect(img, contrast, edgeR);
  // Gradients come from the blurred copy the keypoint was found in, not from the raw image,
  // so the descriptor ignores detail finer than the keypoint itself.
  const grads = det.scales.map(gradients);
  return {
    ...det,
    feats: det.kps.flatMap((kp) => {
      const { mag, ang } = grads[kp.l];
      return orientations(mag, ang, kp).map((th) => ({ ...kp, theta: th, desc: descriptor(mag, ang, kp, th, useOrientation) }));
    }),
  };
}
function match(a, b, ratio) {
  const out = [];
  for (let i = 0; i < a.length; i++) {
    let b1 = Infinity, b2 = Infinity, bi = -1;
    for (let j = 0; j < b.length; j++) {
      let d = 0;
      for (let k = 0; k < 128; k++) { const t = a[i].desc[k] - b[j].desc[k]; d += t * t; }
      if (d < b1) { b2 = b1; b1 = d; bi = j; } else if (d < b2) b2 = d;
    }
    if (bi >= 0 && (ratio >= 1 || b1 < ratio * ratio * b2)) out.push({ i, j: bi });
  }
  return out;
}

function SiftDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [rot, setRot] = _useState(45);
  const [scl, setScl] = _useState(1);
  const [ratio, setRatio] = _useState(0.8);
  const [useOri, setUseOri] = _useState("yes");
  const [edgeR, setEdgeR] = _useState(10);
  const [stats, setStats] = _useState({ ka: 0, kb: 0, m: 0, prec: 0, rejEdge: 0 });

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const A = scene(0, 1, 0.05), B = scene(rot, scl, 0.05);
    const ori = useOri === "yes";
    const fa = features(A, ori, 0.004, edgeR), fb = features(B, ori, 0.004, edgeR);
    const ms = match(fa.feats, fb.feats, ratio);

    const panel = 346, cell = panel / SZ, gap = 28, oxB = panel + gap;
    const paint = (img, ox) => {
      const im = ctx.createImageData(SZ, SZ);
      for (let i = 0; i < SZ * SZ; i++) {
        const g = Math.round(Math.min(1, Math.max(0, img[i])) * 255);
        im.data[i * 4] = g; im.data[i * 4 + 1] = g; im.data[i * 4 + 2] = g; im.data[i * 4 + 3] = 255;
      }
      const off = document.createElement("canvas");
      off.width = SZ; off.height = SZ; off.getContext("2d").putImageData(im, 0, 0);
      ctx.drawImage(off, ox, 22, panel, panel);
    };
    paint(A, 0); paint(B, oxB);

    const drawKp = (kp, ox, color) => {
      const px = ox + kp.x * cell, py = 22 + kp.y * cell, r = Math.max(3, kp.sigma * cell * 1.6);
      ctx.strokeStyle = color; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.stroke();
      // the tick is the assigned orientation - the frame the descriptor is read in
      ctx.beginPath(); ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(kp.theta) * r, py + Math.sin(kp.theta) * r); ctx.stroke();
    };
    const usedA = new Set(ms.map((m) => m.i)), usedB = new Set(ms.map((m) => m.j));
    fa.feats.forEach((k, i) => drawKp(k, 0, usedA.has(i) ? "rgba(96,165,250,0.95)" : "rgba(148,163,184,0.28)"));
    fb.feats.forEach((k, i) => drawKp(k, oxB, usedB.has(i) ? "rgba(96,165,250,0.95)" : "rgba(148,163,184,0.28)"));

    // ground truth is exact, because we generated the transform
    const rr = (rot * Math.PI) / 180, cs = Math.cos(rr), sn = Math.sin(rr), c = SZ / 2;
    let ok = 0;
    for (const m of ms) {
      const a = fa.feats[m.i], b = fb.feats[m.j];
      const ux = (a.x - c) * scl, uy = (a.y - c) * scl;
      const ex = c + ux * cs - uy * sn, ey = c + ux * sn + uy * cs;
      const good = Math.hypot(b.x - ex, b.y - ey) < 6;
      if (good) ok++;
      ctx.strokeStyle = good ? "rgba(52,211,153,0.85)" : "rgba(248,113,113,0.85)";
      ctx.lineWidth = good ? 1.4 : 1;
      ctx.beginPath();
      ctx.moveTo(a.x * cell, 22 + a.y * cell);
      ctx.lineTo(oxB + b.x * cell, 22 + b.y * cell);
      ctx.stroke();
    }

    ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace";
    ctx.fillText("ORIGINAL", 0, 14); ctx.fillText("TURNED BY " + rot + "°, " + scl.toFixed(2) + " TIMES AS LARGE", oxB, 14);

    setStats({ ka: fa.feats.length, kb: fb.feats.length, m: ms.length, bad: ms.length - ok,
               prec: ms.length ? ok / ms.length : 0, rejEdge: fa.rejectedEdge });
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
    // eslint-disable-next-line
  }, []);
  _useEffect(() => { draw(); /* eslint-disable-next-line */ }, [rot, scl, ratio, useOri, edgeR]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// ROTATION (deg)" min={0} max={180} step={5} value={rot} onChange={setRot}
        help="Rotate the second image. With orientation normalization on, matching barely notices; turn it off and this slider destroys the descriptor." />
      <Slider label="// SCALE" min={0.7} max={1.6} step={0.05} value={scl} onChange={setScl}
        help="Resize the second image. Scale invariance comes from a different mechanism - searching the scale space and describing each keypoint in units of ITS OWN sigma - so it survives whether or not orientation is on." />
      <SegmentedControl label="// ORIENTATION NORMALIZATION" value={useOri} onChange={setUseOri}
        options={[{ value: "yes", label: "On" }, { value: "no", label: "Off" }]}
        help="Whether the descriptor is read in a frame rotated to the keypoint's own dominant gradient direction. This one switch IS rotation invariance: at 45 degrees and a ratio of 0.8 it keeps 39 matches, all correct, and without it 2 survive and both are wrong." />
      <Slider label="// LOWE RATIO" min={0.5} max={1} step={0.05} value={ratio} onChange={setRatio}
        help="Keep a match only if the best descriptor distance is closer than this fraction of the SECOND best. It is a distinctiveness test rather than a distance threshold, which is why it works when no absolute cutoff does. 1.0 disables it." />
      <Slider label="// EDGE THRESHOLD (r)" min={2} max={30} value={edgeR} onChange={setEdgeR}
        help="Reject keypoints whose curvature ratio exceeds this - points lying along an edge rather than at a blob. They look strong but slide along the edge between frames, so keeping them adds unreliable matches." />
      <StatReadout label="KEYPOINTS" value={`${stats.ka} / ${stats.kb}`} accent="#60a5fa" />
      <StatReadout label="MATCHES KEPT" value={String(stats.m)} accent="#c084fc" />
      <StatReadout label="WRONG MATCHES" value={String(stats.bad || 0)} accent="#f87171" />
      <StatReadout label="REJECTED AS EDGES" value={String(stats.rejEdge)} accent="#fbbf24" />
      <Legend items={[{ color: "#34d399", label: "CORRECT" }, { color: "#f87171", label: "WRONG" }, { color: "#60a5fa", label: "matched keypoint, size = its scale" }, { color: "#64748b", label: "no match" }]} />
      <div className="t-mono-s" style={{ color: "var(--dim)", fontSize: 10 }}>
        Set rotation to 45 and toggle orientation normalisation.
      </div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        SIFT answers a question that sounds impossible: find the same physical point in
        two images taken at different sizes and angles, without knowing the
        transformation. It does it in four steps.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Search a <b>scale space</b> of progressively blurred copies for blob-like
          extrema, then throw away the ones lying along edges.
        </DemoLI>
        <DemoLI>
          Give each survivor an <b>orientation</b> from its own dominant gradient
          direction.
        </DemoLI>
        <DemoLI>
          Describe the patch around it in a frame aligned to that orientation and
          sized by its own scale.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The two invariances come from two different places, and the demo separates
        them. <b>Scale</b> invariance comes from the search itself, since a keypoint is
        found at the blur level where it looks most blob-like and the descriptor is
        measured in units of that sigma. <b>Rotation</b> invariance comes entirely from
        the orientation step. Set rotation to 45° and toggle it: with normalisation on, 39
        matches survive and all of them are correct. With it off, 2 survive and both are
        wrong. One switch, and the method stops working.
      </DemoP>
      <DemoP>
        The last slider is the part people underrate. Lowe's <b>ratio test</b> keeps a
        match only if the nearest descriptor is much closer than the second nearest,
        which is a test of <i>distinctiveness</i> rather than of distance, because a
        good absolute threshold does not exist. Drive it at 45°: up to 0.8 every kept match
        is correct. At 0.9 about one in six is wrong, and at 1.0, which switches the test
        off, all 69 descriptors find a partner and about four in ten are wrong. The errors
        arrive in that narrow band above 0.8, the value the paper recommends.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        SIFT is the reason a decade of vision worked. Panorama stitching, structure from
        motion, visual SLAM and image retrieval all rest on finding correspondences
        between views, and RANSAC (next door in this catalogue) is what turns those noisy
        correspondences into a geometric model. The two together, a distinctive local descriptor plus robust fitting, were the
        pipeline.
      </DemoP>
      <DemoP>
        Learned features displaced it for recognition, but the ideas did not go away. The
        scale-space search is what feature pyramids do; the local-patch-with-orientation
        idea reappears in learned descriptors like SuperPoint; and the ratio test is
        still the standard way to filter learned matches too. For geometric tasks with
        little training data, classical keypoints remain competitive, which is why they
        are still in production systems rather than only in textbooks.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="SIFT"
      subtitle="Find the same point in two pictures, even after one was turned and resized."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/advanced-cv/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The same scene twice, the second one turned and resized. Circles are keypoints, and their size is the scale at which they were found. Green lines are correct matches, red ones are wrong.",
  tries: [
    { ask: "Turn the second picture by 120°.",
      set: { "// ROTATION (deg)": 120 }, do: [], after: 900, check: ["MATCHES KEPT > 20", "WRONG MATCHES < 5"],
      see: "Most matches survive and nearly all are correct.",
      why: "Each keypoint finds its own main direction first, and is then described relative to it. If the picture turns, the description turns with it." },
    { ask: "Switch that step off, at 45°.",
      set: { "// ORIENTATION NORMALIZATION": "Off" }, do: [], after: 900, check: ["MATCHES KEPT < 10"],
      see: "Almost all matches are lost, and the few that remain are wrong.",
      why: "The descriptions are now read along fixed axes, so the same corner looks different after turning." },
    { ask: "Accept every closest match: ratio 1.",
      set: { "// LOWE RATIO": 1 }, do: [], after: 900, check: ["WRONG MATCHES > 10"],
      see: "Many more matches, and about a third of them are wrong.",
      why: "Every point has a closest partner, even if it has no true one. The ratio test keeps a match only if the best is clearly better than the second best." },
  ],
  math: [String.raw`\frac{\|f-f_1\|}{\|f-f_2\|}<0.8`, "Compare the distance to the best and to the second best candidate. Close to 1 means the match is ambiguous."],
  trap: "Using the matches directly. Some are always wrong, so the next step is RANSAC to find a transformation that most of them agree on.",
  say: "SIFT finds blobs in scale space, gives each one a scale and an orientation, and describes it by 128 numbers of gradient histograms. That makes it invariant to scale and rotation and robust to light. ORB is a fast free alternative. Learned features such as SuperPoint do better on hard viewpoint changes.",
};

window.mountDemo(<SiftDemo />);
