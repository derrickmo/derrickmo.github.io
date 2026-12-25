// demos/attention.jsx — scaled dot-product self-attention heatmap.
// Real attention math (Q·Kᵀ / √dₖ → softmax) on deterministic per-token
// embeddings with seeded random projections. Mechanism is real; the projection
// weights are random (not trained), so patterns illustrate the operation, not
// learned semantics — except that identical tokens share an embedding and so
// attend to each other.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, Toggle, StatReadout, Legend, ControlGroup, TextField, Slider, DemoButton,
} = window;

const W = 720, H = 430, L0 = 74, T0 = 78;

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function gaussFrom(rng) { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const vec = (seed, d) => { const r = mulberry32(seed); return Array.from({ length: d }, () => gaussFrom(r)); };
// a random projection, the same for the same seed
const project = (seed, v) => { const r = mulberry32(seed), d = v.length; return Array.from({ length: d }, () => { let s = 0; for (let j = 0; j < d; j++) s += gaussFrom(r) * v[j]; return s / Math.sqrt(d); }); };
const softmax = (a) => { const m = Math.max(...a), e = a.map((x) => (x === -Infinity ? 0 : Math.exp(x - m))), s = e.reduce((p, q) => p + q, 0); return e.map((x) => x / s); };

const RAMP = [[8, 14, 30], [30, 58, 138], [59, 130, 246], [168, 85, 247]];
function ramp(t) {
  t = Math.max(0, Math.min(1, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i, m = (j) => Math.round(RAMP[i][j] + (RAMP[i + 1][j] - RAMP[i][j]) * f);
  return `rgb(${m(0)},${m(1)},${m(2)})`;
}

function AttentionDemo() {
  const canvasRef = _useRef(null);
  const [text, setText] = _useState("the cat sat on the mat");
  const [head, setHead] = _useState(0);
  const [d, setD] = _useState(24);
  const [causal, setCausal] = _useState(false);
  const [scale, setScale] = _useState(true);
  const [pick, setPick] = _useState(1);
  const { tokens, dots } = _useMemo(() => {
    let tokens = text.trim().split(/\s+/).filter(Boolean).slice(0, 12); if (!tokens.length) tokens = ["…"];
    const E = tokens.map((t) => vec(hashStr(t.toLowerCase()), d)), Q = E.map((e) => project(1000 + head * 7, e)), K = E.map((e) => project(5000 + head * 13, e));
    return { tokens, dots: Q.map((q) => K.map((k) => q.reduce((s, v, i) => s + v * k[i], 0))) };
  }, [text, head, d]);
  const n = tokens.length, row = Math.min(pick, n - 1), scores = dots.map((r, i) => r.map((v, j) => (causal && j > i ? -Infinity : scale ? v / Math.sqrt(d) : v))), attn = scores.map(softmax);
  const mean = (f) => attn.reduce((s, r) => s + f(r), 0) / n;
  const top = mean((r) => Math.max(...r)), eff = mean((r) => Math.exp(-r.reduce((s, p) => s + (p ? p * Math.log(p) : 0), 0))), grad = mean((r) => Math.sqrt(r.reduce((s, p, i) => s + r.reduce((q, o, j) => q + ((i === j ? p : 0) - p * o) ** 2, 0), 0)));
  const cell = Math.min(54, 336 / n);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "middle"; ctx.fillText(s, x, y); };
    write("EACH ROW IS A WORD THAT LOOKS AT ALL COLUMNS. CLICK A ROW", 0, 7);
    tokens.forEach((t, j) => { ctx.save(); ctx.translate(L0 + (j + 0.5) * cell, T0 - 8); ctx.rotate(-Math.PI / 4); write(t.slice(0, 9), 0, 0, "#93c5fd", "11px JetBrains Mono, monospace"); ctx.restore(); });
    attn.forEach((r, i) => {
      write(tokens[i].slice(0, 9), L0 - 8, T0 + (i + 0.5) * cell, i === row ? "#fbbf24" : "#cbd5e1", (i === row ? "600 " : "") + "11px JetBrains Mono, monospace", "right");
      r.forEach((w, j) => { ctx.fillStyle = causal && j > i ? "rgba(148,163,184,0.06)" : ramp(w); ctx.fillRect(L0 + j * cell + 1, T0 + i * cell + 1, cell - 2, cell - 2); if (cell >= 28) write(causal && j > i ? "·" : Math.round(w * 100), L0 + (j + 0.5) * cell, T0 + (i + 0.5) * cell, w > 0.3 ? "#fff" : "#94a3b8", "10px JetBrains Mono, monospace", "center"); });
    });
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.strokeRect(L0, T0 + row * cell, n * cell, cell);
    // the arithmetic of the marked row
    const x0 = 446, rh = Math.min(38, 330 / n), y0 = 66, sw = 74; write(`HOW "${tokens[row].toUpperCase().slice(0, 10)}" SPREADS ITS ATTENTION`, x0, 7);
    write("q · k", x0 + 104, 42, "#94a3b8", undefined, "right"); write(scale ? "÷ √d" : "as it is", x0 + 162, 42, "#94a3b8", undefined, "right"); write("softmax", x0 + 178, 42);
    tokens.forEach((t, j) => { const y = y0 + j * rh, off = causal && j > row, s = scores[row][j], p = attn[row][j]; write(t.slice(0, 8), x0, y, off ? "#475569" : "#e2e8f0", "11px JetBrains Mono, monospace"); write(off ? "hidden" : dots[row][j].toFixed(1), x0 + 104, y, off ? "#475569" : "#94a3b8", "11px JetBrains Mono, monospace", "right"); if (!off) write(s.toFixed(1), x0 + 162, y, "#93c5fd", "11px JetBrains Mono, monospace", "right"); ctx.fillStyle = "#a855f7"; ctx.fillRect(x0 + 178, y - 5, p * (sw - 14), 10); write(Math.round(p * 100) + "%", x0 + 184 + p * (sw - 14), y, "#e2e8f0", "10px JetBrains Mono, monospace"); });
  }, [tokens, dots, causal, scale, row]);

  const onDown = (e) => { const r = e.currentTarget.getBoundingClientRect(), y = (e.clientY - r.top) / r.height * H, i = Math.floor((y - T0) / cell); if (i >= 0 && i < n) setPick(i); };
  const stage = <canvas ref={canvasRef} onPointerDown={onDown} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;

  const controls = (
    <ControlGroup>
      <TextField label="// INPUT TEXT" value={text} onChange={setText} rows={2} tone="violet" placeholder="type a short sentence…" />
      <SegmentedControl label="// HEAD" tone="violet" value={head} onChange={setHead} options={[0, 1, 2, 3].map(h => ({ value: h, label: "H" + (h + 1) }))}
        help="Each head has its own query and key projections, so each one looks at different words." />
      <Slider label="// DIMENSION D" min={4} max={128} step={4} value={d} onChange={setD}
        help="How many numbers a query and a key have. The larger it is, the larger the raw scores get." />
      <Toggle label="// SCALE BY √D" checked={scale} onChange={setScale} help="Divide the scores by the square root of the dimension before the softmax." />
      <Toggle label="// CAUSAL MASK" checked={causal} onChange={setCausal} help="No word may look at later ones. Needed for models that write from left to right." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="LARGEST WEIGHT, AVERAGE" value={Math.round(top * 100) + "%"} accent="#a855f7" />
        <StatReadout label="WORDS USED PER ROW" value={eff.toFixed(1) + " of " + n} />
        <StatReadout label="GRADIENT THROUGH SOFTMAX" value={grad.toFixed(2)} accent={grad < 0.15 ? "#f87171" : "#34d399"} />
        <StatReadout label="SCORES COMPUTED" value={causal ? n * (n + 1) / 2 : n * n} accent="#94a3b8" />
      </div>
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        Each row is a <b>query</b> token asking "who should I pay attention to?" and
        each column is a <b>key</b> token answering. The cell is the attention
        weight, how much the row token pulls from the column token, and every row
        sums to 1, which is the softmax. Concretely: project each token embedding
        into a query and a key, score every pair with a dot product, divide by{" "}
        <i>√dₖ</i>, and softmax across the row, giving <i>softmax(QKᵀ/√dₖ)</i>.
      </DemoP>
      <DemoP>Three toggles, three separate lessons:</DemoP>
      <DemoUL>
        <DemoLI>
          Turn off <b>scaling</b> and raise the dimension. The weights get spikier. Without the{" "}
          <i>√dₖ</i> term, large dot products saturate the softmax and gradients
          vanish, which is exactly why the scale factor exists.
        </DemoLI>
        <DemoLI>
          Turn on the <b>causal mask</b> and the upper triangle goes dark. A token
          can only attend to itself and earlier tokens, the rule that makes
          GPT-style generation possible.
        </DemoLI>
        <DemoLI>
          Repeat a word, and note the two "the"s. Identical tokens share an
          embedding, so they light up for each other.
        </DemoLI>
      </DemoUL>
      <DemoP>
        <em>
          Projections here are random, not trained, so this shows the mechanism
          rather than learned meaning.
        </em>
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Scaled dot-product attention is the single operation the entire transformer
        era is built on: GPT, BERT, Llama, Claude, plus vision (ViT), audio and
        multimodal models all stack it. Its superpower over RNNs is that every token
        can look at every other token in one step, full context and fully
        parallelizable, which is what made training on internet-scale data practical.
      </DemoP>
      <DemoP>The mechanics you are toggling are load-bearing in production:</DemoP>
      <DemoUL>
        <DemoLI>The √dₖ scaling is what keeps gradients healthy.</DemoLI>
        <DemoLI>
          The causal mask is what separates <b>decoder</b> models, which generate,
          from <b>encoder</b> models, which understand.
        </DemoLI>
        <DemoLI>
          "Every token attends to all others" is also the cost, <i>O(n&sup2;)</i> in
          sequence length, and it is the bottleneck that FlashAttention, KV caching
          and sparse or linear attention all attack.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Interpretability researchers read these very heatmaps to find induction and
        other circuits.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Attention Heatmap"
      subtitle="Every word asks all others: how relevant are you to me? Follow one row from raw scores to shares."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/transformers/self-attention/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Every row is a word that asks, every column a word that can answer. The number is the share of attention in percent, and each row adds up to 100. The marked row is calculated step by step on the right.",
  tries: [
    { ask: "Follow the numbers for “cat”: from scores to shares.",
      set: { "// DIMENSION D": 24, "// SCALE BY √D": true, "// CAUSAL MASK": false }, do: [], after: 300, check: ["LARGEST WEIGHT, AVERAGE < 60%"],
      see: "The highest score gets the largest share, but every word gets something.",
      why: "The dot product of query and key measures how well they fit. Softmax turns the scores into shares. The projections here are random, so the pattern has no meaning." },
    { ask: "Set the dimension to 128 and switch the scaling off.",
      set: { "// DIMENSION D": 128, "// SCALE BY √D": false, "// CAUSAL MASK": false }, do: [], after: 300, check: ["LARGEST WEIGHT, AVERAGE > 60%"],
      see: "Scores of −24 and 9. Nearly all attention falls on one word.",
      why: "A sum of 128 random products is about √128 = 11 times larger than one of them. Softmax then saturates and passes hardly any gradient. Dividing by √d undoes this." },
    { ask: "Switch on the causal mask.",
      set: { "// DIMENSION D": 24, "// SCALE BY √D": true, "// CAUSAL MASK": true }, do: [], after: 300, check: ["SCORES COMPUTED = 21"],
      see: "The upper right half is empty. The first word can only look at itself.",
      why: "A model that writes must not see the words it has to predict. Their scores are set to minus infinity before the softmax." },
  ],
  math: [String.raw`\text{softmax}\!\left(\frac{QK^\top}{\sqrt d}\right)V`, "Compare every query with every key, turn the scores into shares, and take the average of the values V with these shares."],
  trap: "Setting masked entries to 0 after the softmax. The rows then no longer add up to 1. The mask must be applied to the scores, before the softmax.",
  say: "Each token makes a query, a key and a value. Attention scores are scaled dot products, softmax makes them weights, and the output is a weighted average of values. The scaling keeps the variance at 1. Cost grows with the square of the length, in time and memory, which is why there is Flash Attention, sparse attention and the KV cache.",
};

window.mountDemo(<AttentionDemo />);
