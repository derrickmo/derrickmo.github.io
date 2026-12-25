// demos/pitch-detection.jsx — fundamental-frequency estimation by autocorrelation.
//
// A pitched sound repeats every 1/f0 seconds, so its autocorrelation r(τ) peaks
// when you shift it by exactly one period. Find the first strong peak in the lag
// search band and the pitch is f0 = sample_rate / peak_lag. This is the core of
// classic pitch trackers (and the basis of YIN, which uses a difference function
// instead). Everything here is real: the signal is a harmonic tone (+ optional
// noise), the autocorrelation and the peak pick (with parabolic interpolation)
// are computed exactly, and the result is compared to the true pitch in cents.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, ControlGroup, useIsMobile, SegmentedControl, Toggle, DemoButton, Legend, TextField,
} = window;

const W = 720, H = 440, SR = 8000, N = 1024, LOW = 70, HIGH = 700, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", VIOLET = "#c084fc";
const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], note = (f) => { const m = Math.round(69 + 12 * Math.log2(f / 440)); return NOTES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); };
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const sound = (f, over, base, noise, r, n = N) => { const x = new Float64Array(n); for (let h = base ? 1 : 2; h <= over && h * f < SR / 2; h++) for (let i = 0; i < n; i++) x[i] += Math.sin(2 * Math.PI * h * f * i / SR + h) / h ** 0.8; const e = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / n) || 1; for (let i = 0; i < n; i++) x[i] = x[i] / e + noise * gauss(r); return x; };
const power = (x) => window.powerSpectrum(x.map((v, i) => v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N))), 4096);
const A = Math.floor(SR / HIGH), B = Math.ceil(SR / LOW), top = (a, i) => { const l = a[i - 1] ?? a[i], r = a[i + 1] ?? a[i], d = l - 2 * a[i] + r; return i + (d ? 0.5 * (l - r) / d : 0); };
// How similar is the sound to itself, moved by k samples? 1 means identical.
const similar = (x) => Array.from({ length: B + 2 }, (_, k) => { let s = 0, a = 0, b = 0; for (let i = 0; i + B + 2 < N; i++) { s += x[i] * x[i + k]; a += x[i] * x[i]; b += x[i + k] * x[i + k]; } return s / Math.sqrt(a * b); });
function detect(x) { const P = power(x), R = similar(x); let p = 0; for (let k = Math.ceil(50 / SR * 4096); k < P.length; k++) if (P[k] > (P[p] || 0)) p = k; let h = A; for (let k = A; k <= B; k++) if (R[k] > R[h]) h = k; let f = h; for (let k = A + 1; k <= B; k++) if (R[k] > 0.85 * R[h] && R[k] >= R[k - 1] && R[k] >= R[k + 1]) { f = k; break; } return { P, R, found: { loud: { f: top(P, p) * SR / 4096 }, high: { f: SR / top(R, h), k: h }, first: { f: SR / top(R, f), k: f } } }; }
const METHODS = { loud: { label: "Loudest frequency", color: BLUE }, high: { label: "Most similar shift", color: AMBER }, first: { label: "First very similar shift", color: GREEN } };

function PitchDetectionDemo() {
  const canvasRef = _useRef(null);
  const [f0, setF0] = _useState(200);
  const [over, setOver] = _useState(6);
  const [base, setBase] = _useState(true);
  const [noise, setNoise] = _useState(0.1);
  const [how, setHow] = _useState("first");
  const [shift, setShift] = _useState(25);
  const x = _useMemo(() => sound(f0, over, base, noise, window.repeatableRandom(5)), [f0, over, base, noise]), d = _useMemo(() => detect(x), [x]), got = d.found[how].f, cents = 1200 * Math.log2(got / f0), ok = Math.abs(cents) < 50;
  const test = _useMemo(() => { const r = window.repeatableRandom(8), n = { loud: 0, high: 0, first: 0 }; for (let i = 0; i < 40; i++) { const f = 90 * 2 ** (i / 40 * 2.4), g = detect(sound(f, over, base, noise, r)).found; for (const k in n) if (Math.abs(1200 * Math.log2(g[k].f / f)) < 50) n[k]++; } return n; }, [over, base, noise]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, a, b, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, a, b); };
    write(`BLUE: THE SOUND. VIOLET: THE SAME, MOVED BY ${shift} SAMPLES`, 0, 11); const n = 240, m = Math.max(...x.map(Math.abs)); [[0, BLUE, 1.8], [shift, VIOLET, 1.8]].forEach(([s, c, w]) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.globalAlpha = s ? 0.85 : 1; ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(6 + i / (n - 1) * (W - 12), 68 - 48 * x[i + s] / m); ctx.stroke(); }); ctx.globalAlpha = 1; write("30 ms", W - 6, 128, undefined, undefined, "right"); write(`similarity of the two: ${d.R[shift].toFixed(2).replace("-", "−")}`, 0, 130, "#e2e8f0", "600 11px JetBrains Mono, monospace");
    write("SIMILARITY FOR EVERY SHIFT. CLICK TO MOVE THE COPY", 0, 158); const a = window.drawAxes(ctx, [34, 170, 440, 298], { x: [0, B], y: [-1, 1], xTicks: [0, 25, 50, 75, 100], yTicks: [-1, 0, 1], xLabel: "shift in samples" }); ctx.fillStyle = "rgba(148,163,184,0.07)"; ctx.fillRect(a.sx(A), 170, a.sx(B) - a.sx(A), 128); ctx.strokeStyle = VIOLET; ctx.lineWidth = 2.2; ctx.beginPath(); for (let k = 0; k <= B; k++) ctx.lineTo(a.sx(k), a.sy(d.R[k])); ctx.stroke(); ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.sx(shift), 170); ctx.lineTo(a.sx(shift), 298); ctx.stroke(); [["high", AMBER], ["first", GREEN]].forEach(([k, c], i) => { const q = d.found[k].k; ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(a.sx(q), a.sy(d.R[q]), 6 + 4 * (1 - i), 0, 7); ctx.stroke(); });
    write("HOW LOUD EACH FREQUENCY IS", 0, 336); const b = window.drawAxes(ctx, [34, 346, 440, H - 26], { x: [0, 2000], y: [0, 1], xTicks: [0, 500, 1000, 1500, 2000], yTicks: [], xLabel: "Hz" }), pm = Math.max(...d.P); ctx.strokeStyle = BLUE; ctx.lineWidth = 1.8; ctx.beginPath(); for (let k = 0; k <= 1024; k++) ctx.lineTo(b.sx(k * SR / 4096), b.sy(Math.sqrt(d.P[k] / pm))); ctx.stroke(); ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(b.sx(f0), 346); ctx.lineTo(b.sx(f0), H - 26); ctx.stroke(); ctx.setLineDash([]); write("dashed: the true pitch", 436, 356, undefined, undefined, "right");
    const x0 = 474; write(`THE PITCH IS ${f0} HZ. EACH METHOD SAYS`, x0, 158); Object.entries(METHODS).forEach(([k, o], i) => { const g = d.found[k].f, y = 180 + i * 40, good = Math.abs(1200 * Math.log2(g / f0)) < 50; write(o.label, x0, y, k === how ? "#fff" : "#94a3b8", "11px JetBrains Mono, monospace"); write(g.toFixed(0) + " Hz", x0, y + 17, good ? GREEN : RED, "600 14px JetBrains Mono, monospace"); write(good ? note(g) : Math.abs(g / f0 - 0.5) < 0.03 ? "an octave too low" : Math.abs(g / f0 - 2) < 0.06 ? "an octave too high" : "wrong", x0 + 72, y + 16, good ? GREEN : RED, "10px JetBrains Mono, monospace"); });
    write("RIGHT, FOR 40 DIFFERENT TONES", x0, 336); Object.entries(METHODS).forEach(([k, o], i) => { const y = 348 + i * 26; ctx.fillStyle = "rgba(148,163,184,0.08)"; ctx.fillRect(x0, y, 190, 17); ctx.fillStyle = o.color; ctx.globalAlpha = k === how ? 1 : 0.55; ctx.fillRect(x0, y, 190 * test[k] / 40, 17); ctx.globalAlpha = 1; write(test[k] + " of 40", W, y + 13, "#e2e8f0", "600 10px JetBrains Mono, monospace", "right"); });
  });
  const click = (e) => { const [px, py] = window.pixelAt(e, W, H); if (py > 150 && py < 312 && px < 450) setShift(Math.max(0, Math.min(B, Math.round((px - 34) / 406 * B)))); };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "crosshair" }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// TRUE PITCH" min={80} max={500} step={5} value={f0} onChange={setF0} suffix=" Hz" />
      <DemoButton onClick={() => window.playSound(sound(f0, over, base, noise, window.repeatableRandom(5), 6400), SR)} primary>LISTEN</DemoButton>
      <Slider label="// MOVE THE COPY BY" min={0} max={B} step={1} value={shift} onChange={setShift} suffix=" samples" tone="violet" />
      <SegmentedControl label="// METHOD" value={how} onChange={setHow} options={Object.entries(METHODS).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// OVERTONES" min={2} max={12} step={1} value={over} onChange={setOver} />
      <Toggle label="// WITH THE LOWEST TONE" value={base} onChange={setBase} help="A telephone cuts off the lowest tone of most voices. We still hear the right pitch." />
      <Slider label="// NOISE" min={0} max={1.5} step={0.05} value={noise} onChange={setNoise} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="FOUND" value={got.toFixed(0) + " Hz"} accent={ok ? GREEN : RED} />
        <StatReadout label="NOTE" value={note(got)} accent={ok ? GREEN : RED} />
        <StatReadout label="RIGHT, OF 40 TONES" value={test[how]} accent={METHODS[how].color} />
        <StatReadout label="SIMILARITY NOW" value={d.R[shift].toFixed(2).replace("-", "−")} accent={VIOLET} />
      </div>
      <Legend items={Object.values(METHODS).map((o) => ({ color: o.color, label: o.label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A tone with a pitch <b>repeats</b>. Move a copy of the sound until it fits the original
        again. The shift is the length of one period, and the pitch is the sampling rate divided
        by it: 8000 / 40 = 200 Hz.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The loudest frequency is often <b>not</b> the pitch. If the lowest tone is missing, only
          overtones are left, but the period stays the same.
        </DemoLI>
        <DemoLI>
          The copy also fits after <b>two</b> periods, just as well. With a little noise, the
          double shift may win by chance. The result is an octave too low.
        </DemoLI>
        <DemoLI>
          So take the <b>first</b> shift that fits almost as well as the best one.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The idea is called autocorrelation. Well-known methods such as YIN refine it, mainly to
        avoid octave errors. Modern systems train a network, but they still fight the same
        mistake.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Autocorrelation pitch detection underlies music tuners, voice analysis, and
        the f0 tracking in speech synthesis and singing-voice tools; YIN and pYIN are
        the production-grade descendants. It's the time-domain twin of reading the
        fundamental off a <a href={`${window.__DM_BASE || "../../"}visualize/fourier/`} style={{ color: "#a855f7" }}>Fourier spectrum</a>, and indeed autocorrelation is the inverse transform of the
        power spectrum (the Wiener–Khinchin theorem), so the two views are the same
        information seen differently.
      </DemoP>
      <DemoP>
        Autocorrelation is a general tool well beyond audio: it exposes seasonality
        and periodicity in any time series (the ACF behind ARIMA in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/forecasting/`} style={{ color: "#a855f7" }}>forecasting</a>),
        and the "compare a signal to a shifted copy of itself" move is exactly the
        matched-filter / similarity idea. Separating the periodic excitation (pitch)
        from the spectral envelope (timbre) is also the same split that{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/mfcc/`} style={{ color: "#a855f7" }}>MFCCs</a>{" "}
        exploit.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Pitch Detection (Autocorrelation)"
      subtitle="Move a copy of a sound until it fits the original again. The shift tells the pitch."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the sound and a moved copy. Middle: how similar they are for every shift. Bottom: the loudness of each frequency. The rings mark the answer of two methods. Click in the middle chart to move the copy.",
  tries: [
    { ask: "At which shift does the copy fit?",
      set: { "// TRUE PITCH": 200, "// MOVE THE COPY BY": 40 }, do: [], after: 700, check: ["SIMILARITY NOW > 0.9"],
      see: "At 40 samples both curves lie on top of each other. 8000 / 40 = 200 Hz.",
      why: "The sound repeats 200 times per second. With 8000 samples per second, one period is 40 samples long." },
    { ask: "Is the loudest frequency the pitch?",
      set: { "// TRUE PITCH": 200, "// WITH THE LOWEST TONE": false, "// METHOD": "Loudest frequency" }, do: [], after: 700, check: ["FOUND = 400 Hz", "RIGHT, OF 40 TONES < 5"],
      see: "No. It says 400 Hz and is wrong for all 40 tones. Press LISTEN: the pitch does not change, only the color of the sound.",
      why: "400, 600 and 800 Hz together still repeat 200 times per second. The ear hears the repetition." },
    { ask: "Why is the best fit sometimes wrong?",
      set: { "// TRUE PITCH": 200, "// NOISE": 0.6, "// METHOD": "Most similar shift" }, do: [], after: 700, check: ["FOUND = 100 Hz", "RIGHT, OF 40 TONES < 30"],
      see: "It says 100 Hz, one octave too low.",
      why: "After two periods the copy fits just as well as after one. The noise decides which of them wins. Taking the first good fit solves it." },
  ],
  math: [String.raw`r(k) = \frac{\sum_i x_i\, x_{i+k}}{\sqrt{\sum_i x_i^2 \,\sum_i x_{i+k}^2}}, \qquad f_0 = \frac{\text{sampling rate}}{k^\ast}`, "r(k) is the similarity between the sound and its copy moved by k samples. k* is the first shift at which r is almost as high as its best value."],
  trap: "Trusting every answer. Whispering, consonants and pauses have no pitch at all. If the best similarity is low, say that there is none.",
  say: "Autocorrelation finds the period instead of the strongest frequency, so it works with a missing fundamental. The main failure is the octave error. YIN reduces it with a normalized difference function and an absolute threshold. For noisy speech I would use a trained model such as CREPE and smooth the track over time.",
};

window.mountDemo(<PitchDetectionDemo />);
