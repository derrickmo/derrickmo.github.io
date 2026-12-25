// games/snake-dqn.jsx — a snake that learns to eat from rewards alone. Tabular Q-learning: eleven
// yes-or-no facts about the situation, three moves, some random moves, and one correction per step.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const N = 14, CELL = 28, W = N * CELL, H = W + 156;      // the board, and the strip with curve and values below it
const ALPHA = 0.1, GAMMA = 0.9, MOVES = ["ahead", "right", "left"];
const right = (d) => [d[1], -d[0]], left = (d) => [-d[1], d[0]], turn = (d, a) => (a === 0 ? d : a === 1 ? right(d) : left(d));
const plus = (a, b) => [a[0] + b[0], a[1] + b[1]], same = (a, b) => a[0] === b[0] && a[1] === b[1];
const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

function newGame(g) { const c = N >> 1; g.snake = [[c, c], [c, c - 1], [c, c - 2]]; g.dir = [0, 1]; g.hunger = 0; g.score = 0; newFood(g); }
function newFood(g) { do g.food = [(Math.random() * N) | 0, (Math.random() * N) | 0]; while (g.snake.some((p) => same(p, g.food))); }
const newAgent = () => { const g = { Q: {}, eps: 1, games: 0, best: 0, hist: [], curve: [] }; newGame(g); return g; };
const hits = (g, p) => p[0] < 0 || p[0] >= N || p[1] < 0 || p[1] >= N || g.snake.some((s, i) => i < g.snake.length - 1 && same(s, p));
const stateOf = (g) => { const h = g.snake[0], d = g.dir, f = g.food; return [hits(g, plus(h, d)), hits(g, plus(h, right(d))), hits(g, plus(h, left(d))), f[0] < h[0], f[0] > h[0], f[1] < h[1], f[1] > h[1], d[0] < 0, d[0] > 0, d[1] < 0, d[1] > 0].map(Number).join(""); };
const valuesOf = (g, k) => g.Q[k] || (g.Q[k] = [0, 0, 0]);

function step(g) {
  const q = valuesOf(g, stateOf(g)), a = Math.random() < g.eps ? (Math.random() * 3) | 0 : q.indexOf(Math.max(...q));
  const d = turn(g.dir, a), h = g.snake[0], next = plus(h, d); let reward, done = false;
  if (hits(g, next)) { reward = -10; done = true; }
  else {
    g.dir = d; const closer = dist(next, g.food) < dist(h, g.food); g.snake.unshift(next);
    if (same(next, g.food)) { reward = 10; g.score++; g.hunger = 0; newFood(g); }
    else { g.snake.pop(); reward = closer ? 1 : -1; if (++g.hunger > N * N * 2) { reward = -10; done = true; } }
  }
  const target = done ? reward : reward + GAMMA * Math.max(...valuesOf(g, stateOf(g)));
  q[a] += ALPHA * (target - q[a]);
  if (!done) return;
  g.best = Math.max(g.best, g.score); g.hist.push(g.score); if (g.hist.length > 30) g.hist.shift();
  g.curve.push(g.hist.reduce((x, y) => x + y, 0) / g.hist.length); g.games++; g.eps = Math.max(0.01, g.eps * 0.99); newGame(g);
}

function SnakeDemo() {
  const canvasRef = _useRef(null), agent = _useRef(null), live = _useRef({});
  const [, force] = _useState(0);
  const [running, setRunning] = _useState(true), [speed, setSpeed] = _useState(10);
  if (!agent.current) agent.current = newAgent();
  Object.assign(live.current, { running, speed });

  function draw() {
    const ctx = window.fitCanvas(canvasRef.current, W, H); if (!ctx) return;
    const g = agent.current, q = valuesOf(g, stateOf(g)), best = q.indexOf(Math.max(...q)); ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(96,165,250,0.10)"; ctx.lineWidth = 1; for (let i = 0; i <= N; i++) { ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, W); ctx.moveTo(0, i * CELL); ctx.lineTo(W, i * CELL); ctx.stroke(); }
    MOVES.forEach((_, a) => { const p = plus(g.snake[0], turn(g.dir, a)); if (p[0] < 0 || p[1] < 0 || p[0] >= N || p[1] >= N) return; ctx.fillStyle = q[a] < 0 ? "rgba(248,113,113,0.35)" : a === best ? "rgba(52,211,153,0.40)" : "rgba(148,163,184,0.18)"; ctx.fillRect(p[1] * CELL + 1, p[0] * CELL + 1, CELL - 2, CELL - 2); });
    ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc((g.food[1] + 0.5) * CELL, (g.food[0] + 0.5) * CELL, CELL * 0.32, 0, 7); ctx.fill();
    g.snake.forEach((p, i) => { ctx.fillStyle = i ? "#c084fc" : "#e0e7ff"; ctx.fillRect(p[1] * CELL + 2, p[0] * CELL + 2, CELL - 4, CELL - 4); });
    const c = g.curve, n = Math.max(50, c.length), box = [32, W + 30, 212, H - 30], ax = window.drawAxes(ctx, box, { x: [0, n], y: [0, Math.max(5, ...c)], xLabel: "games", xTicks: window.niceTicks(0, n, 3), yTicks: window.niceTicks(0, Math.max(5, ...c), 3) });
    ctx.fillStyle = "#94a3b8"; ctx.font = "10px JetBrains Mono, monospace"; ctx.fillText("AVERAGE FOOD PER GAME", 32, W + 20);
    ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); const jump = Math.max(1, Math.floor(c.length / 200)); for (let i = 0; i < c.length; i += jump) (i ? ctx.lineTo : ctx.moveTo).call(ctx, ax.sx(i + 1), ax.sy(c[i])); ctx.stroke();
    ctx.fillStyle = "#94a3b8"; ctx.fillText("WHAT IT EXPECTS IF IT GOES", 234, W + 20); const big = Math.max(10, ...q.map(Math.abs)), mid = 318;
    [2, 0, 1].forEach((a, i) => { const y = W + 44 + i * 26, len = 34 * q[a] / big; ctx.textAlign = "left"; ctx.fillStyle = "#cbd5e1"; ctx.fillText(MOVES[a], 234, y + 4); ctx.fillStyle = q[a] < 0 ? "#f87171" : a === best ? "#34d399" : "#64748b"; ctx.fillRect(Math.min(mid, mid + len), y - 6, Math.abs(len), 12); ctx.textAlign = "right"; ctx.fillStyle = "#e2e8f0"; ctx.fillText((q[a] < 0 ? "−" : "") + Math.abs(q[a]).toFixed(1), W - 2, y + 4); ctx.textAlign = "left"; });
    ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mid, W + 32); ctx.lineTo(mid, W + 108); ctx.stroke();
  }
  const show = () => { draw(); force((x) => x + 1); };
  function reset() { agent.current = newAgent(); setRunning(true); show(); }
  function ahead() { const g = agent.current, to = g.games + 100; while (g.games < to) step(g); show(); }

  _useEffect(() => {
    let raf = 0, k = 0; const due = window.makePacer();
    const loop = (t) => { const n = due(t, live.current.speed); if (live.current.running) for (let i = 0; i < n; i++) step(agent.current); draw(); if (++k % 6 === 0) force((x) => x + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, []);

  const g = agent.current;
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// MOVES PER SECOND" value={String(speed)} onChange={(v) => setSpeed(+v)} options={[{ value: "10", label: "10" }, { value: "100", label: "100" }, { value: "1500", label: "1,500" }]} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => setRunning(!running)} primary tone="violet">{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={ahead}>+100 GAMES</DemoButton>
        <DemoButton onClick={reset}>RESET</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="GAMES PLAYED" value={g.games} accent="var(--violet-lt)" />
        <StatReadout label="RANDOM MOVES" value={Math.round(g.eps * 100) + "%"} />
        <StatReadout label="AVERAGE OF THE LAST 30" value={g.curve.length ? g.curve[g.curve.length - 1].toFixed(1) : "—"} accent="#34d399" />
        <StatReadout label="BEST GAME" value={g.best} accent="#fbbf24" />
        <StatReadout label="SITUATIONS IT KNOWS" value={Object.keys(g.Q).length} accent="#60a5fa" />
      </div>
      <Legend items={[{ color: "#e0e7ff", label: "head" }, { color: "#c084fc", label: "body" }, { color: "#fbbf24", label: "food" }, { color: "#34d399", label: "the move it likes best" }, { color: "#f87171", label: "it expects to lose points" }]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        Nobody told this snake the rules. It learns them from <b>reward</b>. This is{" "}
        <b>Q-learning</b>: the agent keeps a table estimating the value of each action
        in each situation, where a situation is a compact 11-feature state covering
        danger straight, left and right, which way the food is, and which way it is
        heading.
      </DemoP>
      <DemoUL>
        <DemoLI>
          It gets <b>+10</b> for eating and <b>−10</b> for dying, plus small nudges for
          moving toward or away from food.
        </DemoLI>
        <DemoLI>
          After each move it updates its estimate toward{" "}
          <i>reward plus the best it expects next</i>, the temporal-difference update
          at the heart of RL.
        </DemoLI>
        <DemoLI>
          Watch <b>ε</b> decay. At first it acts randomly to discover what works, then
          increasingly <i>exploits</i> the policy it has learned, and the{" "}
          <span style={{ color: "#34d399" }}>average score</span> climbs from near-zero
          to consistently feeding itself.
        </DemoLI>
      </DemoUL>
      <DemoP>
        That explore-versus-exploit balance, and learning purely from delayed reward,
        is the same machinery, scaled up to deep networks, behind game-playing agents
        and the RLHF step that aligns modern LLMs. Crank the speed to fast-forward
        thousands of episodes.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Snake is a compact, complete reinforcement-learning loop: state → action → reward →
        temporal-difference update, the same Q-learning at the core of the gridworld and
        value-iteration demos, but driving a game you can watch improve. The crucial design
        move is the <b>state representation</b>: collapsing the whole board into 11 relevant
        features (nearby dangers, food direction, heading) so a small table can generalize
        instead of memorizing every configuration.
      </DemoP>
      <DemoP>
        That representation choice is exactly the wall tabular RL hits, and exactly what <b>Deep Q-Networks</b> solved by replacing the table with a neural network that
        learns its own features from raw input (Atari straight from pixels). The
        explore-then-exploit arc you watch as ε decays, and learning from delayed reward, is
        the same machinery that scales up to game-playing agents and the RLHF step used to
        align modern LLMs.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} topic="REINFORCEMENT LEARNING" title="Snake: Self-Taught"
      subtitle="The snake knows no rules. It only gets points for food and loses points when it dies."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      backHref={`${window.__DM_BASE || "../../"}play/`} backLabel="PLAY" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "At first the snake moves completely at random. After every move, it corrects a table with one entry for each situation and direction. Slowly it trusts this table more. The three fields around its head show what it thinks of each move.",
  tries: [
    { ask: "How fast does it learn?",
      set: {  }, do: ["RESET", "+100 GAMES", "+100 GAMES", "+100 GAMES"], after: 1500, check: ["AVERAGE OF THE LAST 30 > 5", "RANDOM MOVES < 10"],
      see: "After 100 games it finds about two pieces of food per game, after 200 about five, and after 300 about ten.",
      why: "Food is worth 10 points, death −10. The value of a move also contains the value of what comes next, so it spreads backward from the food." },
    { ask: "Why does it begin with nonsense?",
      set: { "// MOVES PER SECOND": "10" }, do: ["RESET"], after: 2500, check: ["RANDOM MOVES > 90"],
      see: "Almost all moves are random, and it dies quickly. The three values are near zero.",
      why: "At the beginning the table is empty. Only by trying can it find out what is good. The share of random moves falls by 1% per game." },
    { ask: "Why does it stop getting better?",
      set: { "// MOVES PER SECOND": "100" }, do: ["RESET", "+100 GAMES", "+100 GAMES", "+100 GAMES", "+100 GAMES", "+100 GAMES", "+100 GAMES", "+100 GAMES"], after: 1500, check: ["AVERAGE OF THE LAST 30 > 10", "SITUATIONS IT KNOWS < 257"],
      see: "The curve stops rising at about 20. The snake now mostly dies in its own coils.",
      why: "It sees only the three fields around its head and the direction of the food. There are only 256 situations, and it knows almost all of them. None of them says that a way is a dead end." },
  ],
  math: [String.raw`Q(s,a) \leftarrow Q(s,a) + \alpha \left[ r + \gamma \max_{a'} Q(s',a') - Q(s,a) \right]`, "Q is the table: the value of action a in situation s. r is the reward, γ = 0.9 says how much the future counts, and α = 0.1 is the size of the correction."],
  trap: "Making the reward too clever. This snake gets a small point for coming closer to the food. If that were more than the loss for moving away, it would go in circles to collect points.",
  say: "This is tabular Q-learning with an epsilon-greedy policy: off-policy, model-free, bootstrapped. It works because the state is compressed to eleven bits. With the raw board as input the table would explode, and a network must approximate Q. That is DQN, with replay memory and a target network for stability.",
};

window.mountDemo(<SnakeDemo />);
