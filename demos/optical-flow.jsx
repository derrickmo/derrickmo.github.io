// demos/optical-flow.jsx — Lucas-Kanade optical flow. A fixed random texture is
// rigidly translated over time, so the TRUE flow is a known uniform vector. Each
// frame we estimate flow at grid points by solving the 2x2 LK least-squares
// system from the spatial gradients (Ix, Iy) and the temporal difference (It).

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, Toggle, DemoButton, StatReadout, ControlGroup, Legend,
} = window;

const W = 168, H = 96, K = 4;

// Patterns to move. Spots change brightness in every direction; stripes only across their length.
function makeTexture(kind) {
  if (kind === "stripes") { const a = 1.44, f = 0.42; return (x, y) => 0.5 + 0.42 * Math.sin(f * (Math.cos(a) * x + Math.sin(a) * y)); }
  const comps = [], rnd = window.repeatableRandom(12);
  for (let k = 0; k < 9; k++) { const ang = rnd() * Math.PI, freq = 0.14 + rnd() * 0.3; comps.push({ fx: Math.cos(ang) * freq, fy: Math.sin(ang) * freq, ph: rnd() * Math.PI * 2 }); }
  return (x, y) => { let v = 0; for (const c of comps) v += Math.sin(c.fx * x + c.fy * y + c.ph); return 0.5 + 0.5 * Math.tanh(v / 2.6); };
}
const halve = ({ b, w, h }) => { const W2 = w >> 1, H2 = h >> 1, o = new Float32Array(W2 * H2); for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const i = 2 * y * w + 2 * x; o[y * W2 + x] = (b[i] + b[i + 1] + b[i + w] + b[i + w + 1]) / 4; } return { b: o, w: W2, h: H2 }; };
const smp = ({ b, w, h }, x, y) => { x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y)); const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * w + i; return (b[k] * (1 - u) + b[k + 1] * u) * (1 - v) + (b[k + w] * (1 - u) + b[k + w + 1] * u) * v; };
// One Lucas-Kanade step around (gx, gy), starting from the guess (u0, v0).
function lk(A, B, gx, gy, win, u0, v0) {
  let a = 0, b = 0, c = 0, p = 0, q = 0;
  for (let dy = -win; dy <= win; dy++) for (let dx = -win; dx <= win; dx++) {
    const x = gx + dx, y = gy + dy; if (x < 1 || y < 1 || x >= A.w - 1 || y >= A.h - 1) continue; const i = y * A.w + x;
    const Ix = (A.b[i + 1] - A.b[i - 1]) / 2, Iy = (A.b[i + A.w] - A.b[i - A.w]) / 2, It = smp(B, x + u0, y + v0) - A.b[i];
    a += Ix * Ix; b += Ix * Iy; c += Iy * Iy; p += Ix * It; q += Iy * It;
  }
  a += 1e-4; c += 1e-4;                       // keeps the system solvable; picks the shortest answer when there are many
  const det = a * c - b * b; return [u0 + (-p * c + q * b) / det, v0 + (-q * a + p * b) / det];
}

function OpticalFlowDemo() {
  const cvRef = _useRef(null);

  const [speed, setSpeed] = _useState(1.6);
  const [angle, setAngle] = _useState(25);   // degrees
  const [win, setWin] = _useState(6);         // LK window radius
  const [showDiff, setShowDiff] = _useState(false);
  const [kind, setKind] = _useState("spots");
  const [pyr, setPyr] = _useState(false);
  const [mean, setMean] = _useState([0, 0]);
  // A11Y-0002: this loop starts on its own, so it starts PAUSED when the reader
  // has asked for reduced motion. The PLAY control is right there either way.
  const [playing, setPlaying] = _useState(!window.__DM_REDUCED_MOTION);
  const [err, setErr] = _useState(0);

  // refs mirror control state so the single rAF loop reads fresh values
  const cfg = _useRef({ speed, angle, win, showDiff, playing, kind, pyr });
  _useEffect(() => { cfg.current = { speed, angle, win, showDiff, playing, kind, pyr }; }, [speed, angle, win, showDiff, playing, kind, pyr]);

  _useEffect(() => {
    const tex = { spots: makeTexture("spots"), stripes: makeTexture("stripes") }, ctx = cvRef.current.getContext("2d"), due = window.makePacer(), t0 = [0, 0];
    let raf, shift = [0, 0], tick = 0; const cur = new Float32Array(W * H), nxt = new Float32Array(W * H);
    const render = (buf, f, [sx, sy]) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) buf[y * W + x] = f(x - sx, y - sy); };
    function frame(now) {
      raf = requestAnimationFrame(frame); if (!due(now, 15)) return;
      const { speed, angle, win, showDiff, playing, kind, pyr } = cfg.current, a = angle * Math.PI / 180, vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
      if (playing) shift = [shift[0] + vx, shift[1] + vy];
      render(cur, tex[kind], shift); render(nxt, tex[kind], [shift[0] + vx, shift[1] + vy]);
      window.paintPixels(ctx, W, H, K, (i) => { if (!showDiff) return 25 + cur[i] * 190; const d = (nxt[i] - cur[i]) * 3; return d > 0 ? [11, 18 + Math.min(1, d) * 110, 40 + Math.min(1, d) * 210] : [11 + Math.min(1, -d) * 230, 18 + Math.min(1, -d) * 90, 40]; });
      const A = [{ b: cur, w: W, h: H }], B = [{ b: nxt, w: W, h: H }]; if (pyr) for (let i = 0; i < 2; i++) { A.push(halve(A[i])); B.push(halve(B[i])); }
      const arrow = (x, y, u, v, col, w) => { const L = Math.hypot(u, v) * 3, ang = Math.atan2(v, u); ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = w; const ex = x + u * 3, ey = y + v * 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke(); if (L > 1) { ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 3 * Math.cos(ang - 0.45), ey - 3 * Math.sin(ang - 0.45)); ctx.lineTo(ex - 3 * Math.cos(ang + 0.45), ey - 3 * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill(); } };
      let e = 0, n = 0, mu = 0, mv = 0;
      for (let gy = 16; gy <= 80; gy += 16) for (let gx = 20; gx <= 148; gx += 16) {
        let u = 0, v = 0; for (let l = A.length - 1; l >= 0; l--) { const k = 1 << l; [u, v] = lk(A[l], B[l], Math.round(gx / k), Math.round(gy / k), win, u / k, v / k); u *= k; v *= k; }
        e += Math.hypot(u - vx, v - vy); mu += u; mv += v; n++;
        const m = Math.hypot(u, v), s = m > 9 ? 9 / m : 1;
        arrow(gx, gy, vx, vy, "#34d399", 2.2); arrow(gx, gy, u * s, v * s, "#c084fc", 1.1);
      }
      if (tick++ % 5 === 0) { setErr(e / n); setMean([mu / n, mv / n]); }
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const a = angle * Math.PI / 180;
  const trueVx = (Math.cos(a) * speed).toFixed(2), trueVy = (Math.sin(a) * speed).toFixed(2);

  const stage = <window.PixelPanes panes={[{ label: showDiff ? "CHANGE FROM ONE FRAME TO THE NEXT" : "A MOVING PATTERN. GREEN = TRUE MOTION, VIOLET = ESTIMATE", ref: cvRef, w: W, h: H, k: K, min: 300 }]} />;

  const controls = (
    <ControlGroup>
      <DemoButton onClick={() => setPlaying(p => !p)} tone="violet" primary>{playing ? "PAUSE" : "PLAY"}</DemoButton>
      <SegmentedControl label="// PATTERN" value={kind} onChange={setKind} options={[{ value: "spots", label: "Spots" }, { value: "stripes", label: "Stripes" }]}
        help="Stripes look the same when they slide along their own length. No method can see that part of the motion through a small window." />
      <Toggle label="// COARSE TO FINE" checked={pyr} onChange={setPyr}
        help="Estimate on a small version of the frames first, where the motion is short, then refine at full size." />
      <Slider label="// SPEED" min={0.2} max={8} step={0.2} value={speed} onChange={setSpeed} suffix=" px/f" tone="violet"
        help="Magnitude of the true per-frame translation. Lucas-Kanade assumes small motion (it linearizes brightness), so very large speeds break the estimate, the classic LK limitation that pyramids fix." />
      <Slider label="// DIRECTION" min={0} max={359} step={1} value={angle} onChange={setAngle} suffix="deg" tone="blue"
        help="Angle of the true motion. Watch every estimated arrow swing to match. Uniform translation gives a uniform flow field." />
      <Slider label="// LK WINDOW" min={2} max={9} step={1} value={win} onChange={setWin} tone="violet"
        help="Radius of the neighborhood summed into the 2x2 system. Larger windows are steadier but blur motion boundaries and assume the whole window moves together." />
      <Toggle label="// SHOW It (frame difference)" checked={showDiff} onChange={setShowDiff} tone="blue"
        help="Color the temporal brightness change It between consecutive frames: red where it darkened, blue where it brightened. It is the raw signal that drives the flow solve." />
      <StatReadout label="AVERAGE ERROR" value={err.toFixed(2) + " px"} accent={err < 0.3 ? "#34d399" : "#f87171"} />
      <StatReadout label="TRUE MOTION" value={trueVx + ", " + trueVy} accent="#34d399" />
      <StatReadout label="ESTIMATE" value={mean[0].toFixed(2) + ", " + mean[1].toFixed(2)} accent="#c084fc" />
      <Legend items={[{ label: "true motion", color: "#34d399" }, { label: "estimated motion", color: "#c084fc" }]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        Optical flow asks where each pixel went between two frames. The key
        assumption is <b>brightness constancy</b>: a point keeps its intensity as it
        moves, so I(x, y, t) = I(x + u, y + v, t + 1).
      </DemoP>
      <DemoUL>
        <DemoLI>
          Linearize that and you get the <b>optical-flow constraint</b>{" "}
          I<sub>x</sub>u + I<sub>y</sub>v + I<sub>t</sub> = 0: one equation, two
          unknowns.
        </DemoLI>
        <DemoLI>
          A single pixel is not enough, and that is the <b>aperture problem</b>.
        </DemoLI>
        <DemoLI>
          <b>Lucas-Kanade</b> fixes it by assuming every pixel in a small window
          shares the same motion, stacking one constraint per pixel and solving the
          2&times;2 least-squares system.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Here the whole texture is rigidly translating, so the true flow is a known
        constant. Compare it to the violet arrows and watch the <b>mean flow
        error</b>. Push the <b>speed</b> up and the error grows, because LK
        linearizes brightness and so only handles small motion. Switch on{" "}
        <b>COARSE TO FINE</b> and it runs on an image pyramid, as real systems do. Toggle <b>It</b> to see the raw temporal signal.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Optical flow is how machines perceive motion: video stabilization, frame
        interpolation (the "smooth slow-mo" on your phone), action recognition,
        visual odometry and SLAM, and driver-assistance all estimate per-pixel or
        per-feature motion. Classic pipelines track
        <a href={`${window.__DM_BASE || "../../"}visualize/harris-corners/`}> Harris corners</a>{" "}
        across frames precisely because corners dodge the aperture problem. They pin down both motion components. The gradients here are the same Sobel-style
        derivatives from <a href={`${window.__DM_BASE || "../../"}visualize/edge-detection/`}>edge detection</a>.
      </DemoP>
      <DemoP>
        The aperture problem and its least-squares fix are a general lesson: a local
        measurement underdetermines the answer, so you pool a neighborhood and solve a small system, the same move as the structure tensor in corner detection.
        Modern methods (Horn-Schunck's global smoothness, and learned networks like
        RAFT) push accuracy further, but they're all chasing the dense motion field
        Lucas-Kanade estimates sparsely here.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Optical Flow (Lucas-Kanade)"
      subtitle="Work out how things move from two frames, looking through a small window at each point."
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
  read: "The pattern moves by the green arrows. The violet arrows are what the method estimates from two frames, using only a small window around each point.",
  tries: [
    { ask: "Switch to stripes. Why does the method get the direction wrong?",
      set: { "// PATTERN": "Stripes" }, do: ["PLAY"], after: 1800, check: ["AVERAGE ERROR > 0.8"],
      see: "It reports only the motion across the stripes. All arrows are wrong in the same way.",
      why: "If stripes slide along themselves, nothing changes in the window. This is the aperture problem, and no method can solve it from one window." },
    { ask: "Back to spots, but move 6 pixels per frame.",
      set: { "// PATTERN": "Spots", "// SPEED": 6 }, do: ["PLAY"], after: 1800, check: ["AVERAGE ERROR > 2"],
      see: "The arrows point all over the place.",
      why: "The method treats brightness as a straight line around each pixel. After 6 pixels it is on a different spot of the pattern." },
    { ask: "Same speed, but go from coarse to fine.",
      set: { "// PATTERN": "Spots", "// SPEED": 6, "// COARSE TO FINE": true }, do: ["PLAY"], after: 1800, check: ["AVERAGE ERROR < 0.6"],
      see: "Nearly perfect again.",
      why: "In a picture a quarter of the size, 6 pixels are only 1.5. That estimate is the starting point for the next larger picture." },
  ],
  math: [String.raw`I_xu+I_yv+I_t=0`, "Brightness is carried along with the motion. That is one equation for two unknowns, so Lucas-Kanade combines all pixels in a window."],
  trap: "Assuming that motion is all that changes brightness. Shadows, reflections and changing light break the basic assumption and look like motion.",
  say: "Lucas-Kanade solves a small least squares problem per window. It fails for large motion, which pyramids fix, and where the window has structure in one direction only. The matrix is the same one as in Harris, so corners are the points that can be tracked. For dense flow today I would use a network such as RAFT.",
};

window.mountDemo(<OpticalFlowDemo />);
