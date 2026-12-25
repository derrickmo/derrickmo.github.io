// demos/gae.jsx — Generalized Advantage Estimation: the bias/variance dial that
// powers modern policy-gradient methods (Schulman et al., 2016).
//
// GAE estimates the advantage as an exponentially-weighted sum of TD residuals:
//   Â_t = Σ_l (γλ)^l δ_{t+l},   δ_l = r_l + γ V(s_{l+1}) - V(s_l).
// λ=0 is the one-step TD advantage δ_t (low variance, but biased through the
// imperfect critic it bootstraps on); λ=1 is the Monte-Carlo advantage
// G_t - V(s_t) (unbiased, but high variance from summing all the noisy rewards).
//
// For a fixed on-policy trajectory the *true* advantage is zero (the value
// function already accounts for expected return), so we can get both quantities
// in CLOSED FORM — nothing is sampled:
//   bias(λ)     = | Σ_l (γλ)^l (γ e_{l+1} - e_l) |   (e = critic error per state)
//   variance(λ) = σ² Σ_l (γλ)^{2l}                    (σ = reward noise)
//   MSE(λ)      = bias(λ)² + variance(λ)              (U-shaped — an interior optimum)
// Lower λ bootstraps more through the wrong critic (more bias); higher λ sums more
// noisy rewards (more variance). A worse critic pushes the best λ toward 1.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle, DemoButton,
} = window;

const W = 720, H = 430, L = 40, DOTS = 220;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
// How wrong is the estimate? Two parts, both exact: the critic's mistakes and the luck in the rewards.
function parts(lam, { critic, luck, gamma }) {
  let c = 0, l = 0; for (let k = 0; k < L; k++) { const g = (gamma * lam) ** (2 * k); c += g * ((1 - lam) * gamma * critic) ** 2; l += g * luck * luck; }
  return { critic: Math.sqrt(c), luck: Math.sqrt(l), total: Math.sqrt(c + l) };
}
function GAEDemo() {
  const canvasRef = _useRef(null);
  const [lam, setLam] = _useState(0.95);
  const [critic, setCritic] = _useState(2);
  const [luck, setLuck] = _useState(1);
  const [gamma, setGamma] = _useState(0.97);
  const P = { critic, luck, gamma }, now = parts(lam, P), curve = _useMemo(() => Array.from({ length: 101 }, (_, i) => parts(i / 100, P)), [critic, luck, gamma]), best = curve.reduce((b, c, i) => (c.total < curve[b].total ? i : b), 0) / 100;
  // the same 220 situations for every setting, so that only the method changes
  const z = _useMemo(() => { const r = window.repeatableRandom(11); return Array.from({ length: DOTS }, () => ({ c: Array.from({ length: L }, () => gauss(r)), l: Array.from({ length: L }, () => gauss(r)), y: r() })); }, []);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const lim = Math.max(3, 2.6 * Math.max(...curve.map((c) => c.total))), X = (v) => 92 + (Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim) * (W - 100); write("220 SITUATIONS: HOW FAR IS THE ESTIMATE FROM THE TRUE ADVANTAGE?", 0, 11);
    [["λ = 0", 0], ["λ = " + lam.toFixed(2), lam], ["λ = 1", 1]].forEach(([t, l, ], k) => {
      const y = 22 + k * 50, s = parts(l, P).total, mine = k === 1; ctx.fillStyle = mine ? "rgba(192,132,252,0.12)" : "rgba(148,163,184,0.06)"; ctx.fillRect(92, y, W - 100, 42); write(t, 0, y + 18, mine ? "#c084fc" : "#cbd5e1", "600 13px JetBrains Mono, monospace"); write("± " + s.toFixed(2), 0, y + 33);
      for (const d of z) { let v = 0; for (let i = 0; i < L; i++) v += (gamma * l) ** i * ((1 - l) * gamma * critic * d.c[i] + luck * d.l[i]); ctx.fillStyle = mine ? "rgba(192,132,252,0.75)" : "rgba(148,163,184,0.55)"; ctx.beginPath(); ctx.arc(X(v), y + 6 + d.y * 30, 2.2, 0, 7); ctx.fill(); }
      ctx.strokeStyle = mine ? "#c084fc" : "#94a3b8"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(-s), y + 41); ctx.lineTo(X(s), y + 41); ctx.stroke();
    });
    ctx.strokeStyle = "#34d399"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(0), 20); ctx.lineTo(X(0), 166); ctx.stroke(); ctx.setLineDash([]); write("exactly right", X(0), 180, "#34d399", undefined, "center"); write("too low", 96, 180); write("too high", W - 12, 180, undefined, undefined, "right");
    const top = Math.max(...curve.map((c) => c.total)) * 1.1, a = window.drawAxes(ctx, [36, 216, 360, H - 26], { x: [0, 1], y: [0, top], xTicks: [0, 0.2, 0.4, 0.6, 0.8, 1], yTicks: window.niceTicks(0, top, 4), xLabel: "λ" }); write("TYPICAL ERROR FOR EVERY λ", 0, 202);
    for (const [k, c, w] of [["critic", "#f87171", 1.8], ["luck", "#60a5fa", 1.8], ["total", "#c084fc", 3]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); curve.forEach((p, i) => ctx.lineTo(a.sx(i / 100), a.sy(p[k]))); ctx.stroke(); }
    ctx.strokeStyle = "#fbbf24"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(a.sx(lam), 216); ctx.lineTo(a.sx(lam), H - 26); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = "#34d399"; ctx.beginPath(); ctx.arc(a.sx(best), a.sy(parts(best, P).total), 6, 0, 7); ctx.fill();
    const b = window.drawAxes(ctx, [440, 216, W - 8, H - 26], { x: [0, 30], y: [0, 1], xTicks: [0, 10, 20, 30], yTicks: [0, 0.5, 1], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "steps into the future" }); write("HOW MUCH EACH LATER SURPRISE COUNTS", 406, 202); for (let i = 0; i < 30; i++) { ctx.fillStyle = "#c084fc"; const y = b.sy((gamma * lam) ** i); ctx.fillRect(b.sx(i) + 1, y, b.sx(1) - b.sx(0) - 2, H - 26 - y); }
  }, [lam, critic, luck, gamma]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// GAE λ" min={0} max={1} step={0.01} value={lam} onChange={setLam} help="0: look one step ahead and trust the critic for the rest. 1: use all real rewards." />
      <Slider label="// CRITIC ERROR" min={0} max={5} step={0.1} value={critic} onChange={setCritic} tone="violet" help="How far the critic's values are typically off. It shrinks as training goes on." />
      <Slider label="// LUCK IN THE REWARDS" min={0} max={3} step={0.1} value={luck} onChange={setLuck} help="How much each step's reward varies by chance." />
      <Slider label="// DISCOUNT γ" min={0.8} max={1} step={0.01} value={gamma} onChange={setGamma} tone="violet" help="What a reward is worth one step later." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ERROR FROM THE CRITIC" value={now.critic.toFixed(2)} accent="#f87171" />
        <StatReadout label="ERROR FROM LUCK" value={now.luck.toFixed(2)} accent="#60a5fa" />
        <StatReadout label="TOTAL ERROR" value={now.total.toFixed(2)} accent="#c084fc" />
        <StatReadout label="BEST λ HERE" value={best.toFixed(2)} accent="#34d399" />
      </div>
      <Legend items={[{ color: "#f87171", label: "from the critic" }, { color: "#60a5fa", label: "from luck" }, { color: "#c084fc", label: "both together" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Was this move better than usual? That number is the <b>advantage</b>, and the agent
        has to estimate it from one single run. Two things can make the estimate wrong: a
        critic with wrong values, and plain luck in the rewards.
      </DemoP>
      <DemoUL>
        <DemoLI>
          With <b>λ = 0</b> only the next reward is real. The rest comes from the critic, so
          the estimate has little luck in it but all of the critic's mistakes.
        </DemoLI>
        <DemoLI>
          With <b>λ = 1</b> all later rewards count. The critic's mistakes about the future
          cancel out, but the luck of every step adds up.
        </DemoLI>
        <DemoLI>
          In between, later surprises count less and less. The best value depends on
          which of the two errors is larger.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Many PPO programs use λ = 0.95. That leans toward the real rewards, which helps early
        in training, when the critic knows little. PPO also averages over thousands of steps,
        so luck hurts less than it does in one single estimate.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        GAE is eligibility traces aimed at advantages: the (γλ)^l weighting is the
        same geometric credit assignment as{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/td-lambda/`} style={{ color: "#a855f7" }}>TD(λ)</a>,
        but applied to the residuals that drive a policy update rather than to value
        prediction. It's the advantage estimator inside virtually every modern
        actor-critic method, which is why it lives right next to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/actor-critic/`} style={{ color: "#a855f7" }}>actor-critic</a>{" "}
        and <a href={`${window.__DM_BASE || "../../"}visualize/ppo/`} style={{ color: "#a855f7" }}>PPO</a>.
      </DemoP>
      <DemoP>
        The takeaway generalizes far beyond RL: <b>bootstrapping trades variance for
        bias</b>. Leaning on a learned estimate (low λ) is cheap and stable but
        inherits that estimate's mistakes; using raw long-horizon samples (high λ)
        is honest but noisy. Good defaults like λ=0.95 keep most of the
        variance reduction while letting the real returns correct a flawed critic, the same instinct behind n-step returns and the bias/variance decomposition
        elsewhere in ML.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Generalized Advantage Estimation"
      subtitle="How to estimate whether a move was better than usual"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each dot is one situation. The closer to the green line, the better the estimate.","The left chart splits the error into two parts: a wrong critic and luck.","The right chart shows how much each later step counts."],
  tries: [
    { ask: "Is it best to trust the critic or the rewards?",
      set: {  }, do: [], after: 400, check: ["BEST λ HERE > 0.3", "BEST λ HERE < 0.9"],
      see: "The violet curve has its lowest point in the middle. Both ends are worse.",
      why: "At λ = 0 the critic's mistakes dominate, at λ = 1 the luck. In between, both are fairly small." },
    { ask: "What if the critic is very wrong?",
      set: { "// CRITIC ERROR": 5 }, do: [], after: 400, check: ["BEST λ HERE > 0.75"],
      see: "The best λ moves to the right, toward the real rewards.",
      why: "Early in training the critic knows little. Then it pays to accept more luck and trust the critic less." },
    { ask: "And if it is almost perfect?",
      set: { "// CRITIC ERROR": 0.3 }, do: [], after: 400, check: ["BEST λ HERE < 0.3"],
      see: "The best λ is now close to 0. Every later reward only adds noise.",
      why: "A good critic already knows the average future. The real rewards of one run contain the same average plus luck." },
  ],
  math: [String.raw`\hat{A}_t = \sum_{l \ge 0} (\gamma\lambda)^l\, \delta_{t+l}, \qquad \delta_t = r_t + \gamma V(s_{t+1}) - V(s_t)`, "Every later surprise δ counts, but less with each step. λ sets how fast it fades."],
  trap: "Reading λ and γ as one number because they appear as a product. γ defines what the agent wants. λ only changes how the estimate is made.",
  say: "GAE is TD(λ) for advantages. λ = 0 gives low variance and bias from the critic, λ = 1 gives Monte Carlo minus a baseline. Values around 0.95 are common in PPO.",
};

window.mountDemo(<GAEDemo />);
