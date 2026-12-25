// demos/attention-rollout.jsx — attention rollout (Abnar & Zuidema, 2020).
//
// A single layer's attention only tells you where a token looked one hop back.
// To see what an output token ultimately draws from the *input*, you compose
// attention across layers, accounting for residual connections:
//     Â_l = 0.5·A_l + 0.5·I  (residual mixes in the token's own value),
//     R   = Â_L · … · Â_2 · Â_1.
// Row i of R is token i's rolled-up attribution back to every input token. We run
// real toy attention (softmax of QKᵀ on small random embeddings, a couple of
// tokens made salient) and compare a query token's last-layer attention to its
// rollout — the rollout spreads credit to the true upstream sources.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const W = 720, H = 470;
const TOKENS = ["[CLS]", "the", "cat", "sat", "on", "mat", "."], N = TOKENS.length, MAXL = 6;
const matmul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
const eye = () => TOKENS.map((_, i) => TOKENS.map((_, j) => +(i === j)));

// Attention maps with one planted route: in three steps "cat" is copied to "sat", then to "on", then to [CLS].
// All other words mostly look at themselves.
// gain: how large the vector is that each word hands over. Attention weights do not show this number.
function makeNet(seed, layers, uneven) {
  const r = window.repeatableRandom(seed), A = [], G = [], ROUTE = [[0, 4], [4, 3], [3, 2]], hop = (l, i) => { const h = ROUTE[layers - 1 - l]; return h && h[0] === i ? h[1] : i; };
  for (let l = 0; l < layers; l++) {
    A.push(TOKENS.map((_, i) => { const e = TOKENS.map((_, j) => Math.exp(r() * 1.6 + (hop(l, i) === j ? 3.6 : 0))), z = e.reduce((a, b) => a + b, 0); return e.map((v) => v / z); }));
    G.push(TOKENS.map(() => Math.exp((r() - 0.5) * 4.4 * uneven)));
  }
  return { A, G };
}
const mixIn = (A, w, g) => A.map((r, i) => r.map((v, j) => w * v * (g ? g[j] : 1) + (i === j ? 1 - w : 0)));
const norm = (r) => { const s = r.reduce((a, b) => a + b, 0); return r.map((v) => v / s); };
function corr(a, b) { const m = 1 / N; let x = 0, y = 0, z = 0; for (let i = 0; i < N; i++) { x += (a[i] - m) * (b[i] - m); y += (a[i] - m) ** 2; z += (b[i] - m) ** 2; } return x / Math.sqrt(y * z + 1e-12); }

function AttentionRolloutDemo() {
  const canvasRef = _useRef(null);
  const [layers, setLayers] = _useState(4);
  const [sel, setSel] = _useState(0);
  const [w, setW] = _useState(0.8);
  const [uneven, setUneven] = _useState(0);
  const [seed, setSeed] = _useState(3);
  const { hats, last, roll, truth } = _useMemo(() => {
    const { A, G } = makeNet(seed, layers, uneven), hats = A.map((a) => mixIn(a, w)), R = hats.reduce((R, a) => matmul(a, R), eye()), Tr = A.reduce((R, a, l) => matmul(mixIn(a, w, G[l]), R), eye());
    return { hats, last: A[layers - 1][sel], roll: norm(R[sel]), truth: norm(Tr[sel]) };
  }, [seed, layers, uneven, w, sel]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "middle"; ctx.fillText(s, x, y); };
    const x0 = 62, cw = (W - x0) / N, X = (j) => x0 + (j + 0.5) * cw, top = 34, bot = 268, Y = (l) => bot - (l / layers) * (bot - top);
    write(`WHERE THE OUTPUT OF "${TOKENS[sel]}" COMES FROM. THICK LINES CARRY MORE`, 0, 7);
    // follow the share backward through the layers
    let flow = TOKENS.map((_, i) => +(i === sel)); const nodes = [flow];
    for (let l = layers; l > 0; l--) { const h = hats[l - 1], next = new Array(N).fill(0); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const f = flow[i] * h[i][j]; next[j] += f; if (f > 0.004) { ctx.strokeStyle = `rgba(168,85,247,${Math.min(1, 0.15 + f * 2.4)})`; ctx.lineWidth = Math.max(0.6, f * 22); ctx.beginPath(); ctx.moveTo(X(i), Y(l)); ctx.lineTo(X(j), Y(l - 1)); ctx.stroke(); } } flow = next; nodes.push(flow); }
    nodes.forEach((f, k) => { const l = layers - k; write(l === 0 ? "input" : l === layers ? "output" : "layer " + l, 0, Y(l)); f.forEach((v, j) => { ctx.fillStyle = "#0a1022"; ctx.strokeStyle = v > 0.004 ? "#c084fc" : "rgba(148,163,184,0.3)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(X(j), Y(l), 5 + 9 * Math.sqrt(v), 0, 7); ctx.fill(); ctx.fillStyle = `rgba(168,85,247,${Math.min(1, v * 1.6)})`; ctx.fill(); ctx.stroke(); }); });
    // three answers to the same question
    const y0 = 446, h = 128, mx = Math.max(...last, ...roll, ...truth); write("WHICH INPUT WORDS MATTER, ACCORDING TO THREE METHODS", 0, 298);
    TOKENS.forEach((t, j) => { write(t, X(j), y0 + 12, "#e2e8f0", "12px JetBrains Mono, monospace", "center"); [[last, "#94a3b8"], [roll, "#a855f7"], [truth, "#34d399"]].forEach(([d, c], k) => { const v = d[j] / mx * h; ctx.fillStyle = c; ctx.fillRect(X(j) - 30 + k * 21, y0 - v, 18, v); if (d[j] > 0.03) write(Math.round(d[j] * 100), X(j) - 21 + k * 21, y0 - v - 7, c, undefined, "center"); }); });
  }, [hats, last, roll, truth, sel]);

  const topOf = (d) => TOKENS[d.indexOf(Math.max(...d))];
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// LAYERS" min={1} max={MAXL} step={1} value={layers} onChange={setLayers} tone="violet" help="How many attention layers the word passes through." />
      <SegmentedControl label="// EXPLAIN THE OUTPUT OF" value={String(sel)} onChange={(v) => setSel(+v)} options={[0, 2, 4, 5].map((i) => ({ value: String(i), label: TOKENS[i] }))}
        help="The word whose final vector is traced back. [CLS] is the one a classifier reads." />
      <Slider label="// ATTENTION SHARE" min={0.1} max={0.9} step={0.1} value={w} onChange={setW}
        help="How much of each layer's output comes from attention. The rest is the skip connection, which keeps the word itself." />
      <Slider label="// UNEVEN VALUES" min={0} max={1} step={0.1} value={uneven} onChange={setUneven} tone="violet"
        help="How much the size of the handed-over vectors varies. Attention weights do not show it, and rollout ignores it." />
      <DemoButton onClick={() => setSeed((s) => s + 1)} primary>NEW WEIGHTS</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="LAST LAYER POINTS TO" value={topOf(last)} accent="#94a3b8" />
        <StatReadout label="ROLLOUT POINTS TO" value={topOf(roll)} accent="#c084fc" />
        <StatReadout label="LAST LAYER AGREES WITH THE TRUTH" value={corr(last, truth).toFixed(2)} accent="#94a3b8" />
        <StatReadout label="ROLLOUT AGREES WITH THE TRUTH" value={corr(roll, truth).toFixed(2)} accent="#c084fc" />
      </div>
      <Legend items={[{ color: "#94a3b8", label: "last layer only" }, { color: "#a855f7", label: "rollout" }, { color: "#34d399", label: "true effect" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Reading a single attention layer is misleading. It shows where a token looked
        one step back, not what it ultimately depends on in the input. By layer 4 the
        representation of a token is a blend of blends of blends. Attention rollout
        composes the layers, multiplying their attention matrices, to trace that flow
        all the way back to the input tokens. The upper picture shows this flow.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The gray bar is what you get from the <b>last layer</b> alone.
        </DemoLI>
        <DemoLI>
          The violet bar is <b>rollout</b>. It also counts the skip connections, which
          carry every word past the attention.
        </DemoLI>
        <DemoLI>
          The green bar is the <b>true effect</b>. This little network is linear, so we
          can calculate exactly how much each input word contributes.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Rollout is exact as long as all words hand over vectors of the same size. In real
        models they do not, and there are also MLP layers in between. Then rollout is only
        an estimate.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Attention rollout (Abnar and Zuidema, 2020) is a standard transformer
        interpretability tool, a quick and training-free way to turn a stack of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/attention/`} style={{ color: "#a855f7" }}>attention</a>{" "}
        maps into a single input-token attribution, widely used to visualize what a
        ViT or BERT looked at. It is the attention-flow cousin of gradient-based{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/saliency/`} style={{ color: "#a855f7" }}>saliency</a>{" "}
        and of the SHAP attributions for tabular models.
      </DemoP>
      <DemoP>The caveats are real and well documented:</DemoP>
      <DemoUL>
        <DemoLI>
          Attention weights are not faithful explanations on their own. Attention is
          not explanation.
        </DemoLI>
        <DemoLI>
          Rollout averages over heads and ignores the value and MLP transformations,
          and it can wash out signal in deep models.
        </DemoLI>
        <DemoLI>
          Attention-flow, a max-flow variant, and gradient-weighted rollout sharpen
          it. Like every attribution here it is a hypothesis about the model, useful
          for intuition rather than a guarantee.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Attention Rollout"
      subtitle="The last layer points at one word, but the information came from somewhere else. Trace it back."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/transformers/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: follow the lines from the output down to the input. Thick lines carry more. Bottom: three answers to the question of which input words mattered. The green one is exact.",
  tries: [
    { ask: "The last layer looks at “on”. Is that the word that counts?",
      set: { "// LAYERS": 4, "// EXPLAIN THE OUTPUT OF": "[CLS]", "// ATTENTION SHARE": 0.8, "// UNEVEN VALUES": 0 }, do: [], after: 300, check: ["LAST LAYER POINTS TO = on", "ROLLOUT POINTS TO = cat"],
      see: "No, it is “cat”. Its content was handed on from word to word.",
      why: "In the last layer the position “on” no longer contains just “on”. It has collected from “sat”, which had collected from “cat”." },
    { ask: "Use a single layer.",
      set: { "// LAYERS": 1, "// EXPLAIN THE OUTPUT OF": "[CLS]", "// ATTENTION SHARE": 0.8, "// UNEVEN VALUES": 0 }, do: [], after: 300, check: ["LAST LAYER POINTS TO = on", "ROLLOUT POINTS TO = on"],
      see: "Now both agree.",
      why: "With one layer there is no detour. The deeper the model, the less a single attention map tells you about the input." },
    { ask: "Make the values uneven.",
      set: { "// LAYERS": 4, "// EXPLAIN THE OUTPUT OF": "[CLS]", "// ATTENTION SHARE": 0.8, "// UNEVEN VALUES": 1 }, do: [], after: 300, check: ["ROLLOUT AGREES WITH THE TRUTH < 0.95"],
      see: "Rollout stays the same, but the true effect changes. They no longer match.",
      why: "What arrives is weight times value. A word with a small weight and a large value can matter most. Rollout looks at the weights only." },
  ],
  math: [String.raw`R=\hat A_L\cdots\hat A_2\,\hat A_1,\qquad \hat A_l=w A_l+(1-w)I`, "Multiply the attention maps of all layers. The identity I stands for the skip connection, which keeps each word where it is."],
  trap: "Presenting attention maps to customers as an explanation. They show where the model looked, not why it decided. Check by removing the word and measuring the change.",
  say: "Raw attention of one layer is not an explanation, because information has been mixed in the layers before. Rollout multiplies the maps including the skip connections. It is better, but ignores the size of the values and the MLPs. For a claim about cause I would use ablation, integrated gradients or activation patching.",
};

window.mountDemo(<AttentionRolloutDemo />);
