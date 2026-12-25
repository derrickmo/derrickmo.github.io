// demos/model-cascade.jsx — Model cascade / early-exit routing. A cheap LINEAR
// model classifies every input and reports a confidence; inputs it is unsure about
// (confidence below a threshold) are ESCALATED to an expensive but accurate kNN
// model. Raising the threshold escalates more inputs -> higher accuracy but higher
// average cost. Two-moons data makes the linear model genuinely weak, so the
// cost/accuracy tradeoff is real. Both models are trained/run in JS.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, DemoButton, TextField,
} = window;

const W = 720, H = 440, BLUE = "#60a5fa", VIOLET = "#c084fc", GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", sigmoid = (v) => 1 / (1 + Math.exp(-v));
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, border = (x) => 0.62 * Math.sin(2.6 * x);
const LEVELS = Array.from({ length: 51 }, (_, i) => 0.5 + i / 100);
// The small model can draw only a straight line. The large one is a network with two hidden layers.
function build(seed) {
  const r = window.repeatableRandom(seed), mk = (n) => Array.from({ length: n }, () => { const x = [3 * r() - 1.5, 2.6 * r() - 1.3]; return { x, y: x[1] + 0.09 * gauss(r) > border(x[0]) ? 1 : 0 }; }), D = mk(700), T = mk(1500), w = [0, 0, 0]; for (let e = 0; e < 400; e++) { const g = [0, 0, 0]; for (const d of D) { const p = sigmoid(w[0] * d.x[0] + w[1] * d.x[1] + w[2]) - d.y; g[0] += p * d.x[0]; g[1] += p * d.x[1]; g[2] += p; } for (let i = 0; i < 3; i++) w[i] -= 3 * g[i] / D.length; }
  const net = window.tinyNet([2, 20, 20, 1], r); for (let s = 0; s < 900; s++) { for (let b = 0; b < 32; b++) { const d = D[(r() * D.length) | 0]; net.back([sigmoid(net.run([1.5 * d.x[0], 1.5 * d.x[1]])[0]) - d.y]); } net.step(0.006, 32); } const small = (x) => w[0] * x[0] + w[1] * x[1] + w[2], large = (x) => net.run([1.5 * x[0], 1.5 * x[1]])[0]; return { w, small, large, T: T.map((d) => ({ ...d, s: small(d.x), l: large(d.x) })) };
}
const sure = (s, boast) => { const p = sigmoid(s * (boast ? 6 : 1)); return Math.max(p, 1 - p); };

function ModelCascadeDemo() {
  const canvasRef = _useRef(null);
  const [cut, setCut] = _useState(0.75);
  const [price, setPrice] = _useState(20);
  const [boast, setBoast] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const m = _useMemo(() => build(seed), [seed]), rate = (c) => { let ok = 0, up = 0; for (const d of m.T) { const go = sure(d.s, boast) < c; if (go) up++; if (((go ? d.l : d.s) > 0) === !!d.y) ok++; } return { acc: ok / m.T.length, up: up / m.T.length, cost: 1 + price * up / m.T.length }; }, curve = _useMemo(() => LEVELS.map(rate), [m, boast, price]), now = rate(cut), only = _useMemo(() => ({ s: m.T.filter((d) => (d.s > 0) === !!d.y).length / m.T.length, l: m.T.filter((d) => (d.l > 0) === !!d.y).length / m.T.length }), [m]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const S = 392, X = (x) => (x + 1.5) / 3 * S, Y = (y) => 20 + (1.3 - y) / 2.6 * S * 0.86; write("BRIGHT BAND: THE SMALL MODEL IS UNSURE AND PASSES THE QUESTION ON", 0, 11); window.paintRGB(ctx, 0, 20, S, S * 0.86, (px, py) => { const x = [px / S * 3 - 1.5, 1.3 - py / (S * 0.86) * 2.6], s = m.small(x), go = sure(s, boast) < cut, v = go ? m.large(x) : s, c = v > 0 ? [192, 132, 252] : [96, 165, 250]; return c.map((q) => (go ? 24 + 0.4 * q : 8 + 0.14 * q)); }, 4); ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.beginPath(); for (let i = 0; i <= 80; i++) { const x = -1.5 + i * 3 / 80; ctx.lineTo(X(x), Y(border(x))); } ctx.stroke(); ctx.setLineDash([]);
    m.T.slice(0, 420).forEach((d) => { const go = sure(d.s, boast) < cut, ok = ((go ? d.l : d.s) > 0) === !!d.y; ctx.fillStyle = d.y ? VIOLET : BLUE; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(X(d.x[0]), Y(d.x[1]), 2.3, 0, 7); ctx.fill(); if (!ok) { ctx.strokeStyle = RED; ctx.lineWidth = 1.8; ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(X(d.x[0]), Y(d.x[1]), 5, 0, 7); ctx.stroke(); } }); ctx.globalAlpha = 1; write("dashed: the true border. red rings: wrong answers", 0, 372);
    [["answered by the small model", 1 - now.up, BLUE], ["passed on to the large one", now.up, AMBER]].forEach(([t, v, c], i) => { const y = 382 + i * 26; write(t, 0, y + 14, "#cbd5e1", "11px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(196, y, 156, 19); ctx.fillStyle = c; ctx.fillRect(196, y, 156 * v, 19); write(pct(v), 392, y + 14, "#e2e8f0", "600 11px JetBrains Mono, monospace", "right"); });
    write("RIGHT ANSWERS AND COST, FOR EVERY LIMIT", 424, 11); const lo = Math.floor(only.s * 20) / 20 - 0.05, top = 1 + price, a = window.drawAxes(ctx, [460, 28, W - 8, 290], { x: [0, top], y: [lo, 1], xTicks: window.niceTicks(0, top, 4), yTicks: window.niceTicks(lo, 1, 4), yFmt: pct, xLabel: "cost per question" }); ctx.strokeStyle = "rgba(148,163,184,0.7)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(a.sx(1), a.sy(only.s)); ctx.lineTo(a.sx(top), a.sy(only.l)); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = GREEN; ctx.lineWidth = 2.6; ctx.beginPath(); curve.forEach((q) => ctx.lineTo(a.sx(q.cost), a.sy(q.acc))); ctx.stroke(); [[1, only.s, BLUE, "small only"], [top, only.l, VIOLET, "large only"]].forEach(([x, y, c, t], i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(a.sx(x), a.sy(y), 5, 0, 7); ctx.fill(); write(t, a.sx(x) + (i ? -2 : 8), a.sy(y) + (i ? -9 : 13), c, "10px JetBrains Mono, monospace", i ? "right" : "left"); }); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(now.cost), a.sy(now.acc), 6, 0, 7); ctx.fill(); write("dashed: pass on at random", W - 10, 276, undefined, undefined, "right");
    write("HOW SURE IS THE SMALL MODEL?", 424, 330); const h = new Array(25).fill(0); m.T.forEach((d) => h[Math.min(24, ((sure(d.s, boast) - 0.5) * 50) | 0)]++); const mx = Math.max(...h), x0 = 460, bw = 252 / 25; h.forEach((v, i) => { ctx.fillStyle = 0.5 + (i + 0.5) / 50 < cut ? AMBER : BLUE; ctx.fillRect(x0 + i * bw + 0.5, 410 - 64 * v / mx, bw - 1, 64 * v / mx); }); const cx = x0 + (cut - 0.5) * 2 * 252; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, 340); ctx.lineTo(cx, 414); ctx.stroke(); write("50%", x0, 426); write("100%", x0 + 252, 426, undefined, undefined, "right");
  });

  const pc = (v) => (100 * v).toFixed(1) + "%", stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// PASS ON IF LESS SURE THAN" min={0.5} max={1} step={0.01} value={cut} onChange={setCut} help="At 0.5 the small model answers everything. At 1 everything goes to the large one." />
      <Slider label="// THE LARGE MODEL COSTS" min={5} max={50} step={5} value={price} onChange={setPrice} suffix=" times as much" tone="violet" />
      <Toggle label="// THE SMALL MODEL IS FAR TOO SURE" value={boast} onChange={setBoast} tone="violet" />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="RIGHT, BOTH TOGETHER" value={pc(now.acc)} accent={GREEN} />
        <StatReadout label="COST PER QUESTION" value={now.cost.toFixed(1)} accent={AMBER} />
        <StatReadout label="RIGHT, SMALL / LARGE" value={`${pc(only.s)} / ${pc(only.l)}`} accent="#94a3b8" />
        <StatReadout label="PASSED ON" value={Math.round(now.up * 100) + "%"} accent={AMBER} />
      </div>
      <Legend items={[{ color: BLUE, label: "small model answers" }, { color: AMBER, label: "passed on" }, { color: RED, label: "wrong" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Most questions are easy. It is a waste to give them all to the largest model. In a{" "}
        <b>cascade</b>, a small model answers first. Only if it is <b>unsure</b>, the question
        is passed on.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The small model makes its mistakes mostly where it is unsure: near its border.
        </DemoLI>
        <DemoLI>
          So a small share of expensive calls removes a large share of the mistakes. The curve
          rises <b>steeply</b> at first.
        </DemoLI>
        <DemoLI>
          Passing on at random gives the dashed line. The gap between the two is what the
          confidence is worth.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The whole idea depends on a small model that <b>knows when it does not know</b>. If it is
        too sure of itself, almost nothing is passed on. Then the limit must be set again, or
        the model calibrated.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Cascades and early exit are everywhere in real serving: a small model
        fielding most queries and escalating only the hard ones to a frontier model,
        early-exit transformers that stop at a shallow layer when confident, and the
        cascade of ever-costlier stages in the classic Viola-Jones face detector. It
        is the same spend-compute-only-where-needed instinct as{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/moe/`}>mixture-of-experts</a>{" "}
        routing and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/speculative-decoding/`}>speculative decoding</a>,
        just at the level of whole models instead of layers or tokens.
      </DemoP>
      <DemoP>
        The catch is that a cascade is only as good as its router:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Deferring on confidence assumes the confidence means something, which ties
          it to calibration and to{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/conformal/`}>conformal</a>{" "}
          uncertainty.
        </DemoLI>
        <DemoLI>
          A confidently wrong cheap model routes hard cases straight to the cheap,
          wrong answer.
        </DemoLI>
        <DemoLI>
          In production you also balance this against{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/batching/`}>batching</a>{" "}
          and latency, because escalation adds a second model hop to the tail.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Model Cascade (Early-Exit)"
      subtitle="A cheap model answers the easy questions and passes on the hard ones."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The small model can draw only a straight border. In the bright band it is unsure, so these questions go to the large model. The green curve shows for every limit how many answers are right and what they cost.",
  tries: [
    { ask: "How much does a little help bring?",
      set: { "// PASS ON IF LESS SURE THAN": 0.75 }, do: [], after: 700, check: ["RIGHT, BOTH TOGETHER > 91", "PASSED ON < 25"],
      see: "17% passed on, and more than half of the gap to the large model is closed.",
      why: "The mistakes of the small model are not spread evenly. They are near its border, exactly where it is unsure." },
    { ask: "Do you ever need the large model alone?",
      set: { "// PASS ON IF LESS SURE THAN": 0.9 }, do: [], after: 700, check: ["RIGHT, BOTH TOGETHER > 95", "COST PER QUESTION < 10"],
      see: "As good as the large model, for less than half of its price.",
      why: "Where the small model is very sure, it is nearly always right. Asking the large one there changes nothing." },
    { ask: "What if the small model is too sure of itself?",
      set: { "// THE SMALL MODEL IS FAR TOO SURE": true, "// PASS ON IF LESS SURE THAN": 0.75 }, do: [], after: 700, check: ["PASSED ON < 5", "RIGHT, BOTH TOGETHER < 90"],
      see: "Only 2% are passed on, and the result is hardly better than the small model.",
      why: "It says 99% almost everywhere. The order of its doubts is still right, but the limit of 75% no longer means anything." },
  ],
  math: [String.raw`\text{cost} = c_{\text{small}} + P(\text{conf} < \tau)\; c_{\text{large}}`, "τ is the limit. Every question pays for the small model, and only the unsure ones pay for the large one as well."],
  trap: "Choosing the limit once and keeping it. When the questions change, the share that is passed on changes too, and with it the bill.",
  say: "A cascade sends each request to a cheap model first and escalates when the confidence is low. It works only if the confidence is calibrated, or at least ranks the mistakes well. I choose the threshold on validation data from the cost-quality curve and monitor the escalation rate in production.",
};

window.mountDemo(<ModelCascadeDemo />);
