// demos/saliency.jsx — saliency maps via input gradients.
//
// Train a small pixel classifier (8x8 -> 16 -> 1) to tell a VERTICAL bar from a
// HORIZONTAL bar. For any input image, the saliency map is the gradient of the
// predicted logit with respect to each input pixel: |∂z/∂x_k|, computed by
// backpropagating all the way to the input. Bright pixels are the ones that, if
// nudged, would change the decision most — so the map lights up the bar that
// drives the class. Paint the left grid and watch the explanation update live.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Slider, Toggle, TextField,
} = window;

const W = 720, H = 430, G = 8, NP = G * G, MARK = 7, sigmoid = (v) => 1 / (1 + Math.exp(-v)), BLUE = "#60a5fa", AMBER = "#fbbf24";
function picture(r, up, mark) { const x = Array.from({ length: NP }, () => 0.25 * r()), k = 1 + ((r() * 6) | 0), a = (r() * 3) | 0, n = 4 + ((r() * 3) | 0); for (let i = a; i < Math.min(G, a + n); i++) x[up ? i * G + k : k * G + i] = 0.6 + 0.4 * r(); if (mark) x[MARK] = 1; return x; }
// 500 small steps on fresh pictures. With the mark, every upright bar has a bright dot in the corner.
function trainNet(cheat, seed) {
  const r = window.repeatableRandom(seed), net = window.tinyNet([NP, 16, 1], r); for (let s = 0; s < 500; s++) { for (let b = 0; b < 16; b++) { const y = r() < 0.5 ? 1 : 0; net.back([sigmoid(net.run(picture(r, y, cheat && y))[0]) - y]); } net.step(0.005, 16); }
  const acc = (f) => { let ok = 0; for (let i = 0; i < 1000; i++) { const y = i % 2; ok += (net.run(picture(r, y, f(y)))[0] > 0) === !!y; } return ok / 1000; }; return { net, train: acc((y) => cheat && y), clean: acc(() => false) };
}
const grad = (net, x) => { net.run(x); const g = [...net.back([1])]; net.clear(); return g; };
const MAPS = {
  gradient: { label: "Gradient", f: (net, x) => grad(net, x).map(Math.abs) },
  times: { label: "Gradient × pixel", f: (net, x) => grad(net, x).map((g, i) => g * x[i]) },
  path: { label: "Integrated gradients", f: (net, x) => { const s = new Array(NP).fill(0); for (let k = 0; k < 20; k++) grad(net, x.map((v) => v * (k + 0.5) / 20)).forEach((g, i) => { s[i] += g * x[i] / 20; }); return s; } },
  cover: { label: "Cover each pixel", f: (net, x) => { const y = net.run(x)[0]; return x.map((_, i) => y - net.run(x.map((v, j) => (j === i ? 0 : v)))[0]); } },
};

function SaliencyDemo() {
  const canvasRef = _useRef(null), pen = _useRef(null);
  const [cheat, setCheat] = _useState(false);
  const [map, setMap] = _useState("gradient");
  const [seed, setSeed] = _useState(3);
  const [x, setX] = _useState(() => picture(window.repeatableRandom(8), 1, false));
  const [n, setN] = _useState(20);
  const m = _useMemo(() => trainNet(cheat, seed), [cheat, seed]), y = m.net.run(x)[0], p = sigmoid(y), s = MAPS[map].f(m.net, x), sum = s.reduce((a, v) => a + Math.abs(v), 0) || 1, corner = Math.abs(s[MARK]) / sum, fresh = (up, mark) => { setX(picture(window.repeatableRandom(n), up, mark)); setN(n + 1); };

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); }, c = 40;
    write("THE PICTURE. DRAW ON IT", 0, 11); write("WHAT THE MAP HIGHLIGHTS", 400, 11); x.forEach((v, i) => { const q = Math.round(18 + 225 * v); ctx.fillStyle = `rgb(${q},${q},${Math.min(255, q + 8)})`; ctx.fillRect((i % G) * c, 20 + ((i / G) | 0) * c, c - 1.5, c - 1.5); });
    const top = Math.max(1e-6, ...s.map(Math.abs)); s.forEach((v, i) => { const a = Math.abs(v) / top; ctx.fillStyle = "rgba(148,163,184,0.08)"; ctx.fillRect(400 + (i % G) * c, 20 + ((i / G) | 0) * c, c - 1.5, c - 1.5); ctx.fillStyle = v >= 0 ? `rgba(251,191,36,${a})` : `rgba(192,132,252,${a})`; ctx.fillRect(400 + (i % G) * c, 20 + ((i / G) | 0) * c, c - 1.5, c - 1.5); }); if (cheat) for (const o of [0, 400]) { ctx.strokeStyle = "#f87171"; ctx.lineWidth = 2; ctx.strokeRect(o + 7 * c - 1, 19, c, c); }
    ctx.strokeStyle = "rgba(148,163,184,0.6)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(338, 178); ctx.lineTo(382, 178); ctx.lineTo(375, 173); ctx.moveTo(382, 178); ctx.lineTo(375, 183); ctx.stroke();
    write("lying", 0, 372, AMBER, "11px JetBrains Mono, monospace"); write("upright", W, 372, BLUE, "11px JetBrains Mono, monospace", "right"); ctx.fillStyle = "rgba(148,163,184,0.14)"; ctx.fillRect(60, 360, W - 130, 16); const mid = 60 + (W - 130) / 2, X = 60 + (W - 130) * p; ctx.fillStyle = p > 0.5 ? BLUE : AMBER; ctx.fillRect(Math.min(mid, X), 360, Math.abs(X - mid), 16); ctx.fillStyle = "#fff"; ctx.fillRect(mid - 1, 356, 2, 24); write(`The network says: ${p > 0.5 ? "upright" : "lying"}, ${Math.round(100 * Math.max(p, 1 - p))}% sure`, W / 2 - 5, 402, "#e2e8f0", "600 13px JetBrains Mono, monospace", "center");
  });
  const draw = (e) => { if (pen.current === null) return; const [a, b] = window.pixelAt(e, W, H), i = Math.floor(a / 40), j = Math.floor((b - 20) / 40); if (i < 0 || j < 0 || i >= G || j >= G) return; if (pen.current < 0) pen.current = x[j * G + i] > 0.4 ? 0 : 1; const v = pen.current; setX((o) => o.map((q, k) => (k === j * G + i ? v : q))); };

  const stage = <canvas ref={canvasRef} onPointerDown={(e) => { pen.current = -1; e.currentTarget.setPointerCapture(e.pointerId); draw(e); }} onPointerMove={draw} onPointerUp={() => { pen.current = null; }} onPointerCancel={() => { pen.current = null; }} style={{ maxWidth: "100%", borderRadius: 4, cursor: "crosshair", touchAction: "none" }} />;
  const pct = (v) => Math.round(v * 100) + "%";
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// MAP" value={map} onChange={setMap} options={Object.entries(MAPS).map(([value, o]) => ({ value, label: o.label }))} />
      <Toggle label="// A HIDDEN MARK IN THE TRAINING PICTURES" checked={cheat} onChange={setCheat} help="In training, every upright bar also has a bright dot in the upper right corner." />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => fresh(1, false)} primary>UPRIGHT BAR</DemoButton>
        <DemoButton onClick={() => fresh(0, false)}>LYING BAR</DemoButton>
        <DemoButton onClick={() => fresh(0, true)}>LYING BAR WITH MARK</DemoButton>
        <DemoButton onClick={() => setX(new Array(NP).fill(0))} tone="violet">CLEAR</DemoButton>
      </div>
      <DemoButton onClick={() => setSeed((v) => v + 1)}>TRAIN AGAIN</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="THE NETWORK SAYS" value={p > 0.5 ? "upright" : "lying"} accent={p > 0.5 ? BLUE : AMBER} />
        <StatReadout label="MAP ON THE CORNER PIXEL" value={pct(corner)} accent={corner > 0.15 ? "#f87171" : "#94a3b8"} />
        <StatReadout label="RIGHT IN TRAINING" value={pct(m.train)} accent="#94a3b8" />
        <StatReadout label="RIGHT ON CLEAN PICTURES" value={pct(m.clean)} accent={m.clean > 0.9 ? "#34d399" : "#f87171"} />
      </div>
      <Legend items={[{ color: AMBER, label: "speaks for upright, or strong effect" }, { color: "#c084fc", label: "speaks against it" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Which pixels made the network decide this way? A <b>saliency map</b> asks how much the
        output would change if a pixel changed a little. This is the gradient, and one backward
        pass gives it for all pixels at once.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The plain gradient shows where the network is <b>sensitive</b>, even on dark pixels
          that say nothing in this picture.
        </DemoLI>
        <DemoLI>
          Multiplying by the pixel, or covering one pixel after the other, shows what{" "}
          <b>this</b> decision is based on.
        </DemoLI>
        <DemoLI>
          Such maps can reveal <b>cheating</b>: a network that looks at a mark in the corner
          instead of at the bar.
        </DemoLI>
      </DemoUL>
      <DemoP>
        That is more than a trick. An X-ray network once recognized the hospital by the label in
        the corner, not the disease. Its test results were excellent, because the test pictures
        had the same labels. A look at the map would have shown it.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Saliency maps (Simonyan et al., 2013) are the gradient-based branch of
        explainability for vision and any differentiable model, the image-space
        sibling of the game-theoretic{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/shap/`} style={{ color: "#a855f7" }}>SHAP</a>{" "}
        attributions for tabular features. They are cheap, one backward pass, and
        intuitive, and they underpin a family: Grad-CAM uses gradients at a conv
        layer, Integrated Gradients averages along a path from a baseline, SmoothGrad
        averages over noised inputs, and guided backprop filters the signal.
      </DemoP>
      <DemoP>The caveats matter for trust:</DemoP>
      <DemoUL>
        <DemoLI>
          Raw gradients are noisy and can fail sanity checks. Some "explanations"
          barely change when the model is randomized.
        </DemoLI>
        <DemoLI>
          A saliency map shows what the model is sensitive to, not whether its
          reasoning is correct or causal.
        </DemoLI>
        <DemoLI>
          That is why it sits alongside{" "}
          <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>calibration</a>{" "}
          and SHAP in the trustworthy-ML toolkit rather than standing alone. An
          attribution is a hypothesis about the model, to be checked.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Saliency Maps"
      subtitle="Which pixels does the network really look at?"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/ml-theory/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Left is the picture. You can draw on it.","Right is the map: bright pixels matter most for the answer.","The bar below shows what the network says and how sure it is."],
  tries: [
    { ask: "What does the plain gradient show?",
      set: { "// MAP": "Gradient", "// A HIDDEN MARK IN THE TRAINING PICTURES": false }, do: ["UPRIGHT BAR"], after: 600, check: ["THE NETWORK SAYS = upright", "RIGHT ON CLEAN PICTURES > 90"],
      see: "Many pixels light up, also dark ones far away from the bar.",
      why: "The gradient asks what would change the answer. A bright pixel in the wrong place would change it as well." },
    { ask: "What is this answer based on?",
      set: { "// MAP": "Integrated gradients", "// A HIDDEN MARK IN THE TRAINING PICTURES": false }, do: ["UPRIGHT BAR"], after: 600, check: ["THE NETWORK SAYS = upright"],
      see: "Now the strongest pixels lie on the bar itself.",
      why: "This map follows the way from a black picture to this one and adds up what each pixel contributes. Dark pixels contribute little." },
    { ask: "Can a map reveal a cheat?",
      set: { "// MAP": "Cover each pixel", "// A HIDDEN MARK IN THE TRAINING PICTURES": true }, do: ["LYING BAR WITH MARK"], after: 600, check: ["THE NETWORK SAYS = upright", "MAP ON THE CORNER PIXEL > 30", "RIGHT ON CLEAN PICTURES < 65"],
      see: "The bar is lying, but the network says upright. The map shows why: it looks at the corner.",
      why: "In training, the mark always came with upright bars. It was the easiest clue, so the network learned it. In training it was right every time." },
  ],
  math: [String.raw`S_i = \left|\frac{\partial f(x)}{\partial x_i}\right|, \qquad \text{IG}_i = x_i \int_0^1 \frac{\partial f(\alpha x)}{\partial x_i}\, d\alpha`, "The gradient S is sensitivity at one point. Integrated gradients add it up on the way from black (α = 0) to the picture (α = 1), and their sum is exactly the change of the output."],
  trap: "Taking a pretty map as proof that the network works as it should. Some methods give nearly the same map for a network with random weights.",
  say: "Test the test: shuffle the weights or labels and see whether the map changes. Networks take shortcuts if the data offers them. The best check is a test set without the shortcut.",
};

window.mountDemo(<SaliencyDemo />);
