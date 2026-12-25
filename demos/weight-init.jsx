// demos/weight-init.jsx — why initialization scale makes or breaks deep nets.
//
// Forward-propagate a batch through a deep stack of linear layers + a
// nonlinearity and track the activation standard deviation at each layer. The
// only thing we change is how the weights are drawn:
//   naive   W ~ N(0, gain²)            (no fan-in scaling — the classic mistake)
//   Xavier  W ~ N(0, gain²/fan_in)     (keeps variance ~1 through tanh/linear)
//   He      W ~ N(0, gain²·2/fan_in)   (keeps variance ~1 through ReLU)
// Pick the wrong scale and the signal's std explodes (→ saturation / NaNs) or
// collapses toward zero (→ vanishing gradients) exponentially with depth. The
// right scale keeps the std pinned near 1 all the way down — that's the whole
// reason Xavier/He init exist. The y-axis is log(std) so both failure modes show.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 720, H = 440;
const B = 64, D = 24;

function WeightInitDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [scheme, setScheme] = _useState("xavier");
  const [gain, setGain] = _useState(1.0);
  const [depth, setDepth] = _useState(20);
  const [act, setAct] = _useState("tanh");
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const ref = _useRef(null);

  function rng(s0) { let s = s0 >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function randn(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const relu = (x) => Math.max(0, x);
  const tanh = (x) => Math.tanh(x);

  function sdFor(sch) {
    if (sch === "naive") return gain;                       // no fan-in scaling
    if (sch === "he") return gain * Math.sqrt(2 / D);        // He
    return gain * Math.sqrt(1 / D);                          // Xavier/Glorot
  }

  function forward(sch, r) {
    const f = act === "relu" ? relu : tanh;
    const sd = sdFor(sch);
    let a = Array.from({ length: B }, () => Array.from({ length: D }, () => randn(r)));
    const stds = [], Ws = [], Ds = []; let lastFlat = null, sat = 0;
    for (let l = 0; l < depth; l++) {
      const Wt = Array.from({ length: D }, () => Array.from({ length: D }, () => sd * randn(r)));
      const z = a.map(row => { const o = new Array(D).fill(0); for (let j = 0; j < D; j++) { let s = 0; for (let i = 0; i < D; i++) s += row[i] * Wt[i][j]; o[j] = s; } return o; });
      a = z.map(row => row.map(f));
      Ws.push(Wt); Ds.push(z.map(row => row.map(x => (act === "relu" ? (x > 0 ? 1 : 0) : 1 - Math.tanh(x) ** 2))));
      const flat = []; for (let i = 0; i < B; i++) for (let j = 0; j < D; j++) flat.push(a[i][j]);
      let mean = 0; flat.forEach(v => mean += v); mean /= flat.length;
      let varr = 0; flat.forEach(v => varr += (v - mean) * (v - mean)); varr /= flat.length;
      stds.push(Math.sqrt(varr) || 1e-9);
      if (l === depth - 1) {
        lastFlat = flat;
        if (act === "tanh") flat.forEach(v => { if (Math.abs(v) > 0.95) sat++; });
        else flat.forEach(v => { if (v === 0) sat++; });
        sat /= flat.length;
      }
    }
    // the way back: start with a gradient of spread 1 at the output and apply the chain rule
    const back = new Array(depth); let g = Array.from({ length: B }, () => Array.from({ length: D }, () => randn(r)));
    for (let l = depth - 1; l >= 0; l--) {
      const Wt = Ws[l]; g = g.map((row, b) => { const o = new Array(D).fill(0); for (let i = 0; i < D; i++) { let s = 0; for (let j = 0; j < D; j++) s += Wt[i][j] * row[j] * Ds[l][b][j]; o[i] = s; } return o; });
      let q = 0; for (const row of g) for (const v of row) q += v * v; back[l] = Math.max(1e-30, Math.sqrt(q / (B * D)));
    }
    return { stds, back, lastFlat, sat };
  }

  function run() {
    const base = seed * 1000003 + depth * 91 + (act === "relu" ? 5 : 0);
    // compute all three schemes from the SAME random stream offset for fair compare
    const all = {};
    ["naive", "xavier", "he"].forEach((s, idx) => { all[s] = forward(s, rng(base + idx * 17)); });
    ref.current = { all, sel: all[scheme] };
  }
  _useEffect(() => { run(); setTick(t => t + 1); /* eslint-disable-next-line */ }, [scheme, gain, depth, act, seed]);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px JetBrains Mono, monospace"; ctx.textBaseline = "alphabetic";
    const st = ref.current; if (!st) return;

    const colors = { naive: "#f87171", xavier: "#60a5fa", he: "#34d399" }, L = depth, E = [-6, -4, -2, 0, 2, 4, 6];
    [["back", 398, "GRADIENT ON THE WAY BACK, PER LAYER"], ["stds", 46, "SIGNAL ON THE WAY FORWARD, PER LAYER"]].forEach(([key, x, label]) => {
      const a = window.drawAxes(ctx, [x, 40, x + 306, 252], { x: [1, Math.max(2, L)], y: [-6, 6], xTicks: [1, Math.round((L + 1) / 2), L], yTicks: E, yFmt: (v) => (v === 0 ? "1" : "1e" + v), xLabel: "layer", yLabel: label });
      ctx.strokeStyle = "rgba(251,191,36,0.6)"; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(x, a.sy(0)); ctx.lineTo(x + 306, a.sy(0)); ctx.stroke(); ctx.setLineDash([]);
      ["naive", "xavier", "he"].sort((p, q) => (p === scheme) - (q === scheme)).forEach((s) => { const on = s === scheme; ctx.strokeStyle = colors[s]; ctx.globalAlpha = on ? 1 : 0.35; ctx.lineWidth = on ? 2.6 : 1.5; ctx.beginPath(); st.all[s][key].forEach((v, l) => { const X = a.sx(l + 1), Y = a.sy(Math.max(-6, Math.min(6, Math.log10(v)))); l ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); });
      ctx.globalAlpha = 1;
    });

    // ---- histogram of the last layer (selected scheme) ----
    const flat = st.sel.lastFlat || [], hi = act === "relu" ? Math.max(1e-6, percentile(flat, 0.98)) : 1.05, lo = act === "relu" ? 0 : -1.05;
    const bins = 40, hist = new Array(bins).fill(0); flat.forEach(v => { const t = (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo); hist[Math.min(bins - 1, Math.floor(t * bins))]++; });
    const fmt = (v) => (v !== 0 && (Math.abs(v) < 0.01 || Math.abs(v) >= 1000) ? v.toExponential(0) : String(+v.toFixed(2)));
    const top = Math.max(...hist, 1), a = window.drawAxes(ctx, [46, 306, 704, 408], { x: [lo, hi], y: [0, top], xTicks: act === "relu" ? [0, hi / 2, hi] : [-1, -0.5, 0, 0.5, 1], yTicks: [], xFmt: fmt, xLabel: "activation", yLabel: "VALUES IN THE LAST LAYER" }), bw = 658 / bins;
    ctx.fillStyle = colors[scheme]; ctx.globalAlpha = 0.7; hist.forEach((q, i) => ctx.fillRect(46 + i * bw + 1, a.sy(q), bw - 2, 408 - a.sy(q)));
    ctx.globalAlpha = 1;
  }
  function percentile(arr, p) { if (!arr || !arr.length) return 1; const s = arr.map(Math.abs).sort((a, b) => a - b); return s[Math.floor(s.length * p)] || 1; }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  });

  const st = ref.current;
  const sel = st ? st.sel : null;
  const finalStd = sel ? sel.stds[sel.stds.length - 1] : 0;
  const grad1 = sel ? sel.back[0] : 1, sci = (v) => (v < 0.01 || v >= 1000 ? v.toExponential(0) : v.toFixed(2));
  const verdict = finalStd > 5 ? "signal explodes" : finalStd < 0.1 ? "signal fades" : grad1 > 20 ? "gradient explodes" : grad1 < 0.05 ? "gradient fades" : "trainable", healthy = verdict === "trainable";
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// INIT SCHEME" value={scheme} onChange={setScheme}
        options={[{ value: "naive", label: "Naive" }, { value: "xavier", label: "Xavier" }, { value: "he", label: "He" }]}
        help="Naive draws weights N(0,1) with no fan-in scaling (the signal blows up). Xavier scales by 1/√fan-in (right for tanh/linear). He scales by √2/√fan-in (right for ReLU, which halves the variance). The bold curve is the selected one." />
      <Slider label="// GAIN" min={0.3} max={2.5} step={0.1} value={gain} onChange={setGain}
        help="Extra multiplier on the init scale. Even with the right scheme, detune the gain and the std curve tilts off the ideal line. Too low collapses, too high explodes." />
      <Slider label="// DEPTH" min={3} max={40} step={1} value={depth} onChange={setDepth}
        help="Number of layers. The deeper the stack, the more exponentially a slightly-wrong scale diverges from std=1. Depth is what turns a small init error into a dead network." />
      <SegmentedControl label="// ACTIVATION" value={act} onChange={setAct}
        options={[{ value: "tanh", label: "tanh" }, { value: "relu", label: "ReLU" }]}
        help="Switch between tanh (where Xavier is correct) and ReLU (where He is correct, and note Xavier now undershoots because ReLU zeroes half the signal). The matching scheme is the one that stays flat." />
      <DemoButton onClick={() => setSeed(s => s + 1)} primary>RESAMPLE WEIGHTS</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="SIGNAL AT LAST LAYER" value={sci(finalStd)} accent={finalStd > 0.1 && finalStd < 5 ? "#34d399" : "#f87171"} />
        <StatReadout label="GRADIENT AT FIRST LAYER" value={sci(grad1)} accent={grad1 > 0.05 && grad1 < 20 ? "#34d399" : "#f87171"} />
        <StatReadout label={act === "tanh" ? "SATURATED" : "DEAD UNITS"} value={sel ? (sel.sat * 100).toFixed(0) + "%" : "—"} accent={sel && sel.sat < 0.4 ? "#34d399" : "#fbbf24"} />
      </div>
      <StatReadout label="VERDICT" value={verdict} accent={healthy ? "#34d399" : "#f87171"} />
      <Legend items={[
        { color: "#f87171", label: "Naive (no scaling)" },
        { color: "#60a5fa", label: "Xavier (1/√n)" },
        { color: "#34d399", label: "He (√2/√n)" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The two charts track the typical size of the numbers in each layer, on a log
        scale: the signal going forward, and the gradient coming back. Both should stay
        near the dashed line.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Naive</b> weights are not scaled at all. With tanh the forward signal still
          looks fine, because tanh caps it at 1. The gradient tells the truth.
        </DemoLI>
        <DemoLI>
          <b>Xavier</b> divides by √n, so a sum over n inputs keeps its size. With tanh
          the signal still shrinks a little per layer, which is why a gain of about 5/3
          is recommended there.
        </DemoLI>
        <DemoLI>
          <b>ReLU</b> throws away half of its inputs. That costs a factor of √2 per
          layer, and <b>He</b>{" "}
          initialization puts it back.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The lesson: the right init depends on the nonlinearity, and getting it wrong
        fails exponentially in depth. This is the problem{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/batch-norm/`} style={{ color: "#a855f7" }}>BatchNorm</a>{" "}
        later made the network robust to.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Initialization scale is one of the quiet reasons deep learning works.
        Xavier/Glorot (2010) and He (2015) derive the weight variance that keeps
        forward activations, and backward gradients, at unit scale through many
        layers, which is what makes training deep nets without exotic tricks
        possible. The same variance-budgeting logic shows up in residual scaling,
        LayerNorm and the careful init of modern transformers. It pairs directly with
        the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/activations/`} style={{ color: "#a855f7" }}>activation</a>{" "}
        choice and is the static cousin of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/batch-norm/`} style={{ color: "#a855f7" }}>normalization</a>.
      </DemoP>
      <DemoP>Three caveats:</DemoP>
      <DemoUL>
        <DemoLI>
          This demo shows the forward signal. The matching argument for the backward
          gradient is what really matters, and the full Glorot criterion averages the
          two, fan-in and fan-out.
        </DemoLI>
        <DemoLI>
          Real nets also have biases, residual connections and normalization layers
          that change the calculus, so modern architectures are often robust to init
          precisely because they add those.
        </DemoLI>
        <DemoLI>
          Still, on a plain deep MLP, a √2 you forgot is the difference between
          training and a flat loss curve.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Weight Initialization"
      subtitle="A tiny error in the size of the first random weights grows with every layer. See which scale survives 20 of them."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: how large the signal is in each layer. Right: how large the gradient is when it comes back. The bold line is the scheme you chose. Both charts are logarithmic, and the dashed line means no change.",
  tries: [
    { ask: "Take naive weights with tanh. Does the left chart warn you?",
      set: { "// INIT SCHEME": "Naive", "// ACTIVATION": "tanh" }, do: [], after: 400, check: ["GRADIENT AT FIRST LAYER > 1000"],
      see: "No. The signal looks healthy, but most neurons are saturated and the gradient at the first layer is about 20,000 times too large.",
      why: "tanh never goes above 1, so it hides the problem on the way forward. The weights still multiply the gradient on the way back." },
    { ask: "Use Xavier with ReLU, 20 layers deep.",
      set: { "// INIT SCHEME": "Xavier", "// ACTIVATION": "ReLU" }, do: [], after: 400, check: ["SIGNAL AT LAST LAYER < 0.01"],
      see: "Both lines fall steadily. About a thousandth or less is left.",
      why: "ReLU drops half of its inputs, so each layer loses a factor of about 1.4. After 20 layers that is a factor of 1,000." },
    { ask: "Now He, the scheme made for ReLU.",
      set: { "// INIT SCHEME": "He", "// ACTIVATION": "ReLU" }, do: [], after: 400, check: ["VERDICT has trainable"],
      see: "Both lines stay in a healthy range.",
      why: "He weights are larger by exactly that factor of √2. The rest of the wobble is chance, because the layers here have only 24 neurons." },
  ],
  math: [String.raw`\text{Var}(w)=\frac{1}{n}\ \text{(Xavier)},\qquad \text{Var}(w)=\frac{2}{n}\ \text{(He)}`, "A neuron adds up n inputs, so its variance grows by n. Dividing by n cancels that. ReLU halves it, hence the 2."],
  trap: "Setting all weights to zero, or to the same value. Every neuron then computes the same thing, gets the same gradient and stays a copy of its neighbors.",
  say: "Initialization should keep the variance of activations and gradients constant across layers. I use He for ReLU and Xavier for tanh. Normalization layers and residual connections make networks far less sensitive to it, but very deep nets without them fail on this alone.",
};

window.mountDemo(<WeightInitDemo />);
