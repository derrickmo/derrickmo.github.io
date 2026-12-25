// demos/word2vec.jsx — skip-gram word embeddings, trained live in 2D.
//
// word2vec's skip-gram learns a vector per word by predicting a word's context
// from the word itself. For a center word c and a context word o:
//   P(o | c) = softmax(u_o · v_c)   over the vocabulary,
// minimize −log P(o|c) by SGD, updating the input vectors v and output vectors u.
// "Words that appear in similar contexts end up with similar vectors." We train
// real 2D embeddings on a tiny topical corpus so you can WATCH the geometry form:
// words that co-occur (same topic) get pulled together, and the topics separate
// into clusters — the distributional-semantics idea, with no dimensionality
// reduction in between (the vectors are natively 2-D).

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle,
} = window;

const W = 720, H = 440, MAP = 440;
const TOPICS = [
  { name: "animals", words: ["cat", "dog", "fox", "owl"] }, { name: "fruits", words: ["apple", "pear", "plum", "fig"] },
  { name: "colors", words: ["red", "blue", "green", "gold"] }, { name: "motion", words: ["run", "jump", "swim", "fly"] },
];
const PAL = ["#60a5fa", "#c084fc", "#34d399", "#fbbf24"];
const VOCAB = TOPICS.flatMap((t) => t.words), TOPIC = TOPICS.flatMap((t, i) => t.words.map(() => i)), N = VOCAB.length;

function makeModel(seed, mix) {
  const r = window.repeatableRandom(seed), g = () => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) * Math.SQRT2; };
  // the "corpus": which words occur next to each other. Mix adds pairs from different topics.
  const pairs = [], across = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (i !== j) (TOPIC[i] === TOPIC[j] ? pairs : across).push([i, j]);
  return { r, pairs, across, mix, vIn: VOCAB.map(() => [0.4 * g(), 0.4 * g()]), uOut: VOCAB.map(() => [0.4 * g(), 0.4 * g()]), step: 0, hist: [] };
}
function train(m, lr, neg) {
  const { r, vIn, uOut } = m, bag = r() < m.mix ? m.across : m.pairs, [c, o] = bag[(r() * bag.length) | 0], v = vIn[c]; let gx = 0, gy = 0;
  if (neg) {
    // one real pair, five random words: is this a real pair, yes or no?
    for (let k = 0; k <= 5; k++) { const w = k ? (r() * N) | 0 : o; if (k && w === o) continue; const u = uOut[w], p = 1 / (1 + Math.exp(-(u[0] * v[0] + u[1] * v[1]))), g = p - (k ? 0 : 1); gx += g * u[0]; gy += g * u[1]; u[0] -= lr * g * v[0]; u[1] -= lr * g * v[1]; }
  } else {
    const p = probs(m, c); for (let w = 0; w < N; w++) { const g = p[w] - (w === o ? 1 : 0), u = uOut[w]; gx += g * u[0]; gy += g * u[1]; u[0] -= lr * g * v[0]; u[1] -= lr * g * v[1]; }
  }
  v[0] -= lr * gx; v[1] -= lr * gy; m.step++;
}
function probs(m, c) { const v = m.vIn[c], s = m.uOut.map((u) => u[0] * v[0] + u[1] * v[1]), mx = Math.max(...s), e = s.map((x) => Math.exp(x - mx)), z = e.reduce((a, b) => a + b, 0); return e.map((x) => x / z); }
// chance given to words of the same topic, averaged over all words, and the share of words whose closest word is from their topic
function measure(m) {
  let own = 0, near = 0;
  for (let c = 0; c < N; c++) { const p = probs(m, c); let best = -1, bs = -2; for (let w = 0; w < N; w++) { if (w === c) continue; if (TOPIC[w] === TOPIC[c]) own += p[w]; const a = m.vIn[c], b = m.vIn[w], s = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) + 1e-9); if (s > bs) { bs = s; best = w; } } if (TOPIC[best] === TOPIC[c]) near++; }
  return { own: own / N, near: near / N };
}

function Word2VecDemo() {
  const canvasRef = _useRef(null), m = _useRef(null);
  const [lr, setLr] = _useState(0.1);
  const [mix, setMix] = _useState(0);
  const [neg, setNeg] = _useState(false);
  const [running, setRunning] = _useState(true);
  const [seed, setSeed] = _useState(1);
  const [, setTick] = _useState(0);
  const key = seed + "/" + mix + "/" + neg; if (!m.current || m.current.key !== key) { m.current = makeModel(seed, mix); m.current.key = key; }

  function draw() {
    const ctx = window.fitCanvas(canvasRef.current, W, H), { vIn, hist } = m.current; ctx.clearRect(0, 0, W, H);
    const text = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = "left"; ctx.fillText(s, x, y); };
    text("THE WORD VECTORS, COLORED BY TOPIC", 0, 11);
    const span = Math.max(0.8, ...vIn.flat().map(Math.abs)) * 1.12, X = (v) => MAP / 2 + v / span * (MAP / 2 - 26), Y = (v) => H / 2 + 8 - v / span * (H / 2 - 24);
    ctx.strokeStyle = "rgba(148,163,184,0.18)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(8, Y(0)); ctx.lineTo(MAP - 8, Y(0)); ctx.moveTo(X(0), 22); ctx.lineTo(X(0), H - 6); ctx.stroke();
    const taken = [];
    for (let i = 0; i < N; i++) { const x = X(vIn[i][0]), y = Y(vIn[i][1]), c = PAL[TOPIC[i]]; ctx.strokeStyle = c + "44"; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }
    ctx.font = "12px JetBrains Mono, monospace";
    for (let i = 0; i < N; i++) { const x = X(vIn[i][0]), y = Y(vIn[i][1]), w = ctx.measureText(VOCAB[i]).width, spots = [[x + 8, y + 4], [x - 8 - w, y + 4], [x - w / 2, y - 9], [x - w / 2, y + 18], [x + 8, y - 9], [x + 8, y + 17]], free = spots.find(([a, b]) => !taken.some((q) => a < q.a + q.w + 2 && a + w + 2 > q.a && Math.abs(b - q.b) < 12)) || spots[0]; taken.push({ a: free[0], b: free[1], w }); text(VOCAB[i], free[0], free[1], "#e2e8f0", "12px JetBrains Mono, monospace"); }
    // how well it predicts the neighbors
    const x0 = MAP + 56, a = window.drawAxes(ctx, [x0, 34, W - 8, 190], { x: [0, Math.max(5000, m.current.step)], y: [0, 1], yTicks: [0, 0.25, 0.5, 0.75, 1], yFmt: (v) => v * 100 + "%", xTicks: [0, Math.max(5000, m.current.step)], xFmt: (v) => Math.round(v).toLocaleString() });
    text("CHANCE GIVEN TO WORDS OF THE SAME TOPIC", x0 - 34, 14); ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2.2; ctx.beginPath(); hist.forEach(([s, v]) => ctx.lineTo(a.sx(s), a.sy(v))); ctx.stroke(); text("updates", W - 48, 214);
    // what it expects next to one word
    const p = probs(m.current, 0), order = p.map((v, i) => [v, i]).sort((q, w) => w[0] - q[0]).slice(0, 8); text('WHAT IT EXPECTS NEXT TO "cat"', x0 - 34, 246);
    order.forEach(([v, i], k) => { const y = 256 + k * 22; text(VOCAB[i], x0 - 34, y + 12, "#e2e8f0", "11px JetBrains Mono, monospace"); ctx.fillStyle = PAL[TOPIC[i]]; ctx.fillRect(x0 + 10, y + 3, v * 330, 11); text((v * 100).toFixed(0) + "%", x0 + 15 + v * 330, y + 12, "#94a3b8", "10px JetBrains Mono, monospace"); });
  }
  _useEffect(() => {
    let raf; const due = window.makePacer();
    const loop = (t) => { const n = running ? due(t, 60) : 0; for (let i = 0; i < n * 20; i++) train(m.current, lr, neg); if (n) { const s = m.current; if (!s.hist.length) s.hist.push([0, measure(makeModel(seed, mix)).own]); s.hist.push([s.step, measure(s).own]); if (s.hist.length > 600) s.hist = s.hist.filter((_, i) => i % 2 === 0); setTick((v) => v + 1); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running, lr, neg, seed, mix]);
  _useEffect(draw);

  const q = measure(m.current);
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// TRAINING" value={neg ? "neg" : "full"} onChange={(v) => setNeg(v === "neg")} options={[{ value: "full", label: "Full softmax" }, { value: "neg", label: "Negative sampling" }]}
        help="Full softmax compares with every word of the vocabulary. Negative sampling compares with five random ones." />
      <Slider label="// PAIRS FROM OTHER TOPICS" min={0} max={0.8} step={0.1} value={mix} onChange={setMix}
        help="Share of the training pairs that join words from different topics. Restarts the training." />
      <Slider label="// LEARNING RATE" min={0.02} max={0.4} step={0.02} value={lr} onChange={setLr} tone="violet" help="Step size of every update." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => setRunning(r => !r)} primary>{running ? "PAUSE" : "RESUME"}</DemoButton>
        <DemoButton onClick={() => setSeed(s => s + 1)}>RESTART</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="CLOSEST WORD IS FROM ITS TOPIC" value={Math.round(q.near * 100) + "%"} accent="#34d399" />
        <StatReadout label="CHANCE FOR ITS TOPIC" value={Math.round(q.own * 100) + "%"} accent="#c084fc" />
        <StatReadout label="UPDATES" value={m.current.step.toLocaleString()} />
        <StatReadout label="WORDS TOUCHED PER UPDATE" value={neg ? "6 of 16" : "16 of 16"} accent="#fbbf24" />
      </div>
      <Legend items={TOPICS.map((t, i) => ({ color: PAL[i], label: t.name }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Every dot is a word's 2-D vector, starting at random. Skip-gram repeatedly
        picks a center word and nudges its vector to better predict the words it
        co-occurs with, and to <i>not</i> predict the rest, via the softmax
        denominator.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Our corpus keeps each topic's words appearing together, so words that share
          contexts get pulled together.
        </DemoLI>
        <DemoLI>
          Within a few thousand updates the four topics condense into four clean
          clusters.
        </DemoLI>
        <DemoLI>
          Nothing told the model the topic labels. The colors are just for you, and it
          recovered the grouping from co-occurrence alone.
        </DemoLI>
      </DemoUL>
      <DemoP>
        That is the distributional hypothesis: meaning is contextual company. Slide
        PAIRS FROM OTHER TOPICS up and the corpus starts putting unrelated words in the same
        windows, so the clusters smear, because the embedding can only separate what
        the contexts actually separate. Real models use hundreds of dimensions and
        negative sampling for speed, but the learning signal is exactly this. The
        famous "king − man + woman ≈ queen" analogies fall out of these co-occurrence
        geometries rather than from a separate mechanism.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        word2vec (Mikolov 2013) launched modern{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/embeddings/`} style={{ color: "#a855f7" }}>embeddings</a>:
        dense word vectors learned from raw text that power retrieval, classification,
        and the input layer of every language model. Skip-gram with negative sampling
        is its workhorse variant; GloVe reaches similar vectors via co-occurrence
        counts. It's the static-embedding ancestor of contextual embeddings from{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/attention/`} style={{ color: "#a855f7" }}>transformers</a>,
        and the same contrastive "pull co-occurring things together" objective shows
        up in{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/contrastive-learning/`} style={{ color: "#a855f7" }}>contrastive learning</a>.
      </DemoP>
      <DemoP>
        Caveats: word2vec gives ONE vector per word, so it can't distinguish senses
        ("bank" of a river against money). That is what contextual models fixed. It inherits
        and can amplify biases present in the training corpus (the analogy structure
        also encodes stereotypes). And the geometry is only as good as the corpus:
        rare words get noisy vectors, and what looks like "meaning" is really
        co-occurrence statistics, which is why domain and tokenization choices matter.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="word2vec (Skip-gram)"
      subtitle="Nobody explains the words. Sixteen vectors find their topics just from who appears next to whom."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/transformers/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Sixteen words start at random places. Each update takes one pair of neighboring words and moves their vectors so that one predicts the other. The model never sees the colors.",
  tries: [
    { ask: "Train for a few seconds. Do the colors find each other?",
      set: { "// TRAINING": "Full softmax", "// PAIRS FROM OTHER TOPICS": 0, "// LEARNING RATE": 0.1 }, do: ["RESUME"], after: 4000, check: ["CLOSEST WORD IS FROM ITS TOPIC > 85%"],
      see: "Four groups, each pointing in its own direction.",
      why: "Words of one topic have the same neighbors, so they need the same vector to predict them. That is the whole idea of the method." },
    { ask: "Now 70% of the pairs join random topics.",
      set: { "// TRAINING": "Full softmax", "// PAIRS FROM OTHER TOPICS": 0.7, "// LEARNING RATE": 0.1 }, do: ["RESUME"], after: 4000, check: ["CLOSEST WORD IS FROM ITS TOPIC < 85%"],
      see: "The groups dissolve.",
      why: "The vectors contain only what the neighborhoods contain. If those say nothing about meaning, no training trick will help." },
    { ask: "Train with negative sampling.",
      set: { "// TRAINING": "Negative sampling", "// PAIRS FROM OTHER TOPICS": 0, "// LEARNING RATE": 0.1 }, do: ["RESUME"], after: 4000, check: ["CLOSEST WORD IS FROM ITS TOPIC > 80%"],
      see: "Similar groups, although each update touches at most 6 words instead of 16.",
      why: "The question becomes: is this a real pair or a random one? With 100,000 words that saves almost all of the work." },
  ],
  math: [String.raw`-\log\sigma(u_o\cdot v_c)-\sum_{k=1}^{5}\log\sigma(-u_k\cdot v_c)`, "Negative sampling: raise the score of the real pair, lower it for five random words. v is the center word, u the neighbor."],
  trap: "Forgetting that every word has two vectors, one as center and one as neighbor. Usually only the first is kept.",
  say: "Skip-gram learns word vectors by predicting the words around a center word. Negative sampling replaces the full softmax by a few yes-or-no questions, and frequent words are thinned out. It is closely related to factorizing a table of co-occurrences. The same trick is used for products, songs and graph nodes.",
};

window.mountDemo(<Word2VecDemo />);
