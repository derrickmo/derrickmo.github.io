// demos/canary-rollout.jsx — Canary deployment with an automated metric guard. A
// new model v2 is rolled out in stages (5% -> 25% -> 50% -> 100% of traffic). Each
// request is routed by the current split and "errors" with its version's true rate.
// The guard runs a one-sided z-test of v2's observed error vs the v1 baseline: if v2
// is significantly worse it ROLLS BACK; otherwise it advances the next stage. A
// counterfactual shows how many more users a bad full deploy would have hit. Real
// binomial sampling + sequential test in JS.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, OLD = 0.05, STAGES = [0.05, 0.25, 0.5], GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", VIOLET = "#c084fc", RATES = [0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.1, 0.12, 0.15, 0.2];
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
// How many of n requests fail. Large numbers use the bell curve, small ones are counted one by one.
const fails = (n, p, r) => { if (n * p > 15) return Math.max(0, Math.min(n, Math.round(n * p + Math.sqrt(n * p * (1 - p)) * gauss(r)))); let k = 0; for (let i = 0; i < n; i++) if (r() < p) k++; return k; };
// One rollout: 5%, 25%, 50% of the requests, then everyone. After each stage the guard compares the two versions.
function rollout(p, n, limit, r) { const log = []; let hit = 0; for (const share of STAGES) { const n2 = Math.round(n * share), n1 = n - n2, f1 = fails(n1, OLD, r), f2 = fails(n2, p, r), e1 = f1 / n1, e2 = f2 / n2, q = (f1 + f2) / n, z = q ? (e2 - e1) / Math.sqrt(q * (1 - q) * (1 / n1 + 1 / n2)) : 0; hit += f2; log.push({ share, n1, n2, e1, e2, z, bad: z > limit }); if (z > limit) return { log, hit, ok: false }; } return { log, hit, ok: true }; }

function CanaryRolloutDemo() {
  const canvasRef = _useRef(null);
  const [p, setP] = _useState(0.1);
  const [n, setN] = _useState(1000);
  const [limit, setLimit] = _useState(2.5);
  const [seed, setSeed] = _useState(1);
  const runs = _useMemo(() => { const r = window.repeatableRandom(seed); return Array.from({ length: 300 }, () => rollout(p / 1, n, limit, r)); }, [p, n, limit, seed]), one = runs[0], back = runs.filter((q) => !q.ok).length / 300, hit = runs.reduce((s, q) => s + q.hit, 0) / 300, curve = _useMemo(() => { const r = window.repeatableRandom(99); return RATES.map((v) => { let k = 0; for (let i = 0; i < 400; i++) if (!rollout(v, n, limit, r).ok) k++; return k / 400; }); }, [n, limit]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("ONE ROLLOUT. DOTS: MEASURED ERRORS, BARS: HOW UNCERTAIN THEY ARE", 0, 11); const top = Math.max(0.2, Math.ceil(p * 20) / 10), a = window.drawAxes(ctx, [36, 24, 400, 196], { x: [0, 4], y: [0, top], xTicks: [], yTicks: window.niceTicks(0, top, 4), yFmt: pct }), cw = 91; ctx.strokeStyle = "rgba(96,165,250,0.5)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(36, a.sy(OLD)); ctx.lineTo(400, a.sy(OLD)); ctx.stroke(); ctx.setLineDash([]);
    [...STAGES, 1].forEach((share, i) => { const x = 36 + i * cw, q = one.log[i], dead = i > one.log.length - 1 && !(i === 3 && one.ok); write(i === 3 ? "everyone" : pct(share) + " of users", x + cw / 2, 212, dead ? "#475569" : "#cbd5e1", "10px JetBrains Mono, monospace", "center"); ctx.fillStyle = dead ? "rgba(148,163,184,0.08)" : BLUE; ctx.fillRect(x + 5, 220, (cw - 10) * (1 - share), 14); if (!dead) { ctx.fillStyle = VIOLET; ctx.fillRect(x + 5 + (cw - 10) * (1 - share), 220, (cw - 10) * share, 14); } if (q) { [[q.e1, q.n1, BLUE, 0.32], [q.e2, q.n2, VIOLET, 0.68]].forEach(([e, m, c, f]) => { const xx = x + cw * f, w = 1.96 * Math.sqrt(Math.max(e, 0.5 / m) * (1 - e) / m); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xx, a.sy(Math.max(0, e - w))); ctx.lineTo(xx, a.sy(Math.min(top, e + w))); ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(xx, a.sy(Math.min(top, e)), 5, 0, 7); ctx.fill(); }); write(q.bad ? "STOP" : "go on", x + cw / 2, 250, q.bad ? RED : GREEN, "600 11px JetBrains Mono, monospace", "center"); } else write(i === 3 && one.ok ? "released" : "", x + cw / 2, 250, GREEN, "600 11px JetBrains Mono, monospace", "center"); });
    write("dashed: the old version, 5%", 396, 34, BLUE, undefined, "right");
    write("HOW OFTEN THE GUARD STOPS A NEW VERSION", 432, 11); const b = window.drawAxes(ctx, [468, 24, W - 8, 224], { x: [0, 0.2], y: [0, 1], xTicks: [0, 0.05, 0.1, 0.15, 0.2], yTicks: [0, 0.25, 0.5, 0.75, 1], xFmt: pct, yFmt: pct, xLabel: "true errors of the new version" }); ctx.fillStyle = "rgba(52,211,153,0.07)"; ctx.fillRect(468, 24, b.sx(OLD) - 468, 200); ctx.fillStyle = "rgba(248,113,113,0.07)"; ctx.fillRect(b.sx(OLD), 24, W - 8 - b.sx(OLD), 200); write("better", 474, 40, GREEN); write("worse", b.sx(OLD) + 6, 40, RED); ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6; ctx.beginPath(); RATES.forEach((v, i) => ctx.lineTo(b.sx(v), b.sy(curve[i]))); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(b.sx(p), b.sy(back), 5.5, 0, 7); ctx.fill();
    write("300 ROLLOUTS OF THIS VERSION. EACH SQUARE IS ONE", 0, 284); runs.forEach((q, i) => { ctx.fillStyle = q.ok ? GREEN : RED; ctx.globalAlpha = q.ok ? 0.8 : 1 - 0.25 * (q.log.length - 1); ctx.fillRect((i % 30) * 13.3, 294 + ((i / 30) | 0) * 13.3, 11.5, 11.5); }); ctx.globalAlpha = 1;
    write("PEOPLE WHO SAW AN ERROR OF THE NEW VERSION", 432, 284); const full = n * p, m = Math.max(full, hit, 1); [["step by step, on average", hit, VIOLET], ["everyone at once, then stopped", full, RED]].forEach(([t, v, c], i) => { const y = 306 + i * 44; write(t, 432, y, "#cbd5e1", "11px JetBrains Mono, monospace"); ctx.fillStyle = c; ctx.fillRect(432, y + 6, 230 * v / m, 15); write(Math.round(v), 438 + 230 * v / m, y + 18, "#e2e8f0", "600 12px JetBrains Mono, monospace"); }); write(p > OLD ? `${pct(1 - back)} of these bad versions slip through` : `${pct(back)} of these good versions are stopped`, 432, 408, (p > OLD ? 1 - back : back) > 0.1 ? RED : GREEN, "600 11px JetBrains Mono, monospace");
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// TRUE ERRORS OF THE NEW VERSION" min={0.02} max={0.2} step={0.01} value={p} onChange={setP} help="The old version has 5% errors (0.05). In reality nobody knows this number." />
      <Slider label="// REQUESTS PER STAGE" min={200} max={5000} step={200} value={n} onChange={setN} help="How long each stage lasts before the guard decides." />
      <Slider label="// THE GUARD STOPS ABOVE" min={0.5} max={5} step={0.25} value={limit} onChange={setLimit} suffix=" standard errors" tone="violet" help="A small limit stops at the slightest suspicion. A large one needs strong proof." />
      <DemoButton onClick={() => setSeed((v) => v + 1)} primary>ROLL OUT AGAIN</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="STOPPED, OF 300" value={Math.round(back * 100) + "%"} accent={(p > OLD) === (back > 0.5) ? GREEN : RED} />
        <StatReadout label="THIS ROLLOUT" value={one.ok ? "released" : `stopped at ${STAGES[one.log.length - 1] * 100}%`} accent={one.ok ? GREEN : RED} />
        <StatReadout label="SAW AN ERROR" value={Math.round(hit)} accent={VIOLET} />
        <StatReadout label="IF EVERYONE AT ONCE" value={Math.round(n * p)} accent={RED} />
      </div>
      <Legend items={[{ color: BLUE, label: "old version" }, { color: VIOLET, label: "new version" }, { color: GREEN, label: "released" }, { color: RED, label: "stopped" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A new model can be good in every test and still fail with real users. So it first gets
        only <b>5%</b> of the requests. If nothing bad happens, 25%, then 50%, then all. The
        name comes from the canary birds that warned miners of gas.
      </DemoP>
      <DemoUL>
        <DemoLI>
          After each stage a <b>guard</b> compares the errors of both versions. If the new one is
          clearly worse, everybody goes back to the old one.
        </DemoLI>
        <DemoLI>
          In the first stage there are few requests. Big problems are found at once,{" "}
          <b>small</b> ones hide in the noise.
        </DemoLI>
        <DemoLI>
          A strict guard also stops <b>good</b> versions, because it looks three times and has
          three chances to be wrong.
        </DemoLI>
      </DemoUL>
      <DemoP>
        There is no setting without mistakes. You can only choose which ones you prefer, or pay
        with time: with more requests per stage, both kinds become rarer.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Progressive delivery, meaning canaries, blue/green and feature flags, is how
        mature teams ship models and code without all-or-nothing risk, and it is
        exactly what Argo Rollouts, Flagger and the traffic splitting in SageMaker
        and Vertex automate. The same automated-metric-guard idea powers A/B tests
        and bandit rollouts, routing more traffic to the better arm, the live cousin
        of the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/bandit/`}>multi-armed bandit</a>,
        and shadow deployments that send v2 a copy of traffic with its outputs
        discarded.
      </DemoP>
      <DemoP>Underneath, the guard is hypothesis testing in a hard regime:</DemoP>
      <DemoUL>
        <DemoLI>
          Sequential and low-sample, the same significance-against-power tension as
          any{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/roc/`}>detection threshold</a>.
        </DemoLI>
        <DemoLI>
          A close relative of the{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/drift-detection/`}>drift detection</a>{" "}
          that watches an already-deployed model.
        </DemoLI>
        <DemoLI>
          Canarying catches a bad release. Drift detection catches a once-good model
          going stale. You want both.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Canary Rollout"
      subtitle="Give a new model to 5% of the users first, and let a test decide whether to go on."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Upper left: one rollout. Blue is the old version, violet the new one. The bars show how uncertain the measured errors are. Lower left: 300 such rollouts, green released, red stopped. The curve shows how often the guard stops a version, for every true error rate.",
  tries: [
    { ask: "What is gained with a bad version?",
      set: { "// TRUE ERRORS OF THE NEW VERSION": 0.2 }, do: [], after: 600, check: ["STOPPED, OF 300 > 95", "SAW AN ERROR < 40"],
      see: "It is almost always stopped in the first stage. About 15 people saw an error instead of 200.",
      why: "Errors four times as frequent stand out even in 50 requests." },
    { ask: "And with one that is only a little worse?",
      set: { "// TRUE ERRORS OF THE NEW VERSION": 0.07, "// REQUESTS PER STAGE": 1000 }, do: [], after: 600, check: ["STOPPED, OF 300 < 50"],
      see: "Three out of four slip through. Set 5000 requests per stage: now 87% are stopped.",
      why: "The difference between 5% and 7% is smaller than the noise in a few hundred requests. Only more data makes it visible." },
    { ask: "Why not simply be strict?",
      set: { "// TRUE ERRORS OF THE NEW VERSION": 0.05, "// THE GUARD STOPS ABOVE": 1 }, do: [], after: 600, check: ["STOPPED, OF 300 > 25"],
      see: "This version is exactly as good as the old one. Still, 40% of the rollouts are stopped.",
      why: "By pure chance, one measurement in six is more than one standard error too high. And the guard measures three times." },
  ],
  math: [String.raw`z = \frac{\hat p_{\text{new}} - \hat p_{\text{old}}}{\sqrt{\hat p(1-\hat p)\left(\frac{1}{n_{\text{new}}} + \frac{1}{n_{\text{old}}}\right)}}`, "z is the difference of the measured error rates, divided by its standard error. The guard stops the rollout if z is above the limit."],
  trap: "Watching only technical errors. A new model can answer without any error message and still give worse answers. Also compare what matters to users, such as clicks, corrections or complaints.",
  say: "A canary limits the damage of a bad release. I fix the metrics, the size of each stage and the stop rule in advance, so nobody argues during the rollout. The stage size follows from the smallest regression I must detect. And the rollback has to be one step that has been tested.",
};

window.mountDemo(<CanaryRolloutDemo />);
