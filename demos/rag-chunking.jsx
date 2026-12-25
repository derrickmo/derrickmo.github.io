// demos/rag-chunking.jsx — how chunking decides whether RAG retrieval works.
//
// A fixed document is split into chunks (fixed-window or sentence-aware, with a
// size and overlap you control). A preset query is matched against every chunk
// with REAL TF-IDF cosine similarity (df computed across the chunks), and the
// top-k chunks are "retrieved". Each preset query has a known answer span; the
// demo checks whether that span survives intact inside a retrieved chunk.
//
// The lesson: too-small chunks split a fact across a boundary (no single chunk
// holds the whole answer), too-large chunks dilute the match (the answer's chunk
// is buried under unrelated text and drops in rank), and overlap / sentence-aware
// splitting are the fixes. No canvas — this one is all text.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, Toggle, StatReadout, ControlGroup, useIsMobile, DemoButton, Legend, TextField,
} = window;

const SENTENCES = [
  "Retrieval-augmented generation connects a language model to an external corpus so it can answer from sources it was never trained on.",
  "The corpus is first split into chunks, and each chunk is embedded into a vector that captures its meaning.",
  "At query time the question is embedded with the same encoder, and the nearest chunks by cosine similarity are retrieved.",
  "The retrieved chunks are concatenated into the prompt as context, and the model generates an answer grounded in them.",
  "Chunk size is the central tradeoff: large chunks dilute the embedding with unrelated text, while tiny chunks split a single fact across boundaries.",
  "Overlap between consecutive chunks lets a fact that straddles a boundary survive in at least one chunk.",
  "A reranker can reorder the retrieved chunks with a slower cross-encoder before they reach the model.",
  "Because attention degrades in the middle of long contexts, the most relevant chunk is often placed first or last in the prompt.",
  "Hybrid search blends dense vector similarity with sparse keyword matching like BM25 to catch exact terms.",
  "Evaluating retrieval uses recall at k, while answer quality is judged against ground-truth responses.",
];
const QUERIES = [
  { value: "overlap", label: "What does overlap do?", text: "what does chunk overlap do for a fact at a boundary", ans: 5 },
  { value: "retrieve", label: "How are chunks retrieved?", text: "how are the nearest chunks retrieved at query time by similarity", ans: 2 },
  { value: "placement", label: "Which chunk goes first?", text: "why is the most relevant chunk placed first or last in the prompt", ans: 7 },
  { value: "reranker", label: "What does a reranker do?", text: "what does a reranker cross-encoder do to retrieved chunks", ans: 6 },
];
const WORDS = [], RANGE = SENTENCES.map((s) => { const from = WORDS.length; WORDS.push(...s.split(" ")); return [from, WORDS.length]; }), NW = WORDS.length;
const W = 720, H = 150;

function cutUp(size, overlap, whole) {
  const out = []; if (!whole) { const step = Math.max(1, size - overlap); for (let s = 0; s < NW; s += step) { out.push([s, Math.min(s + size, NW)]); if (s + size >= NW) break; } return out; }
  for (let i = 0; i < RANGE.length;) { let j = i; while (j + 1 < RANGE.length && RANGE[j + 1][1] - RANGE[i][0] <= size) j++; out.push([RANGE[i][0], RANGE[j][1]]); if (j === RANGE.length - 1) break; i = overlap > 0 && j > i ? j : j + 1; } return out;   // overlap repeats the last sentence
}
function answer(size, overlap, whole, k, q) {
  const parts = cutUp(size, Math.min(overlap, size - 2), whole), scores = window.wordSearch(parts.map(([a, b]) => WORDS.slice(a, b).join(" ")))(q.text), order = window.rankOf(scores), top = order.slice(0, k), [from, to] = RANGE[q.ans], holds = (c) => c[0] <= from && c[1] >= to;
  return { parts, scores, order, top, from, to, holds, exists: parts.some(holds), ok: top.some((i) => holds(parts[i])), words: top.reduce((s, i) => s + parts[i][1] - parts[i][0], 0) };
}

function RagChunkingDemo() {
  const canvasRef = _useRef(null), mobile = window.useIsMobile ? window.useIsMobile() : false;
  const [id, setId] = _useState("overlap");
  const [size, setSize] = _useState(18);
  const [overlapWanted, setOverlap] = _useState(0);
  const [k, setK] = _useState(2);
  const [whole, setWhole] = _useState(false);
  const overlap = Math.min(overlapWanted, size - 2), q = QUERIES.find((v) => v.value === id), r = answer(size, overlap, whole, k, q);
  const all = _useMemo(() => Array.from({ length: 33 }, (_, i) => { const s = 6 + 2 * i, a = QUERIES.map((q) => answer(s, overlapWanted, whole, k, q)); return { s, right: a.filter((v) => v.ok).length, words: a.reduce((t, v) => t + v.words, 0) / 4 }; }), [overlapWanted, whole, k]), here = all.find((v) => v.s === size) || all[6];

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    write("HOW MANY OF THE FOUR QUESTIONS WORK, FOR EVERY CHUNK SIZE", 0, 11); const a = window.drawAxes(ctx, [36, 26, W - 8, H - 28], { x: [5, 71], y: [0, 4], xTicks: [10, 20, 30, 40, 50, 60, 70], yTicks: [0, 1, 2, 3, 4], xLabel: "words per chunk" }), bw = (W - 44) / 33; all.forEach((v) => { ctx.fillStyle = v.s === size ? "#fbbf24" : v.right === 4 ? "#34d399" : "rgba(96,165,250,0.6)"; const y = a.sy(v.right); ctx.fillRect(a.sx(v.s) - bw * 0.4, y - 1, bw * 0.8, H - 28 - y + 1); });
  }, [all, size]);

  const mono = { fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.04em" };
  const color = r.ok ? "#34d399" : r.exists ? "#fbbf24" : "#f87171", verdict = r.ok ? "Works: the whole answer is in a chunk that was found." : r.exists ? "Fails: a chunk holds the whole answer, but others scored higher." : "Fails: the answer was cut in two, so no chunk holds all of it.";
  const stage = (
    <div style={{ width: "100%", display: "grid", gap: 10 }}>
      <div style={{ padding: "9px 12px", border: `1px solid ${color}`, borderRadius: 8, background: `${color}14`, fontSize: 13, lineHeight: 1.45 }}><b>{q.label}</b> <span style={{ color }}>{verdict}</span></div>
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 8, alignItems: "start" }}>
        {r.parts.map(([a, b], i) => {
          const found = r.top.includes(i), c1 = Math.max(a, Math.min(b, r.from)), c2 = Math.max(c1, Math.min(b, r.to)), run = (x, y) => WORDS.slice(x, y).join(" ");
          return (
            <div key={i} style={{ border: `1px solid ${found ? "var(--blue-lt)" : "var(--border)"}`, background: found ? "rgba(59,130,246,0.12)" : "rgba(148,163,184,0.04)", borderRadius: 8, padding: "7px 10px", opacity: found ? 1 : 0.72 }}>
              <div style={{ ...mono, display: "flex", gap: 8, color: found ? "var(--blue-lt)" : "var(--muted)", marginBottom: 3 }}>
                <span>{found ? `FOUND, PLACE ${r.order.indexOf(i) + 1}` : `PLACE ${r.order.indexOf(i) + 1}`}</span><span style={{ flex: 1 }} /><span>{r.scores[i].toFixed(2)}</span>
              </div>
              <div style={{ fontSize: 12, lineHeight: 1.45 }}>{run(a, c1)}{c1 > a && c1 < b ? " " : ""}{c2 > c1 && <span style={{ background: "rgba(52,211,153,0.25)", borderBottom: "2px solid #34d399" }}>{run(c1, c2)}</span>}{c2 > c1 && c2 < b ? " " : ""}{run(c2, b)}</div>
            </div>
          );
        })}
      </div>
      <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />
    </div>
  );
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// QUESTION" value={id} onChange={setId} options={QUERIES.map((v) => ({ value: v.value, label: v.label }))} />
      <Slider label="// CHUNK SIZE (WORDS)" min={6} max={70} step={2} value={size} onChange={setSize} help="Small chunks cut facts in two. Large ones mix the answer with other topics." />
      <Slider label="// OVERLAP (WORDS)" min={0} max={16} step={2} value={overlapWanted} onChange={setOverlap} tone="violet" help="How many words a chunk shares with the one before. With whole sentences, any overlap repeats the last sentence." />
      <Toggle label="// CUT ONLY BETWEEN SENTENCES" checked={whole} onChange={setWhole} help="On: a sentence is never cut. Chunks may then be longer than the chosen size." />
      <Slider label="// CHUNKS SENT TO THE MODEL" min={1} max={4} step={1} value={k} onChange={setK} help="More chunks forgive mistakes, but cost more and distract the model." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ANSWER FOUND" value={r.ok ? "yes" : "no"} accent={color} />
        <StatReadout label="QUESTIONS THAT WORK" value={here.right + " of 4"} accent={here.right === 4 ? "#34d399" : "#fbbf24"} />
        <StatReadout label="WORDS IN THE PROMPT" value={r.words} accent="#c084fc" />
        <StatReadout label="CHUNKS" value={r.parts.length} />
      </div>
      <Legend items={[{ color: "#34d399", label: "the answer" }, { color: "#60a5fa", label: "found by the search" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A language model can answer from your own documents if you give it the right passage.
        For this the documents are cut into <b>chunks</b>, and a search picks the few that fit
        the question. If the search misses, even the best model has nothing to work with.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Small</b> chunks are precise, but a sentence may be cut in the middle. Then no
          chunk contains the whole answer.
        </DemoLI>
        <DemoLI>
          <b>Large</b> chunks keep the answer in one piece, but mix it with other topics and
          fill the prompt.
        </DemoLI>
        <DemoLI>
          <b>Overlap</b> and cutting between sentences are cheap ways to avoid the broken
          pieces.
        </DemoLI>
      </DemoUL>
      <DemoP>
        There is no best size for every text. Collect real questions, mark the passage that
        answers each one, and measure how often it is found. The chart below the chunks does
        exactly this for four questions.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the retrieval stage of a RAG pipeline, the piece sitting between{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/embeddings/`} style={{ color: "#a855f7" }}>embeddings</a>{" "}
        and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/vector-search/`} style={{ color: "#a855f7" }}>vector search</a>.
        Those demos cover how text becomes a vector and how nearest neighbors are
        found, while chunking decides what each vector represents in the first place.
        Real systems use recursive or semantic splitters, 10 to 20% overlap and a
        reranker, but the size-against-dilution tension you are feeling here never
        goes away.
      </DemoP>
      <DemoP>It connects straight to context engineering:</DemoP>
      <DemoUL>
        <DemoLI>
          Retrieved chunks compete for a finite context window.
        </DemoLI>
        <DemoLI>
          Because attention degrades in the middle of long inputs, placement and k
          matter as much as the match score.
        </DemoLI>
        <DemoLI>
          Production RAG is evaluated in two halves, retrieval recall at k (did the
          right chunk come back?) and answer faithfulness (did the model use it?),
          and chunking is the single cheapest lever on the first.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="RAG Chunking"
      subtitle="How to cut documents so that the answer can be found"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each card is one chunk of the same document. Blue cards were found by the search.","The green words are the answer to the question.","The chart shows how many of four questions work for each chunk size."],
  tries: [
    { ask: "What is wrong with small chunks?",
      set: { "// CHUNK SIZE (WORDS)": 18, "// OVERLAP (WORDS)": 0, "// CUT ONLY BETWEEN SENTENCES": false }, do: [], after: 400, check: ["ANSWER FOUND = no", "QUESTIONS THAT WORK = 0 of 4"],
      see: "The search finds the right place, but the answer is split over two chunks.",
      why: "The cut is made after every 18 words, wherever that is. Most sentences here have about 18 words, so nearly all are cut." },
    { ask: "Does overlap repair it?",
      set: { "// CHUNK SIZE (WORDS)": 40, "// OVERLAP (WORDS)": 8, "// CUT ONLY BETWEEN SENTENCES": false }, do: [], after: 400, check: ["QUESTIONS THAT WORK = 4 of 4"],
      see: "All four questions work. But look at the chart: a slightly different size fails again.",
      why: "Overlap gives each sentence a second chance to be whole. Whether it is depends on where the cuts happen to fall." },
    { ask: "Can we stop relying on luck?",
      set: { "// CHUNK SIZE (WORDS)": 18, "// OVERLAP (WORDS)": 0, "// CUT ONLY BETWEEN SENTENCES": true }, do: [], after: 400, check: ["QUESTIONS THAT WORK = 4 of 4", "WORDS IN THE PROMPT < 60"],
      see: "Every size works now, and the prompt stays short.",
      why: "Each chunk is a complete thought. The document's own structure is a better guide than a word count." },
  ],
  math: [String.raw`\text{score}(q, c) = \cos(\mathbf{q}, \mathbf{c}) = \frac{\mathbf{q} \cdot \mathbf{c}}{\lVert \mathbf{q} \rVert\, \lVert \mathbf{c} \rVert}`, "Question and chunk become vectors, and the chunks with the smallest angle win. Extra text turns the vector of a chunk away from the question."],
  trap: "Tuning the prompt or the model when answers are wrong. First check whether the right passage was found at all.",
  say: "Start with chunks along headings and paragraphs, a few hundred tokens long, with some overlap. Measure recall at k on real questions. Often it helps to search small chunks and send their larger surroundings.",
};

window.mountDemo(<RagChunkingDemo />);
