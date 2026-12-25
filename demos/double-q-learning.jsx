// demos/double-q-learning.jsx — maximization bias and the double-estimator fix
// (Sutton & Barto, Example 6.7, the A/B MDP; van Hasselt 2010).
//
// The toy MDP: from A you can go RIGHT (terminate, reward 0) or LEFT to B; from B
// every action terminates with reward ~ N(-0.1, σ²). Going right is optimal
// (0 > -0.1). But Q-learning bootstraps off max_a Q(B,a), and the max of noisy
// estimates is biased HIGH — so Q(A,left) is overestimated and the agent wrongly
// prefers LEFT. Double Q-learning keeps two value tables and uses one to pick the
// action and the OTHER to evaluate it, decoupling selection from evaluation and
// removing the bias. We run many independent copies of each method in parallel and
// plot the fraction choosing LEFT vs episode — the canonical Figure 6.5. Real
// tabular runs.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle,
} = window;

const W = 720, H = 430, RUNS = 200, ALPHA = 0.1, TRUE_B = -0.1;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const arg = (a) => { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i; return b; };
// 200 independent agents per method, so that the curves show the method and not luck
function newRun(seed, n) { return { r: window.repeatableRandom(seed), q: Array.from({ length: RUNS }, () => ({ L: 0, B: new Array(n).fill(0) })), d: Array.from({ length: RUNS }, () => ({ L: [0, 0], B: [new Array(n).fill(0), new Array(n).fill(0)] })), hist: [], left: [0, 0], n: 0 }; }
function episode(m, n, noise, eps) {
  const { r } = m; let cq = 0, cd = 0;
  const goLeft = (v) => (r() < eps ? r() < 0.5 : v > 0 || (v === 0 && r() < 0.5));
  for (const s of m.q) if (goLeft(s.L)) { cq++; const a = r() < eps ? (r() * n) | 0 : arg(s.B); s.L += ALPHA * (Math.max(...s.B) - s.L); s.B[a] += ALPHA * (TRUE_B + noise * gauss(r) - s.B[a]); }
  for (const s of m.d) if (goLeft(s.L[0] + s.L[1])) { cd++; const a = r() < eps ? (r() * n) | 0 : arg(s.B[0].map((v, i) => v + s.B[1][i])), k = r() < 0.5 ? 0 : 1; s.L[k] += ALPHA * (s.B[1 - k][arg(s.B[k])] - s.L[k]); s.B[k][a] += ALPHA * (TRUE_B + noise * gauss(r) - s.B[k][a]); }
  m.n++; m.left[0] += cq; m.left[1] += cd; m.hist.push([cq / RUNS, cd / RUNS]);
}

function DoubleQDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [n, setN] = _useState(10);
  const [noise, setNoise] = _useState(1);
  const [eps, setEps] = _useState(0.1);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = [seed, n, noise, eps].join("/"); if (!run.current || run.current.key !== key) { run.current = newRun(seed, n); run.current.key = key; }
  const m = run.current, vq = m.q.reduce((s, x) => s + x.L, 0) / RUNS, vd = m.d.reduce((s, x) => s + (x.L[0] + x.L[1]) / 2, 0) / RUNS, one = m.q[0].B, top = arg(one), recent = m.hist.slice(-50), pct = (k) => recent.reduce((s, h) => s + h[k], 0) / Math.max(1, recent.length);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const node = (x, y, t, c, w = 44) => { ctx.fillStyle = "#0a1022"; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 15, w, 30, 8); ctx.fill(); ctx.stroke(); write(t, x, y + 4, "#e2e8f0", "600 11px JetBrains Mono, monospace", "center"); }, link = (a, b, c, w = 2) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); };
    // the game
    write("THE GAME: LEFT LOSES 0.1 ON AVERAGE, RIGHT ENDS WITH 0", 0, 11); link([250, 100], [160, 100], "#f87171"); link([250, 100], [330, 100], "#34d399"); for (let i = 0; i < n; i++) link([160, 100], [44, 32 + i * 136 / Math.max(1, n - 1)], "rgba(248,113,113,0.5)", 1); node(250, 100, "start", "#fbbf24", 56); node(152, 100, "B", "#f87171"); node(342, 100, "end: 0", "#34d399", 58); write("left", 200, 92, "#f87171", undefined, "center"); write("right", 296, 92, "#34d399", undefined, "center"); write(`${n} moves,`, 0, 190); write(`each pays −0.1 ± ${noise.toFixed(1)}`, 0, 202);
    // what one agent believes about B
    const lim = Math.max(0.3, ...one.map(Math.abs)) * 1.15, a = window.drawAxes(ctx, [424, 32, W - 42, 186], { x: [-0.5, n - 0.5], y: [-lim, lim], xTicks: [], yTicks: window.niceTicks(-lim, lim, 4), yFmt: (v) => +v.toFixed(2) }); write("WHAT ONE Q-LEARNING AGENT BELIEVES ABOUT THESE MOVES", 394, 11); ctx.strokeStyle = "#34d399"; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(424, a.sy(TRUE_B)); ctx.lineTo(W - 42, a.sy(TRUE_B)); ctx.stroke(); ctx.setLineDash([]); write("truth", W - 36, a.sy(TRUE_B) + 3, "#34d399");
    one.forEach((v, i) => { const x = a.sx(i); ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, a.sy(TRUE_B)); ctx.lineTo(x, a.sy(v)); ctx.stroke(); ctx.fillStyle = i === top && m.n ? "#f87171" : "#93c5fd"; ctx.beginPath(); ctx.arc(x, a.sy(v), i === top && m.n ? 7 : 4, 0, 7); ctx.fill(); }); if (m.n) write("it believes this one", a.sx(top), a.sy(one[top]) - 11, "#f87171", undefined, top > n * 0.7 ? "right" : top < n * 0.3 ? "left" : "center");
    // choices over time
    const N = Math.max(300, m.n), b = window.drawAxes(ctx, [36, 252, W - 8, H - 26], { x: [0, N], y: [0, 100], xTicks: window.niceTicks(0, N, 5), yTicks: [0, 25, 50, 75, 100], yFmt: (v) => v + "%", xLabel: "episode" }); write("HOW MANY OF 200 AGENTS GO LEFT, THE WRONG WAY", 0, 238); ctx.strokeStyle = "#cbd5e1"; ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(36, b.sy(eps * 50)); ctx.lineTo(W - 8, b.sy(eps * 50)); ctx.stroke(); ctx.setLineDash([]); write("random moves only", 42, b.sy(eps * 50) - 4, "#cbd5e1");
    [["#f87171", 0], ["#34d399", 1]].forEach(([c, k]) => { ctx.strokeStyle = c; ctx.lineWidth = 2.2; ctx.beginPath(); let e = null; m.hist.forEach((h, i) => { e = e === null ? h[k] : 0.9 * e + 0.1 * h[k]; ctx.lineTo(b.sx(i + 1), b.sy(100 * e)); }); ctx.stroke(); });
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = due(t, 60); for (let i = 0; i < k; i++) episode(run.current, n, noise, eps); if (k) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); for (let i = 0; i < 100; i++) episode(m, n, noise, eps); setTick((v) => v + 1); }}>100 EPISODES</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// MOVES AT B" min={1} max={30} step={1} value={n} onChange={setN} help="The more options, the higher the best-looking one is by pure luck." />
      <Slider label="// LUCK IN THE REWARDS" min={0} max={2} step={0.1} value={noise} onChange={setNoise} tone="violet" help="How much the rewards at B vary. 0 means they always pay exactly −0.1." />
      <Slider label="// EXPLORATION ε" min={0.02} max={0.4} step={0.02} value={eps} onChange={setEps} help="Share of random moves. Half of them go left." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="LEFT WITH Q-LEARNING" value={m.n ? Math.round(100 * pct(0)) + "%" : "—"} accent="#f87171" />
        <StatReadout label="LEFT WITH DOUBLE Q" value={m.n ? Math.round(100 * pct(1)) + "%" : "—"} accent="#34d399" />
        <StatReadout label="Q-LEARNING THINKS LEFT IS WORTH" value={vq.toFixed(2)} accent="#f87171" />
        <StatReadout label="DOUBLE Q THINKS" value={vd.toFixed(2)} accent="#34d399" />
        <StatReadout label="EPISODES" value={m.n} />
      </div>
      <Legend items={[{ color: "#f87171", label: "Q-learning" }, { color: "#34d399", label: "double Q-learning" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Going right ends the game with 0. Going left leads to B, where every move loses 0.1 on
        average. So left is wrong. But the rewards at B vary a lot, and after a few tries some
        moves look good <b>by luck</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Q-learning</b> values B by its best-looking move. The highest of many noisy
          estimates is almost always too high. This is <b>maximization bias</b>.
        </DemoLI>
        <DemoLI>
          <b>Double Q-learning</b> keeps two separate tables. One chooses the move, the other
          says what it is worth. A lucky entry in one table is rarely lucky in the other.
        </DemoLI>
        <DemoLI>
          In the long run both learn the truth. The bias costs time, and in large networks it
          can also spread.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The same thing happens outside of games. If you test 30 models and report the score
        of the best one, that score is too high. Measure the winner again on fresh data.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Maximization bias is a quiet but pervasive flaw: any time you both select and
        evaluate with the same noisy max, whether Q-learning, value estimates, or "pick the best of N
        validation runs", you overestimate. The double-estimator trick is the
        general fix. In deep RL it became <b>Double DQN</b>, which uses the online
        network to choose the action and the target network to value it, a one-line
        change to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/dqn/`} style={{ color: "#a855f7" }}>DQN</a>{" "}
        that markedly improves Atari scores.
      </DemoP>
      <DemoP>
        This is the cautionary footnote to ordinary{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/gridworld-rl/`} style={{ color: "#a855f7" }}>Q-learning</a>{" "}
        and the off-policy max in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/sarsa-vs-qlearning/`} style={{ color: "#a855f7" }}>SARSA
        vs Q-learning</a>: the very maximization that makes Q-learning learn the optimal
        policy off-policy is also what biases it. The same "optimizer's curse" shows up
        in model selection and in bandits. It is why honest evaluation needs held-out
        data the selection step never touched.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Double Q-Learning"
      subtitle="Why the best-looking option looks better than it is"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Going left loses 0.1 on average, going right ends with 0. So right is correct.","The dots show what one agent believes about the moves at B. The dashed line is the truth.","The chart shows how many of 200 agents go left."],
  tries: [
    { ask: "Do the agents see that left is wrong?",
      set: {  }, do: ["RESET", "100 EPISODES"], after: 400, check: ["LEFT WITH Q-LEARNING > 45", "LEFT WITH DOUBLE Q < 30"],
      see: "Most Q-learning agents still go left. With double Q-learning only a few do.",
      why: "Some of the ten moves had a lucky start. Q-learning takes the highest estimate as the value of B, so left looks like a win." },
    { ask: "Is luck really the reason?",
      set: { "// LUCK IN THE REWARDS": 0 }, do: ["RESET", "100 EPISODES"], after: 400, check: ["LEFT WITH Q-LEARNING < 15", "LEFT WITH DOUBLE Q < 15"],
      see: "Now both methods avoid the left side from the start.",
      why: "If every reward is exactly −0.1, no estimate can be too high by accident. The maximum is harmless without noise." },
    { ask: "Does the mistake go away by itself?",
      set: {  }, do: ["RESET", "100 EPISODES", "100 EPISODES", "100 EPISODES", "100 EPISODES"], after: 400, check: ["LEFT WITH Q-LEARNING < 30"],
      see: "The red line rises first, then falls slowly toward the green one.",
      why: "Every visit to B corrects the move that looked best. After enough visits the lucky estimates are gone, but this takes hundreds of episodes." },
  ],
  math: [String.raw`\mathbb{E}\big[\max_a \hat{Q}(a)\big] \;\ge\; \max_a \mathbb{E}\big[\hat{Q}(a)\big], \qquad Q_1(s,a) \leftarrow Q_1(s,a) + \alpha\big[r + \gamma\, Q_2\big(s', \arg\max_{a'} Q_1(s',a')\big) - Q_1(s,a)\big]`, "The average of a maximum is at least the maximum of the averages. So one table chooses the move and the other one judges it."],
  trap: "Expecting double Q-learning to be exact. It removes the overestimate, but it can estimate a little too low, because the chosen move may not be the really best one.",
  say: "Double DQN needs no extra network. The online network chooses the action, and the target network evaluates it. TD3 and SAC go further and take the smaller of two estimates.",
};

window.mountDemo(<DoubleQDemo />);
