// demos/quantization.jsx — post-training weight quantization (fp32 -> int b-bit).
//
// Real symmetric per-tensor quantization: scale = max|w| / (2^(b-1) - 1); each
// weight maps to q = clamp(round(w/scale)) and dequantizes to q*scale, snapping
// to one of ~2^b evenly spaced levels. Fewer bits = smaller model but a coarser
// grid and more error. A few OUTLIERS stretch the scale so the levels spread out
// and the dense bulk of weights all land far from a level — the core problem in
// LLM quantization, which CLIP (clip outliers before scaling) partly fixes.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, Toggle, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, TextField,
} = window;

const W = 720, H = 440, HID = 28, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", BITS = [2, 3, 4, 5, 6, 7, 8];
const face = (x, y) => { const e = Math.min(Math.hypot(x + 0.36, y - 0.36), Math.hypot(x - 0.36, y - 0.36)), m = Math.hypot(x, y - 0.02); return e < 0.19 || (m > 0.42 && m < 0.72 && y < -0.08) ? 1 : 0; }, sigmoid = (v) => 1 / (1 + Math.exp(-v));
// A network that learned to draw a face: two numbers in (the place), one number out (light or dark).
function train(seed) { const r = window.repeatableRandom(seed), n = window.tinyNet([2, HID, HID, 1], r, { leaky: true }); for (let s = 0; s < 2000; s++) { for (let b = 0; b < 32; b++) { const x = [2 * r() - 1, 2 * r() - 1]; n.back([sigmoid(n.run([x[0] * 3, x[1] * 3])[0]) - face(...x)]); } n.step(s < 1500 ? 0.006 : 0.0015, 32); } return n.layers.map((l) => ({ n: l.n, m: l.m, w: Float64Array.from(l.w), b: Float64Array.from(l.b) })); }
function run(L, x, y) { let h = [x * 3, y * 3]; L.forEach((l, k) => { const o = new Array(l.n); for (let i = 0; i < l.n; i++) { let s = l.b[i]; for (let j = 0; j < l.m; j++) s += l.w[i * l.m + j] * h[j]; o[i] = k < 2 ? (s > 0 ? s : 0.1 * s) : s; } h = o; }); return h[0]; }
// Weights into one neuron times 12, weights out of it divided by 12: the network does exactly the same as before.
function makeLoud(L) { const c = L.map((l) => ({ ...l, w: Float64Array.from(l.w), b: Float64Array.from(l.b) })), i = 3; for (let j = 0; j < c[1].m; j++) c[1].w[i * c[1].m + j] *= 12; c[1].b[i] *= 12; for (let o = 0; o < c[2].n; o++) c[2].w[o * c[2].m + i] /= 12; return c; }
// Round every weight to one of 2^bits - 1 levels. The largest weight of the group sets the distance between levels.
function squeeze(L, bits, own) { const top = 2 ** (bits - 1) - 1; return L.map((l) => { const w = new Float64Array(l.w.length), step = new Float64Array(l.n), all = l.w.reduce((a, v) => Math.max(a, Math.abs(v)), 0); for (let i = 0; i < l.n; i++) { let m = all; if (own) { m = 0; for (let j = 0; j < l.m; j++) m = Math.max(m, Math.abs(l.w[i * l.m + j])); } step[i] = m / top || 1; for (let j = 0; j < l.m; j++) w[i * l.m + j] = Math.round(l.w[i * l.m + j] / step[i]) * step[i]; } return { ...l, w, step }; }); }
const EMPTY = (() => { let n = 0; for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) n += face(i / 30 - 0.98, j / 30 - 0.98); return 1 - n / 3600; })();
const SPOTS = Array.from({ length: 900 }, (_, k) => [-1 + ((k % 30) + 0.5) / 15, -1 + (((k / 30) | 0) + 0.5) / 15]), right = (L) => SPOTS.filter(([x, y]) => (run(L, x, y) > 0) === !!face(x, y)).length / SPOTS.length;

function QuantizationDemo() {
  const canvasRef = _useRef(null);
  const [bits, setBits] = _useState(4);
  const [own, setOwn] = _useState(false);
  const [loud, setLoud] = _useState(false);
  const [seed, setSeed] = _useState(3);
  const base = _useMemo(() => train(seed), [seed]), full = _useMemo(() => (loud ? makeLoud(base) : base), [base, loud]), small = _useMemo(() => squeeze(full, bits, own), [full, bits, own]), best = _useMemo(() => right(full), [full]), curve = _useMemo(() => [false, true].map((o) => BITS.map((b) => right(squeeze(full, b, o)))), [full]), now = curve[own ? 1 : 0][bits - 2];
  const big = Array.from(full[1].w), low = Array.from(small[1].w), lim = Math.max(...big.map(Math.abs)), used = new Set(low.map((v, k) => (own ? "" : "") + Math.round(v / small[1].step[(k / full[1].m) | 0]))).size, weights = full.reduce((s, l) => s + l.w.length, 0);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const S = 214, pic = (L, x0, t) => { window.paintRGB(ctx, x0, 20, S, S, (px, py) => { const p = sigmoid(run(L, px / S * 2 - 1, 1 - py / S * 2)); return [11 + 240 * p, 16 + 175 * p, 32 + 4 * p]; }, 4); write(t, x0, 11); }; pic(full, 0, "THE NETWORK WITH 32 BITS PER WEIGHT"); pic(small, 236, `THE SAME WITH ${bits} BITS PER WEIGHT`); write(pct(best) + " of the picture right", 0, 252, "#cbd5e1", "600 11px JetBrains Mono, monospace"); write(pct(now) + " of the picture right", 236, 252, now > best - 0.03 ? GREEN : RED, "600 11px JetBrains Mono, monospace");
    write("RIGHT, FOR EVERY NUMBER OF BITS", 484, 11); const a = window.drawAxes(ctx, [516, 26, W - 8, 208], { x: [2, 8], y: [0.6, 1], xTicks: BITS, yTicks: [0.6, 0.7, 0.8, 0.9, 1], yFmt: pct, xLabel: "bits" }); ctx.strokeStyle = "rgba(148,163,184,0.7)"; ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(516, a.sy(EMPTY)); ctx.lineTo(W - 8, a.sy(EMPTY)); ctx.stroke(); ctx.setLineDash([]); write("dashed: an empty picture", W - 10, a.sy(EMPTY) + 13, undefined, undefined, "right"); curve.forEach((c, o) => { ctx.strokeStyle = o ? GREEN : AMBER; ctx.globalAlpha = !!o === own ? 1 : 0.5; ctx.lineWidth = !!o === own ? 2.8 : 1.8; ctx.beginPath(); c.forEach((v, i) => ctx.lineTo(a.sx(BITS[i]), a.sy(Math.max(0.6, v)))); ctx.stroke(); }); ctx.globalAlpha = 1; ctx.fillStyle = own ? GREEN : AMBER; ctx.beginPath(); ctx.arc(a.sx(bits), a.sy(Math.max(0.6, now)), 5.5, 0, 7); ctx.fill();
    write(`784 WEIGHTS OF THE SECOND LAYER. LINES: THE ${2 ** bits - 1} VALUES THAT ARE ALLOWED${own ? " FOR ONE NEURON" : ""}`, 0, 288); const X = (v) => W / 2 + v / lim * (W / 2 - 6), n = 120, h = new Array(n).fill(0); for (const v of big) h[Math.max(0, Math.min(n - 1, Math.floor((v / lim + 1) / 2 * n)))]++; const m = Math.max(...h); h.forEach((v, i) => { ctx.fillStyle = "rgba(96,165,250,0.75)"; const q = 80 * Math.sqrt(v / m); ctx.fillRect(6 + i * (W - 12) / n, 384 - q, (W - 12) / n - 1, q); }); const st = own ? [...small[1].step].sort((p, q) => p - q)[HID >> 1] : small[1].step[0], top = 2 ** (bits - 1) - 1; ctx.strokeStyle = own ? GREEN : AMBER; ctx.lineWidth = bits > 6 ? 0.7 : 1.4; for (let k = -top; k <= top; k++) { ctx.beginPath(); ctx.moveTo(X(k * st), 296); ctx.lineTo(X(k * st), 392); ctx.stroke(); } write("0", X(0), 408, undefined, undefined, "center"); write((-lim).toFixed(1).replace("-", "−"), 6, 408); write(lim.toFixed(1), W - 6, 408, undefined, undefined, "right"); write(own ? "Each neuron has its own distance between the lines. This one is typical." : "The largest weight decides how far apart the lines are.", 0, 432, "#cbd5e1", "11px JetBrains Mono, monospace");
  });

  const kb = (b) => (weights * b / 8 / 1024).toFixed(1) + " KB", stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// BITS PER WEIGHT" min={2} max={8} step={1} value={bits} onChange={setBits} />
      <SegmentedControl label="// DISTANCE BETWEEN THE LEVELS" value={own ? "own" : "one"} onChange={(v) => setOwn(v === "own")} options={[{ value: "one", label: "One for the layer" }, { value: "own", label: "One per neuron" }]} help="One per neuron costs one extra number for each neuron, which is next to nothing." />
      <Toggle label="// ONE LOUD NEURON" value={loud} onChange={setLoud} tone="violet" />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>TRAIN ANOTHER NETWORK</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="RIGHT WITH FEW BITS" value={Math.round(now * 100) + "%"} accent={now > best - 0.03 ? GREEN : RED} />
        <StatReadout label="RIGHT WITH 32 BITS" value={Math.round(best * 100) + "%"} accent="#94a3b8" />
        <StatReadout label="SIZE OF THE WEIGHTS" value={kb(bits)} accent={BLUE} />
        <StatReadout label="BEFORE" value={kb(32)} accent="#94a3b8" />
      </div>
      <Legend items={[{ color: AMBER, label: "one distance for the layer" }, { color: GREEN, label: "one per neuron" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A weight is usually stored with 16 or 32 bits. <b>Quantization</b> allows only a few
        values, for example 15 with 4 bits, and rounds every weight to the nearest one. The
        model becomes much smaller, and less data has to be moved.
      </DemoP>
      <DemoUL>
        <DemoLI>
          With 8 bits, hardly anything changes. Below about 4 bits, the picture falls apart.
        </DemoLI>
        <DemoLI>
          The <b>largest</b> weight decides how far apart the levels are. A single large one
          makes the grid coarse for all the others.
        </DemoLI>
        <DemoLI>
          So give each neuron <b>its own</b> distance. Then a loud one no longer disturbs the
          rest.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The loud neuron is a trick: its incoming weights are 12 times larger and its outgoing
        ones 12 times smaller. The full network draws exactly the same picture as before. Only
        rounding suffers. Large language models really contain such outliers.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Quantization is the headline model-efficiency technique, and 4-bit weights
        are what make a 70B model run on a single consumer GPU. Post-training
        quantization, shown here, just rounds a trained model. Quantization-aware
        training simulates the rounding during training for better accuracy.
      </DemoP>
      <DemoP>
        The outlier problem you can trigger is exactly what modern LLM methods target:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Per-channel scales, so one bad channel cannot stretch the grid for
          everything else.
        </DemoLI>
        <DemoLI>
          The error-compensated rounding of GPTQ, and the activation-aware scaling
          of AWQ.
        </DemoLI>
        <DemoLI>
          The NF4 format of QLoRA, which pairs with{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/lora/`} style={{ color: "#a855f7" }}>LoRA</a>{" "}
          for cheap fine-tuning.
        </DemoLI>
      </DemoUL>
      <DemoP>
        It sits in the efficiency toolkit beside pruning, which zeroes unimportant
        weights, distillation, which trains a small student from a big teacher, and
        mixed precision. The tradeoff never goes away: bits bought in memory and
        speed are paid for in precision. The art is spending the few you keep where
        the weights actually are.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Quantization"
      subtitle="Store every weight with a few bits and see how long the picture survives."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "A small network has learned to draw a face. Left: with 32 bits per weight. Next to it: the same network with rounded weights. Below: all weights of one layer as a histogram. The lines are the only values that are still allowed.",
  tries: [
    { ask: "How few bits are enough?",
      set: { "// BITS PER WEIGHT": 3 }, do: [], after: 700, check: ["RIGHT WITH FEW BITS < 90"],
      see: "87% right with 3 bits, 93% with 4, 98% with 6 or more. An empty picture would already get 83%.",
      why: "With 3 bits there are only 7 values. Most weights lie near the middle, and many of them become 0." },
    { ask: "What does one very large weight do?",
      set: { "// BITS PER WEIGHT": 4, "// ONE LOUD NEURON": true }, do: [], after: 700, check: ["RIGHT WITH FEW BITS < 75", "RIGHT WITH 32 BITS > 95"],
      see: "63% instead of 93%. With 32 bits, the picture is as good as before.",
      why: "The levels must reach the largest weight. They move so far apart that almost all other weights fall on the same three values." },
    { ask: "How can this be repaired?",
      set: { "// BITS PER WEIGHT": 4, "// ONE LOUD NEURON": true, "// DISTANCE BETWEEN THE LEVELS": "One per neuron" }, do: [], after: 700, check: ["RIGHT WITH FEW BITS > 90"],
      see: "Back to 95%, still with 4 bits.",
      why: "Each neuron has its own distance between the levels. The loud one no longer sets the grid for the others." },
  ],
  math: [String.raw`\hat w = s \cdot \operatorname{round}\!\left(\frac{w}{s}\right), \qquad s = \frac{\max |w|}{2^{b-1} - 1}`, "b is the number of bits, s the distance between two levels. The largest weight of the group sets s, and the error of each weight is at most s/2."],
  trap: "Looking only at the average error of the weights. A few outliers can ruin the output while the average looks fine. Always measure the answers of the finished model.",
  say: "Quantization maps weights to a small integer grid with a scale. Eight bits per weight is usually almost free. At four bits, I use one scale per channel or per small group, because outliers otherwise stretch the grid for everyone. Methods such as GPTQ and AWQ also choose the rounding by looking at real activations.",
};

window.mountDemo(<QuantizationDemo />);
