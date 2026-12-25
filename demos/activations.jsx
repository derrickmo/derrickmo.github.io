// demos/activations.jsx — activation functions + their derivatives, plotted live.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, Toggle, StatReadout, Legend, ControlGroup,
} = window;

const W = 700, H = 400, PW = 440, XR = 5, YMIN = -1.4, YMAX = 2.2;
const px = x => (x + XR) / (2 * XR) * PW;
const py = y => H - (y - YMIN) / (YMAX - YMIN) * H;

const FNS = {
  Sigmoid: { color: "#60a5fa", f: x => 1 / (1 + Math.exp(-x)), d: x => { const s = 1 / (1 + Math.exp(-x)); return s * (1 - s); } },
  Tanh: { color: "#c084fc", f: x => Math.tanh(x), d: x => 1 - Math.tanh(x) ** 2 },
  ReLU: { color: "#34d399", f: x => Math.max(0, x), d: x => (x > 0 ? 1 : 0) },
  LeakyReLU: { color: "#fbbf24", f: x => (x > 0 ? x : 0.1 * x), d: x => (x > 0 ? 1 : 0.1) },
  GELU: { color: "#f87171", f: x => 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * x ** 3))), d: x => { const h = 1e-4; const g = z => 0.5 * z * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (z + 0.044715 * z ** 3))); return (g(x + h) - g(x - h)) / (2 * h); } },
  SiLU: { color: "#22d3ee", f: x => x / (1 + Math.exp(-x)), d: x => { const s = 1 / (1 + Math.exp(-x)); return s + x * s * (1 - s); } },
};
const NAMES = Object.keys(FNS);

function ActivationsDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [focus, setFocus] = _useState("Sigmoid");
  const [showD, setShowD] = _useState(true);
  const [x0, setX0] = _useState(3);
  const [layers, setLayers] = _useState(10);

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, PW, H); ctx.clip();
    // grid + axes
    ctx.strokeStyle = "rgba(96,165,250,0.10)"; ctx.lineWidth = 1;
    for (let gx = -XR; gx <= XR; gx++) { ctx.beginPath(); ctx.moveTo(px(gx), 0); ctx.lineTo(px(gx), H); ctx.stroke(); }
    for (let gy = Math.ceil(YMIN); gy <= YMAX; gy++) { ctx.beginPath(); ctx.moveTo(0, py(gy)); ctx.lineTo(PW, py(gy)); ctx.stroke(); }
    ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(PW, py(0)); ctx.moveTo(px(0), 0); ctx.lineTo(px(0), H); ctx.stroke();

    const plot = (fn, color, dashed, dim) => {
      ctx.strokeStyle = color; ctx.lineWidth = dashed ? 1.5 : 2.5; ctx.globalAlpha = dim ? 0.18 : 1;
      ctx.setLineDash(dashed ? [5, 4] : []);
      ctx.beginPath();
      for (let i = 0; i <= 400; i++) { const x = -XR + (i / 400) * 2 * XR; const yv = py(fn(x)); i ? ctx.lineTo(px(x), yv) : ctx.moveTo(px(x), yv); }
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    };
    NAMES.forEach(n => {
      const dim = focus !== "All" && focus !== n;
      plot(FNS[n].f, FNS[n].color, false, dim);
      if (showD) plot(FNS[n].d, FNS[n].color, true, dim);
    });

    ctx.font = "9px JetBrains Mono, monospace"; ctx.fillStyle = "#64748b"; ctx.textAlign = "center"; for (const v of [-4, -2, 2, 4]) ctx.fillText(String(v), px(v), py(0) + 13); ctx.textAlign = "left"; for (const v of [-1, 1, 2]) ctx.fillText(String(v), px(0) + 5, py(v) + 3);
    ctx.strokeStyle = "#e0e7ff"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px(x0), 0); ctx.lineTo(px(x0), H); ctx.stroke();
    NAMES.forEach((n) => { if (focus !== "All" && focus !== n) return; ctx.fillStyle = FNS[n].color; ctx.beginPath(); ctx.arc(px(x0), py(FNS[n].f(x0)), 5, 0, 7); ctx.fill(); if (showD) { ctx.fillStyle = "#050817"; ctx.strokeStyle = FNS[n].color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px(x0), py(FNS[n].d(x0)), 4.5, 0, 7); ctx.fill(); ctx.stroke(); } });
    ctx.restore();

    // what is left of a gradient after passing through many layers at this input
    const X = 468, BW = 150; ctx.fillStyle = "#cbd5e1"; ctx.fillText("GRADIENT LEFT AFTER " + layers + (layers === 1 ? " LAYER" : " LAYERS") + " AT x = " + x0.toFixed(1), X, 22);
    ctx.fillStyle = "#64748b"; ctx.fillText("log scale: full bar = 1, empty = 1e-12", X, 36);
    NAMES.forEach((n, i) => {
      const y = 62 + i * 54, g = Math.abs(FNS[n].d(x0)) ** layers, on = focus === "All" || focus === n, q = g > 0 ? Math.max(0, Math.min(1, 1 + Math.log10(g) / 12)) : 0;
      ctx.globalAlpha = on ? 1 : 0.5; ctx.fillStyle = FNS[n].color; ctx.fillText(n + "   slope " + FNS[n].d(x0).toFixed(3), X, y);
      ctx.fillStyle = "rgba(255,255,255,0.07)"; ctx.fillRect(X, y + 7, BW, 12); ctx.fillStyle = FNS[n].color; ctx.fillRect(X, y + 7, BW * q, 12);
      ctx.fillStyle = "#e2e8f0"; ctx.fillText(g === 0 ? "0" : g >= 0.01 ? g.toFixed(2) : g.toExponential(0), X + BW + 8, y + 17); ctx.globalAlpha = 1;
    });
  }

  function onMove(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    const v = (e.clientX - rect.left) / rect.width * W / PW * 2 * XR - XR;
    if (v <= XR && (e.buttons || e.type === "pointerdown")) setX0(Math.round(v * 10) / 10);
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  }, []);
  _useEffect(() => { draw(); }, [focus, showD, x0, layers]);

  const stage = <canvas ref={canvasRef} onPointerDown={onMove} onPointerMove={onMove} style={{ touchAction: "none", cursor: "ew-resize", maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// HIGHLIGHT" value={focus} onChange={setFocus}
        options={[{ value: "All", label: "All" }].concat(NAMES.map(n => ({ value: n, label: n })))}
        help="Spotlight one activation (dimming the rest) or show all at once. Use it to compare a single function's shape and gradient against the family." />
      <Slider label="// INPUT x" min={-5} max={5} step={0.1} value={x0} onChange={setX0}
        help="Where on the curve the neuron is working. You can also drag the white line in the plot." />
      <Slider label="// LAYERS" min={1} max={30} step={1} value={layers} onChange={setLayers}
        help="Backpropagation multiplies one slope per layer. This shows what is left of a gradient of 1 after that many." />
      <Toggle label="// SHOW DERIVATIVES (dashed)" checked={showD} onChange={setShowD} tone="violet"
        help="Overlay each function's gradient as a dashed curve. The gradient is what flows backward in training, so flat regions mean vanishing gradients that stall learning." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="OUTPUT" value={focus === "All" ? "pick one" : FNS[focus].f(x0).toFixed(3)} />
        <StatReadout label="SLOPE" value={focus === "All" ? "pick one" : FNS[focus].d(x0).toFixed(3)} accent="#fbbf24" />
        <StatReadout label="GRADIENT LEFT" value={focus === "All" ? "pick one" : (Math.abs(FNS[focus].d(x0)) ** layers).toExponential(1)} accent="#f87171" />
      </div>
      <Legend items={NAMES.map(n => ({ color: FNS[n].color, label: n.toUpperCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        An activation function is the nonlinearity that lets a neural network bend.
        Without one, stacking layers just collapses to a single linear map. Each
        choice has a personality.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Sigmoid</b> and <b>Tanh</b> squash to a bounded range but{" "}
          <i>saturate</i>. Turn on derivatives and see the gradient flatline for
          large |x|. That is the vanishing-gradient problem that stalls deep nets.
        </DemoLI>
        <DemoLI>
          <b>ReLU</b> fixed that with a dead-simple <i>max(0, x)</i> and a constant
          gradient on the positive side, though it has a flat dead zone for x &lt; 0
          that <b>Leaky ReLU</b> patches.
        </DemoLI>
        <DemoLI>
          <b>GELU</b> and <b>SiLU/Swish</b> are smooth, non-monotonic curves that
          modern transformers favor.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Move the input x and watch the bars on the right. The gradient is what actually
        flows backward during training, so its shape matters more than the shape of
        the function itself.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Activation choice is a real architecture decision with measurable
        consequences. Sigmoid and tanh saturation caused the vanishing-gradient
        problem that kept networks shallow for decades, and the constant positive-side
        gradient of <b>ReLU</b> is much of why deep learning took off. Modern
        transformers and LLMs default to smooth variants, such as <b>GELU</b> in BERT
        and GPT and <b>SiLU</b> or SwiGLU in Llama-style models, for slightly better
        gradients and accuracy.
      </DemoP>
      <DemoP>
        The deeper lesson is that <i>gradients</i>, not outputs, govern training. The
        same "is the gradient alive here?" question drives three other design choices:
      </DemoP>
      <DemoUL>
        <DemoLI>Weight initialization.</DemoLI>
        <DemoLI>Normalization layers, BatchNorm and LayerNorm.</DemoLI>
        <DemoLI>Residual connections.</DemoLI>
      </DemoUL>
      <DemoP>
        All three exist to keep gradients flowing through deep stacks. Read an
        activation by its derivative and you are reading it the way the optimizer does.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Activation Functions"
      subtitle="Six ways to bend a signal. See which ones let the gradient through a deep network and which ones choke it."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/neural-nets/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Solid lines are the functions and dashed ones their slopes. Drag the white line to choose an input. The bars show how much of a gradient survives if every layer had this slope.",
  tries: [
    { ask: "Sigmoid at x = 3, ten layers deep. How much gradient reaches the first layer?",
      set: { "// HIGHLIGHT": "Sigmoid", "// INPUT x": 3, "// LAYERS": 10 }, do: [], after: 300, check: ["GRADIENT LEFT < 0.000001"],
      see: "About 4 in 10 to the power of 14. The first layers learn nothing.",
      why: "Slopes multiply on the way back. Even at its best point, sigmoid has a slope of only 0.25." },
    { ask: "Same input with ReLU.",
      set: { "// HIGHLIGHT": "ReLU", "// INPUT x": 3, "// LAYERS": 10 }, do: [], after: 300, check: ["GRADIENT LEFT > 0.99"],
      see: "All of it arrives.",
      why: "The slope is exactly 1 on the positive side, so multiplying changes nothing. This is a big part of why deep networks became trainable." },
    { ask: "And ReLU at x = −1?",
      set: { "// HIGHLIGHT": "ReLU", "// INPUT x": -1, "// LAYERS": 10 }, do: [], after: 300, check: ["SLOPE < 0.001"],
      see: "Zero. Compare GELU and LeakyReLU, which keep some slope there.",
      why: "A neuron whose input is negative for every example gets no gradient and never recovers. That is a dead ReLU, often caused by a learning rate that is too high." },
  ],
  math: [String.raw`\frac{\partial L}{\partial a^{(0)}}\propto\prod_{l}\phi'(z^{(l)})`, "One slope per layer, all multiplied. Below 1 the product vanishes, above 1 it explodes."],
  trap: "Using sigmoid in hidden layers because the output is a probability. It belongs in the output layer only. Inside the network use ReLU or GELU.",
  say: "ReLU is cheap and does not saturate for positive inputs, but neurons can die. GELU and SiLU are smooth and common in transformers. Sigmoid and tanh saturate, so I use them for gates and outputs. The choice of activation should match the initialization, He for ReLU, Xavier for tanh.",
};

window.mountDemo(<ActivationsDemo />);
