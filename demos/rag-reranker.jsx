// demos/rag-reranker.jsx — two-stage retrieval: bi-encoder recall + cross-encoder rerank.
//
// First-stage retrieval is cheap and lexical (a bi-encoder / TF-IDF here): fast
// over a whole corpus, but it ranks by surface overlap and underrates docs that
// are relevant in meaning, not words. A reranker (a cross-encoder that reads the
// query and doc *together*) re-scores the small candidate pool much closer to
// true relevance and reorders it. We grade each doc's true relevance (0/1/2),
// retrieve by TF-IDF, then rerank by a noisy estimate of the true grade, and show
// nDCG jump as the high-relevance docs the lexical stage buried float to the top.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const QUESTION = "How can I lower my electricity bill at home?";
const DOCS = [["How to pay your electricity bill online", 0], ["Your electricity bill explained line by line", 0], ["Why the electricity bill comes once a month at home", 0], ["How to lower the bill for your car insurance", 0], ["Turning the heating at home down by one degree saves six percent", 2], ["LED lamps lower the cost of lighting by 80 percent", 2], ["An old fridge can use a third of all electricity in a flat", 2], ["Washing at 30 degrees needs less electricity than at 60", 1], ["Devices on standby draw power all night in every home", 1], ["The history of electricity in the 19th century", 0], ["A home office needs a good desk and chair", 0], ["Solar panels on the roof pay off after about twelve years", 1]];
const COL = ["#94a3b8", "#60a5fa", "#34d399"], FIRST = window.rankOf(window.wordSearch(DOCS.map((d) => d[0]))(QUESTION)), ROW = 38, TRIES = 300;
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
// nDCG: helpful texts count more the higher they stand. 1 is a perfect order.
const ndcg = (o, n) => { const g = (l) => l.slice(0, n).reduce((s, v, i) => s + v / Math.log2(i + 2), 0); return g(o.map((i) => DOCS[i][1])) / g(DOCS.map((d) => d[1]).sort((a, b) => b - a)); };
function rerank(pool, quality, seed) { const r = window.repeatableRandom(seed), s = DOCS.map((d) => d[1] + (1 - quality) * 3 * gauss(r)), kept = FIRST.slice(0, pool); return [...kept].sort((a, b) => s[b] - s[a]); }

function RagRerankerDemo() {
  const mobile = window.useIsMobile ? window.useIsMobile() : false;
  const [pool, setPool] = _useState(6);
  const [n, setN] = _useState(4);
  const [quality, setQuality] = _useState(0.9);
  const [seed, setSeed] = _useState(1);
  const last = rerank(pool, quality, seed), avg = _useMemo(() => { let s = 0; for (let k = 0; k < TRIES; k++) s += ndcg(rerank(pool, quality, 1000 + k), n); return s / TRIES; }, [pool, quality, n]), before = ndcg(FIRST, n), out = FIRST.slice(pool).filter((i) => DOCS[i][1] === 2).length;

  const mono = { fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.04em", color: "var(--muted)" };
  const row = (i, p, dim) => (
    <div key={i} style={{ height: ROW, display: "flex", alignItems: "center", gap: 6, opacity: dim ? 0.38 : 1 }}>
      <span style={{ ...mono, width: 16, textAlign: "right" }}>{p + 1}</span>
      <span style={{ flex: 1, minWidth: 0, height: ROW - 6, display: "flex", alignItems: "center", fontSize: mobile ? 9.5 : 11.5, lineHeight: 1.2, padding: "0 7px", borderRadius: 6, border: `1px solid ${COL[DOCS[i][1]]}88`, background: `${COL[DOCS[i][1]]}1c`, overflow: "hidden" }}>{DOCS[i][0]}</span>
    </div>
  );
  const stage = (
    <div style={{ width: "100%" }}>
      <div style={{ fontSize: 14, marginBottom: 8 }}><b>{QUESTION}</b></div>
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr 26px 1fr" : "1fr 90px 1fr" }}>
        <div>
          <div style={{ ...mono, height: 26 }}>1. FAST SEARCH: COMPARES WORDS</div>
          {FIRST.map((i, p) => <React.Fragment key={i}>{row(i, p, p >= pool)}</React.Fragment>)}
        </div>
        <svg viewBox={`0 0 90 ${26 + ROW * 12}`} preserveAspectRatio="none" style={{ width: "100%", height: 26 + ROW * 12, display: "block" }} aria-hidden="true">
          {last.map((i, p) => { const y0 = 26 + (FIRST.indexOf(i) + 0.5) * ROW, y1 = 26 + (p + 0.5) * ROW; return <path key={i} d={`M4 ${y0} C45 ${y0} 45 ${y1} 86 ${y1}`} fill="none" stroke={COL[DOCS[i][1]]} strokeWidth={DOCS[i][1] === 2 ? 3 : 1.4} opacity={p < n ? 0.95 : 0.35} vectorEffect="non-scaling-stroke" />; })}
          {pool < 12 && <line x1="0" x2="90" y1={26 + pool * ROW} y2={26 + pool * ROW} stroke="#fbbf24" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        </svg>
        <div>
          <div style={{ ...mono, height: 26 }}>2. RERANKER: READS QUESTION AND TEXT TOGETHER</div>
          {last.map((i, p) => <React.Fragment key={i}>{row(i, p, p >= n)}</React.Fragment>)}
          {pool < 12 && <div style={{ ...mono, color: "#fbbf24", padding: "10px 0 0 22px", lineHeight: 1.5 }}>{12 - pool} texts below the yellow line are never read</div>}
        </div>
      </div>
    </div>
  );
  const controls = (
    <ControlGroup>
      <Slider label="// TEXTS THE RERANKER READS" min={2} max={12} step={1} value={pool} onChange={setPool} help="The best ones from the fast search. Each costs one run of the slow model." />
      <Slider label="// TEXTS KEPT AT THE END" min={2} max={6} step={1} value={n} onChange={setN} tone="violet" help="These go into the prompt. The quality is measured on them." />
      <Slider label="// QUALITY OF THE RERANKER" min={0.3} max={1} step={0.05} value={quality} onChange={setQuality} help="1: it always knows how helpful a text is. Lower values add random mistakes." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>TRY AGAIN</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="QUALITY OF THE FAST SEARCH" value={Math.round(before * 100) + "%"} accent="#94a3b8" />
        <StatReadout label="QUALITY AFTER RERANKING" value={Math.round(avg * 100) + "%"} accent={avg > before + 0.02 ? "#34d399" : "#f87171"} />
        <StatReadout label="BEST TEXTS NEVER READ" value={out + " of 3"} accent={out ? "#fbbf24" : "#34d399"} />
        <StatReadout label="RUNS OF THE SLOW MODEL" value={pool} accent="#c084fc" />
      </div>
      <Legend items={[{ color: COL[2], label: "very helpful" }, { color: COL[1], label: "a bit helpful" }, { color: COL[0], label: "not helpful" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A search over millions of texts has to be fast. So the question and the texts are
        turned into numbers <b>separately</b>, and only the numbers are compared. Texts with
        similar words come first, helpful or not.
      </DemoP>
      <DemoUL>
        <DemoLI>
          The <b>reranker</b> reads the question and one text together. It can judge whether
          the text really helps, but it has to run once per text.
        </DemoLI>
        <DemoLI>
          That is why it sees only the best few of the fast search.
        </DemoLI>
        <DemoLI>
          What the fast search leaves out is <b>lost</b>. The reranker can only sort what it
          gets.
        </DemoLI>
      </DemoUL>
      <DemoP>
        So the two steps have different jobs. The first one should miss nothing, the second
        one should bring the best to the top. The reranker on this page is a stand-in: it
        knows the right order and makes as many mistakes as you allow. The quality shown is
        the average of 300 tries.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Retrieve-then-rerank is the backbone of modern RAG and search. Stage one
        maximizes recall cheaply, with dense bi-encoders, BM25 or the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/multi-query/`} style={{ color: "#a855f7" }}>multi-query fusion</a>{" "}
        from the last demo. Stage two maximizes precision with a slow, accurate
        cross-encoder or an LLM grader over the shortlist. Splitting recall from
        precision is what makes high-quality retrieval affordable at corpus scale,
        and it pairs with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/rag-chunking/`} style={{ color: "#a855f7" }}>chunking</a>{" "}
        and HyDE in the pipeline.
      </DemoP>
      <DemoP>The ceiling is the catch:</DemoP>
      <DemoUL>
        <DemoLI>
          The reranker can only reorder what the first stage retrieved, so a relevant
          doc missing from the pool is lost no matter how good it is.
        </DemoLI>
        <DemoLI>
          That is exactly why pool size, meaning recall, and reranker quality,
          meaning precision, are the two knobs here.
        </DemoLI>
        <DemoLI>
          In practice rerankers are distilled cross-encoders or LLM listwise rankers,
          and the same idea, cheap candidate generation then expensive scoring,
          recurs in recommenders and even speculative decoding.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="RAG Reranker"
      subtitle="First search fast, then read carefully"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Left is the order of the fast search over all texts. Right is the order after reranking.","Green texts really help. The lines show where each text moves.","Texts below the yellow line are never read by the reranker."],
  tries: [
    { ask: "What does the reranker improve?",
      set: { "// TEXTS THE RERANKER READS": 6, "// QUALITY OF THE RERANKER": 0.9 }, do: [], after: 400, check: ["QUALITY AFTER RERANKING > 35", "BEST TEXTS NEVER READ = 2 of 3"],
      see: "The lamp tip moves from place 4 to the top. But two of the three best texts lie below the yellow line.",
      why: "The reranker understands that lamps save electricity. It never sees the tips about heating and the old fridge." },
    { ask: "What if it may read everything?",
      set: { "// TEXTS THE RERANKER READS": 12, "// QUALITY OF THE RERANKER": 0.9 }, do: [], after: 400, check: ["QUALITY AFTER RERANKING > 90", "BEST TEXTS NEVER READ = 0 of 3"],
      see: "All helpful texts are at the top now.",
      why: "Nothing was lost in the first step. With twelve texts this is cheap, with a million it would take hours." },
    { ask: "Does a poor reranker still help?",
      set: { "// TEXTS THE RERANKER READS": 12, "// QUALITY OF THE RERANKER": 0.3 }, do: [], after: 400, check: ["QUALITY AFTER RERANKING < 80"],
      see: "The quality is far below the good reranker, although it reads the same texts.",
      why: "Now its mistakes are as large as the differences between the texts. Reading more texts also means more chances for a wrong favorite." },
  ],
  math: [String.raw`\text{nDCG@}n = \frac{1}{Z} \sum_{i=1}^{n} \frac{\text{rel}_i}{\log_2(i + 1)}`, "The quality adds up how helpful each text is, and lower places count less. Z is the value of a perfect order, so 100% is the best possible."],
  trap: "Buying a better reranker when the first search is the problem. Check first how many good texts reach the reranker.",
  say: "A bi-encoder embeds question and text separately, so texts can be prepared in advance. A cross-encoder reads both together, which is more exact but costs one run per pair. Typical: fetch 50 to 200, rerank, keep 5.",
};

window.mountDemo(<RagRerankerDemo />);
