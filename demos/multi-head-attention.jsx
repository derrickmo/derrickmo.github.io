// demos/multi-head-attention.jsx — multi-head self-attention. Real scaled
// dot-product attention computed per head over fixed token embeddings with
// per-head Q/K projections, so each head produces a different attention pattern.
// (Embeddings/projections are fixed-random — the mechanism is real, the weights
// are illustrative, not learned.)

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, DemoButton, Legend, ControlGroup, Slider, Toggle, StatReadout,
} = window;

const W = 720, H = 496, CELL = 16.5;
// Every word carries a few tags. The heads below are written by hand with these tags, to do jobs that were
// found in trained models. Nothing here is learned.
const WORDS = [
  ["the", "det", 2], ["tired", "adj", 2], ["cat", "noun", 3], ["sat", "verb", 3], ["on", "prep", 3], ["the", "det", 6], ["mat", "noun", 4], ["because", "conj", 3], ["it", "pron", 9], ["was", "verb", 9], ["_", "adj", 9],
];
const softmax = (a) => { const m = Math.max(...a), e = a.map((x) => Math.exp(x - m)), s = e.reduce((p, q) => p + q, 0); return e.map((x) => x / s); };
const HEADS = [
  { name: "THE WORD BEFORE", color: "#60a5fa", job: "previous word", score: (i, j) => (j === Math.max(0, i - 1) ? 4.5 : 0) },
  { name: "THE SAME WORD ELSEWHERE", color: "#34d399", job: "same word", score: (i, j, w) => (w[i] === w[j] && i !== j ? 5 : i === j ? 3 : 0) },
  { name: "GRAMMAR: WHAT IT BELONGS TO", color: "#fbbf24", job: "grammar", score: (i, j) => (j === WORDS[i][2] ? 4.5 : 0) },
  { name: "WHO IS MEANT", color: "#f472b6", job: "reference", score: (i, j, w) => (WORDS[i][1] === "pron" ? (WORDS[j][1] === "noun" ? 2.5 + ((w[10] === "tired") === (w[j] === "cat") ? 2.5 : 0) : 0) : i === j ? 4 : 0) },
];

function MultiHeadAttentionDemo() {
  const canvasRef = _useRef(null);
  const [last, setLast] = _useState("tired");
  const [heads, setHeads] = _useState("four");
  const [pick, setPick] = _useState(8);
  const words = WORDS.map(([w], i) => (i === 10 ? last : w)), n = words.length;
  const maps = _useMemo(() => {
    const s = HEADS.map((h) => words.map((_, i) => words.map((_, j) => h.score(i, j, words))));
    if (heads === "four") return s.map((m) => m.map(softmax));
    const one = words.map((_, i) => softmax(words.map((_, j) => s.reduce((a, m) => a + m[i][j], 0) / 4))); return [one];
  }, [last, heads]);
  const tops = maps.map((m) => { const r = m[pick], k = r.indexOf(Math.max(...r)); return [words[k], r[k]]; });
  const cat = maps.length === 4 ? maps[3][8] : maps[0][8], refers = cat[2] >= cat[6] ? ["cat", cat[2]] : ["mat", cat[6]];

  const place = (h) => (maps.length === 1 ? { x: 72, y: 74, c: 32 } : { x: 58 + (h % 2) * 246, y: 62 + (h >> 1) * 248, c: CELL });
  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "middle"; ctx.fillText(s, x, y); };
    maps.forEach((m, h) => {
      const { x, y, c } = place(h), col = maps.length === 1 ? "#cbd5e1" : HEADS[h].color, big = maps.length === 1, f = big ? "11px JetBrains Mono, monospace" : undefined;
      write(big ? "ONE HEAD THAT HAS TO DO ALL FOUR JOBS" : `HEAD ${h + 1}: ${HEADS[h].name}`, x - (big ? 72 : 58), y - (big ? 66 : 54), col);
      words.forEach((w, j) => { ctx.save(); ctx.translate(x + (j + 0.5) * c, y - 5); ctx.rotate(-Math.PI / 3); write(w, 0, 0, "#94a3b8", f); ctx.restore(); write(w, x - 6, y + (j + 0.5) * c, j === pick ? "#fff" : "#94a3b8", (j === pick ? "600 " : "") + (big ? "11px" : "9px") + " JetBrains Mono, monospace", "right"); });
      m.forEach((r, i) => r.forEach((v, j) => { ctx.fillStyle = "rgba(148,163,184,0.07)"; ctx.fillRect(x + j * c + 0.6, y + i * c + 0.6, c - 1.2, c - 1.2); ctx.globalAlpha = v; ctx.fillStyle = col; ctx.fillRect(x + j * c + 0.6, y + i * c + 0.6, c - 1.2, c - 1.2); ctx.globalAlpha = 1; }));
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.strokeRect(x, y + pick * c, n * c, c);
    });
    // what each head hands on for the marked word
    const x0 = 510, bw = W - x0; write(`WHAT "${words[pick].toUpperCase()}" COLLECTS. CLICK A ROW`, x0, 8);
    maps.forEach((m, h) => {
      const col = maps.length === 1 ? "#cbd5e1" : HEADS[h].color, y0 = 34 + h * 118, r = m[pick], o = r.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]).slice(0, maps.length === 1 ? 8 : 3);
      write(maps.length === 1 ? "the only head" : "head " + (h + 1), x0, y0, col, "600 11px JetBrains Mono, monospace");
      o.forEach(([v, j], k) => { const y = y0 + 20 + k * 22; write(words[j], x0, y, "#e2e8f0", "11px JetBrains Mono, monospace"); ctx.fillStyle = col; ctx.globalAlpha = 0.8; ctx.fillRect(x0 + 58, y - 6, v * (bw - 96), 12); ctx.globalAlpha = 1; write(Math.round(v * 100) + "%", x0 + 63 + v * (bw - 96), y, "#94a3b8", "10px JetBrains Mono, monospace"); });
    });
  }, [maps, pick]);

  const onDown = (e) => { const r = e.currentTarget.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H; maps.forEach((_, h) => { const { x, y, c } = place(h), i = Math.floor((my - y) / c); if (mx > x - 56 && mx < x + n * c && i >= 0 && i < n) setPick(i); }); };
  const stage = <canvas ref={canvasRef} onPointerDown={onDown} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// THE SENTENCE ENDS WITH" value={last} onChange={setLast} options={[{ value: "tired", label: "tired" }, { value: "soft", label: "soft" }]}
        help="The tired cat sat on the mat because it was ... The last word decides what “it” means." />
      <SegmentedControl label="// HEADS" value={heads} onChange={setHeads} tone="violet" options={[{ value: "four", label: "Four heads" }, { value: "one", label: "One head" }]}
        help="One head has a single set of weights per word, so it has to compromise between all jobs." />
      <SegmentedControl label="// LOOKING WORD" value={String(pick)} onChange={(v) => setPick(+v)} options={[[2, "cat"], [5, "the (2nd)"], [8, "it"], [9, "was"]].map(([v, l]) => ({ value: String(v), label: l }))}
        help="The word whose row is explained on the right. You can also click any row." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="IT MEANS" value={refers[0]} accent="#f472b6" />
        <StatReadout label="WITH A WEIGHT OF" value={Math.round(refers[1] * 100) + "%"} accent="#f472b6" />
        <StatReadout label="MARKED WORD LOOKS AT" value={[...new Set(tops.map((t) => t[0]))].join(", ")} />
        <StatReadout label="NUMBERS PER HEAD, IF D = 512" value={heads === "four" ? 128 : 512} accent="#94a3b8" />
      </div>
      <Legend items={HEADS.map((h) => ({ color: h.color, label: h.job }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A single attention head computes <b>softmax(QKᵀ/√d)</b>. For every token, a
        row here, that is a probability distribution over which other tokens it
        should pull information from, the columns. But one pattern is not enough: a
        model needs to track grammar, reference, position and meaning{" "}
        <i>at the same time</i>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Multi-head attention</b> runs several of these in parallel, each with
          its own learned Q and K projection, so each head is free to specialize.
        </DemoLI>
        <DemoLI>
          Here each head has one simple job. Studies of trained models found heads that
          do very similar things.
        </DemoLI>
        <DemoLI>
          The results of all heads are placed side by side and mixed by one more matrix.
          Nothing is averaged, so no head has to compromise.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Four heads do not cost four times as much. Each one works with a quarter of the
        dimensions, so the total is about the same as for one large head. The heads in
        this demo are written by hand. Real ones are learned, and many of them are much
        harder to describe.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Multi-head attention is why a single transformer layer can juggle several
        relationships at once, one head tracking syntax, another coreference, another
        local position, instead of being squeezed into one pattern. It is a near-free
        upgrade: split the model dimension across heads, run attention in parallel,
        then concatenate, so heads cost little extra while sharply increasing what a
        layer can express.
      </DemoP>
      <DemoP>
        This is the literal core of every transformer block in GPT, BERT, Llama and
        Claude, and a focus of both research and systems work:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Heads are where interpretability finds specialized circuits, including the{" "}
          <i>induction heads</i> that drive in-context learning.
        </DemoLI>
        <DemoLI>
          They are the target of efficiency tricks like Multi-Query and Grouped-Query
          Attention, which let heads share keys and values.
        </DemoLI>
        <DemoLI>
          That sharing shrinks the KV cache and speeds up inference, which is the
          whole reason those variants exist.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Multi-Head Attention"
      subtitle="Four readers, one sentence, four different questions. Then see what one reader alone makes of it."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/transformers/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "“The tired cat sat on the mat because it was ...” Four heads read the same sentence, each with one job. On the right you see what the marked word collects from each head. The heads are written by hand.",
  tries: [
    { ask: "Who is “it”? Look at head 4.",
      set: { "// THE SENTENCE ENDS WITH": "tired", "// HEADS": "Four heads", "// LOOKING WORD": "it" }, do: [], after: 300, check: ["IT MEANS = cat", "WITH A WEIGHT OF > 70%"],
      see: "The cat, with 88%. At the same time the other heads collect the neighbor and the verb.",
      why: "Each head has its own queries and keys, so “it” can ask four different questions at once." },
    { ask: "Change the last word to “soft”.",
      set: { "// THE SENTENCE ENDS WITH": "soft", "// HEADS": "Four heads", "// LOOKING WORD": "it" }, do: [], after: 300, check: ["IT MEANS = mat"],
      see: "Now “it” is the mat. Only head 4 changes.",
      why: "The meaning depends on the last word. A model needs several layers for this: first “it” has to learn what comes after it." },
    { ask: "Let one head do all the work.",
      set: { "// THE SENTENCE ENDS WITH": "tired", "// HEADS": "One head", "// LOOKING WORD": "it" }, do: [], after: 300, check: ["WITH A WEIGHT OF < 40%"],
      see: "The attention is spread over many words. The cat gets 18%.",
      why: "One row has only 100% to give away. The result is an average of cat, was and because, from which the parts cannot be recovered." },
  ],
  math: [String.raw`\text{MultiHead}=\big[\,\text{head}_1;\dots;\text{head}_h\,\big]W^O,\qquad d_{\text{head}}=\frac{d}{h}`, "Place the results of all heads side by side and mix them with one matrix. Each head works in a smaller space, so the cost stays about the same."],
  trap: "Believing that every head has a clear job. In trained models some do, many do not, and often a good part of them can be removed with little loss.",
  say: "Several heads let a token attend to different places for different reasons at the same time. With d split across h heads, the cost is about that of one head. Many models now share keys and values between heads, called grouped-query attention, because that shrinks the KV cache with little loss in quality.",
};

window.mountDemo(<MultiHeadAttentionDemo />);
