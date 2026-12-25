// demos/fourier.jsx — Fourier series as rotating epicycles synthesizing a wave.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, StatReadout, ControlGroup, Toggle, DemoButton, Legend, TextField,
} = window;

const W = 720, H = 430, N = 512, CX = 122, CY = 128, R = 62, WX = 268, WW = W - WX - 8;
const HEART = [[0, 0], [0.12, 0], [0.17, 0.16], [0.22, 0], [0.3, 0], [0.33, -0.18], [0.37, 1], [0.41, -0.42], [0.45, 0], [0.6, 0], [0.68, 0.3], [0.76, 0], [1, 0]];
const heart = (u) => { for (let i = 1; i < HEART.length; i++) if (u <= HEART[i][0]) { const [a, b] = [HEART[i - 1], HEART[i]]; return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); } return 0; };
const SHAPES = {
  square: { label: "Square", f: (u) => (u < 0.5 ? 1 : -1) },
  saw: { label: "Sawtooth", f: (u) => 2 * u - 1 },
  triangle: { label: "Triangle", f: (u) => (u < 0.25 ? 4 * u : u < 0.75 ? 2 - 4 * u : 4 * u - 4) },
  own: { label: "Your drawing", f: heart },
};
// One sine and one cosine per frequency, joined into a circle with a size and a starting angle.
function analyze(y) { const out = []; for (let k = 0; k <= 60; k++) { let a = 0, b = 0; for (let i = 0; i < N; i++) { const p = 2 * Math.PI * k * (i + 0.5) / N; a += y[i] * Math.cos(p); b += y[i] * Math.sin(p); } const s = (k ? 2 : 1) / N; out.push({ k, amp: Math.hypot(a, b) * s, phase: Math.atan2(a, b) }); } return out; }
const value = (T, n, u) => { let s = T[0].amp * Math.sin(T[0].phase); for (let k = 1; k <= n; k++) s += T[k].amp * Math.sin(2 * Math.PI * k * u + T[k].phase); return s; };

function FourierDemo() {
  const canvasRef = _useRef(null), time = _useRef(0), pen = _useRef(null);
  const [kind, setKind] = _useState("square");
  const [n, setN] = _useState(5);
  const [own, setOwn] = _useState(null);
  const [running, setRunning] = _useState(true);
  const [, setTick] = _useState(0);
  const y = _useMemo(() => (kind === "own" && own ? own : Array.from({ length: N }, (_, i) => SHAPES[kind].f((i + 0.5) / N))), [kind, own]), T = _useMemo(() => analyze(y), [y]), fit = _useMemo(() => Array.from({ length: N }, (_, i) => value(T, n, (i + 0.5) / N)), [T, n]);
  const off = Math.sqrt(fit.reduce((s, v, i) => s + (v - y[i]) ** 2, 0) / N), over = Math.max(0, Math.max(...fit) - Math.max(...y)), used = T.slice(1, n + 1).filter((t) => t.amp > 0.004).length;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const u = time.current % 1;
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const amp = 74, Y = (v) => CY - v * amp, X = (i) => WX + (i + 0.5) / N * WW; write("ONE CIRCLE PER SINE WAVE", 0, 11); write("GRAY: THE TARGET. VIOLET: THE SUM OF THE CIRCLES", WX, 11);
    let x = CX - 20, yy = CY - T[0].amp * Math.sin(T[0].phase) * amp; for (let k = 1; k <= n; k++) { const t = T[k]; if (t.amp < 0.002) continue; const r = t.amp * amp, p = 2 * Math.PI * k * u + t.phase, nx = x + r * Math.cos(p), ny = yy - r * Math.sin(p); ctx.strokeStyle = k === 1 ? "rgba(96,165,250,0.7)" : "rgba(96,165,250,0.32)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, yy, r, 0, 7); ctx.stroke(); ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(nx, ny); ctx.stroke(); x = nx; yy = ny; }
    ctx.fillStyle = "rgba(148,163,184,0.05)"; ctx.fillRect(WX, 22, WW, 212); ctx.strokeStyle = "rgba(148,163,184,0.3)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(WX, CY); ctx.lineTo(WX + WW, CY); ctx.stroke();
    ctx.strokeStyle = "rgba(203,213,225,0.55)"; ctx.lineWidth = 3; ctx.beginPath(); y.forEach((v, i) => ctx.lineTo(X(i), Y(v))); ctx.stroke(); ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2.2; ctx.beginPath(); fit.forEach((v, i) => ctx.lineTo(X(i), Y(v))); ctx.stroke();
    const px = WX + u * WW; ctx.strokeStyle = "rgba(251,191,36,0.6)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(px, yy); ctx.stroke(); ctx.setLineDash([]); for (const q of [x, px]) { ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(q, yy, 5, 0, 7); ctx.fill(); } if (kind === "own") write("draw your own curve here with the mouse or a finger", WX + WW / 2, 228, "#fbbf24", undefined, "center");
    // the recipe
    const top = Math.max(0.05, ...T.slice(1).map((t) => t.amp)), a = window.drawAxes(ctx, [36, 278, W - 8, H - 26], { x: [0.5, 40.5], y: [0, top], xTicks: [1, 5, 10, 15, 20, 25, 30, 35, 40], yTicks: window.niceTicks(0, top, 3), yFmt: (v) => +v.toFixed(2), xLabel: "times per period" }); write("HOW MUCH OF EACH FREQUENCY THE TARGET CONTAINS", 0, 264); const bw = (W - 44) / 40; for (let k = 1; k <= 40; k++) { ctx.fillStyle = k <= n ? "#c084fc" : "rgba(148,163,184,0.35)"; const q = a.sy(T[k].amp); ctx.fillRect(a.sx(k) - bw * 0.36, q, bw * 0.72, H - 26 - q); }
  });
  _useEffect(() => {
    if (!running) return;
    let raf, before = null;
    const loop = (t) => { if (before !== null) time.current += Math.min(100, t - before) / 5000; before = t; setTick((v) => v + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running]);
  const draw = (e) => { if (kind !== "own" || !pen.current) return; const [x, q] = window.pixelAt(e, W, H); if (x < WX - 10) return; const i = Math.max(0, Math.min(N - 1, Math.floor((x - WX) / WW * N))), v = Math.max(-1.35, Math.min(1.35, (CY - q) / 74)), z = (own || y).slice(), p = pen.current.i === undefined ? { i, v } : pen.current, lo = Math.min(i, p.i), hi = Math.max(i, p.i); for (let j = lo; j <= hi; j++) z[j] = hi === lo ? v : p.v + (v - p.v) * (j - p.i) / (i - p.i); pen.current = { i, v }; setOwn(z); };

  const stage = <canvas ref={canvasRef} onPointerDown={(e) => { if (kind === "own") { pen.current = {}; e.currentTarget.setPointerCapture(e.pointerId); draw(e); } }} onPointerMove={draw} onPointerUp={() => { pen.current = null; }} onPointerCancel={() => { pen.current = null; }} style={{ maxWidth: "100%", borderRadius: 4, cursor: kind === "own" ? "crosshair" : "default", touchAction: kind === "own" ? "none" : "auto" }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// TARGET CURVE" value={kind} onChange={setKind} options={Object.entries(SHAPES).map(([value, o]) => ({ value, label: o.label }))} help="Your drawing starts with a heartbeat. Draw over it to make your own curve." />
      <Slider label="// HIGHEST FREQUENCY" min={1} max={40} step={1} value={n} onChange={setN} tone="violet" help="All sine waves up to this many repeats per period are added." />
      <DemoButton onClick={() => setRunning((r) => !r)} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="CIRCLES IN USE" value={used} accent="#60a5fa" />
        <StatReadout label="AVERAGE ERROR" value={off.toFixed(3)} accent="#c084fc" />
        <StatReadout label="OVERSHOOT AT THE TOP" value={over.toFixed(2)} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#cbd5e1", label: "target" }, { color: "#c084fc", label: "sum of the sine waves" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Every curve that repeats can be built from <b>sine waves</b>. A sine wave is what you
        see when a point runs around a circle and you watch only its height. So each wave is
        a circle, and the circles are stacked on top of each other.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Slow, large circles give the <b>rough shape</b>. Fast, small ones add the details.
        </DemoLI>
        <DemoLI>
          Smooth curves need only a few waves. <b>Jumps and corners</b> need many.
        </DemoLI>
        <DemoLI>
          The bars below are the recipe. They say how much of each wave the curve contains.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Next to a jump the sum always goes too far, by about 9% of the jump. More waves make
        this spike narrower, but <b>not lower</b>. This is the Gibbs effect, and you can see
        it as ripples next to edges in strongly compressed pictures.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The Fourier transform is the backbone of signal processing. Audio codecs like MP3,
        JPEG image compression, the spectrograms that feed speech-recognition models, and
        the convolution theorem that makes filtering fast all rest on the same move you're
        watching: decompose a signal into a sum of frequencies, then keep, drop, or modify
        them.
      </DemoP>
      <DemoP>
        Frequency-domain thinking is very much alive in modern deep learning. The
        sinusoidal <i>positional encodings</i> in transformers are literally Fourier
        features; "Fourier feature" mappings help networks learn high-frequency detail
        (e.g. in NeRF and implicit image models); and FFT-based layers accelerate
        long-convolution sequence models. Even the <b>Gibbs overshoot</b> at each jump is a useful caution. Finite models approximate sharp discontinuities imperfectly.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Fourier Series"
      subtitle="Any repeating curve is a sum of simple waves"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      repoHref="https://github.com/derrickmo" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each circle is one sine wave. The size is its strength, the speed its frequency.","The yellow point at the end of the circles draws the violet curve.","The bars show how much of each frequency the target contains."],
  tries: [
    { ask: "Can round waves make a square?",
      set: { "// TARGET CURVE": "Square", "// HIGHEST FREQUENCY": 5 }, do: [], after: 700, check: ["CIRCLES IN USE = 3", "AVERAGE ERROR > 0.15"],
      see: "Three circles already give the rough shape. The edges are not steep, and the top is wavy.",
      why: "A square needs only the odd frequencies 1, 3, 5 and so on. Their strength falls slowly, as 1, 1/3, 1/5." },
    { ask: "Do more waves remove the spike?",
      set: { "// TARGET CURVE": "Square", "// HIGHEST FREQUENCY": 40 }, do: [], after: 700, check: ["AVERAGE ERROR < 0.13", "OVERSHOOT AT THE TOP > 0.15"],
      see: "The curve is much closer to the square, but the overshoot next to the jump is as high as before.",
      why: "The spike gets narrower, not lower. Every finite sum of smooth waves goes about 9% of the jump too far. The jump from −1 to 1 has the size 2." },
    { ask: "Why is a triangle so much easier?",
      set: { "// TARGET CURVE": "Triangle", "// HIGHEST FREQUENCY": 5 }, do: [], after: 700, check: ["AVERAGE ERROR < 0.03"],
      see: "The same three circles are now almost perfect.",
      why: "A triangle has corners but no jumps. Its waves fall off as 1, 1/9, 1/25. The smoother a curve, the fewer waves it needs." },
  ],
  math: [String.raw`f(t) = a_0 + \sum_{k=1}^{\infty} A_k \sin(2\pi k t + \varphi_k)`, "A is the strength and φ the starting angle of the wave that repeats k times per period."],
  trap: "Thinking the bars contain everything. They show only the strength. Without the starting angles φ the curve cannot be rebuilt.",
  say: "The FFT computes this in O(n log n). JPEG and MP3 store few of these coefficients. A convolution in time is a simple product in frequency.",
};

window.mountDemo(<FourierDemo />);
