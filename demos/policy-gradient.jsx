// demos/policy-gradient.jsx — REINFORCE on a continuous-action bandit.
//
// State: none. Action: a scalar a in R. Reward: r = -(a - target)^2  (a smooth
// concave bowl peaking at the hidden target). Policy: a Gaussian with learned
// mean mu and learned (log-)sigma. Per step:
//   - sample N actions ~ N(mu, sigma^2)
//   - compute rewards
//   - REINFORCE update: theta <- theta + lr * mean( (r - baseline) * dlogpi/dtheta )
//     for mu: dlogpi/dmu = (a - mu)/sigma^2
//     for log_sigma: dlogpi/dlog_sigma = ((a - mu)^2 / sigma^2) - 1
//   - baseline = running mean reward (variance reduction)
//
// The visual is a number line with the target, the current Gaussian policy,
// sampled actions for the latest step, and a reward curve over time. Watch
// mu converge to the target and sigma collapse — the textbook REINFORCE arc.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle, SegmentedControl,
} = window;

const W = 720, H = 440, LO = -3, HI = 3;

function newRun(seed) { return { r: window.repeatableRandom(seed), mu: -1, ls: 0, base: null, step: 0, hist: [[-1, 1, null]], batch: [], noise: 0 }; }
function gaussOf(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

// One update of REINFORCE. Every action pulls the policy toward itself, with a force equal to its reward
// (minus the baseline). Negative means: push away.
function trainStep(s, { target, lr, batch, baseline, offset }) {
  const sd = Math.exp(s.ls), acts = Array.from({ length: batch }, () => s.mu + sd * gaussOf(s.r)), rew = acts.map((a) => offset - (a - target) ** 2), mean = rew.reduce((a, b) => a + b, 0) / batch;
  if (s.base === null) s.base = mean; const b = baseline ? s.base : 0, gm = acts.map((a, i) => (rew[i] - b) * (a - s.mu) / (sd * sd)), gs = acts.map((a, i) => (rew[i] - b) * ((a - s.mu) ** 2 / (sd * sd) - 1));
  const avg = (g) => g.reduce((x, y) => x + y, 0) / batch, m = avg(gm); s.noise = 0.9 * (s.noise || Math.sqrt(avg(gm.map((g) => (g - m) ** 2)) / batch)) + 0.1 * Math.sqrt(avg(gm.map((g) => (g - m) ** 2)) / batch);
  s.batch = acts.map((a, i) => ({ a, f: rew[i] - b })); s.old = [s.mu, sd];
  s.mu = Math.max(LO, Math.min(HI, s.mu + lr * m)); s.ls = Math.max(Math.log(0.08), Math.min(Math.log(2), s.ls + lr * avg(gs))); s.base = 0.9 * s.base + 0.1 * mean; s.step++; s.hist.push([s.mu, Math.exp(s.ls), mean - offset]);
}

function PolicyGradientDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [target, setTarget] = _useState(1.2);
  const [lr, setLr] = _useState(0.03);
  const [batch, setBatch] = _useState(16);
  const [baseline, setBaseline] = _useState(true);
  const [offset, setOffset] = _useState(0);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  if (!run.current || run.current.seed !== seed) { run.current = newRun(seed); run.current.seed = seed; }
  const s = run.current, sd = Math.exp(s.ls), P = { target, lr, batch, baseline, offset };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const a = window.drawAxes(ctx, [4, 26, W - 6, 208], { x: [LO, HI], y: [0, 1], yTicks: [], xTicks: [-3, -2, -1, 0, 1, 2, 3], xLabel: "action" }), base = 170;
    write("THE POLICY (YELLOW) DECIDES WHICH ACTIONS ARE TRIED. THE REWARD (VIOLET) IS UNKNOWN TO IT", 0, 11);
    ctx.fillStyle = "rgba(192,132,252,0.18)"; ctx.beginPath(); ctx.moveTo(a.sx(LO), base); for (let x = LO; x <= HI; x += 0.05) ctx.lineTo(a.sx(x), base - 130 * Math.max(0, 1 - (x - target) ** 2 / 9)); ctx.lineTo(a.sx(HI), base); ctx.fill();
    const [m0, s0] = s.old || [s.mu, sd], bell = (m, q) => { ctx.beginPath(); for (let x = LO; x <= HI; x += 0.02) ctx.lineTo(a.sx(x), base - 126 * Math.min(1, Math.sqrt(0.4 / q)) * Math.exp(-0.5 * ((x - m) / q) ** 2)); ctx.stroke(); }; ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.6; bell(s.mu, sd);
    ctx.strokeStyle = "#34d399"; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(a.sx(target), 26); ctx.lineTo(a.sx(target), 208); ctx.stroke(); ctx.setLineDash([]); write("best action", a.sx(target) + 6, 34, "#34d399");
    // the forces of the last batch
    const mx = Math.max(1e-6, ...s.batch.map((b) => Math.abs(b.f * (b.a - m0)))); s.batch.forEach((b, i) => { const x = a.sx(b.a), y = base + 8 + (i % 4) * 7, d = b.f * (b.a - m0) / mx * 34, c = b.f > 0 ? "#34d399" : "#f87171"; if (b.a < LO || b.a > HI) return; ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d, y); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); });
    // the way there
    const N = Math.max(200, s.hist.length - 1), b = window.drawAxes(ctx, [30, 256, W - 6, H - 30], { x: [0, N], y: [LO, HI], xTicks: window.niceTicks(0, N, 5), yTicks: [-3, 0, 3], xLabel: "update" }), st = Math.max(1, (s.hist.length / 600) | 0), pts = s.hist.filter((_, i) => i % st === 0), at = (i) => b.sx(i * st), Y = (v) => b.sy(Math.max(LO, Math.min(HI, v)));
    write("CENTER AND WIDTH OF THE POLICY OVER TIME", 0, 244); ctx.fillStyle = "rgba(251,191,36,0.2)"; ctx.beginPath(); pts.forEach(([m, q], i) => ctx.lineTo(at(i), Y(m + q))); for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(at(i), Y(pts[i][0] - pts[i][1])); ctx.fill(); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.beginPath(); pts.forEach(([m], i) => ctx.lineTo(at(i), Y(m))); ctx.stroke();
    ctx.strokeStyle = "#34d399"; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(30, b.sy(target)); ctx.lineTo(W - 6, b.sy(target)); ctx.stroke(); ctx.setLineDash([]);
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const n = due(t, 40); for (let i = 0; i < n; i++) trainStep(run.current, P); if (n) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, target, lr, batch, baseline, offset, seed]);

  const recent = s.hist.slice(-40), off = recent.reduce((q, [m]) => q + Math.abs(m - target), 0) / recent.length;
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); trainStep(s, P); setTick((v) => v + 1); }}>ONE UPDATE</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }}>RESET</DemoButton>
      </div>
      <Toggle label="// BASELINE" checked={baseline} onChange={setBaseline} help="Subtract the average reward first, so that only better than average counts as good." />
      <Slider label="// BONUS FOR EVERY ACTION" min={0} max={20} step={1} value={offset} onChange={setOffset} tone="violet" help="Adds the same amount to every reward. The best action stays the same." />
      <Slider label="// ACTIONS PER UPDATE" min={4} max={64} step={4} value={batch} onChange={setBatch} help="More tries give a steadier direction and cost more." />
      <Slider label="// LEARNING RATE" min={0.005} max={0.15} step={0.005} value={lr} onChange={setLr} help="Step size of each update." />
      <Slider label="// BEST ACTION" min={-2.5} max={2.5} step={0.1} value={target} onChange={setTarget} tone="violet" help="The action with the highest reward. Move it during training to see whether the policy follows." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="UPDATES" value={s.step} />
        <StatReadout label="AVERAGE DISTANCE TO THE BEST" value={off.toFixed(2)} accent={off < 0.3 ? "#34d399" : "#f87171"} />
        <StatReadout label="WIDTH OF THE POLICY" value={sd.toFixed(2)} accent="#fbbf24" />
        <StatReadout label="NOISE IN THE GRADIENT" value={s.step ? s.noise.toFixed(1) : "—"} accent="#c084fc" />
      </div>
      <Legend items={[{ color: "#34d399", label: "pulls the policy closer" }, { color: "#f87171", label: "pushes it away" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The agent chooses its actions at random from the yellow curve. It is told only how
        good each one was, not what would have been better. Then the curve is shifted so that
        good actions become <b>more likely</b>. This is the policy gradient, in its simplest
        form called <b>REINFORCE</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Each dot is an action from the last update. <b style={{ color: "#34d399" }}>Green</b>{" "}
          ones pull the curve toward themselves, <b style={{ color: "#f87171" }}>red</b> ones
          push it away.
        </DemoLI>
        <DemoLI>
          The curve gets <b>narrower</b> once it is in the right place. Exploring is then no
          longer worth it.
        </DemoLI>
        <DemoLI>
          The <b>baseline</b> decides what counts as good. Without it, a reward of 10 for every
          action looks like praise for all of them.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Subtracting a baseline does not change the direction on average. It only removes noise.
        PPO and the training of chat models with human feedback build on the same idea, with a
        learned baseline.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Policy gradient is the engine behind every continuous-control RL system from
        OpenAI Five to AlphaStar to modern RLHF. The version you are touching here,
        REINFORCE, is from 1992, and everything since is a variance-reduction trick on
        top of the same expectation:
      </DemoP>
      <DemoUL>
        <DemoLI>PPO clips the policy update to a trust region.</DemoLI>
        <DemoLI>SAC adds an entropy bonus to keep sigma from collapsing.</DemoLI>
        <DemoLI>
          GRPO, used in DeepSeek-R1, replaces the value baseline with a
          group-relative one.
        </DemoLI>
      </DemoUL>
      <DemoP>
        For LLMs the action is the token, the policy is the model softmax, and the
        reward comes from a reward model trained on human preferences. That is RLHF.
        The same gradient you are seeing here, push up trajectories that beat the
        baseline and push down trajectories that do not, is what aligns ChatGPT,
        Claude and Llama-Instruct. The baseline matters even more there, because
        token-level rewards are tiny and noisy, so without it training never moves.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Policy Gradient: REINFORCE"
      subtitle="Try something, look at the reward, do more of what worked. And see why it must be better than average."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The yellow curve decides which actions are tried. Each dot is an action of the last update: green ones pull the curve closer, red ones push it away. Below, the center and width over time.",
  tries: [
    { ask: "Train. What happens to the curve?",
      set: { "// BASELINE": true, "// BONUS FOR EVERY ACTION": 0, "// ACTIONS PER UPDATE": 16, "// LEARNING RATE": 0.03 }, do: ["RESET", "TRAIN"], after: 4000, check: ["AVERAGE DISTANCE TO THE BEST < 0.2", "WIDTH OF THE POLICY < 0.5"],
      see: "It moves to the best action and gets narrower.",
      why: "Actions on the better side get above-average rewards and become more likely. Once it is there, trying things out only costs reward." },
    { ask: "Give every action 10 extra points and switch the baseline off.",
      set: { "// BASELINE": false, "// BONUS FOR EVERY ACTION": 10, "// ACTIONS PER UPDATE": 16, "// LEARNING RATE": 0.03 }, do: ["RESET", "TRAIN"], after: 4000, check: ["NOISE IN THE GRADIENT > 3", "AVERAGE DISTANCE TO THE BEST > 0.1"],
      see: "All dots are green, and the curve staggers around.",
      why: "Every action seems good, so the policy follows whatever happened to be drawn. The best action has not changed at all." },
    { ask: "Switch the baseline back on.",
      set: { "// BASELINE": true, "// BONUS FOR EVERY ACTION": 10, "// ACTIONS PER UPDATE": 16, "// LEARNING RATE": 0.03 }, do: ["RESET", "TRAIN"], after: 4000, check: ["NOISE IN THE GRADIENT < 1", "AVERAGE DISTANCE TO THE BEST < 0.2"],
      see: "As calm as in the first run.",
      why: "The bonus is subtracted again. What remains is the question whether an action was better than usual." },
  ],
  math: [String.raw`\nabla J=\mathbb E\big[(R-b)\,\nabla\log\pi(a)\big]`, "Make action a more likely if its reward R is above the baseline b, and less likely if it is below."],
  trap: "Reading the loss curve. The policy gradient loss is not a measure of quality and may rise while the agent improves. Look at the average reward.",
  say: "Policy gradients adjust the policy directly, so they work with continuous actions and stochastic policies. The estimate is unbiased but noisy. A baseline lowers the variance without adding bias, and a learned value function as baseline leads to actor-critic. PPO also limits how far one update may change the policy.",
};

window.mountDemo(<PolicyGradientDemo />);
