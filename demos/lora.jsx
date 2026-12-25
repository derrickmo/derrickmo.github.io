// demos/lora.jsx — LoRA / low-rank adaptation. A full fine-tuning update ΔW is
// approximated by a rank-r product B·A. Real truncated SVD (power iteration with
// deflation) shows how few parameters recover most of the update.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const D = 24, W = 720, H = 440;

// The change that full fine-tuning would make to one weight matrix. "Similar" tasks need only a few
// directions, "new" ones many.
function makeTarget(seed, task) {
  const r = window.repeatableRandom(seed), g = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const M = Array.from({ length: D }, () => new Array(D).fill(0)), S = task === "similar" ? [3, 1.9, 1.1] : Array.from({ length: D }, (_, k) => 1.6 * Math.pow(0.93, k));
  for (const s of S) { const u = Array.from({ length: D }, g), v = Array.from({ length: D }, g), nu = Math.hypot(...u), nv = Math.hypot(...v); for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) M[i][j] += s * u[i] / nu * v[j] / nv; }
  for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) M[i][j] += 0.035 * g();
  return M;
}
// singular value decomposition, one direction after the other by power iteration
function svd(M) {
  const R = M.map((r) => r.slice()), out = [], rnd = window.repeatableRandom(5), norm = (x) => Math.hypot(...x) || 1e-12;
  for (let k = 0; k < D; k++) {
    let v = Array.from({ length: D }, () => rnd() - 0.5), u;
    for (let it = 0; it < 90; it++) { u = R.map((row) => row.reduce((s, a, j) => s + a * v[j], 0)); const nu = norm(u); u = u.map((x) => x / nu); v = v.map((_, j) => { let s = 0; for (let i = 0; i < D; i++) s += R[i][j] * u[i]; return s; }); const n = norm(v); v = v.map((x) => x / n); }
    const s = norm(R.map((row) => row.reduce((q, a, j) => q + a * v[j], 0))); out.push({ u, v, s });
    for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) R[i][j] -= s * u[i] * v[j];
  }
  return out;
}

function LoRADemo() {
  const canvasRef = _useRef(null);
  const [seed, setSeed] = _useState(3);
  const [task, setTask] = _useState("similar");
  const [rank, setRank] = _useState(2);
  const { T, parts } = _useMemo(() => { const T = makeTarget(seed, task); return { T, parts: svd(T) }; }, [seed, task]);
  const energy = parts.map((p) => p.s * p.s), all = energy.reduce((a, b) => a + b, 0), got = energy.slice(0, rank).reduce((a, b) => a + b, 0) / all;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    const use = parts.slice(0, rank), A = T.map((r, i) => r.map((_, j) => use.reduce((s, p) => s + p.s * p.u[i] * p.v[j], 0))), mx = Math.max(...T.flat().map(Math.abs));
    const heat = (M, x, y, c, k = 1) => M.forEach((r, i) => r.forEach((v, j) => { const m = Math.min(1, Math.abs(v) * k / mx); ctx.fillStyle = v >= 0 ? `rgba(96,165,250,${0.06 + 0.94 * m})` : `rgba(192,132,252,${0.06 + 0.94 * m})`; ctx.fillRect(x + j * c, y + i * c, c + 0.4, c + 0.4); }));
    const c = 8.4, s = c * D; [["FULL FINE-TUNING: THE CHANGE", T], [`LoRA OF RANK ${rank}: B TIMES A`, A], ["WHAT LoRA MISSES", T.map((r, i) => r.map((v, j) => v - A[i][j]))]].forEach(([t, M], k) => { const x = k * (W - s) / 2; write(t, x, 11); heat(M, x, 20, c); });
    write("≈", s + (W / 2 - s * 1.5) / 2 + 0, 128, "#e2e8f0", "24px JetBrains Mono, monospace", "center");
    // the two thin matrices at the same scale
    const y0 = 272, q = 6, k2 = Math.sqrt(mx) * 2.4; write("WHAT IS TRAINED", 0, 250); heat(use.length ? T.map((_, i) => use.map((p) => Math.sqrt(p.s) * p.u[i])) : [], 0, y0, q, k2 * mx / 3); heat(use.map((p) => p.v.map((v) => Math.sqrt(p.s) * v)), rank * q + 26, y0, q, k2 * mx / 3);
    write("×", rank * q + 13, y0 + 12, "#e2e8f0", "14px JetBrains Mono, monospace", "center"); write(`B: ${D} × ${rank}`, 0, y0 + D * q + 14); write(`A: ${rank} × ${D}`, rank * q + 26, y0 + rank * q + 14);
    // how the change is spread over directions
    const a = window.drawAxes(ctx, [300, 276, W - 4, H - 28], { x: [0, D], y: [0, Math.max(...energy) / all * 1.08], xTicks: [], yTicks: window.niceTicks(0, Math.max(...energy) / all, 3), yFmt: (v) => Math.round(v * 100) + "%" });
    write("SHARE OF THE CHANGE IN EACH DIRECTION. VIOLET ONES ARE KEPT", 270, 250); energy.forEach((e, k) => { const x = a.sx(k) + 2, y = a.sy(e / all); ctx.fillStyle = k < rank ? "#c084fc" : "rgba(148,163,184,0.35)"; ctx.fillRect(x, y, a.sx(1) - a.sx(0) - 4, H - 28 - y); write(k + 1, x + 6.5, H - 14, k < rank ? "#c084fc" : "#64748b", undefined, "center"); });
  }, [T, parts, rank]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// NEW TASK IS" value={task} onChange={setTask} options={[{ value: "similar", label: "Close to the old one" }, { value: "new", label: "Very different" }]}
        help="A related task changes the weights in a few directions. A very different one changes them in many." />
      <Slider label="// RANK" min={1} max={16} value={rank} onChange={setRank} tone="violet" help="Width of the two thin matrices. 8 to 64 is common for real models." />
      <DemoButton onClick={() => setSeed((s) => s + 1)} primary>NEW UPDATE</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="CHANGE CAPTURED" value={Math.round(got * 100) + "%"} accent={got > 0.8 ? "#34d399" : "#f87171"} />
        <StatReadout label="NUMBERS TRAINED" value={2 * D * rank + " of " + D * D} accent="#c084fc" />
        <StatReadout label="SHARE IN A 4096 × 4096 MATRIX" value={(200 * rank / 4096).toFixed(2) + "%"} />
        <StatReadout label="ADAPTER FOR A 7B MODEL" value={Math.round(rank * 2.097) + " MB"} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "positive" }, { color: "#c084fc", label: "negative" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Full fine-tuning changes every number of a weight matrix. <b>LoRA</b> leaves the
        matrix frozen and trains two thin ones beside it, <b>B</b> and <b>A</b>. Their
        product has the same shape as the large matrix and is added to it.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The product of a 24&times;2 and a 2&times;24 matrix can only contain{" "}
          <b>2 independent directions</b>. That is what rank means.
        </DemoLI>
        <DemoLI>
          This works because the change for a related task is often <b>simple</b>, even
          though the model is large.
        </DemoLI>
        <DemoLI>
          A very different task needs many directions. Then a small rank misses a lot, and
          a larger rank or full fine-tuning is the better choice.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The demo shows the best possible approximation of a known change. Real LoRA never
        sees the full change. It trains B and A directly on the task. B starts at zero, so
        the model behaves exactly as before at the first step.
      </DemoP>
      <DemoP>
        The adapter size assumes four attention matrices in each of 32 layers, stored with
        2 bytes per number. The model itself has 14 GB.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        LoRA is the default way to adapt large models on a budget. Instead of
        fine-tuning billions of weights you train two thin matrices per layer, often
        under 1% of the parameters, which means a single GPU instead of a cluster,
        and tiny per-task adapters of a few MB that you can swap or stack at serving
        time rather than storing full model copies. <b>QLoRA</b> pushes it further by
        combining LoRA with a 4-bit quantized base.
      </DemoP>
      <DemoP>
        It works because fine-tuning updates are empirically <i>low-rank</i>.
        Adapting a pretrained model nudges a few directions rather than rewriting
        everything, the same low-rank and SVD intuition behind PCA and matrix
        factorization. That insight has three consequences:
      </DemoP>
      <DemoUL>
        <DemoLI>
          It powers a whole family of parameter-efficient methods: adapters, prefix
          tuning and prompt tuning.
        </DemoLI>
        <DemoLI>
          It makes the ecosystem of community fine-tunes economically possible.
        </DemoLI>
        <DemoLI>
          It makes per-customer customization something you can actually serve, since
          the adapters are small enough to hold many at once.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="LoRA: Low-Rank Adaptation"
      subtitle="Fine-tune a huge matrix by training two thin ones. See when that is enough and when it is not."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/fine-tuning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: the change full fine-tuning would make. Middle: what two thin matrices can reproduce of it. Right: what is missing. The bars show how the change is spread over independent directions.",
  tries: [
    { ask: "The new task is close to the old one. Is rank 3 enough?",
      set: { "// NEW TASK IS": "Close to the old one", "// RANK": 3 }, do: [], after: 300, check: ["CHANGE CAPTURED > 90%"],
      see: "Yes, 96% of the change with a quarter of the numbers.",
      why: "The change consists of three directions plus a little noise, and the noise is not worth learning." },
    { ask: "Keep the rank and switch to a very different task.",
      set: { "// NEW TASK IS": "Very different", "// RANK": 3 }, do: [], after: 300, check: ["CHANGE CAPTURED < 70%"],
      see: "A large part is missing. The bars fall slowly.",
      why: "The change needs many directions, and rank 3 can hold only three. More training does not help here, a higher rank does." },
    { ask: "Raise the rank to 16.",
      set: { "// NEW TASK IS": "Very different", "// RANK": 16 }, do: [], after: 300, check: ["CHANGE CAPTURED > 95%", "NUMBERS TRAINED has 768"],
      see: "Nearly everything is captured, but 768 numbers are more than the 576 of the full matrix.",
      why: "In this tiny matrix that makes no sense. In a real one with 4096 × 4096 entries, rank 16 is still below 1%." },
  ],
  math: [String.raw`W'=W+\tfrac{\alpha}{r}\,BA,\qquad B\in\mathbb R^{d\times r},\;A\in\mathbb R^{r\times d}`, "W stays frozen. Only B and A are trained, 2·d·r numbers instead of d². α scales the change."],
  trap: "Expecting LoRA to teach a model a lot of new knowledge. It is good for style, format and narrow tasks. For facts that change, use retrieval.",
  say: "LoRA freezes the weights and learns a low-rank update next to them. That saves optimizer state and gradient memory, and the adapter is a few megabytes, so I can serve many tasks from one base model. I tune rank, the scaling α and which layers get adapters. QLoRA does the same on a base model quantized to 4 bits.",
};

window.mountDemo(<LoRADemo />);
