// demos/ica.jsx — Independent Component Analysis (FastICA), the cocktail party.
//
// Two independent source signals are linearly mixed into two "microphone" signals
// (x = A s). ICA recovers the sources knowing only the mixes, by finding an
// unmixing matrix W that makes the outputs as statistically independent — i.e. as
// NON-Gaussian — as possible (by the Central Limit Theorem, mixtures look more
// Gaussian than their parts, so un-mixing = maximizing non-Gaussianity). We run
// real FastICA: whiten the data, then a fixed-point iteration with the tanh
// contrast finds the independent directions. Sources are recovered up to sign and
// order. The catch ICA teaches: if a source is itself Gaussian, it's unrecoverable
// — pick "Two Gaussians" and watch separation fail.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const W = 720, H = 440, T = 900, SHOW = 300;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const even = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length, d = Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length) || 1; return a.map((v) => (v - m) / d); };
const corr = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0) / a.length;   // for signals with mean 0
const kurt = (a) => a.reduce((s, v) => s + v ** 4, 0) / a.length - 3;       // 0 for a bell curve
const SOURCES = {
  tones: { label: "Two tones", names: ["sine", "square"], f: (r) => [Array.from({ length: T }, (_, t) => Math.sin(2 * Math.PI * t / 61)), Array.from({ length: T }, (_, t) => (t % 97 < 48 ? 1 : -1))] },
  voice: { label: "Voice and hum", names: ["voice", "hum"], f: (r) => [Array.from({ length: T }, (_, t) => gauss(r) * Math.max(0.05, Math.sin(2 * Math.PI * t / 130)) ** 3), Array.from({ length: T }, (_, t) => ((t / 74) % 1) * 2 - 1)] },
  noise: { label: "Two kinds of noise", names: ["noise 1", "noise 2"], f: (r) => [Array.from({ length: T }, () => gauss(r)), Array.from({ length: T }, () => gauss(r))] },
};
function prepare(kind, mix, seed) {
  const r = window.repeatableRandom(seed), s = SOURCES[kind].f(r).map(even), raw = [s[0].map((v, t) => v + mix * s[1][t]), s[0].map((v, t) => 0.4 * mix * v + s[1][t])];
  // step 1, whitening: turn to the main axes of the cloud and stretch, until it is as wide as it is high
  const a = corr(raw[0], raw[0]), b = corr(raw[0], raw[1]), d = corr(raw[1], raw[1]), q = 0.5 * Math.atan2(2 * b, a - d), C = Math.cos(q), S = Math.sin(q);
  return { s, x: raw.map(even), z: [even(raw[0].map((v, t) => C * v + S * raw[1][t])), even(raw[0].map((v, t) => -S * v + C * raw[1][t]))] };
}
const turn = (z, deg) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return [z[0].map((v, t) => c * v + s * z[1][t]), z[0].map((v, t) => -s * v + c * z[1][t])]; };
const unlike = (y) => Math.abs(kurt(y[0])) + Math.abs(kurt(y[1]));
// Put the results in the order and with the sign of the originals. ICA itself cannot know either.
function match(y, s) { const c = y.map((a) => s.map((b) => corr(a, b))), swap = Math.abs(c[0][0]) + Math.abs(c[1][1]) < Math.abs(c[0][1]) + Math.abs(c[1][0]), o = swap ? [1, 0] : [0, 1]; return { y: [0, 1].map((k) => (c[o[k]][k] < 0 ? y[o[k]].map((v) => -v) : y[o[k]])), score: Math.min(Math.abs(c[o[0]][0]), Math.abs(c[o[1]][1])) }; }

function ICADemo() {
  const canvasRef = _useRef(null);
  const [kind, setKind] = _useState("tones");
  const [mix, setMix] = _useState(0.6);
  const [deg, setDeg] = _useState(0);
  const [seed, setSeed] = _useState(1);
  const d = _useMemo(() => prepare(kind, mix, seed), [kind, mix, seed]), curve = _useMemo(() => Array.from({ length: 91 }, (_, a) => unlike(turn(d.z, a))), [d]), best = curve.indexOf(Math.max(...curve)), y = _useMemo(() => turn(d.z, deg), [d, deg]), out = match(y, d.s);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const LW = 440, names = SOURCES[kind].names, rows = [["THE TWO ORIGINALS, UNKNOWN TO THE METHOD", d.s, ["#34d399", "#60a5fa"], names], ["WHAT THE TWO MICROPHONES RECORD", d.x, ["#fbbf24", "#fb923c"], ["left", "right"]], ["AFTER TURNING BY " + deg + "°", out.y, ["#34d399", "#60a5fa"], names]];
    rows.forEach(([t, sig, col, nm], k) => { const y0 = k * 146; write(t, 0, y0 + 11, k === 2 ? "#e2e8f0" : undefined); sig.forEach((a, j) => { const top = y0 + 20 + j * 56, mid = top + 25; ctx.fillStyle = "rgba(148,163,184,0.06)"; ctx.fillRect(0, top, LW, 50); ctx.strokeStyle = col[j]; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < SHOW; i++) ctx.lineTo(i / (SHOW - 1) * LW, mid - Math.max(-3, Math.min(3, a[i])) * 8); ctx.stroke(); write(nm[j], 5, top + 11, col[j]); }); });
    const cloud = (y0, title, a, b, cross) => { const S = 122, ox = 492, cx = ox + S / 2, cy = y0 + 10 + S / 2; write(title, ox, y0); ctx.save(); ctx.beginPath(); ctx.rect(ox, y0 + 10, S, S); ctx.clip(); ctx.fillStyle = "rgba(148,163,184,0.06)"; ctx.fillRect(ox, y0 + 10, S, S); ctx.strokeStyle = "rgba(148,163,184,0.3)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox, cy); ctx.lineTo(ox + S, cy); ctx.moveTo(cx, y0 + 10); ctx.lineTo(cx, y0 + 10 + S); ctx.stroke(); ctx.fillStyle = "rgba(192,132,252,0.7)"; for (let i = 0; i < T; i += 2) ctx.fillRect(cx + a[i] * 20 - 1, cy - b[i] * 20 - 1, 2, 2); if (cross) { ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.6; const q = cross * Math.PI / 180; for (const p of [q, q + Math.PI / 2]) { ctx.beginPath(); ctx.moveTo(cx - 80 * Math.cos(p), cy + 80 * Math.sin(p)); ctx.lineTo(cx + 80 * Math.cos(p), cy - 80 * Math.sin(p)); ctx.stroke(); } } ctx.restore(); };
    cloud(11, "LEFT AGAINST RIGHT MICROPHONE", d.x[0], d.x[1]); cloud(157, "MADE ROUND. AXES TO TURN", d.z[0], d.z[1], deg || 0.01);
    const lo = Math.min(...curve), hi = Math.max(0.5, ...curve), a = window.drawAxes(ctx, [492, 322, W - 8, H - 26], { x: [0, 90], y: [Math.min(0, lo), hi * 1.08], xTicks: [0, 30, 60, 90], xFmt: (v) => v + "°", yTicks: window.niceTicks(0, hi, 3), xLabel: "angle" }); write("HOW DIFFERENT FROM A BELL CURVE", 462, 308); ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2; ctx.beginPath(); curve.forEach((v, i) => ctx.lineTo(a.sx(i), a.sy(v))); ctx.stroke(); ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(a.sx(deg), a.sy(curve[deg]), 6, 0, 7); ctx.fill();
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// TURN THE AXES" min={0} max={90} step={1} value={deg} onChange={setDeg} help="Try to find the angle at which the two lower curves are clean. After 90 degrees everything repeats." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setDeg(best)} primary>FIND THE BEST ANGLE</DemoButton>
        <DemoButton onClick={() => { setSeed((v) => v + 1); setDeg(0); }} tone="violet">RESET</DemoButton>
      </div>
      <SegmentedControl label="// SOUNDS" value={kind} onChange={setKind} options={Object.entries(SOURCES).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// HOW STRONGLY THEY MIX" min={0} max={0.95} step={0.05} value={mix} onChange={setMix} tone="violet" help="0: each microphone hears only one sound. Near 1: both hear almost the same." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="MATCH WITH THE ORIGINALS" value={Math.round(out.score * 100) + "%"} accent={out.score > 0.97 ? "#34d399" : "#f87171"} />
        <StatReadout label="UNLIKE A BELL CURVE" value={curve[deg].toFixed(2)} accent="#c084fc" />
        <StatReadout label="BEST ANGLE" value={best + "°"} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#c084fc", label: "moments of the recording" }, { color: "#fbbf24", label: "the axes" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Two sounds play at the same time, and two microphones each record a different mix.
        Independent component analysis gets the originals back, although it knows neither the
        sounds nor how they were mixed.
      </DemoP>
      <DemoUL>
        <DemoLI>
          First the cloud of measurements is stretched until it is <b>equally wide</b> in all
          directions. This is called whitening, and PCA can do it.
        </DemoLI>
        <DemoLI>
          Now only an <b>angle</b> is missing. Turn the axes until each one follows a single
          sound.
        </DemoLI>
        <DemoLI>
          A mix looks more like a <b>bell curve</b> than its parts do. So the right angle is
          the one at which the results look least like a bell curve.
        </DemoLI>
      </DemoUL>
      <DemoP>
        If the sounds are bell curves themselves, the round cloud looks the same from every
        angle, and nobody can find the right one. Two more things always stay unknown: which
        sound comes first, and whether a curve is upside down.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Independent Component Analysis is the classic blind source separation method:
        recover hidden signals from observed mixtures with no knowledge of the mixing.
        Its banner uses are the cocktail-party problem (separating voices), and
        removing eye-blink/heartbeat artifacts from EEG and MEG, plus separating
        sources in fMRI and finance. It's a cousin of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pca/`} style={{ color: "#a855f7" }}>PCA</a>{" "}, since both are linear and ICA literally whitens with PCA first, but PCA
        decorrelates (second-order) while ICA makes components statistically
        independent (all orders), which is why it can unmix what PCA only rotates.
        The frequency-domain view of these same signals is the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/fourier/`} style={{ color: "#a855f7" }}>Fourier transform</a>.
      </DemoP>
      <DemoP>
        Caveats: ICA recovers sources only up to scale/sign and an arbitrary
        permutation (you can't know which recovered channel is "source 1," or its
        loudness). It assumes the sources are independent, non-Gaussian, and linearly
        mixed; at most one may be Gaussian. The basic model ignores time structure and
        noise, and FastICA can land in different local optima depending on
        initialization. Nonlinear mixing or more sources than sensors need richer
        methods, but for fast linear unmixing FastICA is the workhorse.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="ICA (Cocktail Party)"
      subtitle="Two voices, two microphones, and how to separate them"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/unsupervised-learning/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["At the top are the originals, in the middle the recordings, at the bottom your result.","The upper right picture plots one microphone against the other. Below, the cloud has been made round.","The curve shows how little the results look like a bell curve at each angle."],
  tries: [
    { ask: "Is it enough to make the cloud round?",
      set: {  }, do: ["RESET"], after: 400, check: ["MATCH WITH THE ORIGINALS < 95"],
      see: "The lower curves are still a mix. Turn the axes slowly by hand and watch them become clean.",
      why: "Whitening, or PCA, only removes the correlation. It cannot see the last rotation." },
    { ask: "Which angle is the right one?",
      set: {  }, do: ["RESET", "FIND THE BEST ANGLE"], after: 400, check: ["MATCH WITH THE ORIGINALS > 97"],
      see: "The sine and the square are back. The yellow axes now follow the edges of the cloud.",
      why: "At this angle both results are as unlike a bell curve as possible. Any mix would look more like one." },
    { ask: "When does it fail?",
      set: { "// SOUNDS": "Two kinds of noise" }, do: ["RESET", "FIND THE BEST ANGLE"], after: 400, check: ["UNLIKE A BELL CURVE < 1.2"],
      see: "The curve is almost flat at a very low level. The best angle is a matter of luck.",
      why: "Both sources are bell curves. Their round cloud looks the same from every direction, so there is nothing to find." },
  ],
  math: [String.raw`x = A s, \qquad \hat{s} = R\, W_{\text{white}}\, x, \qquad R = \arg\max_R \sum_i \big|\operatorname{kurt}(\hat{s}_i)\big|`, "The recordings x are a mix A of the sources s. After whitening, only a rotation R is unknown. Kurtosis measures how far a signal is from a bell curve, which has 0."],
  trap: "Expecting the original loudness, order or sign. ICA cannot know them, because a louder source with a weaker mix gives the same recording.",
  say: "PCA finds uncorrelated directions, ICA finds independent ones. ICA needs at most one Gaussian source and at least as many microphones as sources. FastICA is the usual algorithm.",
};

window.mountDemo(<ICADemo />);
