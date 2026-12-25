// demos/mixed-precision.jsx — mixed-precision training: fp16/bf16 dynamic range
// and loss scaling.
//
// fp16 stores numbers in a NARROW range (min normal 2^-14 ≈ 6.1e-5, max 65504):
// gradients smaller than the min flush to zero (underflow → lost signal), larger
// than the max become inf (overflow → NaN training). LOSS SCALING multiplies the
// loss (hence every gradient) by S before backprop, shifting the gradient
// histogram up into fp16's window, then unscales before the optimizer step.
// bf16 keeps fp32's exponent range (no scaling needed) but fewer mantissa bits.
// Real format bounds; honest log-scale gradient histogram you shift with S.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", N = 40, STEPS = 2400;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
// Round a number the way a small format does: a fixed count of digits, a smallest step, a largest value.
const squeeze = (v, f) => { if (!v || f.bits > 20) return v; const a = Math.abs(v); if (a > f.top) return v > 0 ? Infinity : -Infinity; const u = 2 ** Math.max(Math.floor(Math.log2(a)) - f.bits + 1, f.low); return Math.round(v / u) * u; };
const FORMATS = { fp32: { label: "32 bits", bits: 24, low: -149, top: 3e38, lo: -45 }, fp16: { label: "16 bits (fp16)", bits: 11, low: -24, top: 65504, lo: -7.2 }, bf16: { label: "16 bits (bf16)", bits: 8, low: -133, top: 3e38, lo: -40 } };
// Forty weights look for their target. Their gradients have very different sizes.
function train(fmt, scale, size, keep) {
  const r = window.repeatableRandom(3), f = FORMATS[fmt], goal = Array.from({ length: N }, () => 0.3 + 1.7 * r()), sens = goal.map(() => 10 ** (0.9 * gauss(r))), w = goal.map(() => 1), hist = [], all = [], S = 2 ** scale; let lost = 0, seen = 0, skipped = 0;
  for (let s = 0; s < STEPS; s++) { let loss = 0, bad = false; const g = w.map((v, i) => { const e = v - goal[i]; loss += e * e / N; const real = 10 ** size * sens[i] * e * (1 + 0.5 * gauss(r)), q = squeeze(real * S, f); if (s < 120) { all.push(Math.log10(Math.abs(real * S) + 1e-30)); seen++; if (!q || !isFinite(q)) lost++; } if (!isFinite(q)) bad = true; return q / S; }); if (s % 20 === 0) hist.push(loss); if (bad) { skipped++; continue; } g.forEach((v, i) => { if (!v) return; const up = 0.0007 * Math.sign(v) * Math.min(1, Math.abs(w[i] - goal[i]) * 40); w[i] = keep ? w[i] - up : squeeze(w[i] - up, f); }); }
  return { hist, all, lost: lost / seen, skipped: skipped / STEPS, end: hist[hist.length - 1] };
}

function MixedPrecisionDemo() {
  const canvasRef = _useRef(null);
  const [fmt, setFmt] = _useState("fp16");
  const [scale, setScale] = _useState(0);
  const [size, setSize] = _useState(-7);
  const [keep, setKeep] = _useState(true);
  const f = FORMATS[fmt], t = _useMemo(() => train(fmt, scale, size, keep), [fmt, scale, size, keep]), ref = _useMemo(() => train("fp32", 0, size, true), [size]), done = 100 * Math.max(0, Math.min(1, 1 - Math.sqrt(t.end / t.hist[0])));

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", fo = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = fo; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    const lo = -14, hi = 7, X = (v) => 8 + (v - lo) / (hi - lo) * (W - 16), y1 = 186, lowEnd = Math.max(lo, f.lo), topEnd = Math.min(hi, Math.log10(f.top)); write(`SIZE OF THE GRADIENTS${scale ? `, ALL MULTIPLIED BY ${(2 ** scale).toLocaleString("en-US")}` : ""}. GREEN: WHAT THIS FORMAT CAN STORE`, 0, 11); ctx.fillStyle = "rgba(248,113,113,0.10)"; ctx.fillRect(8, 22, W - 16, y1 - 22); ctx.fillStyle = "#0b1020"; ctx.fillRect(X(lowEnd), 22, X(topEnd) - X(lowEnd), y1 - 22); ctx.fillStyle = "rgba(52,211,153,0.14)"; ctx.fillRect(X(lowEnd), 22, X(topEnd) - X(lowEnd), y1 - 22);
    const n = 84, h = new Array(n).fill(0); t.all.forEach((v) => { const i = Math.floor((v - lo) / (hi - lo) * n); if (i >= 0 && i < n) h[i]++; }); const m = Math.max(...h, 1); h.forEach((v, i) => { const c = lo + (i + 0.5) / n * (hi - lo), ok = c > f.lo && c < Math.log10(f.top); ctx.fillStyle = ok ? BLUE : RED; ctx.fillRect(8 + i * (W - 16) / n + 0.5, y1 - 140 * v / m, (W - 16) / n - 1, 140 * v / m); }); for (let v = -14; v <= 6; v += 4) { write(v === 2 ? "100" : v === -2 ? "0.01" : v === 6 ? "a million" : "1e" + String(v).replace("-", "−"), v === lo ? 0 : X(v), 200, undefined, undefined, v === lo ? "left" : "center"); } if (lowEnd > lo) write("too small: becomes 0", X(lowEnd) - 6, 34, RED, "10px JetBrains Mono, monospace", "right"); if (topEnd < hi) write("too large", X(topEnd) + 5, 34, RED, "10px JetBrains Mono, monospace");
    write("DISTANCE TO THE GOAL WHILE IT TRAINS", 0, 230); const a = window.drawAxes(ctx, [34, 244, 400, H - 26], { x: [0, STEPS], y: [0, 0.6], xTicks: [0, 800, 1600, 2400], yTicks: [0, 0.3, 0.6], xLabel: "steps" }); [[ref, "rgba(148,163,184,0.8)", 1.6], [t, AMBER, 2.8]].forEach(([q, c, wd]) => { ctx.strokeStyle = c; ctx.lineWidth = wd; ctx.beginPath(); q.hist.forEach((v, i) => ctx.lineTo(a.sx(i * 20), a.sy(Math.min(0.6, Math.sqrt(v))))); ctx.stroke(); }); write("gray: 32 bits", 396, a.sy(0.47), undefined, undefined, "right");
    const wf = keep ? FORMATS.fp32 : f, u = 2 ** (1 - wf.bits), x0 = 440, xs = (v) => x0 + (v - 1 + 0.0012) / 0.0092 * 272; write(`WEIGHTS KEPT WITH ${keep ? 32 : 16} BITS: VALUES NEAR 1.0`, x0, 230); ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, 300); ctx.lineTo(W - 6, 300); ctx.stroke(); if (u < 1e-5) { ctx.fillStyle = "rgba(96,165,250,0.35)"; ctx.fillRect(x0, 288, 272, 24); write("so many that no gap is visible", x0 + 136, 330, undefined, undefined, "center"); } else { for (let k = -8; k < 40; k++) { const v = 1 + k * u * (k < 0 ? 0.5 : 1), x = xs(v); if (x < x0 || x > W - 6) continue; ctx.strokeStyle = BLUE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 288); ctx.lineTo(x, 312); ctx.stroke(); } } write("1.0", xs(1), 282, "#e2e8f0", "600 10px JetBrains Mono, monospace", "center"); const y = 352, st = xs(1.0007) - xs(1); ctx.fillStyle = GREEN; ctx.fillRect(xs(1), y, st, 8); write("one training step: 0.0004", x0, y + 24, GREEN, "10px JetBrains Mono, monospace"); const now = squeeze(1.0004, wf); write(`1.0 + 0.0004 = ${now === 1 ? "1.0" : "1.0004"}`, x0, y + 46, now === 1 ? RED : "#e2e8f0", "600 13px JetBrains Mono, monospace"); if (now === 1) write("the step is lost", x0 + 168, y + 46, RED, "11px JetBrains Mono, monospace");
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// FORMAT" value={fmt} onChange={setFmt} options={Object.entries(FORMATS).map(([value, o]) => ({ value, label: o.label }))} help="fp16 has more digits, bf16 a much larger range." />
      <Slider label="// SIZE OF THE GRADIENTS" min={-9} max={-2} step={1} value={size} onChange={setSize} help="The typical size as a power of ten. −7 means 0.0000001. Deep networks often have very small ones." />
      <Slider label="// MULTIPLY THE LOSS BY 2 TO THE" min={0} max={30} step={2} value={scale} onChange={setScale} tone="violet" help="All gradients grow by the same factor. Before the step, it is divided out again." />
      <Toggle label="// KEEP THE WEIGHTS WITH 32 BITS" value={keep} onChange={setKeep} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="GRADIENTS LOST" value={Math.round(t.lost * 100) + "%"} accent={t.lost > 0.02 ? RED : GREEN} />
        <StatReadout label="STEPS SKIPPED" value={Math.round(t.skipped * 100) + "%"} accent={t.skipped > 0.02 ? RED : GREEN} />
        <StatReadout label="WAY TO THE GOAL" value={Math.round(done) + "%"} accent={done > 95 ? GREEN : AMBER} />
        <StatReadout label="MEMORY PER NUMBER" value={fmt === "fp32" ? "4 bytes" : "2 bytes"} accent={BLUE} />
      </div>
      <Legend items={[{ color: BLUE, label: "can be stored" }, { color: RED, label: "lost" }, { color: AMBER, label: "this training" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        With 16 instead of 32 bits per number, training needs half the memory and runs much
        faster. But a short number can do less. There are two separate problems: the{" "}
        <b>range</b> and the <b>number of digits</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>fp16</b> cannot store numbers below about 0.00000006. Small gradients become 0, and
          these weights stop learning.
        </DemoLI>
        <DemoLI>
          <b>Loss scaling</b> multiplies everything by a large number first and divides at the
          end. If a number gets too large, the step is skipped and the factor is lowered.
        </DemoLI>
        <DemoLI>
          <b>bf16</b> has the range of 32 bits, but only two to three digits. It needs no
          scaling.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Both formats have large gaps near 1.0. A tiny step falls into the gap and is lost. So
        the weights themselves are kept with 32 bits, and only the calculation runs with 16.
        That is why it is called <b>mixed</b> precision.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Mixed precision (Micikevicius et al., 2018) is standard for training large
        models, and it is three rules:
      </DemoP>
      <DemoUL>
        <DemoLI>Keep a master copy of the weights in fp32.</DemoLI>
        <DemoLI>Run the forward and backward passes in 16-bit for speed and memory.</DemoLI>
        <DemoLI>
          Use loss scaling, often dynamic, backing off on overflow and ramping up
          otherwise, to keep fp16 gradients in range.
        </DemoLI>
      </DemoUL>
      <DemoP>
        It is the numeric-format sibling of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/quantization/`} style={{ color: "#a855f7" }}>quantization</a>.
        Both spend precision for speed and memory, and both live or die on dynamic
        range against the actual magnitudes of the values.
      </DemoP>
      <DemoP>
        bf16 won the training format war precisely because its fp32-matching
        exponent range removes the underflow and overflow headache, so no loss
        scaling, and training tolerates its coarser mantissa better than inference
        tolerates a tiny range. That is why bf16 dominates pretraining while fp16
        and int8 show up more in inference. The frontier pushes further: fp8
        (E4M3/E5M2) and microscaling formats apply the same range-against-precision
        tradeoff at ever lower bit-widths.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Mixed Precision"
      subtitle="Train with 16-bit numbers without losing the small gradients."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the sizes of all gradients. The green area is what the chosen format can store. Red bars are lost. Left: how far the weights still are from their goal. Right: the possible values near 1.0.",
  tries: [
    { ask: "What happens to very small gradients?",
      set: { "// FORMAT": "16 bits (fp16)", "// SIZE OF THE GRADIENTS": -7, "// MULTIPLY THE LOSS BY 2 TO THE": 0 }, do: [], after: 700, check: ["GRADIENTS LOST > 30", "WAY TO THE GOAL < 80"],
      see: "Half of them become 0, and the training stops halfway.",
      why: "The smallest number in fp16 is about 0.00000006. Everything below half of it is rounded to 0, and a weight with gradient 0 stands still." },
    { ask: "Does multiplying help?",
      set: { "// FORMAT": "16 bits (fp16)", "// SIZE OF THE GRADIENTS": -7, "// MULTIPLY THE LOSS BY 2 TO THE": 14 }, do: [], after: 700, check: ["GRADIENTS LOST < 2", "WAY TO THE GOAL > 95"],
      see: "The whole histogram moves into the green area. The curve is the same as with 32 bits.",
      why: "If the loss is multiplied by 16,384, so are all gradients. Before the step the factor is divided out, with 32 bits." },
    { ask: "Why keep the weights with 32 bits?",
      set: { "// FORMAT": "16 bits (bf16)", "// SIZE OF THE GRADIENTS": -7, "// KEEP THE WEIGHTS WITH 32 BITS": false }, do: [], after: 700, check: ["GRADIENTS LOST < 2", "WAY TO THE GOAL < 20"],
      see: "No gradient is lost, yet nothing is learned at all.",
      why: "Next to 1.0, the next bf16 number is 1.0078. A step of less than half of that gap is rounded away, thousands of times in a row." },
  ],
  math: [String.raw`g = \frac{1}{S}\,\nabla_w (S \cdot L), \qquad w_{32} \leftarrow w_{32} - \eta\, g`, "S is the loss scale. The product S·L keeps small gradients inside the range of the format. The weights are updated in 32 bits and copied to 16 bits for the next calculation."],
  trap: "Forgetting to divide the scale out again before clipping gradients. Then the clipping limit is compared with numbers that are thousands of times too large.",
  say: "Mixed precision computes the forward and backward pass in 16 bits and keeps a 32-bit master copy of the weights. fp16 needs dynamic loss scaling because its range is small. bf16 has the range of fp32, so no scaling is needed, at the price of fewer digits. On current hardware I use bf16.",
};

window.mountDemo(<MixedPrecisionDemo />);
