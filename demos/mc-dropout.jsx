// demos/mc-dropout.jsx — Monte-Carlo dropout for predictive uncertainty.
//
// Train a small net WITH dropout on 1D data that has a gap and empty edges. Then,
// instead of turning dropout off at test time, keep it ON and run T stochastic
// forward passes: each random mask is a different thinned sub-network, so the
// spread of their predictions is an (approximately Bayesian) uncertainty estimate.
// Where data is dense the sub-networks agree (tight band); in the gap and out at
// the edges they have nothing pinning them down, so they fan out (wide band).
// Real net, real dropout sampling — the band is the model disagreeing with itself.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 540, H = 480, HU = 32;
let __rng;   // made on first use: controls.jsx sets the global, and module order is not promised
const rng = () => (__rng = __rng || window.repeatableRandom(6));   // seed 6 is a typical run, not the best one
function randn() { let u = 0, v = 0; while (!u) u = rng()(); while (!v) v = rng()(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const truef = (x) => 0.8 * Math.sin(1.5 * x) + 0.15 * x;

function MCDropoutDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [drop, setDrop] = _useState(0.1);
  const [T, setT] = _useState(30);
  const [, force] = _useState(0);
  const netRef = _useRef(null);
  const dataRef = _useRef(null);

  function genData() {
    rng().restart();
    // Two clusters, nothing in the gap around 0, and nothing beyond |x| = 2.3.
    const pts = [];
    while (pts.length < 60) {
      const x = (rng()() < 0.5 ? -1.5 : 1.5) + 0.42 * randn();
      if (Math.abs(x) > 2.3 || Math.abs(x) < 0.7) continue;
      pts.push({ x, y: truef(x) + 0.06 * randn() });
    }
    dataRef.current = pts;
  }

  // Two hidden ReLU layers with dropout after each, trained with Adam.
  //
  // ReLU matters here. A tanh unit saturates, so far from the data every sub-network
  // flattens out to a similar constant and the spread does not grow: this demo used tanh
  // and its own readout said the uncertainty ratio was 1.0x. ReLU units keep extrapolating
  // linearly, each at its own slope, so the sub-networks fan out.
  function train() {
    if (!dataRef.current) genData();
    const data = dataRef.current, q = 1 - drop;
    const o1 = 0, b1 = HU, o2 = 2 * HU, b2 = o2 + HU * HU, o3 = b2 + HU, b3 = o3 + HU, n = b3 + 1;
    const p = new Float64Array(n), G = new Float64Array(n), M = new Float64Array(n), V = new Float64Array(n);
    for (let i = 0; i < HU; i++) { p[o1 + i] = 2 * randn(); p[b1 + i] = 2 * randn(); p[o3 + i] = randn() / Math.sqrt(HU); }
    for (let i = 0; i < HU * HU; i++) p[o2 + i] = randn() * Math.sqrt(2 / HU);
    const z1 = new Float64Array(HU), h1 = new Float64Array(HU), m1 = new Float64Array(HU);
    const z2 = new Float64Array(HU), h2 = new Float64Array(HU), m2 = new Float64Array(HU);
    const mask = () => (rng()() < q ? 1 / q : 0);
    const fwd = (x) => {
      for (let i = 0; i < HU; i++) { m1[i] = mask(); z1[i] = p[o1 + i] * x + p[b1 + i]; h1[i] = Math.max(0, z1[i]) * m1[i]; }
      let o = p[b3];
      for (let j = 0; j < HU; j++) {
        let s = p[b2 + j]; for (let i = 0; i < HU; i++) s += p[o2 + j * HU + i] * h1[i];
        m2[j] = mask(); z2[j] = s; h2[j] = Math.max(0, s) * m2[j]; o += p[o3 + j] * h2[j];
      }
      return o;
    };
    const lr = 0.005, BATCH = 15; let t = 0;
    for (let ep = 0; ep < 600; ep++) for (let s = 0; s < data.length; s += BATCH) {
      G.fill(0);
      const batch = data.slice(s, s + BATCH);
      for (const d of batch) {
        const e = (fwd(d.x) - d.y) / batch.length;
        G[b3] += e;
        for (let j = 0; j < HU; j++) {
          G[o3 + j] += e * h2[j];
          if (!m2[j] || z2[j] <= 0) continue;
          const dj = e * p[o3 + j] * m2[j]; G[b2 + j] += dj;
          for (let i = 0; i < HU; i++) {
            G[o2 + j * HU + i] += dj * h1[i];
            if (!m1[i] || z1[i] <= 0) continue;
            const di = dj * p[o2 + j * HU + i] * m1[i]; G[o1 + i] += di * d.x; G[b1 + i] += di;
          }
        }
      }
      t++;
      const c1 = 1 - Math.pow(0.9, t), c2 = 1 - Math.pow(0.999, t);
      for (let i = 0; i < n; i++) { M[i] = 0.9 * M[i] + 0.1 * G[i]; V[i] = 0.999 * V[i] + 0.001 * G[i] * G[i]; p[i] -= lr * (M[i] / c1) / (Math.sqrt(V[i] / c2) + 1e-8); }
    }
    netRef.current = { fwd }; force(x => x + 1);
  }
  _useEffect(() => { genData(); train(); /* eslint-disable-next-line */ }, [drop]);

  const net = netRef.current, data = dataRef.current;
  // MC band over grid
  const GRID = 90, band = [];
  if (net) {
    for (let i = 0; i <= GRID; i++) {
      const x = -3.2 + (6.4 * i) / GRID, samples = [];
      for (let t = 0; t < T; t++) samples.push(net.fwd(x));
      const mean = samples.reduce((a, b) => a + b, 0) / T;
      const sd = Math.sqrt(samples.reduce((a, b) => a + (b - mean) ** 2, 0) / T);
      band.push({ x, mean, sd, samples });
    }
  }
  const inData = (x) => Math.abs(Math.abs(x) - 1.5) < 0.9 && Math.abs(x) <= 2.3;
  let sdData = 0, nData = 0, sdGap = 0, nGap = 0;
  band.forEach(b => { if (inData(b.x)) { sdData += b.sd; nData++; } else { sdGap += b.sd; nGap++; } });
  sdData = nData ? sdData / nData : 0; sdGap = nGap ? sdGap / nGap : 0;

  function draw() {
    const cv = canvasRef.current; if (!cv || !net) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px JetBrains Mono, monospace"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#94a3b8"; ctx.fillText("MC-DROPOUT PREDICTION  ·  band = ±2σ over T stochastic passes", 20, 22);

    const px = 30, py = 40, pw = W - 60, ph = 300, RX = 3.2, RY = 2.2;
    const sx = (x) => px + ((x + RX) / (2 * RX)) * pw, sy = (y) => py + ph / 2 - (y / RY) * (ph / 2);
    // uncertainty band (±2σ)
    ctx.fillStyle = "rgba(168,85,247,0.18)"; ctx.beginPath();
    band.forEach((b, i) => { const x = sx(b.x), y = sy(b.mean + 2 * b.sd); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    for (let i = band.length - 1; i >= 0; i--) ctx.lineTo(sx(band[i].x), sy(band[i].mean - 2 * band[i].sd));
    ctx.closePath(); ctx.fill();
    // a few sample curves (faint)
    const nShow = Math.min(8, T);
    for (let t = 0; t < nShow; t++) { ctx.strokeStyle = "rgba(96,165,250,0.18)"; ctx.lineWidth = 1; ctx.beginPath(); band.forEach((b, i) => { const x = sx(b.x), y = sy(b.samples[t]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.stroke(); }
    // mean curve
    ctx.strokeStyle = "#a855f7"; ctx.lineWidth = 2; ctx.beginPath(); band.forEach((b, i) => { const x = sx(b.x), y = sy(b.mean); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.stroke();
    // true function (faint dashed)
    ctx.strokeStyle = "rgba(52,211,153,0.4)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 0; i <= GRID; i++) { const x = -3.2 + 6.4 * i / GRID; if (i === 0) ctx.moveTo(sx(x), sy(truef(x))); else ctx.lineTo(sx(x), sy(truef(x))); } ctx.stroke(); ctx.setLineDash([]);
    // data points
    data.forEach(d => { ctx.fillStyle = "#e2e8f0"; ctx.beginPath(); ctx.arc(sx(d.x), sy(d.y), 2.6, 0, Math.PI * 2); ctx.fill(); });
    // axis
    ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.beginPath(); ctx.moveTo(px, sy(0)); ctx.lineTo(px + pw, sy(0)); ctx.stroke();

    // readout
    const by = py + ph + 36;
    ctx.fillStyle = "#94a3b8"; ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillText("mean uncertainty (σ): where the data is vs. where it isn't", 20, by - 4);
    const bar = (yy, label, v, col) => { ctx.fillStyle = "#94a3b8"; ctx.fillText(label, 30, yy + 12); ctx.fillStyle = "rgba(148,163,184,0.15)"; ctx.fillRect(180, yy, W - 250, 14); ctx.fillStyle = col; ctx.fillRect(180, yy, Math.min(1, v / 0.5) * (W - 250), 14); ctx.fillStyle = "#e2e8f0"; ctx.fillText(v.toFixed(3), 180 + Math.min(1, v / 0.5) * (W - 250) + 6, yy + 12); };
    bar(by + 6, "over data", sdData, "rgba(52,211,153,0.7)");
    bar(by + 30, "gap / edges", sdGap, "rgba(248,113,113,0.7)");
    ctx.fillStyle = sdGap > sdData * 1.15 ? "#34d399" : "#64748b"; ctx.font = "10px JetBrains Mono, monospace";
    ctx.fillText(sdGap > sdData * 1.15 ? "uncertainty grows away from the data ✓" : "not separated on this run: RESAMPLE NET to try another", 30, by + 56);
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// DROPOUT RATE" min={0.05} max={0.5} step={0.05} value={drop} onChange={setDrop} tone="violet"
        help="Fraction of hidden units randomly zeroed on each pass (the net is retrained at this rate). Higher dropout = more diverse sub-networks = a wider, more conservative uncertainty band, but too much and even the in-data fit gets noisy." />
      <Slider label="// MC SAMPLES (T)" min={5} max={80} step={5} value={T} onChange={setT}
        help="How many stochastic forward passes to average. More samples give a smoother, more reliable mean and variance estimate, at T× the inference cost, which is the practical price of MC dropout." />
      <DemoButton onClick={() => { rng().next(); genData(); train(); }} primary>NEW DATA</DemoButton>
      <DemoButton onClick={train}>RESAMPLE NET</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="σ OVER DATA" value={sdData.toFixed(3)} accent="#34d399" />
        <StatReadout label="σ AWAY FROM IT" value={sdGap.toFixed(3)} accent="#f87171" />
      </div>
      <StatReadout label="UNCERTAINTY RATIO" value={(sdData ? sdGap / sdData : 0).toFixed(1) + "×"} accent="#a855f7" />
      <Legend items={[
        { color: "#a855f7", label: "mean prediction" },
        { color: "rgba(168,85,247,0.4)", label: "±2σ uncertainty" },
        { color: "#60a5fa", label: "dropout samples" },
        { color: "#34d399", label: "true function" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A normal network outputs a single number with no sense of how sure it is. MC
        dropout turns that point estimate into a distribution almost for free: leave
        dropout switched on at test time and run the same input through many times.
        Each random dropout mask is a slightly different thinned network, so you get
        a cloud of predictions, the faint blue curves, whose mean is the answer and
        whose spread is the uncertainty, the violet band.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Over the clusters the sub-networks are tightly constrained and agree, so
          the band is thin.
        </DemoLI>
        <DemoLI>
          In the gap and out past the data there is nothing to pin them, so they fan
          out and the band widens. The two σ readouts put a number on it. The gap is
          modest, usually 1.2 to 1.4 times, and some runs barely show it. That is a fair
          picture of how rough the approximation is.
        </DemoLI>
        <DemoLI>
          Raise the dropout rate and the band widens everywhere, including over the
          data, so the contrast gets weaker, not stronger. Add samples for a smoother
          estimate at higher cost.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        MC dropout (Gal and Ghahramani, 2016) reinterprets dropout as approximate
        Bayesian inference. Averaging over dropout masks approximates integrating
        over a posterior on the weights, giving epistemic uncertainty with no change
        to the architecture: just keep dropout on and sample. It is the cheap cousin
        of full Bayesian neural nets and of deep ensembles, which train several nets
        and are usually better calibrated at N times the training cost.
      </DemoP>
      <DemoP>
        Uncertainty is the third pillar of trustworthy ML, alongside{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>calibration</a>{" "}
        (are the probabilities honest?) and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/conformal/`} style={{ color: "#a855f7" }}>conformal prediction</a>{" "}
        (coverage-guaranteed sets). It powers three things directly:
      </DemoP>
      <DemoUL>
        <DemoLI>Selective prediction, abstaining when unsure.</DemoLI>
        <DemoLI>Active-learning acquisition, choosing what to label next.</DemoLI>
        <DemoLI>
          Out-of-distribution detection, though the uncertainty of MC dropout is only
          as good as its approximation, which is why it is often paired with
          calibration or ensembles in high-stakes settings.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout title="MC Dropout"
      subtitle="Keep dropout on at inference and sample many times. The spread is the uncertainty of the model, and it grows where the data runs out."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

window.mountDemo(<MCDropoutDemo />);
