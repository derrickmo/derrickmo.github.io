// demos/dqn.jsx — a real (tiny) Deep Q-Network with the two tricks that made
// DQN work: an experience replay buffer and a separate target network.
//
// Environment: a 1D line, state s in [-1, 1]. Three actions {left, stay, right}
// move s by -0.12 / 0 / +0.12. Reward +1 for landing in the goal band |s|<0.1
// (terminal); otherwise a -0.02 step cost. Episodes cap at 60 steps.
//
// Q-function: a 1 -> H -> 3 MLP (tanh hidden), trained by hand (forward +
// backprop, plain SGD) to minimize the TD loss
//     L = ( Q(s,a) - [ r + gamma * max_a' Q_target(s',a') ] )^2
// over a random minibatch drawn from the replay buffer. The target network is a
// frozen copy of Q, re-synced every C steps.
//
// Two toggles expose WHY those tricks matter:
//   - REPLAY off  -> train on the single most-recent transition (correlated,
//     non-stationary) and watch the Q-curves thrash.
//   - TARGET NET off -> bootstrap off the online net itself (a moving target)
//     and watch the values chase themselves / diverge.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle, SegmentedControl,
} = window;

const W = 720, H = 430, HID = 24, GOAL = 0.1, COST = -0.02, CAP = 1000;
const MOVES = [-0.12, 0, 0.12], NAMES = ["left", "stay", "right"], COLS = ["#60a5fa", "#94a3b8", "#fbbf24"];

const gauss = (r) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const makeNet = (r) => ({ W: Array.from({ length: HID }, () => gauss(r) * 3), b: Array.from({ length: HID }, () => gauss(r) * 1.5), V: [0, 1, 2].map(() => Array.from({ length: HID }, () => gauss(r) * 0.1)), c: [0, 0, 0] });
const copyNet = (n) => ({ W: n.W.slice(), b: n.b.slice(), V: n.V.map((v) => v.slice()), c: n.c.slice() });
const forward = (n, s) => { const h = n.W.map((w, j) => Math.tanh(w * s + n.b[j])); return { h, q: n.V.map((v, k) => v.reduce((x, w, j) => x + w * h[j], n.c[k])) }; };
// the exact values, from value iteration on a fine grid
function exactQ(g) {
  const V = new Array(201).fill(0), s = (i) => -1 + i / 100, id = (x) => Math.round((x + 1) * 100); let Q;
  for (let k = 0; k < 500; k++) { Q = V.map((_, i) => MOVES.map((m) => { const t = Math.max(-1, Math.min(1, s(i) + m)); return Math.abs(t) < GOAL - 1e-9 ? 1 : COST + g * V[id(t)]; })); Q.forEach((q, i) => { V[i] = Math.max(...q); }); }
  return Q;
}
function newRun(seed) { const r = window.repeatableRandom(seed), net = makeNet(r); return { r, net, target: copyNet(net), buf: [], used: [], s: r() * 1.8 - 0.9, n: 0, steps: 0, hist: [], eps: [] }; }

function stepOnce(m, { gamma, lr, eps, sync, replay, target }) {
  const { r, net } = m, { q } = forward(net, m.s), a = r() < eps ? (r() * 3) | 0 : q.indexOf(Math.max(...q)), s2 = Math.max(-1, Math.min(1, m.s + MOVES[a])), goal = Math.abs(s2) < GOAL;
  m.buf.push({ s: m.s, a, r: goal ? 1 : COST, s2, goal }); if (m.buf.length > CAP) m.buf.shift(); m.s = s2; m.n++; m.steps++;
  if (goal || m.n >= 60) { m.eps.push(goal ? m.n : 60); m.s = r() * 1.8 - 0.9; m.n = 0; }
  if (m.buf.length <= 32) return;
  const B = replay ? Array.from({ length: 16 }, () => (r() * m.buf.length) | 0) : [m.buf.length - 1]; m.used = B;
  const G = { W: new Array(HID).fill(0), b: new Array(HID).fill(0), V: [0, 1, 2].map(() => new Array(HID).fill(0)), c: [0, 0, 0] };
  for (const i of B) { const x = m.buf[i], { h, q } = forward(net, x.s), y = x.goal ? x.r : x.r + gamma * Math.max(...forward(target ? m.target : net, x.s2).q), d = Math.max(-1, Math.min(1, q[x.a] - y)) / B.length; for (let j = 0; j < HID; j++) { G.V[x.a][j] += d * h[j]; const e = d * net.V[x.a][j] * (1 - h[j] * h[j]); G.W[j] += e * x.s; G.b[j] += e; } G.c[x.a] += d; }
  for (let j = 0; j < HID; j++) { net.W[j] -= lr * G.W[j]; net.b[j] -= lr * G.b[j]; for (let k = 0; k < 3; k++) net.V[k][j] -= lr * G.V[k][j]; } for (let k = 0; k < 3; k++) net.c[k] -= lr * G.c[k];
  if (m.steps % sync === 0) m.target = copyNet(net);
}
// how far the curves are from the truth, and in how many places the best move is right
function measure(net, T) { let e = 0, ok = 0, n = 0; for (let i = 0; i <= 200; i += 4) { const { q } = forward(net, -1 + i / 100), b = q.indexOf(Math.max(...q)); q.forEach((v, k) => { e += (v - T[i][k]) ** 2; }); if (Math.max(...T[i]) - T[i][b] < 0.02) ok++; n++; } return { err: Math.sqrt(e / n / 3), ok: ok / n }; }

function DQNDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [replay, setReplay] = _useState(true);
  const [target, setTarget] = _useState(true);
  const [gamma, setGamma] = _useState(0.99);
  const [lr, setLr] = _useState(0.3);
  const [eps, setEps] = _useState(0.2);
  const [sync, setSync] = _useState(100);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(3);
  const [, setTick] = _useState(0);
  const key = [seed, replay, target, gamma, lr].join("/"); if (!run.current || run.current.key !== key) { run.current = newRun(seed); run.current.key = key; }
  const m = run.current, T = _useMemo(() => exactQ(gamma), [gamma]), P = { gamma, lr, eps, sync, replay, target }, now = measure(m.net, T);
  const go = (n) => { for (let i = 0; i < n; i++) { stepOnce(run.current, P); if (run.current.steps % 50 === 0) run.current.hist.push(measure(run.current.net, T).err); } };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const Q = Array.from({ length: 101 }, (_, i) => forward(m.net, -1 + i / 50).q), all = Q.flat().concat(T.flat()), lo = Math.min(0.65, ...all) - 0.03, hi = Math.max(1.02, ...all) + 0.03, a = window.drawAxes(ctx, [36, 28, W - 8, 218], { x: [-1, 1], y: [lo, hi], xTicks: [-1, -0.5, 0, 0.5, 1], yTicks: window.niceTicks(lo, hi, 4), yFmt: (v) => +v.toFixed(2), xLabel: "position" });
    write("WHAT THE NETWORK BELIEVES EACH MOVE IS WORTH (SOLID) AND THE EXACT VALUES (DOTTED)", 0, 11); ctx.fillStyle = "rgba(52,211,153,0.14)"; ctx.fillRect(a.sx(-GOAL), 28, a.sx(GOAL) - a.sx(-GOAL), 190); write("goal", a.sx(0), 40, "#34d399", "10px JetBrains Mono, monospace", "center");
    for (let k = 0; k < 3; k++) { ctx.strokeStyle = COLS[k]; ctx.globalAlpha = 0.6; ctx.setLineDash([2, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); T.forEach((q, i) => ctx.lineTo(a.sx(-1 + i / 100), a.sy(q[k]))); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.lineWidth = 2.6; ctx.beginPath(); Q.forEach((q, i) => ctx.lineTo(a.sx(-1 + i / 50), a.sy(q[k]))); ctx.stroke(); }
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(m.s), 218, 6, 0, 7); ctx.fill();
    // the memory
    const y = 262, bw = W / 120, share = CAP / 120; write(`MEMORY: ${m.buf.length} OF ${CAP} STEPS. YELLOW: USED IN THE LAST UPDATE`, 0, y - 8); for (let i = 0; i < 120; i++) { ctx.fillStyle = i * share < m.buf.length ? "rgba(96,165,250,0.35)" : "rgba(148,163,184,0.08)"; ctx.fillRect(i * bw, y, bw - 1.4, 16); } for (const i of m.used) { ctx.fillStyle = "#fbbf24"; ctx.fillRect(Math.floor(i / share) * bw, y, bw - 1.4, 16); }
    // error over time
    const n = Math.max(80, m.hist.length), b = window.drawAxes(ctx, [36, 316, W - 8, H - 26], { x: [0, n * 50], y: [-2, 2], xTicks: window.niceTicks(0, n * 50, 5), xFmt: (v) => v.toLocaleString(), yTicks: [-2, -1, 0, 1, 2], yFmt: (v) => String(+(10 ** v).toFixed(2)), xLabel: "steps" }); write("DISTANCE FROM THE EXACT VALUES. ABOVE 1 THE NETWORK HAS LOST TOUCH WITH REALITY", 0, 302);
    ctx.fillStyle = "rgba(248,113,113,0.08)"; ctx.fillRect(36, 316, W - 44, b.sy(0) - 316); ctx.strokeStyle = now.err > 0.5 ? "#f87171" : "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); m.hist.forEach((e, i) => ctx.lineTo(b.sx((i + 1) * 50), b.sy(Math.max(-2, Math.min(2, Math.log10(e)))))); ctx.stroke();
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const n = due(t, 800); go(n); if (n) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, gamma, lr, eps, sync, replay, target, seed]);

  const recent = m.eps.slice(-30);
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(5000); setTick((v) => v + 1); }}>5000 STEPS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">NEW START</DemoButton>
      </div>
      <Toggle label="// MEMORY (REPLAY)" checked={replay} onChange={setReplay} help="On: each update uses 16 random steps from the last 1,000. Off: only the newest step." />
      <Toggle label="// TARGET NETWORK" checked={target} onChange={setTarget} help="On: the goals for learning come from a copy that changes only now and then. Off: from the network itself." />
      <Slider label="// COPY EVERY ... STEPS" min={10} max={500} step={10} value={sync} onChange={setSync} help="How often the target network is refreshed." />
      <Slider label="// LEARNING RATE" min={0.05} max={0.6} step={0.05} value={lr} onChange={setLr} tone="violet" help="Step size of the network. Changing it starts a new run." />
      <Slider label="// DISCOUNT γ" min={0.8} max={0.99} step={0.01} value={gamma} onChange={setGamma} tone="violet" help="What a reward is worth one step later. Values near 1 make training less stable." />
      <Slider label="// EXPLORATION ε" min={0} max={1} step={0.05} value={eps} onChange={setEps} help="Share of random moves." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="STEPS" value={m.steps.toLocaleString()} />
        <StatReadout label="ERROR OF THE VALUES" value={now.err < 10 ? now.err.toFixed(2) : Math.round(now.err)} accent={now.err < 0.2 ? "#34d399" : "#f87171"} />
        <StatReadout label="PLACES WITH THE RIGHT MOVE" value={Math.round(now.ok * 100) + "%"} accent="#34d399" />
        <StatReadout label="STEPS TO THE GOAL" value={recent.length ? (recent.reduce((a, b) => a + b, 0) / recent.length).toFixed(1) : "—"} accent="#c084fc" />
      </div>
      <Legend items={NAMES.map((n, k) => ({ color: COLS[k], label: n }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        An agent stands somewhere on a line and has to reach the green zone in the middle.
        The position is a number with decimals, so a table with one row per place is not
        possible. A small <b>neural network</b> takes its place: position in, value of each
        move out.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The network learns from its <b>own guesses</b>. The goal for “left” is the reward
          plus what it believes about the next position. An error can feed itself.
        </DemoLI>
        <DemoLI>
          The <b>memory</b> mixes old and new steps. Without it, the network sees the same
          area many times in a row and forgets the rest.
        </DemoLI>
        <DemoLI>
          The <b>target network</b> holds the goals still for a while. Without it, every
          update also moves the goal.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Whether training breaks depends on luck too. Without the target network about half
        of the starts go wrong at these settings, with it hardly any. Press New start a few
        times. A smaller learning rate also helps, at the price of slower learning.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        DQN (Mnih et al., 2015) is what put deep RL on the map: one architecture
        learning to play 49 Atari games from raw pixels and a score. The version here
        is the same algorithm with a 1-input network instead of a convolutional one,
        with ε-greedy behavior, a replay buffer, a periodically synced target net and
        a squared TD loss. Everything that made it famous is a mechanism for{" "}
        <i>stabilizing function approximation under bootstrapping</i>.
      </DemoP>
      <DemoP>
        It is the value-based counterpart to the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/policy-gradient/`} style={{ color: "#a855f7" }}>policy-gradient</a>{" "}
        and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/actor-critic/`} style={{ color: "#a855f7" }}>actor-critic</a>{" "}
        demos: instead of directly parameterizing a policy, DQN learns values and acts
        greedily on them. Three refinements of this exact loop are standard:
      </DemoP>
      <DemoUL>
        <DemoLI>Double-DQN decouples action selection from evaluation.</DemoLI>
        <DemoLI>Dueling heads split value and advantage.</DemoLI>
        <DemoLI>Prioritized replay samples high-error transitions more often.</DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Deep Q-Network (DQN)"
      subtitle="Q-learning with a neural network, and the two tricks that keep it stable"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The solid lines show what the network believes each move is worth at every position. The dotted lines are the exact values.","The bar shows the memory of past steps. Yellow marks the ones used last.","The bottom chart shows the distance from the exact values."],
  tries: [
    { ask: "Can a network learn the values?",
      set: {  }, do: ["5000 STEPS"], after: 500, check: ["ERROR OF THE VALUES < 0.15", "PLACES WITH THE RIGHT MOVE > 85"],
      see: "The solid lines lie on the dotted ones, and the right move is known almost everywhere.",
      why: "The memory supplies a mix of experiences, and the target network keeps the goals still for 100 steps at a time." },
    { ask: "What if the target network is missing?",
      set: { "// TARGET NETWORK": false }, do: ["5000 STEPS"], after: 500, check: ["ERROR OF THE VALUES > 1"],
      see: "The values climb far above 1, although no reward is larger than 1.",
      why: "The network learns from its own guesses. If one is too high, the next goal is too high as well, and the error feeds itself." },
    { ask: "What if there is no memory?",
      set: { "// MEMORY (REPLAY)": false }, do: ["5000 STEPS"], after: 500, check: ["ERROR OF THE VALUES > 1"],
      see: "The values are wrong, and the best move is right in far fewer places.",
      why: "Steps that follow each other are very similar. The network fits the area where the agent is now and spoils the rest." },
  ],
  math: [String.raw`L(\theta) = \mathbb{E}\Big[\big(r + \gamma \max_{a'} Q_{\theta^-}(s', a') - Q_\theta(s, a)\big)^2\Big]`, "θ is the network that learns. θ⁻ is the copy that supplies the goals and changes only now and then."],
  trap: "Expecting these tricks to guarantee success. They make a breakdown rarer. With a small learning rate or a low discount, this small task also works without a target network.",
  say: "Function approximation, bootstrapping and off-policy data together can diverge. That is the deadly triad. Replay breaks up the correlation, and a target network slows down the moving goal.",
};

window.mountDemo(<DQNDemo />);
