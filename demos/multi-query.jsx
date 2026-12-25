// demos/multi-query.jsx — multi-query retrieval + Reciprocal Rank Fusion.
//
// One phrasing of a question retrieves one slice of the relevant docs; a
// different phrasing catches others. Multi-query generates several variants of
// the query, retrieves a ranked list for each (real TF-IDF cosine over a small
// corpus), and fuses them with Reciprocal Rank Fusion:
//     RRF(d) = Σ_variants 1 / (K + rank_v(d)).
// Docs ranked high across many phrasings float to the top, so fused recall beats
// the best single query — the workhorse behind RAG-Fusion and query expansion.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, SegmentedControl, Toggle, TextField,
} = window;

const DOCS = [
  ["Weight decay penalizes large weights", 1], ["Dropout switches off random neurons during training", 1], ["Early stopping ends training when the validation loss rises", 1], ["More training examples improve results on unseen data", 1], ["Data augmentation adds changed copies of the inputs", 1],
  ["Batch normalization makes training faster", 0], ["Gradient descent lowers the training loss", 0], ["Large models need more memory", 0], ["Reduce the size of a model with pruning", 0], ["Random forests vote over many trees", 0], ["A confusion matrix shows errors per class", 0], ["Validation data is held back before training", 0], ["Attention weights show which words matter", 0], ["Copies of the data are stored in two places", 0],
];
const WORDINGS = ["How do I reduce overfitting of large models?", "Regularize with weight decay or dropout of random neurons", "How to get better results on unseen data", "Stop when the validation loss starts to rise", "Create more examples with changed copies of the data"];
const search = window.wordSearch(DOCS.map((d) => d[0])), GOOD = DOCS.filter((d) => d[1]).length;

function MultiQueryDemo() {
  const mobile = window.useIsMobile ? window.useIsMobile() : false;
  const [n, setN] = _useState(4);
  const [top, setTop] = _useState(5);
  const [K, setK] = _useState(60);
  const [own, setOwn] = _useState("");
  const asks = [...WORDINGS.slice(0, n), ...(own.trim() ? [own.trim()] : [])], lists = asks.map((q) => { const s = search(q), o = window.rankOf(s).filter((i) => s[i] > 0); return DOCS.map((_, i) => o.indexOf(i) + 1); });   // 0 = not in this list
  const score = DOCS.map((_, i) => lists.reduce((s, l) => s + (l[i] ? 1 / (K + l[i]) : 0), 0)), order = window.rankOf(score), fused = DOCS.map((_, i) => (score[i] > 0 ? order.indexOf(i) + 1 : 0));
  const found = (l) => DOCS.filter((d, i) => d[1] && l[i] && l[i] <= top).length, each = lists.map(found), both = found(fused), avg = each.reduce((a, b) => a + b, 0) / each.length;

  const mono = { fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.04em" }, cols = `minmax(0,1fr) repeat(${lists.length}, ${mobile ? 26 : 44}px) ${mobile ? 40 : 58}px`;
  const cell = (r, right, key, strong) => <span key={key} style={{ ...mono, fontSize: 11, textAlign: "center", padding: "4px 0", borderRadius: 4, fontWeight: r && r <= top ? 700 : 400, color: r && r <= top ? "#fff" : "#64748b", background: r && r <= top ? (right ? "rgba(52,211,153,0.55)" : "rgba(248,113,113,0.35)") : "rgba(148,163,184,0.05)", outline: strong ? "1px solid rgba(192,132,252,0.5)" : "none" }}>{r || "·"}</span>;
  const stage = (
    <div style={{ width: "100%", display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gap: 4 }}>
        {asks.map((q, i) => <div key={i} style={{ fontSize: 12.5, lineHeight: 1.4 }}><span style={{ ...mono, color: "#60a5fa", marginRight: 8 }}>{i < n ? "Q" + (i + 1) : "YOU"}</span>{q}</div>)}
      </div>
      <div style={{ display: "grid", gap: 3 }}>
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 4, ...mono, color: "var(--muted)" }}><span>TEXT, SORTED BY THE JOINT LIST</span>{asks.map((_, i) => <span key={i} style={{ textAlign: "center", color: "#60a5fa" }}>{i < n ? "Q" + (i + 1) : "YOU"}</span>)}<span style={{ textAlign: "center", color: "#c084fc" }}>JOINT</span></div>
        {order.map((i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: cols, gap: 4, alignItems: "center", borderTop: fused[i] === top + 1 ? "1px dashed rgba(192,132,252,0.6)" : "1px solid transparent" }}>
            <span style={{ fontSize: 12, lineHeight: 1.3, color: DOCS[i][1] ? "#6ee7b7" : "#94a3b8" }}>{DOCS[i][0]}</span>
            {lists.map((l, j) => cell(l[i], DOCS[i][1], j))}{cell(fused[i], DOCS[i][1], "f", true)}
          </div>
        ))}
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 4, alignItems: "center", ...mono, marginTop: 4 }}><span style={{ color: "var(--muted)" }}>HELPFUL TEXTS FOUND, OF {GOOD}</span>{each.map((v, i) => <b key={i} style={{ textAlign: "center", fontSize: 13 }}>{v}</b>)}<b style={{ textAlign: "center", fontSize: 13, color: "#c084fc" }}>{both}</b></div>
      </div>
    </div>
  );
  const controls = (
    <ControlGroup>
      <Slider label="// WORDINGS OF THE QUESTION" min={1} max={5} step={1} value={n} onChange={setN} help="Each wording is a search of its own. A language model would write them." />
      <Slider label="// TEXTS KEPT PER LIST" min={2} max={8} step={1} value={top} onChange={setTop} help="How many of the best texts are used. Colored numbers made it into the list." />
      <Slider label="// CONSTANT K" min={1} max={100} step={1} value={K} onChange={setK} tone="violet" help="Small: first places count much more. Large: being in many lists counts more. 60 is common." />
      <TextField label="// ADD YOUR OWN WORDING" value={own} onChange={setOwn} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="FOUND BY THE BEST SINGLE" value={Math.max(...each) + " of " + GOOD} accent="#60a5fa" />
        <StatReadout label="FOUND ON AVERAGE" value={avg.toFixed(1) + " of " + GOOD} accent="#94a3b8" />
        <StatReadout label="FOUND BY THE JOINT LIST" value={both + " of " + GOOD} accent="#c084fc" />
        <StatReadout label="SEARCHES" value={asks.length} />
      </div>
      <Legend items={[{ color: "#34d399", label: "helpful text" }, { color: "#f87171", label: "not helpful" }, { color: "#c084fc", label: "joint list" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        The same question can be asked in many ways, and each wording finds <b>different</b>{" "}
        texts. You do not know beforehand which one works best. So ask several times and join
        the lists.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Scores of different searches cannot be compared directly. <b>Places</b> can: first,
          second, third.
        </DemoLI>
        <DemoLI>
          Reciprocal rank fusion gives a text 1 / (K + place) points per list and adds them
          up.
        </DemoLI>
        <DemoLI>
          A text that is fairly high in <b>several</b> lists beats one that is first in only
          one.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The joint list is a safe choice, not always the best one. A poor wording adds poor
        texts. And every wording costs one more search, plus a call to the model that writes
        it.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Multi-query retrieval and RAG-Fusion are query-transformation techniques:
        spend a cheap LLM call to rewrite the query into several variants, retrieve
        for each, and fuse. Reciprocal Rank Fusion (Cormack et al., 2009) is the
        standard combiner precisely because it is score-agnostic. It works across retrievers with incomparable scores (dense, sparse/BM25, different
        embedders), which makes it the glue of hybrid search too. It sits beside{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/hyde/`} style={{ color: "#a855f7" }}>HyDE</a>{" "}
        and <a href={`${window.__DM_BASE || "../../"}visualize/rag-chunking/`} style={{ color: "#a855f7" }}>chunking</a>{" "}
        in the RAG toolbox.
      </DemoP>
      <DemoP>
        The win is recall, surfacing relevant context a single query would miss, at the cost
        of extra LLM calls (the rewrites) and more retrieval, plus a
        longer candidate list that usually feeds a reranker before the model. The
        same fuse-many-rankings idea (step-back prompting, sub-question
        decomposition, ensembling retrievers) recurs throughout retrieval and search;
        RRF is just the simplest, most robust way to combine them.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Multi-Query & RAG-Fusion"
      subtitle="Ask in several ways and join the results"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each column is one wording of the question. The numbers are places in its result list.","Green cells are helpful texts that were found, red ones are useless finds.","The violet column joins all lists."],
  tries: [
    { ask: "How good is one wording?",
      set: { "// WORDINGS OF THE QUESTION": 1 }, do: [], after: 400, check: ["FOUND BY THE JOINT LIST = 1 of 5"],
      see: "Only one of the five helpful texts is found.",
      why: "The question uses words like “large” and “models”. The helpful texts talk about dropout, early stopping and more examples." },
    { ask: "Do four wordings find more?",
      set: { "// WORDINGS OF THE QUESTION": 4 }, do: [], after: 400, check: ["FOUND BY THE JOINT LIST = 4 of 5", "FOUND BY THE BEST SINGLE < 4"],
      see: "The joint list finds four, more than any single wording.",
      why: "Each wording has its own strengths. A text in first place somewhere gets enough points to stay near the top." },
    { ask: "Is more always better?",
      set: { "// WORDINGS OF THE QUESTION": 5 }, do: [], after: 400, check: ["FOUND BY THE JOINT LIST = 3 of 5"],
      see: "The fifth wording finds two helpful texts itself, but the joint list gets worse.",
      why: "It also brings in a useless text with the same words. All lists compete for five places. Allow more places and the loss is gone." },
  ],
  math: [String.raw`\text{RRF}(d) = \sum_{q} \frac{1}{K + \text{rank}_q(d)}`, "Each list q gives the text d points according to its place. K softens the advantage of the first places."],
  trap: "Adding up the raw scores of different searches. Their scales differ, and one search can drown out all others. Places are comparable.",
  say: "Reciprocal rank fusion needs no training and also joins keyword and vector search. Variants of the question come from a language model. The searches can run in parallel, so the delay is small.",
};

window.mountDemo(<MultiQueryDemo />);
