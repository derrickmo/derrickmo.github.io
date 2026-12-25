// demos/dtw.jsx — Dynamic Time Warping: align two series that are the same shape
// at different speeds.
//
// Euclidean distance compares the two series point-by-point (lockstep) — so a tiny
// time shift makes two identical shapes look completely different. DTW instead
// finds the cheapest nonlinear ALIGNMENT, allowing one axis to stretch or compress
// to match the other. It's a dynamic program on a cost matrix:
//   D[i][j] = (A_i - B_j)² + min(D[i-1][j], D[i][j-1], D[i-1][j-1])
// then backtrack from the corner to recover the warping path. A Sakoe-Chiba band
// restricts how far the path may stray from the diagonal (faster, but too tight
// blocks the true alignment). All exact DP.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, ControlGroup, useIsMobile, SegmentedControl, Toggle, DemoButton, Legend, TextField,
} = window;

const W = 720, H = 440, N = 48, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", VIOLET = "#c084fc", bump = (t, c, w, h) => h * Math.exp(-(((t - c) / w) ** 2));
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const same = (t) => bump(t, 0.3, 0.075, 1) + bump(t, 0.62, 0.1, 0.55), other = (t) => bump(t, 0.34, 0.16, 0.72) + bump(t, 0.72, 0.09, 0.25);
// The cheapest way to match two curves, if each moment may be paired with one or several moments of the other.
function dtw(a, b, band) { const D = Array.from({ length: N + 1 }, () => new Float64Array(N + 1).fill(Infinity)); D[0][0] = 0; for (let i = 1; i <= N; i++) for (let j = Math.max(1, i - band); j <= Math.min(N, i + band); j++) D[i][j] = Math.abs(a[i - 1] - b[j - 1]) + Math.min(D[i - 1][j], D[i][j - 1], D[i - 1][j - 1]); const path = []; let i = N, j = N; while (i > 0 && j > 0) { path.push([i - 1, j - 1]); const q = [D[i - 1][j - 1], D[i - 1][j], D[i][j - 1]], k = q.indexOf(Math.min(...q)); if (k === 0) { i--; j--; } else if (k === 1) i--; else j--; } return { D, path: path.reverse(), total: D[N][N] / N }; }
const straight = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / N;

function DTWDemo() {
  const canvasRef = _useRef(null);
  const [late, setLate] = _useState(0.12);
  const [noise, setNoise] = _useState(0.03);
  const [band, setBand] = _useState(48);
  const [who, setWho] = _useState("same");
  const [how, setHow] = _useState("dtw");
  const q = _useMemo(() => { const r = window.repeatableRandom(4), ts = Array.from({ length: N }, (_, i) => i / (N - 1)), A = ts.map(same), B = ts.map((t) => same(t - late * Math.sin(Math.PI * t)) + noise * gauss(r)), C = ts.map((t) => other(t) + noise * gauss(r)); return { A, B, C }; }, [late, noise]), all = _useMemo(() => ({ same: { pair: straight(q.A, q.B), ...dtw(q.A, q.B, band) }, other: { pair: straight(q.A, q.C), ...dtw(q.A, q.C, band) } }), [q, band]), now = all[who], X = q.A, Y = who === "same" ? q.B : q.C, first = all.same.pair < all.other.pair, second = all.same.total < all.other.total;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, a, b, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, a, b); }, col = who === "same" ? GREEN : VIOLET;
    write(how === "dtw" ? "WHICH MOMENTS BELONG TOGETHER: THE BEST MATCH" : "WHICH MOMENTS BELONG TOGETHER: THE SAME TIME", 0, 11); const xs = (i) => 8 + i / (N - 1) * 372, ya = (v) => 100 - 72 * v, yb = (v) => 232 - 72 * v; (how === "dtw" ? now.path : X.map((_, i) => [i, i])).forEach(([i, j]) => { const e = Math.abs(X[i] - Y[j]); ctx.strokeStyle = e > 0.15 ? "rgba(248,113,113,0.7)" : "rgba(148,163,184,0.45)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xs(i), ya(X[i])); ctx.lineTo(xs(j), yb(Y[j])); ctx.stroke(); }); [[X, ya, BLUE], [Y, yb, col]].forEach(([v, y, c]) => { ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); v.forEach((u, i) => ctx.lineTo(xs(i), y(u))); ctx.stroke(); }); write("the pattern", 380, 30, BLUE, "600 11px JetBrains Mono, monospace", "right"); write(who === "same" ? "the same, but later" : "something else", 380, 256, col, "600 11px JetBrains Mono, monospace", "right"); write("red lines: values that do not fit", 8, 256, RED);
    const x0 = 432, S = 276, c = S / N; write("ALL PAIRS OF MOMENTS. BRIGHT: THEY FIT", x0 - 8, 11); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const e = Math.abs(X[i] - Y[j]), out = Math.abs(i - j) > band, v = Math.max(0, 1 - e * 2.2); ctx.fillStyle = out ? "#05070f" : `rgb(${14 + 70 * v},${20 + 110 * v},${42 + 130 * v})`; ctx.fillRect(x0 + j * c, 20 + S - (i + 1) * c, c + 0.4, c + 0.4); } const px = (j) => x0 + (j + 0.5) * c, py = (i) => 20 + S - (i + 0.5) * c; ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.setLineDash([4, 4]); ctx.lineWidth = how === "dtw" ? 1.2 : 3; ctx.beginPath(); ctx.moveTo(px(0), py(0)); ctx.lineTo(px(N - 1), py(N - 1)); ctx.stroke(); ctx.setLineDash([]); if (how === "dtw") { ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.beginPath(); now.path.forEach(([i, j]) => ctx.lineTo(px(j), py(i))); ctx.stroke(); } write("time in the second curve", W - 12, 310, undefined, undefined, "right"); ctx.save(); ctx.translate(x0 - 6, 20); ctx.rotate(-Math.PI / 2); write("time in the pattern", 0, 0, undefined, undefined, "right"); ctx.restore();
    write("WHICH CURVE IS MORE LIKE THE PATTERN? SHORT BARS WIN", 0, 336); const m = Math.max(all.same.pair, all.other.pair, all.same.total, all.other.total); [["at the same time", "pair", first], ["with the best match (DTW)", "total", second]].forEach(([t, k, good], g) => { const y = 350 + g * 46; write(t, 0, y + 10, "#cbd5e1", "11px JetBrains Mono, monospace"); write(good ? "right" : "wrong", 0, y + 26, good ? GREEN : RED, "600 11px JetBrains Mono, monospace"); [["the same, but later", all.same[k], GREEN], ["something else", all.other[k], VIOLET]].forEach(([l, v, c2], i) => { ctx.fillStyle = c2; ctx.fillRect(190, y + i * 18, 350 * v / m, 14); write(v.toFixed(3) + "  " + l, 196 + 350 * v / m, y + i * 18 + 11, "#e2e8f0", "10px JetBrains Mono, monospace"); }); });
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// COMPARE THE PATTERN WITH" value={who} onChange={setWho} options={[{ value: "same", label: "The same, but later" }, { value: "other", label: "Something else" }]} />
      <SegmentedControl label="// WHICH MOMENTS BELONG TOGETHER" value={how} onChange={setHow} options={[{ value: "pair", label: "Same time" }, { value: "dtw", label: "Best match" }]} />
      <Slider label="// HOW MUCH LATER" min={0} max={0.24} step={0.02} value={late} onChange={setLate} help="As a share of the whole time. The start and the end stay in place." />
      <Slider label="// ALLOWED SHIFT" min={1} max={48} step={1} value={band} onChange={setBand} suffix=" of 48" tone="violet" help="A moment may only be matched with moments that are at most this far away." />
      <Slider label="// NOISE" min={0} max={0.2} step={0.01} value={noise} onChange={setNoise} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="DISTANCE, SAME TIME" value={now.pair.toFixed(3)} accent={RED} />
        <StatReadout label="DISTANCE, BEST MATCH" value={now.total.toFixed(3)} accent={AMBER} />
        <StatReadout label="SAME TIME PICKS THE" value={first ? "right one" : "wrong one"} accent={first ? GREEN : RED} />
        <StatReadout label="BEST MATCH PICKS THE" value={second ? "right one" : "wrong one"} accent={second ? GREEN : RED} />
      </div>
      <Legend items={[{ color: BLUE, label: "pattern" }, { color: GREEN, label: "same, but later" }, { color: VIOLET, label: "something else" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Say a word twice, once faster and once slower. Moment by moment, the two recordings do
        not fit, although it is the same word. <b>Dynamic time warping</b> (DTW) may stretch and
        squeeze time until the curves match as well as possible.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Every cell of the picture is a pair of moments. A way from the lower left to the upper
          right is one possible matching.
        </DemoLI>
        <DemoLI>
          The <b>yellow path</b> is the cheapest one. It stays on bright cells. The dashed line
          is the comparison without any shift.
        </DemoLI>
        <DemoLI>
          Too much freedom makes <b>different</b> curves similar too. The allowed shift sets a
          limit, and also saves work.
        </DemoLI>
      </DemoUL>
      <DemoP>
        DTW finds the path with the same table method as the edit distance between words. It was
        the heart of early speech recognition, and it is still a strong baseline for comparing
        time series such as heartbeats or movements.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        DTW is the standard elastic distance for time series: speech and gesture
        recognition, signature verification, ECG and sensor matching, and the
        DTW-kNN classifier that's a famously strong baseline. It's the continuous-
        valued sibling of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/edit-distance/`} style={{ color: "#a855f7" }}>edit distance</a>, same matrix and same backtrack, and another member of the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/knapsack/`} style={{ color: "#a855f7" }}>dynamic
        programming</a> family.
      </DemoP>
      <DemoP>
        It's the alignment tool behind a lot of sequence work: comparing audio frames
        (often <a href={`${window.__DM_BASE || "../../"}visualize/mfcc/`} style={{ color: "#a855f7" }}>MFCC</a>{" "}
        vectors rather than raw samples), clustering or averaging time series, and
        anomaly detection in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/forecasting/`} style={{ color: "#a855f7" }}>forecasting</a>.
        The same "monotonic alignment under a band" structure reappears in CTC and in
        attention-based sequence alignment for modern speech models.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Dynamic Time Warping"
      subtitle="Compare two curves although one is faster than the other."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "The thin lines show which moments are compared. In the blue picture, every cell is a pair of moments, and bright means that they fit. The yellow path is the best matching. The bars at the bottom answer the question: which curve is more like the pattern?",
  tries: [
    { ask: "What goes wrong at the same time?",
      set: { "// WHICH MOMENTS BELONG TOGETHER": "Same time" }, do: [], after: 500, check: ["SAME TIME PICKS THE = wrong one"],
      see: "The delayed copy gets 0.265, the wrong curve only 0.161. The wrong one wins.",
      why: "Two narrow peaks that miss each other are punished twice. A flat curve that is a bit wrong everywhere looks better." },
    { ask: "Does the best match solve it?",
      set: { "// WHICH MOMENTS BELONG TOGETHER": "Best match" }, do: [], after: 500, check: ["BEST MATCH PICKS THE = right one", "DISTANCE, BEST MATCH < 0.05"],
      see: "Yes. The lines now lean to the right, and peak meets peak.",
      why: "The path may stay on one moment while time goes on in the other curve. So a delay costs nothing." },
    { ask: "How much shift must be allowed?",
      set: { "// WHICH MOMENTS BELONG TOGETHER": "Best match", "// ALLOWED SHIFT": 3 }, do: [], after: 500, check: ["BEST MATCH PICKS THE = wrong one"],
      see: "With only 3 of 48, the path runs along the edge of the band and cannot reach the bright cells.",
      why: "The delay is about 6 moments. A band smaller than that forbids the right matching. A band much larger costs time and allows silly matches." },
  ],
  math: [String.raw`D_{i,j} = |a_i - b_j| + \min(D_{i-1,j},\; D_{i,j-1},\; D_{i-1,j-1})`, "D(i, j) is the smallest cost to match the first i moments of a with the first j moments of b. The last step came from one of three neighbors."],
  trap: "Comparing curves with different heights. DTW stretches only time. If one recording is louder, first bring both to the same mean and spread.",
  say: "DTW aligns two sequences with dynamic programming in O(nm) time. A Sakoe-Chiba band limits the warping and the cost. It is not a true metric, because the triangle inequality can fail. For classifying time series, one nearest neighbor with DTW is still a baseline I would always run.",
};

window.mountDemo(<DTWDemo />);
