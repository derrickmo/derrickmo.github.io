// demos/vector-search.jsx — nearest-neighbor retrieval over a 2D embedding space,
// the engine under semantic search and RAG. Real k-NN with a switchable metric
// (Euclidean vs cosine) so you can feel how the metric changes what's "similar".

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const W = 720, H = 470, SC = 226, N = 320, CELLS = 16;
const cx = W / 2, cy = H / 2, px = (x) => cx + x * SC, py = (y) => cy - y * SC;
const COLORS = ["#60a5fa", "#c084fc", "#34d399", "#f472b6"];
const len = (p) => Math.hypot(p.x, p.y) || 1e-9, unit = (p) => { const n = len(p); return { x: p.x / n, y: p.y / n }; };

function genData(seed) {
  const r = window.repeatableRandom(seed), g = () => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) * Math.SQRT2; };
  const c = [[-0.8, 0.45], [0.75, 0.42], [-0.65, -0.48], [0.85, -0.42]];
  return Array.from({ length: N }, (_, i) => { const k = i % 4; return { x: Math.max(-1.5, Math.min(1.5, c[k][0] + g() * 0.29)), y: Math.max(-0.95, Math.min(0.95, c[k][1] + g() * 0.23)), cat: k }; });
}
// higher is better for all three
const SIM = { cosine: (p, q) => (p.x * q.x + p.y * q.y) / (len(p) * len(q)), euclidean: (p, q) => -Math.hypot(p.x - q.x, p.y - q.y), dot: (p, q) => p.x * q.x + p.y * q.y };

// The index: group the vectors around 16 centers with k-means. Cosine groups by direction only.
function buildIndex(pts, metric) {
  const T = metric === "cosine" ? unit : (p) => p, P = pts.map(T); let C = Array.from({ length: CELLS }, (_, i) => ({ ...P[(i * 37) % N] })); let a = [];
  const near = (p) => { let b = 0, bd = 9; C.forEach((c, i) => { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; b = i; } }); return b; };
  for (let it = 0; it < 12; it++) { a = P.map(near); C = C.map((c, i) => { const m = P.filter((_, j) => a[j] === i); return m.length ? { x: m.reduce((s, p) => s + p.x, 0) / m.length, y: m.reduce((s, p) => s + p.y, 0) / m.length } : c; }); }
  return { C, a: P.map(near), near: (p) => near(T(p)) };
}

function VectorSearchDemo() {
  const canvasRef = _useRef(null);
  const [seed, setSeed] = _useState(2);
  const [query, setQuery] = _useState({ x: 0.2, y: 0.12 });
  const [k, setK] = _useState(10);
  const [metric, setMetric] = _useState("cosine");
  const [index, setIndex] = _useState("exact");
  const [probes, setProbes] = _useState(1);
  const pts = _useMemo(() => genData(seed), [seed]), ivf = _useMemo(() => buildIndex(pts, metric), [pts, metric]);
  const sim = SIM[metric], order = pts.map((p, i) => ({ i, s: sim(p, query) })).sort((a, b) => b.s - a.s), exact = order.slice(0, k);
  const open = new Set(ivf.C.map((c, i) => ({ i, s: metric === "dot" ? SIM.dot(c, query) : -Math.hypot(c.x - (metric === "cosine" ? unit(query).x : query.x), c.y - (metric === "cosine" ? unit(query).y : query.y)) })).sort((a, b) => b.s - a.s).slice(0, probes).map((o) => o.i));
  const found = index === "exact" ? exact : order.filter((o) => open.has(ivf.a[o.i])).slice(0, k), hit = new Set(found.map((o) => o.i)), truth = new Set(exact.map((o) => o.i));
  const seen = index === "exact" ? N : ivf.a.filter((c) => open.has(c)).length + CELLS, recall = found.filter((o) => truth.has(o.i)).length / k;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    if (index === "ivf") {
      const st = 6, nx = W / st, ny = Math.ceil(H / st), id = (i, j) => ivf.near({ x: (i * st - cx) / SC, y: (cy - j * st) / SC }), grid = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => id(i, j)));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (open.has(grid[j][i])) { ctx.fillStyle = "rgba(251,191,36,0.13)"; ctx.fillRect(i * st, j * st, st, st); } if (grid[j][i] !== grid[j][i + 1] || grid[j][i] !== grid[j + 1][i]) { ctx.fillStyle = "rgba(148,163,184,0.28)"; ctx.fillRect(i * st + 2, j * st + 2, 2, 2); } }
    }
    ctx.strokeStyle = "rgba(148,163,184,0.18)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();
    if (metric !== "euclidean") { const u = unit(query); ctx.strokeStyle = "rgba(251,191,36,0.5)"; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px(u.x * 2.2), py(u.y * 2.2)); ctx.stroke(); ctx.setLineDash([]); }
    pts.forEach((p, i) => { const on = hit.has(i), miss = truth.has(i) && !on; ctx.globalAlpha = on || miss ? 1 : index === "ivf" && !open.has(ivf.a[i]) ? 0.25 : 0.6; ctx.fillStyle = COLORS[p.cat]; ctx.beginPath(); ctx.arc(px(p.x), py(p.y), on ? 6 : 3.5, 0, 7); ctx.fill(); if (on || miss) { ctx.strokeStyle = on ? "#fbbf24" : "#f87171"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px(p.x), py(p.y), on ? 6.5 : 7, 0, 7); ctx.stroke(); } });
    ctx.globalAlpha = 1; ctx.fillStyle = "#fff"; ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px(query.x), py(query.y), 7, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillText("CLICK ANYWHERE TO ASK A DIFFERENT QUESTION", 6, 12); ctx.fillText("your query", px(query.x) + 12, py(query.y) + 18);
  }, [pts, ivf, query, k, metric, index, probes]);

  const onDown = (e) => { const r = e.currentTarget.getBoundingClientRect(); setQuery({ x: ((e.clientX - r.left) / r.width * W - cx) / SC, y: (cy - (e.clientY - r.top) / r.height * H) / SC }); };
  const avgLen = found.reduce((a, o) => a + len(pts[o.i]), 0) / Math.max(1, found.length), all = pts.reduce((a, p) => a + len(p), 0) / N;
  const stage = <canvas ref={canvasRef} onPointerDown={onDown} style={{ maxWidth: "100%", borderRadius: 4, cursor: "crosshair" }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// METRIC" value={metric} onChange={setMetric}
        options={[{ value: "cosine", label: "Cosine" }, { value: "euclidean", label: "Euclidean" }, { value: "dot", label: "Dot product" }]}
        help="Cosine compares directions only. Euclidean compares positions. The dot product rewards the right direction and also long vectors." />
      <Slider label="// NEIGHBORS K" min={1} max={25} value={k} onChange={setK} help="How many vectors to return." />
      <SegmentedControl label="// SEARCH" value={index} onChange={setIndex} tone="violet" options={[{ value: "exact", label: "Compare all" }, { value: "ivf", label: "IVF index" }]}
        help="The index sorts all vectors into 16 cells beforehand and then looks only into the cells closest to the query." />
      <Slider label="// CELLS OPENED" min={1} max={CELLS} value={probes} onChange={setProbes} tone="violet"
        help="How many of the 16 cells are searched, called nprobe in FAISS. Used by the index only." />
      <DemoButton onClick={() => setSeed((s) => s + 1)} primary>NEW DATA</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="RECALL" value={Math.round(recall * 100) + "%"} accent={recall > 0.95 ? "#34d399" : "#f87171"} />
        <StatReadout label="COMPARISONS" value={seen + " of " + N} accent="#fbbf24" />
        <StatReadout label="LENGTH OF THE RESULTS" value={avgLen.toFixed(2)} />
        <StatReadout label="LENGTH OF ALL VECTORS" value={all.toFixed(2)} accent="#94a3b8" />
      </div>
      <Legend items={[{ color: "#fbbf24", label: "returned" }, { color: "#f87171", label: "missed by the index" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Semantic search, recommendations and the retrieval step in <b>RAG</b> all
        come down to one operation: embed everything as a vector, then find the{" "}
        <b>k nearest</b> to your query. Click to drop the query anywhere and watch
        the top-k light up.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Euclidean</b> distance measures straight-line closeness, so it stays
          local.
        </DemoLI>
        <DemoLI>
          <b>Cosine</b> similarity measures the <i>angle</i> between vectors,
          ignoring magnitude, which is usually what you want for text embeddings.
        </DemoLI>
        <DemoLI>
          Put the query near the origin and switch between them. The retrieved set
          can change completely, because cosine pulls in everything along the
          direction of the query, the dashed ray, however far away it is.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Real systems run this over millions of vectors using approximate
        nearest-neighbor indexes such as HNSW and IVF, which trade a sliver of
        accuracy for massive speed. The idea you feel here, ranking by a distance in
        embedding space, is exactly what they accelerate.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is the literal engine of modern retrieval. Semantic search,
        recommendation, deduplication and the retrieval step of <b>RAG</b> all embed
        items as vectors and fetch the k nearest to a query. It is why vector
        databases exist, Pinecone and Weaviate and pgvector and FAISS, and why
        "embed then retrieve" is the default way to give an LLM access to private or
        up-to-date knowledge.
      </DemoP>
      <DemoP>Three practical realities live here:</DemoP>
      <DemoUL>
        <DemoLI>
          The <b>metric</b> matters. Cosine and Euclidean can return different
          neighbors, and most text embeddings are tuned for cosine.
        </DemoLI>
        <DemoLI>
          Exact kNN does not scale to millions of vectors, so production uses
          approximate indexes (HNSW graphs, IVF, product quantization) that trade a
          little recall for orders-of-magnitude speed.
        </DemoLI>
        <DemoLI>
          Retrieval quality, meaning the right k plus good embeddings plus optional
          reranking, is usually what makes or breaks a RAG system, more than the LLM
          itself.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Vector Search"
      subtitle="Find the closest vectors, and skip most of the comparisons without missing much."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each dot is a stored vector and the white dot is your query. Yellow rings are the results. With the index, only the shaded cells are searched, and red rings are true neighbors it missed.",
  tries: [
    { ask: "Compare cosine, Euclidean and dot product. Which one prefers long vectors?",
      set: { "// SEARCH": "Compare all", "// METRIC": "Dot product", "// NEIGHBORS K": 10 }, do: [], after: 300, check: ["LENGTH OF THE RESULTS > 1.1"],
      see: "The dot product returns the outermost points, far away from the query.",
      why: "It multiplies the lengths. Cosine ignores them and takes everything along the ray, Euclidean stays close to the query. If all vectors have length 1, all three agree." },
    { ask: "Use the index and open a single cell.",
      set: { "// SEARCH": "IVF index", "// METRIC": "Euclidean", "// NEIGHBORS K": 10, "// CELLS OPENED": 1 }, do: [], after: 300, check: ["RECALL < 95%"],
      see: "Only 45 comparisons instead of 320, but some neighbors are missed.",
      why: "The query is close to a border, and the missing ones are just behind it." },
    { ask: "Open four cells.",
      set: { "// SEARCH": "IVF index", "// METRIC": "Euclidean", "// NEIGHBORS K": 10, "// CELLS OPENED": 4 }, do: [], after: 300, check: ["RECALL > 95%"],
      see: "Everything is found, still with less than a third of the work.",
      why: "This is the dial of every approximate search: more cells, better recall, more time. With millions of vectors the saving is much larger." },
  ],
  math: [String.raw`\text{recall@}k=\frac{|\,\text{found}\cap\text{true top }k\,|}{k}`, "Which share of the true nearest neighbors the index returned. Measure it against an exact search on a sample."],
  trap: "Using a different metric than the embedding model was trained with. Read its documentation, and normalize the vectors if it uses cosine.",
  say: "Exact search compares the query with every vector, which is fine up to perhaps a million. Beyond that I use an approximate index: HNSW for high recall and speed at the cost of memory, IVF with product quantization if memory is tight. I report recall at k together with latency, and I check how filters interact with the index.",
};

window.mountDemo(<VectorSearchDemo />);
