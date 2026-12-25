// demos/pca.jsx — Principal Component Analysis on 2D data.
// Real covariance eigen-decomposition (analytic 2x2); shows principal axes and
// the projection onto PC1.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, Toggle, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 700, H = 440, MAP = 440, SC = 140;
const cx = MAP / 2, cy = H / 2;
const px = (x) => cx + x * SC, py = (y) => cy - y * SC;
let rand;   // made on first use, because the helper lives in another file
const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

function genData(kind, units = 1, n = 160) {
  rand ||= window.repeatableRandom();
  rand.restart(); const pts = [];
  if (kind === "correlated") {
    const ang = Math.PI / 5;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    for (let i = 0; i < n; i++) { const a = gauss() * 0.75, b = gauss() * 0.2; pts.push({ x: a * ca - b * sa, y: a * sa + b * ca }); }
  } else if (kind === "clusters") {
    for (let i = 0; i < n; i++) { const c = i % 2 ? 0.5 : -0.5; pts.push({ x: c + gauss() * 0.18, y: c * 0.8 + gauss() * 0.18 }); }
  } else { // ring
    for (let i = 0; i < n; i++) { const a = rand() * Math.PI * 2, r = 0.8 + gauss() * 0.06; pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.6 }); }
  }
  return units === 1 ? pts : pts.map((p) => ({ x: p.x / units, y: p.y }));
}

function eig2(a, b, c) {
  const m = (a + c) / 2, disc = Math.sqrt(Math.max(0, (a - c) * (a - c) / 4 + b * b));
  const l1 = m + disc, l2 = m - disc;
  let v1 = Math.abs(b) > 1e-9 ? [l1 - c, b] : (a >= c ? [1, 0] : [0, 1]);
  const nrm = Math.hypot(v1[0], v1[1]) || 1; v1 = [v1[0] / nrm, v1[1] / nrm];
  return { l1, l2, v1, v2: [-v1[1], v1[0]] };
}

function PCADemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const dataRef = _useRef(genData("correlated"));
  const [dataset, setDataset] = _useState("correlated");
  const [project, setProject] = _useState(false);
  const [angle, setAngle] = _useState(90);
  const [units, setUnits] = _useState(false);
  const [stats, setStats] = _useState({ pc1: 0, pc2: 0, you: 0, best: 0 });

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const pts = dataRef.current, n = pts.length;
    const mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
    let a = 0, b = 0, c = 0;
    for (const p of pts) { const dx = p.x - mx, dy = p.y - my; a += dx * dx; b += dx * dy; c += dy * dy; }
    a /= n; b /= n; c /= n;
    const { l1, l2, v1, v2 } = eig2(a, b, c);
    const tot = l1 + l2 || 1;

    // axes
    ctx.strokeStyle = "rgba(96,165,250,0.12)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(MAP, cy); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();

    // PC1 line (through centroid)
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, MAP, H); ctx.clip();
    const th = angle * Math.PI / 180, u = [Math.cos(th), Math.sin(th)];   // the reader's own axis
    {
      const t = 2.4;
      ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(px(mx - u[0] * t), py(my - u[1] * t)); ctx.lineTo(px(mx + u[0] * t), py(my + u[1] * t));
      ctx.stroke(); ctx.setLineDash([]);
    }
    // points (+ projection)
    for (const p of pts) {
      const dx = p.x - mx, dy = p.y - my;
      ctx.fillStyle = "#60a5fa";
      ctx.beginPath(); ctx.arc(px(p.x), py(p.y), 3, 0, Math.PI * 2); ctx.fill();
      if (project) {
        const proj = dx * u[0] + dy * u[1];
        const qx = mx + proj * u[0], qy = my + proj * u[1];
        ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(px(p.x), py(p.y)); ctx.lineTo(px(qx), py(qy)); ctx.stroke();
        ctx.fillStyle = "#c084fc"; ctx.beginPath(); ctx.arc(px(qx), py(qy), 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    // eigenvectors (length ~ sqrt eigenvalue)
    const arrow = (v, lam, col) => {
      const s = Math.sqrt(Math.max(0, lam)) * 2.2;
      const ex = mx + v[0] * s, ey = my + v[1] * s;
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(px(mx), py(my)); ctx.lineTo(px(ex), py(ey)); ctx.stroke();
      const ang = Math.atan2(-(ey - my), ex - mx);
      const hx = px(ex), hy = py(ey);
      ctx.beginPath(); ctx.moveTo(hx, hy);
      ctx.lineTo(hx - 9 * Math.cos(ang - 0.4), hy + 9 * Math.sin(ang - 0.4));
      ctx.lineTo(hx - 9 * Math.cos(ang + 0.4), hy + 9 * Math.sin(ang + 0.4));
      ctx.closePath(); ctx.fill();
    };
    arrow(v1, l1, "#fbbf24");
    arrow(v2, l2, "#34d399");
    ctx.fillStyle = "#e0e7ff"; ctx.beginPath(); ctx.arc(px(mx), py(my), 4, 0, Math.PI * 2); ctx.fill();

    ctx.restore();

    // how much of the variance an axis keeps, at every angle
    const keep = (t) => { const p = Math.cos(t), q = Math.sin(t); return (a * p * p + 2 * b * p * q + c * q * q) / tot; };
    const box = [494, 60, 684, 250], ax = window.drawAxes(ctx, box, { x: [0, 180], y: [0, 1], xTicks: [0, 90, 180], yTicks: [0, 0.5, 1], xFmt: (v) => v + "°", yFmt: (v) => v * 100 + "%", yLabel: "VARIANCE KEPT BY EACH AXIS" });
    ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.8; ctx.beginPath(); for (let d = 0; d <= 180; d += 2) { const X = ax.sx(d), Y = ax.sy(keep(d * Math.PI / 180)); d ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); } ctx.stroke();
    const bd = (Math.atan2(v1[1], v1[0]) * 180 / Math.PI + 360) % 180, mark = (d, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ax.sx(d), ax.sy(keep(d * Math.PI / 180)), 5, 0, 7); ctx.fill(); };
    mark(bd, "#fbbf24"); mark(angle, "#c084fc");
    // the data after projection onto the reader's axis
    ctx.font = "9px JetBrains Mono, monospace"; ctx.fillStyle = "#cbd5e1"; ctx.fillText("WHAT IS LEFT: ONE NUMBER PER POINT", 464, 316);
    ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.beginPath(); ctx.moveTo(464, 344); ctx.lineTo(688, 344); ctx.stroke();
    ctx.fillStyle = "rgba(192,132,252,0.55)"; for (const p of pts) { const s = (p.x - mx) * u[0] + (p.y - my) * u[1]; ctx.beginPath(); ctx.arc(576 + Math.max(-110, Math.min(110, s * 62)), 344, 3, 0, 7); ctx.fill(); }

    const next = { pc1: Math.round(100 * l1 / tot), pc2: Math.round(100 * l2 / tot), you: keep(th), best: Math.round(bd) };
    setStats((s) => (s.pc1 === next.pc1 && s.you === next.you && s.best === next.best ? s : next));
  }

  function reseed() { rand.next(); dataRef.current = genData(dataset, units ? 6 : 1); draw(); }
  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  }, []);
  _useEffect(() => { draw(); }, [project, angle]);
  _useEffect(() => { dataRef.current = genData(dataset, units ? 6 : 1); draw(); }, [dataset, units]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// DATASET" value={dataset} onChange={setDataset}
        options={[{ value: "correlated", label: "Correlated" }, { value: "clusters", label: "Clusters" }, { value: "ring", label: "Ring" }]}
        help="The data shape. 'Correlated' has one dominant direction so PCA compresses it well; 'Ring' spreads variance every way, which PCA can't reduce cleanly." />
      <Slider label="// YOUR AXIS" min={0} max={180} step={1} value={angle} onChange={setAngle} suffix="°" tone="violet"
        help="Turn the dashed axis by hand and watch how much of the variance it keeps. PCA finds the best angle directly, without turning." />
      <DemoButton onClick={() => setAngle(stats.best)}>SNAP TO PC1</DemoButton>
      <Toggle label="// FEATURE 1 IN OTHER UNITS" checked={units} onChange={setUnits}
        help="Divides the horizontal feature by 6, as if you had switched from centimeters to inches and a bit more. Nothing about the data changed, but the principal axes do." />
      <Toggle label="// PROJECT THE POINTS" checked={project} onChange={setProject} tone="violet"
        help="Drop every point onto your axis, which is the dimensionality reduction itself. Notice how little is lost when PC2 carries little variance." />
      <DemoButton onClick={reseed} primary>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="YOUR AXIS KEEPS" value={(stats.you * 100).toFixed(0) + "%"} accent="#c084fc" />
        <StatReadout label="PC1 VARIANCE" value={stats.pc1 + "%"} accent="#fbbf24" />
        <StatReadout label="PC2 VARIANCE" value={stats.pc2 + "%"} accent="#34d399" />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "DATA" }, { color: "#fbbf24", label: "PC1" }, { color: "#34d399", label: "PC2" }, { color: "#c084fc", label: "PROJECTED" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        PCA finds the directions along which the data varies most. We center the
        cloud, build its 2&times;2 covariance matrix, and take its eigenvectors.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The <span style={{ color: "#fbbf24" }}>PC1</span> arrow points along the
          direction of greatest variance.
        </DemoLI>
        <DemoLI>
          <span style={{ color: "#34d399" }}>PC2</span> is orthogonal to it, and each
          arrow length is the spread (√eigenvalue) along it.
        </DemoLI>
        <DemoLI>
          The readouts show how much of the total variance each component explains.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Turn on <b>Project the points</b> and press SNAP TO PC1 to collapse every point onto that first axis.
        That is dimensionality reduction: trading the small-variance direction for a
        compact 1-D representation that keeps most of the information. Look at how
        little PC2 carries on the correlated set. The same eigen-decomposition powers
        compression, denoising, and the embeddings you visualize elsewhere in the lab.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        PCA is the default tool for dimensionality reduction, visualization and
        decorrelation: compressing high-dimensional features, denoising, speeding up
        downstream models, and giving a quick 2-D look at data you otherwise cannot
        plot. Under the hood it is an eigen-decomposition of the covariance matrix,
        the same linear-algebra machinery behind whitening, spectral methods and the
        matrix factorization in recommender systems.
      </DemoP>
      <DemoP>
        The "variance explained" idea is the intuition behind much of modern
        representation learning:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Embeddings, autoencoders and latent spaces all chase a compact code that
          keeps the meaningful directions and discards noise.
        </DemoLI>
        <DemoLI>
          The <i>linearity</i> of PCA is also its limit.
        </DemoLI>
        <DemoLI>
          That limit is precisely why nonlinear methods like t-SNE, UMAP and
          autoencoders exist, for data that does not lie near a flat subspace.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Principal Component Analysis"
      subtitle="Turn an axis by hand to find the direction that keeps the most information, then see PCA do it in one step."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/unsupervised-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The amber arrow is the direction with the most spread and green is at a right angle to it. The dashed violet line is your own axis. The chart shows how much variance is kept at each angle, and below it is what remains after projecting.",
  tries: [
    { ask: "Turn your axis to 126°, at a right angle to the cloud. How much is left?",
      set: { "// YOUR AXIS": 126, "// PROJECT THE POINTS": true }, do: [], after: 400, check: ["YOUR AXIS KEEPS < 15%"],
      see: "Less than a tenth. All points land on top of each other.",
      why: "The points hardly differ in that direction. Their differences lie along the cloud, and projection has thrown them away." },
    { ask: "Now snap to the best axis.",
      set: { "// PROJECT THE POINTS": true }, do: ["SNAP TO PC1"], after: 400, check: ["YOUR AXIS KEEPS > 88%"],
      see: "One number per point keeps over 90% of the variance. Your dot in the chart is at the top of the curve.",
      why: "PCA finds this angle from the covariance matrix. Its first eigenvector is the maximum of the curve." },
    { ask: "Record feature 1 in other units. Is PC1 still the same direction?",
      set: { "// FEATURE 1 IN OTHER UNITS": true }, do: ["SNAP TO PC1"], after: 400, check: ["PC1 VARIANCE > 97"],
      see: "No. The arrow turns almost vertical, although nothing in the world has changed.",
      why: "Variance depends on units. The feature with the larger numbers wins, so standardize features that are measured in different units." },
  ],
  math: [String.raw`\Sigma=\tfrac1n X^{\top}X=V\Lambda V^{\top},\qquad \text{kept}=\frac{\lambda_1+\dots+\lambda_k}{\sum_i\lambda_i}`, "Center the data and take the eigenvectors of its covariance. Each eigenvalue is the variance along its direction."],
  trap: "Assuming that directions with much variance are the useful ones. PCA never sees the labels, and the signal may lie in a small component.",
  say: "PCA rotates the data onto orthogonal axes ordered by variance, and I keep the first few. It is computed with an SVD. I center first, standardize when units differ, and fit it on the training data only. It captures linear structure, not curved shapes.",
};

window.mountDemo(<PCADemo />);
