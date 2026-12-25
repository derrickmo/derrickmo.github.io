// demos/mc-dropout.jsx — Monte-Carlo dropout for predictive uncertainty.
//
// Train a small net WITH dropout on 1D data that has a gap and empty edges. Then,
// instead of turning dropout off at test time, keep it ON and run T stochastic
// forward passes: each random mask is a different thinned sub-network, so the
// spread of their predictions is an (approximately Bayesian) uncertainty estimate.
// Where data is dense the sub-networks agree (tight band); in the gap and out at
// the edges they have nothing pinning them down, so they fan out (wide band).
// Real net, real dropout sampling — the band is the model disagreeing with itself.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 430, HID = 32, XS = Array.from({ length: 101 }, (_, i) => -4 + 0.08 * i), VIOLET = "#c084fc", GREEN = "#34d399";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, truth = (x) => 0.8 * Math.sin(1.5 * x) + 0.15 * x;
// Two hidden layers of 32 ReLU units. run(x, p) switches off each unit with probability p.
function makeNet(r) {
  const z = (n) => new Float64Array(n), L = [[1, HID], [HID, HID], [HID, 1]].map(([a, b]) => ({ a, b, P: [[z(a * b).map(() => gauss(r) * Math.sqrt(2 / a)), z(a * b), z(a * b), z(a * b)], [z(b).map(() => 2 * r() - 1), z(b), z(b), z(b)]] })); let t = 0;
  return {
    run(x, p) { let h = [x]; L.forEach((l, i) => { const [w] = l.P[0], [c] = l.P[1], o = z(l.b); l.x = h; l.d = z(l.b); for (let j = 0; j < l.b; j++) { let s = c[j]; for (let k = 0; k < l.a; k++) s += w[j * l.a + k] * h[k]; l.d[j] = i === 2 ? 1 : s > 0 ? (p && r() < p ? 0 : 1 / (1 - p)) : 0; o[j] = s * l.d[j]; } h = o; }); return h[0]; },
    back(g) { let d = [g]; for (let i = 2; i >= 0; i--) { const l = L[i], [w, gw] = l.P[0], gc = l.P[1][1], e = z(l.a); for (let j = 0; j < l.b; j++) { const q = d[j] * l.d[j]; if (!q) continue; gc[j] += q; for (let k = 0; k < l.a; k++) { e[k] += q * w[j * l.a + k]; gw[j * l.a + k] += q * l.x[k]; } } d = e; } },
    step(lr, n) { t++; const c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t; for (const l of L) for (const [w, g, m, v] of l.P) for (let k = 0; k < w.length; k++) { const q = g[k] / n; m[k] = 0.9 * m[k] + 0.1 * q; v[k] = 0.999 * v[k] + 0.001 * q * q; w[k] -= lr * m[k] / c1 / (Math.sqrt(v[k] / c2) + 1e-8); g[k] = 0; } },
  };
}
const makeData = (seed, gap) => { const r = window.repeatableRandom(seed); return Array.from({ length: 50 }, (_, i) => { const x = i < 20 ? -2.9 + 1.4 * r() : i < 40 ? 0.9 + 1.5 * r() : gap ? (i % 2 ? -2.9 + 1.4 * r() : 0.9 + 1.5 * r()) : -1.5 + 2.4 * r(); return [x, truth(x) + 0.08 * gauss(r)]; }); };
function fitNet(data, r, p, steps, lr) { const n = makeNet(r); for (let s = 0; s < steps; s++) { for (let b = 0; b < 16; b++) { const [x, y] = data[(r() * data.length) | 0]; n.back(n.run(x, p) - y); } n.step(lr, 16); } return n; }

function MCDropoutDemo() {
  const canvasRef = _useRef(null);
  const [how, setHow] = _useState("dropout");
  const [p, setP] = _useState(0.1);
  const [count, setCount] = _useState(20);
  const [gap, setGap] = _useState(true);
  const [seed, setSeed] = _useState(1);
  const data = _useMemo(() => makeData(seed, gap), [seed, gap]), members = how === "dropout" ? count : Math.max(2, Math.round(count / 4));
  const net = _useMemo(() => (how === "dropout" ? fitNet(data, window.repeatableRandom(seed + 90), p, 1200, 0.005) : null), [data, how, p]), team = _useMemo(() => (how === "team" ? Array.from({ length: 10 }, (_, k) => { const n = fitNet(data, window.repeatableRandom(seed * 100 + k), 0, 450, 0.01); return XS.map((x) => n.run(x, 0)); }) : null), [data, how]);
  const runs = _useMemo(() => (how === "dropout" ? Array.from({ length: count }, () => XS.map((x) => net.run(x, p))) : team.slice(0, members)), [net, team, count, how]), mean = XS.map((_, i) => runs.reduce((s, c) => s + c[i], 0) / runs.length), sd = XS.map((_, i) => Math.sqrt(runs.reduce((s, c) => s + (c[i] - mean[i]) ** 2, 0) / runs.length));
  const avg = (f) => { const l = sd.filter((_, i) => f(XS[i])); return l.reduce((a, b) => a + b, 0) / l.length; }, near = avg((x) => (x > -2.9 && x < -1.5) || (x > 0.9 && x < 2.4)), hole = avg((x) => x > -1.2 && x < 0.6), inside = XS.filter((x, i) => Math.abs(truth(x) - mean[i]) <= 2 * sd[i]).length / XS.length;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write(how === "dropout" ? `ONE NETWORK, ${count} RUNS, EACH WITH OTHER UNITS SWITCHED OFF` : `${members} NETWORKS, TRAINED SEPARATELY ON THE SAME POINTS`, 0, 11); const a = window.drawAxes(ctx, [30, 24, W - 8, 290], { x: [-4, 4], y: [-2.2, 2.2], xTicks: [-4, -2, 0, 2, 4], yTicks: [-2, -1, 0, 1, 2] }), line = (v, c, w, dash) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); v.forEach((q, i) => ctx.lineTo(a.sx(XS[i]), a.sy(q))); ctx.stroke(); ctx.setLineDash([]); }; ctx.save(); ctx.beginPath(); ctx.rect(30, 24, W - 38, 266); ctx.clip();
    ctx.fillStyle = "rgba(192,132,252,0.24)"; ctx.beginPath(); mean.forEach((v, i) => ctx.lineTo(a.sx(XS[i]), a.sy(v + 2 * sd[i]))); for (let i = XS.length - 1; i >= 0; i--) ctx.lineTo(a.sx(XS[i]), a.sy(mean[i] - 2 * sd[i])); ctx.fill(); runs.slice(0, 12).forEach((r) => line(r, "rgba(96,165,250,0.35)", 1)); line(XS.map(truth), GREEN, 1.8, [6, 4]); line(mean, VIOLET, 2.6); data.forEach(([x, y]) => { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(x), a.sy(y), 3, 0, 7); ctx.fill(); }); ctx.restore();
    write("HOW UNSURE IT IS AT EACH PLACE", 0, 318); const top = Math.max(0.3, ...sd), b = window.drawAxes(ctx, [30, 332, W - 8, H - 26], { x: [-4, 4], y: [0, top], xTicks: [-4, -2, 0, 2, 4], yTicks: window.niceTicks(0, top, 2) }); ctx.fillStyle = "rgba(192,132,252,0.35)"; ctx.beginPath(); ctx.moveTo(b.sx(-4), b.sy(0)); sd.forEach((v, i) => ctx.lineTo(b.sx(XS[i]), b.sy(v))); ctx.lineTo(b.sx(4), b.sy(0)); ctx.fill(); for (const [x] of data) { ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillRect(b.sx(x) - 0.7, H - 32, 1.4, 6); }
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// WHERE THE OPINIONS COME FROM" value={how} onChange={setHow} options={[{ value: "dropout", label: "Dropout" }, { value: "team", label: "Several networks" }]} />
      <Slider label="// UNITS SWITCHED OFF" min={0.05} max={0.5} step={0.05} value={p} onChange={setP} tone="violet" help="Dropout rate, in training and in the runs you see. Not used with several networks." />
      <Slider label="// NUMBER OF OPINIONS" min={4} max={40} step={4} value={count} onChange={setCount} help="Runs of the network. With several networks, one is trained for every four." />
      <Toggle label="// NO DATA IN THE MIDDLE" checked={gap} onChange={setGap} />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="UNSURE NEAR THE DATA" value={near.toFixed(2)} accent={GREEN} />
        <StatReadout label="UNSURE IN THE MIDDLE" value={hole.toFixed(2)} accent={VIOLET} />
        <StatReadout label="TIMES MORE UNSURE" value={(hole / near).toFixed(1) + "×"} accent={hole / near > 2.5 ? GREEN : "#fbbf24"} />
        <StatReadout label="TRUE CURVE IN THE BAND" value={Math.round(inside * 100) + "%"} accent="#94a3b8" />
      </div>
      <Legend items={[{ color: VIOLET, label: "average and band" }, { color: "#60a5fa", label: "single opinions" }, { color: GREEN, label: "true curve" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A network answers every question, also those it knows nothing about, and it does not say
        so. One way to notice: ask for <b>several opinions</b>. Where they agree, the network
        has learned something. Where they differ, it is guessing.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Dropout switches off random units in training. If you <b>keep it on</b> afterward,
          every run gives a slightly different answer, for free.
        </DemoLI>
        <DemoLI>
          Several networks with different starting weights agree near the data and go{" "}
          <b>different ways</b> where there is none.
        </DemoLI>
        <DemoLI>
          The band is the average plus and minus two standard deviations.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Dropout costs only one training, but its band is also wide where there is plenty of
        data. Several networks show the gap much more clearly. Neither gives a guarantee. The
        band can still miss the true curve.
      </DemoP>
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
    <DemoLayout
      guide={GUIDE} title="MC Dropout"
      subtitle="Several opinions show where a network is guessing"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["White points are the training data. The green line is the truth.","Thin blue lines are single opinions. The violet band shows how much they differ.","The lower chart shows the width of the band. White marks are the data."],
  tries: [
    { ask: "Does dropout notice the gap?",
      set: { "// WHERE THE OPINIONS COME FROM": "Dropout", "// UNITS SWITCHED OFF": 0.1, "// NUMBER OF OPINIONS": 20, "// NO DATA IN THE MIDDLE": true }, do: [], after: 900, check: ["TIMES MORE UNSURE < 2.5"],
      see: "The band is a bit wider in the middle, but it is also wide at the data.",
      why: "Switched off units shake the output everywhere. That is noise from the method, not only a lack of knowledge." },
    { ask: "Are several networks better?",
      set: { "// WHERE THE OPINIONS COME FROM": "Several networks", "// NUMBER OF OPINIONS": 32, "// NO DATA IN THE MIDDLE": true }, do: [], after: 1500, check: ["TIMES MORE UNSURE > 3"],
      see: "The band is thin at the data and opens wide in the middle.",
      why: "All networks had to fit the same points. In between, nothing told them what to do, and each found its own way." },
    { ask: "What if the gap is filled?",
      set: { "// WHERE THE OPINIONS COME FROM": "Several networks", "// NUMBER OF OPINIONS": 32, "// NO DATA IN THE MIDDLE": false }, do: [], after: 1500, check: ["UNSURE IN THE MIDDLE < 0.15"],
      see: "Ten points in the middle are enough to close the band there. At the edges it stays open.",
      why: "This kind of doubt goes away with more data. It shows where new measurements would help most." },
  ],
  math: [String.raw`\hat{\mu}(x) = \frac{1}{T}\sum_{t} f_t(x), \qquad \hat{\sigma}^2(x) = \frac{1}{T}\sum_{t} \big(f_t(x) - \hat{\mu}(x)\big)^2`, "f is one opinion: one run with dropout, or one of several networks. The mean is the answer and the spread is the doubt."],
  trap: "Taking the band for a guarantee. All opinions can agree and still be wrong, for example far outside of the data.",
  say: "Separate two kinds of doubt: epistemic, which more data removes, and aleatoric, the noise in the data itself. Deep ensembles are the strong baseline. MC dropout is the cheap one, with one training but many runs.",
};

window.mountDemo(<MCDropoutDemo />);
