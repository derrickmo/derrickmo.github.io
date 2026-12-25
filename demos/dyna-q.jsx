// demos/dyna-q.jsx — Dyna-Q: model-based planning on top of Q-learning
// (Sutton & Barto, Example 8.1, the Dyna maze).
//
// Two agents learn the same maze in parallel. Both do ordinary Q-learning from
// real steps. The Dyna-Q agent ALSO learns a one-step model — it simply remembers
// (s,a) -> (r, s') for every transition it has seen — and after each real step it
// performs n PLANNING updates: sample a remembered (s,a), look up the model, and
// apply the same Q-learning update to that imagined transition. Planning replays
// experience to propagate the goal's value across the whole maze without taking
// more real steps, so Dyna-Q reaches the optimal path in far fewer episodes than
// the model-free (n=0) agent. Everything is a real tabular Dyna-Q run.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle,
} = window;

const COLS = 9, ROWS = 6, CELL = 38, W = 720, H = 430, RX = W - COLS * CELL, TOP = 20, CHANGE = 30, CROWD = 20;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up,right,down,left
const START = 2 * COLS, GOAL = 8, WALLS = [[2, 1], [2, 2], [2, 3], [5, 4], [7, 0], [7, 1], [7, 2]].map(([x, y]) => y * COLS + x), EXTRA = 3 * COLS + 7;
const wallsOf = (blocked) => new Set(blocked ? [...WALLS, EXTRA] : WALLS);
const step = (walls, i, a) => { const x = i % COLS + DIRS[a][0], y = ((i / COLS) | 0) + DIRS[a][1], j = y * COLS + x; return x < 0 || y < 0 || x >= COLS || y >= ROWS || walls.has(j) ? i : j; };
const pick = (q, eps, r) => { if (r() < eps) return (r() * 4) | 0; const m = Math.max(...q), b = [0, 1, 2, 3].filter((a) => q[a] === m); return b[(r() * b.length) | 0]; };
const agent = (seed) => ({ Q: Array.from({ length: ROWS * COLS }, () => [0, 0, 0, 0]), model: new Map(), keys: [], i: START, n: 0, real: 0, hist: [], r: window.repeatableRandom(seed) });

function act(s, plan, walls, { alpha, eps }) {
  const { Q, r } = s, learn = (i, a, rew, j) => { Q[i][a] += alpha * (rew + (j === GOAL ? 0 : 0.95 * Math.max(...Q[j])) - Q[i][a]); };
  const i = s.i, a = pick(Q[i], eps, r), j = step(walls, i, a), rew = j === GOAL ? 1 : 0; learn(i, a, rew, j); s.n++; s.real++;
  // remember what happened, then practice in the head
  const k = i * 4 + a; if (!s.model.has(k)) s.keys.push(k); s.model.set(k, [rew, j]); for (let p = 0; p < plan; p++) { const k = s.keys[(r() * s.keys.length) | 0], [q, z] = s.model.get(k); learn((k / 4) | 0, k % 4, q, z); }
  s.i = j; if (j === GOAL || s.n >= 2000) { s.hist.push(s.n); s.i = START; s.n = 0; }
}

function DynaQDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [plan, setPlan] = _useState(10);
  const [alpha, setAlpha] = _useState(0.5);
  const [eps, setEps] = _useState(0.1);
  const [change, setChange] = _useState(false);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = seed + "/" + plan + "/" + change; if (!run.current || run.current.key !== key) run.current = { key, groups: [0, 1].map(() => Array.from({ length: CROWD }, (_, k) => agent(seed * 100 + k))) };
  const groups = run.current.groups, two = groups.map((g) => g[0]), done = Math.min(...groups.flat().map((s) => s.hist.length)), mean = groups.map((g) => Array.from({ length: done }, (_, i) => g.reduce((a, s) => a + s.hist[i], 0) / CROWD)), P = { alpha, eps }, blocked = (s) => change && s.hist.length >= CHANGE;
  const upTo = (goal) => run.current.groups.forEach((g, k) => g.forEach((s) => { while (s.hist.length < goal) act(s, k ? 0 : plan, wallsOf(blocked(s)), P); }));

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    two.forEach((s, k) => {
      const ox = k ? RX : 0, walls = wallsOf(blocked(s)); write(k ? "LEARNS ONLY FROM REAL STEPS" : `PRACTICES ${plan} STEPS IN ITS HEAD AFTER EACH REAL ONE`, ox, 11, k ? "#cbd5e1" : "#c084fc");
      for (let i = 0; i < ROWS * COLS; i++) { const x = ox + i % COLS * CELL, y = TOP + ((i / COLS) | 0) * CELL, q = s.Q[i], v = Math.max(...q), cx = x + CELL / 2, cy = y + CELL / 2; ctx.fillStyle = walls.has(i) ? (i === EXTRA ? "#b45309" : "#475569") : i === GOAL ? "#34d399" : `rgba(168,85,247,${0.05 + 0.75 * Math.min(1, v)})`; ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2); if (i === GOAL) write("goal", cx, cy + 3, "#052e1f", "600 9px JetBrains Mono, monospace", "center"); else if (i === START) write("start", cx, y + 9, "#e2e8f0", "8px JetBrains Mono, monospace", "center"); else if (!walls.has(i) && v > 1e-6) { const [dx, dy] = DIRS[q.indexOf(v)]; ctx.strokeStyle = ctx.fillStyle = "rgba(241,245,249,0.8)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx - dx * 8, cy - dy * 8); ctx.lineTo(cx + dx * 5, cy + dy * 5); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + dx * 10, cy + dy * 10); ctx.lineTo(cx + dx * 4 + dy * 4, cy + dy * 4 + dx * 4); ctx.lineTo(cx + dx * 4 - dy * 4, cy + dy * 4 - dx * 4); ctx.fill(); } }
      ctx.fillStyle = "#fbbf24"; ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ox + (s.i % COLS + 0.5) * CELL, TOP + (((s.i / COLS) | 0) + 0.5) * CELL + (s.i === START ? 5 : 0), 7, 0, 7); ctx.fill(); ctx.stroke();
    });
    const n = Math.max(40, done), a = window.drawAxes(ctx, [36, 284, W - 6, H - 26], { x: [1, n], y: [1, 3.3], xTicks: window.niceTicks(0, n, 6).filter((v) => v > 0), yTicks: [1, 2, 3], yFmt: (v) => 10 ** v, xLabel: "episode" }); write("REAL STEPS TO THE GOAL, AVERAGE OF 20 AGENTS EACH", 0, 270);
    if (change) { ctx.strokeStyle = "#f59e0b"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.sx(CHANGE), 284); ctx.lineTo(a.sx(CHANGE), H - 26); ctx.stroke(); ctx.setLineDash([]); write("way blocked", a.sx(CHANGE) + 5, 294, "#fbbf24"); }
    mean.forEach((h, k) => { ctx.strokeStyle = k ? "#94a3b8" : "#c084fc"; ctx.lineWidth = 2.2; ctx.beginPath(); h.forEach((v, i) => ctx.lineTo(a.sx(i + 1), a.sy(Math.max(1, Math.log10(v))))); ctx.stroke(); });
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const n = due(t, 200); for (let i = 0; i < n; i++) run.current.groups.forEach((g, k) => g.forEach((s) => act(s, k ? 0 : plan, wallsOf(blocked(s)), P))); if (n) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, plan, alpha, eps, change, seed]);

  const sum = (h, i) => (h.length >= i + 10 ? Math.round(h.slice(i, i + 10).reduce((a, b) => a + b, 0)).toLocaleString() + " steps" : "—");
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); upTo(done + 10); setTick((v) => v + 1); }}>10 EPISODES</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// STEPS IN THE HEAD" min={0} max={50} step={1} value={plan} onChange={setPlan} tone="violet" help="How many remembered steps are repeated after each real one. 0 makes both agents the same." />
      <Toggle label="// BLOCK THE WAY AFTER 30" checked={change} onChange={setChange} help="After 30 episodes a wall appears on the learned way. The memory is then wrong." />
      <Slider label="// LEARNING RATE α" min={0.05} max={1} step={0.05} value={alpha} onChange={setAlpha} help="How far each value moves toward its new estimate." />
      <Slider label="// EXPLORATION ε" min={0} max={0.4} step={0.02} value={eps} onChange={setEps} help="Share of random moves." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="FIRST 10 EPISODES, WITH PRACTICE" value={sum(mean[0], 0)} accent="#c084fc" />
        <StatReadout label="FIRST 10 EPISODES, WITHOUT" value={sum(mean[1], 0)} />
        <StatReadout label="10 AFTER THE WALL, WITH PRACTICE" value={change ? sum(mean[0], CHANGE) : "—"} accent="#c084fc" />
        <StatReadout label="10 AFTER THE WALL, WITHOUT" value={change ? sum(mean[1], CHANGE) : "—"} />
      </div>
      <Legend items={[{ color: "#c084fc", label: "with practice (Dyna-Q)" }, { color: "#94a3b8", label: "without (Q-learning)" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Both agents use the same learning rule. The left one also writes down what happened:
        in this cell, that move leads there. After each real step it picks some notes at
        random and learns from them <b>again</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          One real step then counts many times. When the goal is found, the news spreads
          through the <b>whole map</b> instead of one cell.
        </DemoLI>
        <DemoLI>
          This saves <b>real steps</b>, not computing time. It pays off when real experience
          is slow, expensive or dangerous, as with robots.
        </DemoLI>
        <DemoLI>
          The notes can be <b>out of date</b>. If the way is blocked, the agent goes on
          practicing the old way until it has bumped into the wall itself.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Dyna is the bridge between the two halves of RL: learning from real
        experience like{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/gridworld-rl/`} style={{ color: "#a855f7" }}>Q-learning</a>{" "}
        and planning with a known model like{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/value-iteration/`} style={{ color: "#a855f7" }}>value
        iteration</a>. By learning the model from data and then planning inside it, it
        gets the sample efficiency of planning without needing the rules handed to it.
        Experience replay in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/dqn/`} style={{ color: "#a855f7" }}>DQN</a>{" "}
        is the same idea in disguise. Replaying stored transitions is planning with a
        non-parametric model.
      </DemoP>
      <DemoP>
        Model-based RL is what powers the most sample-efficient modern agents
        (Dyna-style replay, World Models, MuZero, Dreamer). The catch is model error:
        plan inside a wrong model and you confidently learn the wrong thing, so real systems weight planning by model confidence and keep correcting it with fresh
        experience. It's the planning counterpart to the search in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/mcts/`} style={{ color: "#a855f7" }}>MCTS</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Dyna-Q (Model-Based Planning)"
      subtitle="Learning in the head from remembered steps"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Both maps show an agent that looks for the goal. A stronger violet means a better place.","The left agent repeats remembered steps after each real one.","The chart shows how many real steps an episode takes, on average over 20 agents."],
  tries: [
    { ask: "How much does practice save?",
      set: { "// STEPS IN THE HEAD": 10 }, do: ["RESET", "10 EPISODES"], after: 500, check: ["FIRST 10 EPISODES, WITH PRACTICE < 2000", "FIRST 10 EPISODES, WITHOUT > 2500"],
      see: "The left agents need less than half as many real steps. Their whole map is already filled with arrows.",
      why: "Once the goal has been found, practice spreads the news backward through all remembered cells." },
    { ask: "Is one practice step worth anything?",
      set: { "// STEPS IN THE HEAD": 1 }, do: ["RESET", "10 EPISODES"], after: 500, check: ["FIRST 10 EPISODES, WITH PRACTICE < 3000", "FIRST 10 EPISODES, WITHOUT > 2500"],
      see: "One step in the head already saves a large part of the real steps.",
      why: "The first bit of practice helps most. From about 5 steps on, the first search for the goal takes most of the time, and practice cannot shorten it." },
    { ask: "What if the world changes?",
      set: { "// STEPS IN THE HEAD": 50, "// BLOCK THE WAY AFTER 30": true }, do: ["RESET", "10 EPISODES", "10 EPISODES", "10 EPISODES", "10 EPISODES"], after: 600, check: ["10 AFTER THE WALL, WITH PRACTICE > 300"],
      see: "After the wall appears, the violet line jumps up. Try 5 steps in the head as well: the jump is smaller.",
      why: "The notes still say that the old way is open. The more the agent practices with them, the longer it believes them." },
  ],
  math: [String.raw`Q(s,a) \leftarrow Q(s,a) + \alpha\big[r + \gamma \max_{a'} Q(s',a') - Q(s,a)\big] \quad \text{once for the real step, then } n \text{ times for } (r, s') = \text{Model}(s,a)`, "Real and remembered steps use the same rule. n is the number of steps in the head."],
  trap: "Counting only real steps. Practice costs computing time. If a simulator is fast and cheap, plain Q-learning may finish earlier on the clock.",
  say: "Dyna joins model-free learning and planning. Experience replay is close to it: the memory acts as a model that can only repeat what was seen. Dyna-Q+ adds a bonus for moves not tried for a long time.",
};

window.mountDemo(<DynaQDemo />);
