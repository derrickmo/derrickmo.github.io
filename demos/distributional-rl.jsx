// demos/distributional-rl.jsx — C51 distributional RL (Bellemare et al., 2017).
//
// Instead of learning the EXPECTED return V(s), learn the whole DISTRIBUTION of
// returns Z(s) as a categorical distribution over a fixed set of atoms. On a
// chain whose only reward is a stochastic (bimodal) payoff at the end, the
// distributional Bellman backup propagates that bimodal return distribution back
// through the states, contracting it toward 0 by a factor of γ each step. The
// scalar value (its mean) collapses all that shape into one number.
//
// Real categorical TD: each step we sample the terminal reward, project the target
// onto the atom support (the C51 projection), and move each state's distribution
// toward its bootstrapped target. The converged distributions match the exact
// backup overlaid in gray.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle,
} = window;

const W = 720, H = 440, LO = 10, HI = 82, NB = 72;   // one box per minute
const ROADS = [{ name: "HIGHWAY", col: "#60a5fa" }, { name: "CITY ROADS", col: "#fbbf24" }];
const zeros = () => new Float64Array(NB);
// Put probability p at x minutes, shared between the two nearest boxes. This is the projection step of C51.
const drop = (m, x, p) => { const b = Math.max(0, Math.min(NB - 1, x - LO)), l = Math.floor(b), f = b - l; m[l] += p * (1 - f); if (f) m[l + 1] += p * f; };
const bell = (r) => (r() + r() + r() - 1.5) * 2;   // small spread around 0, never far away
const firstLeg = (k, r) => (k ? 17 : 10) + bell(r);
const secondLeg = (k, r, jam) => (k ? 17 + 1.5 * bell(r) : (r() < jam ? 40 + 3 * bell(r) : 10 + bell(r)));
const newRun = (seed) => ({ r: window.repeatableRandom(seed), n: 0, Z: [0, 1].map(() => [0, 1].map(() => { const z = zeros(); z.fill(1 / NB); return z; })) });
function trip(s, k, jam, lr) {
  const [home, half] = s.Z[k], a = zeros(), b = zeros(); drop(b, secondLeg(k, s.r, jam), 1); for (let i = 0; i < NB; i++) half[i] += lr * (b[i] - half[i]);
  // the distributional Bellman update: the whole curve from halfway, moved by the minutes of the first leg
  const m = firstLeg(k, s.r); for (let i = 0; i < NB; i++) if (half[i] > 1e-9) drop(a, LO + i + m, half[i]); for (let i = 0; i < NB; i++) home[i] += lr * (a[i] - home[i]);
}
const mean = (z) => z.reduce((s, p, i) => s + p * (LO + i), 0), late = (z, limit) => z.reduce((s, p, i) => s + (LO + i > limit ? p : 0), 0);
const worst = (z, q = 0.1) => { let left = q, s = 0; for (let i = NB - 1; i >= 0 && left > 1e-9; i--) { const t = Math.min(left, z[i]); s += t * (LO + i); left -= t; } return s / q; };

function DistributionalRLDemo() {
  const canvasRef = _useRef(null), run = _useRef(null);
  const [jam, setJam] = _useState(0.2);
  const [limit, setLimit] = _useState(40);
  const [by, setBy] = _useState("mean");
  const [lr, setLr] = _useState(0.02);
  const [running, setRunning] = _useState(false);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  if (!run.current || run.current.seed !== seed) { run.current = newRun(seed); run.current.seed = seed; }
  const s = run.current, go = (n) => { for (let i = 0; i < n; i++) { trip(run.current, 0, jam, lr); trip(run.current, 1, jam, lr); run.current.n++; } };
  const truth = _useMemo(() => { const r = window.repeatableRandom(99), z = [0, 1].map(() => zeros()); for (let i = 0; i < 20000; i++) for (const k of [0, 1]) drop(z[k], firstLeg(k, r) + secondLeg(k, r, jam), 1 / 20000); return z; }, [jam]);
  const home = s.Z.map((z) => z[0]), score = { mean, worst, late: (z) => late(z, limit) }[by], pts = home.map(score), pick = pts[0] <= pts[1] ? 0 : 1;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    // the map
    const node = (x, t, c) => { ctx.fillStyle = "#0a1022"; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x - 34, 34, 68, 26, 8); ctx.fill(); ctx.stroke(); write(t, x, 51, "#e2e8f0", "600 11px JetBrains Mono, monospace", "center"); };
    ROADS.forEach((o, k) => { const on = pick === k && s.n; ctx.strokeStyle = o.col; ctx.globalAlpha = on ? 1 : 0.3; ctx.lineWidth = on ? 4 : 2; ctx.beginPath(); ctx.moveTo(60, 47); ctx.quadraticCurveTo(W / 2, k ? 104 : -10, W - 60, 47); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillStyle = "#0a1022"; ctx.strokeStyle = o.col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(W / 2, k ? 75.5 : 18.5, 5, 0, 7); ctx.fill(); ctx.stroke(); write(o.name + (on ? ": CHOSEN" : ""), W / 2, k ? 95 : 8, on ? o.col : "#94a3b8", on ? "600 10px JetBrains Mono, monospace" : undefined, "center"); }); node(36, "home", "#94a3b8"); node(W - 36, "airport", "#94a3b8");
    // the learned curves
    const PW = 340; ROADS.forEach((o, k) => [0, 1].forEach((half) => {
      const ox = half ? W - PW : 0, y0 = 122 + k * 160, z = s.Z[k][half], top = Math.max(0.12, ...z, ...(half ? [] : truth[k])), a = window.drawAxes(ctx, [ox + 6, y0 + 8, ox + PW - 6, y0 + 122], { x: [LO, HI], y: [0, top], xTicks: [10, 20, 30, 40, 50, 60, 70, 80], yTicks: [], xLabel: k ? "minutes" : "" }); write(o.name + (half ? ", FROM HALFWAY" : ", FROM HOME"), ox + 6, y0, o.col);
      const bw = a.sx(1) - a.sx(0); for (let i = 0; i < NB; i++) { const m = LO + i, bad = !half && m > limit; ctx.fillStyle = bad ? "#f87171" : o.col; ctx.globalAlpha = 0.85; ctx.fillRect(a.sx(m) - bw / 2, a.sy(z[i]), bw - 0.6, y0 + 122 - a.sy(z[i])); ctx.globalAlpha = 1; }
      if (!half) { ctx.strokeStyle = "rgba(203,213,225,0.7)"; ctx.lineWidth = 1.2; ctx.beginPath(); truth[k].forEach((p, i) => ctx.lineTo(a.sx(LO + i), a.sy(p))); ctx.stroke(); ctx.strokeStyle = "#f87171"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(a.sx(limit + 0.5), y0 + 8); ctx.lineTo(a.sx(limit + 0.5), y0 + 122); ctx.stroke(); ctx.setLineDash([]); const right = limit < 60; write("too late", a.sx(limit + 0.5) + (right ? 5 : -5), y0 + 17, "#f87171", undefined, right ? "left" : "right"); }
      const mu = mean(z); if (s.n) { ctx.fillStyle = "#e2e8f0"; ctx.beginPath(); ctx.moveTo(a.sx(mu), y0 + 110); ctx.lineTo(a.sx(mu) - 5, y0 + 122); ctx.lineTo(a.sx(mu) + 5, y0 + 122); ctx.fill(); }
    }));
  });
  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { const k = due(t, 60); go(k); if (k) setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, jam, lr, seed]);

  const pct = (v) => (s.n ? Math.round(100 * v) + "%" : "—");
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "DRIVE"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); go(500); setTick((v) => v + 1); }}>500 TRIPS</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setSeed((v) => v + 1); }} tone="violet">RESET</DemoButton>
      </div>
      <SegmentedControl label="// CHOOSE THE ROAD WITH" value={by} onChange={setBy} options={[{ value: "mean", label: "Best average" }, { value: "late", label: "Least risk to be late" }, { value: "worst", label: "Best bad day" }]} help="Best bad day compares the average of the slowest 10% of trips." />
      <Slider label="// CHANCE OF A TRAFFIC JAM" min={0} max={0.6} step={0.05} value={jam} onChange={setJam} help="Only the highway has jams. They cost about 30 minutes." />
      <Slider label="// MINUTES YOU HAVE" min={25} max={75} step={1} value={limit} onChange={setLimit} tone="violet" help="Everything to the right of the line is too late." />
      <Slider label="// LEARNING RATE" min={0.005} max={0.2} step={0.005} value={lr} onChange={setLr} help="How much each new trip counts. Large values follow the last few trips." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="HIGHWAY AVERAGE" value={s.n ? mean(home[0]).toFixed(1) + " min" : "—"} accent={ROADS[0].col} />
        <StatReadout label="CITY AVERAGE" value={s.n ? mean(home[1]).toFixed(1) + " min" : "—"} accent={ROADS[1].col} />
        <StatReadout label="HIGHWAY TOO LATE" value={pct(late(home[0], limit))} accent="#f87171" />
        <StatReadout label="CITY TOO LATE" value={pct(late(home[1], limit))} accent="#f87171" />
        <StatReadout label="CHOSEN ROAD" value={s.n ? (pick ? "City roads" : "Highway") : "—"} accent={ROADS[pick].col} />
        <StatReadout label="TRIPS" value={s.n.toLocaleString()} />
      </div>
      <Legend items={[{ color: "#cbd5e1", label: "line: exact, triangle: average" }, { color: "#f87171", label: "too late" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Two roads lead to the airport. The highway usually takes 20 minutes, but with a jam it
        takes 50. The city roads always take about 34. Ordinary value learning keeps only{" "}
        <b>one number</b> per road, the average.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The average of the highway is a time that <b>almost never happens</b>. It lies
          between the good days and the bad days.
        </DemoLI>
        <DemoLI>
          Distributional learning keeps the <b>whole curve</b>. Then you can also ask how
          likely it is that you miss your flight.
        </DemoLI>
        <DemoLI>
          The curves are learned step by step. The curve from home is the curve from
          halfway, <b>moved</b> by the minutes of the first part.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Which road is better depends on the question. For a normal day the average is a good
        guide. For a flight, the risk counts. Game-playing agents such as C51 still choose by
        the average, but learn better because the curve gives them more to learn from.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        C51 and its successors (QR-DQN, IQN) were a real jump in deep-RL performance,
        and "predict a distribution, not just a mean" is the same idea behind
        learning return <i>quantiles</i> or full densities elsewhere. The categorical projection step, splitting the probability of each target onto the two
        nearest atoms, is the crux, and it's what keeps the support fixed while still
        representing arbitrary shapes. It extends ordinary{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/gridworld-rl/`} style={{ color: "#a855f7" }}>Q-learning</a>{" "}
        and the Bellman backups of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/value-iteration/`} style={{ color: "#a855f7" }}>value
        iteration</a> from scalars to distributions.
      </DemoP>
      <DemoP>
        Modeling the whole return distribution connects RL to{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/conformal/`} style={{ color: "#a855f7" }}>uncertainty
        quantification</a> and risk: an agent that knows its returns are bimodal can
        prefer a safer action with the same mean, which a risk-neutral value can't
        express. It pairs naturally with the value-distribution view in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/conformal-regression/`} style={{ color: "#a855f7" }}>conformal
        regression</a> and the Bayesian posteriors of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/bayes/`} style={{ color: "#a855f7" }}>Bayes' rule</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Distributional RL (C51)"
      subtitle="Learn all possible outcomes, not only the average"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/reinforcement-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Two roads lead to the airport. The curves show how long each trip may take.","Red parts are too late. The white triangle marks the average.","The gray line is the exact curve, and the bars are what the agent has learned."],
  tries: [
    { ask: "Which road is better on average?",
      set: {  }, do: ["RESET", "500 TRIPS"], after: 400, check: ["CHOSEN ROAD = Highway", "HIGHWAY TOO LATE > 10"],
      see: "The highway wins with about 27 minutes. But hardly any trip takes 27 minutes.",
      why: "Most trips take 20 minutes and some take 50. The average lies between the two hills." },
    { ask: "Which road would you take to a flight?",
      set: { "// CHOOSE THE ROAD WITH": "Least risk to be late" }, do: ["RESET", "500 TRIPS"], after: 400, check: ["CHOSEN ROAD = City roads", "CITY TOO LATE < 5"],
      see: "Now the city roads win. They are slower on average but almost never late.",
      why: "This question needs the whole curve. An agent that stores only averages cannot answer it." },
    { ask: "How does time pressure change the choice?",
      set: { "// CHOOSE THE ROAD WITH": "Least risk to be late", "// MINUTES YOU HAVE": 30 }, do: ["RESET", "500 TRIPS"], after: 400, check: ["CHOSEN ROAD = Highway", "CITY TOO LATE > 80"],
      see: "With only 30 minutes the highway is the better choice again.",
      why: "The city roads are now always too slow. A gamble with a good chance beats a safe failure." },
  ],
  math: [String.raw`Z(s) \overset{D}{=} R + \gamma\, Z(S'), \qquad V(s) = \mathbb{E}[Z(s)]`, "The random total Z from here equals the next reward plus the random total from the next state. The equal sign means the same distribution. In this demo the total is time, and γ is 1."],
  trap: "Thinking the curve shows how unsure the agent is. It shows the luck in the world, which remains even after endless training. Missing knowledge is something else.",
  say: "C51 learns probabilities on fixed values, QR-DQN learns quantiles. Both usually still act on the mean. The gain comes mostly from better learning signals, and the curve also allows risk-aware choices such as CVaR.",
};

window.mountDemo(<DistributionalRLDemo />);
