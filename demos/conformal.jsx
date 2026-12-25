// demos/conformal.jsx — split conformal prediction for classification.
//
// Instead of one label, output a SET of labels guaranteed to contain the truth
// with probability >= 1 - alpha. Split conformal (LAC / threshold method):
//   1. On a calibration set, score each point s_i = 1 - softmax_true(x_i).
//   2. q̂ = the ceil((n+1)(1-alpha))/n empirical quantile of those scores.
//   3. For a new x, prediction set = { c : softmax_c(x) >= 1 - q̂ }.
// Marginal coverage P(y ∈ set) >= 1 - alpha holds for ANY model, even a bad or
// miscalibrated one — that's the distribution-free guarantee. What model quality
// buys you isn't coverage, it's small (informative) sets.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, NAMES = ["cat", "dog", "fox", "wolf", "bear", "lynx"], K = 6, CAL = 1000, TEST = 3000, GREEN = "#34d399", RED = "#f87171", BLUE = "#60a5fa";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const LOOKS_LIKE = [5, 3, 1, 1, 0, 0];   // the animal each one is confused with
// A picture is clear or blurry. The model gives scores; the true animal gets a bonus that depends on its skill.
function sample(r, skill, blur) { const y = (r() * K) | 0, blurry = r() < blur, s = Array.from({ length: K }, () => gauss(r)); s[y] += blurry ? 0.35 * skill : 1.3 * skill; s[LOOKS_LIKE[y]] += 0.8; const e = s.map((v) => Math.exp(1.3 * v)), t = e.reduce((a, b) => a + b, 0); return { y, blurry, p: e.map((v) => v / t) }; }

function ConformalDemo() {
  const canvasRef = _useRef(null);
  const [alpha, setAlpha] = _useState(0.1);
  const [skill, setSkill] = _useState(3);
  const [shift, setShift] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const d = _useMemo(() => { const r = window.repeatableRandom(seed); return { cal: Array.from({ length: CAL }, () => sample(r, skill, 0.3)), test: Array.from({ length: TEST }, () => sample(r, skill, shift ? 0.8 : 0.3)) }; }, [skill, shift, seed]);
  const scores = _useMemo(() => d.cal.map((v) => 1 - v.p[v.y]).sort((a, b) => a - b), [d]), limit = scores[Math.min(CAL - 1, Math.ceil((CAL + 1) * (1 - alpha)) - 1)], setOf = (v) => v.p.map((q, i) => i).filter((i) => 1 - v.p[i] <= limit), sets = _useMemo(() => d.test.map((v) => ({ v, s: setOf(v) })), [d, limit]);
  const cover = (l) => l.filter(({ v, s }) => s.includes(v.y)).length / Math.max(1, l.length), all = cover(sets), clear = cover(sets.filter((q) => !q.v.blurry)), blurry = cover(sets.filter((q) => q.v.blurry)), size = sets.reduce((s, q) => s + q.s.length, 0) / TEST, top1 = d.test.filter((v) => v.p.indexOf(Math.max(...v.p)) === v.y).length / TEST;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("SEVEN NEW PICTURES: THE CHANCES, AND THE SET (BLUE)", 0, 11); const cw = 78; for (let j = 0; j < 7; j++) { const { v, s } = sets[j], y = 22 + j * 27, ok = s.includes(v.y); write(v.blurry ? "blurry" : "clear", 0, y + 15, v.blurry ? "#fbbf24" : "#94a3b8"); NAMES.forEach((n, i) => { const x = 48 + i * cw, on = s.includes(i); ctx.fillStyle = on ? "rgba(96,165,250,0.35)" : "rgba(148,163,184,0.07)"; ctx.fillRect(x, y, cw - 4, 22); if (i === v.y) { ctx.strokeStyle = ok ? GREEN : RED; ctx.lineWidth = 2.4; ctx.strokeRect(x + 1, y + 1, cw - 6, 20); } write(`${n} ${pct(v.p[i])}`, x + (cw - 4) / 2, y + 15, on ? "#fff" : "#64748b", (on ? "600 " : "") + "10px JetBrains Mono, monospace", "center"); }); write(ok ? "right answer is in the set" : "missed", 48 + K * cw + 6, y + 15, ok ? GREEN : RED, "10px JetBrains Mono, monospace"); }
    write("STEP 1: HOW WRONG WAS THE MODEL ON 1,000 KNOWN PICTURES?", 0, 238); const h = new Array(25).fill(0); scores.forEach((v) => h[Math.min(24, (v * 25) | 0)]++); const m = Math.max(...h), a = window.drawAxes(ctx, [10, 252, 330, H - 26], { x: [0, 1], y: [0, m], xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [], xFmt: pct, xLabel: "1 minus the chance of the right animal" }); h.forEach((v, i) => { ctx.fillStyle = (i + 0.5) / 25 <= limit ? "rgba(96,165,250,0.6)" : "rgba(248,113,113,0.7)"; ctx.fillRect(a.sx(i / 25) + 1, a.sy(v), 320 / 25 - 2, H - 26 - a.sy(v)); }); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a.sx(limit), 252); ctx.lineTo(a.sx(limit), H - 26); ctx.stroke(); write("limit", a.sx(limit) + (limit > 0.8 ? -5 : 5), 261, "#fff", undefined, limit > 0.8 ? "right" : "left");
    write("HOW OFTEN IS THE RIGHT ANIMAL IN THE SET?", 372, 238); [["all pictures", all, BLUE], ["clear ones", clear, GREEN], ["blurry ones", blurry, "#fbbf24"]].forEach(([t, v, c], i) => { const y = 252 + i * 27; write(t, 372, y + 14, "#cbd5e1", "10px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(460, y, 200, 19); ctx.fillStyle = c; ctx.fillRect(460, y, 200 * v, 19); write((v * 100).toFixed(1) + "%", 666, y + 14, "#e2e8f0", "600 11px JetBrains Mono, monospace"); }); const tx = 460 + 200 * (1 - alpha); ctx.strokeStyle = "#fff"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(tx, 246); ctx.lineTo(tx, 332); ctx.stroke(); ctx.setLineDash([]); write("promised", tx, 343, "#fff", undefined, "center");
    write("SIZE OF THE SETS", 372, 362); const c = new Array(K + 1).fill(0); sets.forEach((q) => c[q.s.length]++); const cm = Math.max(...c); c.forEach((v, i) => { const x = 384 + i * 47, hh = 36 * v / cm; ctx.fillStyle = "rgba(192,132,252,0.7)"; ctx.fillRect(x, 414 - hh, 36, hh); write(i, x + 18, 427, undefined, undefined, "center"); if (v > 30) write(pct(v / TEST), x + 18, 410 - hh, "#e2e8f0", undefined, "center"); });
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// MISSES ALLOWED α" min={0.02} max={0.4} step={0.02} value={alpha} onChange={setAlpha} help="0.1 promises that the right answer is in the set in at least 90% of all cases." />
      <Slider label="// SKILL OF THE MODEL" min={0} max={5} step={0.5} value={skill} onChange={setSkill} tone="violet" help="How well the model tells the animals apart. 0 is guessing." />
      <Toggle label="// MORE BLURRY PICTURES THAN BEFORE" checked={shift} onChange={setShift} help="The limit was found with 30% blurry pictures. Now 80% are blurry." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW PICTURES</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="PROMISED" value={Math.round((1 - alpha) * 100) + "%"} accent="#fff" />
        <StatReadout label="RIGHT ANSWER IN THE SET" value={(all * 100).toFixed(1) + "%"} accent={all > 1 - alpha - 0.02 ? GREEN : RED} />
        <StatReadout label="AVERAGE SIZE OF A SET" value={size.toFixed(2)} accent="#c084fc" />
        <StatReadout label="FIRST GUESS IS RIGHT" value={Math.round(top1 * 100) + "%"} accent="#94a3b8" />
      </div>
      <Legend items={[{ color: BLUE, label: "in the set" }, { color: GREEN, label: "right answer, in the set" }, { color: RED, label: "right answer, missed" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Instead of one answer, a model can give a <b>set</b> of possible answers: “cat or lynx”.
        Conformal prediction builds these sets so that the right answer is inside as often as{" "}
        <b>promised</b>, whatever model is used.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Take pictures with known answers and note how <b>wrong</b> the model was on each.
        </DemoLI>
        <DemoLI>
          Find the limit that 90% of them stay below.
        </DemoLI>
        <DemoLI>
          For a new picture, put <b>every</b> answer into the set that stays below this limit.
        </DemoLI>
      </DemoUL>
      <DemoP>
        A poor model keeps the promise too, but with large, useless sets. Two limits are
        important. The promise holds for the <b>average</b>, not for every kind of picture. And
        it holds only while new pictures are like the known ones.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Conformal prediction (Vovk, popularized by Angelopoulos and Bates) gives
        finite-sample, distribution-free coverage with essentially no assumptions on
        the model. Wrap it around any classifier or regressor and get guaranteed
        marginal coverage. That makes it a workhorse of trustworthy ML for
        high-stakes settings, and the complement to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>calibration</a>:
        calibration makes a probability honest, conformal turns scores into a set
        with a hard coverage promise.
      </DemoP>
      <DemoP>Three caveats worth knowing:</DemoP>
      <DemoUL>
        <DemoLI>
          The guarantee is <i>marginal</i>, averaged over the population, not
          conditional, so coverage can still be uneven across subgroups. That
          motivates Mondrian and class-conditional variants, and adaptive ones like
          APS and RAPS.
        </DemoLI>
        <DemoLI>
          It assumes exchangeability between calibration and test data, so
          distribution shift breaks it.
        </DemoLI>
        <DemoLI>
          The LAC method shown here is the simplest. Richer score functions trade a
          bit of that simplicity for smaller or more balanced sets.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Conformal Prediction"
      subtitle="Sets of answers that keep their promise"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each row is a new picture. Blue cells are in its set. The frame marks the right animal.","Lower left: errors on known pictures. The white line is the limit found there.","Lower right: how often the right answer is in the set."],
  tries: [
    { ask: "Is the promise kept?",
      set: { "// MISSES ALLOWED α": 0.1, "// SKILL OF THE MODEL": 3, "// MORE BLURRY PICTURES THAN BEFORE": false }, do: [], after: 500, check: ["RIGHT ANSWER IN THE SET > 87", "AVERAGE SIZE OF A SET < 2"],
      see: "About 90%, as promised. But look at the groups: clear pictures get far more, blurry ones only about two thirds.",
      why: "The limit was found for the mix of all pictures. The promise holds for the mix, not for each group." },
    { ask: "Does a useless model break it?",
      set: { "// MISSES ALLOWED α": 0.1, "// SKILL OF THE MODEL": 0, "// MORE BLURRY PICTURES THAN BEFORE": false }, do: [], after: 500, check: ["RIGHT ANSWER IN THE SET > 87", "AVERAGE SIZE OF A SET > 4.5"],
      see: "Still about 90%. But the sets now contain nearly all animals.",
      why: "The model is wrong so often that the limit is very generous. The promise is cheap to keep if the sets say nothing." },
    { ask: "And if the world changes?",
      set: { "// MISSES ALLOWED α": 0.1, "// SKILL OF THE MODEL": 3, "// MORE BLURRY PICTURES THAN BEFORE": true }, do: [], after: 500, check: ["RIGHT ANSWER IN THE SET < 82"],
      see: "Only about 71% instead of 90%.",
      why: "The limit was found on mostly clear pictures. The method assumes that new pictures come from the same source." },
  ],
  math: [String.raw`C(x) = \{\, y : 1 - \hat{p}(y \mid x) \le \hat{q} \,\}, \qquad P\big(y \in C(x)\big) \ge 1 - \alpha`, "q̂ is the limit: the (1 − α) quantile of the errors on known pictures, with a small correction for their number. The guarantee needs no assumption about the model."],
  trap: "Reading the set as “90% sure for this picture”. The promise is about many pictures together.",
  say: "Split conformal needs one model and a separate calibration set. Data must be exchangeable. For a guarantee per group, use one limit per group (Mondrian). Adaptive sets (APS) spread the coverage more evenly.",
};

window.mountDemo(<ConformalDemo />);
