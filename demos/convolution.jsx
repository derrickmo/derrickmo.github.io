// demos/convolution.jsx — image convolution lab. Procedural source image,
// preset + editable 3×3 kernels, live feature map.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Toggle, Slider, SegmentedControl, StatReadout, ControlGroup,
} = window;

const SW = 180, SH = 140, K = 3;

const PRESETS = {
  Identity: [0, 0, 0, 0, 1, 0, 0, 0, 0],
  "Box Blur": [1, 1, 1, 1, 1, 1, 1, 1, 1],
  Gaussian: [1, 2, 1, 2, 4, 2, 1, 2, 1],
  Sharpen: [0, -1, 0, -1, 5, -1, 0, -1, 0],
  Edge: [0, 1, 0, 1, -4, 1, 0, 1, 0],
  "Sobel X": [-1, 0, 1, -2, 0, 2, -1, 0, 1],
  "Sobel Y": [-1, -2, -1, 0, 0, 0, 1, 2, 1],
  Emboss: [-2, -1, 0, -1, 1, 1, 0, 1, 2],
};

function ConvolutionDemo() {
  const srcRef = _useRef(null);
  const outRef = _useRef(null);
  const grayRef = _useRef(null), calcRef = _useRef(null), resRef = _useRef(null);

  const [kernel, setKernel] = _useState(PRESETS["Sobel X"].slice());
  const [norm, setNorm] = _useState(false);
  const [stride, setStride] = _useState(1);
  const [relu, setRelu] = _useState(false);
  const [pick, setPick] = _useState([96, 50]);
  const [preset, setPreset] = _useState("Sobel X");

  function buildSource() {
    const off = document.createElement("canvas"); off.width = SW; off.height = SH;
    const c = off.getContext("2d");
    // background gradient
    const g = c.createLinearGradient(0, 0, SW, SH); g.addColorStop(0, "#222"); g.addColorStop(1, "#888");
    c.fillStyle = g; c.fillRect(0, 0, SW, SH);
    // shapes
    c.fillStyle = "#fff"; c.beginPath(); c.arc(54, 58, 30, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#000"; c.fillRect(96, 28, 56, 42);
    c.strokeStyle = "#fff"; c.lineWidth = 6; c.beginPath(); c.moveTo(20, 120); c.lineTo(160, 86); c.stroke();
    c.fillStyle = "#fff"; c.font = "bold 34px 'Space Grotesk', sans-serif"; c.fillText("ML", 100, 122);
    const img = c.getImageData(0, 0, SW, SH).data;
    const gray = new Float32Array(SW * SH);
    for (let i = 0; i < SW * SH; i++) gray[i] = 0.299 * img[i * 4] + 0.587 * img[i * 4 + 1] + 0.114 * img[i * 4 + 2];
    grayRef.current = gray;
  }

  function convolve() {
    const gray = grayRef.current; if (!gray) return;
    const out = new Float32Array(SW * SH);
    const k = kernel; let sum = 0; for (const v of k) sum += v;
    const div = (norm && sum !== 0) ? sum : 1;
    const offset = sum === 0 && !relu ? 128 : 0;   // show negative answers as darker than mid gray
    const ow = Math.ceil(SW / stride), oh = Math.ceil(SH / stride);
    for (let oy = 0; oy < oh; oy++) for (let ox = 0; ox < ow; ox++) {
      const x = ox * stride, y = oy * stride; let acc = 0, ki = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = Math.min(SW - 1, Math.max(0, x + dx)), yy = Math.min(SH - 1, Math.max(0, y + dy));
        acc += gray[yy * SW + xx] * k[ki++];
      }
      out[oy * ow + ox] = Math.max(0, Math.min(255, acc / div + offset));
    }
    const [px, py] = [Math.floor(pick[0] / stride), Math.floor(pick[1] / stride)], cx = px * stride, cy = py * stride;
    const ring = (c, x, y, w, h) => { c.strokeStyle = "#050817"; c.lineWidth = 1.6; c.strokeRect(x, y, w, h); c.strokeStyle = "#fbbf24"; c.lineWidth = 0.8; c.strokeRect(x, y, w, h); };
    const sc = srcRef.current.getContext("2d"); window.paintPixels(sc, SW, SH, K, (i) => gray[i]); ring(sc, cx - 2, cy - 2, 5, 5);
    const oc = outRef.current.getContext("2d"); oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, SW * K, SH * K);
    window.paintPixels(oc, ow, oh, K * stride, (i) => out[i]); oc.setTransform(K, 0, 0, K, 0, 0); ring(oc, cx - 1, cy - 1, stride + 2, stride + 2);

    // the arithmetic behind the marked pixel
    const c = calcRef.current.getContext("2d"), CW = 720, CH = 150; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, CW, CH); c.textAlign = "center"; c.textBaseline = "middle";
    const v = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) v.push(Math.round(gray[Math.min(SH - 1, Math.max(0, cy + dy)) * SW + Math.min(SW - 1, Math.max(0, cx + dx))]));
    const grid = (x, label, cells, fill) => { c.fillStyle = "#94a3b8"; c.font = "10px JetBrains Mono, monospace"; c.fillText(label, x + 66, 10); cells.forEach((q, i) => { const X = x + (i % 3) * 44, Y = 24 + Math.floor(i / 3) * 38, [bg, fg] = fill(q); c.fillStyle = bg; c.fillRect(X, Y, 42, 36); c.fillStyle = fg; c.font = "600 13px JetBrains Mono, monospace"; c.fillText(String(+q.toFixed(2)), X + 21, Y + 19); }); };
    const signed = (q) => [q > 0 ? "rgba(52,211,153,0.22)" : q < 0 ? "rgba(248,113,113,0.22)" : "rgba(148,163,184,0.08)", "#e2e8f0"];
    const prod = v.map((q, i) => q * k[i]), total = prod.reduce((a, b) => a + b, 0) / div;
    grid(6, "PIXELS UNDER THE KERNEL", v, (q) => [`rgb(${q},${q},${q})`, q > 130 ? "#050817" : "#e2e8f0"]); grid(196, "KERNEL", k, signed); grid(386, "PRODUCTS", prod, signed);
    c.fillStyle = "#94a3b8"; c.font = "600 20px JetBrains Mono, monospace"; c.fillText("×", 166, 80); c.fillText("=", 356, 80); c.fillText("→", 546, 80);
    c.fillStyle = "#94a3b8"; c.font = "10px JetBrains Mono, monospace"; c.fillText(div === 1 ? "THEIR SUM" : "SUM ÷ " + div, 640, 46); c.fillStyle = "#fbbf24"; c.font = "700 34px Space Grotesk, sans-serif"; c.fillText(String(Math.round(relu ? Math.max(0, total) : total)), 640, 82); c.fillStyle = "#64748b"; c.font = "10px JetBrains Mono, monospace"; c.fillText("one output pixel", 640, 112);
    if (resRef.current !== Math.round(total)) { resRef.current = Math.round(total); }
  }

  _useEffect(() => { buildSource(); convolve(); }, []);
  _useEffect(() => { convolve(); }, [kernel, norm, stride, relu, pick]);

  function setCell(i, v) { const k = kernel.slice(); k[i] = v === "" || v === "-" ? 0 : parseFloat(v); setKernel(k); setPreset("Custom"); }
  function applyPreset(name) { setKernel(PRESETS[name].slice()); setPreset(name); }

  const kSum = kernel.reduce((a, b) => a + b, 0);

  const on = { onPointerDown: (e) => setPick(window.pixelAt(e, SW, SH)), onPointerMove: (e) => { if (e.buttons || e.pointerType === "mouse") setPick(window.pixelAt(e, SW, SH)); } };
  const ow = Math.ceil(SW / stride), oh = Math.ceil(SH / stride);
  const stage = (
    <window.PixelPanes panes={[
      { label: "SOURCE: POINT AT ANY PIXEL", ref: srcRef, w: SW, h: SH, k: K, on },
      { label: "FEATURE MAP" + (kernel.reduce((a, b) => a + b, 0) === 0 && !relu ? " (MID GRAY = 0)" : ""), ref: outRef, w: SW, h: SH, k: K, on },
      { label: "HOW THE MARKED PIXEL WAS COMPUTED", ref: calcRef, w: 720, h: 150, k: 2, min: 480 },
    ]} />
  );

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// PRESETS" value={preset} onChange={applyPreset} options={Object.keys(PRESETS).map((n) => ({ value: n, label: n }))}
        help="Classic hand-made kernels. A CNN learns its own from data." />
      <div>
        <div className="t-mono-s" style={{ color: "var(--muted)", marginBottom: 8 }}>// KERNEL (editable)</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
          {kernel.map((v, i) => (
            <input key={i} type="number" value={v} onChange={e => setCell(i, e.target.value)}
              className="t-mono"
              style={{
                width: "100%", boxSizing: "border-box", textAlign: "center", padding: "8px 4px",
                borderRadius: 4, border: "1px solid var(--border)", background: "rgba(5,8,22,0.6)",
                color: "var(--white)", fontSize: 13,
              }} />
          ))}
        </div>
      </div>
      <Toggle label="// NORMALIZE (÷ sum)" checked={norm} onChange={setNorm} tone="violet"
        help="Divide the kernel by the sum of its weights so overall brightness is preserved (good for blurs). Edge/derivative kernels sum to zero and instead get a +128 offset." />
      <Slider label="// STRIDE" min={1} max={4} step={1} value={stride} onChange={setStride}
        help="How many pixels the kernel moves each time. Stride 2 halves the width and height of the output." />
      <Toggle label="// RELU" checked={relu} onChange={setRelu}
        help="Set negative answers to zero, as a CNN does after each convolution. An edge then shows only when it goes from dark to bright in the direction of the kernel." />
      <StatReadout label="OUTPUT SIZE" value={ow + " × " + oh} accent="#34d399" />
      <StatReadout label="KERNEL SUM" value={kSum} accent={kSum === 0 ? "var(--violet-lt)" : "var(--blue-lt)"} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        A convolution slides a small <b>kernel</b> over the image and, at every
        pixel, computes a weighted sum of the neighborhood. That tiny 3&times;3 grid
        of numbers is the entire operation. Change it and you change what the layer
        sees.
      </DemoP>
      <DemoUL>
        <DemoLI><b>Box</b> and <b>Gaussian</b> kernels average neighbors, which blurs.</DemoLI>
        <DemoLI><b>Sharpen</b> amplifies the center against its surround.</DemoLI>
        <DemoLI>
          <b>Sobel</b> and <b>Edge</b> kernels sum to zero, so flat regions cancel
          out and only intensity <i>changes</i> survive. That is edge detection.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This is exactly what a convolutional neural network does, except a CNN{" "}
        <i>learns</i> these kernels by gradient descent instead of you typing them.
        Edit the kernel cells and watch the feature map respond in real time.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Convolution is the core operation of the CNN era: image classification,
        object detection, segmentation, medical imaging, and the encoders inside
        many generative and multimodal models all stack learned convolutional
        filters. The key idea is <b>weight sharing</b>. One small kernel scans the
        entire image, which gives translation invariance and dramatically fewer
        parameters than a fully connected layer.
      </DemoP>
      <DemoP>
        What you type by hand here, a CNN <i>learns</i> by backprop, and the same
        sliding-window idea keeps reappearing:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Early layers reliably converge to edge and texture detectors that look a
          lot like Sobel, while deeper layers compose them into parts and whole
          objects.
        </DemoLI>
        <DemoLI>1-D convolutions do the same job on audio and other signals.</DemoLI>
        <DemoLI>
          Even the patch embedding of a Vision Transformer is just a strided
          convolution.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Convolution Lab"
      subtitle="One small grid of numbers slides over an image. Point at any pixel to see the arithmetic behind it."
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
  read: "Point at any pixel. The strip at the bottom shows the nine pixels under the kernel, the nine products and their sum. That one number is the pixel in the feature map.",
  tries: [
    { ask: "Sobel X is on. Which sides of the black rectangle show up?",
      set: { "// PRESETS": "Sobel X" }, do: [], after: 400, check: ["KERNEL SUM = 0"],
      see: "Only the left and right ones. One is black and one is white, and the horizontal sides are missing.",
      why: "The kernel subtracts the left column from the right one. Along a horizontal edge both columns are the same, so they cancel." },
    { ask: "Try the box blur. Why is the picture almost all white?",
      set: { "// PRESETS": "Box Blur" }, do: [], after: 400, check: ["KERNEL SUM = 9"],
      see: "Nine pixels are added up, so the result is nine times too bright. Switch on normalize to repair it.",
      why: "The kernel sum is the gain on flat areas: 9 makes them brighter, 1 keeps them, 0 removes them." },
    { ask: "Move the kernel 3 pixels at a time.",
      set: { "// STRIDE": 3 }, do: [], after: 400, check: ["OUTPUT SIZE has 60"],
      see: "The output has a third of the width and height, with coarser steps.",
      why: "There are fewer positions, so fewer outputs. CNNs shrink their feature maps this way, which also lets later layers see more of the picture." },
  ],
  math: [String.raw`(I*K)[y,x]=\sum_{i,j}I[y+i,\,x+j]\,K[i,j]`, "Multiply the patch by the kernel and add up. Strictly this is cross-correlation, because the kernel is not flipped. Deep learning libraries do the same."],
  trap: "Forgetting the output size formula: (W − K + 2P) / S + 1, rounded down. It is among the most common small questions about CNNs.",
  say: "A convolution uses the same small kernel at every position. That gives few parameters and means a pattern is found wherever it appears. A 3 by 3 kernel on RGB has 27 weights and a bias per filter. Stacking two 3 by 3 layers sees 5 by 5 pixels with fewer weights and an extra nonlinearity.",
};

window.mountDemo(<ConvolutionDemo />);
