// demos/regression.jsx — linear & logistic regression you can drag.
// Linear: click to scatter points; least-squares closed-form fit + GD path.
// Logistic: two classes; sigmoid + binary cross-entropy via gradient descent.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 640, H = 400;
const BOX = [44, 28, 400, 366], SIDE = [458, 28, 624, 366], YR = [-0.2, 1.2];
const sx = (x) => BOX[0] + x * (BOX[2] - BOX[0]);
const sy = (y) => BOX[3] - (y - YR[0]) / (YR[1] - YR[0]) * (BOX[3] - BOX[1]);
const rand = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const TRUE_M = 0.8, TRUE_B = 0.1;
function genLinear(seed, noise, n = 22) {
  const r = rand(seed);
  return Array.from({ length: n }, (_, i) => { const x = i / (n - 1); return { x, y: TRUE_M * x + TRUE_B + (r() - 0.5) * 2 * noise }; });
}
function genLogistic(seed, spread, n = 60) {
  const r = rand(seed);
  return Array.from({ length: n }, (_, i) => { const label = i % 2, c = label ? 0.7 : 0.3; return { x: c + (r() - 0.5) * spread, y: c + (r() - 0.5) * spread, label }; });
}

// Weighted least squares in closed form. With all weights 1 this is ordinary least squares.
function fitLine(pts, w) {
  let s = 0, sX = 0, sY = 0, sXY = 0, sXX = 0;
  pts.forEach((p, i) => { const k = w ? w[i] : 1; s += k; sX += k * p.x; sY += k * p.y; sXY += k * p.x * p.y; sXX += k * p.x * p.x; });
  const m = pts.length < 2 ? 0 : (s * sXY - sX * sY) / Math.max(1e-9, s * sXX - sX * sX);
  return { m, b: (sY - m * sX) / Math.max(1e-9, s) };
}
// Huber loss: squared for small errors, linear for large ones, so one wild point cannot take over.
// Solved by refitting with weights that shrink as the error grows.
function fitHuber(pts, d = 0.06) {
  let f = fitLine(pts);
  for (let k = 0; k < 60; k++) f = fitLine(pts, pts.map((p) => { const e = Math.abs(p.y - f.m * p.x - f.b); return e <= d ? 1 : d / e; }));
  return f;
}

// Logistic regression: sigmoid of w·x + b, cross-entropy loss, full-batch gradient descent.
const sigmoid = (z) => 1 / (1 + Math.exp(-z));
function bce(pts, { w1, w2, b }) {
  return pts.reduce((s, p) => { const q = Math.min(1 - 1e-7, Math.max(1e-7, sigmoid(w1 * p.x + w2 * p.y + b))); return s - (p.label ? Math.log(q) : Math.log(1 - q)); }, 0) / Math.max(1, pts.length);
}
function gdStep(pts, { w1, w2, b }, lr) {
  let g1 = 0, g2 = 0, gb = 0;
  for (const p of pts) { const d = sigmoid(w1 * p.x + w2 * p.y + b) - p.label; g1 += d * p.x; g2 += d * p.y; gb += d; }
  const k = lr / pts.length;
  return { w1: w1 - k * g1, w2: w2 - k * g2, b: b - k * gb };
}
const W0 = { w1: 0.1, w2: 0.1, b: 0 };

function RegressionDemo() {
  const canvasRef = _useRef(null);
  const wRef = _useRef(W0);
  const lossRef = _useRef([]);
  const [mode, setMode] = _useState("linear");
  const [noise, setNoise] = _useState(0.09);
  const [spread, setSpread] = _useState(0.6);
  const [loss, setLoss] = _useState("squared");
  const [lr, setLr] = _useState(2);
  const [seed, setSeed] = _useState(1);
  const [extra, setExtra] = _useState([]);     // points added by hand
  const [, setTick] = _useState(0);
  const [running, setRunning] = _useState(false);
  const linear = mode === "linear";

  const base = _useMemo(() => (linear ? genLinear(seed, noise) : genLogistic(seed, spread)), [linear, seed, noise, spread]);
  const pts = _useMemo(() => [...base, ...extra], [base, extra]);
  const fit = linear ? (loss === "huber" ? fitHuber(pts) : fitLine(pts)) : null;

  const restart = () => { wRef.current = W0; lossRef.current = [bce(pts, W0)]; setTick((t) => t + 1); };
  _useEffect(() => { if (!linear) restart(); }, [linear, base]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    const w = wRef.current, dot = (p, col) => { ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 4, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "#050817"; ctx.lineWidth = 1; ctx.stroke(); };
    if (!linear) window.paintField(ctx, BOX[0], BOX[1], BOX[2] - BOX[0], BOX[3] - BOX[1], (px, py) => {
      const x = px / (BOX[2] - BOX[0]), y = YR[1] - py / (BOX[3] - BOX[1]) * (YR[1] - YR[0]); return 2 * sigmoid(w.w1 * x + w.w2 * y + w.b) - 1;
    });
    window.drawAxes(ctx, BOX, { x: [0, 1], y: YR, xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.5, 1], xLabel: linear ? "input x" : "feature 1", yLabel: linear ? "output y" : "feature 2", grid: linear });
    ctx.save(); ctx.beginPath(); ctx.rect(BOX[0], BOX[1], BOX[2] - BOX[0], BOX[3] - BOX[1]); ctx.clip();
    const line = (m, b, col, lw, dash = []) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(sx(0), sy(b)); ctx.lineTo(sx(1), sy(m + b)); ctx.stroke(); ctx.setLineDash([]); };
    if (linear) {
      line(TRUE_M, TRUE_B, "rgba(148,163,184,0.6)", 1.3, [5, 4]);
      ctx.strokeStyle = "rgba(192,132,252,0.7)"; ctx.lineWidth = 1.4;
      for (const p of pts) { ctx.beginPath(); ctx.moveTo(sx(p.x), sy(p.y)); ctx.lineTo(sx(p.x), sy(fit.m * p.x + fit.b)); ctx.stroke(); }
      line(fit.m, fit.b, "#fbbf24", 2.4);
      pts.forEach((p) => dot(p, "#60a5fa"));
    } else {
      if (Math.abs(w.w2) > 1e-3) line(-w.w1 / w.w2, -w.b / w.w2, "#fbbf24", 2.2);
      pts.forEach((p) => dot(p, p.label ? "#c084fc" : "#60a5fa"));
    }
    ctx.restore();

    if (linear) {
      // What each point adds to the loss, largest first: who is really pulling the line?
      const errs = pts.map((p) => (p.y - fit.m * p.x - fit.b) ** 2).sort((a, b) => b - a), tot = errs.reduce((a, b) => a + b, 0) || 1;
      ctx.font = "9px JetBrains Mono, monospace"; ctx.fillStyle = "#cbd5e1"; ctx.fillText("SHARE OF THE SQUARED", SIDE[0], SIDE[1] - 7 - 10 + 10); ctx.fillText("ERROR, BY POINT", SIDE[0], SIDE[1] + 6);
      const rh = Math.min(13, (SIDE[3] - SIDE[1] - 16) / errs.length);
      errs.forEach((e, i) => { const y = SIDE[1] + 16 + i * rh, q = e / tot; ctx.fillStyle = q > 0.4 ? "#f87171" : "rgba(192,132,252,0.7)"; ctx.fillRect(SIDE[0], y, Math.max(1, q * (SIDE[2] - SIDE[0] - 34)), rh - 3); if (i < 3) { ctx.fillStyle = "#94a3b8"; ctx.fillText(Math.round(q * 100) + "%", SIDE[0] + q * (SIDE[2] - SIDE[0] - 34) + 5, y + rh - 4); } });
    } else {
      const h = lossRef.current, top = Math.max(0.8, ...h.slice(0, 1)), n = Math.max(200, h.length - 1);
      const a = window.drawAxes(ctx, SIDE, { x: [0, n], y: [0, top], xTicks: [0, n], yTicks: [0, 0.2, 0.4, 0.6, 0.8], xLabel: "", yLabel: "LOSS DURING TRAINING" });
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.8; ctx.beginPath(); h.forEach((v, i) => (i ? ctx.lineTo(a.sx(i), a.sy(Math.min(top, v))) : ctx.moveTo(a.sx(i), a.sy(Math.min(top, v))))); ctx.stroke();
    }
  });

  _useEffect(() => {
    if (!running || linear) return;
    let id; const due = window.makePacer();
    const loop = (t) => {
      let k = due(t, 60);
      if (k) { for (; k > 0; k--) { wRef.current = gdStep(pts, wRef.current, lr); lossRef.current.push(bce(pts, wRef.current)); } setTick((v) => v + 1); }
      if (lossRef.current.length > 3000) { setRunning(false); return; }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [running, linear, lr, pts]);

  const onClick = (e) => {
    const r = canvasRef.current.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, py = (e.clientY - r.top) * H / r.height;
    const x = (px - BOX[0]) / (BOX[2] - BOX[0]), y = YR[0] + (BOX[3] - py) / (BOX[3] - BOX[1]) * (YR[1] - YR[0]);
    if (x < 0 || x > 1 || y < YR[0] || y > YR[1]) return;
    setExtra((q) => [...q, { x, y, label: e.shiftKey ? 0 : 1 }]);
  };

  const mse = linear ? pts.reduce((s, p) => s + (p.y - fit.m * p.x - fit.b) ** 2, 0) / pts.length : 0;
  const mean = pts.reduce((s, p) => s + p.y, 0) / pts.length, r2 = 1 - mse / (pts.reduce((s, p) => s + (p.y - mean) ** 2, 0) / pts.length);
  const w = wRef.current, acc = linear ? 0 : pts.filter((p) => (w.w1 * p.x + w.w2 * p.y + w.b > 0 ? 1 : 0) === p.label).length / pts.length;

  const stage = <canvas ref={canvasRef} onClick={onClick} style={{ width: "100%", maxWidth: W, borderRadius: 4, cursor: "crosshair" }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// MODE" value={mode} onChange={(v) => { setMode(v); setRunning(false); setExtra([]); }}
        options={[{ value: "linear", label: "Linear" }, { value: "logistic", label: "Logistic" }]}
        help="Linear regression predicts a number with a line. Logistic regression predicts the probability of a class with a sigmoid and cross-entropy." />
      {linear ? (
        <>
          <Slider label="// NOISE" min={0} max={0.25} step={0.01} value={noise} onChange={setNoise}
            help="How far the points scatter around the true line (dashed gray). The same random draws are stretched, so you can compare settings." />
          <SegmentedControl label="// LOSS" value={loss} onChange={setLoss}
            options={[{ value: "squared", label: "Squared" }, { value: "huber", label: "Huber" }]}
            help="Squared error punishes a big miss far more than several small ones. Huber switches to a straight line for big misses, so outliers count less." />
          <DemoButton onClick={() => setExtra((q) => [...q, { x: 0.95, y: -0.1 }])} tone="violet">ADD OUTLIER</DemoButton>
        </>
      ) : (
        <>
          <Slider label="// CLASS SPREAD" min={0.3} max={1} step={0.05} value={spread} onChange={setSpread}
            help="How wide each class is. Above about 0.8 the two classes overlap and no line can be perfect." />
          <Slider label="// LEARNING RATE" min={0.1} max={20} step={0.1} value={lr} onChange={setLr} tone="violet"
            help="Gradient descent step size on the cross-entropy loss." />
          <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
          <DemoButton onClick={() => { setRunning(false); restart(); }}>RESTART TRAINING</DemoButton>
        </>
      )}
      <DemoButton onClick={() => { setExtra([]); setSeed((s) => s + 1); }} primary={linear}>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {linear ? (
          <>
            <StatReadout label="SLOPE (TRUE 0.8)" value={fit.m.toFixed(2)} accent="#fbbf24" />
            <StatReadout label="INTERCEPT (TRUE 0.1)" value={fit.b.toFixed(2)} accent="#fbbf24" />
            <StatReadout label="MSE" value={mse.toFixed(4)} />
            <StatReadout label="R²" value={r2.toFixed(2)} accent="#c084fc" />
          </>
        ) : (
          <>
            <StatReadout label="CROSS-ENTROPY" value={bce(pts, w).toFixed(3)} accent="#fbbf24" />
            <StatReadout label="ACCURACY" value={(acc * 100).toFixed(0) + "%"} accent="#34d399" />
            <StatReadout label="WEIGHT SIZE" value={Math.hypot(w.w1, w.w2).toFixed(1)} accent="#c084fc" />
            <StatReadout label="STEPS" value={Math.max(0, lossRef.current.length - 1)} />
          </>
        )}
      </div>
      <Legend items={linear
        ? [{ color: "#60a5fa", label: "DATA" }, { color: "#fbbf24", label: "FIT" }, { color: "#c084fc", label: "RESIDUAL" }, { color: "#94a3b8", label: "TRUE LINE" }]
        : [{ color: "#60a5fa", label: "CLASS 0" }, { color: "#c084fc", label: "CLASS 1" }, { color: "#fbbf24", label: "BOUNDARY" }]} />
      <div className="t-mono-s" style={{ color: "var(--dim)", fontSize: 10, marginTop: -4 }}>
        Click the plot to add points{linear ? "" : ", shift-click for class 0"}.
      </div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        <b>Linear regression</b> finds the line that minimizes squared error to the
        data. The violet sticks show each residual and the amber line is the unique
        least-squares solution. There is no iteration: the optimum has a closed form,
        because MSE is convex in (slope, intercept). Add a point and the line moves
        immediately; crank noise up and the slope estimate moves away from the dashed true line.
        Press ADD OUTLIER to see one point take over the fit, then switch to the{" "}
        <b>Huber</b> loss to take the power back.
      </DemoP>
      <DemoP>
        <b>Logistic regression</b> changes two things:
      </DemoP>
      <DemoUL>
        <DemoLI>
          The line becomes a probability, the sigmoid of <i>w&middot;x + b</i>.
        </DemoLI>
        <DemoLI>The loss becomes binary cross-entropy.</DemoLI>
        <DemoLI>
          There is no closed form, so we run real gradient descent. Hit <b>TRAIN</b>{" "}
          and watch the boundary rotate toward the gap as the loss falls.
          Shift-click to add class-0 points and see the model adapt.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        These two models are the floor of supervised learning, and almost every model
        you will meet later is a generalization of one of them. The least-squares fit
        of linear regression is the same math as PCA and the linear case of LoRA: it
        is projecting onto a subspace. Logistic regression is literally the last layer
        of a classifier network, since <i>softmax</i> over logits is multi-class
        logistic regression stitched onto learned features.
      </DemoP>
      <DemoP>
        The <b>loss</b> choice, MSE against binary cross-entropy, is your first feel
        for why we pick losses at all:
      </DemoP>
      <DemoUL>
        <DemoLI>MSE assumes Gaussian noise.</DemoLI>
        <DemoLI>BCE assumes Bernoulli outcomes.</DemoLI>
        <DemoLI>Match the noise model to the data, or training fights you.</DemoLI>
      </DemoUL>
      <DemoP>
        And the gradient descent you are watching on the logistic side is the same
        algorithm scaled up to a billion parameters in modern training. The only
        thing that changed is what sits between the input and the loss.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Linear & Logistic Regression"
      subtitle="Fit a line, break it with a single point, then repair it. Then turn the line into a classifier."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/supervised-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Linear: the amber line is the fit, violet sticks are the errors, and the bars on the right show which points cause them. Logistic: the color is the predicted class, darker where the model is unsure, and the chart shows the loss.",
  tries: [
    { ask: "Add a single bad point and see what it does to the slope.",
      set: { "// MODE": "Linear" }, do: ["ADD OUTLIER"], after: 300, check: ["SLOPE (TRUE 0.8) < 0.6"],
      see: "The slope drops from about 0.8 to about 0.55. That one point causes most of the squared error.",
      why: "Squaring makes a miss that is 10 times larger count 100 times as much. The line gives up on many good points to please a bad one." },
    { ask: "Keep the bad point and switch to the Huber loss.",
      set: { "// MODE": "Linear", "// LOSS": "Huber" }, do: ["ADD OUTLIER"], after: 300, check: ["SLOPE (TRUE 0.8) > 0.65"],
      see: "The line goes back to nearly where it was, and MSE gets worse.",
      why: "Huber counts large errors linearly, so one point has limited pull. MSE is worse because this line no longer tries to minimize it." },
    { ask: "Train the classifier on two classes that do not touch. When does the loss stop falling?",
      set: { "// MODE": "Logistic", "// CLASS SPREAD": 0.35, "// LEARNING RATE": 20 }, do: ["TRAIN"], after: 5000, check: ["ACCURACY > 99%", "WEIGHT SIZE > 8"],
      see: "It never does. Accuracy is 100% early on, yet the weights keep growing.",
      why: "Once every point is on the right side, larger weights make the model more confident and the loss smaller, without end. Regularization stops this." },
  ],
  math: [String.raw`\hat w=(X^{\top}X)^{-1}X^{\top}y,\qquad \nabla_w L_{\text{logistic}}=\tfrac1n X^{\top}(\sigma(Xw)-y)`, "Linear regression has a direct solution. Logistic regression has none, but its loss is convex, so gradient descent finds the best answer."],
  trap: "Reading coefficients as importance when the features have different units or are correlated. Standardize them first, and do not read cause into them.",
  say: "Linear regression is maximum likelihood with Gaussian noise. Logistic regression is linear in the log-odds and is trained with cross-entropy. Both are strong baselines. I add L2 for stability, L1 to select features, and Huber when there are outliers.",
};

window.mountDemo(<RegressionDemo />);
