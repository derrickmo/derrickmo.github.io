// demos/sarsa-vs-qlearning.jsx — on-policy SARSA vs off-policy Q-learning on the
// classic Cliff Walking gridworld (Sutton & Barto, Example 6.6).
//
// Two agents train in parallel on identical 12x4 grids: a -1 step cost, a cliff
// along the bottom edge that costs -100 and snaps you back to start, and a goal
// at the bottom-right. Both are ε-greedy and tabular; the ONLY difference is the
// TD target:
//   SARSA      Q(s,a) += α[r + γ Q(s',a') - Q(s,a)]   (uses the action it WILL take)
//   Q-learning Q(s,a) += α[r + γ max_a' Q(s',a') - Q(s,a)] (uses the greedy action)
//
// That one change is the whole lesson: SARSA accounts for its own exploration and
// learns a SAFE path one row above the cliff; Q-learning learns the OPTIMAL path
// hugging the cliff edge — and so falls off more often while exploring, giving it
// worse online reward even though its greedy policy is shorter. Everything is a
// real tabular RL run; nothing is scripted.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle,
} = window;

const COLS = 12, ROWS = 4, CELL = 37, W = 720, H = 372, GY = [20, 208];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up,right,down,left
const START = 3 * COLS, GOAL = 3 * COLS + COLS - 1, cliff = (i) => i > START && i < GOAL;
const NAMES = ["SARSA", "Q-LEARNING"], PC = ["#34d399", "#c084fc"];

function move(i, a) { const x = i % COLS + DIRS[a][0], y = ((i / COLS) | 0) + DIRS[a][1], j = x < 0 || y < 0 || x >= COLS || y >= ROWS ? i : y * COLS + x; return cliff(j) ? { j: START, r: -100, fell: true } : { j, r: -1, end: j === GOAL }; }
const pick = (q, eps, r) => { if (r() < eps) return (r() * 4) | 0; const m = Math.max(...q), b = [0, 1, 2, 3].filter((a) => q[a] === m); return b[(r() * b.length) | 0]; };
const agent = (k, seed) => ({ k, r: window.repeatableRandom(seed * 2 + k), Q: Array.from({ length: ROWS * COLS }, () => [0, 0, 0, 0]), i: START, a: null, ret: 0, n: 0, falls: 0, hist: [] });

function stepOnce(s, { alpha, gamma, eps }) {
  const { Q, r, k } = s; if (s.a === null) s.a = pick(Q[s.i], eps, r);
  const { j, r: rew, end, fell } = move(s.i, s.a), next = pick(Q[j], eps, r);
  // the only difference: SARSA looks at the move it will really make, Q-learning at the best one
  const ahead = end ? 0 : k === 0 ? Q[j][next] : Math.max(...Q[j]);
  Q[s.i][s.a] += alpha * (rew + gamma * ahead - Q[s.i][s.a]); s.ret += rew; s.n++; if (fell) s.falls++;
  s.i = j; s.a = next; if (end || s.n > 2000) { s.hist.push({ ret: s.ret, falls: s.falls }); s.i = START; s.a = null; s.ret = 0; s.n = 0; s.falls = 0; }
}
function route(Q) { let i = START; const p = [i]; for (let t = 0; t < 60; t++) { const q = Q[i], { j, end, fell } = move(i, q.indexOf(Math.max(...q))); if (fell) return null; p.push(j); if (end) return p; i = j; } return null; }

function SarsaVsQDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [alpha, setAlpha] = _useState(0.2);
  const [gamma, setGamma] = _useState(0.99);
  const [eps, setEps] = _useState(0.1);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  if (!run.current || run.current.seed !== seed) run.current = { seed, two: [agent(0, seed), agent(1, seed)] };
  const two = run.current.two, P = { alpha, gamma, eps }, paths = two.map((s) => route(s.Q)), last = two.map((s) => s.hist.slice(-100)), avg = (h, k) => h.reduce((a, e) => a + e[k], 0) / Math.max(1, h.length);
  const episode = () => { for (const s of run.current.two) { const n = s.hist.length; while (s.hist.length === n) stepOnce(s, P); } };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    two.forEach((s, k) => {
      const oy = GY[k], mid = (i) => [(i % COLS + 0.5) * CELL, oy + (((i / COLS) | 0) + 0.5) * CELL]; write(k ? "Q-LEARNING: COUNTS ON ALWAYS MAKING THE BEST MOVE" : "SARSA: COUNTS ON ITS OWN RANDOM MOVES", 0, oy - 8, PC[k]);
      for (let i = 0; i < ROWS * COLS; i++) { const x = i % COLS * CELL, y = oy + ((i / COLS) | 0) * CELL, v = Math.max(...s.Q[i]), t = Math.min(1, -v / 30); ctx.fillStyle = cliff(i) ? "#7f1d1d" : i === GOAL ? "#34d399" : `rgba(${Math.round(52 + 190 * t)},${Math.round(150 - 60 * t)},${Math.round(140 - 40 * t)},${v === 0 ? 0.1 : 0.3})`; ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2); }
      write("start", CELL / 2, oy + 3 * CELL + 10, "#e2e8f0", "8px JetBrains Mono, monospace", "center"); write("goal", (COLS - 0.5) * CELL, oy + 3.5 * CELL + 3, "#052e1f", "600 9px JetBrains Mono, monospace", "center"); write("cliff: −100 and back to the start", COLS * CELL / 2, oy + 3.5 * CELL + 3, "#fca5a5", "10px JetBrains Mono, monospace", "center");
      if (paths[k]) { ctx.strokeStyle = PC[k]; ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.beginPath(); paths[k].forEach((i) => ctx.lineTo(...mid(i))); ctx.stroke(); }
      const [ax, ay] = mid(s.i); ctx.fillStyle = "#fbbf24"; ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ax, ay + (s.i === START ? 5 : 0), 7, 0, 7); ctx.fill(); ctx.stroke();
    });
    const n = Math.max(200, two[0].hist.length), a = window.drawAxes(ctx, [512, 32, W - 6, 178], { x: [0, n], y: [-120, 0], xTicks: [0, n], yTicks: [-120, -80, -40, 0], xLabel: "episode" }); write("REWARD PER EPISODE DURING TRAINING", 482, 12); ctx.save(); ctx.beginPath(); ctx.rect(512, 28, 210, 151); ctx.clip();
    two.forEach((s, k) => { ctx.strokeStyle = PC[k]; ctx.lineWidth = 2; ctx.beginPath(); let e = null; s.hist.forEach((h, i) => { e = e === null ? h.ret : 0.96 * e + 0.04 * h.ret; ctx.lineTo(a.sx(i + 1), a.sy(Math.max(-140, e))); }); ctx.stroke(); }); ctx.restore();
    write("FALLS IN THE LAST 100 EPISODES", 482, 226); two.forEach((s, k) => { const y = 240 + k * 52, f = last[k].reduce((q, e) => q + e.falls, 0); write(NAMES[k], 482, y + 9, PC[k], "10px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(482, y + 15, 190, 16); ctx.fillStyle = PC[k]; ctx.fillRect(482, y + 15, Math.min(190, f / 60 * 190), 16); write(f, 682, y + 28, "#e2e8f0", "600 12px JetBrains Mono, monospace"); });
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const n = due(t, 240); for (let i = 0; i < n; i++) run.current.two.forEach((s) => stepOnce(s, P)); if (n) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, alpha, gamma, eps]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); for (let i = 0; i < 500; i++) episode(); setTick((v) => v + 1); }}>500 EPISODES</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// EXPLORATION ε" min={0} max={0.5} step={0.02} value={eps} onChange={setEps} help="Share of random moves, for both agents. Next to the cliff they are dangerous." />
      <Slider label="// LEARNING RATE α" min={0.05} max={1} step={0.05} value={alpha} onChange={setAlpha} help="How far each value moves toward its new estimate." />
      <Slider label="// DISCOUNT γ" min={0.8} max={1} step={0.01} value={gamma} onChange={setGamma} tone="violet" help="What a reward is worth one step later." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="SARSA IN TRAINING" value={last[0].length ? avg(last[0], "ret").toFixed(0) : "—"} accent={PC[0]} />
        <StatReadout label="Q-LEARNING IN TRAINING" value={last[1].length ? avg(last[1], "ret").toFixed(0) : "—"} accent={PC[1]} />
        <StatReadout label="SARSA ROUTE" value={paths[0] ? paths[0].length - 1 + " steps" : "none yet"} accent={PC[0]} />
        <StatReadout label="Q-LEARNING ROUTE" value={paths[1] ? paths[1].length - 1 + " steps" : "none yet"} accent={PC[1]} />
        <StatReadout label="EPISODES" value={two[0].hist.length.toLocaleString()} />
      </div>
      <Legend items={[{ color: PC[0], label: "SARSA" }, { color: PC[1], label: "Q-learning" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Two agents learn the same task with the same settings. A step costs 1, a fall from the
        cliff costs 100. Now and then both make a random move. The lines show the way each
        would take without random moves.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Q-learning</b> values a cell by the <b>best</b> move from there. It learns the
          shortest way, right along the edge, and falls whenever a random move goes down.
        </DemoLI>
        <DemoLI>
          <b>SARSA</b> values a cell by the move it <b>really makes</b> next, random ones
          included. Cells at the edge look bad to it, so it keeps its distance.
        </DemoLI>
        <DemoLI>
          During training SARSA gets more reward. Afterward, without random moves, Q-learning
          has the shorter way.
        </DemoLI>
      </DemoUL>
      <DemoP>
        SARSA learns <b>on-policy</b>, about the behavior it shows. Q-learning learns{" "}
        <b>off-policy</b>, about the best behavior, whatever it does. That is why only
        Q-learning can also learn from old recordings.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        On-policy against off-policy is one of the great dividing lines in RL.{" "}
        <b>SARSA</b> evaluates and improves the policy it actually follows, so it
        bakes in the cost of its own exploration, which is valuable when mistakes are
        expensive, as with robots and real systems. <b>Q-learning</b> learns the
        optimal greedy policy from any behavior, which is what makes experience
        replay and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/dqn/`} style={{ color: "#a855f7" }}>Deep Q-Networks</a>{" "}
        possible: you can learn the best policy from old, off-policy data.
      </DemoP>
      <DemoP>This sits in the middle of a lineage:</DemoP>
      <DemoUL>
        <DemoLI>
          It builds directly on tabular{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/gridworld-rl/`} style={{ color: "#a855f7" }}>Q-learning</a>{" "}
          and the Bellman backups of{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/value-iteration/`} style={{ color: "#a855f7" }}>value iteration</a>.
        </DemoLI>
        <DemoLI>
          The same off-policy maximization that makes Q-learning powerful also makes
          it prone to overestimation bias.
        </DemoLI>
        <DemoLI>
          On-policy methods are the lineage that leads to{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/policy-gradient/`} style={{ color: "#a855f7" }}>policy gradients</a>{" "}
          and PPO.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="SARSA vs Q-Learning"
      subtitle="The safe way or the short way along a cliff"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Both agents want to get from the start to the goal without falling off the cliff.","The thick line is the way each one would take without random moves.","The chart shows the reward during training, random moves included."],
  tries: [
    { ask: "Do both agents learn the same way?",
      set: {  }, do: ["RESET", "500 EPISODES"], after: 500, check: ["Q-LEARNING ROUTE = 13 steps", "Q-LEARNING IN TRAINING < -35", "SARSA IN TRAINING > -35"],
      see: "Q-learning walks along the edge and falls often. SARSA takes a longer way and gets more reward in training.",
      why: "SARSA includes its own random moves in the values, so the edge looks dangerous. Q-learning assumes that it will always do the best." },
    { ask: "What if there are no random moves?",
      set: { "// EXPLORATION ε": 0 }, do: ["RESET", "500 EPISODES"], after: 500, check: ["SARSA ROUTE = 13 steps", "Q-LEARNING ROUTE = 13 steps"],
      see: "Both find the short way of 13 steps and never fall anymore.",
      why: "Without random moves the next move is the best one, so both rules are the same. Untried moves still get their turn, because every step costs something." },
    { ask: "And with many random moves?",
      set: { "// EXPLORATION ε": 0.3 }, do: ["RESET", "500 EPISODES"], after: 500, check: ["Q-LEARNING IN TRAINING < -100", "SARSA IN TRAINING > -100"],
      see: "Q-learning now falls more than once per episode. SARSA keeps to the top row.",
      why: "The more often an agent stumbles, the more a safe distance is worth. Only SARSA takes this into account." },
  ],
  math: [String.raw`\begin{aligned}\text{SARSA:}\quad & Q(s,a) \leftarrow Q(s,a) + \alpha\big[r + \gamma\, Q(s', a') - Q(s,a)\big]\\ \text{Q-learning:}\quad & Q(s,a) \leftarrow Q(s,a) + \alpha\big[r + \gamma \max_{a'} Q(s', a') - Q(s,a)\big]\end{aligned}`, "SARSA uses the move a′ that it really makes next. Q-learning uses the best one."],
  trap: "Saying that SARSA is simply more careful. It learns the best behavior for an agent that sometimes moves at random. If ε shrinks to 0 over time, it also ends at the short way.",
  say: "On-policy or off-policy is decided by the target, not by how the agent explores. Expected SARSA uses the average over the next move and has less noise.",
};

window.mountDemo(<SarsaVsQDemo />);
