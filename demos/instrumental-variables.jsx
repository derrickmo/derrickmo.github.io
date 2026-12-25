// demos/instrumental-variables.jsx — recover a causal effect with an instrument.
//
// We want the causal effect β of treatment X on outcome Y. An unobserved
// confounder U pushes on BOTH X and Y, so naive OLS of Y~X is biased — it can
// even flip sign. An instrument Z is a variable that:
//   (relevance)  affects X            : X = aZ + cU + noise
//   (exclusion)  affects Y only via X : Y = βX + dU + (e·Z) + noise,  e=0 ideally
// Two-stage least squares (2SLS) / the Wald estimator isolates the part of X
// driven by Z (which is confounder-free) and reads β off that:
//   β̂_IV = Cov(Z,Y) / Cov(Z,X).
// It works when the instrument is strong (a large) and the exclusion holds
// (e=0). Weak instruments (a→0) explode the variance; exclusion violations
// (e>0) reintroduce bias β̂_IV = β + e/a.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 540, H = 480;
let __rng;   // made on first use: controls.jsx sets the global, and module order is not promised
const rng = () => (__rng = __rng || window.repeatableRandom());
function randn() { let u = 0, v = 0; while (!u) u = rng()(); while (!v) v = rng()(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function mean(a) { return a.reduce((s, x) => s + x, 0) / a.length; }
function cov(a, b) { const ma = mean(a), mb = mean(b); let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - ma) * (b[i] - mb); return s / a.length; }
function corr(a, b) { return cov(a, b) / Math.sqrt(cov(a, a) * cov(b, b) || 1e-9); }

const N = 400;

function IVDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [beta, setBeta] = _useState(1.0);    // true causal effect
  const [confound, setConfound] = _useState(1.2); // U → both X and Y
  const [relevance, setRelevance] = _useState(1.2); // instrument strength a
  const [exclusion, setExclusion] = _useState(0.0); // exclusion violation e (Z→Y direct)
  const [, setTick] = _useState(0);
  const dataRef = _useRef([]);

  function gen() {
    rng().restart();
    dataRef.current = Array.from({ length: N }, () => {
      const U = randn(), Z = randn();
      const X = relevance * Z + confound * U + 0.5 * randn();
      const Y = beta * X + confound * U + exclusion * Z + 0.5 * randn();
      return { Z, X, Y };
    });
  }
  _useEffect(() => { gen(); setTick(t => t + 1); /* eslint-disable-next-line */ }, [beta, confound, relevance, exclusion]);

  const data = dataRef.current;
  // estimates
  let olsSlope = 0, ivSlope = 0, olsInt = 0, ivInt = 0, firstStage = 0, fStat = 0;
  if (data.length) {
    const Xs = data.map(d => d.X), Ys = data.map(d => d.Y), Zs = data.map(d => d.Z);
    const mX = mean(Xs), mY = mean(Ys);
    olsSlope = cov(Xs, Ys) / (cov(Xs, Xs) || 1e-9);
    olsInt = mY - olsSlope * mX;
    ivSlope = cov(Zs, Ys) / (cov(Zs, Xs) || 1e-9);
    ivInt = mY - ivSlope * mX;
    firstStage = corr(Zs, Xs);            // instrument relevance
    const r2 = firstStage * firstStage;   // first-stage R²
    fStat = (r2 / Math.max(1e-6, 1 - r2)) * (N - 2); // ≈ first-stage F
  }
  const olsBias = olsSlope - beta, ivBias = ivSlope - beta;

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "11px JetBrains Mono, monospace"; ctx.textBaseline = "alphabetic";

    const pad = 40;
    const Xs = data.map(d => d.X), Ys = data.map(d => d.Y);
    const xlo = Math.min(...Xs), xhi = Math.max(...Xs);
    const ylo = Math.min(...Ys), yhi = Math.max(...Ys);
    const PX = (x) => pad + ((x - xlo) / (xhi - xlo || 1)) * (W - 2 * pad);
    const PY = (y) => (H - 70) - ((y - ylo) / (yhi - ylo || 1)) * (H - 70 - pad);

    ctx.fillStyle = "#94a3b8";
    ctx.fillText("Y vs X  ·  unobserved confounder U bends naive OLS away from the truth", pad, 22);

    // points
    ctx.fillStyle = "rgba(148,163,184,0.45)";
    data.forEach(d => { ctx.beginPath(); ctx.arc(PX(d.X), PY(d.Y), 1.8, 0, 7); ctx.fill(); });

    const line = (slope, intc, color, dash) => {
      ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.setLineDash(dash || []);
      ctx.beginPath(); ctx.moveTo(PX(xlo), PY(slope * xlo + intc)); ctx.lineTo(PX(xhi), PY(slope * xhi + intc)); ctx.stroke();
      ctx.setLineDash([]);
    };
    // true line through data mean
    const mX = mean(Xs), mY = mean(Ys);
    line(beta, mY - beta * mX, "#34d399", [5, 4]); // truth
    line(olsSlope, olsInt, "#f87171");             // biased OLS
    line(ivSlope, ivInt, "#a855f7");               // IV

    // slope readout strip
    const by = H - 50;
    ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillStyle = "#34d399"; ctx.fillText("true β = " + beta.toFixed(2), pad, by);
    ctx.fillStyle = "#f87171"; ctx.fillText("OLS β̂ = " + olsSlope.toFixed(2) + "  (bias " + (olsBias >= 0 ? "+" : "") + olsBias.toFixed(2) + ")", pad, by + 16);
    ctx.fillStyle = "#a855f7"; ctx.fillText("IV β̂ = " + ivSlope.toFixed(2) + "  (bias " + (ivBias >= 0 ? "+" : "") + ivBias.toFixed(2) + ")", pad + 230, by + 16);

    // weak-instrument warning
    if (fStat < 10) {
      ctx.fillStyle = "#fbbf24"; ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText("⚠ weak instrument (F≈" + fStat.toFixed(1) + " < 10): IV estimate is noisy/biased", pad, by + 32);
    }
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// TRUE EFFECT β" min={-1} max={2} step={0.1} value={beta} onChange={setBeta} tone="violet"
        help="The causal effect of X on Y we're trying to recover. The green dashed line. IV should land on it; naive OLS generally won't." />
      <Slider label="// CONFOUNDING (U→X,Y)" min={0} max={2} step={0.1} value={confound} onChange={setConfound}
        help="Strength of the hidden common cause U pushing on both treatment and outcome. This is what biases OLS. Turn it up and watch the red line peel away from the green truth while IV stays put." />
      <Slider label="// INSTRUMENT STRENGTH (Z→X)" min={0.1} max={2} step={0.1} value={relevance} onChange={setRelevance}
        help="How strongly the instrument Z moves the treatment X (relevance). Strong → IV is precise. Drag it toward 0 to create a WEAK instrument: the F-stat drops below 10 and the IV estimate goes wild." />
      <Slider label="// EXCLUSION VIOLATION (Z→Y)" min={0} max={1} step={0.05} value={exclusion} onChange={setExclusion}
        help="A forbidden direct path from Z to Y. The IV recipe assumes this is exactly 0. Nudge it up and watch IV become biased too (β̂_IV ≈ β + e/a), the assumption you cannot test from data." />
      <DemoButton onClick={() => { rng().next(); gen(); setTick(t => t + 1); }} primary>RESAMPLE</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="OLS β̂" value={olsSlope.toFixed(2)} accent={Math.abs(olsBias) < 0.1 ? "#34d399" : "#f87171"} />
        <StatReadout label="IV β̂" value={ivSlope.toFixed(2)} accent={Math.abs(ivBias) < 0.1 ? "#34d399" : "#a855f7"} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="FIRST-STAGE F" value={fStat.toFixed(1)} accent={fStat >= 10 ? "#34d399" : "#fbbf24"} />
        <StatReadout label="corr(Z,X)" value={firstStage.toFixed(2)} />
      </div>
      <Legend items={[
        { color: "#34d399", label: "true β" },
        { color: "#f87171", label: "naive OLS (biased)" },
        { color: "#a855f7", label: "IV / 2SLS" },
      ]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        We want the causal effect of X on Y, but a hidden confounder U stirs both, so
        the naive regression line in red is biased. Crank CONFOUNDING and watch it
        swing away from the true effect in green dashed, sometimes flipping sign.
      </DemoP>
      <DemoP>
        An instrument Z offers a way out, because it perturbs X but touches Y only
        through X. IV keeps just the slice of X that Z explains, a slice uncontaminated
        by U, and reads the effect off it: β̂ = Cov(Z,Y)/Cov(Z,X). The purple line snaps
        back onto the truth.
      </DemoP>
      <DemoP>Two assumptions do all the work, and you can break each one here:</DemoP>
      <DemoUL>
        <DemoLI>
          <b>Relevance</b>. Pull INSTRUMENT STRENGTH toward zero and the first-stage F
          drops below 10. That is a <i>weak instrument</i>, where dividing by a
          near-zero covariance makes IV wildly noisy.
        </DemoLI>
        <DemoLI>
          <b>Exclusion</b>. Raise EXCLUSION VIOLATION and Z leaks straight into Y, so
          IV becomes biased again at roughly β̂ ≈ β + e/a.
        </DemoLI>
        <DemoLI>
          Relevance you can measure from the data. Exclusion you can only argue for,
          which is why good instruments are rare.
        </DemoLI>
      </DemoUL>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Instrumental variables are the workhorse of causal inference when you can't
        randomize: think Mendelian randomization (genes as instruments), randomized
        encouragement designs, or "judge leniency" / distance-to-college natural
        experiments in economics. 2SLS is the standard estimator; the local effect
        it recovers under heterogeneity is the LATE (Imbens–Angrist). It's the
        complement to adjustment-based methods like the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/do-intervention/`} style={{ color: "#a855f7" }}>do-operator / backdoor</a> demo:
        adjustment needs you to <i>measure</i> the confounder, IV needs an
        instrument instead.
      </DemoP>
      <DemoP>
        Caveats are exactly the two assumptions: relevance is testable (report the
        first-stage F; below ~10 is the classic weak-instrument danger zone), but
        exclusion is fundamentally untestable from the data. It is a causal claim you defend with domain knowledge. IV also estimates effects with more variance
        than OLS, and under treatment-effect heterogeneity it answers a narrower
        question (the effect on compliers) than the population average. Related ideas
        live in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/simpsons-paradox/`} style={{ color: "#a855f7" }}>Simpson's paradox</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Instrumental Variables"
      subtitle="A hidden cause spoils your regression and you cannot measure it. Use something that nudges X and nothing else."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each dot is one case. Dashed green is the true effect, red is ordinary regression, violet is the instrumental variable estimate.",
  tries: [
    { ask: "Raise the hidden confounding to 2. Which line moves?",
      set: { "// CONFOUNDING (U→X,Y)": 2 }, do: [], after: 400, check: ["OLS β̂ > 1.5"],
      see: "Only the red one. The violet line stays close to the truth, with a little more noise.",
      why: "Regression uses all the variation in X, including the part driven by the hidden cause. The instrument uses only the part of X that Z moved." },
    { ask: "Make the instrument weak, 0.1, and resample a few times.",
      set: { "// INSTRUMENT STRENGTH (Z→X)": 0.1 }, do: ["RESAMPLE", 300, "RESAMPLE", 300, "RESAMPLE"], after: 400, check: ["FIRST-STAGE F < 20"],
      see: "The violet line swings around wildly, and it can point the wrong way. The first-stage F drops far below its earlier value.",
      why: "The estimate divides by how much Z moves X. Dividing by nearly nothing blows up any noise. A common rule asks for F above 10, and stricter ones for much more." },
    { ask: "Break the key assumption: let Z affect Y directly.",
      set: { "// EXCLUSION VIOLATION (Z→Y)": 1 }, do: [], after: 400, check: ["IV β̂ > 1.4", "FIRST-STAGE F > 50"],
      see: "The violet line is now confidently wrong. The F statistic still looks excellent.",
      why: "All of Z's effect on Y is credited to X. No statistic can reveal this, so you have to argue it from how the instrument works." },
  ],
  math: [String.raw`\hat\beta_{IV}=\frac{\text{Cov}(Z,Y)}{\text{Cov}(Z,X)}`, "How much Y moves when the instrument moves, divided by how much X moves when the instrument moves."],
  trap: "Defending an instrument only by its strength. A strong first stage shows relevance. It says nothing about exclusion, which is where most instruments fail.",
  say: "An instrument shifts the treatment but affects the outcome only through it, like a random nudge to use a feature. It has to be relevant, which I can test, and excluded, which I have to argue. The result describes the people whose behavior the instrument changed.",
};

window.mountDemo(<IVDemo />);
