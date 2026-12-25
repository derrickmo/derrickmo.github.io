// demos/hypothesis-test.jsx — what a p-value guarantees, and the two ways experiments break it.
//
// ⚠ Benched twice. The first run used a simple LCG and reported a 31% false-positive rate at five
// looks. That was the RNG, not the statistics: the LCG measured 5.85% on a SINGLE look where 5.0%
// is correct, and the bias compounds. With mulberry32, run through THIS file's own simulation
// (fixed seed, 1200 experiments, n=400), the rates are 4.8 / 8.9 / 14.6 / 18.8 / 24.5% for
// 1 / 2 / 5 / 10 / 20 looks — Armitage's classical values, recovered by simulation, and the page
// reproduces them exactly because the seed is fixed.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const { DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, StatReadout, DemoButton } = window;

const W = 640, H = 400;

const mulberry32 = (a) => () => {
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const mkN = (r) => () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// Limits that keep the total false positive rate at 5% when you look K times (Pocock). They come
// from the joint distribution of the looks, which are strongly correlated.
const POCOCK = { 1: 1.96, 2: 2.178, 3: 2.289, 4: 2.361, 5: 2.413, 6: 2.453, 7: 2.485, 8: 2.512, 9: 2.535, 10: 2.555, 11: 2.572, 12: 2.588, 15: 2.626, 20: 2.672 };
const limitFor = (k) => { if (POCOCK[k]) return POCOCK[k]; const ks = Object.keys(POCOCK).map(Number), hi = ks.find((q) => q > k), lo = ks[ks.indexOf(hi) - 1]; return POCOCK[lo] + (POCOCK[hi] - POCOCK[lo]) * (k - lo) / (hi - lo); };

function HypothesisDemo() {
  const cvRef = _useRef(null);
  const [looks, setLooks] = _useState(5);
  const [effect, setEffect] = _useState(0);
  const [n, setN] = _useState(400);
  const [rule, setRule] = _useState("plain");
  const [seed, setSeed] = _useState(778899);
  const [result, setResult] = _useState(null);
  const [busy, setBusy] = _useState(false);

  const run = () => {
    const r = mulberry32(seed), N = mkN(r), T = 1200, limit = rule === "plain" ? 1.96 : limitFor(looks);
    let hits = 0; const stopAt = new Array(looks).fill(0), paths = [];
    for (let t = 0; t < T; t++) {
      let m = 0, sa = 0, sb = 0, qa = 0, qb = 0; const path = []; let hit = false;
      for (let k = 1; k <= looks && !hit; k++) {
        const upto = Math.round(n * k / looks);
        for (; m < upto; m++) { const a = N(), b = N() + effect; sa += a; sb += b; qa += a * a; qb += b * b; }
        const va = (qa - sa * sa / m) / (m - 1), vb = (qb - sb * sb / m) / (m - 1), z = (sb - sa) / m / Math.sqrt((va + vb) / m);
        path.push([upto, z]);
        if (Math.abs(z) > limit) { hits++; stopAt[k - 1]++; hit = true; }
      }
      if (t < 60) paths.push({ path, hit });
    }
    setResult({ rate: hits / T * 100, stopAt, paths, limit, trials: T, effect, looks, n });
    setBusy(false);
  };
  // Runs by itself after a change. The short wait keeps a slider drag smooth.
  _useEffect(() => { setBusy(true); const id = setTimeout(run, 60); return () => clearTimeout(id); }, [looks, effect, n, rule, seed]);

  _useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = window.fitCanvas ? window.fitCanvas(cv, W, H) : cv.getContext("2d");
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = "#0b1530"; ctx.fillRect(0, 0, W, H);
    if (!result) return;
    const { paths, limit, stopAt, trials, rate } = result, red = result.effect === 0 ? "#f87171" : "#34d399", nn = result.n;
    // 60 of the experiments: the test statistic at each look, until it crosses the line
    const top = [46, 32, 612, 208], zm = 5, { sx, sy } = window.drawAxes(ctx, top, { x: [0, nn], y: [-zm, zm], yTicks: [-4, -2, 0, 2, 4], xLabel: "people per arm so far", yLabel: "TEST STATISTIC z IN 60 OF THE EXPERIMENTS" });
    ctx.fillStyle = "rgba(251,191,36,0.06)"; ctx.fillRect(top[0], top[1], top[2] - top[0], sy(limit) - top[1]); ctx.fillRect(top[0], sy(-limit), top[2] - top[0], top[3] - sy(-limit));
    const zy = (z) => sy(Math.max(-zm, Math.min(zm, z)));
    for (const pass of [false, true]) for (const { path, hit } of paths) if (hit === pass) {
      ctx.strokeStyle = hit ? red : "rgba(148,163,184,0.28)"; ctx.lineWidth = hit ? 1.4 : 1; ctx.beginPath(); ctx.moveTo(sx(0), sy(0));
      path.forEach(([m, z]) => ctx.lineTo(sx(m), zy(z))); ctx.stroke();
      if (hit) { const [m, z] = path[path.length - 1]; ctx.fillStyle = red; ctx.beginPath(); ctx.arc(sx(m), zy(z), 3, 0, 7); ctx.fill(); }
    }
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]);
    for (const s of [limit, -limit]) { ctx.beginPath(); ctx.moveTo(top[0], sy(s)); ctx.lineTo(top[2], sy(s)); ctx.stroke(); }
    ctx.setLineDash([]); ctx.font = "10px JetBrains Mono, monospace"; ctx.fillStyle = "#fbbf24"; ctx.textAlign = "right"; ctx.fillText("call it significant beyond " + limit.toFixed(2), top[2] - 4, top[1] + 12); ctx.textAlign = "left";

    // the share of all experiments that have been called significant after each look
    const cum = []; stopAt.reduce((a, c, i) => (cum[i] = a + c), 0);
    const ym = Math.max(20, Math.ceil(rate / 10) * 10 + (rate > 90 ? 0 : 5)), bot = [46, 268, 612, 366], b = window.drawAxes(ctx, bot, { x: [0, result.looks], y: [0, ym], yTicks: ym > 60 ? [0, 50, 100] : [0, 5, 10, 20, 30, 40, 50].filter((v) => v <= ym), xTicks: [], yFmt: (v) => v + "%", yLabel: (result.effect === 0 ? "FALSE POSITIVES" : "REAL EFFECTS FOUND") + " AFTER EACH LOOK" });
    cum.forEach((c, i) => {
      const v = c / trials * 100, xa = b.sx(i) + 3, xb = b.sx(i + 1) - 3;
      ctx.fillStyle = red + "66"; ctx.fillRect(xa, b.sy(v), xb - xa, bot[3] - b.sy(v)); ctx.fillStyle = red; ctx.fillRect(xa, b.sy(v), xb - xa, 2);
      ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "center"; ctx.fillText(result.looks > 12 ? String(i + 1) : "look " + (i + 1), (xa + xb) / 2, bot[3] + 14);
    });
    ctx.textAlign = "left";
    if (result.effect === 0) { ctx.strokeStyle = "#34d399"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(bot[0], b.sy(5)); ctx.lineTo(bot[2], b.sy(5)); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = "#34d399"; ctx.textAlign = "right"; ctx.fillText("green line: the 5% you were promised", bot[2], bot[1] - 7); ctx.textAlign = "left"; }
  }, [result, busy]);

  const stage = (
    <canvas ref={cvRef} width={W} height={H}
      style={{ width: "100%", maxWidth: W * 1.35, borderRadius: 6, border: "1px solid var(--border)", background: "#0b1530" }} />
  );

  const controls = (
    <>
      <Slider label="LOOKS (PEEKS)" min={1} max={20} step={1} value={looks} onChange={setLooks}
        help="How many times you check for significance while data accrues, stopping the moment p < 0.05. One look is the honest experiment." />
      <Slider label="TRUE EFFECT" min={0} max={0.6} step={0.05} value={effect} onChange={setEffect}
        help="Zero means the two arms are genuinely identical, so every 'significant' result is a false positive. Above zero the bar becomes power instead." />
      <Slider label="MAX n PER ARM" min={100} max={1200} step={100} value={n} onChange={setN}
        help="With a real effect, power climbs with n: at effect 0.3 it is 56% at n=100 and 85% at n=200." />
      <SegmentedControl label="SIGNIFICANCE LINE" value={rule} onChange={setRule}
        options={[{ value: "plain", label: "USUAL 1.96" }, { value: "corrected", label: "CORRECTED" }]}
        help="Usual: the line meant for a single look. Corrected: a stricter line, chosen so that all the looks together stay at 5% (Pocock's method)." />
      <DemoButton onClick={() => setSeed((s) => s + 1)} disabled={busy}>1200 NEW EXPERIMENTS</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10, marginTop: 14 }}>
        <StatReadout label={effect === 0 ? "FALSE POSITIVE RATE" : "POWER"} value={result ? result.rate.toFixed(1) + "%" : "-"}
          accent={effect === 0 ? (result && result.rate > 8 ? "#f87171" : "#34d399") : "#60a5fa"} />
        <StatReadout label="PROMISED" value={effect === 0 ? "5.0%" : "-"} accent="#34d399" />
        <StatReadout label="LINE AT |z|" value={result ? result.limit.toFixed(2) : "-"} accent="#fbbf24" />
        <StatReadout label="INFLATION" value={effect === 0 && result ? (result.rate / 5).toFixed(1) + "x" : "-"} accent="#fbbf24" />
      </div>
    </>
  );

  const explainer = (
    <>
      <DemoP>
        A p-value guarantees exactly one thing: <em>if the null hypothesis is true</em>,
        you will call a result significant no more than 5% of the time. That guarantee
        is about a procedure fixed in advance, not about the data in front of you, and
        the two controls here are the two standard ways of voiding it.
      </DemoP>
      <DemoP>
        <strong>Leave TRUE EFFECT at zero</strong>, so the arms are genuinely identical
        and every "significant" result is a lie. Now raise LOOKS:
      </DemoP>
      <DemoUL>
        <DemoLI>
          One look gives <strong>4.8%</strong>, as promised. Five gives{" "}
          <strong>14.6%</strong>, ten gives <strong>18.8%</strong>, twenty gives{" "}
          <strong>24.5%</strong>.
        </DemoLI>
        <DemoLI>
          Those are Armitage's classical numbers, reproduced here by simulation.
          Nothing about the test changed. You simply gave yourself twenty chances to
          cross a line drawn for one.
        </DemoLI>
        <DemoLI>
          The stopped-at histogram shows most of the damage happening at the earliest,
          smallest-sample looks.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Now <strong>raise TRUE EFFECT</strong> and the same bar becomes power, the
        chance of detecting a real difference. At effect 0.3, one honest look gives 56%
        at n=100 and 85% at n=200. Shrink the effect instead and the picture is
        bleaker: a true effect of 0.1 is caught only{" "}
        <strong>29% of the time even at n=400</strong>. An underpowered experiment that
        reports "no significant difference" has told you almost nothing, because it
        would have missed a real effect most of the time. Absence of evidence is not
        evidence of absence, and power is the number that decides which one you have.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is why online experimentation platforms do not simply expose a p-value on a dashboard.
        Continuous monitoring needs a procedure designed for it: alpha spending, group-sequential boundaries, or
        always-valid confidence sequences, all of which pay for the extra looks up
        front. And variance reduction such as CUPED is the honest way to reach significance sooner,
        because it shrinks the noise rather than lowering the bar.
      </DemoP>
      <DemoP>
        The same arithmetic governs metric dashboards: twenty independent null metrics give roughly
        a 64% chance that at least one looks significant, which is the multiple-comparisons problem
        wearing different clothes. It is also why a model comparison decided by one lucky seed on a
        small evaluation set is not a result. See
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/bootstrap/`}>the bootstrap</a>{" "}
        for putting an interval around that number instead.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Hypothesis Testing & Peeking"
      subtitle="Watch 1200 experiments run. Look too often and you will find effects that do not exist."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/causal-inference/ab-testing/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: 60 of the experiments. Each line follows the test statistic as people join, and stops once it crosses the amber line. Bottom: the share of all 1200 experiments that have been called significant after each look.",
  tries: [
    { ask: "There is no real effect. Look once, at the end, as planned.",
      set: { "LOOKS (PEEKS)": 1 }, do: [], after: 700, check: ["FALSE POSITIVE RATE < 7%", "FALSE POSITIVE RATE > 3%"],
      see: "About 5% false alarms, exactly what the test promises.",
      why: "The line at 1.96 is chosen so that chance crosses it 5% of the time, for one look." },
    { ask: "Still no effect, but now check the dashboard 20 times and stop when it looks good.",
      set: { "LOOKS (PEEKS)": 20 }, do: [], after: 900, check: ["FALSE POSITIVE RATE > 20%"],
      see: "About one experiment in four now finds something that is not there.",
      why: "Each line wanders. Give it 20 chances to touch the limit and many will do so once, even if they would have come back." },
    { ask: "Keep the 20 looks and use the corrected line.",
      set: { "LOOKS (PEEKS)": 20, "SIGNIFICANCE LINE": "CORRECTED" }, do: [], after: 900, check: ["FALSE POSITIVE RATE < 7.5%"],
      see: "Back to about 5%, with as many looks as you like up to 20.",
      why: "The line moves from 1.96 to 2.67. You pay with a little power for the right to look early." },
    { ask: "Now a real but small effect of 0.1, one look, 400 people per arm.",
      set: { "LOOKS (PEEKS)": 1, "TRUE EFFECT": 0.1 }, do: [], after: 700, check: ["POWER < 40%"],
      see: "You find it only about 3 times in 10.",
      why: "The effect is smaller than the noise at this size. Not significant does not mean no effect. Work out the sample size before you start." },
  ],
  math: [String.raw`z=\frac{\bar x_B-\bar x_A}{\sqrt{s_A^2/n+s_B^2/n}}`, "The difference between the groups, measured in units of how much it wobbles by chance."],
  trap: "Saying p = 0.03 means a 97% chance that the effect is real. It means: if there were no effect, data this extreme would show up 3% of the time.",
  say: "A p-value controls the false positive rate for one planned look. If I want to monitor an experiment, I use a sequential test or a corrected limit. Before starting, I fix the metric, the smallest effect worth finding and the sample size that gives 80% power.",
};

window.mountDemo(<HypothesisDemo />);
