// demos/hough-transform.jsx — the Hough line transform. Edge points each vote
// for every line that could pass through them; lines show up as bright peaks in
// the (rho, theta) accumulator. Peaks above the vote threshold are drawn back on
// the image. Real accumulator + local-max peak finding.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, Toggle, DemoButton, StatReadout, ControlGroup, Legend,
} = window;

const W = 170, H = 170, K = 3, COLS = ["#c084fc", "#34d399", "#fbbf24", "#60a5fa", "#f87171", "#22d3ee"];
const T_BINS = 180;                       // theta: 0..180 deg
const D = Math.ceil(Math.hypot(W, H));    // max |rho|
const R_BINS = 2 * D + 1;                 // rho: -D..D

// deterministic RNG so the noise pattern is stable as the slider changes density
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// the true scene: a triangle (3 lines) + one stray line. Returns edge points.
const SEGMENTS = [
  [[30, 135], [140, 135]],   // base
  [[30, 135], [85, 35]],     // left side
  [[140, 135], [85, 35]],    // right side
  [[20, 40], [150, 95]],     // stray diagonal
];

function buildEdges(noiseCount) {
  const pts = [];
  for (const [[x0, y0], [x1, y1]] of SEGMENTS) {
    const steps = Math.round(Math.hypot(x1 - x0, y1 - y0));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      pts.push([Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t)]);
    }
  }
  const rng = mulberry(7);
  for (let i = 0; i < noiseCount; i++)
    pts.push([Math.floor(rng() * W), Math.floor(rng() * H)]);
  return pts;
}

const ON_LINE = [[45, 135], [80, 135], [125, 135]], SCATTER = [[45, 135], [60, 80], [110, 78]];
// The four real lines, in the same (rho, theta) form as the vote table.
const REAL = SEGMENTS.map(([[x0, y0], [x1, y1]]) => { let t = Math.atan2(x1 - x0, -(y1 - y0)); if (t < 0) t += Math.PI; if (t >= Math.PI - 1e-9) t = 0; return [x0 * Math.cos(t) + y0 * Math.sin(t), t * 180 / Math.PI]; });
const sameLine = (p, [rho, deg]) => { const r = p.r - D, d = Math.abs(p.t - deg); return (d <= 3 && Math.abs(r - rho) <= 5) || (d >= 177 && Math.abs(r + rho) <= 5); };

function HoughTransformDemo() {
  const srcRef = _useRef(null);
  const accRef = _useRef(null);

  const [threshold, setThreshold] = _useState(60);
  const [pick, setPick] = _useState(ON_LINE);   // points whose curves are drawn
  const [cell, setCell] = _useState(null);      // a spot in the vote table, shown as a line
  const [noise, setNoise] = _useState(40);
  const [overlay, setOverlay] = _useState(true);

  // precompute the cos/sin table once
  const trig = _useMemo(() => {
    const cos = new Float32Array(T_BINS), sin = new Float32Array(T_BINS);
    for (let t = 0; t < T_BINS; t++) { const a = t * Math.PI / T_BINS; cos[t] = Math.cos(a); sin[t] = Math.sin(a); }
    return { cos, sin };
  }, []);

  const { edges, acc, maxVotes, peaks } = _useMemo(() => {
    const edges = buildEdges(noise);
    const acc = new Uint16Array(R_BINS * T_BINS);
    const { cos, sin } = trig;
    let maxVotes = 0;
    for (const [x, y] of edges) {
      for (let t = 0; t < T_BINS; t++) {
        const rho = Math.round(x * cos[t] + y * sin[t]) + D;   // shift into 0..2D
        const idx = rho * T_BINS + t;
        const v = ++acc[idx];
        if (v > maxVotes) maxVotes = v;
      }
    }
    // peak finding: above threshold AND a local max in a 5x5 Hough window
    const peaks = [];
    const win = 6;
    for (let r = 0; r < R_BINS; r++) for (let t = 0; t < T_BINS; t++) {
      const v = acc[r * T_BINS + t];
      if (v < threshold) continue;
      let isMax = true;
      for (let dr = -win; dr <= win && isMax; dr++) for (let dt = -win; dt <= win; dt++) {
        const rr = r + dr, tt = t + dt;
        if (rr < 0 || rr >= R_BINS || tt < 0 || tt >= T_BINS) continue;
        const q = acc[rr * T_BINS + tt]; if (q > v || (q === v && (dr < 0 || (dr === 0 && dt < 0)))) { /* on a tie the first one wins */ isMax = false; break; }
      }
      if (isMax) peaks.push({ r, t, v });
    }
    peaks.sort((a, b) => b.v - a.v);
    return { edges, acc, maxVotes, peaks };
  }, [noise, threshold, trig]);

  // draw the source: edge points + (optionally) detected lines
  _useEffect(() => {
    const c = srcRef.current.getContext("2d"), { cos, sin } = trig; c.setTransform(K, 0, 0, K, 0, 0); c.fillStyle = "#05060f"; c.fillRect(0, 0, W, H);
    c.fillStyle = "rgba(200,210,230,0.85)"; for (const [x, y] of edges) c.fillRect(x, y, 1, 1);
    const line = (r, t, col, dash) => { const rho = r - D, ct = cos[t], st = sin[t]; c.strokeStyle = col; c.lineWidth = 0.9; c.setLineDash(dash || []); c.beginPath(); c.moveTo(rho * ct + 300 * st, rho * st - 300 * ct); c.lineTo(rho * ct - 300 * st, rho * st + 300 * ct); c.stroke(); c.setLineDash([]); };
    if (overlay) peaks.forEach((p, i) => line(p.r, p.t, COLS[i % COLS.length] + "cc"));
    if (cell) line(cell.r, cell.t, "#ffffff", [3, 2]);
    for (const [x, y] of pick) { c.fillStyle = "#fff"; c.strokeStyle = "#050817"; c.lineWidth = 0.7; c.beginPath(); c.arc(x + 0.5, y + 0.5, 2.6, 0, 7); c.fill(); c.stroke(); }
  }, [edges, peaks, overlay, trig, pick, cell]);

  // draw the accumulator heatmap (theta x rho) + mark detected peaks
  _useEffect(() => {
    const c = accRef.current.getContext("2d"), norm = maxVotes || 1;
    window.paintPixels(c, T_BINS, R_BINS, 2, (i) => { const v = acc[i] / norm, g = Math.pow(v, 0.6); return [Math.min(255, 5 + g * 120 + v * 135), 8 + g * 70, Math.min(255, 23 + g * 220)]; });
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 2; for (const [x, y] of pick) { c.beginPath(); for (let t = 0; t <= T_BINS; t++) { const a = t * Math.PI / 180, Y = (x * Math.cos(a) + y * Math.sin(a) + D) * 2; t ? c.lineTo(t * 2, Y) : c.moveTo(0, Y); } c.stroke(); }
    c.lineWidth = 4; peaks.forEach((p, i) => { c.strokeStyle = COLS[i % COLS.length]; c.beginPath(); c.ellipse(p.t * 2 + 1, p.r * 2 + 1, 9, 24, 0, 0, 7); c.stroke(); });
    if (cell) { c.strokeStyle = "#fff"; c.lineWidth = 3; c.beginPath(); c.moveTo(cell.t * 2 - 10, cell.r * 2); c.lineTo(cell.t * 2 + 10, cell.r * 2); c.moveTo(cell.t * 2, cell.r * 2 - 26); c.lineTo(cell.t * 2, cell.r * 2 + 26); c.stroke(); }
  }, [acc, maxVotes, peaks, pick, cell]);

  const real = REAL.filter((q) => peaks.some((p) => sameLine(p, q))).length;
  const onImage = (e) => { if (e.type === "pointermove" && !e.buttons) return; const [x, y] = window.pixelAt(e, W, H); setCell(null); setPick([edges.reduce((b, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(b[0] - x, b[1] - y) ? p : b))]); };
  const onTable = (e) => { if (e.type === "pointermove" && !e.buttons) return; const [t, r] = window.pixelAt(e, T_BINS, R_BINS); setCell({ t, r }); };
  const stage = (
    <window.PixelPanes panes={[
      { label: "IMAGE: CLICK A POINT TO SEE ITS CURVE", ref: srcRef, w: W, h: H, k: K, min: 260, on: { onPointerDown: onImage, onPointerMove: onImage } },
      { label: "VOTE TABLE: ANGLE →, DISTANCE ↓. CLICK TO SEE THE LINE", ref: accRef, w: 170, h: 170, k: 1, min: 260, stretch: [T_BINS * 2, R_BINS * 2], on: { onPointerDown: onTable, onPointerMove: onTable } },
    ]} />
  );

  const controls = (
    <ControlGroup>
      <Slider label="// VOTE THRESHOLD" min={10} max={130} step={1} value={threshold} onChange={setThreshold} tone="violet"
        help="Minimum number of edge points that must agree on a line before it counts. Lower it to find faint/short lines (and noise); raise it to keep only the strongest." />
      <Slider label="// NOISE POINTS" min={0} max={250} step={5} value={noise} onChange={setNoise} tone="blue"
        help="Random scattered edge pixels added on top of the real lines. They smear the accumulator with low background votes but rarely conspire into a false peak, which is exactly why Hough voting is robust." />
      <Toggle label="// OVERLAY DETECTED LINES" checked={overlay} onChange={setOverlay} tone="violet"
        help="Draw every accumulator peak back onto the image as a full line. Turn off to see the raw edge points alone." />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => { setPick(ON_LINE); setCell(null); }}>3 POINTS ON ONE LINE</DemoButton>
        <DemoButton onClick={() => { setPick(SCATTER); setCell(null); }}>3 OTHER POINTS</DemoButton>
      </div>
      <StatReadout label="LINES FOUND" value={peaks.length} accent="var(--violet-lt)" />
      <StatReadout label="REAL LINES FOUND" value={real + " of 4"} accent="#34d399" />
      <StatReadout label="FALSE LINES" value={peaks.length - peaks.filter((p) => REAL.some((q) => sameLine(p, q))).length} accent="#f87171" />
      <StatReadout label="PEAK VOTES" value={maxVotes} accent="var(--blue-lt)" />
      <Legend items={[
        { label: "edge point", color: "rgba(200,210,230,0.85)" },
        { label: "detected line", color: "#a855f7" },
        { label: "accumulator peak", color: "#fff" },
      ]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        How do you find a straight line in a cloud of edge points when you do not know
        where it is or how long it is? The Hough transform flips the problem around.
        Instead of searching the image, every edge point <b>votes</b> for all the lines
        that could pass through it. A line in (x, y) space is written as
        ρ = x·cosθ + y·sinθ, so a single point traces out a whole <i>sinusoid</i> in
        (ρ, θ) parameter space, one vote per possible angle.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Points that are collinear in the image vote for the <i>same</i> (ρ, θ) cell,
          so a real line shows up as a bright <b>peak</b> where many sinusoids cross.
        </DemoLI>
        <DemoLI>
          Because each point votes independently, scattered noise only spreads thin
          background votes that almost never pile up into a false peak. Crank the{" "}
          <b>noise</b> slider and watch the true peaks survive.
        </DemoLI>
        <DemoLI>
          Lower the <b>threshold</b> to pull in fainter lines.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Read the peaks back out and you have the lines.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The Hough transform is the classic next step after
        <a href={`${window.__DM_BASE || "../../"}visualize/edge-detection/`}> edge detection</a>:
        Canny gives you a sparse set of edge pixels, Hough turns them into actual
        geometric lines. It still ships in real systems: lane detection in driver assistance, document and form de-skewing, barcode and grid finding, detecting
        the horizon or runway edges. The same accumulator idea extends to circles
        (vote in (a, b, r) space) and arbitrary shapes (the generalized Hough
        transform).
      </DemoP>
      <DemoP>
        The deep idea is <b>voting in a parameter space</b> for robustness: let every
        local observation cast a weak vote, and trust the consensus instead of any one
        measurement. That's the same robustness principle behind
        <a href={`${window.__DM_BASE || "../../"}visualize/self-consistency/`}> self-consistency</a> in
        LLMs and RANSAC in geometry. Many noisy votes beat one fragile fit. Reading
        a peak out of the accumulator is itself a
        <a href={`${window.__DM_BASE || "../../"}visualize/nms/`}> non-maximum suppression</a> step,
        just like the one inside Canny and every object detector.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Hough Transform"
      subtitle="Every edge point votes for all lines that could pass through it. The real lines win the election."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: edge points. Right: a table of all possible lines, with the angle across and the distance from the corner down. Every point votes for all lines through it, which draws a curve. The white curves belong to the white points.",
  tries: [
    { ask: "Three points on one line are marked. Where do their curves meet?",
      set: {  }, do: ["3 POINTS ON ONE LINE"], after: 400, check: ["REAL LINES FOUND has 4"],
      see: "In a single spot, the green circle. It is the green line on the left.",
      why: "A place in the table is one line. If three curves pass through it, all three points lie on that line." },
    { ask: "Now three points that are not on one line.",
      set: {  }, do: ["3 OTHER POINTS"], after: 400, check: ["LINES FOUND = 4"],
      see: "The curves cross in pairs, but never all three in one place.",
      why: "Any two points share a line. Only a third vote says that it means something." },
    { ask: "Add 250 noise points. Do the real lines survive?",
      set: { "// NOISE POINTS": 250 }, do: [], after: 500, check: ["REAL LINES FOUND has 4", "FALSE LINES = 0"],
      see: "All four are still found, and there are no false ones.",
      why: "Random points spread their votes over the whole table. A real line collects more than 60 in one spot. It can also have gaps, because every point votes on its own." },
  ],
  math: [String.raw`\rho = x\cos\theta + y\sin\theta`, "A line as an angle and a distance. The form y = mx + b would fail for vertical lines, where m is infinite."],
  trap: "Cells of the wrong size. Too fine, and the votes of one line are spread over several cells. Too coarse, and different lines merge.",
  say: "The Hough transform turns finding a line into finding a peak in parameter space. It copes with gaps and noise and finds several lines at once. The cost grows quickly with the number of parameters: lines have two, circles three. With more than that I would use RANSAC.",
};

window.mountDemo(<HoughTransformDemo />);
