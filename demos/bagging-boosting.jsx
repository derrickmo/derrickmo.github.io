// demos/bagging-boosting.jsx — two ways to ensemble trees, and why they differ.
//
// Both combine many regression trees, but they attack opposite errors:
//   BAGGING   — fit each tree on a bootstrap resample of the data, then AVERAGE.
//               Trees are deep (high variance, low bias); averaging cancels the
//               variance. Parallel, order-independent. (Random forests add this.)
//   BOOSTING  — fit trees SEQUENTIALLY, each to the residual the ensemble still
//               gets wrong, adding a shrunken step ν·tree. Trees are shallow
//               (high bias, low variance); stacking them drives the bias down.
// Same base learner (a CART regression tree), opposite philosophy: bagging wants
// strong learners and reduces variance; boosting wants weak learners and reduces
// bias. We fit both honestly on a noisy 1-D curve.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 700, H = 400;

function BaggingBoostingDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [method, setMethod] = _useState("boosting");
  const [M, setM] = _useState(25);
  const [depth, setDepth] = _useState(2);
  const [nu, setNu] = _useState(0.3);
  const [noise, setNoise] = _useState(0.15);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const ref = _useRef(null);

  function rng(s0) { let s = s0 >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function randn(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const truef = (x) => 0.5 + 0.4 * Math.sin(2 * Math.PI * x) - 0.18 * x;

  // CART regression tree on 1-D x
  function buildTree(xs, ys, d) {
    const n = ys.length, mean = ys.reduce((a, b) => a + b, 0) / n;
    if (d === 0 || n < 4) return { leaf: true, val: mean };
    // SSE of current node
    let bestThr = null, bestSSE = Infinity, bestL = null, bestR = null;
    const idx = xs.map((x, i) => i).sort((a, b) => xs[a] - xs[b]);
    for (let s = 1; s < n; s++) {
      const thr = (xs[idx[s - 1]] + xs[idx[s]]) / 2;
      if (xs[idx[s]] === xs[idx[s - 1]]) continue;
      const L = [], R = [];
      for (let i = 0; i < n; i++) (xs[i] <= thr ? L : R).push(ys[i]);
      if (!L.length || !R.length) continue;
      const ml = L.reduce((a, b) => a + b, 0) / L.length, mr = R.reduce((a, b) => a + b, 0) / R.length;
      let sse = 0; L.forEach(v => sse += (v - ml) ** 2); R.forEach(v => sse += (v - mr) ** 2);
      if (sse < bestSSE) { bestSSE = sse; bestThr = thr; bestL = L; bestR = R; }
    }
    if (bestThr === null) return { leaf: true, val: mean };
    const lx = [], ly = [], rx = [], ry = [];
    for (let i = 0; i < n; i++) { if (xs[i] <= bestThr) { lx.push(xs[i]); ly.push(ys[i]); } else { rx.push(xs[i]); ry.push(ys[i]); } }
    return { leaf: false, thr: bestThr, left: buildTree(lx, ly, d - 1), right: buildTree(rx, ry, d - 1) };
  }
  function predTree(t, x) { while (!t.leaf) t = x <= t.thr ? t.left : t.right; return t.val; }

  function build() {
    const r = rng(seed * 2246822519);
    const N = 40;
    const xs = Array.from({ length: N }, () => r());
    const ys = xs.map(x => truef(x) + noise * randn(r));
    const G = 120, grid = Array.from({ length: G }, (_, i) => i / (G - 1));
    let predGrid;
    // error after each tree, up to 60, so the chart shows what adding trees does
    const hist = [];
    const score = (p, at) => hist.push([ys.reduce((s, y, i) => s + (at[i] - y) ** 2, 0) / N, grid.reduce((s, x, g) => s + (p[g] - truef(x)) ** 2, 0) / G]);
    let one = null;
    if (method === "bagging") {
      const acc = new Array(G).fill(0), own = new Array(N).fill(0);
      for (let m = 0; m < 60; m++) {
        const bx = [], by = []; for (let i = 0; i < N; i++) { const j = Math.floor(r() * N); bx.push(xs[j]); by.push(ys[j]); }
        const t = buildTree(bx, by, depth);
        for (let g = 0; g < G; g++) acc[g] += predTree(t, grid[g]);
        for (let i = 0; i < N; i++) own[i] += predTree(t, xs[i]);
        const now = acc.map((v) => v / (m + 1)); score(now, own.map((v) => v / (m + 1))); if (!m) one = now; if (m === M - 1) predGrid = now;
      }
    } else { // gradient boosting
      const F0 = ys.reduce((a, b) => a + b, 0) / N;
      let Ftrain = new Array(N).fill(F0);
      const acc = new Array(G).fill(F0);
      for (let m = 0; m < 60; m++) {
        const resid = ys.map((y, i) => y - Ftrain[i]);
        const t = buildTree(xs, resid, depth);
        for (let i = 0; i < N; i++) Ftrain[i] += nu * predTree(t, xs[i]);
        for (let g = 0; g < G; g++) acc[g] += nu * predTree(t, grid[g]);
        score(acc, Ftrain); if (!m) one = acc.slice(); if (m === M - 1) predGrid = acc.slice();
      }
    }
    // Measured at the points themselves. Reading the curve off the plotting grid instead put a floor
    // under the training error, which hid that boosting can fit the noise completely.
    const [trainMSE, testMSE] = hist[M - 1];
    ref.current = { xs, ys, grid, predGrid, trainMSE, testMSE, hist, one };
  }
  _useEffect(() => { build(); setTick(t => t + 1); /* eslint-disable-next-line */ }, [method, M, depth, nu, noise, seed]);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px JetBrains Mono, monospace"; ctx.textBaseline = "alphabetic";
    const st = ref.current; if (!st) return;
    const box = [40, 34, 432, 366], ylo = -0.4, yhi = 1.4, cl = (y) => Math.max(ylo, Math.min(yhi, y));
    const { sx: PX, sy: PY } = window.drawAxes(ctx, box, { x: [0, 1], y: [ylo, yhi], xTicks: [0, 0.5, 1], yTicks: [0, 0.5, 1], xLabel: "x", yLabel: method === "bagging" ? "AVERAGE OF " + M + " TREES, EACH ON A RESAMPLE" : "SUM OF " + M + " TREES, EACH ON WHAT IS LEFT" });
    const curve = (v, col, lw, dash = []) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash); ctx.beginPath(); st.grid.forEach((x, g) => (g ? ctx.lineTo(PX(x), PY(cl(v[g]))) : ctx.moveTo(PX(x), PY(cl(v[g]))))); ctx.stroke(); ctx.setLineDash([]); };
    curve(st.one, "rgba(148,163,184,0.45)", 1.2);
    curve(st.grid.map(truef), "#34d399", 1.8, [5, 4]);
    ctx.fillStyle = "rgba(96,165,250,0.8)"; st.xs.forEach((x, i) => { ctx.beginPath(); ctx.arc(PX(x), PY(cl(st.ys[i])), 3, 0, 7); ctx.fill(); });
    curve(st.predGrid, "#c084fc", 2.6);
    // training and test error after every tree
    const R = [490, 34, 686, 366], top = Math.max(0.02, ...st.hist.slice(4).map((q) => Math.max(q[0], q[1]))) * 1.15;
    const a = window.drawAxes(ctx, R, { x: [1, 60], y: [0, top], xTicks: [1, 20, 40, 60], xLabel: "number of trees", yLabel: "ERROR AS TREES ARE ADDED" });
    [["#60a5fa", 0], ["#34d399", 1]].forEach(([col, k]) => { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); st.hist.forEach((q, i) => { const X = a.sx(i + 1), Y = a.sy(Math.min(top, q[k])); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a.sx(M), a.sy(Math.min(top, st.hist[M - 1][k])), 4, 0, 7); ctx.fill(); });
    ctx.font = "10px JetBrains Mono, monospace"; ctx.textAlign = "right"; ctx.fillStyle = "#60a5fa"; ctx.fillText("on the training points", R[2] - 4, R[1] + 14); ctx.fillStyle = "#34d399"; ctx.fillText("against the truth", R[2] - 4, R[1] + 28); ctx.textAlign = "left";
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  });

  const st = ref.current;
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// METHOD" value={method} onChange={setMethod}
        options={[{ value: "bagging", label: "Bagging" }, { value: "boosting", label: "Boosting" }]}
        help="Bagging averages trees fit on bootstrap resamples, which reduces variance and wants DEEP trees. Boosting adds trees sequentially to the residual, which reduces bias and wants SHALLOW trees. Flip and re-tune depth to feel the difference." />
      <Slider label="// N ESTIMATORS" min={1} max={60} step={1} value={M} onChange={setM}
        help="Number of trees. Drag it up and watch the ensemble form. Bagging smooths toward a stable average; boosting refines the fit round by round." />
      <Slider label="// TREE DEPTH" min={1} max={5} step={1} value={depth} onChange={setDepth}
        help="Depth of each base tree. Set it deep (4-5) for bagging so each tree is a high-variance learner to average away; set it shallow (1-2) for boosting so each is a weak learner that only nudges the residual." />
      <Slider label="// LEARNING RATE ν" min={0.05} max={1} step={0.05} value={nu} onChange={setNu}
        help="Boosting only: shrinkage on each added tree. Smaller ν needs more trees but generalizes better (less overfitting). Has no effect in bagging." />
      <Slider label="// NOISE" min={0.05} max={0.4} step={0.01} value={noise} onChange={setNoise}
        help="Label noise. Boosting with too many deep trees will start chasing this noise so test MSE rises. That is the classic boosting overfitting failure mode." />
      <DemoButton onClick={() => setSeed(s => s + 1)} primary>RESAMPLE</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="TRAIN MSE" value={st ? st.trainMSE.toFixed(4) : "—"} accent="#60a5fa" />
        <StatReadout label="TEST MSE" value={st ? st.testMSE.toFixed(4) : "—"} accent="#34d399" />
      </div>
      <Legend items={[
        { color: "#c084fc", label: "ensemble prediction" },
        { color: "#94a3b8", label: "first tree alone" },
        { color: "#34d399", label: "true function" },
        { color: "#60a5fa", label: "noisy training data" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Both methods stack the same kind of tree, but in opposite ways.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>BAGGING</b> with a deep tree (depth 4-5): a single deep tree would
          overfit wildly, but each is trained on a different bootstrap sample, so
          averaging {M} of them cancels the per-tree noise and lands near the truth.
          That is variance reduction, and the trees never needed to talk to each other.
        </DemoLI>
        <DemoLI>
          <b>BOOSTING</b> with a shallow tree (depth 1-2): one stump is hopeless, but
          each new tree is fit to whatever the running sum still gets wrong, so the
          ensemble climbs toward the curve one correction at a time. That is bias
          reduction.
        </DemoLI>
        <DemoLI>
          Drag <b>N ESTIMATORS</b> to watch each build up, and the learning rate ν to
          see the speed-against-overfitting trade in boosting. Small ν with many
          trees generalizes best.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Then crank <b>NOISE</b> and push the depth and count of boosting up: train
        MSE keeps falling but test MSE turns back up. Boosting will happily memorize
        noise, while the averaging in bagging makes it far more robust. That contrast
        is the whole story. Bagging is a variance machine, boosting is a bias machine.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the engine behind the most reliable models in tabular ML.{" "}
        <strong>Random forests</strong> are bagging with extra per-split feature
        randomness. <strong>Gradient boosting</strong> (XGBoost, LightGBM, CatBoost)
        is the boosting shown here, and still wins a large share of Kaggle tabular
        competitions. The framing connects directly to the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/bias-variance-decomp/`} style={{ color: "#a855f7" }}>bias-variance decomposition</a>,
        and the base learner is the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/decision-tree/`} style={{ color: "#a855f7" }}>decision tree</a>.
      </DemoP>
      <DemoP>Three caveats:</DemoP>
      <DemoUL>
        <DemoLI>
          Bagging barely helps stable, high-bias learners, because averaging a stump
          with a stump is still a stump. It needs high-variance base models.
        </DemoLI>
        <DemoLI>
          Boosting is sequential, so harder to parallelize, and sensitive to noise and
          learning rate. Without shrinkage and early stopping it overfits.
        </DemoLI>
        <DemoLI>
          Gradient boosting generalizes residual fitting to any differentiable loss
          via functional gradient descent, which is why it handles classification,
          ranking and survival models, not just the squared-error regression here.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Bagging vs Boosting"
      subtitle="Two ways to turn weak trees into a strong model: average many independent ones, or let each one fix the last one's mistakes."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: blue dots are the data, dashed green is the truth, gray is the first tree alone and violet is the whole ensemble. Right: the error after each added tree, on the training points and against the truth.",
  tries: [
    { ask: "Bagging with deep trees: how much better is the average than one tree?",
      set: { "// METHOD": "Bagging", "// TREE DEPTH": 5, "// N ESTIMATORS": 60, "// NOISE": 0.3 }, do: [], after: 400, check: ["TEST MSE < 0.03"],
      see: "The gray tree jumps at every noisy point. The violet average is much calmer, and the green error drops quickly and then stays flat.",
      why: "Each tree saw a different resample, so their mistakes differ and partly cancel. More trees never hurt, they only stop helping." },
    { ask: "Boosting with deep trees on the same noisy data.",
      set: { "// METHOD": "Boosting", "// TREE DEPTH": 5, "// N ESTIMATORS": 60, "// NOISE": 0.3 }, do: [], after: 400, check: ["TRAIN MSE < 0.01", "TEST MSE > 0.03"],
      see: "The training error goes to zero while the error against the truth rises. It ends more than twice as high as with bagging.",
      why: "Every new tree is trained on what is still wrong. When the signal is used up, the only thing left to learn is the noise." },
    { ask: "Boosting with stumps, trees of depth 1, and a small learning rate.",
      set: { "// METHOD": "Boosting", "// TREE DEPTH": 1, "// N ESTIMATORS": 60, "// LEARNING RATE ν": 0.1, "// NOISE": 0.3 }, do: [], after: 400, check: ["TEST MSE < 0.03"],
      see: "One stump is hopeless, but 60 of them follow the curve, and the error is lower than with deep trees.",
      why: "Weak learners fix the big mistakes first. Boosting lowers bias step by step, so it wants simple trees and a small step." },
  ],
  math: [String.raw`\text{Bagging: }\tfrac1M\sum_m f_m(x)\qquad\text{Boosting: }F_m=F_{m-1}+\nu f_m,\ f_m\approx y-F_{m-1}`, "Bagging averages independent trees. Boosting adds trees that each repair what is still wrong, scaled down by ν."],
  trap: "Saying more trees overfit a random forest. They do not. In boosting they can, so stop when the validation error stops improving.",
  say: "Bagging trains deep trees in parallel on resamples and averages them, which reduces variance. Boosting trains shallow trees one after another on the residuals, which reduces bias. On tabular data I start with gradient boosting, small learning rate and early stopping.",
};

window.mountDemo(<BaggingBoostingDemo />);
