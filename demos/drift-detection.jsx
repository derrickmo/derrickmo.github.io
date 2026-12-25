// demos/drift-detection.jsx — data drift monitoring (covariate shift + PSI alarm).
//
// A model is trained on a reference distribution, then deployed on a live stream
// whose feature distribution slowly drifts (the mean shifts). A monitor compares
// a sliding window of recent data against the fixed reference with the Population
// Stability Index, PSI = Σ_bins (cur − ref)·ln(cur/ref), and raises an alarm when
// PSI crosses a threshold. Watch the current histogram peel away from the
// reference and the PSI climb past the line — the moment you'd retrain.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 430, DAYS = 100, START = 25, BINS = 18, LO = -4, HI = 6, BLUE = "#60a5fa", RED = "#f87171", GREEN = "#34d399", AMBER = "#fbbf24";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
// The model learned: buy if x > 0. In truth people stop buying above x = 2.8, but such x were rare in training.
const KINDS = {
  unknown: { label: "Into unknown ground", mean: 2.2, border: 0 },
  safe: { label: "But harmless", mean: -1.8, border: 0 },
  meaning: { label: "Only the meaning", mean: 0, border: 1.3 },
};
const truth = (x, border) => x > border && x < 2.8, model = (x) => x > 0;
const hist = (xs) => { const h = new Array(BINS).fill(0); for (const x of xs) h[Math.max(0, Math.min(BINS - 1, ((x - LO) / (HI - LO) * BINS) | 0))]++; return h.map((v) => v / xs.length); };
// Population stability index: how far the shares in the bins have moved. A small amount keeps empty bins from exploding.
const psi = (a, b) => a.reduce((s, v, i) => { const p = v + 0.004, q = b[i] + 0.004; return s + (q - p) * Math.log(q / p); }, 0);
function simulate(kind, size, amount, seed) {
  const r = window.repeatableRandom(seed), k = KINDS[kind], ref = hist(Array.from({ length: 4000 }, () => gauss(r))); return { ref, days: Array.from({ length: DAYS + 1 }, (_, d) => { const t = amount * Math.max(0, Math.min(1, (d - START) / 50)), xs = Array.from({ length: size }, () => k.mean * t + gauss(r)), h = hist(xs); return { h, psi: psi(ref, h), acc: Array.from({ length: 500 }, () => { const x = k.mean * t + gauss(r); return model(x) === truth(x, k.border * t) ? 1 : 0; }).reduce((a, b) => a + b, 0) / 500, border: k.border * t }; }) };
}

function DriftDetectionDemo() {
  const canvasRef = _useRef(null);
  const [kind, setKind] = _useState("unknown");
  const [day, setDay] = _useState(60);
  const [size, setSize] = _useState(300);
  const [limit, setLimit] = _useState(0.2);
  const [amount, setAmount] = _useState(1);
  const [seed, setSeed] = _useState(1);
  const [running, setRunning] = _useState(false);
  const s = _useMemo(() => simulate(kind, size, amount, seed), [kind, size, amount, seed]), now = s.days[day], alarm = s.days.findIndex((d) => d.psi > limit), rang = alarm >= 0 && alarm <= day, base = s.days.slice(0, START).reduce((a, d) => a + d.acc, 0) / START;
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (day < DAYS) setDay(day + 1); else setRunning(false); }, 90); return () => clearTimeout(t); }, [running, day]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write(`DAY ${day}: THE INPUTS NOW (BLUE) AND IN TRAINING (WHITE LINE)`, 0, 11); const top = 0.3, X = (x) => 30 + (x - LO) / (HI - LO) * (W - 38), Y = (v) => 164 - 138 * Math.min(1, v / top), bw = (W - 38) / BINS; now.h.forEach((v, i) => { ctx.fillStyle = "rgba(96,165,250,0.65)"; ctx.fillRect(30 + i * bw + 1, Y(v), bw - 2, 164 - Y(v)); }); ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1.8; ctx.beginPath(); s.ref.forEach((v, i) => { ctx.lineTo(30 + i * bw, Y(v)); ctx.lineTo(30 + (i + 1) * bw, Y(v)); }); ctx.stroke();
    const row = (y, f, t) => { for (let i = 0; i < 100; i++) { const x = LO + (i + 0.5) / 100 * (HI - LO); ctx.fillStyle = f(x) ? "rgba(52,211,153,0.75)" : "rgba(148,163,184,0.25)"; ctx.fillRect(30 + i * (W - 38) / 100, y, (W - 38) / 100 + 0.4, 9); } write(t, 34, y + 8, "#fff"); }; row(170, model, "the model says yes in the green part"); row(182, (x) => truth(x, now.border), "true answer now"); for (const x of [-4, -2, 0, 2, 4]) write(x, X(x), 204, undefined, undefined, "center");
    const chart = (y0, y1, yr, ticks, t, f, col, fmt) => { write(t, 0, y0 - 11); const a = window.drawAxes(ctx, [36, y0, W - 8, y1], { x: [0, DAYS], y: yr, xTicks: [0, 25, 50, 75, 100], yTicks: ticks, yFmt: fmt, xLabel: "day" }); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); s.days.slice(0, day + 1).forEach((d, i) => ctx.lineTo(a.sx(i), a.sy(Math.max(yr[0], Math.min(yr[1], f(d)))))); ctx.stroke(); return a; };
    const a = chart(234, 304, [0, 1], [0, 0.5, 1], "WHAT YOU CAN MEASURE AT ONCE: PSI, THE CHANGE OF THE INPUTS", (d) => d.psi, BLUE); ctx.strokeStyle = AMBER; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(36, a.sy(limit)); ctx.lineTo(W - 8, a.sy(limit)); ctx.stroke(); ctx.setLineDash([]); if (rang) { ctx.fillStyle = AMBER; ctx.beginPath(); ctx.arc(a.sx(alarm), a.sy(Math.min(1, s.days[alarm].psi)), 6, 0, 7); ctx.fill(); write("alarm on day " + alarm, a.sx(alarm) - 10, a.sy(limit) - 8, AMBER, "600 11px JetBrains Mono, monospace", "right"); }
    chart(346, H - 26, [0.4, 1], [0.5, 0.75, 1], "WHAT YOU LEARN MUCH LATER: HOW OFTEN THE MODEL IS RIGHT", (d) => d.acc, now.acc < base - 0.08 ? RED : GREEN, pct);
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <DemoButton onClick={() => { if (!running && day >= DAYS) setDay(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
      <SegmentedControl label="// WHAT CHANGES" value={kind} onChange={setKind} options={Object.entries(KINDS).map(([value, o]) => ({ value, label: o.label }))} help="The first two move the inputs. In the third, the same input suddenly means something else." />
      <Slider label="// DAY" min={0} max={DAYS} step={1} value={day} onChange={(v) => { setRunning(false); setDay(v); }} help="The change starts on day 25 and is complete on day 75." />
      <Slider label="// ALARM LIMIT" min={0.05} max={0.5} step={0.05} value={limit} onChange={setLimit} tone="violet" help="0.1 is often read as a small change, more than 0.2 as a large one." />
      <Slider label="// INPUTS PER DAY" min={50} max={1000} step={50} value={size} onChange={setSize} tone="violet" help="With few inputs, the PSI jumps by chance alone." />
      <Slider label="// SIZE OF THE CHANGE" min={0} max={1} step={0.1} value={amount} onChange={setAmount} />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW DAYS</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="PSI TODAY" value={now.psi.toFixed(2)} accent={now.psi > limit ? AMBER : BLUE} />
        <StatReadout label="ALARM" value={rang ? "day " + alarm : "none"} accent={rang ? AMBER : "#94a3b8"} />
        <StatReadout label="RIGHT TODAY" value={Math.round(now.acc * 100) + "%"} accent={now.acc < base - 0.08 ? RED : GREEN} />
        <StatReadout label="RIGHT BEFORE THE CHANGE" value={Math.round(base * 100) + "%"} accent="#94a3b8" />
      </div>
      <Legend items={[{ color: BLUE, label: "inputs now" }, { color: "#e2e8f0", label: "inputs in training" }, { color: AMBER, label: "alarm" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A model learns from the past. After it is switched on, the world goes on changing:
        other customers, other prices, other habits. Whether the model is still right is often
        known only <b>weeks later</b>. So people watch the inputs instead.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The <b>PSI</b> compares how the inputs are spread now with how they were spread in
          training.
        </DemoLI>
        <DemoLI>
          An alarm means that something has <b>changed</b>. It does not say that something is
          wrong. Some changes are harmless.
        </DemoLI>
        <DemoLI>
          The reverse is worse: if the same input suddenly <b>means</b> something else, the
          inputs look normal and no alarm comes.
        </DemoLI>
      </DemoUL>
      <DemoP>
        So watch three things: the inputs, the answers of the model, and, as soon as they are
        known, the true results. A small sample that is checked by people every day is worth
        more than many charts.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Drift detection is the monitoring backbone of MLOps. This is{" "}
        <i>covariate shift</i>, where the input distribution P(X) changes. Its
        cousins are label shift, where P(Y) moves, and concept drift, where the X to
        Y relationship itself changes. Detectors range from population statistics
        like PSI and KL divergence to two-sample tests such as Kolmogorov-Smirnov and
        MMD, and sequential change-point methods like ADWIN and DDM that watch a live
        error stream.
      </DemoP>
      <DemoP>
        It closes the trustworthy-ML loop, because a model can be perfectly{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>calibrated</a>{" "}
        and well explained at launch and still rot silently as the world shifts. In
        practice:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Drift alarms trigger investigation, shadow evaluation, and retraining or
          rollback.
        </DemoLI>
        <DemoLI>
          The hard part the demo abstracts away is choosing what to monitor: raw
          features, embeddings, predictions, or delayed-label performance.
        </DemoLI>
        <DemoLI>
          The other hard part is tuning thresholds so the alerts are trustworthy
          rather than ignored.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Data Drift Detection"
      subtitle="When the world changes after the model is finished"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/mlops/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Top: the inputs of today in blue, those of the training as a white line.","The two strips compare what the model says with the true answer of today.","Below: the PSI, which you see at once, and the quality, which you learn much later."],
  tries: [
    { ask: "What does an alarm look like?",
      set: { "// WHAT CHANGES": "Into unknown ground", "// DAY": 100, "// ALARM LIMIT": 0.2, "// SIZE OF THE CHANGE": 1, "// INPUTS PER DAY": 300 }, do: [], after: 400, check: ["ALARM has day", "RIGHT TODAY < 85"],
      see: "The PSI crosses the limit long before the quality falls.",
      why: "The inputs move to a region that was rare in training. There the model never learned that the answer is no again." },
    { ask: "Is every alarm bad news?",
      set: { "// WHAT CHANGES": "But harmless", "// DAY": 100, "// ALARM LIMIT": 0.2, "// SIZE OF THE CHANGE": 1, "// INPUTS PER DAY": 300 }, do: [], after: 400, check: ["ALARM has day", "RIGHT TODAY > 95"],
      see: "The same large PSI, but the model stays right.",
      why: "The inputs move away from the border into a region the model knows well. The PSI measures change, not damage." },
    { ask: "Can it fail without an alarm?",
      set: { "// WHAT CHANGES": "Only the meaning", "// DAY": 100, "// ALARM LIMIT": 0.2, "// SIZE OF THE CHANGE": 1, "// INPUTS PER DAY": 300 }, do: [], after: 400, check: ["ALARM = none", "RIGHT TODAY < 75"],
      see: "The inputs look exactly as before, but the model is hardly better than guessing.",
      why: "The same input now has another answer. No check of the inputs can see that. Only true results can." },
  ],
  math: [String.raw`\text{PSI} = \sum_{b} (q_b - p_b) \ln \frac{q_b}{p_b}`, "p is the share of the training inputs in bin b and q the share of the inputs today. The PSI is 0 if both are equal and grows with every difference."],
  trap: "Watching hundreds of features with a fixed limit. Some alarm always rings by chance. Watch the important ones, and use enough inputs per day.",
  say: "Data drift: p(x) changes. Concept drift: p(y | x) changes. Tests: PSI, Kolmogorov-Smirnov, or a classifier that tries to tell old from new. Reactions: check, retrain, or fall back to a simpler rule.",
};

window.mountDemo(<DriftDetectionDemo />);
