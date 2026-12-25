// demos/gradient-accumulation.jsx — the trick that buys a large batch on a small GPU, and
// the two conditions it quietly depends on.
//
// Benched headlessly first against the full-batch gradient as ground truth (B=64, D=6):
//   · per-example MEAN loss, equal microbatches, accumulate and divide by M:
//       rel err 1.6e-16 / 1.4e-16 / 5.8e-17 at M = 2 / 4 / 8 — exact to float
//   · same loss, UNEVEN microbatches [40,16,8], still divided by M: rel err 1.3e-1.
//       Weighting each microbatch by its own size instead: 2.2e-16. The bug is the
//       averaging, not the accumulation.
//   · InfoNCE, whose negatives come from inside the batch: rel err 3.1e-1 / 5.8e-1 / 7.4e-1
//       at M = 2 / 4 / 8 with cosine 0.996 / 0.983 / 0.981 and NORM RATIO 0.70 / 0.43 / 0.27 —
//       the DIRECTION mostly survives, the magnitude does not, and both degrade as the
//       microbatch shrinks. (The uneven-split error is 15% at M=4 with this demo's split,
//       against 13% on the bench's [40,16,8]; the split shape sets the size of the bug.)
// Gradients for the contrastive loss are central finite differences (h=1e-5), which is the
// impartial grader here: no hand-derived backward pass to get wrong.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, SegmentedControl, Toggle, DemoButton, Legend, ControlGroup,
} = window;

const W = 720, H = 400;
const B = 64, D = 6;

const mulberry32 = (a) => () => {
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const mkN = (r) => () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// one fixed dataset and one fixed parameter vector, so every comparison is like for like
const RNG = mulberry32(99), NRM = mkN(RNG);
const W0 = Array.from({ length: D }, () => NRM() * 0.5);
const XS = Array.from({ length: B }, () => Array.from({ length: D }, () => NRM()));
const YS = XS.map((x) => x.reduce((s, v, i) => s + v * (i + 1) * 0.3, 0) + 0.2 * NRM());

const splitSizes = (M, even) => {
  if (even) return Array.from({ length: M }, () => B / M);
  if (M === 1) return [B];
  // deliberately lopsided but still summing to B, the shape a real remainder batch has
  const wts = Array.from({ length: M }, (_, i) => M - i);
  const tot = wts.reduce((a, b) => a + b, 0);
  const out = wts.map((w) => Math.max(1, Math.round(B * w / tot)));
  out[M - 1] += B - out.reduce((a, b) => a + b, 0);
  return out;
};

function mseGrad(rows, w) {
  const g = new Array(D).fill(0);
  for (const i of rows) {
    const p = XS[i].reduce((s, v, k) => s + v * w[k], 0);
    const e = p - YS[i];
    for (let k = 0; k < D; k++) g[k] += 2 * e * XS[i][k];
  }
  return g.map((v) => v / rows.length);
}

function infoNCE(rows, w, tau = 0.1) {
  const n = rows.length; let L = 0;
  const z = rows.map((i) => { const v = XS[i].map((x, k) => x * w[k]); const nn = Math.hypot(...v) || 1; return v.map((x) => x / nn); });
  for (let a = 0; a < n; a++) {
    const sims = z.map((zb) => z[a].reduce((s, v, k) => s + v * zb[k], 0) / tau);
    const mx = Math.max(...sims), den = sims.reduce((s, v) => s + Math.exp(v - mx), 0);
    L += -(sims[a] - mx - Math.log(den));
  }
  return L / n;
}
const numGrad = (rows, w) => {
  const g = [], h = 1e-5, ww = [...w];
  for (let k = 0; k < D; k++) {
    const o = ww[k];
    ww[k] = o + h; const a = infoNCE(rows, ww);
    ww[k] = o - h; const b = infoNCE(rows, ww);
    ww[k] = o; g.push((a - b) / (2 * h));
  }
  return g;
};

function AccumDemo() {
  const cvRef = _useRef(null);
  const [M, setM] = _useState(4);
  const [loss, setLoss] = _useState("mean");
  const [split, setSplit] = _useState("equal");
  const [how, setHow] = _useState("divM");

  const r = _useMemo(() => {
    const sizes = splitSizes(M, split === "equal"), all = Array.from({ length: B }, (_, i) => i);
    const grad = loss === "mean" ? (rows) => mseGrad(rows, W0) : (rows) => numGrad(rows, W0);
    const full = grad(all), acc = new Array(D).fill(0); let off = 0;
    for (const s of sizes) { const g = grad(all.slice(off, off + s)), wgt = how === "divM" ? 1 / M : how === "size" ? s / B : 1; off += s; for (let k = 0; k < D; k++) acc[k] += g[k] * wgt; }
    let n2 = 0, d2 = 0, dot = 0, na = 0;
    for (let k = 0; k < D; k++) { n2 += (acc[k] - full[k]) ** 2; d2 += full[k] ** 2; dot += acc[k] * full[k]; na += acc[k] ** 2; }
    const err = Math.sqrt(n2 / (d2 || 1));
    return { sizes, full, acc, err, angle: Math.acos(Math.min(1, dot / (Math.sqrt(na * d2) || 1))), length: Math.sqrt(na / (d2 || 1)), same: err < 1e-6 };
  }, [M, loss, split, how]);
  const { sizes, full, acc, err, angle, length, same } = r, col = same ? "#34d399" : "#f87171";

  _useEffect(() => {
    const ctx = window.fitCanvas(cvRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    // the gradient, number by number
    const w = 430, y0 = 26, h = 190, mid = y0 + h * 0.4, mx = Math.max(...full.map(Math.abs), ...acc.map(Math.abs), 1e-9), bw = w / D;
    write("THE GRADIENT OF SIX WEIGHTS: ONE BIG BATCH, AND THE SUM OF THE SMALL ONES", 0, 10);
    ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
    for (let k = 0; k < D; k++) { [[full, "#60a5fa"], [acc, col]].forEach(([g, c], i) => { const v = g[k] / mx * (g[k] > 0 ? mid - y0 : h - mid + y0); ctx.fillStyle = c; ctx.globalAlpha = 0.85; ctx.fillRect(k * bw + 10 + i * 25, mid - Math.max(0, v), 22, Math.max(1.5, Math.abs(v))); ctx.globalAlpha = 1; }); write("weight " + (k + 1), k * bw + 34, y0 + h + 14, "#94a3b8", undefined, "center"); }
    // the step the optimizer takes
    const ox = 500, oy = 190, R = 170 / Math.max(1, length), arrow = (len, a, c, lw) => { const x = ox + Math.cos(a) * len * R, y = oy - Math.sin(a) * len * R; ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x, y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 6 * Math.cos(a), y - 6 * Math.sin(a)); ctx.lineTo(x - 8 * Math.cos(a - 0.5), y + 8 * Math.sin(a - 0.5)); ctx.lineTo(x - 8 * Math.cos(a + 0.5), y + 8 * Math.sin(a + 0.5)); ctx.fill(); };
    write("THE STEP THAT FOLLOWS FROM IT", ox - 12, 10); arrow(1, 0, "#60a5fa", 6); arrow(length, angle, col, 2.6);
    write(`${length.toFixed(2)} times as long, ${(angle * 180 / Math.PI).toFixed(1)}° off`, ox - 12, oy + 40, col, "600 12px JetBrains Mono, monospace");
    // batches and memory
    const y1 = 268, bh = 30; let cx = 0; write(`64 EXAMPLES IN ${M} ${M > 1 ? "PASSES" : "PASS"}. EACH PASS CALCULATES A MEAN OVER ITS OWN EXAMPLES`, 0, y1 - 10);
    sizes.forEach((s, i) => { const q = s / B * W; ctx.fillStyle = i % 2 ? "rgba(192,132,252,0.35)" : "rgba(192,132,252,0.6)"; ctx.fillRect(cx, y1, q - 2, bh); if (q > 18) write(s, cx + q / 2 - 1, y1 + 19, "#fff", "11px JetBrains Mono, monospace", "center"); cx += q; });
    const y2 = 344, top = Math.max(...sizes) / B; write("MEMORY FOR ACTIVATIONS, SET BY THE LARGEST PASS", 0, y2 - 10); ctx.fillStyle = "rgba(148,163,184,0.15)"; ctx.fillRect(0, y2, W, 22); ctx.fillStyle = "#fbbf24"; ctx.fillRect(0, y2, top * W, 22); write(Math.round(top * 100) + "% of the full batch", top > 0.7 ? 8 : top * W + 8, y2 + 15, top > 0.7 ? "#0a1022" : "#fbbf24", "600 11px JetBrains Mono, monospace");
  }, [r]);

  const stage = <canvas ref={cvRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// SMALL BATCHES PER STEP" value={M} onChange={setM} options={[1, 2, 4, 8, 16].map((v) => ({ value: v, label: String(v) }))}
        help="Into how many passes the 64 examples are divided before the weights are updated once." />
      <SegmentedControl label="// SPLIT" value={split} onChange={setSplit} options={[{ value: "equal", label: "Equal" }, { value: "uneven", label: "Uneven" }]}
        help="Uneven parts are common in practice: the last batch of an epoch, or texts with different numbers of tokens." />
      <SegmentedControl label="// COMBINE BY" value={how} onChange={setHow} tone="violet" options={[{ value: "divM", label: "Plain average" }, { value: "size", label: "Weighted by size" }, { value: "sum", label: "Just adding" }]}
        help="How the gradients of the small batches are put together." />
      <SegmentedControl label="// LOSS" value={loss} onChange={setLoss} tone="violet" options={[{ value: "mean", label: "Mean over examples" }, { value: "nce", label: "Contrastive" }]}
        help="A contrastive loss compares each example with all others in its batch. A normal loss looks at each one alone." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="SAME AS THE BIG BATCH" value={same ? "yes" : "no"} accent={col} />
        <StatReadout label="ERROR" value={(same ? 0 : err * 100).toFixed(same ? 0 : 1) + "%"} accent={col} />
        <StatReadout label="STEP LENGTH" value={length.toFixed(2) + "×"} accent="#c084fc" />
        <StatReadout label="DIRECTION OFF BY" value={(angle * 180 / Math.PI).toFixed(1) + "°"} accent="#c084fc" />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "one big batch" }, { color: col, label: "accumulated" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A batch that does not fit into memory can be processed in parts. Run a forward and
        a backward pass for each part, add up the gradients, and update the weights once.
        Memory is set by the largest part, while the optimizer sees the whole batch.
      </DemoP>
      <DemoUL>
        <DemoLI>
          With a normal loss and equal parts the result is <b>exactly the same</b>. The mean
          of equal group means is the overall mean.
        </DemoLI>
        <DemoLI>
          With uneven parts, a plain average counts the examples of a small part too much.
          <b> Weight by size</b> and it is exact again.
        </DemoLI>
        <DemoLI>
          A <b>contrastive</b> loss compares the examples of a batch with each other. Small
          parts have fewer rivals, so accumulation cannot reproduce the big batch.
        </DemoLI>
      </DemoUL>
      <DemoP>
        None of these mistakes gives an error message. The training runs and is only
        slightly worse. A quick test helps: calculate one step with and one without
        accumulation on a small model, and compare the gradients.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The same decomposability question decides several other things at once. BatchNorm computes
        statistics over whatever is in front of it, so accumulation silently changes them the way it changes the negatives of InfoNCE, which is part of why
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/batch-norm/`}>normalization choice</a>{" "}
        and distributed training are entangled, and why LayerNorm is the default in transformers.
        Losses with a per-example reduction, such as cross-entropy, MSE and most of what a language model
        trains on, are safe.
      </DemoP>
      <DemoP>
        Accumulation trades wall-clock for memory: M passes per update means M times the compute per
        step, with no reduction in FLOPs. It sits beside
        {" "}<a href={`${window.__DM_BASE || "../../"}learn/training-systems/gradient-checkpointing/`}>activation checkpointing</a>{" "}
        and {" "}<a href={`${window.__DM_BASE || "../../"}visualize/mixed-precision/`}>mixed precision</a>{" "}
        as one of three ways to buy memory, and the three compose, which also means their interactions are where the surprises live.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Gradient Accumulation"
      subtitle="A big batch on a small GPU. Exact in one case, quietly wrong in three others."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/gradient-accumulation/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Blue is the gradient of one batch with 64 examples. The other color is what you get from several small batches. The arrows on the right show the step that follows from each.",
  tries: [
    { ask: "Divide the batch into four equal parts. Is the result the same?",
      set: { "// SMALL BATCHES PER STEP": "4", "// SPLIT": "Equal", "// COMBINE BY": "Plain average", "// LOSS": "Mean over examples" }, do: [], after: 300, check: ["SAME AS THE BIG BATCH = yes"],
      see: "Exactly the same, with a quarter of the memory.",
      why: "The mean of four equal group means is the overall mean. You pay with time: four passes instead of one." },
    { ask: "Make the parts uneven.",
      set: { "// SMALL BATCHES PER STEP": "4", "// SPLIT": "Uneven", "// COMBINE BY": "Plain average", "// LOSS": "Mean over examples" }, do: [], after: 300, check: ["SAME AS THE BIG BATCH = no", "ERROR > 10%"],
      see: "15% error and a different direction. There is no warning.",
      why: "The 6 examples of the last part count as much as the 26 of the first. Choose Weighted by size and the error is gone." },
    { ask: "Use a contrastive loss and 8 parts.",
      set: { "// SMALL BATCHES PER STEP": "8", "// SPLIT": "Equal", "// COMBINE BY": "Plain average", "// LOSS": "Contrastive" }, do: [], after: 600, check: ["STEP LENGTH < 0.5"],
      see: "The direction is roughly right, but the step is only a quarter as long.",
      why: "Each example is compared with the 7 others in its part instead of 63. The task became easier, so the gradient is smaller. No weighting can repair this." },
  ],
  math: [String.raw`\nabla L=\sum_{m}\frac{n_m}{B}\,\nabla L_m`, "Weight the gradient of part m by its share of the examples. With equal parts the weight is 1/M."],
  trap: "Batch normalization calculates its statistics per small batch, so accumulation does not reproduce a big batch there either. Use layer or group normalization.",
  say: "Accumulation gives the gradient of a large batch with the memory of a small one, at the cost of more passes. It is exact if the loss is a mean over independent examples and the parts are weighted correctly, for language models by number of tokens. It is not exact with batch norm or in-batch negatives. Clip the gradient after accumulating, not in between.",
};

window.mountDemo(<AccumDemo />);
