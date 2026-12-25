// demos/aliasing.jsx — the Nyquist-Shannon sampling theorem and aliasing.
//
// Sampling a continuous sine of frequency f at rate fs only captures it faithfully
// when fs > 2f (the Nyquist rate). Sample too slowly and the same sample points
// are ALSO consistent with a lower-frequency sine — the alias — which is what a
// reconstruction actually produces. The alias frequency is the "folded"
// frequency: f_alias = |f - fs·round(f/fs)|. All exact: the samples are real
// samples of the true sine, and the green alias is the exact lowest-frequency
// sinusoid passing through them.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, DemoButton, TextField,
} = window;

const W = 720, H = 440, GREEN = "#34d399", AMBER = "#fbbf24", RED = "#f87171", BLUE = "#60a5fa", VIOLET = "#c084fc";
// The frequency that the samples seem to have. Negative: the wave seems to run backwards.
const seen = (f, fs) => f - fs * Math.round(f / fs);

function AliasingDemo() {
  const canvasRef = _useRef(null);
  const [f, setF] = _useState(7);
  const [fs, setFs] = _useState(10);
  const [filter, setFilter] = _useState(false);
  const half = fs / 2, bad = f >= half, gone = filter && bad, al = gone ? 0 : seen(f, fs), amp = gone ? 0 : 1, wave = (t) => Math.sin(2 * Math.PI * f * t), back = (t) => amp * Math.sin(2 * Math.PI * al * t);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", fo = "9px JetBrains Mono, monospace", ali = "left") => { ctx.fillStyle = c; ctx.font = fo; ctx.textAlign = ali; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("ONE SECOND. VIOLET: THE REAL WAVE. DOTS: THE SAMPLES. GREEN: THE WAVE YOU GET BACK", 0, 11); const X = (t) => 6 + t * (W - 12), Y = (v) => 98 - v * 66; ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(6, 98); ctx.lineTo(W - 6, 98); ctx.stroke(); [[wave, VIOLET, 1.8, 0.75], [back, GREEN, 2.8, 1]].forEach(([g, c, w, o]) => { ctx.strokeStyle = c; ctx.globalAlpha = o; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i <= 1400; i++) ctx.lineTo(X(i / 1400), Y(g(i / 1400))); ctx.stroke(); }); ctx.globalAlpha = 1; for (let k = 0; k <= fs; k++) { const t = k / fs, v = gone ? 0 : wave(t); ctx.strokeStyle = "rgba(251,191,36,0.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(t), 98); ctx.lineTo(X(t), Y(v)); ctx.stroke(); ctx.fillStyle = AMBER; ctx.beginPath(); ctx.arc(X(t), Y(v), fs > 50 ? 2.6 : 4.2, 0, 7); ctx.fill(); }
    if (gone) write("The filter has removed this wave. Nothing wrong is recorded.", W / 2, 186, GREEN, "600 11px JetBrains Mono, monospace", "center");
    write("THE SAME AS A TURNING WHEEL: A PHOTO AT EACH SAMPLE", 0, 210); const turn = f / fs, R = 25; for (let k = 0; k < 12; k++) { const cx = 32 + k * 59.6, cy = 248; ctx.strokeStyle = "rgba(148,163,184,0.45)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); const w = -Math.PI / 2 + 2 * Math.PI * turn * k; ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * 0.86 * Math.cos(w), cy + R * 0.86 * Math.sin(w)); ctx.stroke(); } const s = seen(f, fs); write(gone ? "The filter works before the camera: this motion does not get into the photos." : `It turns ${turn.toFixed(2)} times between two photos. ${Math.abs(s) < 1e-9 ? "It seems to stand still." : bad ? s < 0 ? "It seems to turn backwards." : "It seems to turn more slowly." : "The photos show the real motion."}`, 0, 296, bad && !gone ? RED : GREEN, "11px JetBrains Mono, monospace");
    write("WHICH FREQUENCY YOU GET BACK, FOR EVERY REAL FREQUENCY", 0, 324); const a = window.drawAxes(ctx, [30, 334, W - 170, H - 26], { x: [0, 40], y: [0, 20], xTicks: [0, 10, 20, 30, 40], yTicks: [0, 10, 20], xLabel: "real frequency (waves per second)" }); ctx.fillStyle = "rgba(52,211,153,0.10)"; ctx.fillRect(30, 334, a.sx(Math.min(40, half)) - 30, H - 26 - 334); ctx.strokeStyle = "rgba(148,163,184,0.6)"; ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.sx(0), a.sy(0)); ctx.lineTo(a.sx(20), a.sy(20)); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = BLUE; ctx.lineWidth = 2.4; ctx.beginPath(); for (let i = 0; i <= 800; i++) { const v = i / 20, q = filter && v >= half ? 0 : Math.abs(seen(v, fs)); ctx.lineTo(a.sx(v), a.sy(Math.min(20, q))); } ctx.stroke(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(a.sx(f), a.sy(Math.min(20, Math.abs(al))), 6, 0, 7); ctx.fill();
    write("green area:", W - 152, 350, GREEN, "10px JetBrains Mono, monospace"); write("what you get back", W - 152, 364, GREEN, "10px JetBrains Mono, monospace"); write("is the truth", W - 152, 378, GREEN, "10px JetBrains Mono, monospace"); write(`up to ${half} per second`, W - 152, 398, "#cbd5e1", "10px JetBrains Mono, monospace");
  });
  const tone = (v) => window.playSound(Float32Array.from({ length: 22050 }, (_, i) => Math.sin(2 * Math.PI * v * 50 * i / 22050)), 22050), hz = (v) => (Number.isInteger(v) ? v : v.toFixed(1)) + " per second";

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// REAL FREQUENCY" min={1} max={40} step={0.5} value={f} onChange={setF} suffix=" per second" />
      <Slider label="// SAMPLES PER SECOND" min={4} max={80} step={1} value={fs} onChange={setFs} tone="violet" />
      <Toggle label="// FILTER BEFORE SAMPLING" value={filter} onChange={setFilter} help="Removes everything above half of the sampling rate before it is measured." />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => tone(f)}>HEAR THE REAL TONE</DemoButton>
        <DemoButton onClick={() => tone(Math.abs(al) || 0.001)} disabled={!al} tone="violet">HEAR WHAT YOU GET BACK</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="YOU GET BACK" value={gone ? "nothing" : hz(Math.abs(al))} accent={bad && !gone ? RED : GREEN} />
        <StatReadout label="HIGHEST SAFE FREQUENCY" value={"below " + half} accent={BLUE} />
        <StatReadout label="SAMPLES PER WAVE" value={(fs / f).toFixed(1)} accent={AMBER} />
        <StatReadout label="RESULT" value={gone ? "removed" : bad ? "wrong tone" : "correct"} accent={bad && !gone ? RED : GREEN} />
      </div>
      <Legend items={[{ color: VIOLET, label: "real wave" }, { color: AMBER, label: "samples" }, { color: GREEN, label: "what you get back" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A computer cannot store a wave, only single measurements. If they are too far apart, a
        fast wave looks exactly like a <b>slow</b> one. The dots fit both. This is called{" "}
        <b>aliasing</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The rule: take <b>more than two samples per wave</b>. Half of the sampling rate is the
          limit, called the Nyquist frequency.
        </DemoLI>
        <DemoLI>
          Everything above it is <b>folded back</b> into the range below. The zigzag line shows
          where it lands.
        </DemoLI>
        <DemoLI>
          Afterwards nothing can repair it. The filter must come <b>before</b> the measurement.
        </DemoLI>
      </DemoUL>
      <DemoP>
        You know it from films in which wheels turn backwards. The same happens in images when
        they are made smaller without blurring first, and in networks with strides: fine
        patterns turn into false coarse ones.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Nyquist-Shannon is the bedrock of all digital signal processing: it sets the
        sample rates of audio (44.1 kHz for ~20 kHz hearing), the pixel density that
        avoids moiré, and the bandwidth limits of any{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/spectrogram/`} style={{ color: "#a855f7" }}>spectrogram</a>{" "}
        or <a href={`${window.__DM_BASE || "../../"}visualize/fourier/`} style={{ color: "#a855f7" }}>Fourier</a>{" "}
        analysis: frequencies above fs/2 do not just vanish, they fold back and
        corrupt the ones below.
      </DemoP>
      <DemoP>
        The same "sample below the rate of change and you reconstruct something
        false" trap appears all over ML: strided convolutions and pooling in a{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/convolution/`} style={{ color: "#a855f7" }}>CNN</a>{" "}
        alias high-frequency image detail (why blur-then-downsample helps), and
        coarse time sampling aliases trends in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/forecasting/`} style={{ color: "#a855f7" }}>forecasting</a>.
        The fix is always the same: band-limit before you sample.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Aliasing & the Nyquist Limit"
      subtitle="Measure a fast wave too rarely, and you record a slow one that was never there."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Violet is the real wave, the dots are the measurements, green is the wave a computer gets back from them. The wheels show the same with photos of a turning hand. The zigzag line shows which frequency you get for every real one.",
  tries: [
    { ask: "What do the dots show?",
      set: { "// REAL FREQUENCY": 7, "// SAMPLES PER SECOND": 10 }, do: [], after: 500, check: ["YOU GET BACK = 3 per second", "RESULT = wrong tone"],
      see: "A wave with 3 swings per second goes through all dots. The real one has 7.",
      why: "Between two measurements, the wave turns 0.7 times. That looks the same as 0.3 turns backward." },
    { ask: "How many samples are needed?",
      set: { "// REAL FREQUENCY": 7, "// SAMPLES PER SECOND": 15 }, do: [], after: 500, check: ["RESULT = correct"],
      see: "With 15 per second it is right. With 14 or fewer it is not.",
      why: "There must be more than two samples in every swing. Then no slower wave can go through the same dots." },
    { ask: "What does the filter do?",
      set: { "// REAL FREQUENCY": 7, "// SAMPLES PER SECOND": 10, "// FILTER BEFORE SAMPLING": true }, do: [], after: 500, check: ["RESULT = removed"],
      see: "Nothing is recorded instead of something wrong.",
      why: "The filter removes all waves that are too fast before they are measured. Afterwards nobody could tell the false wave from a real one." },
  ],
  math: [String.raw`f_{\text{seen}} = \left| f - f_s \cdot \operatorname{round}\!\left(\frac{f}{f_s}\right) \right|, \qquad \text{correct if } f < \frac{f_s}{2}`, "f is the real frequency and f_s the number of samples per second. The result can never be larger than half of f_s, the Nyquist frequency."],
  trap: "Making data smaller by keeping only every second value. That is sampling too. Smooth first, then drop values. This holds for sounds, images and layers with strides.",
  say: "A signal is fully described by its samples if they are taken at more than twice its highest frequency. Otherwise higher frequencies fold back below Nyquist, and this cannot be undone. So I low-pass filter before I downsample. The same problem makes convolutional networks less shift invariant, and blur pooling fixes it.",
};

window.mountDemo(<AliasingDemo />);
