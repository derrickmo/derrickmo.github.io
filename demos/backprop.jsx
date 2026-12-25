// demos/backprop.jsx — step through forward + backward on a tiny network,
// node by node. Real values, real gradients, real chain rule — no hand-wave.
//
// The network is small enough to hold in your head:
//   inputs x1, x2
//   hidden h_i = tanh(w_i1*x1 + w_i2*x2 + b_i)   i = 1, 2
//   output  y  = v1*h1 + v2*h2 + c
//   loss    L  = 0.5 * (y - t)^2
//
// Hit STEP to walk the computation forward, then watch the gradient flow
// back. Drag x1/x2/target to see how the gradients change.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, DemoButton, SegmentedControl, StatReadout, Legend, ControlGroup,
} = window;

// The same small starting network every time, so the numbers can be followed by hand.
const W0 = { w11: 0.7, w12: -0.4, b1: 0.1, w21: -0.5, w22: 0.6, b2: -0.2,
             v1: 0.9, v2: -0.8, c: 0.05 };
const LR = 0.3, BLUE = "#60a5fa", VIOLET = "#c084fc";

function compute(W, x1, x2, t) {
  const z1 = W.w11 * x1 + W.w12 * x2 + W.b1, z2 = W.w21 * x1 + W.w22 * x2 + W.b2;
  const h1 = Math.tanh(z1), h2 = Math.tanh(z2);
  const y = W.v1 * h1 + W.v2 * h2 + W.c, L = 0.5 * (y - t) ** 2;
  const g = { L: 1, y: y - t };
  g.h1 = g.y * W.v1; g.h2 = g.y * W.v2;
  g.z1 = g.h1 * (1 - h1 * h1); g.z2 = g.h2 * (1 - h2 * h2);
  g.v1 = g.y * h1; g.v2 = g.y * h2; g.c = g.y;
  g.w11 = g.z1 * x1; g.w12 = g.z1 * x2; g.b1 = g.z1;
  g.w21 = g.z2 * x1; g.w22 = g.z2 * x2; g.b2 = g.z2;
  return { v: { x1, x2, z1, z2, h1, h2, y, L }, g };
}

// Each step fills in one node (forward) or one gradient (backward). `rule` is the local rule
// and `nums` is the same line with this network's numbers in it.
const f3 = (n) => (n < 0 ? "−" : "") + Math.abs(n).toFixed(3), p3 = (n) => (n < 0 ? "(" + f3(n) + ")" : f3(n));
const STEPS = [
  { phase: "f", k: "z1", rule: "z1 = w11·x1 + w12·x2 + b1", nums: (W, v) => `${p3(W.w11)}·${p3(v.x1)} + ${p3(W.w12)}·${p3(v.x2)} + ${p3(W.b1)} = ${f3(v.z1)}` },
  { phase: "f", k: "z2", rule: "z2 = w21·x1 + w22·x2 + b2", nums: (W, v) => `${p3(W.w21)}·${p3(v.x1)} + ${p3(W.w22)}·${p3(v.x2)} + ${p3(W.b2)} = ${f3(v.z2)}` },
  { phase: "f", k: "h1", rule: "h1 = tanh(z1)", nums: (W, v) => `tanh(${f3(v.z1)}) = ${f3(v.h1)}` },
  { phase: "f", k: "h2", rule: "h2 = tanh(z2)", nums: (W, v) => `tanh(${f3(v.z2)}) = ${f3(v.h2)}` },
  { phase: "f", k: "y", rule: "y = v1·h1 + v2·h2 + c", nums: (W, v) => `${p3(W.v1)}·${p3(v.h1)} + ${p3(W.v2)}·${p3(v.h2)} + ${p3(W.c)} = ${f3(v.y)}` },
  { phase: "f", k: "L", rule: "L = ½(y − t)²", nums: (W, v, g) => `½·${p3(g.y)}² = ${f3(v.L)}` },
  { phase: "b", k: "y", rule: "∂L/∂y = y − t", nums: (W, v, g) => `${f3(v.y)} − t = ${f3(g.y)}` },
  { phase: "b", k: "h1", rule: "∂L/∂h1 = ∂L/∂y · v1", nums: (W, v, g) => `${p3(g.y)}·${p3(W.v1)} = ${f3(g.h1)}` },
  { phase: "b", k: "h2", rule: "∂L/∂h2 = ∂L/∂y · v2", nums: (W, v, g) => `${p3(g.y)}·${p3(W.v2)} = ${f3(g.h2)}` },
  { phase: "b", k: "v", w: ["v1", "v2"], rule: "∂L/∂v = ∂L/∂y · h", nums: (W, v, g) => `v1: ${p3(g.y)}·${p3(v.h1)} = ${f3(g.v1)}     v2: ${p3(g.y)}·${p3(v.h2)} = ${f3(g.v2)}` },
  { phase: "b", k: "z1", rule: "∂L/∂z1 = ∂L/∂h1 · (1 − h1²)", nums: (W, v, g) => `${p3(g.h1)}·${p3(1 - v.h1 * v.h1)} = ${f3(g.z1)}` },
  { phase: "b", k: "z2", rule: "∂L/∂z2 = ∂L/∂h2 · (1 − h2²)", nums: (W, v, g) => `${p3(g.h2)}·${p3(1 - v.h2 * v.h2)} = ${f3(g.z2)}` },
  { phase: "b", k: "w1", w: ["w11", "w12"], rule: "∂L/∂w1i = ∂L/∂z1 · xi", nums: (W, v, g) => `w11: ${p3(g.z1)}·${p3(v.x1)} = ${f3(g.w11)}     w12: ${p3(g.z1)}·${p3(v.x2)} = ${f3(g.w12)}` },
  { phase: "b", k: "w2", w: ["w21", "w22"], rule: "∂L/∂w2i = ∂L/∂z2 · xi", nums: (W, v, g) => `w21: ${p3(g.z2)}·${p3(v.x1)} = ${f3(g.w21)}     w22: ${p3(g.z2)}·${p3(v.x2)} = ${f3(g.w22)}` },
];

const SIZE = 600, H = 420, R = 25;
const NODES = { x1: [48, 110], x2: [48, 270], z1: [222, 110], z2: [222, 270], h1: [348, 110], h2: [348, 270], y: [484, 190], L: [568, 190] };
// [from, to, label, where along the edge the label sits, which steps light it]
const EDGES = [
  ["x1", "z1", "w11", 0.5], ["x2", "z1", "w12", 0.27], ["x1", "z2", "w21", 0.27], ["x2", "z2", "w22", 0.5],
  ["z1", "h1", null, 0.5], ["z2", "h2", null, 0.5], ["h1", "y", "v1", 0.5], ["h2", "y", "v2", 0.5], ["y", "L", null, 0.5],
];

function BackpropDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [x1, setX1] = _useState(0.6);
  const [x2, setX2] = _useState(-0.3);
  const [target, setTarget] = _useState(0.5);
  const [W, setW] = _useState(W0);
  const [updates, setUpdates] = _useState(0);
  const [stepIdx, setStepIdx] = _useState(-1); // -1 = nothing shown yet
  const LAST = STEPS.length - 1;

  const { v, g } = compute(W, x1, x2, target);
  // The same derivative measured the slow way: nudge one weight and run forward again.
  const EPS = 1e-4, nudged = (compute({ ...W, w11: W.w11 + EPS }, x1, x2, target).v.L - v.L) / EPS;

  const fwd = new Set(["x1", "x2"]), bwd = new Set(), wLit = new Set();
  for (let i = 0; i <= stepIdx; i++) { const st = STEPS[i]; (st.phase === "f" ? fwd : bwd).add(st.k); (st.w || []).forEach((k) => wLit.add(k)); }
  if (bwd.size) bwd.add("L");

  function update() {
    const n = {}; for (const k of Object.keys(W)) n[k] = W[k] - LR * g[k];
    setW(n); setUpdates(u => u + 1); setStepIdx(LAST);
  }
  function reset() { setW(W0); setUpdates(0); setStepIdx(-1); }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d"), mono = (px, w) => { ctx.font = (w || 400) + " " + px + "px JetBrains Mono, monospace"; };
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, SIZE, H);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const cur = STEPS[stepIdx], hot = cur ? cur.k : null;

    for (const [a, b, w, at] of EDGES) {
      const [ax, ay] = NODES[a], [bx, by] = NODES[b], len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
      const back = bwd.has(b) && (w ? wLit.has(w) || bwd.has(a) : bwd.has(a)), on = fwd.has(b);
      ctx.strokeStyle = back ? "rgba(192,132,252,0.8)" : on ? "rgba(96,165,250,0.7)" : "rgba(148,163,184,0.25)";
      ctx.lineWidth = on ? 1.8 : 1.2;
      ctx.beginPath(); ctx.moveTo(ax + ux * R, ay + uy * R); ctx.lineTo(bx - ux * R, by - uy * R); ctx.stroke();
      const mx = ax + (bx - ax) * at, my = ay + (by - ay) * at;
      if (!w) { mono(11); ctx.fillStyle = "#94a3b8"; ctx.fillText(b === "L" ? "½(y−t)²" : "tanh", mx, my - (b === "L" ? 60 : 12)); continue; }
      const lit = wLit.has(w), bh = lit ? 32 : 18;
      ctx.fillStyle = "rgba(6,12,28,0.94)"; ctx.strokeStyle = lit ? "rgba(192,132,252,0.55)" : "rgba(148,163,184,0.28)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.rect(mx - 38, my - bh / 2, 76, bh); ctx.fill(); ctx.stroke();
      mono(11); ctx.fillStyle = "#e2e8f0"; ctx.fillText(w + " " + W[w].toFixed(2), mx, my - (lit ? 7 : 0));
      if (lit) { ctx.fillStyle = VIOLET; ctx.fillText("∂ " + f3(g[w]), mx, my + 8); }
    }

    for (const k of Object.keys(NODES)) {
      const [x, y] = NODES[k], isF = fwd.has(k), isB = bwd.has(k);
      ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2);
      ctx.fillStyle = "#0a1330"; ctx.fill();
      ctx.fillStyle = isB ? "rgba(192,132,252,0.22)" : isF ? "rgba(96,165,250,0.2)" : "transparent"; ctx.fill();
      ctx.strokeStyle = hot === k ? "#fbbf24" : isB ? VIOLET : isF ? BLUE : "rgba(148,163,184,0.45)"; ctx.lineWidth = hot === k ? 2.6 : 1.5; ctx.stroke();
      mono(11, 700); ctx.fillStyle = isF ? "#fff" : "#64748b"; ctx.fillText(isF ? f3(v[k]) : "?", x, y);
      mono(12, 700); ctx.fillStyle = "#e2e8f0"; ctx.fillText(k === "L" ? "LOSS" : k, x, y - R - 11);
      if (isB) { mono(11); ctx.fillStyle = VIOLET; ctx.fillText("∂ " + f3(g[k]), x, y + R + 12); }
    }

    // the current line of arithmetic
    ctx.fillStyle = "rgba(13,24,52,0.75)"; ctx.fillRect(12, 340, SIZE - 24, 66);
    ctx.fillStyle = cur ? (cur.phase === "f" ? BLUE : VIOLET) : "#64748b"; ctx.fillRect(12, 340, 3, 66);
    ctx.textAlign = "left"; mono(10); ctx.fillText(cur ? (cur.phase === "f" ? "FORWARD" : "BACKWARD") + " · STEP " + (stepIdx + 1) + " OF " + STEPS.length : "READY", 26, 353);
    mono(13, 700); ctx.fillStyle = "#e2e8f0"; ctx.fillText(cur ? cur.rule : "Press NEXT STEP to walk forward, then back.", 26, 372);
    if (cur) { mono(12); ctx.fillStyle = "#cbd5e1"; ctx.fillText(cur.nums(W, v, g), 26, 392); }
  }

  _useEffect(() => { dprRef.current = window.sizeCanvas(canvasRef.current, SIZE, H); draw(); }, []);
  _useEffect(() => { draw(); /* eslint-disable-next-line */ }, [stepIdx, x1, x2, target, W]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const done = stepIdx === LAST;
  const controls = (
    <ControlGroup>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <DemoButton onClick={() => setStepIdx(i => Math.min(i + 1, LAST))} disabled={done} primary>NEXT STEP</DemoButton>
        <DemoButton onClick={() => setStepIdx(i => Math.max(i - 1, -1))} disabled={stepIdx < 0}>BACK</DemoButton>
        <DemoButton onClick={() => setStepIdx(LAST)} disabled={done}>RUN ALL</DemoButton>
        <DemoButton onClick={reset}>RESET</DemoButton>
      </div>
      <DemoButton onClick={update} full>UPDATE WEIGHTS</DemoButton>
      <Slider label="// X1" min={-1.5} max={1.5} step={0.05} value={x1} onChange={setX1}
        help="The first input. The gradient of w11 is the gradient at z1 times this number, so at zero that weight stops learning." />
      <Slider label="// X2" min={-1.5} max={1.5} step={0.05} value={x2} onChange={setX2}
        help="The second input. It reaches the loss through both hidden units." />
      <Slider label="// TARGET t" min={-1.5} max={1.5} step={0.05} value={target} onChange={setTarget} tone="violet"
        help="The answer the network should give. The backward pass starts from the miss, y − t. Set it equal to y and every gradient is zero." />
      <StatReadout label="LOSS" value={v.L.toFixed(4)} accent="#fbbf24" />
      <StatReadout label="∂L/∂w11 BY BACKPROP" value={f3(g.w11)} accent={VIOLET} />
      <StatReadout label="∂L/∂w11 BY NUDGING" value={f3(nudged)} accent="#34d399" />
      <StatReadout label="WEIGHT UPDATES" value={updates} />
      <Legend items={[
        { color: BLUE, label: "FORWARD VALUE" },
        { color: VIOLET, label: "GRADIENT (∂)" },
        { color: "#fbbf24", label: "THIS STEP" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Backprop is not witchcraft. It is the chain rule run on a computational
        graph.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The <b style={{ color: "#60a5fa" }}>forward</b> pass walks left to right.
          Each node is a small function of the ones to its left, and we just plug
          numbers in.
        </DemoLI>
        <DemoLI>
          The <b style={{ color: "#c084fc" }}>backward</b> pass walks right to left.
          At each node we ask "if I bump this value a little, how much does L
          change?" That is exactly the gradient.
        </DemoLI>
        <DemoLI>
          <b>UPDATE WEIGHTS</b> then moves every weight a little against its
          gradient. That is one training step, and the loss drops.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Follow one path all the way. ∂L/∂y goes back along v1 to give ∂L/∂h1, then
        through the slope of tanh, which is 1 − h1&sup2;, to give ∂L/∂z1, then
        through the multiplication by x1 to give ∂L/∂w11. There is no global
        formula, only one local derivative per edge, multiplied together.
      </DemoP>
      <DemoP>
        The two ∂L/∂w11 readouts are the proof. One comes from backprop. The other
        adds 0.0001 to w11, runs the network again and measures how much the loss
        moved. They agree, but nudging needs an extra forward pass for every weight,
        while backprop gets all nine gradients in one pass back.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Backpropagation is the engine inside every neural network you have ever
        heard of: every CNN, transformer, diffusion model and RL policy. The
        autograd machinery in PyTorch and JAX builds the same graph dynamically at
        each forward pass, records the local derivative at each operation, and
        replays them in reverse to get the gradients. That is it. Once you have
        watched one small network do it by hand, GPT-scale training stops looking magical
        and starts looking like a lot of arithmetic.
      </DemoP>
      <DemoP>
        The reach of the chain rule goes well past gradients. It is why we can
        compose differentiable pieces into end-to-end trainable systems:
      </DemoP>
      <DemoUL>
        <DemoLI>Physics simulators and fluid solvers.</DemoLI>
        <DemoLI>Renderers, and even protein folders.</DemoLI>
        <DemoLI>
          Anywhere you can write a forward function with local derivatives, you get
          a backward function for free.
        </DemoLI>
      </DemoUL>
      <DemoP>
        "Differentiable everything" is one of the defining moves of modern ML, and
        it is all this one trick scaled up.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Backprop Graph"
      subtitle="Walk a tiny network forward, then backward, with every number shown. Then take a training step and watch the loss drop."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/neural-nets/`}
      tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Blue numbers are computed left to right. Violet numbers, marked ∂, are computed right to left: each says how much the loss changes if that value goes up a little. The box at the bottom shows the one line of arithmetic for the current step.",
  tries: [
    { ask: "Backprop says how the loss reacts to w11. Does it agree with simply nudging w11 and measuring?",
      set: {  }, do: ["RUN ALL"], after: 300, check: ["LOSS > 0.1"],
      see: "Yes. The two ∂L/∂w11 readouts agree to about three decimals.",
      why: "They are the same derivative. Nudging needs one extra forward pass per weight. Backprop gets all nine in a single backward pass, which is the only reason large networks can be trained." },
    { ask: "Take five training steps. What happens to the loss?",
      set: {  }, do: ["UPDATE WEIGHTS", 250, "UPDATE WEIGHTS", 250, "UPDATE WEIGHTS", 250, "UPDATE WEIGHTS", 250, "UPDATE WEIGHTS"], after: 300, check: ["LOSS < 0.01", "WEIGHT UPDATES = 5"],
      see: "It falls from 0.14 to nearly zero, and every violet number shrinks with it.",
      why: "Each update moves every weight against its gradient. As the output gets close to the target, y − t gets small, and it is a factor in every gradient." },
    { ask: "Set X1 to 0. Can w11 still learn?",
      set: { "// X1": 0 }, do: ["RUN ALL"], after: 300, check: ["∂L/∂w11 BY BACKPROP = 0.000"],
      see: "No. The gradient of w11 is exactly 0, even though the loss is not.",
      why: "The gradient of a weight is the signal coming back times the input going in. With no input, the weight had no part in the answer, so it gets no blame." },
  ],
  math: [String.raw`\frac{\partial L}{\partial w_{11}}=(y-t)\cdot v_1\cdot(1-h_1^2)\cdot x_1`, "One factor per edge on the path from the loss back to the weight. Multiply them together."],
  trap: "Saying backprop is the learning algorithm. It only computes the gradients. An optimizer such as gradient descent decides what to do with them.",
  say: "Backprop is the chain rule applied from the loss backward, reusing each intermediate result. It gives every gradient for about the cost of one more forward pass. The price is memory, because the forward values have to be kept until the backward pass uses them.",
};

window.mountDemo(<BackpropDemo />);
