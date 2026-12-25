// demos/fairness.jsx — group fairness metrics and the threshold tradeoff.
//
// Two groups have the SAME true qualification rate, but group B's scores are
// pushed down by measurement bias. A decision threshold selects everyone scoring
// above it. A single (linked) threshold then under-selects qualified people in
// group B — unequal selection rate AND unequal true-positive rate. You can lower
// group B's threshold to equalize one fairness metric, but equalizing selection
// rate (demographic parity) and TPR (equal opportunity) at once is impossible
// here unless the score distributions match — the core fairness impossibility.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, Toggle, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, TextField,
} = window;

const W = 720, H = 430, N = 1500, BINS = 40, A_COL = "#60a5fa", B_COL = "#fbbf24", GREEN = "#34d399";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, sigmoid = (v) => 1 / (1 + Math.exp(-v));
const RULES = { one: "One limit for all", share: "Same share of loans", chance: "Same chance if reliable" };
// A person pays back or not. The score measures this with noise, and for group B it may be too low.
function people(seed, rateB, push) { const r = window.repeatableRandom(seed), group = (rate, down) => Array.from({ length: N }, () => { const y = r() < rate ? 1 : 0; return { y, s: sigmoid(1.35 * (y ? 1 : -1) + 1.15 * gauss(r) - down) }; }); return [group(0.6, 0), group(rateB, push)]; }
function rates(g, cut) { const yes = g.filter((p) => p.s >= cut), good = g.filter((p) => p.y), share = (l, m) => (m.length ? l.length / m.length : 0); return { share: yes.length / g.length, chance: share(good.filter((p) => p.s >= cut), good), wrong: share(yes.filter((p) => !p.y), g.filter((p) => !p.y)), pay: share(yes.filter((p) => p.y), yes), right: g.filter((p) => (p.s >= cut) === !!p.y).length / g.length }; }
const ROWS = [["share", "all people who get a loan"], ["chance", "reliable people who get one"], ["wrong", "unreliable people who get one"], ["pay", "loans that are paid back"]];

function FairnessDemo() {
  const canvasRef = _useRef(null);
  const [rule, setRule] = _useState("one");
  const [cut, setCut] = _useState(0.5);
  const [push, setPush] = _useState(1);
  const [rateB, setRateB] = _useState(0.6);
  const [seed, setSeed] = _useState(1);
  const [a, b] = _useMemo(() => people(seed, rateB, push), [seed, rateB, push]), ra = rates(a, cut);
  const cutB = _useMemo(() => { if (rule === "one") return cut; const list = (rule === "share" ? b : b.filter((p) => p.y)).map((p) => p.s).sort((x, y) => y - x), n = Math.round((rule === "share" ? ra.share : ra.chance) * list.length); return n <= 0 ? 1 : list[Math.min(list.length, n) - 1]; }, [b, rule, cut, a]), rb = rates(b, cutB), gap = (k) => Math.abs(ra[k] - rb[k]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    [[a, cut, "GROUP A", A_COL, ra], [b, cutB, "GROUP B", B_COL, rb]].forEach(([g, c, name, col, r], k) => { const y0 = 102 + k * 108, bw = W / BINS, h = Array.from({ length: BINS }, () => [0, 0]); for (const p of g) h[Math.min(BINS - 1, (p.s * BINS) | 0)][p.y]++; const m = Math.max(...h.map(([n, y]) => n + y)); h.forEach(([n, y], i) => { const on = (i + 0.5) / BINS >= c, q = 74 / m; ctx.globalAlpha = on ? 1 : 0.4; ctx.fillStyle = "#64748b"; ctx.fillRect(i * bw + 1, y0 - n * q, bw - 2, n * q); ctx.fillStyle = GREEN; ctx.fillRect(i * bw + 1, y0 - (n + y) * q, bw - 2, y * q); }); ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c * W, y0 - 84); ctx.lineTo(c * W, y0 + 5); ctx.stroke(); write(name, 0, y0 - 80, col, "600 11px JetBrains Mono, monospace"); write(`loan from ${Math.round(c * 100)} points`, c * W + (c > 0.75 ? -7 : 7), y0 - 76, col, "10px JetBrains Mono, monospace", c > 0.75 ? "right" : "left"); });
    write("0 points", 0, 224); write("100 points", W, 224, undefined, undefined, "right"); write("THE TWO GROUPS COMPARED", 0, 250); ROWS.forEach(([k, t], i) => { const y = 260 + i * 42, d = gap(k), same = d < 0.03; write(t, 0, y + 20, "#cbd5e1", "11px JetBrains Mono, monospace"); [[ra[k], A_COL], [rb[k], B_COL]].forEach(([v, c], j) => { ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(222, y + j * 16, 320, 14); ctx.fillStyle = c; ctx.fillRect(222, y + j * 16, 320 * v, 14); write(pct(v), 548, y + 11 + j * 16, "#e2e8f0", "600 11px JetBrains Mono, monospace"); }); write(same ? "equal" : `gap of ${Math.round(d * 100)}`, W, y + 19, same ? GREEN : "#f87171", "600 11px JetBrains Mono, monospace", "right"); });
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// RULE" value={rule} onChange={setRule} options={Object.entries(RULES).map(([value, label]) => ({ value, label }))} help="The last two choose the limit for group B so that the named share is equal in both groups." />
      <Slider label="// LIMIT FOR GROUP A" min={0.1} max={0.9} step={0.05} value={cut} onChange={setCut} />
      <Slider label="// THE SCORE IS UNFAIR TO B" min={0} max={2} step={0.1} value={push} onChange={setPush} tone="violet" help="How much too low the score of group B is, although its people are just as reliable." />
      <Slider label="// RELIABLE PEOPLE IN GROUP B" min={0.2} max={0.8} step={0.05} value={rateB} onChange={setRateB} tone="violet" help="Share of people who pay back. In group A it is 60%." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW PEOPLE</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="GAP, ALL PEOPLE" value={Math.round(gap("share") * 100)} accent={gap("share") < 0.03 ? GREEN : "#f87171"} />
        <StatReadout label="GAP, RELIABLE PEOPLE" value={Math.round(gap("chance") * 100)} accent={gap("chance") < 0.03 ? GREEN : "#f87171"} />
        <StatReadout label="GAP, PAID BACK" value={Math.round(gap("pay") * 100)} accent={gap("pay") < 0.03 ? GREEN : "#f87171"} />
        <StatReadout label="RIGHT DECISIONS" value={Math.round((ra.right + rb.right) * 50) + "%"} accent="#c084fc" />
      </div>
      <Legend items={[{ color: GREEN, label: "pays back" }, { color: "#64748b", label: "does not" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A bank gives loans by a score. The same limit for everyone sounds fair. But if the
        score is <b>too low</b> for one group, for example because it lacks a credit history,
        reliable people in this group are turned away more often.
      </DemoP>
      <DemoP>What would be fair? There are several honest answers:</DemoP>
      <DemoUL>
        <DemoLI>
          The same <b>share</b> of each group gets a loan.
        </DemoLI>
        <DemoLI>
          <b>Reliable</b> people have the same chance in each group.
        </DemoLI>
        <DemoLI>
          A loan is <b>paid back</b> equally often in each group.
        </DemoLI>
      </DemoUL>
      <DemoP>
        If both groups are equally reliable, a better score can meet them all. If they are not,
        it can be proven that no rule meets all of them at once, unless the score makes no
        mistakes. Which one counts is not a question for the model. People have to decide it.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Algorithmic fairness formalizes "treat groups equitably" into competing
        statistical criteria: demographic parity means equal selection rate, equal
        opportunity means equal TPR, and equalized odds means equal TPR and FPR.
        Chouldechova and Kleinberg-Mullainathan-Raghavan showed these are mutually
        incompatible whenever base rates or score distributions differ, so fairness
        is a value-laden choice of <i>which</i> metric matters here, not a box to
        check.
      </DemoP>
      <DemoP>
        It is the equity pillar of trustworthy ML, alongside{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>calibration</a>{" "}
        and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/shap/`} style={{ color: "#a855f7" }}>explainability</a>.
        The bias here is upstream, in the data, which no threshold fully fixes.
        Mitigations span three stages:
      </DemoP>
      <DemoUL>
        <DemoLI>Pre-processing: reweighting, repairing features.</DemoLI>
        <DemoLI>In-processing: fairness constraints during training.</DemoLI>
        <DemoLI>
          Post-processing: the per-group thresholds shown here, which also raise the
          legal tension between disparate <i>impact</i> and disparate{" "}
          <i>treatment</i>.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Fairness & Group Metrics"
      subtitle="One limit for everyone can still be unfair"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each group has its own curve of scores. Green people pay back, gray ones do not.","The vertical line is the limit for a loan.","The bars compare the two groups in four ways."],
  tries: [
    { ask: "Is one limit for all fair?",
      set: { "// RULE": "One limit for all", "// LIMIT FOR GROUP A": 0.5, "// THE SCORE IS UNFAIR TO B": 1, "// RELIABLE PEOPLE IN GROUP B": 0.6 }, do: [], after: 400, check: ["GAP, ALL PEOPLE > 12", "GAP, RELIABLE PEOPLE > 20"],
      see: "Of the reliable people, 90% in group A get a loan, but only 60% in group B.",
      why: "Both groups are equally reliable. The score is too low for B, so the same limit is a higher bar." },
    { ask: "Can another limit repair it?",
      set: { "// RULE": "Same chance if reliable", "// LIMIT FOR GROUP A": 0.5, "// THE SCORE IS UNFAIR TO B": 1, "// RELIABLE PEOPLE IN GROUP B": 0.6 }, do: [], after: 400, check: ["GAP, RELIABLE PEOPLE < 3", "GAP, ALL PEOPLE < 6", "RIGHT DECISIONS > 85"],
      see: "Nearly all gaps close, and there are more right decisions than before.",
      why: "The lower limit cancels the error in the score. Here, fairness and accuracy are on the same side." },
    { ask: "What if the groups really differ?",
      set: { "// RULE": "Same chance if reliable", "// LIMIT FOR GROUP A": 0.5, "// THE SCORE IS UNFAIR TO B": 0, "// RELIABLE PEOPLE IN GROUP B": 0.3 }, do: [], after: 400, check: ["GAP, RELIABLE PEOPLE < 3", "GAP, PAID BACK > 12"],
      see: "Reliable people have the same chance. But the loans of group B are paid back less often, and fewer people in B get one.",
      why: "With different shares of reliable people, the goals contradict each other. Try the other rules: one gap always stays open." },
  ],
  math: [String.raw`\underbrace{P(\hat{y}{=}1 \mid A) = P(\hat{y}{=}1 \mid B)}_{\text{demographic parity}}, \qquad \underbrace{P(\hat{y}{=}1 \mid y{=}1, A) = P(\hat{y}{=}1 \mid y{=}1, B)}_{\text{equal opportunity}}`, "ŷ is the decision and y the truth. If the shares of y = 1 differ and the score is not perfect, equal error rates and equal precision cannot both hold."],
  trap: "Leaving the group out of the data and calling it fair. Other features, such as the address, often give it away. And without it, nobody can measure the gap.",
  say: "Repairs are possible before training (data), during training (constraints) or afterward (limits). In many countries, different limits per group are restricted by law. So say which measure you chose and why.",
};

window.mountDemo(<FairnessDemo />);
