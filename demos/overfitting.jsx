// demos/overfitting.jsx — polynomial regression / bias-variance playground.
// Real least-squares fit (normal equations + ridge) solved in JS. Crank the
// degree and watch train error fall while test error explodes.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 540, H = 280, H2 = 180, YMIN = -1.7, YMAX = 1.7;
const gaussStd = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const px = x => (x + 1) / 2 * W;
const py = y => H - (y - YMIN) / (YMAX - YMIN) * H;

const TRUE = {
  sine: x => Math.sin(Math.PI * x),
  cubic: x => 2 * x * x * x - x,
  step: x => (x < 0 ? -0.5 : 0.5),
};

function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const piv = M[c][c];
    if (Math.abs(piv) < 1e-12) continue;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / piv;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => (Math.abs(M[i][i]) < 1e-12 ? 0 : r[n] / M[i][i]));
}
// Chebyshev polynomials instead of plain powers of x: the same curves, but the least-squares
// system stays solvable at degree 15.
const basis = (x, m) => { const p = [1, x]; for (let j = 2; j < m; j++) p.push(2 * x * p[j - 1] - p[j - 2]); return p.slice(0, m); };
function fitPoly(xs, ys, deg, lambda) {
  const m = deg + 1;
  const XtX = Array.from({ length: m }, () => Array(m).fill(0));
  const Xty = Array(m).fill(0);
  for (let i = 0; i < xs.length; i++) {
    const pw = basis(xs[i], m);
    for (let a = 0; a < m; a++) { Xty[a] += pw[a] * ys[i]; for (let b = 0; b < m; b++) XtX[a][b] += pw[a] * pw[b]; }
  }
  for (let a = 0; a < m; a++) XtX[a][a] += lambda + 1e-9;
  return solveLinear(XtX, Xty);
}
const predict = (w, x) => { const p = basis(x, w.length); let s = 0; for (let j = 0; j < w.length; j++) s += w[j] * p[j]; return s; };
const MAXDEG = 15, NTEST = 300;
const rmse = (w, xs, ys) => Math.sqrt(xs.reduce((a, x, i) => a + (predict(w, x) - ys[i]) ** 2, 0) / xs.length);

function OverfittingDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const dataRef = _useRef({ trX: [], trY: [], teX: [], teY: [] });

  const [fn, setFn] = _useState("sine");
  const [degree, setDegree] = _useState(3);
  const [n, setN] = _useState(14);
  const [noise, setNoise] = _useState(0.18);
  const [lambda, setLambda] = _useState(0);
  const [stats, setStats] = _useState({ tr: 0, te: 0, best: "—", status: "—" });

  function gen() {
    const f = TRUE[fn];
    // One random point per equal slice, never at its edge. Two points almost on top of each other need
    // coefficients so large that the solver cannot hit both, and "error zero" would not be true.
    const draw1 = (k) => { const X = Array.from({ length: k }, (_, i) => (i + 0.1 + 0.8 * Math.random()) / k * 2 - 1); return [X, X.map(x => f(x) + gaussStd() * noise)]; };
    const [trX, trY] = draw1(n), [teX, teY] = draw1(NTEST);
    dataRef.current = { trX, trY, teX, teY };
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H + H2);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    ctx.strokeStyle = "rgba(96,165,250,0.15)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(W, py(0)); ctx.moveTo(px(0), 0); ctx.lineTo(px(0), H); ctx.stroke();

    const { trX, trY, teX, teY } = dataRef.current;
    const f = TRUE[fn];
    // true function
    ctx.strokeStyle = "rgba(148,163,184,0.7)"; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) { const x = -1 + i / 100; const Y = py(f(x)); i ? ctx.lineTo(px(x), Y) : ctx.moveTo(px(x), Y); }
    ctx.stroke(); ctx.setLineDash([]);
    // fit
    const w = fitPoly(trX, trY, degree, lambda);
    ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2.5; ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 300; i++) {
      const x = -1 + i / 150; let Y = predict(w, x);
      Y = Math.max(YMIN - 1, Math.min(YMAX + 1, Y));
      const cy = py(Y);
      if (!started) { ctx.moveTo(px(x), cy); started = true; } else ctx.lineTo(px(x), cy);
    }
    ctx.stroke();
    // points
    const dot = (x, y, col) => { ctx.fillStyle = col; ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px(x), py(y), 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
    ctx.fillStyle = "rgba(251,191,36,0.55)"; teX.forEach((x, i) => { if (i % 5 === 0) { ctx.beginPath(); ctx.arc(px(x), py(teY[i]), 2, 0, 7); ctx.fill(); } });
    trX.forEach((x, i) => dot(x, trY[i], "#60a5fa"));
    ctx.restore();

    // every degree at once: training error only falls, test error turns around
    const curve = Array.from({ length: MAXDEG + 1 }, (_, d) => { const q = fitPoly(trX, trY, d, lambda); return [rmse(q, trX, trY), rmse(q, teX, teY)]; });
    const [tr, te] = curve[degree], best = curve.reduce((b, v, i) => (v[1] < curve[b][1] ? i : b), 0);
    const lg = (v) => Math.log10(Math.max(0.01, Math.min(10, v)));
    const { sx, sy } = window.drawAxes(ctx, [44, H + 34, W - 14, H + H2 - 34], { x: [0, MAXDEG], y: [-2, 1], xTicks: [0, 3, 6, 9, 12, 15], yTicks: [-2, -1, 0, 1], yFmt: (p) => String(Math.pow(10, p)), xLabel: "polynomial degree", yLabel: "RMSE (log scale)" });
    ctx.strokeStyle = "rgba(226,232,240,0.7)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sx(degree), sy(-2)); ctx.lineTo(sx(degree), sy(1)); ctx.stroke();
    [["#60a5fa", 0], ["#fbbf24", 1]].forEach(([col, k]) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath(); curve.forEach((v, d) => { d ? ctx.lineTo(sx(d), sy(lg(v[k]))) : ctx.moveTo(sx(d), sy(lg(v[k]))); }); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx(degree), sy(lg(curve[degree][k])), 4, 0, 7); ctx.fill();
    });
    const status = te < curve[best][1] * 1.25 ? "GOOD FIT" : degree < best ? "UNDERFITTING" : "OVERFITTING";
    setStats({ tr: tr.toFixed(3), te: te > 99 ? "OVER 99" : te.toFixed(3), best, status });
  }

  function reseed() { gen(); draw(); }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H + H2);
    gen(); draw();
  }, []);
  _useEffect(() => { draw(); }, [degree, lambda]);
  _useEffect(() => { gen(); draw(); }, [fn, n, noise]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// TRUE FUNCTION" value={fn} onChange={setFn}
        options={[{ value: "sine", label: "Sine" }, { value: "cubic", label: "Cubic" }, { value: "step", label: "Step" }]}
        help="The hidden function the model tries to recover from noisy samples. Sine and cubic are smooth; the step is discontinuous and hard for a polynomial to fit cleanly." />
      <Slider label="// POLYNOMIAL DEGREE" min={0} max={15} value={degree} onChange={setDegree} tone="violet"
        help="Model capacity. Low degree is too rigid (underfit); very high degree can bend through every training point and memorize the noise (overfit)." />
      <Slider label="// DATA POINTS" min={8} max={80} value={n} onChange={setN}
        help="How many training points the fit gets to see. The test set is always 300 fresh points. More data makes overfitting harder to trigger at the same degree, because the curve has more constraints to satisfy." />
      <Slider label="// NOISE" min={0} max={0.5} step={0.02} value={noise} onChange={setNoise}
        help="Random scatter added to each sample. More noise gives a high-capacity model more spurious wiggle to chase and memorize." />
      <Slider label="// RIDGE λ" min={0} max={0.1} step={0.002} value={lambda} onChange={setLambda} tone="violet"
        help="L2 regularization strength. It penalizes large coefficients, shrinking the wild high-degree wiggles toward a smoother, more general fit." />
      <DemoButton onClick={reseed} primary>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="TRAIN RMSE" value={stats.tr} />
        <StatReadout label="TEST RMSE" value={stats.te} accent="#fbbf24" />
        <StatReadout label="BEST DEGREE" value={stats.best} />
      </div>
      <StatReadout label="STATUS" value={stats.status}
        accent={stats.status === "OVERFITTING" ? "#f87171" : stats.status === "GOOD FIT" ? "#34d399" : "var(--blue-lt)"} />
      <Legend items={[{ color: "#60a5fa", label: "TRAIN" }, { color: "#fbbf24", label: "TEST" }, { color: "#c084fc", label: "FIT" }, { color: "rgba(148,163,184,0.8)", label: "TRUTH" }]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        The violet curve is a polynomial fitted to the blue <b>training</b> points.
        The dashed line is the truth it never sees, and the small amber dots are{" "}
        <b>test</b> points held back to grade it. The chart below repeats the fit at
        every degree.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Start at degree 1. It is underfit, too rigid to follow the curve.
        </DemoLI>
        <DemoLI>
          Raise the degree and the fit improves, until it does not. Past a point the
          curve contorts to pass through every training point, and <b>test RMSE</b>{" "}
          shoots up while train RMSE keeps falling. That gap <i>is</i> overfitting.
        </DemoLI>
        <DemoLI>
          Add a little <b>ridge λ</b> to tame the wild high-degree wiggles, or add
          more <b>data points</b> and watch overfitting get harder to trigger.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The bias-variance tradeoff you are watching is the central tension of all
        supervised learning, not a polynomial quirk. The gap between <b>train</b> and{" "}
        <b>test</b> error, the <i>generalization gap</i>, is the number every
        practitioner actually monitors. It is why real projects hold out validation
        and test sets, use early stopping, and never trust training accuracy alone. A
        model that aces training and fails on new data is the most common way ML
        quietly ships broken.
      </DemoP>
      <DemoP>Every lever here has a deep-learning counterpart:</DemoP>
      <DemoUL>
        <DemoLI>
          <b>Ridge λ</b> is L2 regularization, the same <i>weight decay</i> you set
          on every neural network. Its cousins are dropout and data augmentation.
        </DemoLI>
        <DemoLI>
          <b>Degree</b> is model capacity, the same reason giant models demand giant
          datasets to avoid memorizing.
        </DemoLI>
        <DemoLI>
          More <b>data points</b> is the oldest fix of all, and still the best one
          when you can get them.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Once you can read this plot, "my model overfits" becomes a problem with a
        menu of known answers.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Overfitting Lab"
      subtitle="Fit a polynomial to noisy points, then grade it on points it has never seen. Find the degree where the two errors part ways."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the violet curve is the fit, the dashed line is the truth, blue points are what it trained on and the small amber dots are fresh test data. Bottom: training and test error at every degree. The vertical line marks the degree you chose.",
  tries: [
    { ask: "Give the fit 15 degrees of freedom for 14 points. What happens to the two errors?",
      set: { "// POLYNOMIAL DEGREE": 14, "// DATA POINTS": 14 }, do: [], after: 500, check: ["STATUS has OVER", "TRAIN RMSE < 0.05"],
      see: "Training error falls to almost zero. Test error explodes, often past 1 and sometimes far past it.",
      why: "With as many parameters as points the curve can pass through all of them, noise included. Between the points nothing holds it down." },
    { ask: "Keep the same degree, but collect 80 points. Is it still overfitting?",
      set: { "// POLYNOMIAL DEGREE": 14, "// DATA POINTS": 80 }, do: [], after: 500, check: ["TEST RMSE < 0.6"],
      see: "Much less. The curve follows the truth almost everywhere and the two errors nearly meet.",
      why: "Overfitting is about capacity relative to data. The model did not get simpler. The data now leaves it far less freedom." },
    { ask: "Back to 14 points. Can a small ridge penalty do what the extra data did?",
      set: { "// POLYNOMIAL DEGREE": 14, "// DATA POINTS": 14, "// RIDGE λ": 0.06 }, do: [], after: 500, check: ["TEST RMSE < 1.2"],
      see: "Most of it. The wild swings are gone and the test curve at the bottom stays flat instead of climbing.",
      why: "The penalty makes large coefficients expensive, and wild swings need large coefficients. You keep the flexible model and lose the freedom to abuse it." },
  ],
  math: [String.raw`\min_w\ \lVert Xw-y\rVert^2+\lambda\lVert w\rVert^2`, "Fit the points, but pay for large weights. λ sets the price."],
  trap: "Picking the degree with the lowest test error and then reporting that same number. Once you choose with it, it is no longer a clean test. Choose on validation data and test once.",
  say: "I diagnose it from the two curves. If both errors are high, the model is underfitting. If training error is low and test error is high, it is overfitting, and I would try more data first, then regularization, then a smaller model.",
};

window.mountDemo(<OverfittingDemo />);
