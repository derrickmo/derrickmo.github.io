// demos/actor-critic.jsx — one-step (online) tabular actor-critic in a gridworld.
//
// Two learned objects, one shared signal. The CRITIC keeps a value table V(s);
// the ACTOR keeps policy logits theta(s, a) -> softmax. Each step from state s:
//   - sample a ~ softmax(theta[s]); take it; observe r, s'
//   - TD error:  delta = r + gamma * V[s']  -  V[s]     (V[s']=0 if s' terminal)
//   - critic:    V[s]        += alphaV * delta
//   - actor:     theta[s][k] += alphaA * delta * ( 1{k=a} - pi_k )   (∇ log π)
//
// The SAME delta updates both heads — that's the whole idea. The critic learns
// to predict return, and its TD error becomes the (low-variance, bootstrapped)
// advantage that tells the actor which way to shift probability. It's exactly
// the learned baseline that the Policy Gradient demo toggled on/off, but now the
// baseline is a function of state and updates online instead of episode-by-episode.
//
// Left panel: critic V(s) heatmap. Right panel: actor policy (arrows sized by
// probability, agent token animating). Bottom: smoothed episode return.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const N = 5, CELL = 48, TOP = 20, W = 720, H = 372, RX = 268;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up,right,down,left
const CROWD = 30, START = [0, 4], GOAL = [4, 0], TRAP = [4, 2], WALLS = new Set(["2,0", "2,1", "2,3", "2,4"]);
const at = (x, y) => y * N + x, isWall = (x, y) => WALLS.has(x + "," + y), isGoal = (x, y) => x === GOAL[0] && y === GOAL[1], isTrap = (x, y) => x === TRAP[0] && y === TRAP[1];
const softmax = (l) => { const m = Math.max(...l), e = l.map((v) => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0); return e.map((v) => v / s); };
const fresh = () => ({ V: new Array(N * N).fill(0), T: Array.from({ length: N * N }, () => [0, 0, 0, 0]), x: START[0], y: START[1], n: 0, eps: [], path: [], last: null });
const crowd = (seed) => Array.from({ length: CROWD }, (_, k) => ({ s: fresh(), r: window.repeatableRandom(seed * 100 + k) }));   // 30 agents, so that one lucky run does not decide

function stepOnce(s, r, { gamma, la, lc, critic }) {
  const i = at(s.x, s.y), p = softmax(s.T[i]); let u = r(), a = 0; while (a < 3 && u >= p[a]) u -= p[a++];
  let nx = s.x + DIRS[a][0], ny = s.y + DIRS[a][1]; if (nx < 0 || ny < 0 || nx >= N || ny >= N || isWall(nx, ny)) { nx = s.x; ny = s.y; }
  const goal = isGoal(nx, ny), end = goal || isTrap(nx, ny), rew = goal ? 1 : end ? -1 : -0.02, j = at(nx, ny); s.n++;
  const push = (i, a, d) => { const p = softmax(s.T[i]); for (let k = 0; k < 4; k++) s.T[i][k] += la * d * ((k === a ? 1 : 0) - p[k]); };
  if (critic) { const next = end ? 0 : gamma * s.V[j], d = rew + next - s.V[i]; s.last = { v: s.V[i], rew, next, d, i, a }; s.V[i] += lc * d; push(i, a, d); }
  else s.path.push([i, a, rew]);
  s.x = nx; s.y = ny;
  if (end || s.n >= 200) { if (!critic) { let G = 0; const steps = s.path.map(([i, a, r]) => [i, a, r]); for (let t = steps.length - 1; t >= 0; t--) { G = steps[t][2] + gamma * G; steps[t].push(G); } steps.forEach(([i, a, , G]) => push(i, a, G)); s.last = { G, i, a }; s.path = []; } s.eps.push({ goal, n: s.n }); s.x = START[0]; s.y = START[1]; s.n = 0; }
}

function ActorCriticDemo() {
  const canvasRef = _useRef(null), sim = _useRef(null);
  const [critic, setCritic] = _useState(true);
  const [gamma, setGamma] = _useState(0.95);
  const [la, setLa] = _useState(0.4);
  const [lc, setLc] = _useState(0.3);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = seed + "/" + critic; if (!sim.current || sim.current.key !== key) { sim.current = crowd(seed); sim.current.key = key; }
  const all = sim.current, s = all[0].s, P = { gamma, la, lc, critic }, done = Math.min(...all.map((q) => q.s.eps.length)), ends = all.flatMap((q) => q.s.eps.slice(Math.max(0, done - 10), done));
  const share = Array.from({ length: done }, (_, i) => all.filter((q) => q.s.eps[i].goal).length / CROWD), length = Array.from({ length: done }, (_, i) => all.reduce((a, q) => a + q.s.eps[i].n, 0) / CROWD);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write(critic ? "CRITIC: HOW GOOD IS IT TO BE HERE?" : "NO CRITIC: NOTHING TO COMPARE WITH", 0, 11); write("ACTOR: HOW LIKELY IS EACH MOVE?", RX, 11);
    for (const ox of [0, RX]) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = ox + x * CELL, Y = TOP + y * CELL, cx = X + CELL / 2, cy = Y + CELL / 2, i = at(x, y), v = s.V[i], wall = isWall(x, y), g = isGoal(x, y), t = isTrap(x, y);
      ctx.fillStyle = wall ? "#475569" : g ? "#34d399" : t ? "#dc2626" : ox || !critic ? "rgba(148,163,184,0.07)" : v >= 0 ? `rgba(52,211,153,${0.07 + 0.6 * Math.min(1, v)})` : `rgba(248,113,113,${0.07 + 0.9 * Math.min(0.6, -v)})`; ctx.fillRect(X + 1, Y + 1, CELL - 2, CELL - 2);
      if (g || t) { write(g ? "+1" : "−1", cx, cy + 5, g ? "#052e1f" : "#fff", "600 14px JetBrains Mono, monospace", "center"); continue; } if (wall) continue;
      if (!ox) { if (critic) write(v.toFixed(2), cx, cy + 4, "#e2e8f0", "11px JetBrains Mono, monospace", "center"); }
      else softmax(s.T[i]).forEach((p, a) => { const [dx, dy] = DIRS[a], L = 3 + 17 * p; ctx.globalAlpha = 0.25 + 0.75 * p; ctx.strokeStyle = ctx.fillStyle = "#fbbf24"; ctx.lineWidth = 1 + 4 * p; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + dx * L, cy + dy * L); ctx.stroke(); if (p > 0.4) { ctx.beginPath(); ctx.moveTo(cx + dx * (L + 5), cy + dy * (L + 5)); ctx.lineTo(cx + dx * (L - 2) + dy * 5, cy + dy * (L - 2) + dx * 5); ctx.lineTo(cx + dx * (L - 2) - dy * 5, cy + dy * (L - 2) - dx * 5); ctx.fill(); } ctx.globalAlpha = 1; });
    }
    for (const ox of [0, RX]) { ctx.strokeStyle = "#60a5fa"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(ox + (s.x + 0.5) * CELL, TOP + (s.y + 0.5) * CELL, 17, 0, 7); ctx.stroke(); }
    // the signal both learn from
    write(critic ? "THE LAST STEP: WAS IT BETTER THAN EXPECTED?" : "THE LAST EPISODE: ONE NUMBER FOR ALL ITS MOVES", 0, 288); const l = s.last, box = (x, w, a, b, c = "#e2e8f0") => { ctx.fillStyle = "rgba(148,163,184,0.08)"; ctx.beginPath(); ctx.roundRect(x, 298, w, 48, 6); ctx.fill(); write(a, x + w / 2, 315, "#94a3b8", "10px JetBrains Mono, monospace", "center"); write(b, x + w / 2, 336, c, "600 15px JetBrains Mono, monospace", "center"); }, f = (v) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(2);
    if (critic) { const d = l ? l.d : 0; box(0, 104, "reward", l ? f(l.rew) : "?"); write("+", 114, 328, "#94a3b8", "16px JetBrains Mono, monospace", "center"); box(124, 128, "expected there", l ? f(l.next) : "?"); write("−", 262, 328, "#94a3b8", "16px JetBrains Mono, monospace", "center"); box(272, 118, "expected here", l ? f(l.v) : "?"); write("=", 400, 328, "#94a3b8", "16px JetBrains Mono, monospace", "center"); box(410, 98, "surprise δ", l ? f(d) : "?", d >= 0 ? "#34d399" : "#f87171"); }
    else { box(0, 252, "return of the first move", l && l.G !== undefined ? f(l.G) : "?", l && l.G >= 0 ? "#34d399" : "#f87171"); write("every move of the episode is pushed by its return", 268, 326, "#94a3b8", "10px JetBrains Mono, monospace"); }
    const n = Math.max(60, done), a = window.drawAxes(ctx, [566, 32, W - 6, 132], { x: [0, n], y: [0, 100], xTicks: [0, n], yTicks: [0, 50, 100], yFmt: (v) => v + "%" }); write("OF 30 AGENTS, HOW MANY ARRIVE", 536, 11); ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); share.forEach((v, i) => ctx.lineTo(a.sx(i + 1), a.sy(100 * v))); ctx.stroke();
    const b = window.drawAxes(ctx, [566, 184, W - 6, 260], { x: [0, n], y: [0, 200], xTicks: [0, n], yTicks: [0, 100, 200], xLabel: "episode" }); write("STEPS PER EPISODE, AVERAGE", 536, 168); ctx.strokeStyle = "#c084fc"; ctx.beginPath(); length.forEach((v, i) => ctx.lineTo(b.sx(i + 1), b.sy(v))); ctx.stroke();
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const n = due(t, 120); for (let i = 0; i < n; i++) sim.current.forEach((q) => stepOnce(q.s, q.r, P)); if (n) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, gamma, la, lc, critic]);
  const many = (n) => { setRunning(false); all.forEach(({ s, r }) => { while (s.eps.length < done + n) stepOnce(s, r, P); }); setTick((v) => v + 1); };

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); all.forEach((q) => stepOnce(q.s, q.r, P)); setTick((v) => v + 1); }}>ONE STEP</DemoButton>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => many(50)}>50 EPISODES</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <SegmentedControl label="// THE ACTOR LEARNS FROM" value={critic ? "critic" : "return"} onChange={(v) => { setRunning(false); setCritic(v === "critic"); }} options={[{ value: "critic", label: "Critic's surprise" }, { value: "return", label: "Total return" }]}
        help="With a critic, every step gets its own feedback. Without one, the actor waits for the end of the episode and uses the sum of rewards." />
      <Slider label="// ACTOR LEARNING RATE" min={0.05} max={2} step={0.05} value={la} onChange={setLa} help="How strongly each signal changes the probabilities." />
      <Slider label="// CRITIC LEARNING RATE" min={0.02} max={1} step={0.02} value={lc} onChange={setLc} tone="violet" help="How fast the value estimates move." />
      <Slider label="// DISCOUNT γ" min={0.5} max={0.99} step={0.01} value={gamma} onChange={setGamma} tone="violet" help="What a reward is worth one step later." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="EPISODES" value={done} />
        <StatReadout label="REACH THE GOAL NOW" value={ends.length ? Math.round(100 * ends.filter((e) => e.goal).length / ends.length) + "%" : "—"} accent="#34d399" />
        <StatReadout label="STEPS PER EPISODE" value={ends.length ? (ends.reduce((a, e) => a + e.n, 0) / ends.length).toFixed(1) : "—"} accent="#c084fc" />
        <StatReadout label="SHORTEST ROUTE" value="8 steps" accent="#94a3b8" />
      </div>
      <Legend items={[{ color: "#34d399", label: "good place" }, { color: "#f87171", label: "bad place" }, { color: "#60a5fa", label: "one of 30 agents" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Two learners share the work. The <b>critic</b> estimates how good it is to be in each
        cell. The <b>actor</b> decides what to do there. After every step the critic compares
        what happened with what it had expected.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The difference is the <b>surprise</b> δ. If the step was better than expected, the
          actor makes that move more likely. If it was worse, less likely.
        </DemoLI>
        <DemoLI>
          The critic uses the same number to correct <b>itself</b>.
        </DemoLI>
        <DemoLI>
          Once everything goes as expected, δ is close to zero and both stop changing.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Without a critic, all moves of an episode are praised or blamed together, good ones
        too. With small learning steps this evens out over time. With large steps a few
        unlucky episodes can teach an agent a bad habit that it <b>never loses</b>, such as
        walking in circles. 30 agents learn at the same time, so you can see how often.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the bridge between the two halves of RL. The{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/policy-gradient/`} style={{ color: "#a855f7" }}>Policy Gradient</a>{" "}
        demo had a running-mean baseline you could toggle to cut variance.
        Actor-critic <i>replaces that baseline with a learned value function</i>, a
        critic specific to each state that updates online, step by step, instead of
        waiting for the episode to finish. The TD error is the advantage, and the
        critic is the baseline that makes it low-variance.
      </DemoP>
      <DemoP>
        Almost every modern policy method is an actor-critic:
      </DemoP>
      <DemoUL>
        <DemoLI>A2C and A3C run this exact update in parallel across workers.</DemoLI>
        <DemoLI>
          PPO adds a clipped trust region and a GAE-smoothed advantage on top of the
          same actor and critic.
        </DemoLI>
        <DemoLI>
          In RLHF the actor is the language model and the critic is a value head
          predicting the reward-model score.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Actor-Critic"
      subtitle="One learner acts, the other judges"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The left map shows the critic: green cells are good places to be, red ones are bad.","The right map shows the actor: a longer arrow is a more likely move.","The boxes below show the last step and how surprising it was."],
  tries: [
    { ask: "Can two beginners teach each other?",
      set: { "// ACTOR LEARNING RATE": 0.4 }, do: ["RESET", "50 EPISODES", "50 EPISODES"], after: 400, check: ["REACH THE GOAL NOW > 90"],
      see: "Nearly all of the 30 agents now reach the goal, and most take a short way.",
      why: "The critic starts with no idea. Rewards near the goal correct it first, and its better judgment then guides the actor." },
    { ask: "What happens without the critic?",
      set: { "// THE ACTOR LEARNS FROM": "Total return", "// ACTOR LEARNING RATE": 1 }, do: ["RESET", "50 EPISODES", "50 EPISODES"], after: 400, check: ["REACH THE GOAL NOW < 70"],
      see: "Many agents never arrive. They walk around until the time is up.",
      why: "One number judges all moves of an episode. With large learning steps, a few unlucky episodes are enough to fix a bad habit." },
    { ask: "Is the critic safe with the same large steps?",
      set: { "// THE ACTOR LEARNS FROM": "Critic's surprise", "// ACTOR LEARNING RATE": 1 }, do: ["RESET", "50 EPISODES", "50 EPISODES"], after: 400, check: ["REACH THE GOAL NOW > 90", "STEPS PER EPISODE < 12"],
      see: "Nearly all agents reach the goal, close to the shortest route of 8 steps.",
      why: "Each move gets its own feedback, compared with what was expected there. A good move in a bad episode is still praised." },
  ],
  math: [String.raw`\delta = r + \gamma V(s') - V(s), \qquad V(s) \leftarrow V(s) + \alpha_c\,\delta, \qquad \theta \leftarrow \theta + \alpha_a\,\delta\,\nabla_\theta \log \pi_\theta(a \mid s)`, "The surprise δ is the reward plus the value of the new cell, minus the value of the old one. Both learners use it."],
  trap: "Using δ without stopping at the end of an episode. After the last step there is no next state, so its value has to be 0.",
  say: "Actor-critic methods replace the noisy return with a learned estimate. That lowers the variance, but adds bias as long as the critic is wrong. PPO, A2C and SAC are all built this way.",
};

window.mountDemo(<ActorCriticDemo />);
