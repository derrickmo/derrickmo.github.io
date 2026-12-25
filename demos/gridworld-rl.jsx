// demos/gridworld-rl.jsx — tabular Q-learning in a gridworld.
// Real Q-learning; value heatmap + greedy policy arrows update live.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const COLS = 9, ROWS = 6, CELL = 52, TOP = 20;
const W = 720, H = 372;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up,right,down,left
const START = { x: 0, y: ROWS - 1 }, GOAL = { x: COLS - 1, y: 0 };
const at = (x, y) => y * COLS + x, special = (x, y) => (x === START.x && y === START.y) || (x === GOAL.x && y === GOAL.y);

// 0 free, 1 wall, 2 trap
function makeMap(n) {
  const m = new Array(ROWS * COLS).fill(0);
  if (!n) { [[3, 1], [3, 2], [3, 3], [6, 2], [6, 3], [6, 4]].forEach(([x, y]) => { m[at(x, y)] = 1; }); [[5, 0], [2, 4]].forEach(([x, y]) => { m[at(x, y)] = 2; }); return m; }
  const r = window.repeatableRandom(n);
  do { m.fill(0); for (let i = 0; i < m.length; i++) if (r() < 0.2) m[i] = 1; for (let k = 0; k < 3; k++) m[at(1 + ((r() * (COLS - 2)) | 0), (r() * ROWS) | 0)] = 2; m[at(START.x, START.y)] = 0; m[at(GOAL.x, GOAL.y)] = 0; } while (!shortest(m));
  return m;
}
const go = (m, x, y, a) => { const nx = x + DIRS[a][0], ny = y + DIRS[a][1]; return nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || m[at(nx, ny)] === 1 ? [x, y] : [nx, ny]; };
function shortest(m) { const d = { [at(START.x, START.y)]: 0 }, q = [[START.x, START.y]]; while (q.length) { const [x, y] = q.shift(); if (x === GOAL.x && y === GOAL.y) return d[at(x, y)]; for (let a = 0; a < 4; a++) { const [i, j] = go(m, x, y, a), k = at(i, j); if (d[k] === undefined && m[k] !== 2) { d[k] = d[at(x, y)] + 1; q.push([i, j]); } } } return 0; }
const fresh = () => ({ Q: Array.from({ length: ROWS * COLS }, () => [0, 0, 0, 0]), x: START.x, y: START.y, n: 0, steps: 0, eps: [], trail: [] });
const bestOf = (q, r) => { const m = Math.max(...q), i = [0, 1, 2, 3].filter((a) => q[a] === m); return i[(r() * i.length) | 0]; };

function stepEnv(s, m, r, { alpha, gamma, eps }) {
  const q = s.Q[at(s.x, s.y)], a = r() < eps ? (r() * 4) | 0 : bestOf(q, r), [nx, ny] = go(m, s.x, s.y, a), goal = nx === GOAL.x && ny === GOAL.y, trap = m[at(nx, ny)] === 2;
  const reward = goal ? 1 : trap ? -1 : -0.02;
  q[a] += alpha * (reward + (goal || trap ? 0 : gamma * Math.max(...s.Q[at(nx, ny)])) - q[a]);
  if (!s.n) s.trail = [[s.x, s.y]]; s.x = nx; s.y = ny; s.n++; s.steps++; s.trail.push([nx, ny]);
  if (goal || trap || s.n >= 300) { s.eps.push({ n: s.n, goal }); s.x = START.x; s.y = START.y; s.n = 0; }
}
// what the agent would do without any random moves
function route(s, m) { let x = START.x, y = START.y; const p = [[x, y]]; for (let i = 0; i < 60; i++) { const q = s.Q[at(x, y)], a = q.indexOf(Math.max(...q)); [x, y] = go(m, x, y, a); p.push([x, y]); if (x === GOAL.x && y === GOAL.y) return p; if (m[at(x, y)] === 2) return null; } return null; }

function GridworldDemo() {
  const canvasRef = _useRef(null), sim = _useRef(null), rnd = _useRef(null);
  const [alpha, setAlpha] = _useState(0.3);
  const [gamma, setGamma] = _useState(0.95);
  const [eps, setEps] = _useState(0.2);
  const [speed, setSpeed] = _useState(60);
  const [running, setRunning] = _useState(false);
  const [grid, setGrid] = _useState(0);
  const [map, setMap] = _useState(() => makeMap(0));
  const [, setTick] = _useState(0);
  if (!sim.current) { sim.current = fresh(); rnd.current = window.repeatableRandom(4); }
  const s = sim.current, path = route(s, map), short = shortest(map), recent = s.eps.slice(-20);

  function draw() {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("WHAT THE AGENT BELIEVES. CLICK A CELL TO BUILD A WALL OR A TRAP", 0, 11);
    const mid = (x, y) => [x * CELL + CELL / 2, TOP + y * CELL + CELL / 2];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const k = map[at(x, y)], q = s.Q[at(x, y)], v = Math.max(...q), known = Math.max(...q.map(Math.abs)) > 0, goal = x === GOAL.x && y === GOAL.y, [cx, cy] = mid(x, y);
      ctx.fillStyle = goal ? "#34d399" : k === 1 ? "#475569" : k === 2 ? "#dc2626" : v > 0 ? `rgba(52,211,153,${0.08 + 0.62 * Math.min(1, v)})` : v < 0 ? `rgba(248,113,113,${0.06 + 1.2 * Math.min(0.4, -v)})` : "rgba(148,163,184,0.06)"; ctx.fillRect(x * CELL + 1, TOP + y * CELL + 1, CELL - 2, CELL - 2);
      if (goal || k === 2) { write(goal ? "+1" : "−1", cx, cy + 5, goal ? "#052e1f" : "#fff", "600 14px JetBrains Mono, monospace", "center"); continue; }
      if (k === 1) continue; if (x === START.x && y === START.y) write("start", cx, cy + 22, "#cbd5e1", undefined, "center");
      if (known) { const d = DIRS[q.indexOf(v)]; ctx.strokeStyle = ctx.fillStyle = "rgba(241,245,249,0.8)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - d[0] * 8, cy - 4 - d[1] * 8); ctx.lineTo(cx + d[0] * 7, cy - 4 + d[1] * 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + d[0] * 12, cy - 4 + d[1] * 12); ctx.lineTo(cx + d[0] * 5 + d[1] * 5, cy - 4 + d[1] * 5 + d[0] * 5); ctx.lineTo(cx + d[0] * 5 - d[1] * 5, cy - 4 + d[1] * 5 - d[0] * 5); ctx.fill(); if (!(x === START.x && y === START.y)) write(v.toFixed(2), cx, cy + 20, "#e2e8f0", undefined, "center"); }
    }
    if (path) { ctx.strokeStyle = "rgba(251,191,36,0.55)"; ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.beginPath(); path.forEach(([x, y]) => ctx.lineTo(...mid(x, y))); ctx.stroke(); }
    const [ax, ay] = mid(s.x, s.y); ctx.fillStyle = "#fbbf24"; ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ax, ay, 10, 0, 7); ctx.fill(); ctx.stroke();
    write("yellow line: the route without random moves", 0, TOP + ROWS * CELL + 16, "#fbbf24");
    // learning over the episodes
    const n = Math.max(50, s.eps.length), a = window.drawAxes(ctx, [530, 34, W - 6, 170], { x: [0, n], y: [0, 100], xTicks: [0, n], yTicks: [0, 50, 100], yFmt: (v) => v + "%" }); write("REACHED THE GOAL, LAST 20 EPISODES", 500, 14); ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); s.eps.forEach((_, i) => { const g = s.eps.slice(Math.max(0, i - 19), i + 1); ctx.lineTo(a.sx(i + 1), a.sy(100 * g.filter((e) => e.goal).length / g.length)); }); ctx.stroke();
    const b = window.drawAxes(ctx, [530, 226, W - 6, TOP + ROWS * CELL], { x: [0, n], y: [0, 100], xTicks: [0, n], yTicks: [0, 50, 100], xLabel: "episode" }); write("STEPS UNTIL IT ENDED", 500, 206); ctx.fillStyle = "#c084fc"; s.eps.forEach((e, i) => { ctx.globalAlpha = 0.7; ctx.fillRect(b.sx(i + 1) - 1, b.sy(Math.min(100, e.n)) - 1, 2.4, 2.4); }); ctx.globalAlpha = 1; ctx.strokeStyle = "rgba(251,191,36,0.7)"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(530, b.sy(short)); ctx.lineTo(W - 6, b.sy(short)); ctx.stroke(); ctx.setLineDash([]);
  }
  _useEffect(draw);
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const n = due(t, speed); for (let i = 0; i < n; i++) stepEnv(sim.current, map, rnd.current, { alpha, gamma, eps }); if (n) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, speed, map, alpha, gamma, eps]);

  const reset = () => { setRunning(false); sim.current = fresh(); rnd.current.restart(); setTick((v) => v + 1); };
  const many = (n) => { const goal = s.eps.length + n; while (s.eps.length < goal) stepEnv(s, map, rnd.current, { alpha, gamma, eps }); setTick((v) => v + 1); };
  const onDown = (e) => { const r = e.currentTarget.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * W / CELL), y = Math.floor(((e.clientY - r.top) / r.height * H - TOP) / CELL); if (x < 0 || y < 0 || x >= COLS || y >= ROWS || special(x, y)) return; setMap((m) => m.map((v, i) => (i === at(x, y) ? (v + 1) % 3 : v))); if (s.x === x && s.y === y) { s.x = START.x; s.y = START.y; s.n = 0; } };
  const stage = <canvas ref={canvasRef} onPointerDown={onDown} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;

  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); many(100); }}>100 EPISODES</DemoButton>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={reset}>FORGET ALL</DemoButton>
        <DemoButton onClick={() => { reset(); setMap(makeMap(grid + 1)); setGrid(grid + 1); }} tone="violet">NEW GRID</DemoButton>
      </div>
      <Slider label="// EXPLORATION ε" min={0} max={1} step={0.05} value={eps} onChange={setEps} help="Share of random moves. The rest follows the arrows." />
      <Slider label="// DISCOUNT γ" min={0.5} max={0.99} step={0.01} value={gamma} onChange={setGamma} tone="violet" help="What a reward is worth one step later. Low values make the agent short-sighted." />
      <Slider label="// LEARNING RATE α" min={0.05} max={1} step={0.05} value={alpha} onChange={setAlpha} help="How far each value moves toward its new estimate." />
      <Slider label="// SPEED" min={5} max={600} step={5} value={speed} onChange={setSpeed} suffix=" /s" help="Moves per second." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="EPISODES" value={s.eps.length} />
        <StatReadout label="REACHED THE GOAL" value={recent.length ? Math.round(100 * recent.filter((e) => e.goal).length / recent.length) + "%" : "—"} accent="#34d399" />
        <StatReadout label="LEARNED ROUTE" value={path ? path.length - 1 + " steps" : "none yet"} accent="#fbbf24" />
        <StatReadout label="SHORTEST ROUTE" value={short ? short + " steps" : "blocked"} accent="#94a3b8" />
      </div>
      <Legend items={[{ color: "#34d399", label: "good place" }, { color: "#f87171", label: "bad place" }, { color: "#475569", label: "wall" }, { color: "#fbbf24", label: "agent" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The agent knows nothing about the map. It moves, and after every move it corrects
        one number: how good was this direction in this cell? This is{" "}
        <b>Q-learning</b>. The new estimate is the reward it got, plus the best value it
        knows for the next cell.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The first reward arrives at the goal. From there the green color{" "}
          <b>spreads backward</b>, one cell per visit, until it reaches the start.
        </DemoLI>
        <DemoLI>
          <b>Exploration</b> finds better ways. Later it costs success, because random moves
          lead into traps.
        </DemoLI>
        <DemoLI>
          Every step costs 0.02. Without that cost, a detour would be just as good as the
          direct way, apart from the discount.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Build a wall across the yellow line while the training is running. The agent bumps
        into it, the old values fade, and after a while it finds another way.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is <b>model-free</b> reinforcement learning: the agent learns purely
        from trial-and-error reward, never told the rules of the environment.
        Contrast the value-iteration demo, where the dynamics are known and solved
        exactly. Learning straight from experience is what lets RL tackle problems
        too complex to model: game playing, robotics, recommendation, and the RLHF
        that aligns LLMs to human preferences.
      </DemoP>
      <DemoP>
        The Q-learning update is a cornerstone algorithm, and its limitation here, a
        table with one entry per state, is exactly what <b>Deep Q-Networks</b> fixed
        by replacing the table with a neural network. Everything else you see stays:
      </DemoP>
      <DemoUL>
        <DemoLI>The same ε-greedy exploration.</DemoLI>
        <DemoLI>The same temporal-difference target.</DemoLI>
        <DemoLI>The same backward propagation of value from the goal.</DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Q-Learning Gridworld"
      subtitle="It starts knowing nothing and bumps into walls. After a hundred games it takes the shortest way."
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
  read: "The agent starts at the bottom left. Colors, numbers and arrows show what it believes about every cell. The yellow line is the way it would take now without random moves.",
  tries: [
    { ask: "Let it play 100 games. Does it find the shortest way?",
      set: { "// EXPLORATION ε": 0.2, "// DISCOUNT γ": 0.95, "// LEARNING RATE α": 0.3 }, do: ["FORGET ALL", "100 EPISODES"], after: 300, check: ["LEARNED ROUTE = 13", "REACHED THE GOAL > 60%"],
      see: "Yes, 13 steps. The green color has spread from the goal back to the start.",
      why: "Every move passes on a bit of the next cell's value. News of the goal travels backward one cell per visit." },
    { ask: "Let it move almost at random. Can it still learn?",
      set: { "// EXPLORATION ε": 0.8, "// DISCOUNT γ": 0.95, "// LEARNING RATE α": 0.3 }, do: ["FORGET ALL", "100 EPISODES", "100 EPISODES", "100 EPISODES", "100 EPISODES"], after: 400, check: ["LEARNED ROUTE = 13", "REACHED THE GOAL < 60%"],
      see: "It knows the best way, but rarely gets there.",
      why: "Q-learning learns about the best move, no matter which move it makes. This is called off-policy." },
    { ask: "No random moves at all. Does it still find the goal?",
      set: { "// EXPLORATION ε": 0, "// DISCOUNT γ": 0.95, "// LEARNING RATE α": 0.3 }, do: ["FORGET ALL", "100 EPISODES"], after: 300, check: ["REACHED THE GOAL > 60%"],
      see: "Yes, surprisingly.",
      why: "Untried directions have the value 0. That looks better than those it has tried, which cost 0.02. So it is curious without any randomness." },
  ],
  math: [String.raw`Q(s,a)\leftarrow Q(s,a)+\alpha\big[r+\gamma\max_{a'}Q(s',a')-Q(s,a)\big]`, "Move the old value a bit (α) toward the reward plus the discounted best value of the next cell."],
  trap: "Judging the agent by its results during training. These include the random moves. Test it separately with ε = 0.",
  say: "Q-learning estimates the value of each action from experience, without a model of the world. It is off-policy: it learns the greedy policy while following another. It converges in the tabular case if every pair is visited often enough and the learning rate decays. With large state spaces a network replaces the table, which is DQN.",
};

window.mountDemo(<GridworldDemo />);
