// demos/double-descent.jsx — the double-descent risk curve, for real.
//
// Classic bias-variance says test error is U-shaped in model capacity. Modern
// over-parameterized models break that: error drops, SPIKES at the interpolation
// threshold (#params ≈ #train points, where the model can just barely fit the
// data), then drops AGAIN as you keep adding parameters. We reproduce it honestly
// with random-Fourier-feature ridge(less) regression: sweep the number of
// features P, fit the minimum-norm least-squares solution at each P, and plot
// train vs test error. The peak at P/N = 1 is the whole phenomenon; turning up
// the ridge λ (optimal regularization) flattens it away.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 540, H = 500;
const RMAX = 4, DRAWS = 15;
const RATIOS = [0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];

function DoubleDescentDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [N, setN] = _useState(25);
  const [noise, setNoise] = _useState(0.25);
  const [lam, setLam] = _useState(0.0);
  const [ratioSel, setRatioSel] = _useState(1.0);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const ref = _useRef(null);

  function mulberry32(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function randn(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const target = (x) => Math.sin(3 * x) + 0.3 * x; // truth on [-1,1]

  // Gaussian-elimination solver for A x = b  (n×n)
  function solve(A, b) {
    const n = b.length, M = A.map((row, i) => row.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      [M[c], M[piv]] = [M[piv], M[c]];
      const d = M[c][c] || 1e-9;
      for (let k = c; k <= n; k++) M[c][k] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map(row => row[n]);
  }

  // Features are cosines with weights that decay as 1/sqrt(k), so the minimum-norm fit
  // prefers smooth functions. The first version of this demo used random cosines of low
  // frequency; on one dimension those are nearly linearly dependent, the fit never reached
  // zero training error at P = N, and there was no peak to see.
  const feat = (x, P) => { const f = new Array(P); f[0] = 1; for (let k = 1; k < P; k++) f[k] = Math.cos(k * Math.PI * (x + 1) / 2) / Math.sqrt(k); return f; };
  const pred = (x, w) => { const f = feat(x, w.length); let s = 0; for (let k = 0; k < w.length; k++) s += f[k] * w[k]; return s; };

  // Minimum-norm ridge least squares at feature count P.
  function fitTo(X, y, P) {
    const Phi = X.map(x => feat(x, P)), ridge = lam + 1e-10, n = X.length;
    if (P <= n) {
      const A = [], bb = [];
      for (let a = 0; a < P; a++) {
        const row = new Array(P);
        for (let c = 0; c < P; c++) { let s = a === c ? ridge : 0; for (let i = 0; i < n; i++) s += Phi[i][a] * Phi[i][c]; row[c] = s; }
        let sb = 0; for (let i = 0; i < n; i++) sb += Phi[i][a] * y[i];
        A.push(row); bb.push(sb);
      }
      return solve(A, bb);
    }
    // min-norm: w = Phi^T (Phi Phi^T + lam I)^-1 y
    const G = [];
    for (let i = 0; i < n; i++) { const row = new Array(n); for (let j = 0; j < n; j++) { let s = i === j ? ridge : 0; for (let k = 0; k < P; k++) s += Phi[i][k] * Phi[j][k]; row[j] = s; } G.push(row); }
    const al = solve(G, y.slice()), w = new Array(P).fill(0);
    for (let k = 0; k < P; k++) for (let i = 0; i < n; i++) w[k] += Phi[i][k] * al[i];
    return w;
  }

  // One training set gives a jagged curve, so the plotted curve is the median over DRAWS of
  // them. The lower panel shows the fit to the first.
  function build() {
    const Pmax = Math.round(N * RMAX);
    const Xte = Array.from({ length: 100 }, (_, i) => -1 + 2 * i / 99), yte = Xte.map(target);
    const sets = Array.from({ length: DRAWS }, (_, d) => {
      const r = mulberry32(seed * 100003 + d * 7919 + N);
      const X = Array.from({ length: N }, (_, i) => -1 + 2 * (i + r()) / N);
      return { X, y: X.map(x => target(x) + noise * randn(r)) };
    });
    const median = (a) => a.sort((p, q) => p - q)[a.length >> 1];
    const Ps = [...new Set(RATIOS.map(q => Math.max(2, Math.round(q * N))))];
    const curve = Ps.map(P => {
      const tr = [], te = [];
      for (const { X, y } of sets) {
        const w = fitTo(X, y, P);
        tr.push(X.reduce((s, x, i) => s + (pred(x, w) - y[i]) ** 2, 0) / N);
        te.push(Xte.reduce((s, x, i) => s + (pred(x, w) - yte[i]) ** 2, 0) / Xte.length);
      }
      return { ratio: P / N, P, train: median(tr), test: median(te) };
    });
    ref.current = { Xtr: sets[0].X, ytr: sets[0].y, Xte, yte, curve, fit: (P) => fitTo(sets[0].X, sets[0].y, P), pred, N, Pmax };
  }
  _useEffect(() => { build(); setTick(t => t + 1); /* eslint-disable-next-line */ }, [N, noise, lam, seed]);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px JetBrains Mono, monospace"; ctx.textBaseline = "alphabetic";
    const st = ref.current; if (!st) return;

    // ---- Panel A: double-descent curve ----
    const aPad = 44, aTop = 36, aH = 230;
    const rMax = st.Pmax / st.N;
    const maxTest = Math.min(3, Math.max(...st.curve.map(c => c.test)) * 1.1) || 1;
    const AX = (ratio) => aPad + (ratio / rMax) * (W - aPad - 20);
    const AY = (e) => aTop + (1 - Math.min(e, maxTest) / maxTest) * aH;

    window.drawAxes(ctx, [aPad, aTop, W - 20, aTop + aH], { x: [0, rMax], y: [0, maxTest], xTicks: [1, 2, 3, 4], xLabel: "parameters per training point (P/N)", yLabel: "squared error, median of 15 training sets" });
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    // interpolation threshold
    ctx.strokeStyle = "#fbbf24"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(AX(1), aTop); ctx.lineTo(AX(1), aTop + aH); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#fbbf24"; ctx.font = "10px JetBrains Mono, monospace"; ctx.fillText("one parameter per point", AX(1) + 8, aTop + 10);

    const plotCurve = (key, color, wdt) => {
      ctx.strokeStyle = color; ctx.lineWidth = wdt; ctx.beginPath();
      st.curve.forEach((c, i) => { const x = AX(c.ratio), y = AY(c[key]); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
      ctx.stroke();
    };
    plotCurve("test", "#a855f7", 2.4);
    plotCurve("train", "#34d399", 1.8);
    // selected-capacity marker
    ctx.strokeStyle = "rgba(226,232,240,0.8)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(AX(ratioSel), aTop); ctx.lineTo(AX(ratioSel), aTop + aH); ctx.stroke();
    ctx.fillStyle = "#e2e8f0"; ctx.font = "9px JetBrains Mono, monospace";
    ctx.font = "11px JetBrains Mono, monospace";

    // ---- Panel B: the fit at the selected capacity ----
    const bTop = aTop + aH + 56, bH = H - bTop - 24, bPad = 44;
    const P = Math.max(2, Math.min(st.Pmax, Math.round(ratioSel * st.N)));
    const w = st.fit(P);
    const ys = st.Xte.map(x => st.pred(x, w));
    const ylo = -2.2, yhi = 2.2;
    const BX = (x) => bPad + (x + 1) / 2 * (W - bPad - 20);
    const BY = (y) => bTop + (1 - (y - ylo) / (yhi - ylo)) * bH;
    ctx.fillStyle = "#94a3b8"; ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText("FIT AT P=" + P + "  (P/N=" + ratioSel.toFixed(2) + ")", bPad, bTop - 8);
    // truth
    ctx.strokeStyle = "rgba(52,211,153,0.5)"; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    ctx.beginPath(); st.Xte.forEach((x, i) => { const xx = BX(x), yy = BY(st.yte[i]); i === 0 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy); }); ctx.stroke(); ctx.setLineDash([]);
    // fitted
    ctx.strokeStyle = "#a855f7"; ctx.lineWidth = 2.2;
    ctx.beginPath(); st.Xte.forEach((x, i) => { const xx = BX(x), yy = BY(Math.max(ylo, Math.min(yhi, ys[i]))); i === 0 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy); }); ctx.stroke();
    // train points
    ctx.fillStyle = "#60a5fa"; st.Xtr.forEach((x, i) => { ctx.beginPath(); ctx.arc(BX(x), BY(Math.max(ylo, Math.min(yhi, st.ytr[i]))), 2.6, 0, 7); ctx.fill(); });
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  });

  const st = ref.current;
  // readouts at selected capacity (nearest curve point)
  let selTest = 0, selTrain = 0, peakTest = 0;
  if (st) {
    const near = st.curve.reduce((a, c) => Math.abs(c.ratio - ratioSel) < Math.abs(a.ratio - ratioSel) ? c : a, st.curve[0]);
    selTest = near.test; selTrain = near.train; peakTest = Math.max(...st.curve.map(c => c.test));
  }

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// CAPACITY P/N" min={0.2} max={4} step={0.05} value={ratioSel} onChange={setRatioSel} tone="violet"
        help="Parameters per training point. At 1.0 the fit in the bottom panel swings between the points (the interpolation threshold). Push to 3 or 4 and it calms down again even though there are more parameters. That is the over-parameterized regime." />
      <Slider label="// LABEL NOISE" min={0} max={0.6} step={0.05} value={noise} onChange={setNoise}
        help="Noise added to training labels. Double descent is noise-driven. Turn it to 0 and the peak vanishes; turn it up and the spike at P/N=1 grows tall." />
      <Slider label="// RIDGE λ" min={0} max={0.3} step={0.01} value={lam} onChange={setLam}
        help="Explicit regularization. Even a small λ cuts the peak by more than half, because it stops the fit from chasing every noisy point. Raise it and watch the purple curve flatten." />
      <Slider label="// TRAIN POINTS N" min={10} max={40} step={1} value={N} onChange={setN}
        help="Number of training samples. The peak always sits at P/N=1, so changing N just moves where 'interpolation' happens along the capacity axis." />
      <DemoButton onClick={() => setSeed(s => s + 1)} primary>RESAMPLE</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="TEST ERR @P/N" value={selTest.toFixed(3)} accent="#a855f7" />
        <StatReadout label="TRAIN ERR @P/N" value={selTrain.toFixed(3)} accent="#34d399" />
      </div>
      <StatReadout label="PEAK TEST ERROR" value={peakTest.toFixed(3)} accent="#fbbf24" />
      <Legend items={[
        { color: "#a855f7", label: "test error / fit" },
        { color: "#34d399", label: "train error / truth" },
        { color: "#fbbf24", label: "interpolation P/N=1" },
        { color: "#60a5fa", label: "train points" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The top panel sweeps model capacity, the number of cosine features P in units
        of training points N, and plots the median error over 15 training sets.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Train error in green falls to zero once the model has enough parameters to
          interpolate the data.
        </DemoLI>
        <DemoLI>
          Test error in purple does something the classic U-shape forbids: it dips,
          then <i>spikes</i> right at P/N = 1, then dips a second time as capacity
          grows.
        </DemoLI>
        <DemoLI>
          At the threshold the model can <i>just barely</i> fit every noisy point, so
          it contorts violently to do so. That is the peak.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Drag CAPACITY across the peak and watch the bottom panel. Below P/N=1 the fit
        starts to chase noise, right at 1.0 it whips through every training point, and
        by 3 or 4 the minimum-norm solution among the many perfect fits is smooth again.
        Turn LABEL NOISE to zero and the peak disappears, because double descent is a
        noise effect. Or raise RIDGE λ and the peak shrinks to a bump.
      </DemoP>
      <DemoP>
        One thing to notice before quoting this in an interview: the second descent does
        not have to beat the first. The truth here is a simple curve, so a model with a
        handful of features still has the lowest error on the plot. What the second
        descent shows is that huge models are not doomed, not that they always win.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Double descent (Belkin et al. 2019; Nakkiran et al.) reconciles classical
        bias-variance with the fact that giant over-parameterized networks generalize
        well. The same shape appears in model size, training time ("epoch-wise"), and
        data size. It's why the modern recipe, make the model big and then regularize, works, and it reframes the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/overfitting/`} style={{ color: "#a855f7" }}>overfitting</a>{" "}
        story: the danger zone is the interpolation threshold, not sheer size. The
        implicit bias toward minimum-norm solutions (what gradient descent finds) is
        what makes the over-parameterized regime safe.
      </DemoP>
      <DemoP>
        Caveats: the peak's height is driven by label noise and the conditioning of
        the feature matrix near P=N, and the "second descent" relies on a benign
        inductive bias (here, minimum-norm least squares; in deep nets, the implicit
        bias of SGD). Explicit regularization or early stopping can remove the peak,
        which is why you rarely see it in well-tuned production models. Connects to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/scaling-laws/`} style={{ color: "#a855f7" }}>scaling laws</a> and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/regression/`} style={{ color: "#a855f7" }}>regression</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Double Descent"
      subtitle="Grow a model past the point where it fits the training data perfectly. Test error spikes, then comes back down."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: test error (violet) and training error (green) as the model grows. The dashed line marks one parameter per training point. Bottom: the actual fit at the size you picked. Blue dots are the training points and the dashed curve is the truth.",
  tries: [
    { ask: "Past the peak, make the model four times larger than the data. Better or worse?",
      set: { "// CAPACITY P/N": 4 }, do: [], after: 500, check: ["TRAIN ERR @P/N < 0.01", "TEST ERR @P/N < 0.1"],
      see: "Better than at the peak. It still passes through every point, but the curve between them is much calmer.",
      why: "With spare parameters there are endless ways to hit every point. Least squares picks the one with the smallest weights, and that one is smooth." },
    { ask: "Remove the label noise. Is there still a peak?",
      set: { "// CAPACITY P/N": 1, "// LABEL NOISE": 0 }, do: [], after: 500, check: ["TEST ERR @P/N < 0.01"],
      see: "It is gone. The only large error left is on the far left, where the model is too small.",
      why: "The spike is the cost of forcing a model through noise when it has only one way to do it. With clean labels there is nothing harmful to memorize." },
    { ask: "Bring the noise back and add a little ridge. What happens to the peak?",
      set: { "// CAPACITY P/N": 1, "// RIDGE λ": 0.1 }, do: [], after: 500, check: ["PEAK TEST ERROR < 0.15"],
      see: "It flattens into a gentle curve. Training error is no longer zero.",
      why: "Ridge gives the model permission to miss the noisy points. Double descent is what you see when nothing is regularized." },
  ],
  math: [String.raw`\hat w=\Phi^\top(\Phi\Phi^\top)^{-1}y`, "Past the threshold, this is the interpolating solution with the smallest weights. That preference is what makes the second descent possible."],
  trap: "Quoting double descent as proof that bigger is always better. In this figure the lowest test error of all belongs to a small model on the left.",
  say: "Test error peaks where the model is just barely able to fit the training data, then falls again as it grows, because the minimum-norm solution gets smoother. The peak comes from label noise and mostly vanishes with regularization or early stopping.",
};

window.mountDemo(<DoubleDescentDemo />);
