// demos/image-pyramids.jsx — Gaussian and Laplacian pyramids, and what happens when
// you skip the blur. Real Burt-Adelson construction; the reconstruction error and the
// storage ratio are computed live rather than asserted.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const N = 128, W = 712, H = 412;

// 5-tap binomial kernel, applied separably. A Gaussian IS separable, which is why a
// pyramid is cheap and why the bilateral filter next door is not.
const K = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];

function blur(img, w, h) {
  const tmp = new Float64Array(w * h), out = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let k = -2; k <= 2; k++) a += K[k + 2] * img[y * w + Math.min(w - 1, Math.max(0, x + k))];
    tmp[y * w + x] = a;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let k = -2; k <= 2; k++) a += K[k + 2] * tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x];
    out[y * w + x] = a;
  }
  return out;
}

function subsample(img, w, h) {
  const w2 = w >> 1, h2 = h >> 1, out = new Float64Array(w2 * h2);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) out[y * w2 + x] = img[(y * 2) * w + x * 2];
  return { img: out, w: w2, h: h2 };
}
const reduce = (p, preblur) => subsample(preblur ? blur(p.img, p.w, p.h) : p.img, p.w, p.h);

// Zero-insert then blur, times 4 — three of every four new samples are zero, so
// without the factor the image loses three quarters of its brightness each level.
function expand(p, tw, th) {
  const up = new Float64Array(tw * th);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const ty = y * 2, tx = x * 2;
    if (ty < th && tx < tw) up[ty * tw + tx] = p.img[y * p.w + x] * 4;
  }
  return blur(up, tw, th);
}

// A smooth blob (low frequency) plus a fine stripe field (right at the Nyquist
// danger zone). The stripes are the bait: they are what aliases.
function makeScene(stripePeriod) {
  const img = new Float64Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x - 40, dy = y - 42;
    img[y * N + x] = 0.5 + 0.32 * Math.exp(-(dx * dx + dy * dy) / 700);
  }
  for (let y = 68; y < N; y++) for (let x = 68; x < N; x++)
    img[y * N + x] = (x % stripePeriod < stripePeriod / 2) ? 0.88 : 0.14;
  return { img, w: N, h: N };
}

function PyramidDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [levels, setLevels] = _useState(4);
  const [period, setPeriod] = _useState(4);
  const [preblur, setPreblur] = _useState("yes");
  const [view, setView] = _useState("gaussian");
  const [stats, setStats] = _useState({ err: 0, ratio: 0, aliasNaive: 0, aliasBlur: 0 });

  function paint(ctx, p, ox, oy, w, h, label, amplify) {
    const im = ctx.createImageData(p.w, p.h);
    for (let i = 0; i < p.w * p.h; i++) {
      const v = amplify ? 0.5 + p.img[i] * 4 : p.img[i];
      const g = Math.round(Math.min(1, Math.max(0, v)) * 255);
      im.data[i * 4] = g; im.data[i * 4 + 1] = g; im.data[i * 4 + 2] = g; im.data[i * 4 + 3] = 255;
    }
    const off = document.createElement("canvas");
    off.width = p.w; off.height = p.h;
    off.getContext("2d").putImageData(im, 0, 0);
    ctx.imageSmoothingEnabled = false;      // show the pixels honestly, not a resample
    ctx.drawImage(off, ox, oy, w, h);
    if (label) {
      ctx.fillStyle = "rgba(5,8,22,0.8)"; ctx.fillRect(ox, oy, Math.min(w, 96), 17);
      ctx.fillStyle = "#e6edfb"; ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText(label, ox + 5, oy + 12);
    }
    ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, w, h);
  }

  // average brightness of the stripe area; half the stripes are bright, so the truth is known
  const stripeMean = (p) => { let s = 0, n = 0; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (x * N / p.w >= 80 && y * N / p.h >= 80) { s += p.img[y * p.w + x]; n++; } return s / Math.max(1, n); };

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const base = makeScene(period);
    const usePreblur = preblur === "yes";

    const gauss = [base];
    for (let i = 0; i < levels; i++) gauss.push(reduce(gauss[gauss.length - 1], usePreblur));

    const lap = [];
    for (let i = 0; i < gauss.length - 1; i++) {
      const cur = gauss[i], up = expand(gauss[i + 1], cur.w, cur.h);
      const d = new Float64Array(cur.w * cur.h);
      for (let j = 0; j < d.length; j++) d[j] = cur.img[j] - up[j];
      lap.push({ img: d, w: cur.w, h: cur.h });
    }

    // Reconstruct from the coarsest level plus the stored differences.
    let cur = gauss[gauss.length - 1];
    for (let i = lap.length - 1; i >= 0; i--) {
      const L = lap[i], up = expand(cur, L.w, L.h);
      const o = new Float64Array(L.w * L.h);
      for (let j = 0; j < o.length; j++) o[j] = up[j] + L.img[j];
      cur = { img: o, w: L.w, h: L.h };
    }
    let err = 0;
    for (let i = 0; i < base.img.length; i++) err = Math.max(err, Math.abs(cur.img[i] - base.img[i]));

    ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "left";
    if (view === "compare") {
      // the same level, built both ways, each pixel drawn large
      let a = base, b = base; for (let i = 0; i < levels; i++) { a = reduce(a, true); b = reduce(b, false); }
      const s = 226; [[base, "ORIGINAL, " + N + " PX"], [a, "BLUR, THEN DROP: " + a.w + " PX"], [b, "JUST DROP: " + b.w + " PX"]].forEach(([p, t], i) => { ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillText(t, i * (s + 11), 14); paint(ctx, p, i * (s + 11), 22, s, s); });
    } else {
      const stack = view === "gaussian" ? gauss : lap; let x = 0;
      ctx.fillText(view === "gaussian" ? "EACH LEVEL HAS HALF THE WIDTH OF THE ONE BEFORE" : "WHAT EACH LEVEL ADDS BACK, TIMES 4", 0, 14);
      for (let i = 0; i < stack.length; i++) { const size = 226 / Math.pow(1.5, i); paint(ctx, stack[i], x, 22, size, size, null, view === "laplacian"); ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillText(stack[i].w + " px", x, 22 + size + 13); x += size + 12; }
    }
    // one row of the stripes, and what the small image keeps of it
    { let p = base, q = base; for (let i = 0; i < levels; i++) { p = reduce(p, true); q = reduce(q, false); }
      const row = 100, a = window.drawAxes(ctx, [30, 306, 700, 400], { x: [68, 127], y: [0, 1], xTicks: [], yTicks: [0, 0.5, 1], yLabel: "ONE ROW OF THE STRIPES, AND THE PIXELS LEFT AFTER " + levels + (levels === 1 ? " LEVEL" : " LEVELS") });
      ctx.strokeStyle = "rgba(148,163,184,0.45)"; ctx.lineWidth = 1; ctx.beginPath(); for (let X = 68; X < N; X += 0.25) { const Y = a.sy(base.img[row * N + Math.floor(X)]); X === 68 ? ctx.moveTo(a.sx(X), Y) : ctx.lineTo(a.sx(X), Y); } ctx.stroke();
      [[p, "#34d399"], [q, "#f87171"]].forEach(([im, col]) => { const k = N / im.w; ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = 1.8; ctx.beginPath(); let first = true; const dots = []; for (let i = Math.ceil(68 / k); i < im.w; i++) { const X = a.sx(i * k), Y = a.sy(im.img[Math.floor(row / k) * im.w + i]); first ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); first = false; dots.push([X, Y]); } ctx.stroke(); for (const d of dots) { ctx.beginPath(); ctx.arc(d[0], d[1], 3.2, 0, 7); ctx.fill(); } }); }

    const naive = (() => { let p = base; for (let i = 0; i < levels; i++) p = reduce(p, false); return p; })();
    const blurred = (() => { let p = base; for (let i = 0; i < levels; i++) p = reduce(p, true); return p; })();
    const total = gauss.reduce((s, g) => s + g.w * g.h, 0);
    setStats({
      err, ratio: total / (N * N),
      aliasNaive: stripeMean(naive), aliasBlur: stripeMean(blurred),
    });
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
    // eslint-disable-next-line
  }, []);
  _useEffect(() => { draw(); /* eslint-disable-next-line */ }, [levels, period, preblur, view]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// VIEW" value={view} onChange={setView}
        options={[{ value: "gaussian", label: "Gaussian" }, { value: "laplacian", label: "Laplacian" }, { value: "compare", label: "Aliasing" }]}
        help="Gaussian shows each level at half the size. Laplacian shows what each level ADDS back, amplified 4x - mostly zero, which is why it compresses. Aliasing puts blur-then-drop beside drop-only at the same level." />
      <Slider label="// LEVELS" min={1} max={5} value={levels} onChange={setLevels}
        help="How many times to halve. Each level costs a quarter of the one before, so the whole pyramid converges to 4/3 of the original however deep you go - the readout computes it rather than assuming it." />
      <Slider label="// STRIPE PERIOD (px)" min={2} max={16} step={2} value={period} onChange={setPeriod} tone="violet"
        help="Width of the fine pattern in the lower-right. Below about 4px it is near the sampling limit, which is where dropping pixels without blurring turns it into a coarser pattern that was never in the scene." />
      <SegmentedControl label="// PRE-BLUR BEFORE DROPPING" value={preblur} onChange={setPreblur}
        options={[{ value: "yes", label: "Blur first" }, { value: "no", label: "Just drop" }]}
        help="The entire difference between a pyramid and a mistake. Blurring removes the frequencies the smaller grid cannot represent; without it they fold down and masquerade as low frequencies." />
      <StatReadout label="RECONSTRUCTION ERROR" value={stats.err < 1e-12 ? "0 (exact)" : stats.err.toExponential(2)} accent="#34d399" />
      <StatReadout label="PYRAMID STORAGE" value={`${stats.ratio.toFixed(3)}x original`} accent="#60a5fa" />
      <StatReadout label="STRIPE BRIGHTNESS, BLUR FIRST" value={stats.aliasBlur.toFixed(2)} accent="#34d399" />
      <StatReadout label="STRIPE BRIGHTNESS, JUST DROP" value={stats.aliasNaive.toFixed(2)} accent="#f87171" />
      <Legend items={[{ color: "#34d399", label: "blur first" }, { color: "#f87171", label: "just drop" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A Gaussian pyramid is the same image at halving resolutions, and the
        construction has exactly two steps: blur, then drop every other pixel. The blur
        is not cosmetic. A grid half the size cannot represent the finest frequencies
        in the original, and if you leave them in they do not vanish. They{" "}
        <i>fold down</i> and reappear as a coarser pattern that was never in the scene.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Switch <b>pre-blur</b> off and watch the stripes turn into something wider
          and, misleadingly, more contrasty.
        </DemoLI>
        <DemoLI>
          Naive downsampling can raise the measured contrast of a region, and the
          readout shows it, so "sharper" is not evidence of "better".
        </DemoLI>
        <DemoLI>
          A period-4 stripe sampled every second pixel becomes a period-2 stripe at
          full amplitude, which is a confident, high-contrast lie.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The Laplacian pyramid stores what each level <i>adds back</i>, the difference
        between a level and its upsampled coarser neighbour. Those differences are
        almost all zero, which is why the view is amplified 4x to be visible at all,
        and it is also what makes the pyramid compressible. Stacking them back up
        reconstructs the original to machine precision. The whole thing costs about 4/3
        of the original rather than double, because a quarter plus a sixteenth plus the
        rest converges.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Multi-scale representation is how classical vision handled the fact that objects
        appear at unknown size: SIFT searches for keypoints across pyramid levels so a
        feature found on a small object matches the same feature on a large one, and
        sliding-window detectors ran the same fixed-size window over every level rather
        than resizing the window. Laplacian pyramids also give the classic seamless image blend. Blend each frequency band with a differently-sized mask and the join
        disappears.
      </DemoP>
      <DemoP>
        The idea survived into deep learning almost unchanged. A CNN's stride and pooling
        build a pyramid implicitly, <b>feature pyramid networks</b> add the top-down path
        and lateral connections that make the coarse, semantic levels usable at fine
        resolution, and U-Net's skip connections are the same move for segmentation. The
        aliasing lesson survived too: strided downsampling in CNNs aliases for exactly the
        reason shown here, which is why anti-aliased downsampling measurably improves
        shift-consistency.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Image Pyramids"
      subtitle="Shrink a picture the wrong way and it shows patterns that were never there."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/advanced-cv/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: the picture at smaller and smaller sizes. Bottom: one row of the stripes in gray, and what is left of it. Green was blurred before pixels were dropped, red was not.",
  tries: [
    { ask: "Shrink stripes of 6 pixels to a quarter of the size, without a blur.",
      set: { "// VIEW": "Aliasing", "// STRIPE PERIOD (px)": 6, "// LEVELS": 2 }, do: [], after: 500, check: ["STRIPE BRIGHTNESS, JUST DROP > 0.58"],
      see: "The right picture shows wide, clear stripes. They do not exist in the original.",
      why: "Only every fourth pixel is kept. The samples hit the fine stripes at changing places and draw a new, slower pattern. This is aliasing." },
    { ask: "Now stripes of 4 pixels.",
      set: { "// VIEW": "Aliasing", "// STRIPE PERIOD (px)": 4, "// LEVELS": 2 }, do: [], after: 500, check: ["STRIPE BRIGHTNESS, JUST DROP > 0.8", "STRIPE BRIGHTNESS, BLUR FIRST < 0.6"],
      see: "Without the blur the area turns plain white. With it, it is gray, which is the correct average.",
      why: "Every kept pixel lands on a bright stripe and the dark ones are never seen. The blur mixes both before anything is thrown away." },
    { ask: "Look at the Laplacian view. How can it be so empty and still lose nothing?",
      set: { "// VIEW": "Laplacian", "// STRIPE PERIOD (px)": 8 }, do: [], after: 500, check: ["RECONSTRUCTION ERROR has exact"],
      see: "Most of it is gray, which means zero, even at 4 times the contrast. The original comes back exactly.",
      why: "Each level stores only what the smaller one cannot predict. Smooth areas need almost nothing, which is why this was an early way to compress images." },
  ],
  math: [String.raw`1+\tfrac14+\tfrac1{16}+\dots=\tfrac43`, "All smaller versions together cost only a third more memory than the original."],
  trap: "Shrinking images with a plain resize before training. Many libraries skip the blur by default, and a model trained with one resize method can lose accuracy when served with another.",
  say: "An image pyramid is the same picture at several sizes, blurred before each halving to avoid aliasing. It lets a detector with a fixed window find objects of any size for a third more work. Feature pyramid networks do the same inside a CNN. Strided convolutions and pooling can alias in the same way.",
};

window.mountDemo(<PyramidDemo />);
