// demos/successor-representation.jsx — the Successor Representation (Dayan, 1993).
//
// The SR M(s,s') is the expected discounted number of future visits to s' when
// starting in s and following a policy. It factorizes value into DYNAMICS and
// REWARD:  V(s) = Σ_s' M(s,s') R(s').  Learn M once under the policy (TD on
// one-hot "reward" vectors), and when the reward moves you recompute V instantly
// as M·R — no relearning of the dynamics. That's the demo: a random-walk agent
// learns M; click the right grid to move the reward and watch V update at once
// while the successor map on the left is unchanged.
//   M(s,·) ← M(s,·) + α[ e_s + γ M(s',·) − M(s,·) ]
// Real TD-learned SR; V is the exact M·R.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle,
} = window;

const COLS = 7, ROWS = 7, S = COLS * ROWS, CELL = 32, W = 720, H = 420, TOP = 20, OX = [0, W / 2 - 3.5 * CELL, W - 7 * CELL];
const WALLS = new Set(["2,2", "2,3", "4,3", "4,4", "3,5"].map((k) => { const [x, y] = k.split(",").map(Number); return y * COLS + x; }));
const near = (i) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => [i % COLS + dx, ((i / COLS) | 0) + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !WALLS.has(y * COLS + x)).map(([x, y]) => y * COLS + x);
const NEAR = Array.from({ length: S }, (_, i) => (WALLS.has(i) ? [] : near(i))), OPEN = NEAR.map((n, i) => (n.length ? i : -1)).filter((i) => i >= 0);
const SPOTS = [6, 48, 42, 24];
function newRun(seed) { return { r: window.repeatableRandom(seed), M: Array.from({ length: S }, () => new Float64Array(S)), V: new Float64Array(S), at: 42, n: 0, hist: [], moves: [] }; }
// One random step. Both learners see it. The map M counts future visits, V learns the reward directly.
function walk(s, goal, g, lr) {
  const i = s.at, n = NEAR[i], j = n[(s.r() * n.length) | 0], Mi = s.M[i], Mj = s.M[j]; for (let k = 0; k < S; k++) Mi[k] += lr * ((k === i ? 1 : 0) + g * Mj[k] - Mi[k]);
  s.V[i] += lr * ((i === goal ? 1 : 0) + g * s.V[j] - s.V[i]); s.at = s.r() < 0.03 ? OPEN[(s.r() * OPEN.length) | 0] : j; s.n++;
}
function exact(goal, g) { let V = new Float64Array(S); for (let k = 0; k < 700; k++) { const N = new Float64Array(S); for (const i of OPEN) N[i] = (i === goal ? 1 : 0) + g * NEAR[i].reduce((a, j) => a + V[j], 0) / NEAR[i].length; V = N; } return V; }
const off = (V, T) => Math.sqrt(OPEN.reduce((s, i) => s + (V[i] - T[i]) ** 2, 0) / OPEN.reduce((s, i) => s + T[i] ** 2, 0));

function SuccessorRepresentationDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [gamma, setGamma] = _useState(0.9);
  const [lr, setLr] = _useState(0.1);
  const [cell, setCell] = _useState(42);
  const [goal, setGoal] = _useState(SPOTS[0]);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = seed + "/" + gamma; if (!run.current || run.current.key !== key) { run.current = newRun(seed); run.current.key = key; }
  const s = run.current, T = _useMemo(() => exact(goal, gamma), [goal, gamma]), fromMap = s.M.map((m) => m[goal]);   // V = M · R, and R is 1 at the goal only
  const eM = off(fromMap, T), eV = off(s.V, T), go = (n) => { const s = run.current; for (let i = 0; i < n; i++) { walk(s, goal, gamma, lr); if (s.n % 50 === 0) s.hist.push([off(s.M.map((m) => m[goal]), T), off(s.V, T)]); } };
  const move = (g) => { if (g === goal) return; s.moves.push(s.n); setGoal(g); };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const mxT = Math.max(...T); [["THE MAP: VISITS FROM THE RING", s.M[cell], "168,85,247", 0], ["VALUE FROM THE MAP", fromMap, "52,211,153", mxT], ["VALUE LEARNED DIRECTLY", s.V, "96,165,250", mxT]].forEach(([t, v, c, mx], k) => {
      const m = mx || Math.max(1e-9, ...v); write(t, OX[k], 11, `rgb(${c})`); for (let i = 0; i < S; i++) { const x = OX[k] + i % COLS * CELL, y = TOP + ((i / COLS) | 0) * CELL; ctx.fillStyle = WALLS.has(i) ? "#475569" : `rgba(${c},${0.06 + 0.88 * Math.min(1, Math.max(0, v[i] / m)) ** 0.7})`; ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2); }
      if (k) { const x = OX[k] + (goal % COLS + 0.5) * CELL, y = TOP + (((goal / COLS) | 0) + 0.5) * CELL; ctx.fillStyle = "#fbbf24"; ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 4.5 : 11; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
      else { const x = (cell % COLS + 0.5) * CELL, y = TOP + (((cell / COLS) | 0) + 0.5) * CELL; ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc((s.at % COLS + 0.5) * CELL, TOP + (((s.at / COLS) | 0) + 0.5) * CELL, 4, 0, 7); ctx.fill(); }
    });
    write("click a place", 0, TOP + 7 * CELL + 13); write("click to move the reward", OX[1], TOP + 7 * CELL + 13); write("same reward, learned step by step", OX[2], TOP + 7 * CELL + 13);
    const n = Math.max(6000, s.n), a = window.drawAxes(ctx, [44, 292, W - 8, H - 26], { x: [0, n], y: [0, 1.5], xTicks: window.niceTicks(0, n, 6), xFmt: (v) => v.toLocaleString(), yTicks: [0, 0.5, 1, 1.5], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "random steps" }); write("DISTANCE FROM THE EXACT VALUES", 0, 280);
    for (const m of s.moves) { ctx.strokeStyle = "#fbbf24"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.sx(m), 292); ctx.lineTo(a.sx(m), H - 26); ctx.stroke(); ctx.setLineDash([]); write("reward moved", a.sx(m) + 4, 300, "#fbbf24"); }
    [["#60a5fa", 1, 3.4], ["#34d399", 0, 1.8]].forEach(([c, k, w]) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); s.hist.forEach((h, i) => ctx.lineTo(a.sx((i + 1) * 50), a.sy(Math.min(1.5, h[k])))); ctx.stroke(); });
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = due(t, 600); go(k); if (k) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, gamma, lr, goal, seed]);
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H), k = OX.findIndex((o) => x >= o && x < o + 7 * CELL), cx = Math.floor((x - OX[k]) / CELL), cy = Math.floor((y - TOP) / CELL), i = cy * COLS + cx; if (k < 0 || cy < 0 || cy >= ROWS || WALLS.has(i)) return; if (k) move(i); else setCell(i); };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "WALK"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(5000); setTick((v) => v + 1); }}>5000 STEPS</DemoButton>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => move(SPOTS[(SPOTS.indexOf(goal) + 1) % SPOTS.length])}>MOVE THE REWARD</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// DISCOUNT γ" min={0.5} max={0.98} step={0.01} value={gamma} onChange={setGamma} help="How far the map looks ahead. Changing it starts over." />
      <Slider label="// LEARNING RATE" min={0.02} max={0.5} step={0.02} value={lr} onChange={setLr} tone="violet" help="How far each entry moves per step. Both learners use the same rate." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ERROR WITH THE MAP" value={Math.round(eM * 100) + "%"} accent="#34d399" />
        <StatReadout label="ERROR WITHOUT THE MAP" value={Math.round(eV * 100) + "%"} accent="#60a5fa" />
        <StatReadout label="STEPS WALKED" value={s.n.toLocaleString()} />
      </div>
      <Legend items={[{ color: "#fbbf24", label: "star: reward" }, { color: "#34d399", label: "map times reward" }, { color: "#60a5fa", label: "ordinary learning" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A walker moves at random and learns two things at once. The <b>map</b> says: if I am
        here now, how often will I be at each other place soon? The ordinary learner only
        remembers how much reward follows from here.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The value of a place is the map times the reward: how often you will be there, times{" "}
          <b>what it pays</b>.
        </DemoLI>
        <DemoLI>
          As long as the reward stays, both learners give the same values.
        </DemoLI>
        <DemoLI>
          If the reward moves, the map is <b>still correct</b>. The new values are ready at
          once. The ordinary learner has to unlearn and learn again.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The map belongs to one way of behaving, here a random walk. If the walker starts to
        aim for the reward, or if a wall moves, the map has to be learned again.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The SR sits between model-free and model-based RL: like{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/gridworld-rl/`} style={{ color: "#a855f7" }}>Q-learning</a>{" "}
        it's learned by TD from experience, but like{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/value-iteration/`} style={{ color: "#a855f7" }}>value
        iteration</a> it captures the structure of the environment, so it transfers across tasks that share dynamics but differ in reward, exactly the fast
        re-evaluation you just saw, and the spirit of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/dyna-q/`} style={{ color: "#a855f7" }}>Dyna-Q</a>.
      </DemoP>
      <DemoP>
        It has real neuroscience standing. Successor-like predictive maps appear in
        hippocampal place and entorhinal grid cells, and the deep version,
        <b> successor features</b>, generalizes M from states to learned features for
        transfer across many reward functions. The matrix M is also just{" "}
        <i>(I − γP)⁻¹</i> for the policy's transition matrix P, the same discounted-
        occupancy object behind{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/markov/`} style={{ color: "#a855f7" }}>Markov
        chains</a> and PageRank.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Successor Representation"
      subtitle="A map of where you will be, separate from what you want"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The violet map shows how often the walker will visit each place, starting at the ring.","The green map multiplies this with the reward. The blue map is learned directly from the reward.","The chart shows how far both are from the exact values."],
  tries: [
    { ask: "Is the map better than ordinary learning?",
      set: {  }, do: ["RESET", "5000 STEPS"], after: 400, check: ["ERROR WITH THE MAP < 40", "ERROR WITHOUT THE MAP < 40"],
      see: "The green and the blue line lie on top of each other.",
      why: "With a fixed reward both do the same calculation. The map has only split it into two parts." },
    { ask: "What if the reward moves?",
      set: {  }, do: ["RESET", "5000 STEPS", "MOVE THE REWARD"], after: 400, check: ["ERROR WITH THE MAP < 40", "ERROR WITHOUT THE MAP > 80"],
      see: "The green map changes at once and is right. The blue one still points to the old place.",
      why: "The walker still moves the same way, so the visits have not changed. Only the second part, the reward, is new." },
    { ask: "How long does the ordinary learner need?",
      set: {  }, do: ["RESET", "5000 STEPS", "MOVE THE REWARD", "5000 STEPS"], after: 400, check: ["ERROR WITHOUT THE MAP < 60", "ERROR WITH THE MAP < 30"],
      see: "After 5,000 more steps the blue line is still above the green one.",
      why: "It first has to forget the old values and then carry the new ones back from place to place." },
  ],
  math: [String.raw`M(s, s') = \mathbb{E}\Big[\sum_{t \ge 0} \gamma^t\, \mathbf{1}[s_t = s'] \,\Big|\, s_0 = s\Big], \qquad V(s) = \sum_{s'} M(s, s')\, R(s')`, "M counts the expected visits, and later ones count less. The value is the sum of visits times reward."],
  trap: "Expecting the best route for the new reward. The map belongs to the old behavior. It evaluates that behavior correctly, but a better one leads to other visits.",
  say: "It lies between model-free and model-based learning: learned with TD, yet quick to adapt to new rewards. Successor features extend it to large state spaces.",
};

window.mountDemo(<SuccessorRepresentationDemo />);
