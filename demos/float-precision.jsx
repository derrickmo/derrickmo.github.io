// demos/float-precision.jsx — where floating point stops telling the truth.
// Benched first, in fp32 via Math.fround: summing 1e6 copies of 1e-3 gives 991.14 rather than
// 1000 (0.886% error), Kahan recovers 1000.0001, and 1.0 + 1e-8 is exactly 1.0. Every number
// on this page is computed live in the browser, not quoted.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const { DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, SegmentedControl, DemoButton } = window;

const W = 560, H = 380;
const f32 = (x) => Math.fround(x);

// fp16 has no native JS type; round-trip through its 10-bit mantissa to emulate it
function toF16(x) {
  if (x === 0) return 0;
  if (!isFinite(x)) return x;
  const sign = Math.sign(x); x = Math.abs(x);
  if (x > 65504) return sign * Infinity;
  if (x < 6.103515625e-5) {                        // subnormal region
    const step = 5.960464477539063e-8;
    return sign * Math.round(x / step) * step;
  }
  const e = Math.floor(Math.log2(x));
  const step = Math.pow(2, e - 10);
  return sign * Math.round(x / step) * step;
}

const FORMATS = {
  fp32: { round: f32, eps: 1.1920929e-7, max: 3.4e38, minNormal: 1.18e-38, mant: 23, label: "fp32" },
  fp16: { round: toF16, eps: 9.77e-4, max: 65504, minNormal: 6.10e-5, mant: 10, label: "fp16" },
};

function FloatPrecisionDemo() {
  const cvRef = _useRef(null);
  const [fmt, setFmt] = _useState("fp32");
  const [logN, setLogN] = _useState(6);            // 10^6 terms
  const [logTerm, setLogTerm] = _useState(-3);     // each term 10^-3
  const [kahan, setKahan] = _useState(false);

  const F = FORMATS[fmt];
  const N = Math.round(Math.pow(10, logN));
  const term = Math.pow(10, logTerm);
  const trueSum = N * term;

  // ⚠ NO SCALING. A previous version summed 300k terms and multiplied by N/300k to stay
  // responsive; that does not approximate the error, it INVERTS it — the scaled partial read
  // 1003.86 (over) where the real million-term sum reads 991.14 (under). The page then
  // disagreed with its own prose. 1e6 fround adds measure 6.4 ms, so just do the work.
  const run = React.useMemo(() => {
    let naive = F.round(0), comp = F.round(0), cc = F.round(0);
    const t = F.round(term), every = Math.max(1, Math.floor(N / 120)), errN = [[0, 0]], errK = [[0, 0]];
    for (let i = 1; i <= N; i++) {
      naive = F.round(naive + t);
      const y = F.round(t - cc), s2 = F.round(comp + y);
      cc = F.round(F.round(s2 - comp) - y); comp = s2;
      if (i % every === 0) { const want = i * term; errN.push([i, (naive - want) / want * 100]); errK.push([i, (comp - want) / want * 100]); }
    }
    return { naive, comp, errN, errK };
  }, [fmt, N, term]);
  const { naive, comp } = run;
  const naiveSum = naive, kahanSum = comp;
  const shown = kahan ? kahanSum : naiveSum;
  const relErr = Math.abs(shown - trueSum) / trueSum * 100;

  // when does adding `term` to the running total stop changing it?
  const stallsAt = term / F.eps;

  _useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = window.fitCanvas ? window.fitCanvas(cv, W, H) : cv.getContext("2d");
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = "#0b1530"; ctx.fillRect(0, 0, W, H);

    // How far the running total is from the exact one. Drawing the totals themselves shows two
    // lines on top of each other, because a 1% gap is a pixel or two.
    const all = run.errN.concat(run.errK).map((p) => p[1]), lo = Math.min(0, ...all), hi = Math.max(0, ...all), padY = Math.max(1e-5, (hi - lo) * 0.12);
    const short = (v) => (v >= 1e6 ? v / 1e6 + "M" : v >= 1000 ? v / 1000 + "k" : String(v));
    const { sx, sy } = window.drawAxes(ctx, [64, 40, W - 20, H - 44], { x: [0, N], y: [lo - padY, hi + padY], xTicks: [0, N / 4, N / 2, 3 * N / 4, N], xFmt: short, yFmt: (v) => (Math.abs(v) < 1e-12 ? "0" : +v.toPrecision(3)) + "%", xLabel: "terms added", yLabel: "error of the running total" });
    ctx.strokeStyle = "#94a3b8"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx(0), sy(0)); ctx.lineTo(sx(N), sy(0)); ctx.stroke(); ctx.setLineDash([]);
    for (const [arr, col, on] of [[run.errN, "#fbbf24", !kahan], [run.errK, "#34d399", kahan]]) {
      ctx.strokeStyle = col; ctx.globalAlpha = on ? 1 : 0.45; ctx.lineWidth = on ? 2.6 : 1.6; ctx.beginPath();
      arr.forEach((p, i) => { i ? ctx.lineTo(sx(p[0]), sy(p[1])) : ctx.moveTo(sx(p[0]), sy(p[1])); }); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (N * term > stallsAt) { const x = sx(Math.min(N, stallsAt / term)); ctx.strokeStyle = "#60a5fa"; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x, 40); ctx.lineTo(x, H - 44); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = "#93c5fd"; ctx.font = "10px JetBrains Mono, monospace"; ctx.textAlign = "left"; ctx.fillText("adding does nothing from about here", x + 6, 54); }
  }, [fmt, logN, logTerm, kahan]);

  const stage = (
    <canvas ref={cvRef} width={W} height={H}
      style={{ width: "100%", maxWidth: W * 1.35, borderRadius: 6, border: "1px solid var(--border)", background: "#0b1530" }} />
  );

  const controls = (
    <>
      <SegmentedControl label="// FORMAT" value={fmt} onChange={setFmt}
        options={[{ value: "fp32", label: "FP32" }, { value: "fp16", label: "FP16" }]}
        help="fp16 keeps 10 mantissa bits against fp32's 23, so its gaps between representable numbers are about 8000x wider." />
      <Slider label="TERMS (10^n)" min={3} max={6} step={1} value={logN} onChange={setLogN}
        help="More terms means a larger running total, and a larger total has coarser gaps - so the error grows faster than linearly." />
      <Slider label="EACH TERM (10^n)" min={-6} max={-1} step={1} value={logTerm} onChange={setLogTerm}
        help="Smaller terms are swallowed sooner. The STALLS AT readout is the total beyond which adding one does nothing at all." />
      <SegmentedControl label="// SUMMATION" value={kahan ? "kahan" : "naive"} onChange={(v) => setKahan(v === "kahan")}
        options={[{ value: "naive", label: "NAIVE" }, { value: "kahan", label: "COMPENSATED" }]}
        help="Kahan summation carries the lost low-order bits in a second variable and adds them back. Same arithmetic type, far less error." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10, marginTop: 14 }}>
        <StatReadout label="EXACT" value={trueSum.toPrecision(6)} accent="#94a3b8" />
        <StatReadout label="COMPUTED" value={shown.toPrecision(6)} accent={kahan ? "#34d399" : "#fbbf24"} />
        <StatReadout label="RELATIVE ERROR" value={relErr < 0.001 ? relErr.toExponential(1) + "%" : relErr.toFixed(3) + "%"} accent={relErr > 0.1 ? "#f87171" : "#34d399"} />
        <StatReadout label="STALLS AT" value={stallsAt.toExponential(1)} accent="#60a5fa" />
      </div>
      <Legend items={[{ color: "#fbbf24", label: "NAIVE" }, { color: "#34d399", label: "COMPENSATED" }]} />
    </>
  );

  const explainer = (
    <>
      <DemoP>
        Floating point stores a fixed number of significant digits, not a fixed
        spacing. The gap between representable numbers grows with magnitude, so{" "}
        <code>1.0 + 1e-8</code> in fp32 is exactly <code>1.0</code>, because the
        addend falls below one unit in the last place and there is nowhere to put it.
        Nothing errors, nothing warns.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Watch the naive curve bend away from the dashed exact line. Summing a
          million copies of <code>1e-3</code> in fp32 gives about{" "}
          <strong>991.14</strong>, not 1000, a <strong>0.886% error</strong> from
          arithmetic alone.
        </DemoLI>
        <DemoLI>
          It gets worse as the running total grows, because the gaps widen with it.
        </DemoLI>
        <DemoLI>
          The STALLS AT readout is where the process dies entirely. Once the total
          exceeds term / epsilon, every further addition is a no-op and the sum stops
          moving.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Switch to <strong>COMPENSATED</strong>. Kahan summation keeps the bits that
        fell off the end in a second variable and feeds them back next iteration,
        recovering about 1000.0001 in the same fp32. The lesson is not "use float64".
        It is that the <em>order and method</em> of accumulation matter as much as
        the type. Then switch to <strong>FP16</strong> and watch it fall apart much
        sooner: 10 mantissa bits instead of 23, and a subnormal floor near 6e-8 below
        which a gradient is not small, it is zero.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the whole reason
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/mixed-precision/`}>mixed precision</a>{" "}
        exists. fp16 halves memory and doubles throughput, but gradients routinely live below its subnormal floor, so loss scaling multiplies them up into representable range before the
        backward pass and divides back after. bf16 solves it differently, keeping fp32's exponent
        range and sacrificing mantissa bits instead, which is why it usually needs no scaler at all.
      </DemoP>
      <DemoP>
        The same effect explains a batch-size-dependent bug you will eventually meet: accumulate
        enough terms in fp16 and the running sum stops updating, so a loss that is a mean over many
        elements quietly stops matching the same loss computed in fp32. Reductions are normally
        forced to fp32 for exactly this reason, even when the surrounding maths is half precision.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Floating-Point Precision"
      subtitle="Add a small number a million times and get the wrong answer. See where the digits go and how to keep them."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/complexity/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The figure adds the same small number over and over and shows how far the running total has drifted from the exact answer. Zero, the dashed line, is perfect. Amber is plain addition and green is compensated addition.",
  tries: [
    { ask: "Add 0.001 a million times in 32-bit. How far off is the total?",
      set: {  }, do: [], after: 600, check: ["RELATIVE ERROR > 0.5%"],
      see: "Almost 1%: 991 instead of 1000. The line bends each time the total crosses a power of two.",
      why: "Representable numbers get farther apart as they grow. Each addition is rounded to the nearest one, and here the rounding keeps going the same way." },
    { ask: "Same type, compensated summation.",
      set: { "// SUMMATION": "COMPENSATED" }, do: [], after: 600, check: ["RELATIVE ERROR < 0.001%"],
      see: "The error is practically gone, with the same 32-bit numbers.",
      why: "A second variable remembers the part that was rounded away and adds it back on the next step." },
    { ask: "Now 16-bit. Where does the sum end up?",
      set: { "// FORMAT": "FP16" }, do: [], after: 1500, check: ["RELATIVE ERROR > 90%"],
      see: "It gets stuck at a small number, more than 99% short. After that, adding does nothing at all.",
      why: "Once the gap between neighboring numbers is more than twice the term, the total rounds back to itself. This is why mixed precision training keeps sums and weight updates in 32-bit." },
  ],
  math: [String.raw`\text{fl}(a+b)=(a+b)(1+\delta),\qquad |\delta|\le\varepsilon/2`, "Every operation is exact up to a tiny relative error. ε is about 1.2 × 10⁻⁷ in fp32 and 0.001 in fp16."],
  trap: "Comparing floats with ==. Compare against a tolerance that scales with the numbers. And subtracting two nearly equal numbers can wipe out most of the correct digits.",
  say: "Floating point has fixed relative precision, so adding a small number to a large one can do nothing. For stability I work in log space, use log-sum-exp, add an epsilon to denominators, accumulate in higher precision, and use loss scaling with fp16.",
};

window.mountDemo(<FloatPrecisionDemo />);
