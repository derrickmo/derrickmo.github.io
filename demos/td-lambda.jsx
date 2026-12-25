// demos/td-lambda.jsx — TD(λ) with eligibility traces on the random-walk task
// (Sutton & Barto, Example 7.1 / 6.2).
//
// A symmetric random walk on a chain: start in the middle, step left/right with
// equal probability, terminate at either end (left = 0, right = +1). The true
// state values are linear (i/(N-1)). We learn them with the backward-view TD(λ)
// update and an accumulating eligibility trace:
//   δ = r + γ V(s') - V(s)
//   e(s) += 1 ;   for all s:  V(s) += α δ e(s) ;   e(s) *= γλ
// λ interpolates between one-step TD(0) (λ=0, slow but low variance) and
// Monte-Carlo (λ=1, full-return credit, high variance). Intermediate λ usually
// learns fastest — the whole point of eligibility traces. Everything is a real
// online TD(λ) run; the RMS-error curve is measured against the known true values.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle,
} = window;

const W = 720, H = 430;
const truth = (n) => Array.from({ length: n }, (_, i) => (i + 1) / (n + 1));
const rms = (V) => { const t = truth(V.length); return Math.sqrt(V.reduce((s, v, i) => s + (v - t[i]) ** 2, 0) / V.length); };
// One walk from the middle until it leaves on the left (reward 0) or on the right (reward 1).
function moveOnce(s, r, alpha, lam) {
  const n = s.V.length, i = s.i, j = i + (r() < 0.5 ? 1 : -1), end = j < 0 || j >= n, d = (j >= n ? 1 : 0) + (end ? 0 : s.V[j]) - s.V[i];
  for (let k = 0; k < n; k++) s.e[k] *= lam; s.e[i] = 1;                                         // replacing traces
  for (let k = 0; k < n; k++) s.V[k] += alpha * d * s.e[k];
  s.d = d; s.from = i; s.i = j; if (end) { s.eps++; s.err.push(rms(s.V)); } return end;
}
const start = (s) => { s.i = (s.V.length - 1) / 2; s.e.fill(0); };
const newRun = (n, seed) => { const s = { V: new Array(n).fill(0.5), e: new Array(n).fill(0), eps: 0, err: [], d: 0, r: window.repeatableRandom(seed) }; start(s); return s; };
// average error over the first 10 walks, for every lambda
function sweep(n, alpha) { return Array.from({ length: 11 }, (_, l) => { let sum = 0; for (let k = 0; k < 60; k++) { const s = newRun(n, 900 + k); for (let e = 0; e < 10; e++) { start(s); while (!moveOnce(s, s.r, alpha, l / 10)); sum += s.err[e]; } } return sum / 600; }); }

function TDLambdaDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [lam, setLam] = _useState(0.6);
  const [alpha, setAlpha] = _useState(0.2);
  const [n, setN] = _useState(9);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = n + "/" + seed; if (!run.current || run.current.key !== key) { run.current = newRun(n, seed); run.current.key = key; }
  const s = run.current, curve = _useMemo(() => sweep(n, alpha), [n, alpha]), bestL = curve.indexOf(Math.min(...curve));
  const one = () => { const s = run.current; if (s.i < 0 || s.i >= n) start(s); return moveOnce(s, s.r, alpha, lam); };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const cw = (W - 60) / (n + 2), X = (i) => 44 + (i + 1.5) * cw, t = truth(n), Y = (v) => 166 - v * 136; write("CHANCE TO LEAVE ON THE RIGHT: ESTIMATE (VIOLET) AND TRUTH (DASHED)", 0, 11);
    for (const v of [0, 0.5, 1]) { ctx.strokeStyle = "rgba(148,163,184,0.12)"; ctx.beginPath(); ctx.moveTo(36, Y(v)); ctx.lineTo(W, Y(v)); ctx.stroke(); write(v * 100 + "%", 30, Y(v) + 3, "#94a3b8", undefined, "right"); }
    ctx.strokeStyle = "#cbd5e1"; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(X(-1), Y(0)); ctx.lineTo(X(n), Y(1)); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2; ctx.beginPath(); s.V.forEach((v, i) => ctx.lineTo(X(i), Y(v))); ctx.stroke(); s.V.forEach((v, i) => { ctx.fillStyle = "#c084fc"; ctx.beginPath(); ctx.arc(X(i), Y(v), 5, 0, 7); ctx.fill(); });
    // the walk and the traces
    const y = 214, r = Math.min(20, cw * 0.36); s.V.forEach((_, i) => { ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X(i - 1) + r, y); ctx.lineTo(X(i) - r, y); ctx.stroke(); ctx.fillStyle = `rgba(251,191,36,${0.85 * s.e[i]})`; ctx.beginPath(); ctx.arc(X(i), y, r, 0, 7); ctx.fill(); ctx.stroke(); if (s.e[i] > 0.02) write(s.e[i].toFixed(2), X(i), y + r + 13, "#fbbf24", undefined, "center"); });
    ctx.beginPath(); ctx.moveTo(X(n - 1) + r, y); ctx.lineTo(X(n) - r, y); ctx.stroke(); for (const [i, l, c] of [[-1, "0", "#f87171"], [n, "+1", "#34d399"]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(X(i) - r, y - 13, 2 * r, 26, 4); ctx.fill(); write(l, X(i), y + 4, "#0a1022", "600 11px JetBrains Mono, monospace", "center"); } ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(X(s.i), y, 5.5, 0, 7); ctx.fill();
    write("YELLOW: HOW MUCH EACH PLACE STILL REMEMBERS OF THIS WALK", 0, 186);
    const a = window.drawAxes(ctx, [36, 284, 330, H - 26], { x: [0, Math.max(30, s.err.length)], y: [0, 0.3], xTicks: window.niceTicks(0, Math.max(30, s.err.length), 4), yTicks: [0, 0.1, 0.2, 0.3], xLabel: "walks" }); write("ERROR IN THIS RUN", 0, 270); ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); s.err.forEach((e, i) => ctx.lineTo(a.sx(i + 1), a.sy(Math.min(0.3, e)))); ctx.stroke();
    const mx = Math.max(...curve) * 1.1, mn = Math.min(...curve) * 0.9, b = window.drawAxes(ctx, [420, 284, W - 8, H - 26], { x: [0, 1], y: [mn, mx], xTicks: [0, 0.2, 0.4, 0.6, 0.8, 1], yTicks: window.niceTicks(mn, mx, 3), yFmt: (v) => v.toFixed(2), xLabel: "λ" }); write("AVERAGE ERROR IN THE FIRST 10 WALKS, FOR EVERY λ", 384, 270); ctx.strokeStyle = "#60a5fa"; ctx.lineWidth = 2; ctx.beginPath(); curve.forEach((e, i) => ctx.lineTo(b.sx(i / 10), b.sy(e))); ctx.stroke(); ctx.fillStyle = "#34d399"; ctx.beginPath(); ctx.arc(b.sx(bestL / 10), b.sy(curve[bestL]), 5, 0, 7); ctx.fill(); ctx.strokeStyle = "#fbbf24"; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(b.sx(lam), 284); ctx.lineTo(b.sx(lam), H - 26); ctx.stroke(); ctx.setLineDash([]);
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = due(t, 40); for (let i = 0; i < k; i++) one(); if (k) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, lam, alpha, key]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); one(); setTick((v) => v + 1); }}>ONE STEP</DemoButton>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { setRunning(false); while (!one()); setTick((v) => v + 1); }}>ONE WALK</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <Slider label="// TRACE λ" min={0} max={1} step={0.05} value={lam} onChange={setLam} help="How long a place is remembered. 0: only the last one learns. 1: all places of the walk learn." />
      <Slider label="// LEARNING RATE α" min={0.05} max={1} step={0.05} value={alpha} onChange={setAlpha} tone="violet" help="How far the values move toward each new estimate." />
      <Slider label="// PLACES" min={5} max={19} step={2} value={n} onChange={setN} help="Length of the path. The walk starts in the middle." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="WALKS" value={s.eps} />
        <StatReadout label="ERROR" value={rms(s.V).toFixed(3)} accent="#34d399" />
        <StatReadout label="AVERAGE ERROR FOR THIS λ" value={(curve[Math.floor(lam * 10)] + (curve[Math.min(10, Math.floor(lam * 10) + 1)] - curve[Math.floor(lam * 10)]) * (lam * 10 - Math.floor(lam * 10))).toFixed(3)} accent="#60a5fa" />
        <StatReadout label="BEST λ HERE" value={(bestL / 10).toFixed(1)} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#c084fc", label: "estimate" }, { color: "#fbbf24", label: "trace" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A walker starts in the middle and goes left or right at random. Only leaving on the
        right gives a reward. How good is each place? The exact answer is a straight line, and
        the agent has to find it from experience.
      </DemoP>
      <DemoUL>
        <DemoLI>
          With <b>λ = 0</b> only the place it just left learns something. The news of the
          reward moves back one place per walk.
        </DemoLI>
        <DemoLI>
          With <b>λ = 1</b> all places of the walk learn from the end result. That is fast but
          noisy, because a long walk contains much chance.
        </DemoLI>
        <DemoLI>
          In between, each place keeps a <b>trace</b> that fades. Recent places get more of
          the credit.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The chart on the right repeats the experiment 60 times for every λ. Which λ is best
        depends on the learning rate: the larger the steps, the more the noise of long
        traces hurts.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Eligibility traces unify the two poles of value learning,{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/gridworld-rl/`} style={{ color: "#a855f7" }}>one-step
        TD</a> and Monte-Carlo returns, into a single mechanism with a smooth knob.
        The backward view here (traces) is mathematically equivalent to the forward
        view (the λ-return, a geometric average of all n-step returns), and it's the
        engine behind TD(λ), SARSA(λ), and Q(λ).
      </DemoP>
      <DemoP>
        The same credit-assignment problem, which past decisions deserve credit for a delayed reward,
        reappears everywhere in RL: it's why{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/sarsa-vs-qlearning/`} style={{ color: "#a855f7" }}>TD
        control</a> bootstraps, and the modern descendant GAE (generalized advantage
        estimation) is literally eligibility traces applied to the advantages that
        drive{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/actor-critic/`} style={{ color: "#a855f7" }}>actor-critic</a>{" "}
        and PPO. The bias/variance tradeoff you feel in the λ slider is the same one
        those methods tune.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="TD(λ) & Eligibility Traces"
      subtitle="How far back should a surprise reach?"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["A walker moves left or right at random. Only leaving on the right pays 1.","The violet dots are the estimated chances, and the dashed line is the truth.","Yellow circles show which places still share in the next surprise."],
  tries: [
    { ask: "What does one walk teach with λ = 0?",
      set: { "// TRACE λ": 0 }, do: ["RESET", "ONE WALK"], after: 400, check: ["WALKS = 1", "BEST λ HERE > 0.5"],
      see: "Only one violet dot has moved, the one next to the exit.",
      why: "Every step inside had no reward and no difference between neighbors. The only surprise came at the end, and only the last place learned from it." },
    { ask: "And with a long memory?",
      set: { "// TRACE λ": 0.8 }, do: ["RESET", "ONE WALK"], after: 400, check: ["WALKS = 1", "AVERAGE ERROR FOR THIS λ < 0.16"],
      see: "Many dots have moved after the same single walk. The chart shows that this λ has about the lowest error.",
      why: "All places visited recently share in the final surprise, so the news travels far in one walk." },
    { ask: "Is a long memory always good?",
      set: { "// LEARNING RATE α": 0.8, "// TRACE λ": 1 }, do: ["RESET", "ONE WALK", "ONE WALK", "ONE WALK"], after: 400, check: ["BEST λ HERE < 0.5", "AVERAGE ERROR FOR THIS λ > 0.2"],
      see: "The dots jump up and down, and the best λ is now small.",
      why: "With large learning steps every single result counts a lot. A long memory then spreads the luck of one walk over all places." },
  ],
  math: [String.raw`\delta_t = r_{t+1} + \gamma V(s_{t+1}) - V(s_t), \qquad e_t(s) = \gamma\lambda\, e_{t-1}(s) \;\;(\text{or } 1 \text{ if } s = s_t), \qquad V(s) \leftarrow V(s) + \alpha\,\delta_t\,e_t(s)`, "Each place keeps a trace e that is set to 1 on a visit and fades by γλ per step. The surprise δ is shared out by the traces."],
  trap: "Treating λ and γ as the same thing. γ says what future rewards are worth and changes the goal. λ only says how the goal is learned.",
  say: "λ = 0 is one-step TD, with low variance and some bias. λ = 1 is close to Monte Carlo, with no bias and high variance. GAE uses the same idea for the advantages in PPO.",
};

window.mountDemo(<TDLambdaDemo />);
