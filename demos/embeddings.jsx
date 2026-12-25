// demos/embeddings.jsx — word-embedding geometry: nearest neighbors + analogies.
// A small hand-built 2D embedding space (real embeddings are higher-D but behave
// the same way) arranged so analogy parallelograms hold.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Slider, Toggle,
} = window;

const W = 720, H = 440, MW = 500, PAD = 26;
const CAT = { people: "#c084fc", work: "#f472b6", geo: "#60a5fa", animal: "#34d399", food: "#fbbf24", other: "#cbd5e1" };

// A map drawn by hand, so that the well-known effects fit into two dimensions.
const WORDS = [
  ["man", -4.6, 0.4, "people"], ["woman", -2.9, 0.5, "people"], ["king", -4.4, 2.2, "people"], ["queen", -2.8, 2.1, "people"], ["boy", -4.7, -0.8, "people"], ["girl", -3.1, -0.7, "people"],
  ["doctor", -4.3, 4.3, "work"], ["nurse", -2.4, 4.4, "work"], ["engineer", -5.1, 5.0, "work"], ["teacher", -3.2, 5.0, "work"],
  ["france", -2.6, -3.3, "geo"], ["paris", -2.2, -1.8, "geo"], ["italy", -1.0, -3.4, "geo"], ["rome", -0.5, -2.0, "geo"], ["japan", -4.2, -4.4, "geo"], ["tokyo", -3.9, -2.9, "geo"], ["spain", 0.4, -4.3, "geo"], ["madrid", 0.8, -2.9, "geo"],
  ["cat", 2.7, -1.6, "animal"], ["dog", 3.6, -1.9, "animal"], ["lion", 2.4, -3.0, "animal"], ["tiger", 3.2, -3.4, "animal"], ["wolf", 4.4, -2.9, "animal"], ["fox", 4.8, -2.0, "animal"],
  ["apple", 2.9, 3.9, "food"], ["banana", 3.9, 3.5, "food"], ["bread", 2.6, 2.9, "food"], ["cheese", 4.0, 4.4, "food"],
  ["river", -0.9, 1.5, "other"], ["water", -0.4, 0.4, "other"], ["money", 2.2, 0.9, "other"], ["loan", 1.8, 0.0, "other"], ["bank", 0.7, 0.8, "other"],
];
const V = {}; WORDS.forEach(([w, x, y, c]) => (V[w] = { x, y, c }));
const ANALOGIES = { royal: ["man", "king", "woman"], capital: ["france", "paris", "italy"], bias: ["man", "doctor", "woman"] };
const mapX = (x) => PAD + (x + 5.6) / 11.2 * (MW - 2 * PAD - 20), mapY = (y) => H - PAD - (y + 5) / 10.3 * (H - 2 * PAD);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const ranked = (v, skip) => WORDS.map(([w]) => ({ w, d: dist(V[w], v) })).filter((o) => !skip.includes(o.w)).sort((a, b) => a.d - b.d);

function EmbeddingsDemo() {
  const canvasRef = _useRef(null);
  const [mode, setMode] = _useState("neighbors");
  const [selected, setSelected] = _useState("king");
  const [preset, setPreset] = _useState("royal");
  const [own, setOwn] = _useState(["paris", "tokyo", "france"]);
  const tri = preset === "own" ? own : ANALOGIES[preset], [a, b, c] = tri, full = tri.length === 3;
  const target = mode === "neighbors" ? V[selected] : full ? { x: V[b].x - V[a].x + V[c].x, y: V[b].y - V[a].y + V[c].y } : null;
  const list = target ? ranked(target, mode === "neighbors" ? [selected] : tri).slice(0, 6) : [];

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const text = (s, x, y, col = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = col; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "middle"; ctx.fillText(s, x, y); };
    text(mode === "neighbors" ? "CLICK ANY WORD" : preset === "own" ? "CLICK THREE WORDS: FROM, TO, AND A NEW START" : "THE SAME STEP, TAKEN FROM ANOTHER WORD", 0, 7);
    const hot = new Set(mode === "neighbors" ? [selected, ...list.slice(0, 4).map((o) => o.w)] : [...tri, ...(list[0] ? [list[0].w] : [])]);
    if (mode === "neighbors") { ctx.strokeStyle = "rgba(251,191,36,0.55)"; ctx.lineWidth = 1.4; for (const o of list.slice(0, 4)) { ctx.beginPath(); ctx.moveTo(mapX(target.x), mapY(target.y)); ctx.lineTo(mapX(V[o.w].x), mapY(V[o.w].y)); ctx.stroke(); } }
    const arrow = (p, q, col) => { const x1 = mapX(p.x), y1 = mapY(p.y), x2 = mapX(q.x), y2 = mapY(q.y), g = Math.atan2(y2 - y1, x2 - x1); ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - 11 * Math.cos(g - 0.4), y2 - 11 * Math.sin(g - 0.4)); ctx.lineTo(x2 - 11 * Math.cos(g + 0.4), y2 - 11 * Math.sin(g + 0.4)); ctx.fill(); };
    if (mode === "analogy" && tri.length > 1) arrow(V[a], V[b], "#94a3b8");
    if (mode === "analogy" && full) { arrow(V[c], target, "#fbbf24"); ctx.setLineDash([4, 3]); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(mapX(target.x), mapY(target.y), 11, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    for (const [w, x, y, k] of WORDS) { const on = hot.has(w), px = mapX(x), py = mapY(y); ctx.globalAlpha = on ? 1 : 0.6; ctx.fillStyle = CAT[k]; ctx.beginPath(); ctx.arc(px, py, on ? 6 : 4, 0, 7); ctx.fill(); if (w === (mode === "neighbors" ? selected : list[0] && list[0].w)) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); } text(w, px + 10, py, on ? "#fff" : "#cbd5e1", (on ? "600 " : "") + "12px JetBrains Mono, monospace"); ctx.globalAlpha = 1; }
    // the ranking on the right
    const x0 = MW + 20; ctx.strokeStyle = "rgba(148,163,184,0.18)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(MW, 0); ctx.lineTo(MW, H); ctx.stroke();
    text(mode === "neighbors" ? `CLOSEST TO "${selected}"` : full ? `${b} − ${a} + ${c}` : "PICK MORE WORDS", x0, 26, "#e2e8f0", "600 12px JetBrains Mono, monospace");
    list.forEach((o, i) => { const y = 62 + i * 46; text(`${i + 1}. ${o.w}`, x0, y, i ? "#cbd5e1" : "#fff", "600 13px JetBrains Mono, monospace"); text("distance " + o.d.toFixed(1), W, y, "#94a3b8", "10px JetBrains Mono, monospace", "right"); ctx.fillStyle = "rgba(148,163,184,0.15)"; ctx.fillRect(x0, y + 11, W - x0, 6); ctx.fillStyle = CAT[V[o.w].c]; ctx.fillRect(x0, y + 11, (W - x0) * Math.exp(-o.d / 2.2), 6); });
  }, [mode, selected, preset, own]);

  const onDown = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
    let hit = null, bd = 34; for (const [w, x, y] of WORDS) { const d = Math.min(Math.hypot(mapX(x) - mx, mapY(y) - my), Math.hypot(mapX(x) + 28 - mx, mapY(y) - my)); if (d < bd) { bd = d; hit = w; } }
    if (!hit) return;
    if (mode === "neighbors") setSelected(hit); else { setPreset("own"); setOwn((o) => (preset !== "own" || o.length >= 3 ? [hit] : o.includes(hit) ? o : [...o, hit])); }
  };
  const stage = <canvas ref={canvasRef} onPointerDown={onDown} style={{ cursor: "pointer", maxWidth: "100%", borderRadius: 4 }} />;

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// MODE" value={mode} onChange={setMode} options={[{ value: "neighbors", label: "Neighbors" }, { value: "analogy", label: "Analogy" }]}
        help="Neighbors lists the closest words. Analogy takes the step from one word to another and repeats it from a third." />
      <SegmentedControl label="// WORD" value={selected} onChange={(v) => { setSelected(v); setMode("neighbors"); }} options={["king", "paris", "cat", "bank"].map((w) => ({ value: w, label: w }))}
        help="Or click any word in the map." />
      <SegmentedControl label="// ANALOGY" tone="violet" value={preset} onChange={(v) => { setPreset(v); setMode("analogy"); }}
        options={[{ value: "royal", label: "king − man + woman" }, { value: "capital", label: "paris − france + italy" }, { value: "bias", label: "doctor − man + woman" }, { value: "own", label: "Your own" }]} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label={mode === "neighbors" ? "CLOSEST WORD" : "ANSWER"} value={list[0] ? list[0].w : "..."} accent="#fbbf24" />
        <StatReadout label="DISTANCE" value={list[0] ? list[0].d.toFixed(1) : "..."} />
      </div>
      <Legend items={[["people", "people"], ["work", "jobs"], ["geo", "places"], ["animal", "animals"], ["food", "food"]].map(([k, l]) => ({ color: CAT[k], label: l }))} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        Embeddings turn words into vectors so that <b>distance means similarity</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          In <b>Neighbors</b> mode, click any word and its nearest vectors light
          up. Same-category words cluster, because the model puts things used in
          similar contexts near each other.
        </DemoLI>
        <DemoLI>
          <b>Directions</b> carry meaning too. The vector from "man" to "king" is
          about the same as the one from "woman" to "queen", so{" "}
          <i>king &minus; man + woman</i> lands right next to "queen".
        </DemoLI>
        <DemoLI>
          The same trick gives you capitals from countries. These are the word2vec
          analogies, drawn here as parallelograms.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This map is drawn by hand, so that the effects fit into two dimensions. Real
        embeddings have hundreds of dimensions and are learned from text. The analogies
        work there too, but less reliably.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Embeddings are the common currency of modern AI. Every LLM starts by
        mapping tokens to vectors, and the same idea drives semantic search,
        recommendation, retrieval-augmented generation, clustering and
        de-duplication. "Similar things sit close together" is what lets a model
        generalize from the words, images or users it saw to the ones it did not.
      </DemoP>
      <DemoP>
        Directions having meaning was the first clear sign that learned
        representations capture structure rather than a lookup table. That idea
        extends three ways:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Sentence and document embeddings carry it from single words up to whole
          passages.
        </DemoLI>
        <DemoLI>
          CLIP puts images and text in one shared space, so the distance works
          across modalities.
        </DemoLI>
        <DemoLI>
          Cosine similarity over these vectors, backed by an approximate
          nearest-neighbor index, is the retrieval step inside every RAG system
          and vector database.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Embedding Atlas"
      subtitle="Meaning as a place on a map: close words are similar, and directions stand for relations."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/huggingface_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Every word is a point. Words with similar meaning are close together. The list on the right ranks all words by distance. The map is drawn by hand to show effects found in real embeddings.",
  tries: [
    { ask: "What is close to the word “bank”?",
      set: { "// MODE": "Neighbors", "// WORD": "bank" }, do: [], after: 300, check: ["DISTANCE < 2"],
      see: "Water and river, but also loan and money.",
      why: "One word has one point, even if it has two meanings. It ends up in between. Transformers solve this by computing a new vector for every sentence." },
    { ask: "Take the step from man to king and start at woman.",
      set: { "// MODE": "Analogy", "// ANALOGY": "king − man + woman" }, do: [], after: 300, check: ["ANSWER = queen"],
      see: "You land next to queen.",
      why: "The difference between two vectors stands for a relation, here “royal”. The same step works from other words. Try the capitals as well." },
    { ask: "Do the same with doctor.",
      set: { "// MODE": "Analogy", "// ANALOGY": "doctor − man + woman" }, do: [], after: 300, check: ["ANSWER = nurse"],
      see: "The answer is nurse.",
      why: "Embeddings learn which words occur together, including the prejudices in the text. This was found in vectors trained on news articles." },
  ],
  math: [String.raw`\cos(a,b)=\frac{a\cdot b}{\|a\|\,\|b\|}`, "Real systems compare the directions of two vectors. 1 means same direction, 0 means unrelated."],
  trap: "Trusting the famous analogies too much. The usual test excludes the three input words. If you allow them, the closest word is often simply the one you started from.",
  say: "An embedding maps discrete items to vectors so that similar items are close. It can be learned by predicting neighbors, as in word2vec, or as the first layer of a larger model. Static embeddings give one vector per word, contextual ones a new vector per sentence. For search I use a model trained for sentence similarity, not raw token embeddings.",
};

window.mountDemo(<EmbeddingsDemo />);
