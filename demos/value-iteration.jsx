// demos/value-iteration.jsx — solving a gridworld MDP with value iteration.
// Real Bellman optimality backups under stochastic ("noisy") transitions; shows
// the value heatmap converging and the greedy policy arrows it induces.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const W = 720, H = 392, TOP = 22, GH = 360;
const MAPS = { classic: ["...G", ".#.P", "S..."], maze: [".....G", ".###.P", ".#..#.", ".#.#..", "...#.#", "S....."] };
const ACTIONS = [[-1, 0], [0, 1], [1, 0], [0, -1]]; // up right down left

// The world as numbers: for every cell and action, where do you end up and how likely is it?
function world(name, noise) {
  const M = MAPS[name], R = M.length, C = M[0].length, id = (r, c) => r * C + c, kind = (i) => M[(i / C) | 0][i % C];
  const move = (i, a) => { const r = ((i / C) | 0) + ACTIONS[a][0], c = i % C + ACTIONS[a][1]; return r < 0 || c < 0 || r >= R || c >= C || M[r][c] === "#" ? i : id(r, c); };
  const next = Array.from({ length: R * C }, (_, i) => ACTIONS.map((_, a) => [[1 - noise, move(i, a)], [noise / 2, move(i, (a + 1) % 4)], [noise / 2, move(i, (a + 3) % 4)]]));
  return { R, C, kind, next, n: R * C, start: Array.from({ length: R * C }, (_, i) => i).find((i) => kind(i) === "S"), end: (i) => kind(i) === "G" || kind(i) === "P" };
}
const q = (w, V, i, a, living, gamma) => living + gamma * w.next[i][a].reduce((s, [p, j]) => s + p * V[j], 0);
function solve(w, living, gamma, sweeps) {
  let V = Array.from({ length: w.n }, (_, i) => (w.kind(i) === "G" ? 1 : w.kind(i) === "P" ? -1 : 0)); const hist = []; let k = 0;
  for (; k < sweeps; k++) { const U = V.map((v, i) => (w.end(i) || w.kind(i) === "#" ? v : Math.max(...ACTIONS.map((_, a) => q(w, V, i, a, living, gamma))))); const d = Math.max(...U.map((v, i) => Math.abs(v - V[i]))); hist.push(d); V = U; if (d < 1e-4) { k++; break; } }
  const pol = V.map((_, i) => { if (w.end(i) || w.kind(i) === "#") return -1; const s = ACTIONS.map((_, a) => q(w, V, i, a, living, gamma)); return s.indexOf(Math.max(...s)); });
  return { V, pol, hist, done: hist.length > 0 && hist[hist.length - 1] < 1e-4, k };
}
// send a crowd of robots off and see where they end up
function outcome(w, pol) {
  let P = new Array(w.n).fill(0), steps = 0; P[w.start] = 1;
  for (let t = 0; t < 400; t++) { const U = new Array(w.n).fill(0); P.forEach((p, i) => { if (!p) return; if (w.end(i)) { U[i] += p; return; } steps += p; for (const [r, j] of w.next[i][pol[i]]) U[j] += p * r; }); P = U; }
  let pit = 0, goal = 0; P.forEach((p, i) => { if (w.kind(i) === "P") pit += p; if (w.kind(i) === "G") goal += p; }); return { pit, goal, steps };
}

function ValueIterationDemo() {
  const canvasRef = _useRef(null);
  const [map, setMap] = _useState("classic");
  const [gamma, setGamma] = _useState(0.99);
  const [noise, setNoise] = _useState(0.2);
  const [living, setLiving] = _useState(-0.04);
  const [n, setN] = _useState(3);
  const [running, setRunning] = _useState(false);
  const w = _useMemo(() => world(map, noise), [map, noise]);
  const s = _useMemo(() => solve(w, living, gamma, n), [w, living, gamma, n]), out = _useMemo(() => outcome(w, s.pol), [w, s]);

  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = due(t, 4); if (k) setN((v) => v + k); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running]);
  _useEffect(() => { if (running && s.done) { setRunning(false); setN(s.k); } }, [running, s]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const cs = GH / w.R, small = cs < 80; write("VALUE OF EVERY CELL AND THE BEST MOVE FROM THERE", 0, 11);
    for (let i = 0; i < w.n; i++) {
      const x = (i % w.C) * cs, y = TOP + ((i / w.C) | 0) * cs, k = w.kind(i), v = s.V[i], cx = x + cs / 2, cy = y + cs / 2, m = Math.min(1, Math.abs(v)); if (k === "#") { ctx.fillStyle = "#334155"; ctx.fillRect(x + 1.5, y + 1.5, cs - 3, cs - 3); continue; }
      ctx.fillStyle = k === "G" ? "#34d399" : k === "P" ? "#dc2626" : v >= 0 ? `rgba(52,211,153,${0.05 + 0.55 * m})` : `rgba(248,113,113,${0.05 + 0.55 * m})`; ctx.fillRect(x + 1.5, y + 1.5, cs - 3, cs - 3);
      if (w.end(i)) { write(k === "G" ? "+1" : "−1", cx, cy + 6, k === "G" ? "#052e1f" : "#fff", `600 ${small ? 15 : 22}px JetBrains Mono, monospace`, "center"); if (!small) write(k === "G" ? "goal" : "pit", cx, cy + 26, k === "G" ? "#052e1f" : "#fff", "11px JetBrains Mono, monospace", "center"); continue; }
      write(v.toFixed(2), cx, y + cs * 0.32, "#f1f5f9", (small ? "11px" : "600 15px") + " JetBrains Mono, monospace", "center"); if (k === "S") write("start", x + (small ? 4 : 8), small ? y + cs - 4 : y + cs - 9, "#cbd5e1");
      const [dy, dx] = ACTIONS[s.pol[i]], L = cs * 0.17, ay = y + cs * (small ? 0.6 : 0.65); ctx.strokeStyle = ctx.fillStyle = "#fbbf24"; ctx.lineWidth = small ? 2 : 3.4; ctx.beginPath(); ctx.moveTo(cx - dx * L, ay - dy * L); ctx.lineTo(cx + dx * L * 0.7, ay + dy * L * 0.7); ctx.stroke(); const h = small ? 5 : 9; ctx.beginPath(); ctx.moveTo(cx + dx * (L + 3), ay + dy * (L + 3)); ctx.lineTo(cx + dx * (L * 0.5) + dy * h, ay + dy * (L * 0.5) + dx * h); ctx.lineTo(cx + dx * (L * 0.5) - dy * h, ay + dy * (L * 0.5) - dx * h); ctx.fill();
    }
    // convergence, and the fate of the robots
    const N = Math.max(20, s.hist.length), a = window.drawAxes(ctx, [540, 34, W - 6, 170], { x: [0, N], y: [-4.2, 0.3], xTicks: [0, N], yTicks: [-4, -3, -2, -1, 0], yFmt: (v) => String(+(10 ** v).toPrecision(1)), xLabel: "sweep" }); write("LARGEST CHANGE PER SWEEP", 506, 14);
    ctx.save(); ctx.beginPath(); ctx.rect(540, 30, 180, 142); ctx.clip(); ctx.strokeStyle = "#60a5fa"; ctx.lineWidth = 2; ctx.beginPath(); s.hist.forEach((d, i) => ctx.lineTo(a.sx(i + 1), a.sy(Math.log10(Math.max(1e-9, d))))); ctx.stroke(); ctx.restore();
    write("WHERE 100 ROBOTS END UP", 506, 232); [["goal", out.goal, "#34d399"], ["pit", out.pit, "#f87171"], ["lost", Math.max(0, 1 - out.goal - out.pit), "#94a3b8"]].forEach(([t, p, c], i) => { const y = 250 + i * 34; write(t, 506, y + 13, "#cbd5e1", "11px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.12)"; ctx.fillRect(546, y, 130, 18); ctx.fillStyle = c; ctx.fillRect(546, y, 130 * p, 18); write(Math.round(p * 100), 684, y + 13, c, "600 12px JetBrains Mono, monospace"); });
  }, [w, s, out]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { setRunning(false); setN(s.done ? 1 : s.k + 1); }} primary>ONE SWEEP</DemoButton>
        <DemoButton onClick={() => { if (!running && s.done) setN(0); setRunning((r) => !r); }}>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setN(1000); }} tone="violet">SOLVE</DemoButton>
      </div>
      <DemoButton onClick={() => { setRunning(false); setN(0); }}>RESET</DemoButton>
      <SegmentedControl label="// MAP" value={map} onChange={setMap} options={[{ value: "classic", label: "Classic" }, { value: "maze", label: "Maze" }]} help="The classic map is the one used in most textbooks." />
      <Slider label="// REWARD PER STEP" min={-2.5} max={0.05} step={0.01} value={living} onChange={setLiving} help="Negative values make every step expensive, so the robot is in a hurry." />
      <Slider label="// CHANCE TO SLIP" min={0} max={0.6} step={0.05} value={noise} onChange={setNoise} tone="violet" help="How often a move goes to the left or right of the intended direction instead." />
      <Slider label="// DISCOUNT γ" min={0.1} max={1} step={0.01} value={gamma} onChange={setGamma} help="What a reward is worth one step later." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="SWEEPS" value={s.k} />
        <StatReadout label="FINISHED" value={s.done ? "yes" : "no"} accent={s.done ? "#34d399" : "#fbbf24"} />
        <StatReadout label="END UP IN THE PIT" value={(out.pit * 100).toFixed(out.pit < 0.1 ? 1 : 0) + "%"} accent="#f87171" />
        <StatReadout label="STEPS ON THE WAY" value={out.steps > 200 ? "never ends" : out.steps.toFixed(1)} accent="#c084fc" />
      </div>
      <Legend items={[{ color: "#34d399", label: "good to be here" }, { color: "#f87171", label: "bad to be here" }, { color: "#fbbf24", label: "best move" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Here the rules are known: how often the robot slips, what a step costs, where the
        goal is. So the best plan can be <b>calculated</b>, without trying anything out.
      </DemoP>
      <DemoUL>
        <DemoLI>
          One <b>sweep</b> goes through all cells. The new value of a cell is the step
          reward plus the average value of where the best move leads.
        </DemoLI>
        <DemoLI>
          Values spread from the goal, <b>one cell per sweep</b>. The largest change shrinks
          by about the same factor each time, so the line in the chart is nearly straight.
        </DemoLI>
        <DemoLI>
          The arrows are often right long before the numbers are.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The most interesting control is the <b>reward per step</b>. The same method produces
        a careful, a hasty or a desperate robot. Nobody programmed that behavior. It follows
        from the numbers.
      </DemoP>
      <DemoP>
        If the rules are not known, the values have to be learned from experience, see{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/gridworld-rl/`}>Q-learning</a>.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Markov Decision Processes are the formal backbone of sequential
        decision-making, and the <b>Bellman optimality</b> backup you are iterating
        is the equation underneath nearly all of reinforcement learning. Value
        iteration itself solves real planning problems such as robot navigation,
        inventory and resource control and game AI, whenever the dynamics are known.
      </DemoP>
      <DemoP>
        When the dynamics are not known, the same backup becomes <i>learning</i>:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Q-learning and SARSA sample the Bellman update from experience instead of
          computing it.
        </DemoLI>
        <DemoLI>
          Deep Q-Networks swap the value table for a neural net, to scale to huge
          state spaces like Atari and robotics.
        </DemoLI>
        <DemoLI>
          The knobs here, discount and stochastic transitions and reward shaping, are
          exactly the design choices that make or break a real RL system, including
          the reward-hacking risk of getting the living reward wrong.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="MDP Value Iteration"
      subtitle="If you know the rules, you can calculate the best plan. Change one number and watch the robot's character change."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "A robot has to get from the start to the goal. When it moves, it sometimes slips sideways. Each cell shows its value and the best move. On the right you see where 100 robots would end up.",
  tries: [
    { ask: "Solve it. Does the robot take the shorter way past the pit?",
      set: { "// MAP": "Classic", "// REWARD PER STEP": -0.04, "// CHANCE TO SLIP": 0.2, "// DISCOUNT γ": 0.99 }, do: ["SOLVE"], after: 300, check: ["FINISHED = yes", "END UP IN THE PIT < 2%"],
      see: "No. From the start it goes up, and even the cells at the bottom turn back.",
      why: "Next to the pit it could slip in. The detour costs only 0.04 per step." },
    { ask: "Make every step cost 2.",
      set: { "// MAP": "Classic", "// REWARD PER STEP": -2, "// CHANCE TO SLIP": 0.2, "// DISCOUNT γ": 0.99 }, do: ["SOLVE"], after: 300, check: ["END UP IN THE PIT > 50%"],
      see: "The robot runs straight into the pit.",
      why: "Two more steps to the goal cost 4, the pit only 1. The robot does exactly what the numbers say, not what you meant." },
    { ask: "Now a small reward for every step.",
      set: { "// MAP": "Classic", "// REWARD PER STEP": 0.04, "// CHANCE TO SLIP": 0.2, "// DISCOUNT γ": 0.99 }, do: ["SOLVE"], after: 300, check: ["STEPS ON THE WAY = never ends"],
      see: "It never goes to the goal.",
      why: "Arriving would end the rewards. This is reward hacking in its smallest form, and it happens in real projects too." },
  ],
  math: [String.raw`V(s)\leftarrow R+\gamma\max_a\sum_{s'}P(s'\mid s,a)\,V(s')`, "The value of a cell: step reward plus the average value of the next cell, for the best move a."],
  trap: "Using it without knowing the transition probabilities. Value iteration needs a complete model of the world. Without one, learn from experience.",
  say: "Value iteration applies the Bellman optimality update until nothing changes. It converges because the update is a contraction with factor γ. The error shrinks by γ per sweep, so γ near 1 is slow. Policy iteration needs fewer but more expensive rounds. Both need the full model and a state space small enough to list.",
};

window.mountDemo(<ValueIterationDemo />);
