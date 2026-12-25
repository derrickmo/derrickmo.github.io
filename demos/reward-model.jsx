// demos/reward-model.jsx — learning a reward function from pairwise preferences
// with the Bradley-Terry model. This is the reward model at the heart of RLHF.
//
// Setup: each "response" is a point in a 2D feature space. A hidden TRUE reward
// r*(p) (a Gaussian bump around an ideal response) decides which of two responses
// a human prefers, with Bradley-Terry noise:
//     P(a ≻ b) = sigmoid( beta * ( r*(a) - r*(b) ) ).
// We never see r*. We only see preference labels. The reward MODEL r_theta(p) is
// a small MLP (2 -> H -> 1, manual backprop) trained to make the preferred
// response score higher, by minimizing the Bradley-Terry loss
//     L = -log sigmoid( r_theta(chosen) - r_theta(rejected) ).
//
// The heatmap is the model's learned reward field; the dots are responses colored
// by their TRUE reward (the ground truth). As training proceeds, the bright region
// of the heatmap should migrate to sit over the high-true-reward dots, and the
// model's best pick (violet ring) should converge to the true ideal (green ring).
// Flip "SHOW TRUE FIELD" to compare the model against ground truth directly.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle, SegmentedControl,
} = window;

const W = 720, H = 452, P0 = 300, HID = 16, BEST = [0.35, 0.3], NC = 60;
const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const gauss = (r) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const truth = (x, y) => Math.exp(-((x - BEST[0]) ** 2 + (y - BEST[1]) ** 2) / 0.45);
function newRun(seed, area) {
  const r = window.repeatableRandom(seed), cand = Array.from({ length: NC }, () => { for (;;) { const x = r() * 1.9 - 0.95, y = r() * 1.9 - 0.95; if (area === "all" || x + y < 0.1) return { x, y, t: truth(x, y) }; } });
  return { r, cand, net: { W: Array.from({ length: HID }, () => [gauss(r) * 1.4, gauss(r) * 1.4]), b: Array.from({ length: HID }, () => gauss(r) * 0.8), V: Array.from({ length: HID }, () => gauss(r) * 0.2) }, pairs: 0, hist: [], last: [] };
}
const score = (n, x, y) => n.V.reduce((s, v, j) => s + v * Math.tanh(n.W[j][0] * x + n.W[j][1] * y + n.b[j]), 0);
// Eight comparisons: a person picks the better answer, the model is asked to agree.
function learn(m, { beta, lr }) {
  const { net, cand, r } = m, gW = net.W.map(() => [0, 0]), gb = net.b.map(() => 0), gV = net.V.map(() => 0); m.last = [];
  const back = (p, g) => { for (let j = 0; j < HID; j++) { const h = Math.tanh(net.W[j][0] * p.x + net.W[j][1] * p.y + net.b[j]), d = g * net.V[j] * (1 - h * h); gV[j] += g * h; gW[j][0] += d * p.x; gW[j][1] += d * p.y; gb[j] += d; } };
  for (let k = 0; k < 8; k++) { const a = cand[(r() * NC) | 0]; let b = a; while (b === a) b = cand[(r() * NC) | 0]; const [w, l] = r() < sigmoid(beta * (a.t - b.t)) ? [a, b] : [b, a], g = (sigmoid(score(net, w.x, w.y) - score(net, l.x, l.y)) - 1) / 8; back(w, g); back(l, -g); m.last.push([w, l]); }
  for (let j = 0; j < HID; j++) { net.V[j] -= lr * gV[j]; net.b[j] -= lr * gb[j]; net.W[j][0] -= lr * gW[j][0]; net.W[j][1] -= lr * gW[j][1]; } m.pairs += 8;
}
function judge(m) {
  const s = m.cand.map((c) => score(m.net, c.x, c.y)); let ok = 0, n = 0; for (let i = 0; i < NC; i++) for (let j = 0; j < i; j++) { n++; if ((s[i] > s[j]) === (m.cand[i].t > m.cand[j].t)) ok++; }
  let fav = null, bs = -Infinity; for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) { const x = -1 + i / 20, y = -1 + j / 20, v = score(m.net, x, y); if (v > bs) { bs = v; fav = [x, y]; } } return { acc: ok / n, fav, quality: truth(...fav) };
}

function RewardModelDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [area, setArea] = _useState("all");
  const [beta, setBeta] = _useState(6);
  const [lr, setLr] = _useState(0.4);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = seed + area; if (!run.current || run.current.key !== key) { run.current = newRun(seed, area); run.current.key = key; }
  const m = run.current, now = judge(m), go = (n) => { for (let i = 0; i < n; i++) { learn(run.current, { beta, lr }); if (run.current.pairs % 80 === 0) { const j = judge(run.current); run.current.hist.push([j.acc, j.quality]); } } };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const G = 50, val = []; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) val.push(score(m.net, -1 + (i + 0.5) / G * 2, 1 - (j + 0.5) / G * 2)); const lo = Math.min(...val), hi = Math.max(...val);
    const pal = (t) => [10 + 170 * t, 16 + 90 * t * t + 60 * t, 50 + 190 * Math.sqrt(t)], paint = (ox, f) => { const o = document.createElement("canvas"); o.width = o.height = G; window.paintPixels(o.getContext("2d"), G, G, 1, (k) => pal(f(k))); ctx.imageSmoothingEnabled = true; ctx.drawImage(o, ox, 20, P0, P0); };
    const X = (ox, x) => ox + (x + 1) / 2 * P0, Y = (y) => 20 + (1 - y) / 2 * P0, R = W - P0;
    paint(0, (k) => truth(-1 + (k % G + 0.5) / G * 2, 1 - (((k / G) | 0) + 0.5) / G * 2)); paint(R, (k) => (hi - lo < 1e-6 ? 0.3 : (val[k] - lo) / (hi - lo)));
    write("WHAT PEOPLE REALLY LIKE. THE MODEL NEVER SEES THIS", 0, 11); write("WHAT THE REWARD MODEL BELIEVES", R, 11);
    for (const ox of [0, R]) for (const c of m.cand) { ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.beginPath(); ctx.arc(X(ox, c.x), Y(c.y), 2.4, 0, 7); ctx.fill(); }
    for (const [w, l] of m.last.slice(0, 4)) { ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(0, w.x), Y(w.y)); ctx.lineTo(X(0, l.x), Y(l.y)); ctx.stroke(); for (const [p, c] of [[w, "#34d399"], [l, "#f87171"]]) { ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(0, p.x), Y(p.y), 5, 0, 7); ctx.stroke(); } }
    const star = (x, y, c) => { ctx.fillStyle = c; ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 4.5 : 11; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); ctx.stroke(); }; if (m.pairs) for (const ox of [0, R]) star(X(ox, now.fav[0]), Y(now.fav[1]), "#fbbf24");
    write("each dot is", 316, 60, "#cbd5e1", "10px JetBrains Mono, monospace"); write("an answer", 316, 74, "#cbd5e1", "10px JetBrains Mono, monospace"); star(324, 112, "#fbbf24"); write("the answer the", 316, 138, "#fbbf24", "10px JetBrains Mono, monospace"); write("model likes", 316, 152, "#fbbf24", "10px JetBrains Mono, monospace"); write("best", 316, 166, "#fbbf24", "10px JetBrains Mono, monospace");
    const n = Math.max(60, m.hist.length), a = window.drawAxes(ctx, [36, 350, W - 6, H - 30], { x: [0, n * 80], y: [0, 100], xTicks: window.niceTicks(0, n * 80, 5), xFmt: (v) => v.toLocaleString(), yTicks: [0, 50, 100], yFmt: (v) => v + "%", xLabel: "comparisons" }); write("AGREES WITH PEOPLE (BLUE) AND REAL QUALITY OF ITS FAVORITE (YELLOW)", 0, 338); [["#60a5fa", 0], ["#fbbf24", 1]].forEach(([c, k]) => { ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); m.hist.forEach((h, i) => ctx.lineTo(a.sx((i + 1) * 80), a.sy(100 * h[k]))); ctx.stroke(); });
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const n = due(t, 60); go(n); if (n) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, beta, lr, key]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(1000); setTick((v) => v + 1); }}>8000 PAIRS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">NEW START</DemoButton>
      </div>
      <SegmentedControl label="// ANSWERS SHOWN TO PEOPLE" value={area} onChange={(v) => { setRunning(false); setArea(v); }} options={[{ value: "all", label: "All kinds" }, { value: "part", label: "Only weaker ones" }]}
        help="Which answers are compared. In the second case nobody has ever rated anything in the upper right." />
      <Slider label="// HOW CLEAR THE CHOICES ARE" min={0} max={20} step={1} value={beta} onChange={setBeta} help="High: people always pick the better answer. 0: they choose at random." />
      <Slider label="// LEARNING RATE" min={0.1} max={1} step={0.1} value={lr} onChange={setLr} tone="violet" help="Step size of the reward model." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="COMPARISONS" value={m.pairs.toLocaleString()} />
        <StatReadout label="AGREES WITH PEOPLE" value={Math.round(now.acc * 100) + "%"} accent="#60a5fa" />
        <StatReadout label="REAL QUALITY OF ITS FAVORITE" value={m.pairs ? Math.round(now.quality * 100) + "%" : "—"} accent={now.quality > 0.7 ? "#34d399" : "#f87171"} />
      </div>
      <Legend items={[{ color: "#34d399", label: "preferred" }, { color: "#f87171", label: "rejected" }, { color: "#fbbf24", label: "the model's favorite" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        People find it hard to grade an answer with a number, but easy to say which of two is
        better. A <b>reward model</b> turns many such choices into a score. A chat model is
        then trained to get a high score.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The model learns only from <b>differences</b>: the preferred answer has to score
          higher than the rejected one. The absolute numbers have no meaning.
        </DemoLI>
        <DemoLI>
          It can also score answers <b>nobody has compared</b>. There it guesses, by
          continuing the trend.
        </DemoLI>
        <DemoLI>
          The chat model looks for the highest score, so it goes exactly where the guesses
          are too high. This is <b>reward hacking</b>.
        </DemoLI>
      </DemoUL>
      <DemoP>
        That is why agreement on known answers is not enough. In practice the chat model is
        kept close to its starting point, and new comparisons are collected where it
        actually goes.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is step two of RLHF. Step one is pretraining; step two trains a reward
        model on human preference pairs exactly like this; step three optimizes the
        language model against that reward with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/policy-gradient/`} style={{ color: "#a855f7" }}>policy
        gradient</a> /{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/actor-critic/`} style={{ color: "#a855f7" }}>PPO</a>.
        The reward model you're training here is the scalar signal those policy methods maximize. For an LLM the "responses" are token sequences and the
        2D plane is a stand-in for the model's representation space.
      </DemoP>
      <DemoP>
        Two real-world wrinkles live in this picture. <b>Reward hacking
        (Goodhart):</b> the policy optimizes r_theta, not r*, so it races toward any
        spot where the learned field is wrongly bright, which is why RLHF needs a KL penalty keeping the policy near the base model. And <b>DPO</b> skips the
        explicit reward model entirely: it shows the same Bradley-Terry objective
        can be rearranged to update the policy directly from preference pairs, no
        separate reward network or RL loop required.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Reward Model (RLHF)"
      subtitle="Learning a score from choices, and what happens outside the data"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/fine-tuning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Every point of the square is a possible answer. Brighter means better.","On the left is what people really like. On the right is what the model has learned.","The star is the answer that the model likes best."],
  tries: [
    { ask: "Is choosing between two answers enough?",
      set: {  }, do: ["8000 PAIRS"], after: 500, check: ["AGREES WITH PEOPLE > 75", "REAL QUALITY OF ITS FAVORITE > 75"],
      see: "The right picture looks like the left one, and the star sits in the bright area.",
      why: "Each choice says only which of two scores should be higher. Thousands of them together fix the whole order." },
    { ask: "What if people never see the best answers?",
      set: { "// ANSWERS SHOWN TO PEOPLE": "Only weaker ones" }, do: ["8000 PAIRS"], after: 500, check: ["AGREES WITH PEOPLE > 75", "REAL QUALITY OF ITS FAVORITE < 80"],
      see: "The model agrees well on the known answers. Still, its favorite lies far outside, past the really good ones.",
      why: "In the data, further to the upper right was always better. The model continues the trend into an area nobody has rated." },
    { ask: "What if people choose at random?",
      set: { "// HOW CLEAR THE CHOICES ARE": 0 }, do: ["8000 PAIRS"], after: 500, check: ["AGREES WITH PEOPLE < 75"],
      see: "The picture on the right has little to do with the left one.",
      why: "There is nothing to learn from random choices. The model still gives every answer a score and looks just as sure." },
  ],
  math: [String.raw`P(a \succ b) = \sigma\big(r_\theta(a) - r_\theta(b)\big), \qquad L = -\log \sigma\big(r_\theta(\text{chosen}) - r_\theta(\text{rejected})\big)`, "The larger the difference between the two scores, the surer the model is about the choice."],
  trap: "Judging a reward model only by its accuracy on held-out comparisons. They come from the same data. What counts is how it behaves on the answers that the optimized model will produce.",
  say: "The score is only a stand-in for what people want. Under strong optimization the score goes on rising while real quality falls. That is Goodhart's law, and a KL penalty or fresh labels help against it.",
};

window.mountDemo(<RewardModelDemo />);
