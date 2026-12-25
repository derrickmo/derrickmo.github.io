// demos/receptive-field.jsx — how far back one output unit can see, and how much of
// that reach actually matters. The closed-form recurrence is checked against a
// path-counting pass computed here, so the two numbers on screen are independent.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 720, H = 392, GRID = 65;    // odd, so there is a true centre pixel

// jump_out = jump_in * s ; rf_out = rf_in + (effective_k - 1) * jump_in
// with effective_k = d*(k-1)+1. Dilation enlarges the kernel's REACH without adding
// a single weight, which is the whole point of it.
function rfChain(layers) {
  let rf = 1, jump = 1;
  const rows = [];
  for (const L of layers) {
    const ek = L.d * (L.k - 1) + 1;
    rf = rf + (ek - 1) * jump;
    jump = jump * L.s;
    rows.push({ ...L, ek, rf, jump });
  }
  return rows;
}

// INFLUENCE, not reach: how many distinct paths connect each input position to the
// single output unit. Uniform kernels convolved repeatedly give a binomial, which is
// why the middle of a receptive field counts for so much more than its edge.
function influence(layers, span) {
  let cur = new Float64Array(span);
  cur[(span - 1) / 2] = 1;                       // one output unit
  for (let li = layers.length - 1; li >= 0; li--) {
    const L = layers[li];
    const next = new Float64Array(span);
    for (let o = 0; o < span; o++) {
      const v = cur[o];
      if (!v) continue;
      const centre = (span - 1) / 2;
      for (let t = 0; t < L.k; t++) {
        // position of tap t, relative to the unit's own centre, in input units
        const off = (o - centre) * L.s + (t - (L.k - 1) / 2) * L.d;
        const i = Math.round(centre + off);
        if (i >= 0 && i < span) next[i] += v / L.k;
      }
    }
    cur = next;
  }
  return cur;
}

const PRESETS = {
  vgg: [{ k: 3, s: 1, d: 1 }, { k: 3, s: 1, d: 1 }, { k: 2, s: 2, d: 1 }, { k: 3, s: 1, d: 1 }, { k: 3, s: 1, d: 1 }],
  resnet: [{ k: 7, s: 2, d: 1 }, { k: 3, s: 2, d: 1 }, { k: 3, s: 1, d: 1 }, { k: 3, s: 1, d: 1 }],
  dilated: [{ k: 3, s: 1, d: 1 }, { k: 3, s: 1, d: 2 }, { k: 3, s: 1, d: 4 }, { k: 3, s: 1, d: 8 }],
  plain: [{ k: 3, s: 1, d: 1 }, { k: 3, s: 1, d: 1 }, { k: 3, s: 1, d: 1 }, { k: 3, s: 1, d: 1 }],
};

function RFDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [preset, setPreset] = _useState("plain");
  const [depth, setDepth] = _useState(4);
  const [kernel, setKernel] = _useState(3);
  const [stride, setStride] = _useState(1);
  const [dilation, setDilation] = _useState(1);
  const [mode, setMode] = _useState("custom");
  const [stats, setStats] = _useState({ rf: 1, jump: 1, params: 0, eff: 0, rows: [] });

  const layers = mode === "preset"
    ? PRESETS[preset]
    : Array.from({ length: depth }, () => ({ k: kernel, s: stride, d: dilation }));

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const rows = rfChain(layers);
    const last = rows[rows.length - 1] || { rf: 1, jump: 1 };
    const inf1 = influence(layers, GRID);

    // Top: the input plane, with influence as brightness and the theoretical RF boxed.
    const top = 370, cell = top / GRID, ox0 = 18; ctx.save(); ctx.translate(0, ox0);
    const peak = Math.max(...inf1);
    for (let gy = 0; gy < GRID; gy++) for (let gx = 0; gx < GRID; gx++) {
      const v = (inf1[gx] * inf1[gy]) / (peak * peak);       // separable, so outer product
      if (v > 1e-6) {
        ctx.fillStyle = `rgba(96,165,250,${Math.min(1, Math.pow(v, 0.45))})`;
        ctx.fillRect(gx * cell, gy * cell, cell + 0.6, cell + 0.6);
      }
    }
    // theoretical receptive field: the full square the unit CAN see
    const half = (last.rf - 1) / 2, c = (GRID - 1) / 2;
    const x0 = (c - half) * cell, size = last.rf * cell;
    ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.strokeRect(x0, x0, size, size);
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, top, top);
    ctx.restore(); ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillText("THE INPUT, " + GRID + " × " + GRID + " PIXELS", 0, 11);

    // Right: one row of pixels per layer, and every one that reaches the output unit.
    const X = 404, XW = W - X - 4, Y0 = 44, Y1 = H - 20, n = rows.length, sx = (p) => X + XW / 2 + p / 64 * XW, yOf = (l) => Y0 + (l / n) * (Y1 - Y0);
    ctx.fillText("ONE ROW, FROM THE OUTPUT DOWN TO THE INPUT", X, 11);
    let set = [0], used = 1; const levels = [[0]];
    for (let l = n - 1; l >= 0; l--) {
      const r = rows[l], jb = l ? rows[l - 1].jump : 1, next = new Set(), y = yOf(n - 1 - l), y2 = yOf(n - l);
      ctx.strokeStyle = "rgba(96,165,250,0.28)"; ctx.lineWidth = 0.8; ctx.beginPath();
      for (const p of set) for (let i = 0; i < r.k; i++) { const q = p + (i - (r.k - 1) / 2) * r.d * jb; next.add(q); if (Math.abs(q) <= 34 && Math.abs(p) <= 34) { ctx.moveTo(sx(p), y); ctx.lineTo(sx(q), y2); } }
      ctx.stroke(); set = [...next]; levels.push(set); used = set.length;
    }
    levels.forEach((s, l) => { const y = yOf(l), last0 = l === levels.length - 1; ctx.fillStyle = last0 ? "#c084fc" : "#60a5fa"; for (const p of s) if (Math.abs(p) <= 33) { ctx.beginPath(); ctx.arc(sx(p), y, s.length > 30 ? 1.8 : 2.8, 0, 7); ctx.fill(); }
      ctx.fillStyle = "#94a3b8"; ctx.textAlign = "left"; const r = rows[n - 1 - l]; ctx.fillText(l === 0 ? "output" : last0 ? "input" : "", X, y + (last0 ? 14 : -8)); if (r) { ctx.textAlign = "right"; ctx.fillText("layer " + (n - l) + ": sees " + r.rf + " px", W - 4, y - 8); ctx.textAlign = "left"; } });

    // The region carrying most of the influence — Luo et al.'s effective RF.
    let acc = 0, effHalf = 0;
    const total = inf1.reduce((s, v) => s + v, 0);
    for (let r = 0; r <= (GRID - 1) / 2; r++) {
      acc = 0;
      for (let i = c - r; i <= c + r; i++) acc += inf1[i] || 0;
      if (acc >= 0.85 * total) { effHalf = r; break; }
    }
    const params = layers.reduce((s, L) => s + L.k * L.k, 0);
    setStats({ rf: last.rf, jump: last.jump, params, eff: effHalf * 2 + 1, rows, used: Math.min(1, used / last.rf) ** 2 });
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
    // eslint-disable-next-line
  }, []);
  _useEffect(() => { draw(); /* eslint-disable-next-line */ }, [preset, depth, kernel, stride, dilation, mode]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// STACK" value={mode} onChange={setMode}
        options={[{ value: "custom", label: "Build one" }, { value: "preset", label: "Real stacks" }]}
        help="Build a uniform stack with the sliders, or load the first few layers of an architecture you have actually met." />
      {mode === "preset" ? (
        <SegmentedControl label="// ARCHITECTURE" value={preset} onChange={setPreset}
          options={[{ value: "plain", label: "4x 3x3" }, { value: "vgg", label: "VGG" }, { value: "resnet", label: "ResNet" }, { value: "dilated", label: "Dilated" }]}
          help="Plain and VGG grow the field slowly and additively. ResNet's 7x7 stride-2 stem plus a stride-2 pool buys a large field in two layers - that is what the stem is FOR. Dilated doubles the rate each layer at identical parameter count." />
      ) : (
        <>
          <Slider label="// DEPTH" min={1} max={8} value={depth} onChange={setDepth}
            help="Number of identical layers. At stride 1 the field grows ADDITIVELY with depth - each layer adds (k-1), which is slow." />
          <Slider label="// KERNEL" min={1} max={7} step={2} value={kernel} onChange={setKernel}
            help="Kernel width. Cost grows as k squared per layer while reach grows as k-1, which is why two 3x3s replaced one 5x5 everywhere." />
          <Slider label="// STRIDE" min={1} max={3} value={stride} onChange={setStride} tone="violet"
            help="Downsampling factor. This is the one that compounds: every later layer's steps are measured in units of all the strides before it, so the field grows MULTIPLICATIVELY. Compare depth 5 at stride 1 and stride 2." />
          <Slider label="// DILATION" min={1} max={8} value={dilation} onChange={setDilation}
            help="Spacing between kernel taps. Enlarges the reach without adding a single parameter or losing resolution - the reason dilated convolutions exist for segmentation." />
        </>
      )}
      <StatReadout label="RECEPTIVE FIELD" value={`${stats.rf} x ${stats.rf} px`} accent="#c084fc" />
      <StatReadout label="WHERE 85% OF INFLUENCE IS" value={`${stats.eff} x ${stats.eff} px`} accent="#60a5fa" />
      <StatReadout label="STEP BETWEEN OUTPUTS" value={`${stats.jump} px`} accent="#34d399" />
      <StatReadout label="WEIGHTS PER CHANNEL PAIR" value={String(stats.params)} accent="#fbbf24" />
      <StatReadout label="PIXELS INSIDE THAT COUNT" value={((stats.used || 1) * 100).toFixed(0) + "%"} accent="#f472b6" />
      <Legend items={[{ color: "#c084fc", label: "THEORETICAL" }, { color: "#60a5fa", label: "INFLUENCE" }]} />
      <div className="t-mono-s" style={{ color: "var(--dim)", fontSize: 10 }}>
        The dashed box is what the unit can see. The glow is what it actually uses.
      </div>
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The receptive field of an output unit is the patch of input that can influence
        it at all. It matters because a unit cannot represent anything larger than its
        own field: if you are segmenting an object 200 pixels across and your features
        see 60, no amount of training fixes that. The recurrence is short. Each layer
        adds <b>(effective kernel − 1) × jump</b> to the field and multiplies the jump
        by its stride, and that arithmetic is worth having in your head.
      </DemoP>
      <DemoP>The three levers are not equivalent:</DemoP>
      <DemoUL>
        <DemoLI>
          <b>Depth</b> at stride 1 grows the field additively and slowly. Five 3×3
          layers reach only 11 pixels.
        </DemoLI>
        <DemoLI>
          <b>Stride</b> compounds. The same five layers at stride 2 reach 63, because
          every later step is measured in units of all the strides before it.
        </DemoLI>
        <DemoLI>
          <b>Dilation</b> enlarges the reach without adding a single parameter.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Click through the real stacks and compare the last two. The dilated one reaches{" "}
        <b>31 px using 36 weights at full resolution</b>, while the ResNet stem reaches
        only <b>27 px using 76 weights and a jump of 4</b>. That is a larger field,
        half the parameters, and no resolution thrown away, which is the entire
        argument for atrous convolutions in segmentation, in two clicks.
      </DemoP>
      <DemoP>
        Now compare the dashed box with the glow inside it. The theoretical field is
        the region a unit <i>can</i> see, while the brightness is how much each pixel
        actually influences it, computed here by counting paths. Repeatedly convolving
        uniform kernels gives a binomial, so influence falls off from the centre and
        the <b>effective</b> field, the region carrying most of the weight, is markedly
        smaller than the number you would quote. That gap is the practical result: your
        network probably sees less than its architecture claims.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This arithmetic is the design constraint behind a lot of architecture history.
        VGG's stack of 3×3s replaced larger kernels because two 3×3s reach as far as one
        5×5 with fewer parameters and an extra nonlinearity. ResNet's 7×7 stride-2 stem
        exists to buy a large field immediately, before the expensive layers. Dilated
        convolutions and atrous spatial pyramid pooling exist because segmentation needs
        a large field <i>and</i> full resolution, and downsampling gives up the second.
      </DemoP>
      <DemoP>
        It is also the cleanest way to see what attention changed. A transformer layer's
        receptive field is the whole sequence at layer one, since every token attends to every other, so the
        depth-versus-reach trade this demo is about simply does not apply,
        and you pay for it in the quadratic cost instead. When people say attention has a
        "global receptive field", this is the thing it is global compared to.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Receptive Field"
      subtitle="How much of the picture can one neuron see, and how much of that does it really use?"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/cnn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: the input pixels that reach one output unit, brighter where they count more. The dashed box is the receptive field. Right: the same thing for one row, traced from the output down to the input.",
  tries: [
    { ask: "Five ordinary 3 × 3 layers. How far does one output see?",
      set: { "// DEPTH": 5, "// STRIDE": 1, "// DILATION": 1 }, do: [], after: 300, check: ["RECEPTIVE FIELD has 11"],
      see: "Only 11 pixels, and most of the influence comes from the middle.",
      why: "Each layer adds 2 pixels. There are many paths from the center to the output and only one from each corner." },
    { ask: "Same five layers, each with stride 2.",
      set: { "// DEPTH": 5, "// STRIDE": 2, "// DILATION": 1 }, do: [], after: 300, check: ["RECEPTIVE FIELD has 63"],
      see: "63 pixels with the same number of weights.",
      why: "After each stride a step in the next layer covers twice as many input pixels. Growth becomes exponential, but the output gets coarse." },
    { ask: "Three layers, all with dilation 4. Look closely at the left picture.",
      set: { "// DEPTH": 3, "// STRIDE": 1, "// DILATION": 4 }, do: [], after: 300, check: ["PIXELS INSIDE THAT COUNT < 20%"],
      see: "The field is 25 pixels wide, but only 8% of the pixels inside are ever read.",
      why: "All layers skip the same positions, so holes remain. Real networks use dilations such as 1, 2, 4 or 1, 2, 5 to fill them." },
  ],
  math: [String.raw`r_l=r_{l-1}+(k_l-1)\,d_l\,j_{l-1},\qquad j_l=j_{l-1}s_l`, "Each layer adds its reach (k−1)·d, measured in input pixels. The step j grows with every stride."],
  trap: "Trusting the theoretical number. The part that really matters is much smaller and grows roughly with the square root of depth. Make the field clearly larger than your object.",
  say: "The receptive field is the part of the input that one unit can see. Depth grows it linearly, stride and pooling multiply it, and dilation enlarges it without extra weights or loss of resolution. If a model misses large objects, this is the first thing I calculate.",
};

window.mountDemo(<RFDemo />);
