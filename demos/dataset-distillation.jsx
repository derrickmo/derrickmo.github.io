// demos/dataset-distillation.jsx — distill a dataset into a few synthetic points.
//
// Dataset distillation learns a tiny SYNTHETIC training set on which a model
// trained from scratch generalizes almost as well as one trained on all the
// data. This demo implements KIP (Kernel Inducing Points, Nguyen et al.): the
// model is closed-form kernel ridge regression, so we can backprop the
// downstream loss straight into the coordinates of the synthetic support points.
//   predict(x) = k(x, S) · (K_SS + λI)^{-1} y_S
//   loss       = mean_t (predict(x_t) − y_t)²   over the FULL data
// We move the m synthetic points (squares) by gradient descent on that loss.
// They migrate to the spots that best summarize the real decision boundary —
// often nothing like real samples, but maximally informative for the model.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 430, N = 160, WIDTH = 0.18, RIDGE = 0.02, BLUE = "#60a5fa", VIOLET = "#c084fc", GREEN = "#34d399";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const SHAPES = {
  moons: { label: "Two moons", f: (r, y) => { const a = Math.PI * r(); return y > 0 ? [0.36 + 0.26 * Math.cos(a), 0.42 + 0.34 * Math.sin(a)] : [0.62 - 0.26 * Math.cos(a), 0.6 - 0.34 * Math.sin(a)]; } },
  ring: { label: "Ring", f: (r, y) => { const a = 2 * Math.PI * r(), q = y > 0 ? 0.13 * Math.sqrt(r()) : 0.3 + 0.08 * r(); return [0.5 + q * Math.cos(a), 0.5 + q * Math.sin(a)]; } },
  stripes: { label: "Stripes", f: (r, y) => [((r() * 2) | 0) * 0.46 + (y > 0 ? 0.08 : 0.31) + 0.15 * r(), 0.1 + 0.8 * r()] },
};
const near = (a, b) => Math.exp(-((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) / (2 * WIDTH * WIDTH));
// Kernel ridge regression: solve (K + ridge) c = y exactly. f(x) is then a weighted sum of bumps.
function solve(S, y) { const n = S.length, A = S.map((p, i) => [...S.map((q, j) => near(p, q) + (i === j ? RIDGE : 0)), y[i]]); for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } const c = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let j = i + 1; j < n; j++) s -= A[i][j] * c[j]; c[i] = s / A[i][i]; } return (x) => S.reduce((s, p, i) => s + c[i] * near(p, x), 0); }
const lossOf = (f, D) => D.reduce((s, d) => s + (f(d.x) - d.y) ** 2, 0) / D.length, rightOf = (f, D) => D.filter((d) => f(d.x) * d.y > 0).length / D.length;
function newRun(shape, m, seed) {
  const r = window.repeatableRandom(seed), mk = (n) => Array.from({ length: n }, (_, i) => { const y = i % 2 ? 1 : -1; return { x: SHAPES[shape].f(r, y).map((v) => v + 0.025 * gauss(r)), y }; }), D = mk(N), T = mk(400), y = Array.from({ length: m }, (_, i) => (i % 2 ? 1 : -1)), S = y.map((v) => [...D.filter((d) => d.y === v)[(r() * N / 2) | 0].x]);
  let luck = 0; for (let k = 0; k < 60; k++) { const p = y.map((v) => D.filter((d) => d.y === v)[(r() * N / 2) | 0].x); luck += rightOf(solve(p, y), T) / 60; } return { D, T, y, S, start: S.map((p) => [...p]), g1: S.map(() => [0, 0]), g2: S.map(() => [0, 0]), n: 0, hist: [rightOf(solve(S, y), T)], luck, full: rightOf(solve(D.map((d) => d.x), D.map((d) => d.y)), T) };
}
// Move every point a little in the direction that lowers the loss on all real points.
function step(m) { m.n++; const g = m.S.map((p, i) => [0, 1].map((k) => { const o = p[k]; p[k] = o + 1e-3; const a = lossOf(solve(m.S, m.y), m.D); p[k] = o - 1e-3; const b = lossOf(solve(m.S, m.y), m.D); p[k] = o; return (a - b) / 2e-3; })); m.S.forEach((p, i) => [0, 1].forEach((k) => { m.g1[i][k] = 0.9 * m.g1[i][k] + 0.1 * g[i][k]; m.g2[i][k] = 0.99 * m.g2[i][k] + 0.01 * g[i][k] ** 2; p[k] = Math.max(0, Math.min(1, p[k] - 0.012 * m.g1[i][k] / (1 - 0.9 ** m.n) / (Math.sqrt(m.g2[i][k] / (1 - 0.99 ** m.n)) + 1e-6))); })); m.hist.push(rightOf(solve(m.S, m.y), m.T)); }

function DatasetDistillationDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [shape, setShape] = _useState("moons");
  const [count, setCount] = _useState(6);
  const [seed, setSeed] = _useState(1);
  const [running, setRunning] = _useState(false);
  const [, setTick] = _useState(0);
  const key = shape + count + "/" + seed; if (!run.current || run.current.key !== key) { run.current = newRun(shape, count, seed); run.current.key = key; } const m = run.current, now = m.hist[m.hist.length - 1];

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const S = 392, G = 40, c = S / G, f = solve(m.S, m.y), X = (p) => p[0] * S, Y = (p) => 20 + (1 - p[1]) * S; write("SMALL DOTS: REAL DATA. SQUARES: THE INVENTED POINTS", 0, 11); for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const v = f([(i + 0.5) / G, 1 - (j + 0.5) / G]), q = Math.min(1, Math.abs(v)); ctx.fillStyle = v > 0 ? `rgba(192,132,252,${0.05 + 0.28 * q})` : `rgba(96,165,250,${0.05 + 0.28 * q})`; ctx.fillRect(i * c, 20 + j * c, c + 0.5, c + 0.5); }
    m.D.forEach((d) => { ctx.fillStyle = d.y > 0 ? "rgba(216,180,254,0.7)" : "rgba(147,197,253,0.7)"; ctx.beginPath(); ctx.arc(X(d.x), Y(d.x), 2.2, 0, 7); ctx.fill(); }); m.S.forEach((p, i) => { ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X(m.start[i]), Y(m.start[i])); ctx.lineTo(X(p), Y(p)); ctx.stroke(); ctx.fillStyle = m.y[i] > 0 ? VIOLET : BLUE; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.fillRect(X(p) - 7, Y(p) - 7, 14, 14); ctx.strokeRect(X(p) - 7, Y(p) - 7, 14, 14); });
    write("RIGHT ON NEW POINTS", 424, 11); const n = Math.max(60, m.n), a = window.drawAxes(ctx, [460, 28, W - 8, 280], { x: [0, n], y: [0.4, 1], xTicks: window.niceTicks(0, n, 4), yTicks: [0.4, 0.6, 0.8, 1], yFmt: pct, xLabel: "steps" }), hline = (v, col, t, dy) => { ctx.strokeStyle = col; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(460, a.sy(v)); ctx.lineTo(W - 8, a.sy(v)); ctx.stroke(); ctx.setLineDash([]); write(t, W - 12, a.sy(v) + dy, col, undefined, "right"); }; hline(m.full, GREEN, "trained on all 160 points", -5); hline(m.luck, "#94a3b8", `${count} real points, on average`, 13); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.4; ctx.beginPath(); m.hist.forEach((v, i) => ctx.lineTo(a.sx(i), a.sy(v))); ctx.stroke(); ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(a.sx(m.n), a.sy(now), 5, 0, 7); ctx.fill();
    write("HOW MUCH DATA IS LEFT", 424, 330); ctx.fillStyle = "rgba(148,163,184,0.3)"; ctx.fillRect(424, 342, 288, 16); ctx.fillStyle = "#fbbf24"; ctx.fillRect(424, 342, 288 * count / N, 16); write(`${count} of 160 points, ${(100 * count / N).toFixed(1)}%`, 424, 378, "#e2e8f0", "600 12px JetBrains Mono, monospace");
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer(), loop = (t) => { const k = Math.min(2, due(t, 30)); for (let i = 0; i < k; i++) step(run.current); if (k) setTick((v) => v + 1); if (run.current.n >= 300) setRunning(false); else raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); for (let i = 0; i < 60; i++) step(m); setTick((v) => v + 1); }}>60 STEPS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">NEW START</DemoButton>
      </div>
      <Slider label="// INVENTED POINTS" min={2} max={12} step={2} value={count} onChange={(v) => { setRunning(false); setCount(v); }} help="Half of them belong to each class." />
      <SegmentedControl label="// DATA" value={shape} onChange={(v) => { setRunning(false); setShape(v); }} options={Object.entries(SHAPES).map(([value, o]) => ({ value, label: o.label }))} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="WITH THE INVENTED POINTS" value={Math.round(now * 100) + "%"} accent="#fbbf24" />
        <StatReadout label="WITH AS MANY REAL POINTS" value={Math.round(m.luck * 100) + "%"} accent="#94a3b8" />
        <StatReadout label="WITH ALL 160 POINTS" value={Math.round(m.full * 100) + "%"} accent={GREEN} />
        <StatReadout label="STEPS" value={m.n} />
      </div>
      <Legend items={[{ color: VIOLET, label: "class A" }, { color: BLUE, label: "class B" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Can a few points teach a model as much as a whole dataset? <b>Dataset distillation</b>{" "}
        does not choose points, it <b>invents</b> them. It moves them until a model trained
        only on them does well on all real data.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Train a model on the invented points. Here this can be solved in one go.
        </DemoLI>
        <DemoLI>
          Measure its mistakes on the <b>real</b> data, and move every invented point so that
          they get smaller.
        </DemoLI>
        <DemoLI>
          The points need not look like real ones. They end up where they shape the{" "}
          <b>border</b> best.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This saves time if many models are trained on the same data, for example when testing
        settings. But the points are made for <b>one kind</b> of model. For a different one
        they often work much worse.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Dataset distillation (Wang et al. 2018; KIP, gradient/trajectory matching)
        compresses a training set into a few synthetic examples that train a model
        almost as well as the original. It powers fast neural-architecture search,
        continual learning (tiny replay buffers), and privacy-preserving data release,
        and it's the synthetic-data cousin of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/coreset/`} style={{ color: "#a855f7" }}>coresets</a>: coresets <i>select</i> real points, distillation <i>synthesizes</i> new ones,
        which can be far more compact. It also connects to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/distillation/`} style={{ color: "#a855f7" }}>model distillation</a>
        (compress the model) and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/active-learning/`} style={{ color: "#a855f7" }}>active learning</a>
        (which real points matter).
      </DemoP>
      <DemoP>
        Caveats: the synthetic set is optimized for a specific model class and objective. Distill for kernel ridge here and it won't transfer cleanly to a
        deep net, and KIP-style methods need the inner learner to be differentiable
        (closed-form or unrolled). It can also overfit the distillation target,
        capturing quirks of this dataset rather than the underlying distribution. Real
        deep-net distillation is expensive (backprop through training) and is an
        active research area; this kernel version is the tractable, honest core of the
        idea.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Dataset Distillation"
      subtitle="Six invented points that replace a dataset"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Small dots are the real data. Squares are the invented points, with a line from where they started.","The shading shows the model that was trained only on the squares.","Right: how good it is, compared with real points."],
  tries: [
    { ask: "Are six points enough?",
      set: { "// INVENTED POINTS": 6, "// DATA": "Two moons" }, do: ["60 STEPS", "60 STEPS"], after: 700, check: ["WITH THE INVENTED POINTS > 95", "WITH AS MANY REAL POINTS < 92"],
      see: "The squares move a little, and the border takes the shape of the moons. The result is as good as with all 160 points.",
      why: "The points are moved until the model makes few mistakes on the real data. Six real points chosen by chance are clearly worse." },
    { ask: "How few points can work?",
      set: { "// INVENTED POINTS": 2, "// DATA": "Two moons" }, do: ["60 STEPS", "60 STEPS"], after: 700, check: ["WITH THE INVENTED POINTS < 95"],
      see: "With one point per class, the border is nearly straight. The moons cannot be separated completely.",
      why: "The number of points limits the shape of the border. No position of two points can bend it enough." },
    { ask: "Do the points look like real ones?",
      set: { "// INVENTED POINTS": 8, "// DATA": "Stripes" }, do: ["60 STEPS", "60 STEPS"], after: 700, check: ["WITH THE INVENTED POINTS > 92"],
      see: "Two squares per stripe are enough. They stand where they shape the border best.",
      why: "Only the effect on the model counts. With pictures, distilled examples often look like strange patterns." },
  ],
  math: [String.raw`\min_{S} \; \frac{1}{n} \sum_{i=1}^{n} \big(f_S(x_i) - y_i\big)^2, \qquad f_S(x) = k(x, S)\,\big(K_{SS} + \lambda I\big)^{-1} y_S`, "S are the invented points. The model f trained on them can be written down directly, so the error on the real data has a slope with respect to the points themselves."],
  trap: "Using the invented points for a different kind of model. They were made for this one and may teach another one nothing.",
  say: "Methods: match the gradients, match the training trajectories, or kernel methods as here. Uses: searching architectures and continual learning. On large datasets it still loses to simply choosing good real examples.",
};

window.mountDemo(<DatasetDistillationDemo />);
