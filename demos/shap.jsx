// demos/shap.jsx — feature attribution with exact Shapley values (SHAP).
//
// A transparent scoring model for a loan decision over 5 features, WITH an
// interaction term (high debt AND many late payments compound), so attribution
// is not just w·(x−μ). For one applicant we compute the EXACT Shapley value of
// each feature by enumerating all 2^5 coalitions:
//   φ_i = Σ_{S ⊆ F\{i}} [ |S|! (k−|S|−1)! / k! ] · ( f(S∪{i}) − f(S) ),
// where f(S) evaluates the model with features in S at their real value and the
// rest at the baseline (dataset mean). The φ_i sum exactly to f(x) − base, shown
// as a waterfall from the base score to this applicant's score.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, sigmoid = (v) => 1 / (1 + Math.exp(-v)), UP = "#34d399", DOWN = "#f87171";
const FEATURES = [["Income", 3], ["Debt", -2], ["Credit history", 2.2], ["Late payments", -1.4], ["Years in the job", 1]], K = FEATURES.length, MEAN = 0.5, BOTH = -4;
// The model: points for each value, and extra points for pairs: debt with late payments, and three more.
const score = (x) => -0.6 + FEATURES.reduce((s, [, w], i) => s + w * (x[i] - 0.5), 0) + BOTH * Math.max(0, x[1] - 0.3) * Math.max(0, x[3] - 0.3) + 3 * (x[0] - 0.2) * (x[4] - 0.2) - 2.5 * x[3] * (0.8 - x[2]);
const ORDERS = (function all(l) { return l.length < 2 ? [l] : l.flatMap((v, i) => all([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [v, ...r])); })([0, 1, 2, 3, 4]);
const walk = (x, order) => { const now = new Array(K).fill(MEAN), out = new Array(K); let s = score(now); for (const i of order) { now[i] = x[i]; const t = score(now); out[i] = t - s; s = t; } return out; };

function ShapDemo() {
  const canvasRef = _useRef(null);
  const [x, setX] = _useState([0.7, 0.8, 0.4, 0.8, 0.6]);
  const [view, setView] = _useState("all");
  const [k, setK] = _useState(0);
  const walks = _useMemo(() => ORDERS.map((o) => walk(x, o)), [x]), phi = FEATURES.map((_, i) => walks.reduce((s, w) => s + w[i], 0) / ORDERS.length), base = score(new Array(K).fill(MEAN)), end = score(x), order = view === "all" ? phi.map((_, i) => i).sort((a, b) => Math.abs(phi[b]) - Math.abs(phi[a])) : ORDERS[k], part = view === "all" ? phi : walks[k];
  const alone = FEATURES.map((_, i) => score(x) - score(x.map((v, j) => (j === i ? MEAN : v)))), set = (i) => (v) => setX((o) => o.map((q, j) => (j === i ? v : q)));

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const sign = (v) => (v < 0 ? "−" : "+") + Math.abs(v).toFixed(2);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); }, F = "11px JetBrains Mono, monospace";
    const pts = [base]; order.forEach((i) => pts.push(pts[pts.length - 1] + part[i])); const lo = Math.min(-2, ...pts) - 0.3, hi = Math.max(1.5, ...pts) + 0.3, X = (v) => 130 + (v - lo) / (hi - lo) * (W - 200); write(view === "all" ? "FROM THE AVERAGE CUSTOMER TO THIS ONE: MEAN OF ALL 120 ORDERS" : `ONE ORDER, NUMBER ${k + 1} OF 120: THE FEATURES ARE FILLED IN FROM TOP TO BOTTOM`, 0, 11);
    ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(X(0), 20); ctx.lineTo(X(0), 206); ctx.stroke(); ctx.setLineDash([]); write("approved from here", X(0) + 5, 29, "#94a3b8"); write("average customer", 0, 44, "#cbd5e1", F); ctx.fillStyle = "#94a3b8"; ctx.fillRect(X(base) - 2, 32, 4, 17); write(base.toFixed(2), X(base) + 8, 45, "#cbd5e1", F);
    order.forEach((i, r) => { const y = 56 + r * 26, a = X(pts[r]), b = X(pts[r + 1]), c = part[i] >= 0 ? UP : DOWN; write(FEATURES[i][0], 0, y + 14, "#cbd5e1", F); ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.beginPath(); ctx.moveTo(a, y - 6); ctx.lineTo(a, y + 19); ctx.stroke(); ctx.fillStyle = c; ctx.fillRect(Math.min(a, b), y, Math.max(1.5, Math.abs(b - a)), 19); write(sign(part[i]), part[i] >= 0 ? b + 6 : b - 6, y + 14, c, "600 " + F, part[i] >= 0 ? "left" : "right"); }); write("this customer", 0, 200, "#fff", "600 " + F); ctx.fillStyle = "#fff"; ctx.fillRect(X(end) - 2, 188, 4, 17); write(end.toFixed(2), X(end) + 8, 201, "#fff", "600 " + F);
    write("THE SHARE OF EACH FEATURE IN ALL 120 ORDERS. WHITE LINE: THE MEAN, WHICH IS THE SHAP VALUE", 0, 236); const m = Math.max(1, ...walks.flat().map(Math.abs)) * 1.08, Y = (v) => 130 + (v + m) / (2 * m) * (W - 200); ctx.strokeStyle = "rgba(148,163,184,0.45)"; ctx.beginPath(); ctx.moveTo(Y(0), 246); ctx.lineTo(Y(0), 412); ctx.stroke(); write("lowers the score", Y(0) - 8, 430, DOWN, undefined, "right"); write("raises the score", Y(0) + 8, 430, UP);
    FEATURES.forEach(([n], i) => { const y = 262 + i * 33; write(n, 0, y + 4, "#cbd5e1", F); walks.forEach((w, q) => { ctx.fillStyle = w[i] >= 0 ? UP : DOWN; ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(Y(w[i]), y + ((q * 7) % 17 - 8), 2.4, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1; ctx.fillStyle = "#fff"; ctx.fillRect(Y(phi[i]) - 1.5, y - 12, 3, 24); if (view === "one") { ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(Y(walks[k][i]), y, 6, 0, 7); ctx.stroke(); } });
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// SHOW" value={view} onChange={setView} options={[{ value: "one", label: "One order" }, { value: "all", label: "Mean of all orders" }]} />
      <DemoButton onClick={() => { setView("one"); setK((k + 37) % 120); }} primary>NEXT ORDER</DemoButton>
      {FEATURES.map(([n], i) => <Slider key={i} label={"// " + n.toUpperCase()} min={0} max={1} step={0.05} value={x[i]} onChange={set(i)} tone={i % 2 ? "violet" : "blue"} />)}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="CHANCE OF APPROVAL" value={Math.round(sigmoid(end) * 100) + "%"} accent={end > 0 ? UP : DOWN} />
        <StatReadout label="DEBT, SHAP VALUE" value={(phi[1] < 0 ? "−" : "") + Math.abs(phi[1]).toFixed(2)} accent={phi[1] < 0 ? DOWN : UP} />
        <StatReadout label="DEBT, IN THIS ORDER" value={(walks[k][1] < 0 ? "−" : "") + Math.abs(walks[k][1]).toFixed(2)} accent="#fbbf24" />
        <StatReadout label="SUM MINUS CHANGE IN SCORE" value={Math.abs(phi.reduce((a, b) => a + b, 0) - (end - base)).toFixed(2)} />
        <StatReadout label="SUM IF EACH IS REMOVED ALONE" value={(alone.reduce((a, b) => a + b, 0)).toFixed(2).replace("-", "−")} accent="#94a3b8" />
        <StatReadout label="CHANGE IN SCORE" value={(end - base).toFixed(2).replace("-", "−")} accent="#fff" />
      </div>
      <Legend items={[{ color: UP, label: "raises the score" }, { color: DOWN, label: "lowers it" }, { color: "#fbbf24", label: "this order" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A bank model says no. The customer wants to know <b>why</b>. SHAP starts with an
        average customer and fills in the real values one after the other. Each step moves the
        score a little, and that step is credited to the feature.
      </DemoP>
      <DemoUL>
        <DemoLI>
          But the <b>order</b> matters. Debt and late payments are bad together. Whichever comes
          second gets the blame for both.
        </DemoLI>
        <DemoLI>
          The fair solution: try <b>every order</b> and take the mean. With five features there
          are 120.
        </DemoLI>
        <DemoLI>
          The mean values always <b>add up</b> exactly to the distance between the average
          customer and this one.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This idea comes from game theory and is named after Lloyd Shapley. The numbers explain{" "}
        <b>the model</b>, not the world. That debt lowers the score here does not prove that
        debt causes late payments.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        SHAP (Lundberg and Lee, 2017) is the dominant feature-attribution method for
        tabular ML, built on Shapley values from cooperative game theory, the unique
        attribution that satisfies the efficiency, symmetry and dummy axioms. This
        demo computes them <i>exactly</i> by enumerating all 2⁵ coalitions. Real SHAP
        approximates the same quantity, with KernelSHAP sampling or fast exact
        TreeSHAP for tree ensembles, because enumeration explodes with feature count.
      </DemoP>
      <DemoP>
        It is the explainability half of trustworthy ML, paired with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>calibration</a>:
        one asks whether the confidence is honest, the other why the decision was
        made. Both are prerequisites for deploying a model where a person is owed an
        explanation. Three caveats worth knowing:
      </DemoP>
      <DemoUL>
        <DemoLI>Attributions depend on the chosen baseline.</DemoLI>
        <DemoLI>Correlated features can smear credit between themselves.</DemoLI>
        <DemoLI>
          An explanation of the model is not a causal claim about the world. SHAP
          tells you what the model used, not what is true.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Feature Attribution (SHAP)"
      subtitle="A fair way to share out the credit for a decision"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Top: the way from the average customer to this one, one bar per feature.","Bottom: the share of each feature in all 120 orders. The white line is the mean.","Points far apart mean that the share depends on the order."],
  tries: [
    { ask: "Who is to blame for this rejection?",
      set: { "// SHOW": "Mean of all orders" }, do: [], after: 400, check: ["CHANCE OF APPROVAL < 25", "SUM MINUS CHANGE IN SCORE = 0.00"],
      see: "Late payments and debt pull the score down most. All bars together lead exactly to this customer.",
      why: "In every single order the steps add up to the same distance. So the means do too." },
    { ask: "Why not simply use one order?",
      set: { "// SHOW": "One order" }, do: ["NEXT ORDER", "NEXT ORDER"], after: 400, check: ["DEBT, IN THIS ORDER < -1.1"],
      see: "Debt now costs 1.20 points, in other orders only 0.84. Press the button a few times and compare.",
      why: "High debt is worse if late payments are already on the table. The feature that comes second gets the extra penalty." },
    { ask: "Why not just remove each feature?",
      set: { "// SHOW": "Mean of all orders", "// DEBT": 1, "// LATE PAYMENTS": 1 }, do: [], after: 400, check: ["CHANGE IN SCORE < -3", "SUM IF EACH IS REMOVED ALONE < -4"],
      see: "The effects of removing single features add up to more than the whole change.",
      why: "The extra penalty for the pair disappears if either of the two is removed. So it is counted twice." },
  ],
  math: [String.raw`\phi_i = \sum_{S \subseteq F \setminus \{i\}} \frac{|S|!\,(|F| - |S| - 1)!}{|F|!}\,\big[f(S \cup \{i\}) - f(S)\big]`, "For every group S of features that is already filled in, look at how much feature i adds. The weights count in how many orders this happens."],
  trap: "Reading SHAP values as causes. They describe how the model uses its inputs, including inputs that only stand in for something else.",
  say: "Exact values need 2 to the power of n evaluations. TreeSHAP is fast for trees, KernelSHAP estimates for any model. The result depends on the baseline, and correlated features share their credit.",
};

window.mountDemo(<ShapDemo />);
