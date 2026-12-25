// demos/bandit.jsx — multi-armed bandit: ε-greedy vs UCB vs Thompson sampling.
// Real Bernoulli rewards; tracks estimates, cumulative regret, % optimal.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const W = 720, H = 440, CHANGE = 500, LIMIT = 3000;
const FIRST = [0.35, 0.6, 0.2, 0.75, 0.45, 0.3];
const NAMES = { eg: "ε-greedy", ucb: "UCB", ts: "Thompson" }, COLS = { eg: "#60a5fa", ucb: "#fbbf24", ts: "#c084fc" }, KEYS = ["eg", "ucb", "ts"];

function gaussOf(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function gammaOf(r, k) { // Marsaglia and Tsang, for k >= 1
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) { let x, v; do { x = gaussOf(r); v = 1 + c * x; } while (v <= 0); v = v * v * v; const u = r(); if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; }
}
const betaOf = (r, a, b) => { const x = gammaOf(r, a), y = gammaOf(r, b); return x / (x + y); };

function makeGame(k, seed) {
  const r = window.repeatableRandom(seed * 13 + 5), p = seed === 0 && k === 6 ? FIRST.slice() : Array.from({ length: k }, () => 0.1 + 0.7 * r());
  return { p, t: 0, runs: Object.fromEntries(KEYS.map((s, i) => [s, { r: window.repeatableRandom(seed * 7 + i + 1), n: p.map(() => 0), s: p.map(() => 0), total: p.map(() => 0), lost: 0, hist: [0], best: [], last: -1 }])) };
}
function choose(key, a, eps) {
  const { r, n, s } = a, k = n.length; let b = 0, bv = -Infinity; const N = n.reduce((x, y) => x + y, 0) + 1;
  if (key === "eg" && r() < eps) return (r() * k) | 0;
  for (let i = 0; i < k; i++) { const v = key === "ts" ? betaOf(r, 1 + s[i], 1 + n[i] - s[i]) : n[i] < 1e-3 ? Infinity : s[i] / n[i] + (key === "ucb" ? Math.sqrt(2 * Math.log(Math.max(1, N)) / n[i]) : 0); if (v > bv) { bv = v; b = i; } }
  return b;
}
function pull(g, eps, change, forget) {
  if (change && g.t === CHANGE) { const hi = g.p.indexOf(Math.max(...g.p)), lo = g.p.indexOf(Math.min(...g.p)); g.p[hi] = 0.1; g.p[lo] = 0.9; }
  const top = Math.max(...g.p); g.t++;
  for (const key of KEYS) { const a = g.runs[key], i = choose(key, a, eps); if (forget) for (let j = 0; j < a.n.length; j++) { a.n[j] *= 0.98; a.s[j] *= 0.98; } a.n[i]++; a.total[i]++; if (a.r() < g.p[i]) a.s[i]++; a.lost += top - g.p[i]; a.hist.push(a.lost); a.best.push(g.p[i] === top); a.last = i; }
}

function BanditDemo() {
  const canvasRef = _useRef(null), game = _useRef(null);
  const [k, setK] = _useState(6);
  const [seed, setSeed] = _useState(0);
  const [strategy, setStrategy] = _useState("eg");
  const [eps, setEps] = _useState(0.1);
  const [change, setChange] = _useState(false);
  const [forget, setForget] = _useState(false);
  const [running, setRunning] = _useState(false);
  const [, setTick] = _useState(0);
  const key = [k, seed, eps, change, forget].join("/"); if (!game.current || game.current.key !== key) { game.current = makeGame(k, seed); game.current.key = key; }
  const g = game.current, me = g.runs[strategy], recent = me.best.slice(-100);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const top = Math.max(...g.p), a = window.drawAxes(ctx, [36, 28, W - 6, 178], { x: [0, k], y: [0, 1], xTicks: [], yTicks: [0, 0.5, 1], yFmt: (v) => v * 100 + "%" }), cw = a.sx(1) - a.sx(0);
    write(`HOW OFTEN EACH MACHINE PAYS: TRUTH (LINE) AND WHAT ${NAMES[strategy].toUpperCase()} BELIEVES (BAR)`, 0, 11);
    g.p.forEach((p, i) => {
      const x = a.sx(i) + cw * 0.22, w = cw * 0.56, n = me.n[i], est = n > 0.01 ? me.s[i] / n : 0, best = p === top, sd = n > 0.01 ? Math.sqrt(Math.max(0.02, est * (1 - est)) / Math.max(1, n)) : 0;
      ctx.fillStyle = COLS[strategy]; ctx.globalAlpha = i === me.last ? 1 : 0.6; ctx.fillRect(x, a.sy(est), w, 178 - a.sy(est)); ctx.globalAlpha = 1;
      if (n > 0.01) { ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x + w / 2, a.sy(Math.min(1, est + 2 * sd))); ctx.lineTo(x + w / 2, a.sy(Math.max(0, est - 2 * sd))); ctx.stroke(); }
      ctx.strokeStyle = best ? "#34d399" : "#f87171"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 6, a.sy(p)); ctx.lineTo(x + w + 6, a.sy(p)); ctx.stroke();
      write((best ? "best machine" : "machine " + (i + 1)), x + w / 2, 194, best ? "#34d399" : "#94a3b8", undefined, "center"); write(me.total[i].toLocaleString() + " pulls", x + w / 2, 208, "#e2e8f0", "10px JetBrains Mono, monospace", "center");
    });
    const N = Math.max(1000, g.t), mx = Math.max(20, ...KEYS.map((s) => g.runs[s].lost)) * 1.1, b = window.drawAxes(ctx, [36, 254, W - 6, H - 32], { x: [0, N], y: [0, mx], xTicks: window.niceTicks(0, N, 5), yTicks: window.niceTicks(0, mx, 4), xLabel: "pulls" });
    write("REWARD LOST SO FAR, COMPARED WITH ALWAYS PULLING THE BEST MACHINE", 0, 238);
    if (change) { ctx.strokeStyle = "#f87171"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(b.sx(CHANGE), 254); ctx.lineTo(b.sx(CHANGE), H - 32); ctx.stroke(); ctx.setLineDash([]); write("machines change", b.sx(CHANGE) + 5, 264, "#fca5a5"); }
    for (const s of KEYS) { const h = g.runs[s].hist, st = Math.max(1, (h.length / 500) | 0); ctx.strokeStyle = COLS[s]; ctx.globalAlpha = s === strategy ? 1 : 0.55; ctx.lineWidth = s === strategy ? 3 : 1.6; ctx.beginPath(); for (let i = 0; i < h.length; i += st) ctx.lineTo(b.sx(i), b.sy(h[i])); ctx.stroke(); ctx.globalAlpha = 1; }
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const g = game.current, n = due(t, 150); for (let i = 0; i < n && g.t < LIMIT; i++) pull(g, eps, change, forget); if (n) setTick((v) => v + 1); if (g.t >= LIMIT) { setRunning(false); return; } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, eps, change, forget]);

  const many = (n) => { for (let i = 0; i < n && g.t < LIMIT; i++) pull(g, eps, change, forget); setTick((v) => v + 1); };
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// SHOW" value={strategy} onChange={setStrategy} options={KEYS.map((s) => ({ value: s, label: NAMES[s] }))} help="All three play the same machines at the same time. Choose whose beliefs you want to see." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); many(1); }}>PULL ONCE</DemoButton>
        <DemoButton onClick={() => { setRunning(false); many(1000); }} tone="violet">1000 PULLS</DemoButton>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { setRunning(false); game.current = null; setTick((v) => v + 1); }}>RESET</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((s) => s + 1); }}>NEW MACHINES</DemoButton>
      </div>
      <Slider label="// RANDOM PULLS ε" min={0} max={1} step={0.02} value={eps} onChange={setEps} help="Only for ε-greedy: how often it pulls any machine at random." />
      <Slider label="// MACHINES" min={3} max={10} value={k} onChange={setK} tone="violet" help="More machines need more exploring, so more is lost." />
      <Toggle label="// MACHINES CHANGE AFTER 500" checked={change} onChange={setChange} help="After 500 pulls the best machine becomes the worst and the worst one the best." />
      <Toggle label="// FORGET OLD RESULTS" checked={forget} onChange={setForget} help="Old results count 2% less with every pull, so only about the last 50 matter." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="PULLS" value={g.t.toLocaleString()} />
        <StatReadout label="BEST MACHINE, LAST 100" value={recent.length ? Math.round(100 * recent.filter(Boolean).length / recent.length) + "%" : "—"} accent="#34d399" />
        <StatReadout label="LOST BY ε-GREEDY" value={g.runs.eg.lost.toFixed(0)} accent={COLS.eg} />
        <StatReadout label="LOST BY UCB" value={g.runs.ucb.lost.toFixed(0)} accent={COLS.ucb} />
        <StatReadout label="LOST BY THOMPSON" value={g.runs.ts.lost.toFixed(0)} accent={COLS.ts} />
      </div>
      <Legend items={KEYS.map((s) => ({ color: COLS[s], label: NAMES[s] }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Each slot machine pays with a fixed probability that you do not know. You learn
        about a machine only by pulling it. So every pull is a decision: use the machine that
        looks best (<b>exploit</b>), or find out more about another one (<b>explore</b>).
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>ε-greedy</b> takes the best-looking machine and now and then a random one. It
          never stops wasting pulls, so its curve keeps rising.
        </DemoLI>
        <DemoLI>
          <b>UCB</b> adds a bonus to machines it knows little about. It explores
          systematically, but quite a lot.
        </DemoLI>
        <DemoLI>
          <b>Thompson sampling</b> draws a random guess from its belief about each machine
          and takes the highest. Clear losers are drawn high less and less often.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The lower chart shows the <b>regret</b>: what was lost compared with someone who knew
        the best machine from the start. A good strategy makes this curve flat. One run
        depends on luck, so press New machines a few times before you judge.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The multi-armed bandit is the cleanest statement of the explore-exploit
        dilemma, and it is deployed wherever decisions must be made online with
        feedback: A/B testing, where bandits beat fixed splits by shifting traffic to
        winners sooner, ad and content selection, recommendation, clinical-trial
        design and hyperparameter search. Thompson sampling and UCB in particular are
        production-grade methods, not toys.
      </DemoP>
      <DemoP>
        It is also the simplest reinforcement-learning problem, one state and an
        immediate reward, so the machinery here scales up directly:
      </DemoP>
      <DemoUL>
        <DemoLI>ε-greedy is the standard exploration rule in Q-learning and DQN.</DemoLI>
        <DemoLI>UCB-style bonuses power the tree search in AlphaZero, as PUCT.</DemoLI>
        <DemoLI>
          "Minimize cumulative <b>regret</b>" is the yardstick for online learning
          broadly. Learn to read the regret curve and you have the core metric of the
          whole field.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Multi-Armed Bandit"
      subtitle="Six slot machines, three strategies. How much do you lose until you know which one is best?"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the lines show how often each machine really pays, the bars what the chosen strategy believes, with its uncertainty. Bottom: what each of the three strategies has lost so far.",
  tries: [
    { ask: "Pull 1,000 times. Whose curve becomes flat first?",
      set: { "// RANDOM PULLS ε": 0.1, "// MACHINES": 6, "// MACHINES CHANGE AFTER 500": false, "// FORGET OLD RESULTS": false }, do: ["RESET", "1000 PULLS"], after: 300, check: ["LOST BY THOMPSON < 60", "LOST BY UCB > 60"],
      see: "Thompson sampling. ε-greedy keeps rising steadily, and UCB loses the most here.",
      why: "ε-greedy wastes 10% of the pulls forever. UCB is careful and tests the weak machines for a long time." },
    { ask: "After 500 pulls the best machine becomes the worst.",
      set: { "// SHOW": "ε-greedy", "// RANDOM PULLS ε": 0.1, "// MACHINES": 6, "// MACHINES CHANGE AFTER 500": true, "// FORGET OLD RESULTS": false }, do: ["RESET", "1000 PULLS", "1000 PULLS"], after: 300, check: ["LOST BY ε-GREEDY > 200"],
      see: "ε-greedy holds on to the old favorite for hundreds of pulls.",
      why: "It averages over everything it has ever seen. The good old results outweigh the bad new ones." },
    { ask: "Let old results fade.",
      set: { "// SHOW": "ε-greedy", "// RANDOM PULLS ε": 0.1, "// MACHINES": 6, "// MACHINES CHANGE AFTER 500": true, "// FORGET OLD RESULTS": true }, do: ["RESET", "1000 PULLS", "1000 PULLS"], after: 300, check: ["LOST BY ε-GREEDY < 250", "LOST BY UCB > 300"],
      see: "ε-greedy adapts much faster. UCB gets worse.",
      why: "With only about 50 remembered pulls, UCB is never sure of anything and explores all the time. Its bonus would have to be smaller." },
  ],
  math: [String.raw`\text{UCB}_i=\hat\mu_i+\sqrt{\frac{2\ln t}{n_i}},\qquad \text{regret}=\sum_t(\mu^*-\mu_{a_t})`, "UCB: the average so far plus a bonus that shrinks with the number of pulls n. Regret adds up what was lost against the best machine μ*."],
  trap: "Comparing strategies on a single run. Luck decides a lot. Average over many runs and many sets of machines.",
  say: "Bandits balance exploration and exploitation when feedback is immediate. Thompson sampling is my default: easy, strong, and it copes with delayed feedback. Compared with an A/B test, a bandit loses less during the experiment but makes a clean estimate of the difference harder. If the world drifts, I discount or use a sliding window.",
};

window.mountDemo(<BanditDemo />);
