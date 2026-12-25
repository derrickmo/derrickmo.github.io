// demos/mfcc.jsx — Mel-Frequency Cepstral Coefficients, the classic speech feature.
//
// The MFCC pipeline, run for real on a synthesized voiced frame:
//   1. power spectrum  (|FFT|² of a windowed frame)
//   2. mel filterbank  (triangular filters spaced on the perceptual mel scale)
//   3. log             (compress dynamic range, like loudness perception)
//   4. DCT             (decorrelate -> a few cepstral coefficients that capture
//                       the spectral ENVELOPE, i.e. the vocal-tract shape)
// The first dozen MFCCs summarize "which vowel/phoneme is this" while discarding
// pitch and fine detail — which is exactly why they dominated speech recognition
// for decades. The synthetic vowels are formant-shaped harmonic combs; the
// filterbank, log, and DCT are computed exactly.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, StatReadout, ControlGroup, useIsMobile, Toggle, DemoButton, Legend, TextField,
} = window;

const W = 720, H = 440, SR = 8000, LEN = 512, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", VIOLET = "#c084fc";
const VOWELS = { ah: { label: "ah", F: [730, 1090, 2440] }, eh: { label: "eh", F: [530, 1840, 2480] }, ee: { label: "ee", F: [270, 2290, 3010] }, oh: { label: "oh", F: [570, 840, 2410] }, oo: { label: "oo", F: [300, 870, 2240] } }, KEYS = Object.keys(VOWELS);
// A voice: a buzz with many overtones, shaped by the mouth. Each vowel has three strong regions, the formants.
const shape = (v, f) => VOWELS[v].F.reduce((s, c, i) => s + [1, 0.6, 0.3][i] / (1 + ((f - c) / (60 + 25 * i)) ** 2), 0.004) / (1 + f / 700);
const voice = (v, f0, n) => { const x = new Float64Array(n); for (let h = 1; h * f0 < SR / 2; h++) { const a = shape(v, h * f0), w = 2 * Math.PI * h * f0 / SR; for (let i = 0; i < n; i++) x[i] += a * Math.sin(w * i + h * h); } return x; };
const mel = (f) => 2595 * Math.log10(1 + f / 700), unmel = (m) => 700 * (10 ** (m / 2595) - 1);
const edges = (n) => Array.from({ length: n + 2 }, (_, i) => unmel(mel(80) + i / (n + 1) * (mel(SR / 2) - mel(80))));
// The whole chain: spectrum, bands like the ear, logarithm, and a cosine transform that sorts by smoothness.
function features(v, f0, n) { const x = voice(v, f0, LEN), P = window.powerSpectrum(x.map((s, i) => s * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (LEN - 1))))), E = edges(n), bands = Array.from({ length: n }, (_, b) => { let s = 0, q = 0; for (let k = 1; k < P.length; k++) { const f = k * SR / LEN, t = f < E[b] || f > E[b + 2] ? 0 : f < E[b + 1] ? (f - E[b]) / (E[b + 1] - E[b]) : (E[b + 2] - f) / (E[b + 2] - E[b + 1]); s += t * P[k]; q += t; } return Math.log(s / (q || 1) + 1e-4); }), C = Array.from({ length: n }, (_, c) => Math.sqrt((c ? 2 : 1) / n) * bands.reduce((s, b, i) => s + b * Math.cos(Math.PI * c * (i + 0.5) / n), 0)); return { P, L: P.map((p) => Math.log(p + 1e-4)), bands, C }; }
const PITCHES = Array.from({ length: 20 }, (_, i) => 95 + i * 10), gap = (a, b, from, to) => { let s = 0; for (let i = from; i < to; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); }, nearest = (f) => KEYS.reduce((a, b) => (f(b) < f(a) ? b : a));

function MFCCDemo() {
  const canvasRef = _useRef(null);
  const [v, setV] = _useState("ah");
  const [f0, setF0] = _useState(200);
  const [n, setN] = _useState(26);
  const [keep, setKeep] = _useState(13);
  const k = Math.min(keep, n), me = _useMemo(() => features(v, f0, n), [v, f0, n]), ref = _useMemo(() => Object.fromEntries(KEYS.map((q) => [q, features(q, 120, n)])), [n]), many = _useMemo(() => KEYS.flatMap((q) => PITCHES.map((p) => ({ q, ...features(q, p, n) }))), [n]);
  const score = (c) => many.filter((m) => nearest((q) => gap(m.C, ref[q].C, 1, c)) === m.q).length / many.length, curve = _useMemo(() => Array.from({ length: n - 1 }, (_, i) => score(i + 2)), [many]), raw = _useMemo(() => many.filter((m) => nearest((q) => gap(m.L, ref[q].L, 1, 256)) === m.q).length / many.length, [many]);
  const D = KEYS.map((q) => gap(me.C, ref[q].C, 1, k)), best = KEYS[D.indexOf(Math.min(...D))], smooth = me.bands.map((_, i) => me.C.slice(0, k).reduce((s, c, j) => s + Math.sqrt((j ? 2 : 1) / n) * c * Math.cos(Math.PI * j * (i + 0.5) / n), 0));

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, a, b, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, a, b); }, w = 440;
    write("1. THE SOUND AS FREQUENCIES. EACH PEAK IS AN OVERTONE OF THE VOICE", 0, 11); const lo = -9.2, hi = Math.max(...me.L), Y = (q) => 116 - 82 * (Math.max(lo, q) - lo) / (hi - lo); ctx.strokeStyle = BLUE; ctx.lineWidth = 1.5; ctx.beginPath(); me.L.forEach((q, i) => ctx.lineTo(i / 256 * w, Y(q))); ctx.stroke(); VOWELS[v].F.forEach((f, i) => { ctx.fillStyle = "rgba(251,191,36,0.13)"; ctx.fillRect(f / 4000 * w - 11, 20, 22, 96); write("F" + (i + 1), f / 4000 * w, 29, AMBER, undefined, "center"); }); [0, 1000, 2000].forEach((f) => write(f + (f ? "" : " Hz"), f / 4000 * w, 128)); write("yellow: formants, made by the mouth", w, 128, AMBER, undefined, "right");
    write(`2. LOUDNESS IN ${n} BANDS, NARROW FOR LOW AND WIDE FOR HIGH TONES`, 0, 154); const b0 = Math.min(...me.bands, ...smooth), b1 = Math.max(...me.bands, ...smooth), Yb = (q) => 256 - 86 * (q - b0 + 0.3) / (b1 - b0 + 0.3), bw = w / n; me.bands.forEach((q, i) => { ctx.fillStyle = "rgba(96,165,250,0.55)"; ctx.fillRect(i * bw + 1, Yb(q), bw - 2, 256 - Yb(q)); }); ctx.strokeStyle = GREEN; ctx.lineWidth = 2.4; ctx.beginPath(); smooth.forEach((q, i) => ctx.lineTo((i + 0.5) * bw, Yb(q))); ctx.stroke(); write(`green: what ${k} numbers remember of it`, w, 270, GREEN, undefined, "right");
    write("3. THE NUMBERS. LEFT: ROUGH SHAPE, RIGHT: FINE DETAILS", 0, 296); const cm = Math.max(...me.C.slice(1).map(Math.abs)), y = 364; me.C.forEach((c, i) => { if (!i) { write("loud-", 1, y - 4); write("ness", 1, y + 8); return; } const hh = 52 * c / cm; ctx.fillStyle = i < k ? (c > 0 ? GREEN : VIOLET) : "rgba(148,163,184,0.18)"; ctx.fillRect(i * bw + 1, Math.min(y, y - hh), bw - 2, Math.abs(hh) + 0.5); }); ctx.strokeStyle = "#fff"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(k * bw, 304); ctx.lineTo(k * bw, 424); ctx.stroke(); ctx.setLineDash([]); write("kept", k * bw - 5, 434, "#cbd5e1", undefined, "right"); if (k < n) write("thrown away", k * bw + 5, 434);
    const x0 = 474; write("WHICH VOWEL IS IT? DISTANCE TO EACH", x0, 11); const dm = Math.max(...D); KEYS.forEach((q, i) => { const yy = 24 + i * 26, on = q === best; write(VOWELS[q].label, x0, yy + 13, on ? "#fff" : "#94a3b8", "600 12px JetBrains Mono, monospace"); ctx.fillStyle = on ? (q === v ? GREEN : RED) : "rgba(148,163,184,0.35)"; ctx.fillRect(x0 + 26, yy, 150 * D[i] / dm, 17); write(D[i].toFixed(1), x0 + 32 + 150 * D[i] / dm, yy + 13, "#e2e8f0", "10px JetBrains Mono, monospace"); }); write("compared with voices at 120 Hz", x0, 168);
    write("RIGHT, FOR 100 SOUNDS IN 20 PITCHES", x0, 204); const a = window.drawAxes(ctx, [x0 + 30, 218, W - 6, H - 26], { x: [0, n], y: [0, 1], xTicks: [0, n >> 1, n], yTicks: [0, 0.5, 1], yFmt: (q) => Math.round(q * 100) + "%", xLabel: "numbers kept" }); ctx.strokeStyle = BLUE; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(a.sx(0), a.sy(raw)); ctx.lineTo(a.sx(n), a.sy(raw)); ctx.stroke(); ctx.setLineDash([]); write("dashed: step 1 directly", W - 8, a.sy(raw) + 13, BLUE, undefined, "right"); ctx.strokeStyle = GREEN; ctx.lineWidth = 2.6; ctx.beginPath(); curve.forEach((q, i) => ctx.lineTo(a.sx(i + 2), a.sy(q))); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(k), a.sy(curve[k - 2]), 5, 0, 7); ctx.fill();
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// VOWEL" value={v} onChange={setV} options={KEYS.map((q) => ({ value: q, label: VOWELS[q].label }))} />
      <DemoButton onClick={() => window.playSound(voice(v, f0, 4800), SR)} primary>LISTEN</DemoButton>
      <Slider label="// PITCH OF THE VOICE" min={90} max={300} step={5} value={f0} onChange={setF0} suffix=" Hz" help="A low voice has about 110 Hz, a high one about 210, a child about 300." />
      <Slider label="// NUMBERS KEPT" min={2} max={26} step={1} value={keep} onChange={setKeep} />
      <Slider label="// FREQUENCY BANDS" min={12} max={40} step={2} value={n} onChange={setN} tone="violet" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="HEARD AS" value={VOWELS[best].label} accent={best === v ? GREEN : RED} />
        <StatReadout label="NUMBERS PER PIECE" value={`${k} instead of ${LEN}`} accent={VIOLET} />
        <StatReadout label="RIGHT WITH THESE NUMBERS" value={Math.round(curve[k - 2] * 100) + "%"} accent={GREEN} />
        <StatReadout label="RIGHT WITH STEP 1 DIRECTLY" value={Math.round(raw * 100) + "%"} accent={BLUE} />
      </div>
      <Legend items={[{ color: BLUE, label: "sound" }, { color: AMBER, label: "formants" }, { color: GREEN, label: "what is kept" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Two people say the same vowel, one with a low and one with a high voice. The sound waves
        are completely different. <b>MFCCs</b> are a few numbers that describe the shape of the
        mouth and largely ignore the pitch.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The overtones follow the <b>voice</b>. Their envelope, with its strong regions, follows
          the <b>vowel</b>.
        </DemoLI>
        <DemoLI>
          The <b>mel bands</b> work like the ear: fine for low tones, coarse for high ones. The
          logarithm turns volume into something close to what we feel.
        </DemoLI>
        <DemoLI>
          The last step sorts the shape by smoothness. The <b>first</b> numbers hold the
          envelope, the later ones mostly the overtones.
        </DemoLI>
      </DemoUL>
      <DemoP>
        For decades, about 13 numbers per piece were the standard input for speech recognition.
        Neural networks today usually take the bands of step 2 directly and learn the rest
        themselves.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        MFCCs are the canonical hand-built audio feature, computed on each frame of a{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/spectrogram/`} style={{ color: "#a855f7" }}>spectrogram</a>{" "}
        and built on the <a href={`${window.__DM_BASE || "../../"}visualize/fourier/`} style={{ color: "#a855f7" }}>Fourier
        transform</a>. The mel scale encodes auditory perception; the log mimics
        loudness; the DCT is a cheap cousin of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pca/`} style={{ color: "#a855f7" }}>PCA</a>{" "}
        that decorrelates the bands so a simple model (a GMM-HMM, historically) can
        use them.
      </DemoP>
      <DemoP>
        Modern systems often skip the DCT and feed log-mel spectrograms straight into
        a <a href={`${window.__DM_BASE || "../../"}visualize/convolution/`} style={{ color: "#a855f7" }}>CNN</a>{" "}
        or transformer, letting the network learn its own features, but MFCCs remain a fast, compact baseline and a clean illustration of the whole "perceptual
        transform → log → decorrelate" recipe that recurs across signal processing.
        The cepstrum trick (a transform of the log spectrum) also separates pitch
        from envelope, the same idea used in pitch detection.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Mel Filterbank & MFCC"
      subtitle="Describe a vowel with a dozen numbers that do not care who is speaking."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Three steps from top to bottom: the frequencies of the sound, their loudness in bands like the ear, and the final numbers. The green curve shows what the kept numbers still know. Right: which vowel this sound is closest to.",
  tries: [
    { ask: "Does it recognize the vowel with a high voice?",
      set: { "// VOWEL": "ee", "// PITCH OF THE VOICE": 250 }, do: [], after: 800, check: ["HEARD AS = ee"],
      see: "Yes, although the overtones lie in completely different places than at 120 Hz.",
      why: "The strong regions come from the mouth, not from the voice. The kept numbers describe only these regions." },
    { ask: "How few numbers are enough?",
      set: { "// NUMBERS KEPT": 3 }, do: [], after: 800, check: ["RIGHT WITH THESE NUMBERS < 90"],
      see: "83% right with 3 numbers, 99% with 13. The green curve is only a rough hill now.",
      why: "Each number adds a finer wave to the shape. Three waves cannot draw two separate formants." },
    { ask: "Is more always better?",
      set: { "// NUMBERS KEPT": 26 }, do: [], after: 800, check: ["RIGHT WITH THESE NUMBERS > 90", "RIGHT WITH STEP 1 DIRECTLY < 60"],
      see: "No gain, even a little worse. And with the frequencies of step 1 directly, only 47% are right.",
      why: "The last numbers describe the single overtones, and these depend on the pitch. They tell who is speaking, not what is said." },
  ],
  math: [String.raw`c_k = \sum_{b=1}^{B} \log(E_b)\, \cos\!\left[\frac{\pi k}{B}\left(b - \tfrac12\right)\right]`, "E_b is the energy in band b. The cosine with number k has k half waves over all bands. So a small k measures the rough shape, a large k the fine details."],
  trap: "Forgetting that the microphone and the room also shape the sound. They shift all numbers by about the same amount. Subtracting the average over the whole recording removes most of it.",
  say: "MFCCs are the discrete cosine transform of the log mel spectrum. The transform makes the features nearly uncorrelated and separates the vocal tract from the pitch. That suited Gaussian mixture models. With neural networks, I use log mel features directly, because the network can learn the rest.",
};

window.mountDemo(<MFCCDemo />);
