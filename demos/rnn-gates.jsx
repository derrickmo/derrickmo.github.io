// demos/rnn-gates.jsx — visualize an LSTM cell processing a 1-D input
// sequence. Real gates (input/forget/output) and a tanh cell update — no
// learning, but the weights are tuned to make each gate's response readable
// (forget closes on big inputs, input opens on rising signals, etc.).
// Shows c_t and h_t evolving over time alongside a heatmap of gate activations.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const HID = 6;
const TLEN = 28;
const W = 720, H = 452;

function makeCells(seed, forgetBias) {
  // Seeded weights, so the same settings always give the same picture.
  let s = seed * 9301 + 49297;
  const rng = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const gen = (m, n, k = 1) => Array.from({ length: m }, () => Array.from({ length: n }, () => (rng() * 2 - 1) * k));
  const genV = (n, b = 0) => Array.from({ length: n }, () => b + (rng() * 2 - 1) * 0.4);
  return {
    Wxi: gen(HID, 1), Whi: gen(HID, HID), bi: genV(HID), Wxf: gen(HID, 1), Whf: gen(HID, HID), bf: genV(HID, forgetBias),
    Wxo: gen(HID, 1), Who: gen(HID, HID), bo: genV(HID), Wxc: gen(HID, 1), Whc: gen(HID, HID), bc: genV(HID),
    Rx: gen(HID, 1), Rh: gen(HID, HID, 1 / Math.sqrt(HID)), Rb: genV(HID),   // the plain RNN, weights in PyTorch's default range
  };
}
const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const line = (Wx, x, Wh, h, b) => b.map((bi, r) => bi + Wx[r][0] * x + Wh[r].reduce((a, w, c) => a + w * h[c], 0));

function runLSTM(m, xs) {
  let h = Array(HID).fill(0), c = Array(HID).fill(0);
  return xs.map((x) => {
    const i = line(m.Wxi, x, m.Whi, h, m.bi).map(sigmoid), f = line(m.Wxf, x, m.Whf, h, m.bf).map(sigmoid), o = line(m.Wxo, x, m.Who, h, m.bo).map(sigmoid), g = line(m.Wxc, x, m.Whc, h, m.bc).map(Math.tanh);
    c = c.map((v, k) => f[k] * v + i[k] * g[k]); h = c.map((v, k) => o[k] * Math.tanh(v));
    return { i, f, o, c, h };
  });
}
// How much of the state at step t is still there at the last step.
// LSTM: along the cell state this is the product of the forget gates. RNN: the product of the Jacobians.
function memory(m, xs, trace) {
  const lstm = Array(TLEN), rnn = Array(TLEN); let keep = Array(HID).fill(1);
  for (let t = TLEN - 1; t >= 0; t--) { lstm[t] = keep.reduce((a, b) => a + b, 0) / HID; keep = keep.map((v, k) => v * trace[t].f[k]); }
  let h = Array(HID).fill(0); const hs = xs.map((x) => (h = line(m.Rx, x, m.Rh, h, m.Rb).map(Math.tanh)));
  let J = Array.from({ length: HID }, (_, r) => Array.from({ length: HID }, (_, c) => +(r === c)));
  for (let t = TLEN - 1; t >= 0; t--) { rnn[t] = Math.sqrt(J.flat().reduce((a, b) => a + b * b, 0) / HID); const D = hs[t].map((v) => 1 - v * v); J = J.map((row) => row.map((_, c) => row.reduce((a, v, k) => a + v * D[k] * m.Rh[k][c], 0))); }
  return { lstm, rnn };
}

function genSequence(kind, T = TLEN) {
  if (kind === "step") return Array.from({ length: T }, (_, t) => t < T / 2 ? -0.6 : 0.9);
  if (kind === "pulse") return Array.from({ length: T }, (_, t) => (t >= 3 && t <= 5 ? 1 : 0));
  if (kind === "ramp") return Array.from({ length: T }, (_, t) => -0.8 + 1.6 * t / (T - 1));
  return Array.from({ length: T }, (_, t) => Math.sin(2 * Math.PI * t / (T - 1) * 1.5));
}

const VIEWS = { forget: ["f", "FORGET GATE: BRIGHT = KEEP THE OLD MEMORY"], input: ["i", "INPUT GATE: BRIGHT = WRITE SOMETHING NEW"], output: ["o", "OUTPUT GATE: BRIGHT = SHOW THE MEMORY TO THE REST"], cell: ["c", "CELL STATE: THE MEMORY ITSELF, BLUE = POSITIVE, VIOLET = NEGATIVE"] };

function RNNGatesDemo() {
  const canvasRef = _useRef(null);
  const [shape, setShape] = _useState("pulse");
  const [view, setView] = _useState("forget");
  const [bias, setBias] = _useState(1);
  const [seed, setSeed] = _useState(2);
  const { xs, trace, mem } = _useMemo(() => { const xs = genSequence(shape), m = makeCells(seed, bias), trace = runLSTM(m, xs); return { xs, trace, mem: memory(m, xs, trace) }; }, [shape, seed, bias]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const x0 = 40, x1 = W - 12, cw = (x1 - x0) / TLEN, cx = (t) => x0 + (t + 0.5) * cw, title = (s, y) => { ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "left"; ctx.fillText(s, x0, y); };
    title("INPUT AT EACH STEP", 11);
    const a = window.drawAxes(ctx, [x0, 18, x1, 76], { y: [-1.1, 1.1], yTicks: [-1, 0, 1] });
    ctx.fillStyle = "#60a5fa"; xs.forEach((v, t) => { const y = a.sy(v), z = a.sy(0); ctx.fillRect(cx(t) - cw * 0.36, Math.min(y, z) - (v === 0 ? 0.75 : 0), cw * 0.72, Math.max(1.5, Math.abs(y - z))); });
    const [key, name] = VIEWS[view], top = 112, rh = 25; title(name, top - 8);
    for (let k = 0; k < HID; k++) {
      ctx.fillStyle = "#94a3b8"; ctx.textAlign = "right"; ctx.fillText("unit " + (k + 1), x0 - 5, top + k * rh + rh / 2 + 3);
      for (let t = 0; t < TLEN; t++) { const v = trace[t][key][k]; ctx.fillStyle = view === "cell" ? (v >= 0 ? `rgba(96,165,250,${0.06 + 0.9 * Math.min(1, Math.abs(v))})` : `rgba(192,132,252,${0.06 + 0.9 * Math.min(1, Math.abs(v))})`) : `rgba(251,191,36,${0.04 + 0.92 * v * v})`; ctx.fillRect(x0 + t * cw + 0.8, top + k * rh + 0.8, cw - 1.6, rh - 1.6); }
    }
    const y0 = top + HID * rh + 34; title("HOW MUCH OF EACH STEP IS STILL REMEMBERED AT THE END", y0 - 10);
    const b = window.drawAxes(ctx, [x0, y0, x1, H - 28], { y: [0, 1.05], yTicks: [0, 0.5, 1], yFmt: (v) => Math.round(v * 100) + "%" });
    for (const [d, c] of [[mem.rnn, "#f87171"], [mem.lstm, "#34d399"]]) { ctx.strokeStyle = c; ctx.lineWidth = 2.4; ctx.beginPath(); d.forEach((v, t) => ctx.lineTo(cx(t), b.sy(Math.min(1.05, v)))); ctx.stroke(); }
    ctx.fillStyle = "#94a3b8"; ctx.textAlign = "left"; ctx.fillText("step 1", cx(0) - 8, H - 14); ctx.textAlign = "right"; ctx.fillText("step " + TLEN, x1, H - 14);
  }, [xs, trace, mem, view]);

  const pct = (v) => (v * 100 < 0.05 ? "< 0.1" : (v * 100).toFixed(v < 0.1 ? 1 : 0)) + "%";
  const mean = (k) => trace.reduce((s, a) => s + a[k].reduce((q, v) => q + v, 0) / HID, 0) / TLEN;
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// SIGNAL" value={shape} onChange={setShape}
        options={[{ value: "pulse", label: "Pulse" }, { value: "step", label: "Step" }, { value: "ramp", label: "Ramp" }, { value: "sine", label: "Sine" }]}
        help="What the cell receives. The pulse is a short event early on, followed by silence." />
      <SegmentedControl label="// SHOW" value={view} onChange={setView}
        options={[{ value: "forget", label: "Forget" }, { value: "input", label: "Input" }, { value: "output", label: "Output" }, { value: "cell", label: "Cell" }]} tone="violet"
        help="Which part of the LSTM the six rows show." />
      <Slider label="// FORGET GATE BIAS" min={-2} max={5} step={0.5} value={bias} onChange={setBias}
        help="Added inside the forget gate. High values keep it open, so the memory stays. Many libraries start at 1." />
      <Slider label="// WEIGHT SEED" min={1} max={20} step={1} value={seed} onChange={setSeed}
        help="Other random weights. Nothing here is trained." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="LSTM REMEMBERS STEP 5" value={pct(mem.lstm[4])} accent="#34d399" />
        <StatReadout label="PLAIN RNN REMEMBERS IT" value={pct(mem.rnn[4])} accent="#f87171" />
        <StatReadout label="AVERAGE FORGET GATE" value={mean("f").toFixed(2)} accent="#fbbf24" />
        <StatReadout label="AVERAGE INPUT GATE" value={mean("i").toFixed(2)} />
      </div>
      <Legend items={[{ color: "#fbbf24", label: "gate open" }, { color: "#34d399", label: "LSTM" }, { color: "#f87171", label: "plain RNN" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        An <b>LSTM cell</b> threads two signals through time: a hidden state{" "}
        <i>h_t</i> and a <b>cell state</b> <i>c_t</i> that survives unchanged unless
        a gate decides otherwise. Three sigmoid gates control the flow:
      </DemoP>
      <DemoUL>
        <DemoLI>The <b>forget gate</b> <i>f_t</i> erases parts of <i>c</i>.</DemoLI>
        <DemoLI>The <b>input gate</b> <i>i_t</i> writes a new candidate.</DemoLI>
        <DemoLI>
          The <b>output gate</b> <i>o_t</i> exposes <i>c</i> as the new hidden state.
          Each row of the heatmap is one of the 6 hidden units, yellow for open and
          dark for closed.
        </DemoLI>
      </DemoUL>
      <DemoP>
        What matters is the path along the cell state. It has no weight matrix and no
        squashing, only a multiplication by the forget gate. If that gate stays close
        to 1, a value written at step 5 is still there at step 28. The weights here are
        random. Training is what teaches a cell which inputs to write and when to erase
        them.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        LSTMs ran NLP, speech, and time-series modeling for nearly a decade. Google Translate ran on stacked LSTMs in 2016. The pattern that survives even after
        transformers took over is the idea of a <b>gated, additive memory channel</b>:
        a path along which gradients flow without vanishing, controlled by learned
        sigmoid valves. That same idea reappears in <b>residual connections</b>
        (ResNets), the <b>highway</b> in GRUs, and the running-mean buffers in Adam
        and batch norm.
      </DemoP>
      <DemoP>
        Practically, every modern alternative, from GRUs to transformers to state-space models like Mamba,
        exists in part because LSTMs are sequential (you can't parallelize
        across time). But the abstractions still translate: an attention head's
        softmax weights are an "input gate" over context; a transformer's residual
        stream is the cell state. Once gates click, the rest of sequence modeling
        starts to look familiar.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="LSTM Gates"
      subtitle="Three gates decide what an LSTM keeps, writes and shows. Find out how long it can remember."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rnn-nlp/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the input. Middle: one part of the LSTM for its six units, step by step. Bottom: how much of each step is still in the memory at the end. The weights are random, not trained.",
  tries: [
    { ask: "With the usual bias of 1, is the pulse from step 5 still remembered at step 28?",
      set: { "// SIGNAL": "Pulse", "// FORGET GATE BIAS": 1, "// SHOW": "Forget" }, do: [], after: 300, check: ["LSTM REMEMBERS STEP 5 < 3"],
      see: "No, only about 0.1% is left. The gates are open by 0.72 on average.",
      why: "The memory is multiplied by the gate in every step, and 0.72 to the power of 23 is almost nothing. An LSTM does not remember by itself. It can learn to." },
    { ask: "Raise the bias to 5.",
      set: { "// SIGNAL": "Pulse", "// FORGET GATE BIAS": 5, "// SHOW": "Forget" }, do: [], after: 300, check: ["LSTM REMEMBERS STEP 5 > 60"],
      see: "More than 80% of step 5 survives to the end. The plain RNN still keeps nothing.",
      why: "The memory is passed on by adding, times a gate of about 0.99. A plain RNN multiplies by a matrix and squashes in every step, so the past vanishes." },
    { ask: "Show the cell state with the gates wide open. What is the price?",
      set: { "// SIGNAL": "Pulse", "// FORGET GATE BIAS": 5, "// SHOW": "Cell" }, do: [], after: 300, check: ["AVERAGE FORGET GATE > 0.95"],
      see: "The values keep growing long after the pulse has ended.",
      why: "If nothing is forgotten, everything that is written piles up. Training has to find out when to erase, which is what the forget gate is for." },
  ],
  math: [String.raw`c_t=f_t\odot c_{t-1}+i_t\odot \tilde c_t,\qquad \frac{\partial c_T}{\partial c_t}\approx\prod_{k>t}f_k`, "The memory is kept in part and added to. The gradient through time is a product of forget gates, which stays large if they are close to 1."],
  trap: "Saying that LSTMs have no vanishing gradients. They vanish more slowly, depending on the gates. Exploding gradients remain, so clipping is still standard.",
  say: "An LSTM has a cell state that is changed by adding, controlled by forget, input and output gates. That gives gradients a path that does not shrink as long as the forget gate stays near 1, which is why its bias starts at 1 or higher. A GRU merges two gates and has fewer parameters. Transformers replaced both for most tasks because they train in parallel.",
};

window.mountDemo(<RNNGatesDemo />);
