// demos/scaling-laws.jsx — neural scaling laws (Chinchilla parametric form).
// Left: for a fixed compute budget, loss vs model size with the compute-optimal
// point. Right: the loss-vs-compute frontier as the iconic log-log straight line.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, DemoButton,
} = window;

const W = 720, H = 400;
// L(N,D) = E + A/N^a + B/D^b, the parametric form of Hoffmann et al. 2022 (Chinchilla).
// These are the constants from the replication by Besiroglu et al. 2024 (arXiv 2404.10102),
// not the ones printed in the original paper. The printed fit does not reproduce the
// paper's own rule of about 20 tokens per parameter.
const E = 1.8172, A = 482.01, B = 2085.43, a = 0.3478, b = 0.3658;
const lossND = (N, Dt) => E + A / Math.pow(N, a) + B / Math.pow(Dt, b);

function optimalFor(C) {
  // Substitute D = C / 6N into L and set dL/dN = 0. Closed form, so no grid to fall off.
  const N = Math.pow((a * A) / (b * B), 1 / (a + b)) * Math.pow(C / 6, b / (a + b));
  const Dt = C / (6 * N);
  return { L: lossND(N, Dt), N, D: Dt };
}
const short = (n) => { const [d, u] = n >= 1e12 ? [1e12, "T"] : n >= 1e9 ? [1e9, "B"] : n >= 1e6 ? [1e6, "M"] : [1e3, "K"], v = n / d; return (v < 9.95 ? v.toFixed(1) : Math.round(v)) + u; };
// published sizes: parameters and training tokens
const KNOWN = [["GPT-3", 1.75e11, 3e11], ["Gopher", 2.8e11, 3e11], ["Chinchilla", 7e10, 1.4e12], ["Llama 3 8B", 8e9, 1.5e13]];

function ScalingLawsDemo() {
  const canvasRef = _useRef(null);
  const [logC, setLogC] = _useState(23.5);
  const [logN, setLogN] = _useState(11.2);
  const C = 10 ** logC, N = 10 ** logN, Dt = C / (6 * N), opt = optimalFor(C), L = lossND(N, Dt), ratio = Dt / N;
  // compute that a well-balanced model would need for the same loss
  const need = Math.pow((opt.L - E) / (L - E), (a + b) / (a * b));

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    const line = (pts, c, w = 2) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.stroke(); }, dot = (x, y, r, c, ring) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); if (ring) { ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 1.5; ctx.stroke(); } };
    const big = (v) => short(10 ** v), T = [8, 9, 10, 11, 12];
    // one budget, all model sizes
    const lo = Math.floor(opt.L * 50 - 1) / 50, hi = Math.max(opt.L + 0.16, Math.min(L * 1.02, opt.L + 0.6)), p = window.drawAxes(ctx, [40, 34, 320, H - 34], { x: [8, 12.5], y: [lo, hi], xTicks: T, xFmt: big, yTicks: window.niceTicks(lo, hi, 5), yFmt: (v) => v.toFixed(2), xLabel: "parameters" });
    write("LOSS OF ALL MODELS WITH THIS BUDGET", 0, 11);
    ctx.save(); ctx.beginPath(); ctx.rect(40, 30, 284, H - 64); ctx.clip(); const cv = []; for (let x = 8; x <= 12.5; x += 0.03) cv.push([p.sx(x), p.sy(lossND(10 ** x, C / (6 * 10 ** x)))]); line(cv, "#60a5fa", 2.6); ctx.restore();
    dot(p.sx(Math.log10(opt.N)), p.sy(opt.L), 5, "#34d399", true); write("best: " + short(opt.N), p.sx(Math.log10(opt.N)), p.sy(opt.L) + 17, "#34d399", undefined, "center"); const yy = Math.max(40, p.sy(L)); dot(p.sx(logN), yy, 6, "#fbbf24", true); write("yours", p.sx(logN) - 10, yy - 9, "#fbbf24", "600 11px JetBrains Mono, monospace", "right");
    // the plane of models and data
    const q = window.drawAxes(ctx, [404, 34, W - 8, H - 34], { x: [8, 12.5], y: [9, 14], xTicks: T, xFmt: big, yTicks: [9, 10, 11, 12, 13, 14], yFmt: big, xLabel: "parameters" }); write("TRAINING TOKENS AND PARAMETERS OF REAL MODELS", 372, 26 - 15);
    ctx.save(); ctx.beginPath(); ctx.rect(404, 34, W - 412, H - 68); ctx.clip();
    line([[q.sx(8), q.sy(Math.log10(C / 6) - 8)], [q.sx(12.5), q.sy(Math.log10(C / 6) - 12.5)]], "#60a5fa", 2.2); const best = []; for (let c = 17; c <= 28; c += 0.5) { const o = optimalFor(10 ** c); best.push([q.sx(Math.log10(o.N)), q.sy(Math.log10(o.D))]); } ctx.setLineDash([6, 4]); line(best, "#34d399", 2); ctx.setLineDash([]); ctx.restore();
    write("best balance", q.sx(8.95), q.sy(10.05), "#34d399"); write("same budget", q.sx(8.1), Math.max(46, q.sy(Math.log10(C / 6) - 8.1) - 8), "#93c5fd");
    KNOWN.forEach(([n, x, y], i) => { const X = q.sx(Math.log10(x)), Y = q.sy(Math.log10(y)); dot(X, Y, 4, "#e2e8f0"); write(n, X, Y + (i === 1 ? 26 : i === 0 ? 15 : -8), "#cbd5e1", "10px JetBrains Mono, monospace", "center"); }); const Y = q.sy(Math.log10(Dt)); if (Y > 30 && Y < H - 30) dot(q.sx(logN), Y, 6, "#fbbf24", true);
  }, [logC, logN]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// COMPUTE, POWER OF TEN" min={20} max={26} step={0.1} value={logC} onChange={setLogC} tone="violet"
        help="Operations spent on training. 23.5 means 3 × 10²³, about what GPT-3 used." />
      <Slider label="// PARAMETERS, POWER OF TEN" min={8} max={12.5} step={0.1} value={logN} onChange={setLogN}
        help="Size of your model. 9 means one billion, 11.2 is about the size of GPT-3." />
      <DemoButton onClick={() => setLogN(Math.max(8, Math.min(12.5, Math.round(Math.log10(opt.N) * 10) / 10)))} primary>USE THE BEST SIZE</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="YOUR MODEL" value={short(N) + " parameters"} accent="#fbbf24" />
        <StatReadout label="TOKENS YOU CAN AFFORD" value={short(Dt)} />
        <StatReadout label="TOKENS PER PARAMETER" value={ratio < 9.95 ? ratio.toFixed(1) : Math.round(ratio).toLocaleString()} accent={ratio > 8 && ratio < 60 ? "#34d399" : "#f87171"} />
        <StatReadout label="LOSS" value={L.toFixed(3)} accent="#fbbf24" />
        <StatReadout label="BEST POSSIBLE LOSS" value={opt.L.toFixed(3)} accent="#34d399" />
        <StatReadout label="COMPUTE WASTED" value={Math.round((1 - need) * 100) + "%"} accent={need > 0.95 ? "#34d399" : "#f87171"} />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "this budget" }, { color: "#34d399", label: "best balance" }, { color: "#fbbf24", label: "your model" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Before a large model is trained, small ones are trained to predict how it will turn
        out. The loss falls very regularly when the model, the data, or the compute grow.
        These curves are the <b>scaling laws</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Training costs about <b>6 &times; parameters &times; tokens</b> operations. With a
          fixed budget, a larger model has to make do with less text.
        </DemoLI>
        <DemoLI>
          There is a best point in between, at about <b>20 tokens per parameter</b>. That was
          the result of the Chinchilla study in 2022.
        </DemoLI>
        <DemoLI>
          Everybody can now see that earlier models such as GPT-3 were <b>too large</b> for
          the amount of text they saw.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Llama 3 8B lies far on the other side: nearly 2,000 tokens per parameter. This is
        done on purpose. The best balance counts only the cost of training. A small model
        that was trained for too long is cheaper every time somebody uses it.
      </DemoP>
      <DemoP>
        The curve uses the constants of a 2024 replication, because those printed in the
        original paper do not reproduce the paper's own rule. Other data and other
        architectures have other constants.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Scaling laws turned model training from guesswork into budgeting. Because
        loss falls as a predictable power law in parameters, data and compute, labs
        can forecast the performance of a large model from small-scale runs and
        decide how to spend a GPU budget <i>before</i> committing it. This is the
        planning tool behind essentially every frontier model.
      </DemoP>
      <DemoP>
        The Chinchilla result you can rediscover here, that roughly{" "}
        <b>20 tokens per parameter</b> is compute-optimal, reshaped the field. It
        showed earlier giants like GPT-3 were oversized for their data, and it is why
        recent models train on far more tokens relative to their size. The same
        curves frame today's live debates:
      </DemoP>
      <DemoUL>
        <DemoLI>Running out of high-quality data.</DemoLI>
        <DemoLI>The training-against-inference compute tradeoff.</DemoLI>
        <DemoLI>Where emergent capabilities show up on the curve.</DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Neural Scaling Laws"
      subtitle="You have a budget. Large model or more data? The curve tells you before you spend the money."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/llm-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: the predicted loss of all models that cost the same to train. Right: models as points, parameters across and training tokens up. The blue line is your budget and the green one the best balance.",
  tries: [
    { ask: "A model of the size of GPT-3 with its budget. How far from the best?",
      set: { "// COMPUTE, POWER OF TEN": 23.5, "// PARAMETERS, POWER OF TEN": 11.2 }, do: [], after: 300, check: ["TOKENS PER PARAMETER < 5", "COMPUTE WASTED > 25%"],
      see: "Only 2 tokens per parameter. The same loss is possible with two thirds of the compute.",
      why: "The model is too large for the text it can afford to read. In 2020 this was not known yet." },
    { ask: "Let the formula choose the size.",
      set: { "// COMPUTE, POWER OF TEN": 23.5 }, do: ["USE THE BEST SIZE"], after: 300, check: ["COMPUTE WASTED < 3%", "TOKENS PER PARAMETER > 15"],
      see: "About 50 billion parameters and 21 tokens for each.",
      why: "Parameters and tokens reduce the loss at nearly the same rate, so both should grow together." },
    { ask: "A model like Llama 3 8B: small, with 15 trillion tokens.",
      set: { "// COMPUTE, POWER OF TEN": 23.9, "// PARAMETERS, POWER OF TEN": 9.9 }, do: [], after: 300, check: ["TOKENS PER PARAMETER > 1000"],
      see: "2,000 tokens per parameter. By this measure most of the compute is wasted.",
      why: "The measure ignores usage. A small model is cheaper for every answer, and with millions of users that outweighs the training." },
  ],
  math: [String.raw`L(N,D)=E+\frac{A}{N^{a}}+\frac{B}{D^{b}},\qquad C\approx 6ND`, "Loss from parameters N and tokens D. E is what remains even with an endless model. C is the compute."],
  trap: "Treating 20 tokens per parameter as a law of nature. It is the cheapest way to train, not the cheapest way to run a service.",
  say: "Loss follows power laws in parameters, data and compute, so I fit small runs and extrapolate. For a fixed training budget the optimum is around 20 tokens per parameter. In practice I overtrain a smaller model, because inference cost dominates. The fit holds only for the same data, architecture and tokenizer.",
};

window.mountDemo(<ScalingLawsDemo />);
