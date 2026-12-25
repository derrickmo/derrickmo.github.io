// demos/spectrogram.jsx — the Short-Time Fourier Transform as a spectrogram.
//
// A single Fourier transform tells you which frequencies are in a signal but not
// WHEN. The STFT slides a window along the signal and FFTs each chunk, producing
// a time-frequency image — the spectrogram. The window length is a hard tradeoff:
// short windows localize events in time but smear frequency; long windows resolve
// frequency sharply but blur time (the uncertainty principle for signals).
// Everything here is a real Hann-windowed radix-2 FFT computed in JS.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, StatReadout, ControlGroup, useIsMobile, Toggle, DemoButton, Legend, TextField,
} = window;

const W = 720, H = 440, SR = 8000, N = 8000, COLS = 200, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa";
const SIZES = [64, 128, 256, 512, 1024], TUNE = [262, 330, 392, 523, 392, 330];
const SOUNDS = {
  duel: { label: "Two tones, two clicks", top: 1000, f: (t, i) => 0.5 * Math.sin(2 * Math.PI * 400 * t) + 0.5 * Math.sin(2 * Math.PI * 440 * t) + (i === 5200 || i === 5360 ? 14 : 0) },
  rise: { label: "Rising tone", top: 4000, f: (t) => Math.sin(2 * Math.PI * (200 * t + 1600 * t * t)) },
  tune: { label: "A short tune", top: 1000, f: (t) => { const k = Math.min(5, Math.floor(t * 6)), u = t * 6 - k; return Math.sin(2 * Math.PI * TUNE[k] * t) * Math.min(1, u * 12) * Math.exp(-1.5 * u); } },
  voice: { label: "Like a voice", top: 4000, f: (t) => { const p = 2 * Math.PI * (170 * t + 1.3 * Math.sin(2 * Math.PI * 5 * t)); let s = 0; for (let h = 1; h <= 18; h++) { const f = 170 * h; s += Math.sin(h * p) * (Math.exp(-(((f - 600 - 500 * t) / 220) ** 2)) + 0.6 * Math.exp(-(((f - 2100 + 700 * t) / 300) ** 2)) + 0.03); } return s; } },
};
// Cut out a piece around sample m, fade its edges, fill up with zeros to 1024 and transform it.
function slice(x, m, size, soft) { const b = new Float64Array(1024); let s = 0; for (let i = 0; i < size; i++) { const w = soft ? 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / size) : 1; s += w * w; b[i] = w * (x[m - size / 2 + i] || 0); } return window.powerSpectrum(b).map((v) => v / s); }

function SpectrogramDemo() {
  const canvasRef = _useRef(null);
  const [name, setName] = _useState("duel");
  const [size, setSize] = _useState(256);
  const [soft, setSoft] = _useState(true);
  const [at, setAt] = _useState(0.25);
  const snd = SOUNDS[name], x = _useMemo(() => Float64Array.from({ length: N }, (_, i) => snd.f(i / SR, i)), [name]), S = _useMemo(() => Array.from({ length: COLS }, (_, c) => slice(x, Math.round((c + 0.5) / COLS * N), size, soft)), [x, size, soft]), cut = _useMemo(() => slice(x, Math.round(at * N), size, soft), [x, size, soft, at]), max = _useMemo(() => Math.max(...S.flatMap((c) => c)), [S]);
  const bin = (f) => Math.round(f / SR * 1024), db = (v) => Math.max(0, 1 + Math.log10(v / max + 1e-12) / 5), split = _useMemo(() => { const c = slice(x, 2000, size, soft), v = (f) => c[bin(f)], e = (m) => { const q = slice(x, m, size, soft); let s = 0; for (let k = bin(650); k < bin(1000); k++) s += q[k]; return s; }; return { tones: v(420) < 0.5 * Math.min(v(400), v(440)), clicks: e(5280) < 0.5 * Math.min(e(5200), e(5360)) }; }, [x, size, soft]);

  const x0 = 44, y0 = 92, w = 470, h = 316;
  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, a, b, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, a, b); };
    write("THE SOUND, ONE SECOND. YELLOW: THE WINDOW. CLICK TO MOVE IT", 0, 11); const m = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0), my = Math.min(m, 2.5); ctx.strokeStyle = BLUE; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < N; i += 3) ctx.lineTo(x0 + i / N * w, 46 - 26 * Math.max(-1, Math.min(1, x[i] / my))); ctx.stroke(); if (name === "duel") for (const k of [5200, 5360]) { ctx.beginPath(); ctx.moveTo(x0 + k / N * w, 46); ctx.lineTo(x0 + k / N * w, 20); ctx.stroke(); } const ww = size / N * w; ctx.fillStyle = "rgba(251,191,36,0.35)"; ctx.fillRect(x0 + at * w - ww / 2, 18, ww, 56); ctx.strokeStyle = AMBER; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + at * w - ww / 2, 18, ww, 56);
    write("WHICH FREQUENCIES SOUND AT WHICH TIME", 0, 86); const cw = w / COLS; S.forEach((c, i) => { const rows = 158; for (let r = 0; r < rows; r++) { const v = db(c[Math.min(511, Math.round((r + 0.5) / rows * snd.top / SR * 1024))]); if (v <= 0.02) continue; ctx.fillStyle = v < 0.5 ? `rgb(${20 + 150 * v},${20 + 60 * v},${60 + 200 * v})` : `rgb(${95 + 300 * (v - 0.5)},${50 + 290 * (v - 0.5)},${160 - 180 * (v - 0.5)})`; ctx.fillRect(x0 + i * cw, y0 + h - (r + 1) * 2, cw + 0.4, 2.3); } }); ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, w, h); for (let k = 0; k <= 4; k++) write((snd.top * k / 4) + (k === 4 ? " Hz" : ""), x0 - 4, y0 + h - h * k / 4 + (k === 4 ? 9 : 3), undefined, undefined, "right"); [0, 0.25, 0.5, 0.75, 1].forEach((t) => write(t + " s", x0 + t * w, y0 + h + 14, undefined, undefined, t === 1 ? "right" : "center")); ctx.strokeStyle = AMBER; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x0 + at * w, y0); ctx.lineTo(x0 + at * w, y0 + h); ctx.stroke(); ctx.setLineDash([]);
    const bx = 540, bw = W - bx - 6; write("AT THE YELLOW LINE", bx, 86); ctx.fillStyle = "rgba(148,163,184,0.06)"; ctx.fillRect(bx, y0, bw, h); ctx.fillStyle = "rgba(251,191,36,0.25)"; ctx.strokeStyle = AMBER; ctx.lineWidth = 1.8; const mc = Math.max(...cut.slice(0, bin(snd.top))); ctx.beginPath(); ctx.moveTo(bx, y0 + h); for (let k = 0; k <= bin(snd.top) && k < 512; k++) ctx.lineTo(bx + bw * Math.sqrt(cut[k] / mc) * 0.96, y0 + h - h * k * SR / 1024 / snd.top); ctx.lineTo(bx, y0); ctx.fill(); ctx.stroke(); write("right: louder", W - 8, y0 + h + 14, undefined, undefined, "right");
  });
  const click = (e) => { const [px] = window.pixelAt(e, W, H); if (px < 530) setAt(Math.max(0, Math.min(1, Math.round((px - x0) / w * 200) / 200))); };

  const duel = name === "duel", stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "crosshair" }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// SOUND" value={name} onChange={setName} options={Object.entries(SOUNDS).map(([value, o]) => ({ value, label: o.label }))} />
      <DemoButton onClick={() => window.playSound(x, SR)} primary>LISTEN</DemoButton>
      <SegmentedControl label="// LENGTH OF THE WINDOW" value={String(size)} onChange={(v) => setSize(+v)} options={SIZES.map((v) => ({ value: String(v), label: v / 8 + " ms" }))} />
      <Toggle label="// FADE THE EDGES OF THE WINDOW" value={soft} onChange={setSoft} tone="violet" help="Without fading, each piece starts and ends with a jump, and a jump contains all frequencies." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="BLUR IN TIME" value={size / 8 + " ms"} accent={size > 256 ? RED : GREEN} />
        <StatReadout label="BLUR IN FREQUENCY" value={Math.round((soft ? 2 : 1) * SR / size) + " Hz"} accent={size < 256 ? RED : GREEN} />
        <StatReadout label="TWO TONES VISIBLE" value={duel ? (split.tones ? "yes" : "no, only one") : "—"} accent={split.tones ? GREEN : RED} />
        <StatReadout label="TWO CLICKS VISIBLE" value={duel ? (split.clicks ? "yes" : "no, only one") : "—"} accent={split.clicks ? GREEN : RED} />
      </div>
      <Legend items={[{ color: BLUE, label: "sound" }, { color: AMBER, label: "window, and its frequencies" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The Fourier transform tells which tones are in a sound, but not <b>when</b>. The trick:
        cut the sound into short pieces and transform each one. Side by side they form a
        picture, the <b>spectrogram</b>. It is the usual input for speech models.
      </DemoP>
      <DemoUL>
        <DemoLI>
          A <b>short</b> window shows exactly when something happens, but close tones melt into
          one.
        </DemoLI>
        <DemoLI>
          A <b>long</b> window separates close tones, but clicks are smeared over its whole
          length.
        </DemoLI>
        <DemoLI>
          There is no window that can do <b>both</b>. This is not a weakness of the method. To
          tell two tones apart, one simply has to listen for a while.
        </DemoLI>
      </DemoUL>
      <DemoP>
        For speech, about 25 ms is usual: long enough for the pitch, short enough for single
        sounds. The windows overlap, so that nothing gets lost at the faded edges.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The spectrogram is the workhorse representation of audio and speech. It is
        the input to most speech recognizers and audio classifiers, usually after the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/mfcc/`} style={{ color: "#a855f7" }}>mel and MFCC</a>{" "}
        stage, and it is literally how a neural audio model sees sound. It builds
        directly on the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/fourier/`} style={{ color: "#a855f7" }}>Fourier transform</a>,
        since the STFT is just the DFT applied to windowed slices.
      </DemoP>
      <DemoP>The same time-frequency tradeoff drives the rest of the field:</DemoP>
      <DemoUL>
        <DemoLI>
          Wavelets vary the window length with frequency, to escape the fixed
          compromise.
        </DemoLI>
        <DemoLI>
          The Heisenberg-style limit here is the exact analogue of position and
          momentum uncertainty in physics.
        </DemoLI>
        <DemoLI>
          Treating a spectrogram as an image is what lets a{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/convolution/`} style={{ color: "#a855f7" }}>CNN</a>{" "}
          do audio, the bridge from signals to deep learning.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Spectrogram (STFT)"
      subtitle="Turn a sound into a picture, and see why time and frequency cannot both be sharp."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Time runs to the right, frequency upward, and bright means loud. The yellow window on top is the piece that is transformed at once. On the right you see its frequencies. Click to move it. This sound has two close tones and, at 0.65 seconds, two quick clicks.",
  tries: [
    { ask: "Can you separate the two clicks?",
      set: { "// SOUND": "Two tones, two clicks", "// LENGTH OF THE WINDOW": "8 ms" }, do: [], after: 800, check: ["TWO CLICKS VISIBLE = yes", "TWO TONES VISIBLE has no"],
      see: "Yes, two thin lines. But the two tones have become one wide band.",
      why: "In 8 ms, a tone of 400 Hz swings only three times. That is too short to tell it from one of 440 Hz." },
    { ask: "And the two tones?",
      set: { "// SOUND": "Two tones, two clicks", "// LENGTH OF THE WINDOW": "128 ms" }, do: [], after: 800, check: ["TWO TONES VISIBLE = yes", "TWO CLICKS VISIBLE has no"],
      see: "Two sharp lines. Now the clicks have melted into one wide block.",
      why: "Every window that touches a click shows it. The longer the window, the more of them do." },
    { ask: "Why are the edges of the window faded?",
      set: { "// SOUND": "Rising tone", "// FADE THE EDGES OF THE WINDOW": false }, do: [], after: 800, check: ["BLUR IN FREQUENCY < 40"],
      see: "Switch it on and off. Without fading, a veil covers the whole picture.",
      why: "A piece that is cut off sharply starts and ends with a jump. To build a jump, all frequencies are needed." },
  ],
  math: [String.raw`S(t, f) = \left| \sum_n x_n\, w_{n-t}\, e^{-2\pi i f n} \right|^2, \qquad \Delta t \cdot \Delta f \ge \frac{1}{4\pi}`, "x is the sound and w the window around time t. The second formula is the limit: the blur in time times the blur in frequency cannot get smaller than a fixed number."],
  trap: "Comparing spectrograms with different settings. The same sound looks different with another window or another brightness scale. A trained model needs exactly the settings from its training.",
  say: "A spectrogram is the squared magnitude of the short-time Fourier transform. The window length trades time resolution for frequency resolution. For speech I use windows of about 25 ms with a step of 10 ms, a Hann window against leakage, and usually a mel scale with a logarithm on top.",
};

window.mountDemo(<SpectrogramDemo />);
