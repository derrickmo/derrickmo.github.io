// demos/dpo.jsx — DPO vs RLHF, side by side, on the same preference stream.
//
// Both panels start from the same reference policy pi_ref (a softmax over N
// candidate responses) and are fed the SAME human preference pairs each step.
// A hidden true reward r* decides preferences via Bradley-Terry; we never see it.
//
//   RLHF (two stage): first fit a reward model r_hat from the pairs (Bradley-
//     Terry), then take a KL-regularized policy-gradient step that maximizes
//         J(pi) = E_pi[r_hat] - beta * KL(pi || pi_ref).
//     Gradient (softmax logits):  d/dθ_k = pi_k ( g_k - E[g] ),
//         g_i = r_hat_i - beta*( log pi_i - log pi_ref_i ).
//
//   DPO (one stage): no reward model. The policy IS the implicit reward via
//     r(y) = beta*log( pi(y)/pi_ref(y) ), so the Bradley-Terry loss becomes
//         L = -log sigmoid( beta*[ (logπ_w - logπref_w) - (logπ_l - logπref_l) ] )
//     and updates the policy logits directly:
//         d/dθ_k = (sigmoid(h)-1)*beta*( 1{k=w} - 1{k=l} ).
//
// The bottom curves track expected TRUE reward under each policy — they rise
// together, the whole point: DPO matches RLHF with no separate reward network
// and no RL loop. Bars are policy probabilities; green ticks under the axis are
// the (hidden) true reward; amber dots are RLHF's learned reward model.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const W = 720, H = 430, N = 8;
const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const softmax = (l) => { const m = Math.max(...l), e = l.map((v) => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0); return e.map((v) => v / s); };
const TASTE = 6;   // how strongly a difference in quality decides a comparison

function newRun(seed) {
  const r = window.repeatableRandom(seed), quality = Array.from({ length: N }, (_, i) => (i + 0.5 + 0.6 * (r() - 0.5)) / N).map((_, i, a) => a[(i * 3 + seed) % N]);
  const ref = softmax(quality.map((q) => 1.1 * (r() - 0.5) * 2 - 0.8 * q)), l = ref.map(Math.log);
  return { r, quality, ref, rlhf: l.slice(), dpo: l.slice(), model: new Array(N).fill(0), steps: 0, hist: [], last: null };
}
function learn(m, { beta, lr, noise }) {
  const { r, quality, ref } = m, lref = ref.map(Math.log), gR = new Array(N).fill(0), gD = new Array(N).fill(0), pd = softmax(m.dpo);
  for (let k = 0; k < 8; k++) {
    const a = (r() * N) | 0; let b = a; while (b === a) b = (r() * N) | 0; let [w, l] = r() < sigmoid(TASTE * (quality[a] - quality[b])) ? [a, b] : [b, a]; if (r() < noise) [w, l] = [l, w]; m.last = [w, l];
    const g = sigmoid(m.model[w] - m.model[l]) - 1; gR[w] += g; gR[l] -= g;                                                     // RLHF, stage 1: the reward model
    const h = beta * (Math.log(pd[w]) - lref[w] - Math.log(pd[l]) + lref[l]), d = (sigmoid(h) - 1) * beta; gD[w] += d; gD[l] -= d;   // DPO: straight into the policy
  }
  for (let i = 0; i < N; i++) { m.model[i] -= 0.5 * gR[i] / 8; m.dpo[i] -= lr * gD[i] / 8 / Math.max(1, beta); }
  // RLHF, stage 2: more reward, but stay close to the reference
  for (let k = 0; k < 4; k++) { const p = softmax(m.rlhf), adv = p.map((v, i) => m.model[i] - beta * (Math.log(v) - lref[i])), avg = p.reduce((s, v, i) => s + v * adv[i], 0); for (let i = 0; i < N; i++) m.rlhf[i] += lr / Math.max(1, beta) * p[i] * (adv[i] - avg); }
  m.steps++;
}
const mean = (p, q) => p.reduce((s, v, i) => s + v * q[i], 0), kl = (p, q) => p.reduce((s, v, i) => s + (v > 1e-12 ? v * Math.log(v / q[i]) : 0), 0);

function DPODemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [beta, setBeta] = _useState(3);
  const [noise, setNoise] = _useState(0);
  const [lr, setLr] = _useState(0.6);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  if (!run.current || run.current.seed !== seed) { run.current = newRun(seed); run.current.seed = seed; }
  const m = run.current, pr = softmax(m.rlhf), pd = softmax(m.dpo), goal = softmax(m.quality.map((q, i) => Math.log(m.ref[i]) + TASTE * q / beta));
  const go = (n) => { for (let i = 0; i < n; i++) { const m = run.current; learn(m, { beta, lr, noise }); if (m.steps % 5 === 0) m.hist.push([mean(softmax(m.rlhf), m.quality), mean(softmax(m.dpo), m.quality)]); } };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const PW = 340, bw = PW / N, base = 196, top = Math.max(0.5, ...pr, ...pd, ...goal) * 1.06, Y = (v) => base - v / top * 150;
    [[0, pr, "#60a5fa", "RLHF: REWARD MODEL FIRST, THEN REINFORCEMENT LEARNING"], [W - PW, pd, "#c084fc", "DPO: STRAIGHT FROM THE COMPARISONS"]].forEach(([ox, p, c, t]) => {
      write(t, ox, 11, "#cbd5e1"); ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox, base); ctx.lineTo(ox + PW, base); ctx.stroke();
      p.forEach((v, i) => { const x = ox + i * bw + 5, w = bw - 10, on = m.last && m.last.includes(i); ctx.fillStyle = c; ctx.globalAlpha = 0.85; ctx.fillRect(x, Y(v), w, base - Y(v)); ctx.globalAlpha = 1; ctx.setLineDash([3, 3]); ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1; ctx.strokeRect(x, Y(m.ref[i]), w, base - Y(m.ref[i])); ctx.setLineDash([]); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(x - 3, Y(goal[i])); ctx.lineTo(x + w + 3, Y(goal[i])); ctx.stroke(); if (v > 0.02) write(Math.round(v * 100), x + w / 2, Y(Math.max(v, goal[i])) - 6, "#e2e8f0", "10px JetBrains Mono, monospace", "center");
        const q = m.quality[i]; ctx.fillStyle = `rgba(52,211,153,${0.15 + 0.85 * q})`; ctx.fillRect(x, base + 6, w, 14); write("ABCDEFGH"[i], x + w / 2, base + 17, q > 0.5 ? "#052e1f" : "#e2e8f0", "600 10px JetBrains Mono, monospace", "center"); if (on) write(m.last[0] === i ? "better" : "worse", x + w / 2, base + 32, m.last[0] === i ? "#34d399" : "#f87171", undefined, "center"); });
    });
    write("eight possible answers. The greener, the better they really are", W / 2, 246, "#94a3b8", undefined, "center");
    const n = Math.max(60, m.hist.length), r0 = mean(m.ref, m.quality), best = Math.max(...m.quality), a = window.drawAxes(ctx, [36, 282, W - 6, H - 26], { x: [0, n * 5], y: [0.2, 1], xTicks: window.niceTicks(0, n * 5, 5), yTicks: [0.2, 0.4, 0.6, 0.8, 1], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "steps" }); write("AVERAGE QUALITY OF THE ANSWERS", 0, 270);
    [[r0, "#94a3b8", "before"], [best, "#34d399", "always the best answer"], [mean(goal, m.quality), "#fbbf24", ""]].forEach(([v, c, t]) => { ctx.strokeStyle = c; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(36, a.sy(v)); ctx.lineTo(W - 6, a.sy(v)); ctx.stroke(); ctx.setLineDash([]); if (t) write(t, W - 8, a.sy(v) - 4, c, undefined, "right"); });
    [["#60a5fa", 0], ["#c084fc", 1]].forEach(([c, k]) => { ctx.strokeStyle = c; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(36, a.sy(r0)); m.hist.forEach((h, i) => ctx.lineTo(a.sx((i + 1) * 5), a.sy(h[k]))); ctx.stroke(); });
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const n = due(t, 60); go(n); if (n) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, beta, lr, noise, seed]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "TRAIN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(1000); setTick((v) => v + 1); }}>1000 STEPS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">NEW START</DemoButton>
      </div>
      <Slider label="// LOYALTY β" min={0.5} max={15} step={0.5} value={beta} onChange={setBeta} help="How strongly the new model is tied to the old one. Both methods use the same β." />
      <Slider label="// WRONG COMPARISONS" min={0} max={0.5} step={0.05} value={noise} onChange={setNoise} tone="violet" help="Share of comparisons in which the two answers were swapped by mistake. At 0.5 they carry no information." />
      <Slider label="// LEARNING RATE" min={0.1} max={2} step={0.1} value={lr} onChange={setLr} help="Step size of both policies." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="QUALITY WITH RLHF" value={Math.round(mean(pr, m.quality) * 100) + "%"} accent="#60a5fa" />
        <StatReadout label="QUALITY WITH DPO" value={Math.round(mean(pd, m.quality) * 100) + "%"} accent="#c084fc" />
        <StatReadout label="QUALITY BEFORE" value={Math.round(mean(m.ref, m.quality) * 100) + "%"} accent="#94a3b8" />
        <StatReadout label="DISTANCE FROM THE OLD MODEL" value={kl(pd, m.ref).toFixed(2)} accent="#fbbf24" />
        <StatReadout label="STEPS" value={m.steps.toLocaleString()} />
      </div>
      <Legend items={[{ color: "#cbd5e1", label: "dashed: old model" }, { color: "#fbbf24", label: "exact solution" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        People compare two answers, and the model should give the better ones more often. Two
        ways lead there. Both start from the same model and see the same comparisons.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>RLHF</b> first trains a reward model that gives each answer a score. Then
          reinforcement learning raises the score.
        </DemoLI>
        <DemoLI>
          <b>DPO</b> leaves the reward model out. How much more likely an answer is than
          before already is a score, so the comparison can train the model directly.
        </DemoLI>
        <DemoLI>
          Both are tied to the old model by <b>β</b>. With the same β they have the same exact
          solution, the yellow lines.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Here all eight answers can be listed. A real model can give countless ones. RLHF
        samples new answers during training, while DPO sees only those in the data set. That is the most important difference in practice.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the sequel to the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/reward-model/`} style={{ color: "#a855f7" }}>reward
        model</a> demo. Classic RLHF chains that reward model into a{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/policy-gradient/`} style={{ color: "#a855f7" }}>policy-gradient</a>{" "}
        / PPO loop, which is powerful but fiddly: a second network to train, an RL
        optimization that can reward-hack the imperfect reward model, and a KL
        term to hold it together. DPO (Rafailov et al., 2023) collapses the two
        stages into one supervised-style loss on preference pairs, which is why so
        many open models are now aligned with DPO and its relatives (IPO, KTO,
        ORPO) instead of full RLHF.
      </DemoP>
      <DemoP>
        The β you're turning is the same KL coefficient in both. It sets how far alignment is allowed to drag the model from its pretrained behavior, the
        central safety/usefulness dial of preference tuning. The catch the demo
        hides: with finite, noisy preferences neither method recovers the true
        reward exactly, so very low β (aggressive optimization) is exactly when
        reward hacking and mode collapse bite in practice.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="DPO vs RLHF"
      subtitle="Two ways from human choices to a better model"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/fine-tuning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Eight answers are possible, and the bars show how likely the model is to give each one.","Dashed outlines show the old model. Yellow lines show the exact solution.","Both methods see the same comparisons."],
  tries: [
    { ask: "Do the two methods end at the same place?",
      set: {  }, do: ["1000 STEPS"], after: 500, check: ["QUALITY WITH RLHF > 50", "QUALITY WITH DPO > 50"],
      see: "Both sets of bars are close to the yellow lines, and both quality curves meet.",
      why: "They solve the same problem: as much reward as possible without moving too far from the old model. DPO only skips the separate reward model." },
    { ask: "What if the tie to the old model is loose?",
      set: { "// LOYALTY β": 0.5 }, do: ["1000 STEPS"], after: 500, check: ["QUALITY WITH DPO > 75", "DISTANCE FROM THE OLD MODEL > 1"],
      see: "Quality is much higher, but only a few answers are left.",
      why: "With a small β the reward decides almost alone. The model loses variety, and mistakes in the comparisons count more." },
    { ask: "How harmful are wrong comparisons?",
      set: { "// WRONG COMPARISONS": 0.3 }, do: ["1000 STEPS"], after: 500, check: ["QUALITY WITH DPO < 54", "QUALITY WITH RLHF < 54"],
      see: "Both methods gain only a little compared with the old model.",
      why: "Swapped answers make the difference between good and bad look small. Neither method can see which labels are wrong." },
  ],
  math: [String.raw`L_{\text{DPO}} = -\log \sigma\!\left(\beta \log \frac{\pi_\theta(y_w)}{\pi_{\text{ref}}(y_w)} - \beta \log \frac{\pi_\theta(y_l)}{\pi_{\text{ref}}(y_l)}\right), \qquad \pi^*(y) \propto \pi_{\text{ref}}(y)\, e^{r(y)/\beta}`, "The preferred answer should gain more probability, compared with the old model, than the rejected one."],
  trap: "Reading “no reward model” as “no assumption”. DPO uses the same model of choice as RLHF. It is also limited to the answers in the data set, which may look different from what the model writes now.",
  say: "DPO turns preference learning into a simple classification loss, with no reward model and no sampling. RLHF costs more, but it explores new answers and can reuse its reward model.",
};

window.mountDemo(<DPODemo />);
