// demos/calibration.jsx — model calibration, reliability diagrams, ECE, and
// temperature scaling.
//
// A calibrated classifier that says "90% confident" is right 90% of the time.
// Modern nets are overconfident: stated confidence runs ahead of real accuracy.
// We model each prediction by a latent z = logit(true accuracy q) with the
// outcome ~ Bernoulli(q); OVERCONFIDENCE β sharpens the stated confidence to
// sigmoid(β·z), pushing points below the diagonal. Temperature scaling (Guo et
// al., 2017) divides the logit by T: sigmoid(β·z / T). At T = β the distortion
// exactly cancels and calibration is restored — a one-parameter post-hoc fix
// that never changes which class is predicted, only the probability.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 430, N = 4000, sigmoid = (v) => 1 / (1 + Math.exp(-v)), logit = (p) => Math.log(p / (1 - p));
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
// Each day has a true chance of rain. The forecaster reports it in a distorted way.
const KINDS = { sure: { label: "Too sure", f: (z) => 2.4 * z }, careful: { label: "Too careful", f: (z) => 0.45 * z }, wet: { label: "Always too wet", f: (z) => z + 1.4 } };
const makeDays = (seed) => { const r = window.repeatableRandom(seed); return Array.from({ length: N }, () => { const z = 1.5 * gauss(r); return { z, rain: r() < sigmoid(z) ? 1 : 0 }; }); };
function grade(days, f, T, bins) { const B = Array.from({ length: bins }, () => ({ n: 0, p: 0, y: 0 })); let hit = 0, loss = 0; for (const d of days) { const p = sigmoid(f(d.z) / T), b = B[Math.min(bins - 1, (p * bins) | 0)]; b.n++; b.p += p; b.y += d.rain; hit += (p > 0.5) === !!d.rain; const q = Math.max(1e-6, Math.min(1 - 1e-6, d.rain ? p : 1 - p)); loss -= Math.log(q); } return { B, gap: B.reduce((s, b) => s + Math.abs(b.p - b.y), 0) / days.length, hit: hit / days.length, loss: loss / days.length }; }

function CalibrationDemo() {
  const canvasRef = _useRef(null);
  const [kind, setKind] = _useState("sure");
  const [T, setT] = _useState(1);
  const [bins, setBins] = _useState(10);
  const [seed, setSeed] = _useState(1);
  const days = _useMemo(() => makeDays(seed), [seed]), f = KINDS[kind].f, g = _useMemo(() => grade(days, f, T, bins), [days, kind, T, bins]), Ts = Array.from({ length: 38 }, (_, i) => 0.3 + 0.1 * i), curve = _useMemo(() => Ts.map((t) => grade(days, f, t, bins)), [days, kind, bins]), best = Ts[curve.reduce((b, v, i) => (v.loss < curve[b].loss ? i : b), 0)];
  const high = g.B.filter((_, i) => (i + 0.5) / bins > 0.85).reduce((s, b) => ({ n: s.n + b.n, p: s.p + b.p, y: s.y + b.y }), { n: 0, p: 0, y: 0 });

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("HOW OFTEN IT REALLY RAINED", 0, 11); const a = window.drawAxes(ctx, [40, 24, 340, 324], { x: [0, 1], y: [0, 1], xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.25, 0.5, 0.75, 1], xFmt: pct, yFmt: pct }); ctx.strokeStyle = "rgba(226,232,240,0.6)"; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(a.sx(0), a.sy(0)); ctx.lineTo(a.sx(1), a.sy(1)); ctx.stroke(); ctx.setLineDash([]); write("honest", a.sx(0.57), a.sy(0.6) - 8, "#e2e8f0", undefined, "right");
    const pts = g.B.filter((b) => b.n > 15).map((b) => [a.sx(b.p / b.n), a.sy(b.y / b.n), a.sy(b.p / b.n)]); for (const [x, y, d] of pts) { ctx.strokeStyle = "rgba(248,113,113,0.8)"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, d); ctx.stroke(); } ctx.strokeStyle = "#60a5fa"; ctx.lineWidth = 2.2; ctx.beginPath(); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.stroke(); for (const [x, y] of pts) { ctx.fillStyle = "#60a5fa"; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }
    const m = Math.max(...g.B.map((b) => b.n)); g.B.forEach((b, i) => { const x = a.sx(i / bins), h = 46 * b.n / m; ctx.fillStyle = "rgba(96,165,250,0.45)"; ctx.fillRect(x + 1, 398 - h, 300 / bins - 2, h); }); write("forecast. Bars: how many days got it", 340, 416, undefined, undefined, "right");
    write("A MONTH OF DAYS WITH A FORECAST ABOVE 85%", 384, 11); const pick = days.filter((d) => sigmoid(f(d.z) / T) > 0.85).slice(0, 30); pick.forEach((d, i) => { const x = 384 + (i % 15) * 21.8, y = 22 + ((i / 15) | 0) * 24; ctx.fillStyle = d.rain ? "rgba(96,165,250,0.85)" : "rgba(251,191,36,0.9)"; ctx.fillRect(x, y, 19, 21); write(d.rain ? "rain" : "dry", x + 9.5, y + 13.5, "#0b1020", "700 7px JetBrains Mono, monospace", "center"); }); write(high.n ? `Forecast: ${pct(high.p / high.n)}. Rain on ${pct(high.y / high.n)} of these days.` : "There are no such forecasts.", 384, 88, "#e2e8f0", "11px JetBrains Mono, monospace");
    write("THE GAP FOR EVERY TEMPERATURE", 384, 126); const top = Math.max(0.1, ...curve.map((v) => v.gap)), b = window.drawAxes(ctx, [420, 140, W - 8, 260], { x: [0.3, 4], y: [0, top], xTicks: [1, 2, 3, 4], yTicks: window.niceTicks(0, top, 3), yFmt: pct, xLabel: "temperature" }); ctx.strokeStyle = "#f87171"; ctx.lineWidth = 2.2; ctx.beginPath(); curve.forEach((v, i) => ctx.lineTo(b.sx(Ts[i]), b.sy(v.gap))); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(b.sx(T), b.sy(g.gap), 5, 0, 7); ctx.fill();
    write("WHAT IT DOES TO SINGLE FORECASTS", 384, 306); [0.02, 0.1, 0.3, 0.5, 0.7, 0.9, 0.98].forEach((p, i) => { const q = sigmoid(logit(p) / T), x = 408 + i * 48; ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, 332); ctx.lineTo(x, 352); ctx.lineTo(x - 3, 347); ctx.moveTo(x, 352); ctx.lineTo(x + 3, 347); ctx.stroke(); write(pct(p), x, 326, "#cbd5e1", "11px JetBrains Mono, monospace", "center"); write(pct(q), x, 367, "#60a5fa", "600 12px JetBrains Mono, monospace", "center"); }); write("The order stays the same, and 50% stays 50%.", 384, 392);
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// THE FORECASTER IS" value={kind} onChange={setKind} options={Object.entries(KINDS).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// TEMPERATURE T" min={0.3} max={4} step={0.1} value={T} onChange={setT} help="Above 1, all forecasts move toward 50%. Below 1, they move away from it." />
      <DemoButton onClick={() => setT(Math.round(best * 10) / 10)} primary>FIND THE BEST TEMPERATURE</DemoButton>
      <Slider label="// GROUPS" min={5} max={20} step={1} value={bins} onChange={setBins} tone="violet" help="Days with a similar forecast are put into one group. Too many groups make the result noisy." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW DAYS</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="AVERAGE GAP (ECE)" value={(g.gap * 100).toFixed(1) + "%"} accent={g.gap < 0.03 ? "#34d399" : "#f87171"} />
        <StatReadout label="RIGHT ABOVE OR BELOW 50%" value={(g.hit * 100).toFixed(1) + "%"} accent="#94a3b8" />
        <StatReadout label="LOG LOSS" value={g.loss.toFixed(3)} accent="#c084fc" />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "what really happened" }, { color: "#f87171", label: "gap to an honest forecast" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A weather service says 90% rain. If it is honest, it rains on 9 of 10 such days. This
        is <b>calibration</b>. It is not the same as being right often: a forecaster can always
        pick the right side and still be far too sure of it.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Put all days with a similar forecast into a group and compare the forecast with{" "}
          <b>what happened</b>. Honest forecasts lie on the dashed line.
        </DemoLI>
        <DemoLI>
          Modern neural networks are often <b>too sure</b>, because training rewards ever
          larger scores.
        </DemoLI>
        <DemoLI>
          One number repairs this: divide all scores by a <b>temperature</b>. It is chosen on
          data that was not used for training.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The temperature never changes which side of 50% a forecast is on. So the model does not
        get any smarter, only more honest. If the mistake has another shape, for example always
        too much rain, one temperature is not enough.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Calibration is the trust layer over a classifier. It matters anywhere a
        probability feeds a decision: a 0.7 cancer-risk score, a confidence
        threshold for human handoff, abstaining when unsure, or fusing several model
        outputs. Guo et al. (2017) showed that modern deep nets are systematically
        overconfident, and that <b>temperature scaling</b> fixes most of it with a
        single parameter. That same knob appears in the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/decoding/`} style={{ color: "#a855f7" }}>decoding</a>{" "}
        demo, where it controls diversity rather than calibration.
      </DemoP>
      <DemoP>
        Calibration and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/roc/`} style={{ color: "#a855f7" }}>ROC and threshold</a>{" "}
        analysis answer different questions, and a model can score well on one and
        badly on the other:
      </DemoP>
      <DemoUL>
        <DemoLI>
          ROC asks how to <i>rank and threshold</i> scores. A model can have
          excellent AUC and terrible calibration, because ranking survives any
          monotone squashing of the scores.
        </DemoLI>
        <DemoLI>
          Calibration asks whether the scores mean what they say as probabilities.
          Beyond temperature scaling there is Platt scaling, isotonic regression,
          and proper scoring rules such as Brier and NLL.
        </DemoLI>
        <DemoLI>
          ECE is binning-sensitive, which is why the bin count is a knob here rather
          than a hidden constant.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Model Calibration"
      subtitle="Does a forecast of 90% come true in 90% of the cases?"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each blue point is a group of days with a similar forecast. On the dashed line, forecast and reality agree.","Red strokes show the gap.","The right side shows single days, and what the temperature does to the forecasts."],
  tries: [
    { ask: "What does “too sure” look like?",
      set: { "// THE FORECASTER IS": "Too sure", "// TEMPERATURE T": 1 }, do: [], after: 400, check: ["AVERAGE GAP (ECE) > 8"],
      see: "Forecasts of 97% come true on only 84% of the days. At the lower end it rains more often than announced.",
      why: "All scores are too large. They push the forecasts toward 0% and 100%, further than the facts allow." },
    { ask: "Can one number repair it?",
      set: { "// THE FORECASTER IS": "Too sure" }, do: ["FIND THE BEST TEMPERATURE"], after: 400, check: ["AVERAGE GAP (ECE) < 4", "RIGHT ABOVE OR BELOW 50% > 70"],
      see: "The points move onto the line. The share of right predictions has not changed at all.",
      why: "Dividing the scores by T pulls every forecast toward 50%, but none of them crosses it." },
    { ask: "Does this always work?",
      set: { "// THE FORECASTER IS": "Always too wet" }, do: ["FIND THE BEST TEMPERATURE"], after: 400, check: ["AVERAGE GAP (ECE) > 8"],
      see: "Even the best temperature leaves a large gap.",
      why: "This forecaster always adds some rain. A temperature can stretch or shrink scores, but not shift them. Platt scaling, which also learns a shift, would help." },
  ],
  math: [String.raw`\hat{p} = \sigma(z / T), \qquad \text{ECE} = \sum_{b} \frac{n_b}{n}\,\big|\,\text{forecast}_b - \text{frequency}_b\,\big|`, "The score z is divided by the temperature T. The ECE is the average gap over all groups b, weighted by their size."],
  trap: "Choosing the temperature on the training data. There the model is right too often, and the result is still too sure. Use separate data.",
  say: "Accuracy and calibration are different goals. The ECE depends on the number of groups, so report the log loss or the Brier score as well. Calibration is lost when the data changes.",
};

window.mountDemo(<CalibrationDemo />);
