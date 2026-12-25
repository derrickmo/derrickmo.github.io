// demos/morphological-ops.jsx — binary morphology. A noisy binary image is
// transformed by erosion / dilation / opening / closing / gradient with a chosen
// structuring element. Real set operations on the pixel grid: erode keeps a
// pixel only if the whole SE fits inside the foreground; dilate keeps it if the
// SE touches any foreground; opening (erode then dilate) removes specks; closing
// (dilate then erode) fills holes; gradient = dilate minus erode = the boundary.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup,
} = window;

const W = 720, H = 362, GW = 48, GH = 34;
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function makeImage(seed, noise) {
  const rng = mulberry32(seed), img = Array.from({ length: GH }, () => new Array(GW).fill(0));
  // a couple of filled blobs + a thin bridge
  const blobs = [{ cx: 16, cy: 17, r: 8 }, { cx: 33, cy: 15, r: 6 }];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    for (const b of blobs) if ((x - b.cx) ** 2 + (y - b.cy) ** 2 < b.r * b.r) img[y][x] = 1;
    if (y > 14 && y < 18 && x > 16 && x < 33) img[y][x] = 1; // bridge
  }
  const clean = img.map((r) => r.slice());
  // salt-and-pepper noise
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { if (rng() < noise) img[y][x] = img[y][x] ? 0 : 1; }
  return { img, clean };
}
// number of separate objects, by flooding from each unvisited pixel
function objects(g) {
  const seen = g.map((r) => r.map(() => 0)); let n = 0;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { if (!g[y][x] || seen[y][x]) continue; n++; const st = [[x, y]]; seen[y][x] = 1; while (st.length) { const [a, b] = st.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = a + dx, Y = b + dy; if (X >= 0 && Y >= 0 && X < GW && Y < GH && g[Y][X] && !seen[Y][X]) { seen[Y][X] = 1; st.push([X, Y]); } } } }
  return n;
}
function seOffsets(size, cross) {
  const off = []; const r = size;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (cross && Math.abs(dx) + Math.abs(dy) > r) continue; off.push([dx, dy]); }
  return off;
}
function erode(img, off) {
  const out = Array.from({ length: GH }, () => new Array(GW).fill(0));
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { let all = 1; for (const [dx, dy] of off) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || !img[ny][nx]) { all = 0; break; } } out[y][x] = all; }
  return out;
}
function dilate(img, off) {
  const out = Array.from({ length: GH }, () => new Array(GW).fill(0));
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { let any = 0; for (const [dx, dy] of off) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && img[ny][nx]) { any = 1; break; } } out[y][x] = any; }
  return out;
}

function MorphologicalOpsDemo() {
  const canvasRef = _useRef(null);
  const dprRef = _useRef(1);
  const [op, setOp] = _useState("open");
  const [seSize, setSeSize] = _useState(1);
  const [cross, setCross] = _useState(false);
  const [noise, setNoise] = _useState(0.05);
  const [seed, setSeed] = _useState(3);
  const [, setTick] = _useState(0);
  const metricRef = _useRef({ before: 0, after: 0 });

  function compute() {
    const { img, clean } = makeImage(seed, noise), off = seOffsets(seSize, cross);
    let out;
    if (op === "erode") out = erode(img, off);
    else if (op === "dilate") out = dilate(img, off);
    else if (op === "open") out = dilate(erode(img, off), off);
    else if (op === "both") { const o = dilate(erode(img, off), off); out = erode(dilate(o, off), off); }
    else if (op === "close") out = erode(dilate(img, off), off);
    else { const d = dilate(img, off), e = erode(img, off); out = d.map((row, y) => row.map((v, x) => v - e[y][x])); }
    let before = 0, after = 0; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { before += img[y][x]; after += out[y][x] > 0 ? 1 : 0; }
    const wrong = (g) => { let n = 0; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if ((g[y][x] > 0) !== (clean[y][x] > 0)) n++; return n; };
    metricRef.current = { before, after, w0: wrong(img), w1: op === "gradient" ? null : wrong(out), n0: objects(img), n1: objects(out) };
    return { img, out };
  }

  function draw() {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const { img, out } = compute();
    const px = 7.2, cw = GW * px, ch = GH * px, x2 = W - cw;
    const panel = (ox, title, f) => { ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = "left"; ctx.fillText(title, ox, 12); ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.lineWidth = 1; ctx.strokeRect(ox, 22, cw, ch); for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const col = f(x, y); if (col) { ctx.fillStyle = col; ctx.fillRect(ox + x * px, 22 + y * px, px - 0.6, px - 0.6); } } };
    panel(0, "INPUT, WITH NOISE", (x, y) => (img[y][x] ? "#a78bfa" : null));
    panel(x2, "RESULT", (x, y) => (out[y][x] > 0 ? (img[y][x] ? "#60a5fa" : "#34d399") : img[y][x] ? "rgba(248,113,113,0.35)" : null));
    // the element, drawn at the same scale as the pictures
    const off = seOffsets(seSize, cross), z = 14, sy = 22 + ch + 24; ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillText("THE ELEMENT", 0, sy + 4);
    for (let dy = -seSize; dy <= seSize; dy++) for (let dx = -seSize; dx <= seSize; dx++) { ctx.fillStyle = off.some(o => o[0] === dx && o[1] === dy) ? "#fbbf24" : "rgba(255,255,255,0.08)"; ctx.fillRect(74 + (dx + seSize) * z, sy - 8 + (dy + seSize) * z * 0.72, z - 1, z * 0.72 - 1); }
    ctx.fillStyle = "#94a3b8"; ctx.fillText({ erode: "Keep a pixel only if the whole element fits inside the shape.", dilate: "Keep a pixel if the element touches the shape anywhere.", open: "Erode, then dilate: small specks and thin parts disappear.", close: "Dilate, then erode: small holes and gaps are filled.", both: "Open, then close: first the specks, then the holes.", gradient: "Dilated minus eroded: what is left is the outline." }[op], 210, sy + 4);
  }

  _useEffect(() => {
    const cv = canvasRef.current;
    dprRef.current = window.sizeCanvas(cv, W, H);
    draw();
  }, []);
  _useEffect(() => { setTick(v => v + 1); draw(); }, [op, seSize, cross, noise, seed]);

  const m = metricRef.current;
  const stage = (<canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />);

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// OPERATION" value={op} onChange={setOp}
        options={[{ value: "erode", label: "Erode" }, { value: "dilate", label: "Dilate" }, { value: "open", label: "Open" }, { value: "close", label: "Close" }, { value: "both", label: "Open + close" }, { value: "gradient", label: "Gradient" }]}
        help="Erode shrinks foreground (keep a pixel only if the whole element fits inside it); Dilate grows it. Open = erode then dilate (removes small specks); Close = dilate then erode (fills small holes); Gradient = dilate minus erode = the object outline." />
      <SegmentedControl label="// ELEMENT SHAPE" value={cross ? "cross" : "square"} onChange={v => setCross(v === "cross")}
        options={[{ value: "square", label: "Square" }, { value: "cross", label: "Cross" }]}
        help="The structuring element (shown bottom-left): the neighborhood the operation probes with. A cross (4-connected) is gentler on diagonals than a full square (8-connected)." />
      <Slider label="// ELEMENT SIZE" min={1} max={3} step={1} value={seSize} onChange={setSeSize}
        help="Radius of the structuring element (1 = 3x3, 2 = 5x5, 3 = 7x7). Bigger elements remove or fill larger features." />
      <Slider label="// NOISE" min={0} max={0.2} step={0.01} value={noise} onChange={setNoise}
        help="Salt-and-pepper noise added to the binary image. Opening cleans the white specks; closing fills the black holes, the classic denoising use of morphology." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setSeed(s => s + 1)} primary>RESAMPLE</DemoButton>
        <DemoButton onClick={() => { setOp("open"); setSeSize(1); setNoise(0.05); }}>RESET</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="WRONG PIXELS BEFORE" value={m.w0 ?? "-"} accent="#f87171" />
        <StatReadout label="WRONG PIXELS AFTER" value={m.w1 ?? "-"} accent="#34d399" />
        <StatReadout label="OBJECTS BEFORE" value={m.n0 ?? "-"} accent="#a78bfa" />
        <StatReadout label="OBJECTS AFTER" value={m.n1 ?? "-"} accent="#60a5fa" />
      </div>
      <Legend items={[
        { color: "#60a5fa", label: "kept" }, { color: "#34d399", label: "added" }, { color: "#f87171", label: "removed" },
      ]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        Morphology treats a binary image as a <b>set</b> of foreground pixels and
        reshapes it by probing with a small <b>structuring element</b>. Two
        primitives, and everything else is built from them:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Erosion</b> keeps a pixel only if the element fits entirely inside the
          foreground there. It shrinks shapes and deletes thin protrusions and specks.
        </DemoLI>
        <DemoLI>
          <b>Dilation</b> keeps a pixel if the element touches any foreground. It
          grows shapes and bridges gaps.
        </DemoLI>
        <DemoLI>
          The combinations are where it gets useful: <b>Opening</b> (erode then
          dilate) wipes out small white noise while keeping big shapes their original
          size, <b>Closing</b> (dilate then erode) fills small black holes and joins
          nearby pieces, and <b>Gradient</b> (dilation minus erosion) leaves just the
          one-pixel <b>outline</b>.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Add noise and toggle Open against Close to watch each clean a different kind
        of speck, then grow the element to see it erase larger features.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Morphological operations are the cleanup crew of classical computer vision: after a
        <a href={`${window.__DM_BASE || "../../"}visualize/edge-detection/`}> threshold or segmentation</a> you
        almost always open/close the mask to remove noise and fill holes before measuring objects. They power
        OCR preprocessing, medical-image masks, document binarization, defect detection, and the connected-
        component analysis behind blob counting. They're also the discrete cousin of the
        <a href={`${window.__DM_BASE || "../../"}visualize/watershed/`}> distance transform</a> used in watershed segmentation.
      </DemoP>
      <DemoP>
        The deeper idea generalizes: erosion and dilation are <b>min</b> and <b>max</b> filters over a neighborhood, the non-linear order-statistic counterparts to the linear
        <a href={`${window.__DM_BASE || "../../"}visualize/convolution/`}> convolution</a> that dominates deep vision.
        That min/max-pooling intuition carries straight into CNNs, and grayscale morphology extends the same
        operations to continuous images. Simple set logic, but it remains a first-reach tool whenever a mask
        needs tidying.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Morphological Operations"
      subtitle="Clean up a noisy mask with two moves, shrink and grow. The order decides what gets repaired."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/advanced-cv/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: a noisy shape. Right: the result. Blue pixels were kept, faint red ones removed, green ones added. The amber grid is the element that is moved over the picture.",
  tries: [
    { ask: "Open is on. What does it repair, and what not?",
      set: { "// OPERATION": "Open" }, do: [], after: 300, check: ["OBJECTS AFTER < 5", "WRONG PIXELS AFTER < 40"],
      see: "All loose specks are gone: 57 objects become 1. The holes inside the shape are still there, or even a bit larger.",
      why: "Erosion deletes everything smaller than the element. The dilation then restores the size of what survived." },
    { ask: "Use Close alone on the same noise.",
      set: { "// OPERATION": "Close" }, do: [], after: 300, check: ["WRONG PIXELS AFTER > 60"],
      see: "The holes are filled, but the specks have grown together into larger blobs.",
      why: "Dilation comes first and makes noise bigger. Order matters: remove the specks first, then fill the holes. Try Open + close." },
    { ask: "Open again with a larger element of size 2.",
      set: { "// OPERATION": "Open", "// ELEMENT SIZE": 2 }, do: [], after: 300, check: ["OBJECTS AFTER = 2"],
      see: "The bridge breaks and there are two separate objects.",
      why: "The bridge is 3 pixels wide and the element is 5. That is an error if the bridge was real, and useful if you want to count touching cells." },
  ],
  math: [String.raw`A\circ B=(A\ominus B)\oplus B,\qquad A\bullet B=(A\oplus B)\ominus B`, "Opening is erosion followed by dilation. Closing is the reverse. ⊖ shrinks a shape and ⊕ grows it."],
  trap: "Picking the element size by eye on one picture. It is measured in pixels, so the right size changes with the resolution.",
  say: "Erosion shrinks, dilation grows. Opening removes small objects, closing fills small holes. I use them mostly to clean up masks from a segmentation model before counting or measuring. Doing an operation twice with opening changes nothing the second time: it is idempotent.",
};

window.mountDemo(<MorphologicalOpsDemo />);
