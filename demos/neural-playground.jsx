// demos/neural-playground.jsx — train a small MLP live on 2D data and watch the
// decision boundary form. Real forward/backprop in JS (no libraries).

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 700, H = 420, MAP = 392, MX = 14, MY = 14;
let rand, wrand;   // made on first use, because the helper lives in another file: data and starting weights, each repeatable

function genData(kind, n = 220) {
  rand ||= window.repeatableRandom(); rand.restart(); const pts = [];
  const R = () => rand() * 2 - 1;
  for (let i = 0; i < n; i++) {
    let x, y, label;
    if (kind === "xor") { x = R(); y = R(); label = (x > 0) === (y > 0) ? 1 : 0; }
    else if (kind === "circle") { const a = rand() * Math.PI * 2; const r = Math.sqrt(rand()); x = Math.cos(a) * r; y = Math.sin(a) * r; label = r < 0.6 ? 1 : 0; x += R() * 0.04; y += R() * 0.04; }
    else if (kind === "spiral") {
      const arm = i % 2; const t = (i / n) * 4 * Math.PI + arm * Math.PI; const r = (i / n) * 0.95 + 0.05;
      x = Math.cos(t) * r + R() * 0.05; y = Math.sin(t) * r + R() * 0.05; label = arm;
    } else { const c = i % 2 ? 0.45 : -0.45; x = c + R() * 0.35; y = c + R() * 0.35; label = i % 2; }
    pts.push({ x, y, label });
  }
  return pts;
}

const act = (z, kind) => kind === "relu" ? Math.max(0, z) : Math.tanh(z);
const dact = (z, a, kind) => kind === "relu" ? (z > 0 ? 1 : 0) : (1 - a * a);
const sig = z => 1 / (1 + Math.exp(-z));

function buildNet(hidden, units) {
  wrand ||= window.repeatableRandom(3); wrand.restart(); const sizes = [2]; for (let i = 0; i < hidden; i++) sizes.push(units); sizes.push(1);
  const Wt = [], b = [];
  for (let l = 0; l < sizes.length - 1; l++) {
    const fin = sizes[l], fout = sizes[l + 1];
    const w = []; for (let o = 0; o < fout; o++) { const row = []; for (let i = 0; i < fin; i++) row.push((wrand() * 2 - 1) * Math.sqrt(3 / fin)); w.push(row); }
    Wt.push(w); b.push(Array.from({ length: fout }, () => (l < sizes.length - 2 ? wrand() - 0.5 : 0)));
  }
  return { sizes, W: Wt, b };
}

function NeuralPlaygroundDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const dataRef = _useRef(genData("xor"));
  const netRef = _useRef(buildNet(1, 6));
  const rafRef = _useRef(null);

  const [dataset, setDataset] = _useState("xor");
  const [hidden, setHidden] = _useState(1);
  const [units, setUnits] = _useState(6);
  const [actKind, setActKind] = _useState("tanh");
  const [lr, setLr] = _useState(0.5);
  const [speed, setSpeed] = _useState(200);
  const histRef = _useRef([]);
  const [running, setRunning] = _useState(false);
  const [epoch, setEpoch] = _useState(0);
  const [loss, setLoss] = _useState(0);
  const [acc, setAcc] = _useState(0);

  const lrRef = _useRef(lr), spRef = _useRef(speed), actRef = _useRef(actKind);
  _useEffect(() => { lrRef.current = lr; }, [lr]);
  _useEffect(() => { spRef.current = speed; }, [speed]);
  _useEffect(() => { actRef.current = actKind; }, [actKind]);

  function forward(net, x0, y0, cache) {
    let a = [x0, y0]; if (cache) { cache.a = [a]; cache.z = []; }
    for (let l = 0; l < net.W.length; l++) {
      const w = net.W[l], b = net.b[l], out = [];
      for (let o = 0; o < w.length; o++) { let s = b[o]; for (let i = 0; i < a.length; i++) s += w[o][i] * a[i]; out.push(s); }
      if (cache) cache.z.push(out.slice());
      const last = l === net.W.length - 1;
      a = out.map(z => last ? sig(z) : act(z, actRef.current));
      if (cache) cache.a.push(a);
    }
    return a[0];
  }

  function trainEpoch() {
    const net = netRef.current, data = dataRef.current, N = data.length, lr = lrRef.current;
    const gW = net.W.map(w => w.map(r => r.map(() => 0)));
    const gB = net.b.map(b => b.map(() => 0));
    let L = 0, correct = 0;
    for (const p of data) {
      const cache = {};
      const o = forward(net, p.x, p.y, cache);
      const eps = 1e-7; L += -(p.label * Math.log(o + eps) + (1 - p.label) * Math.log(1 - o + eps));
      if ((o > 0.5 ? 1 : 0) === p.label) correct++;
      // backprop
      let delta = [o - p.label]; // dL/dz at output
      for (let l = net.W.length - 1; l >= 0; l--) {
        const aIn = cache.a[l];
        for (let oi = 0; oi < net.W[l].length; oi++) { for (let ii = 0; ii < aIn.length; ii++) gW[l][oi][ii] += delta[oi] * aIn[ii]; gB[l][oi] += delta[oi]; }
        if (l > 0) {
          const prevZ = cache.z[l - 1], prevA = cache.a[l];
          const newDelta = new Array(aIn.length).fill(0);
          for (let ii = 0; ii < aIn.length; ii++) { let s = 0; for (let oi = 0; oi < net.W[l].length; oi++) s += net.W[l][oi][ii] * delta[oi]; newDelta[ii] = s * dact(prevZ[ii], aIn[ii], actRef.current); }
          delta = newDelta;
        }
      }
    }
    for (let l = 0; l < net.W.length; l++) { for (let o = 0; o < net.W[l].length; o++) { for (let i = 0; i < net.W[l][o].length; i++) net.W[l][o][i] -= lr * gW[l][o][i] / N; net.b[l][o] -= lr * gB[l][o] / N; } }
    histRef.current.push(L / N); setLoss(+(L / N).toFixed(3)); setAcc(Math.round(100 * correct / N));
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const net = netRef.current, map = (x, y, w, f, step) => window.paintField(ctx, x, y, w, w, (px, py) => f(px / w * 2 - 1, 1 - py / w * 2), { step, a: [44, 92, 178], b: [128, 72, 178] });
    map(MX, MY, MAP, (x, y) => 2 * forward(net, x, y) - 1, 7);
    ctx.save(); ctx.beginPath(); ctx.rect(MX, MY, MAP, MAP); ctx.clip();
    for (const p of dataRef.current) {
      ctx.fillStyle = p.label ? "#c084fc" : "#60a5fa"; ctx.strokeStyle = "#050817"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(MX + (p.x + 1) / 2 * MAP, MY + (1 - p.y) / 2 * MAP, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    // what each neuron of the first hidden layer responds to
    const X0 = 436; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillStyle = "#cbd5e1";
    const first = net.W.length > 1 ? net.W[0].length : 0;
    ctx.fillText(first ? "WHAT EACH FIRST-LAYER NEURON SEES" : "NO HIDDEN NEURONS: ONE STRAIGHT LINE", X0, 24);
    for (let i = 0; i < first; i++) {
      const x = X0 + (i % 5) * 51, y = 34 + Math.floor(i / 5) * 51, w = net.W[0][i], b = net.b[0][i];
      map(x, y, 46, (u, v) => { const z = act(w[0] * u + w[1] * v + b, actRef.current); return actRef.current === "relu" ? Math.min(1, z) : z; }, 5);
    }
    const h = histRef.current, box = [464, 188, 688, 384], n = Math.max(200, h.length), a = window.drawAxes(ctx, box, { x: [0, n], y: [0, 0.8], xTicks: [0, n], yTicks: [0, 0.2, 0.4, 0.6, 0.8], xLabel: "epochs", yLabel: "LOSS" });
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.8; ctx.beginPath(); const jump = Math.max(1, Math.floor(h.length / 220)); for (let i = 0; i < h.length; i += jump) { const Y = a.sy(Math.min(0.8, h[i])); i ? ctx.lineTo(a.sx(i), Y) : ctx.moveTo(a.sx(i), Y); } ctx.stroke();
  }

  function rebuild() { wrand.next(); netRef.current = buildNet(hidden, units); setEpoch(0); histRef.current = []; draw(); }
  function reseed() { setRunning(false); rand.next(); dataRef.current = genData(dataset); rebuild(); }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  }, []);
  _useEffect(() => { setRunning(false); netRef.current = buildNet(hidden, units); setEpoch(0); histRef.current = []; draw(); }, [hidden, units]);
  _useEffect(() => { setRunning(false); dataRef.current = genData(dataset); netRef.current = buildNet(hidden, units); setEpoch(0); histRef.current = []; draw(); }, [dataset]);

  _useEffect(() => {
    if (!running) return;
    let alive = true;
    const due = window.makePacer();
    const loop = (t) => {
      if (!alive) return;
      const k = Math.min(40, due(t, spRef.current)); for (let i = 0; i < k; i++) trainEpoch();
      if (k) { setEpoch(e => e + k); draw(); }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(rafRef.current); };
  }, [running]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// DATASET" value={dataset} onChange={setDataset}
        options={[{ value: "xor", label: "XOR" }, { value: "circle", label: "Circle" }, { value: "spiral", label: "Spiral" }, { value: "gauss", label: "Blobs" }]}
        help="The pattern to separate. Blobs are linearly separable; XOR, Circle, and Spiral are not, so they need hidden layers to solve." />
      <Slider label="// HIDDEN LAYERS" min={0} max={3} value={hidden} onChange={setHidden} tone="violet"
        help="Network depth. 0 = plain logistic regression (straight boundary only); adding layers lets the net compose curved, nonlinear boundaries." />
      <Slider label="// UNITS / LAYER" min={2} max={9} value={units} onChange={setUnits}
        help="Width, meaning neurons per hidden layer. More units give more capacity to carve fine detail (and more ways to overfit)." />
      <SegmentedControl label="// ACTIVATION" value={actKind} onChange={v => { setRunning(false); setActKind(v); }}
        options={[{ value: "tanh", label: "tanh" }, { value: "relu", label: "ReLU" }]}
        help="The per-neuron nonlinearity. tanh is smooth and bounded; ReLU is piecewise-linear. They give the boundary a different texture and train differently." />
      <Slider label="// LEARNING RATE" min={0.01} max={3} step={0.01} value={lr} onChange={setLr}
        help="Step size for gradient descent. Too low learns slowly; too high makes the loss thrash and the boundary flicker instead of settling." />
      <Slider label="// SPEED" min={10} max={1000} step={10} value={speed} onChange={setSpeed} suffix=" epochs/s"
        help="Training passes per second. Higher just fast-forwards the same training." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning(r => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={rebuild}>RE-INIT</DemoButton>
        <DemoButton onClick={reseed} tone="violet">NEW DATA</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="EPOCH" value={epoch} />
        <StatReadout label="LOSS" value={loss} accent="var(--violet-lt)" />
      </div>
      <StatReadout label="ACCURACY" value={acc + "%"} accent="#34d399" />
      <Legend items={[{ color: "#60a5fa", label: "CLASS 0" }, { color: "#c084fc", label: "CLASS 1" }]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        This is a real multilayer perceptron, forward pass and backpropagation
        written from scratch, training on the 2D points by gradient descent on binary
        cross-entropy. The background shows the current decision surface: how
        confidently it predicts class 0 (blue) against class 1 (violet) at every
        point in the plane. Watch it bend and fold as the weights update.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Set <b>hidden layers to 0</b> and try XOR or Spiral. A linear model can
          only draw a straight boundary, so it fails.
        </DemoLI>
        <DemoLI>
          Add a hidden layer with enough units and the same network suddenly carves
          curves and islands. That jump is the whole point of depth: composing simple
          units into nonlinear features.
        </DemoLI>
        <DemoLI>
          <b>ReLU against tanh</b> changes the texture of the boundary, and too high
          a <b>learning rate</b> makes the loss thrash instead of settle.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the entire deep-learning loop in miniature: forward pass,
        cross-entropy loss, backpropagation, gradient descent. It is the exact
        machinery, just far bigger, behind every modern network. The jump from "0
        hidden layers fails on XOR" to "one hidden layer solves it" is the{" "}
        <b>universal approximation theorem</b> made visible. Depth and nonlinearity
        let a net <i>build features</i> instead of merely weighting the raw inputs.
      </DemoP>
      <DemoP>Every knob maps to a real training decision:</DemoP>
      <DemoUL>
        <DemoLI>Depth against width.</DemoLI>
        <DemoLI>Activation choice.</DemoLI>
        <DemoLI>
          The learning rate that makes or breaks convergence. A too-high rate
          thrashing the loss, or a too-small net underfitting the spiral, is the same
          diagnostic loop practitioners run on production models.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The one thing this toy hides is the validation curve you would watch there to
        catch overfitting before it ships.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Neural Playground"
      subtitle="Build a small network, train it live, and look at what each neuron has learned to see."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: what the network predicts at each spot, dark where it is unsure. Right: small maps of the pattern each neuron in the first layer responds to, and the loss during training.",
  tries: [
    { ask: "Try XOR without a hidden layer.",
      set: { "// HIDDEN LAYERS": 0 }, do: ["TRAIN"], after: 4000, check: ["ACCURACY < 76%"],
      see: "The loss barely moves. It never gets much better than guessing.",
      why: "Without a hidden layer there is just one straight line, and no line separates XOR." },
    { ask: "Add one hidden layer with 4 neurons.",
      set: { "// HIDDEN LAYERS": 1, "// UNITS / LAYER": 4 }, do: ["TRAIN"], after: 7000, check: ["ACCURACY > 90%"],
      see: "It solves it. Look at the small maps: each neuron draws one line, and together they form the pattern.",
      why: "The output layer combines a few simple lines into a shape that none of them could make alone." },
    { ask: "Now the spiral, with 3 layers of 9.",
      set: { "// DATASET": "Spiral", "// HIDDEN LAYERS": 3, "// UNITS / LAYER": 9, "// LEARNING RATE": 1, "// SPEED": 1000 }, do: ["TRAIN"], after: 14000, check: ["ACCURACY > 75%"],
      see: "The loss stays flat for long stretches and then drops in steps.",
      why: "Later layers can only bend what earlier ones provide. Each drop is the moment a useful combination appears." },
  ],
  math: [String.raw`a^{(l)}=\phi(W^{(l)}a^{(l-1)}+b^{(l)}),\qquad \hat y=\sigma(W^{(L)}a^{(L-1)}+b^{(L)})`, "Each layer draws lines through the output of the layer before and bends the result with φ."],
  trap: "Judging by the training data alone. This picture shows only points it has trained on. A border with odd islands is a sign of overfitting.",
  say: "A hidden layer lets the network learn its own features, and stacking layers composes them. One wide layer can represent any function in theory, but depth usually needs far fewer neurons. If the loss does not move, I check the learning rate and the initialization first.",
};

window.mountDemo(<NeuralPlaygroundDemo />);
