// demos/ppo.jsx — PPO's clipped surrogate objective and why it gives a trust region.
//
// Two linked views, both exact:
//   (top) The clipped surrogate L^CLIP(r) = min(r·A, clip(r,1-ε,1+ε)·A) as a
//         function of the probability ratio r = π_θ(a|s)/π_old(a|s), for the
//         chosen advantage A and clip ε. Where the clip bites, the objective is
//         flat, so its gradient is zero — there's no incentive to move the policy
//         any further in that direction.
//   (bottom) The payoff of that flatness: PPO reuses one batch for K epochs of
//         gradient ascent. We run exactly that on a 1-state, 2-action policy
//         (π_old fixed) and plot the ratio r over epochs for the clipped objective
//         vs the unclipped importance-weighted gradient r·A. Without the clip,
//         re-optimizing the same batch marches the policy far past π_old (a
//         destructive update); the clip parks it at 1±ε — a trust region.
// Real gradient ascent throughout; nothing is scripted.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle, DemoButton,
} = window;

const W = 720, H = 430;
const sigmoid = (z) => 1 / (1 + Math.exp(-z)), logit = (p) => Math.log(p / (1 - p));
const surrogate = (r, A, eps) => Math.min(r * A, Math.max(1 - eps, Math.min(1 + eps, r)) * A);
// Several passes over the same batch. The policy has two moves, and only the probability of one is adjusted.
function optimize(p0, A, eps, lr, K, clip) {
  let th = logit(p0); const out = [1];
  for (let k = 0; k < K; k++) { const p = sigmoid(th), r = p / p0, flat = clip && ((A > 0 && r > 1 + eps) || (A < 0 && r < 1 - eps)); th += lr * (flat ? 0 : A * p * (1 - p) / p0); out.push(sigmoid(th) / p0); }
  return out;
}

function PPODemo() {
  const canvasRef = _useRef(null);
  const [eps, setEps] = _useState(0.2);
  const [A, setA] = _useState(1);
  const [lr, setLr] = _useState(0.1);
  const [K, setK] = _useState(20);
  const [p0, setP0] = _useState(0.3);
  const yes = _useMemo(() => optimize(p0, A, eps, lr, K, true), [p0, A, eps, lr, K]), no = _useMemo(() => optimize(p0, A, eps, lr, K, false), [p0, A, eps, lr, K]);
  const ry = yes[K], rn = no[K], out = yes.findIndex((r) => r > 1 + eps || r < 1 - eps);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const line = (pts, c, w, dash) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.stroke(); ctx.setLineDash([]); }, dot = (x, y, c, r = 6) => { ctx.fillStyle = c; ctx.strokeStyle = "#0a1022"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); };
    // the objective
    const hi = Math.max(2, Math.min(1 / p0, Math.max(...no) * 1.05)), ys = [0, hi * A, A], lo = Math.min(...ys) - 0.1, up = Math.max(...ys) + 0.1, a = window.drawAxes(ctx, [36, 32, 340, 250], { x: [0, hi], y: [lo, up], xTicks: window.niceTicks(0, hi, 5), yTicks: window.niceTicks(lo, up, 4), xLabel: "new probability / old probability" }); write("WHAT THE OPTIMIZER IS TOLD", 0, 11);
    ctx.fillStyle = "rgba(52,211,153,0.12)"; ctx.fillRect(a.sx(1 - eps), 32, a.sx(1 + eps) - a.sx(1 - eps), 218); write("allowed", a.sx(1), 44, "#34d399", undefined, "center"); const xs = Array.from({ length: 121 }, (_, i) => i / 120 * hi); line(xs.map((r) => [a.sx(r), a.sy(r * A)]), "#f87171", 1.6, [5, 4]); line(xs.map((r) => [a.sx(r), a.sy(surrogate(r, A, eps))]), "#c084fc", 3); dot(a.sx(rn), a.sy(rn * A), "#f87171"); dot(a.sx(ry), a.sy(surrogate(ry, A, eps)), "#c084fc");
    // over the passes
    const b = window.drawAxes(ctx, [412, 32, W - 8, 250], { x: [0, K], y: [0, hi], xTicks: window.niceTicks(0, K, 5), yTicks: window.niceTicks(0, hi, 5), xLabel: "passes over the same batch" }); write("HOW FAR THE POLICY MOVES", 382, 11); ctx.fillStyle = "rgba(52,211,153,0.12)"; ctx.fillRect(412, b.sy(1 + eps), W - 420, b.sy(1 - eps) - b.sy(1 + eps)); line(no.map((r, i) => [b.sx(i), b.sy(r)]), "#f87171", 2.2); line(yes.map((r, i) => [b.sx(i), b.sy(r)]), "#c084fc", 3); dot(b.sx(K), b.sy(rn), "#f87171", 4.5); dot(b.sx(K), b.sy(ry), "#c084fc", 4.5);
    // the probability itself
    write("PROBABILITY OF THE MOVE", 0, 302); [["before", p0, "#94a3b8"], ["PPO", p0 * ry, "#c084fc"], ["without clipping", p0 * rn, "#f87171"]].forEach(([t, p, c], i) => { const y = 314 + i * 36; write(t, 0, y + 16, c, "11px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(126, y, W - 190, 24); ctx.fillStyle = c; ctx.fillRect(126, y, (W - 190) * p, 24); write(Math.round(p * 100) + "%", W - 54, y + 17, "#e2e8f0", "600 13px JetBrains Mono, monospace"); });
  }, [yes, no, eps, A, K, p0]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// PASSES OVER THE BATCH" min={1} max={60} step={1} value={K} onChange={setK} help="How many times the same recorded experience is used." />
      <Slider label="// ADVANTAGE" min={-2} max={2} step={0.1} value={A} onChange={setA} tone="violet" help="How much better the move was than expected. Negative: it was worse." />
      <Slider label="// CLIP ε" min={0.05} max={0.5} step={0.05} value={eps} onChange={setEps} help="How far the ratio may move away from 1. 0.2 is the usual value." />
      <Slider label="// LEARNING RATE" min={0.05} max={3} step={0.05} value={lr} onChange={setLr} help="Step size of each pass." />
      <Slider label="// PROBABILITY BEFORE" min={0.05} max={0.95} step={0.05} value={p0} onChange={setP0} tone="violet" help="How likely the old policy made this move." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="RATIO WITH PPO" value={ry.toFixed(2)} accent="#c084fc" />
        <StatReadout label="RATIO WITHOUT CLIPPING" value={rn.toFixed(2)} accent="#f87171" />
        <StatReadout label="ALLOWED" value={`${(1 - eps).toFixed(2)} to ${(1 + eps).toFixed(2)}`} accent="#34d399" />
        <StatReadout label="PPO STOPS AFTER" value={out < 0 ? "not yet" : out + (out === 1 ? " pass" : " passes")} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#c084fc", label: "PPO" }, { color: "#f87171", label: "without clipping" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        An agent collects some experience and then learns from it. Collecting is expensive, so
        it would be nice to use the same data <b>several times</b>. But after a few updates
        the policy has changed, and the old data no longer describes what it does.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The <b>ratio</b> compares the new probability of a move with the old one. 1 means
          nothing has changed.
        </DemoLI>
        <DemoLI>
          Without a limit, every pass pushes the ratio further, although it is still the{" "}
          <b>same evidence</b>.
        </DemoLI>
        <DemoLI>
          PPO makes the objective <b>flat</b> outside the green zone. There is nothing more to
          gain there, so the pushing stops.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The clip is a brake, not a wall. It stops pushing after the edge has been crossed, so
        one large step can still overshoot. That is why PPO is also given a moderate learning
        rate, and often stops early when the policy has moved too far.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        PPO is the workhorse of modern policy optimization: game-playing agents, robotics, and the RL step of <b>RLHF</b> that aligns LLMs. It's a cheap,
        first-order stand-in for TRPO's hard KL-constrained trust region: instead of
        solving a constrained optimization, just clip the objective so updates can't
        stray too far off-policy. It builds straight on{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/policy-gradient/`} style={{ color: "#a855f7" }}>policy
        gradients</a> and the advantages of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/actor-critic/`} style={{ color: "#a855f7" }}>actor-critic</a>.
      </DemoP>
      <DemoP>
        The advantage <i>A</i> here would come from a critic, usually via GAE, the same eligibility-trace bias and variance trade as{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/td-lambda/`} style={{ color: "#a855f7" }}>TD(λ)</a>.
        And the KL-regularized "stay near a reference policy" idea is exactly what
        reappears in <a href={`${window.__DM_BASE || "../../"}visualize/dpo/`} style={{ color: "#a855f7" }}>DPO
        vs RLHF</a>: there the reference is the pretrained model, here it's the policy
        that collected the batch.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="PPO Clipped Objective"
      subtitle="Use the same experience many times, but do not go too far"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The left chart shows the objective against the ratio of new to old probability.","The right chart shows how the ratio moves with each pass over the same data.","The bars show the probability of the move itself."],
  tries: [
    { ask: "What does clipping prevent?",
      set: {  }, do: [], after: 400, check: ["RATIO WITH PPO < 1.3", "RATIO WITHOUT CLIPPING > 1.8"],
      see: "PPO stops just past the green zone. Without clipping the move becomes more than twice as likely.",
      why: "Outside the zone the objective is flat, so there is no reason to push further." },
    { ask: "Is it a hard wall?",
      set: { "// LEARNING RATE": 2 }, do: [], after: 400, check: ["RATIO WITH PPO > 1.5", "PPO STOPS AFTER = 1 pass"],
      see: "The first pass jumps far past the green zone, and PPO stays there.",
      why: "At the start the objective is not flat yet, and one large step crosses the whole zone. After that there is no push, not even back." },
    { ask: "Does it work for a bad move, too?",
      set: { "// ADVANTAGE": -1 }, do: [], after: 400, check: ["RATIO WITH PPO > 0.7", "RATIO WITH PPO < 0.85", "RATIO WITHOUT CLIPPING < 0.6"],
      see: "The move becomes less likely, and PPO stops just below 0.8.",
      why: "For a negative advantage the flat part lies on the other side. The clip limits the change in the direction that seems to pay." },
  ],
  math: [String.raw`L^{\text{CLIP}} = \mathbb{E}\Big[\min\big(r_t A_t,\; \operatorname{clip}(r_t,\, 1-\varepsilon,\, 1+\varepsilon)\,A_t\big)\Big], \qquad r_t = \frac{\pi_\theta(a_t \mid s_t)}{\pi_{\text{old}}(a_t \mid s_t)}`, "The ratio r says how much more likely the move is now. A is the advantage. Beyond the clip there is no extra gain."],
  trap: "Believing that the clip guarantees a small change. It only removes the push. Real implementations also watch the KL divergence and stop the passes early.",
  say: "TRPO enforces a limit on the KL divergence with second-order methods. PPO gets most of the benefit with a simple clipped objective and an ordinary optimizer.",
};

window.mountDemo(<PPODemo />);
