// demos/prioritized-replay.jsx — Prioritized Experience Replay (Schaul et al., 2016).
//
// A replay buffer holds transitions; instead of sampling them uniformly, sample
// each with probability ∝ |TD error|^α, so "surprising" transitions are revisited
// more. Because that biases the expected update, correct it with importance-
// sampling weights w_i = (N·P(i))^(-β). On a sparse-reward chain this produces a
// near-perfect BACKWARD SWEEP of value from the goal — the only transition with
// error at first is the goal one, fixing it makes its neighbor the next surprise,
// and so on — while uniform replay wastes most updates on already-correct
// transitions. Two learners share the same buffer and differ only in sampling.
// Real TD value learning; priorities and IS weights computed exactly.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, Toggle, DemoButton, StatReadout, ControlGroup, Legend, SegmentedControl,
} = window;

const W = 720, H = 430, GAMMA = 0.95, CROWD = 40, FLOOR = 0.01, COPIES = 8;
const VIO = "#c084fc", GRAY = "#94a3b8";
// Step i leads to i + 1 and pays nothing, only the last one pays 1. With "luck", one of eight
// recorded steps per place also paid a small jackpot.
const reward = (N, i, k, lucky) => (i === N - 1 ? 1 : 0) + (lucky && k === 0 ? 0.4 : 0);
function exact(N, lucky) { const v = new Array(N).fill(0); for (let i = N - 1; i >= 0; i--) v[i] = (i === N - 1 ? 1 : GAMMA * v[i + 1]) + (lucky ? 0.4 / COPIES : 0); return v; }
const newRun = (N, lucky, seed) => ({ V: new Array(N).fill(0), pr: new Array(N * (lucky ? COPIES : 1)).fill(1), last: -1, r: window.repeatableRandom(seed) });
function update(s, prioritized, { N, lucky, alpha, beta, lr, refresh }) {
  const K = lucky ? COPIES : 1, { V, pr, r } = s, td = (j) => { const i = (j / K) | 0; return reward(N, i, j % K, lucky) + (i === N - 1 ? 0 : GAMMA * V[i + 1]) - V[i]; };
  let j = (r() * pr.length) | 0, w = 1;
  if (prioritized) { const p = pr.map((v) => v ** alpha); let u = r() * p.reduce((a, b) => a + b, 0); j = 0; while (j < p.length - 1 && u > p[j]) u -= p[j++]; if (beta) w = (Math.min(...p) / p[j]) ** beta; }
  const i = (j / K) | 0; V[i] += lr * w * td(j); pr[j] = Math.abs(td(j)) + FLOOR; s.last = i;
  // The step before i now has a different error, too. Plain prioritized replay does not notice that.
  if (refresh && i) for (let k = 0; k < K; k++) pr[(i - 1) * K + k] = Math.abs(td((i - 1) * K + k)) + FLOOR;
}
const rms = (V, T) => Math.sqrt(V.reduce((s, v, i) => s + (v - T[i]) ** 2, 0) / V.length);

function PrioritizedReplayDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [N, setN] = _useState(15);
  const [alpha, setAlpha] = _useState(0.8);
  const [beta, setBeta] = _useState(0);
  const [lr, setLr] = _useState(0.6);
  const [refresh, setRefresh] = _useState(false);
  const [lucky, setLucky] = _useState(false);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = [N, alpha, beta, lr, refresh, lucky, seed].join("/"); if (!run.current || run.current.key !== key) run.current = { key, n: 0, hist: [[], []], sets: [0, 1].map((m) => Array.from({ length: CROWD }, (_, k) => newRun(N, lucky, seed * 1000 + 2 * k + m))) };
  const s = run.current, T = _useMemo(() => exact(N, lucky), [N, lucky]), P = { N, lucky, alpha, beta, lr, refresh };
  const go = (n) => { const s = run.current; for (let i = 0; i < n; i++) { s.sets.forEach((set, m) => set.forEach((q) => update(q, m === 0, P))); s.n++; if (s.n % 5 === 0) s.sets.forEach((set, m) => s.hist[m].push(set.reduce((a, q) => a + rms(q.V, T), 0) / CROWD)); } };
  const err = [0, 1].map((m) => s.sets[m].reduce((a, q) => a + rms(q.V, T), 0) / CROWD), hit = [0, 1].map((m) => { const i = s.hist[m].findIndex((v) => v < 0.1); return i < 0 ? "not yet" : ((i + 1) * 5).toLocaleString(); });

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const PW = 344, K = lucky ? COPIES : 1, top = Math.max(1.2, ...T, ...s.sets.map((q) => Math.max(...q[0].V))) * 1.05;
    s.sets.forEach((set, m) => {
      const q = set[0], ox = m ? W - PW : 0, bw = PW / N, base = 138, c = m ? GRAY : VIO, Y = (v) => base - Math.max(0, v) / top * 112; write(m ? "UNIFORM: ANY STEP WITH EQUAL CHANCE" : "PRIORITIZED: SURPRISING STEPS FIRST", ox, 11, c);
      q.V.forEach((v, i) => { ctx.fillStyle = q.last === i ? "#fbbf24" : c; ctx.globalAlpha = 0.85; ctx.fillRect(ox + i * bw + 1, Y(v), bw - 2, base - Y(v)); ctx.globalAlpha = 1; ctx.fillStyle = "#34d399"; ctx.fillRect(ox + i * bw + 1, Y(T[i]) - 1, bw - 2, 2); }); ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox, base); ctx.lineTo(ox + PW, base); ctx.stroke(); write("start", ox, base + 11); write("reward", ox + PW, base + 11, "#34d399", undefined, "right");
      const p = m ? q.pr.map(() => 1) : q.pr.map((v) => v ** alpha), sum = p.reduce((a, b) => a + b, 0), share = Array.from({ length: N }, (_, i) => p.slice(i * K, i * K + K).reduce((a, b) => a + b, 0) / sum), mx = Math.max(0.2, ...share); write("CHANCE TO BE REPLAYED NEXT", ox, 172); share.forEach((v, i) => { ctx.fillStyle = "#60a5fa"; const h = v / mx * 42; ctx.fillRect(ox + i * bw + 1, 224 - h, bw - 2, h); });
    });
    const n = Math.max(600, s.n), mx = Math.max(0.8, ...s.hist[0], ...s.hist[1]), a = window.drawAxes(ctx, [36, 256, W - 8, H - 26], { x: [0, n], y: [0, mx], xTicks: window.niceTicks(0, n, 6), xFmt: (v) => v.toLocaleString(), yTicks: window.niceTicks(0, mx, 4), xLabel: "updates" }); write("DISTANCE FROM THE EXACT VALUES, AVERAGE OF 40 RUNS EACH", 0, 243); ctx.strokeStyle = "#34d399"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(36, a.sy(0.1)); ctx.lineTo(W - 8, a.sy(0.1)); ctx.stroke(); ctx.setLineDash([]);
    [1, 0].forEach((m) => { ctx.strokeStyle = m ? GRAY : VIO; ctx.lineWidth = 2.4; ctx.beginPath(); s.hist[m].forEach((v, i) => ctx.lineTo(a.sx((i + 1) * 5), a.sy(v))); ctx.stroke(); });
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = due(t, 60); go(k); if (k) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, key]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "REPLAY"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(600); setTick((v) => v + 1); }}>600 UPDATES</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// PRIORITIZATION α" min={0} max={1} step={0.05} value={alpha} onChange={setAlpha} tone="violet" help="0: all steps have the same chance. 1: the chance follows the size of the surprise." />
      <Slider label="// CORRECTION β" min={0} max={1} step={0.05} value={beta} onChange={setBeta} help="Makes the learning step smaller for steps that are replayed often. 1 corrects fully." />
      <Toggle label="// UPDATE THE STEP BEFORE, TOO" checked={refresh} onChange={setRefresh} help="After a change, also measure again how surprising the step leading there is." />
      <Toggle label="// SOME STEPS PAID BY LUCK" checked={lucky} onChange={setLucky} help="At every place, one of eight recorded steps also paid a jackpot of 0.4." />
      <Slider label="// LEARNING RATE" min={0.05} max={1} step={0.05} value={lr} onChange={setLr} help="How far a value moves toward its new estimate." />
      <Slider label="// LENGTH OF THE PATH" min={6} max={30} step={1} value={N} onChange={setN} tone="violet" help="How many steps lie between the start and the reward." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="PRIORITIZED ERROR" value={err[0].toFixed(3)} accent={VIO} />
        <StatReadout label="UNIFORM ERROR" value={err[1].toFixed(3)} accent={GRAY} />
        <StatReadout label="BELOW 0.1 AFTER, PRIORITIZED" value={hit[0]} accent={VIO} />
        <StatReadout label="BELOW 0.1 AFTER, UNIFORM" value={hit[1]} accent={GRAY} />
        <StatReadout label="UPDATES" value={s.n.toLocaleString()} />
      </div>
      <Legend items={[{ color: "#34d399", label: "exact value" }, { color: "#fbbf24", label: "replayed last" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        An agent has recorded a walk of 15 steps. Only the last step brought a reward. Now it
        replays the recording to learn how good each place is. Which step should it replay
        next?
      </DemoP>
      <DemoUL>
        <DemoLI>
          At first only the <b>last step</b> is surprising. All others say “nothing
          happened”, which the agent already believes.
        </DemoLI>
        <DemoLI>
          Once the last place has a value, the step before it becomes surprising. The news
          moves <b>backward</b>, one place at a time.
        </DemoLI>
        <DemoLI>
          Prioritized replay picks the steps with the <b>largest surprise</b>, so it follows
          the news. Uniform replay hits the right step only by chance.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The stored surprises get <b>out of date</b>, because every change also affects the
        step before. That costs part of the gain. And lucky rewards look surprising again
        and again. Without the correction β they are replayed too often, and the values
        become too high.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Prioritized experience replay is a standard upgrade to off-policy deep RL:
        it made a large difference on Atari and is a near-default companion to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/dqn/`} style={{ color: "#a855f7" }}>DQN</a>.
        It's the data-side counterpart to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/dyna-q/`} style={{ color: "#a855f7" }}>Dyna-Q</a> planning, since both squeeze more learning out of stored transitions; PER just
        spends the replay budget where the model is most wrong.
      </DemoP>
      <DemoP>
        The α/β pair is the general recipe for any biased-but-useful sampling
        scheme: tilt the distribution toward informative examples (α), then correct
        the resulting bias with importance weights (β), the same{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/importance-sampling/`} style={{ color: "#a855f7" }}>importance-sampling</a>{" "}
        idea used to reweight off-policy data and rare events. Hard-example mining
        in supervised learning is the same instinct without the correction.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Prioritized Experience Replay"
      subtitle="Which memories are worth replaying?"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The bars show the learned value of each place on a path. Green lines mark the exact values.","The blue bars show how likely each step is to be replayed next.","The chart compares both ways, averaged over 40 runs each."],
  tries: [
    { ask: "Do surprising steps teach faster?",
      set: {  }, do: ["RESET", "600 UPDATES"], after: 400, check: ["BELOW 0.1 AFTER, PRIORITIZED < 340", "BELOW 0.1 AFTER, UNIFORM > 340"],
      see: "The violet line reaches the green mark after about a quarter fewer updates.",
      why: "The news about the reward moves backward from the end. Prioritized replay looks where something has just changed." },
    { ask: "Why is the gain not larger?",
      set: { "// UPDATE THE STEP BEFORE, TOO": true }, do: ["RESET", "600 UPDATES"], after: 400, check: ["BELOW 0.1 AFTER, PRIORITIZED < 230"],
      see: "Now it needs only about half as many updates as uniform replay.",
      why: "Each update also makes the step before it surprising, but the stored number does not know that yet. Measuring it again removes the delay." },
    { ask: "Can surprise mislead?",
      set: { "// SOME STEPS PAID BY LUCK": true, "// LEARNING RATE": 0.2 }, do: ["RESET", "600 UPDATES", "600 UPDATES", "600 UPDATES", "600 UPDATES", "600 UPDATES"], after: 400, check: ["PRIORITIZED ERROR > 0.25", "UNIFORM ERROR < 0.15"],
      see: "The violet bars end above the green lines. Set the correction β to 0.7 and press Replay again: they come down.",
      why: "A lucky jackpot stays surprising forever and is replayed too often. β makes the learning step for such memories smaller." },
  ],
  math: [String.raw`P(i) = \frac{|\delta_i|^{\alpha}}{\sum_k |\delta_k|^{\alpha}}, \qquad w_i = \left(\frac{1}{N\,P(i)}\right)^{\beta} \Big/ \max_j w_j`, "Surprising steps are drawn more often. The weight w makes their learning step smaller, so that they do not count too much."],
  trap: "Leaving out the correction because the first results look faster. With random rewards, the values then settle at the wrong level.",
  say: "Prioritized replay draws by TD error with a sum tree in O(log N). α sets how strong the preference is. β corrects the bias and is usually raised to 1 by the end of training.",
};

window.mountDemo(<PrioritizedReplayDemo />);
