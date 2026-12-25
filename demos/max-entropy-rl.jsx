// demos/max-entropy-rl.jsx — maximum-entropy RL / soft value iteration (the idea
// behind Soft Actor-Critic).
//
// Standard RL maximizes reward; max-entropy RL maximizes reward PLUS policy
// entropy, scaled by a temperature α. That replaces the hard max in the Bellman
// equation with a soft (log-sum-exp) one and makes the optimal policy a Boltzmann
// distribution over Q:
//   V(s) = α · log Σ_a exp(Q(s,a)/α),   π(a|s) = softmax(Q(s,a)/α),   Q = r + γV(s').
// High α keeps the policy stochastic — it spreads probability across all
// reasonably-good actions and both goals — which explores better and is more
// robust; α→0 recovers ordinary value iteration and a single greedy path.
//
// Soft value iteration is run to convergence exactly (no learning); a sampled
// agent then walks the soft policy so you can watch the path distribution widen
// with α.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle,
} = window;

const COLS = 8, ROWS = 7, CELL = 54, W = 720, H = ROWS * CELL + 22, TOP = 20, COST = 0.1, RUNS = 400, LIMIT = 80;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]], START = [0, 3], WALLS = new Set(["4,1", "4,2", "4,3", "4,4", "4,5"]), GAP = "4,0";
const at = (x, y) => y * COLS + x, goalOf = (x, y, low) => (x !== 7 ? null : y === 0 ? 1 : y === ROWS - 1 ? low : null);
const step = (walls, x, y, a) => { const nx = x + DIRS[a][0], ny = y + DIRS[a][1]; return nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || walls.has(nx + "," + ny) ? [x, y] : [nx, ny]; };
// Soft value iteration: the best move counts most, but every good alternative adds a bonus.
function solve(alpha, low) {
  const V = new Float64Array(COLS * ROWS), Q = (x, y) => DIRS.map((_, a) => { const [nx, ny] = step(WALLS, x, y, a), g = goalOf(nx, ny, low); return -COST + (g !== null ? g : V[at(nx, ny)]); });
  const cells = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!WALLS.has(x + "," + y) && goalOf(x, y, low) === null) cells.push([x, y]);
  for (let k = 0; k < 500; k++) { let d = 0; for (const [x, y] of cells) { const q = Q(x, y), m = Math.max(...q), v = alpha ? m + alpha * Math.log(q.reduce((s, u) => s + Math.exp((u - m) / alpha), 0)) : m; d = Math.max(d, Math.abs(v - V[at(x, y)])); V[at(x, y)] = v; } if (d < 1e-9) break; }
  const P = {}; for (const [x, y] of cells) { const q = Q(x, y), m = Math.max(...q); if (!alpha) { const b = q.findIndex((v) => v > m - 1e-9); P[at(x, y)] = q.map((_, a) => (a === b ? 1 : 0)); } else { const e = q.map((v) => Math.exp((v - m) / alpha)), s = e.reduce((a, b) => a + b, 0); P[at(x, y)] = e.map((v) => v / s); } }
  return { V, P };
}
function send(P, low, blocked) {
  const r = window.repeatableRandom(5), walls = blocked ? new Set([...WALLS, GAP]) : WALLS, out = { top: 0, low: 0, steps: 0, paths: [] };
  for (let k = 0; k < RUNS; k++) { let [x, y] = START; const path = [[x, y]]; for (let t = 1; t <= LIMIT; t++) { const p = P[at(x, y)]; let u = r(), a = 0; while (a < 3 && u >= p[a]) u -= p[a++]; [x, y] = step(walls, x, y, a); path.push([x, y]); const g = goalOf(x, y, low); if (g !== null) { if (y) out.low++; else out.top++; out.steps += t; break; } } if (k < 60) out.paths.push(path); } return out;
}

function MaxEntropyRLDemo() {
  const canvasRef = _useRef(null);
  const [alpha, setAlpha] = _useState(0.03);
  const [low, setLow] = _useState(0.95);
  const [blocked, setBlocked] = _useState(false);
  const sol = _useMemo(() => solve(alpha, low), [alpha, low]), out = _useMemo(() => send(sol.P, low, blocked), [sol, blocked]), got = out.top + out.low, H0 = -sol.P[at(...START)].reduce((s, p) => s + (p > 1e-12 ? p * Math.log2(p) : 0), 0);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("THE PATHS OF 60 ROBOTS WITH THE SAME LEARNED PLAN", 0, 11); const mid = (x, y) => [(x + 0.5) * CELL, TOP + (y + 0.5) * CELL];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const g = goalOf(x, y, low), shut = blocked && x + "," + y === GAP; ctx.fillStyle = shut ? "#b45309" : WALLS.has(x + "," + y) ? "#475569" : g !== null ? "#34d399" : "rgba(148,163,184,0.07)"; ctx.fillRect(x * CELL + 1, TOP + y * CELL + 1, CELL - 2, CELL - 2); if (g !== null) write("+" + g.toFixed(2), ...mid(x, y + 0.08), "#052e1f", "600 13px JetBrains Mono, monospace", "center"); if (shut) write("closed", ...mid(x, y + 0.06), "#fff", "600 10px JetBrains Mono, monospace", "center"); }
    const r = window.repeatableRandom(9); out.paths.forEach((p) => { const dx = (r() - 0.5) * 26, dy = (r() - 0.5) * 26; ctx.strokeStyle = "rgba(251,191,36,0.22)"; ctx.lineWidth = 1.8; ctx.lineJoin = "round"; ctx.beginPath(); p.forEach(([x, y]) => { const [a, b] = mid(x, y); ctx.lineTo(a + dx, b + dy); }); ctx.stroke(); });
    for (const k of Object.keys(sol.P)) { const [cx, cy] = mid(k % COLS, (k / COLS) | 0); sol.P[k].forEach((p, a) => { if (p < 0.02) return; const [dx, dy] = DIRS[a], L = 4 + 15 * p; ctx.globalAlpha = 0.3 + 0.7 * p; ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1 + 3 * p; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + dx * L, cy + dy * L); ctx.stroke(); ctx.globalAlpha = 1; }); }
    const [sx, sy] = mid(...START); ctx.fillStyle = "#60a5fa"; ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, 9, 0, 7); ctx.fill(); ctx.stroke(); write("start", sx, sy + 23, "#93c5fd", undefined, "center");
    // where they end
    const X = 456, BW = W - X - 48; write("WHERE 400 ROBOTS END UP", X, 11); [["upper goal", out.top, "#34d399"], ["lower goal", out.low, "#2dd4bf"], ["never arrive", RUNS - got, "#f87171"]].forEach(([t, v, c], i) => { const y = 30 + i * 46; write(t, X, y + 4, "#cbd5e1", "10px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(X, y + 10, BW, 18); ctx.fillStyle = c; ctx.fillRect(X, y + 10, BW * v / RUNS, 18); write(Math.round(100 * v / RUNS) + "%", X + BW + 8, y + 24, "#e2e8f0", "600 12px JetBrains Mono, monospace"); });
    write("THE FIRST MOVE", X, 192); ["up", "right", "down", "left"].forEach((t, a) => { const y = 204 + a * 34, p = sol.P[at(...START)][a]; write(t, X, y + 13, "#cbd5e1", "10px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(X + 42, y, BW - 42, 18); ctx.fillStyle = "#c084fc"; ctx.fillRect(X + 42, y, (BW - 42) * p, 18); write(Math.round(100 * p) + "%", X + BW + 8, y + 13, "#e2e8f0", "600 12px JetBrains Mono, monospace"); });
  }, [sol, out, blocked]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// TEMPERATURE α" min={0} max={0.07} step={0.005} value={alpha} onChange={setAlpha} help="How much variety is worth. 0 is ordinary RL. A step costs 0.1 in comparison." />
      <Slider label="// REWARD OF THE LOWER GOAL" min={0.5} max={1} step={0.01} value={low} onChange={setLow} tone="violet" help="The upper goal pays 1.00. Both are equally far away." />
      <Toggle label="// CLOSE THE UPPER GAP" checked={blocked} onChange={setBlocked} help="The wall is closed after training. The robots keep their old plan." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ARRIVE" value={Math.round(100 * got / RUNS) + "%"} accent="#34d399" />
        <StatReadout label="USE THE LOWER GOAL" value={Math.round(100 * out.low / RUNS) + "%"} accent="#2dd4bf" />
        <StatReadout label="STEPS ON AVERAGE" value={got ? (out.steps / got).toFixed(1) : "—"} accent="#fbbf24" />
        <StatReadout label="VARIETY OF THE FIRST MOVE" value={H0.toFixed(2) + " bits"} accent="#c084fc" />
      </div>
      <Legend items={[{ color: "#fbbf24", label: "paths" }, { color: "#e2e8f0", label: "how likely each move is" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Ordinary RL looks for the one best plan. Here that is the upper goal, because it pays
        a tiny bit more. <b>Maximum entropy</b> RL also rewards variety: a robot gets a bonus
        for keeping its options open.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The temperature <b>α</b> sets how much variety is worth compared with the reward.
        </DemoLI>
        <DemoLI>
          Good alternatives stay in use, bad ones hardly ever. A move that costs 0.1 more is
          rare if α is much smaller than 0.1.
        </DemoLI>
        <DemoLI>
          If something changes later, robots with several plans can <b>still arrive</b>. A
          robot with one plan runs into the wall forever.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Too much variety has a price. If the bonus gets close to the cost of a step, walking
        around pays almost as much as arriving. Soft Actor-Critic therefore adjusts α during
        training to reach a chosen amount of variety.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Maximum-entropy RL is the framework behind <b>Soft Actor-Critic</b>, one of
        the strongest continuous-control algorithms, and soft Q-learning. The
        entropy bonus does three useful things: it keeps exploration alive, it makes
        policies robust to perturbations, and it yields the Boltzmann policy π ∝ exp(Q/α), the same temperature-controlled softmax used in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/decoding/`} style={{ color: "#a855f7" }}>LLM
        decoding</a> and the soft routing of a{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/bandit/`} style={{ color: "#a855f7" }}>bandit</a>.
      </DemoP>
      <DemoP>
        It generalizes ordinary{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/value-iteration/`} style={{ color: "#a855f7" }}>value
        iteration</a> (recovered as α→0) and connects to the KL-regularized
        objective behind{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/ppo/`} style={{ color: "#a855f7" }}>PPO</a>{" "}
        and <a href={`${window.__DM_BASE || "../../"}visualize/dpo/`} style={{ color: "#a855f7" }}>RLHF</a>,
        where "stay high-entropy / stay near a reference" is exactly what keeps a
        policy from collapsing. Modern SAC even tunes α automatically to hit a
        target entropy.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Maximum-Entropy RL (Soft Value Iteration)"
      subtitle="Why it can pay to keep several plans"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Yellow lines are the paths of 60 robots that all use the same plan.","The white strokes in each cell show how likely each move is.","The bars on the right show where 400 robots end up."],
  tries: [
    { ask: "What does ordinary RL do?",
      set: { "// TEMPERATURE α": 0 }, do: [], after: 400, check: ["USE THE LOWER GOAL = 0", "ARRIVE = 100"],
      see: "All robots take exactly the same path to the upper goal.",
      why: "It pays 1.00 instead of 0.95. Without a bonus for variety, even a tiny advantage decides everything." },
    { ask: "What if its path is closed afterward?",
      set: { "// TEMPERATURE α": 0, "// CLOSE THE UPPER GAP": true }, do: [], after: 400, check: ["ARRIVE = 0"],
      see: "No robot arrives. They all stand at the closed gap.",
      why: "The plan was learned for the old map and contains no second choice." },
    { ask: "Does variety help here?",
      set: { "// TEMPERATURE α": 0.05, "// CLOSE THE UPPER GAP": true }, do: [], after: 400, check: ["ARRIVE > 12", "USE THE LOWER GOAL > 12"],
      see: "About a quarter of the robots still arrive, because they use the lower gap.",
      why: "The robots learned to use both ways, although one was a bit worse. Open the gap again to see the price: slightly longer paths." },
  ],
  math: [String.raw`J(\pi) = \mathbb{E}\Big[\sum_t r_t + \alpha\, \mathcal{H}\big(\pi(\cdot \mid s_t)\big)\Big], \qquad \pi(a \mid s) = \frac{e^{Q(s,a)/\alpha}}{\sum_{a'} e^{Q(s,a')/\alpha}}`, "The agent collects reward plus α times the variety H of its choices. The best plan is then a softmax over the values."],
  trap: "Thinking α is only noise for exploration. It changes the goal itself: with α > 0 the best policy stays random, even after training is finished.",
  say: "SAC learns a soft Q function and tunes α to reach a target entropy. The benefits are better exploration, robustness and less sensitive training.",
};

window.mountDemo(<MaxEntropyRLDemo />);
