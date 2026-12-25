// demos/hyde.jsx — Hypothetical Document Embeddings (HyDE) for retrieval.
//
// Questions and documents don't embed to the same place: a query like "what
// causes X?" lands in a different region than the passages that answer it
// (query/document asymmetry). HyDE (Gao et al., 2022) fixes this by having the
// model first draft a HYPOTHETICAL answer — even a factually wrong one — which,
// being shaped like a document, embeds near the real answer passages. You then
// retrieve by the hypothetical's embedding instead of the bare query.
//
// 2D embedding space: four topic clusters of documents, one relevant to the
// query. The violet query sits offset from the relevant (green) cluster; the
// amber HyDE point is the centroid of M drafted answers, which lands inside it.
// Toggle the retrieval source and compare how many of the top-k are relevant.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle, TextField,
} = window;

const DOCS = [
  ["At low temperatures a lead acid battery gives less current to the starter motor", 0], ["How to start cold mornings with a warm breakfast", -1], ["Old yeast makes too little gas, so the dough stays dense", 1],
  ["What to do if a flat car tire goes unnoticed", -1], ["Blue light from a screen in the evening delays the hormone melatonin", 2], ["Clear nights lead to cold mornings because the ground loses heat", -1],
  ["Heavy rain leaves flat fields under water", -1], ["Thick engine oil makes the starter motor work harder at low temperatures", 0], ["How to scroll faster on a phone with one hand", -1],
  ["With a short proofing time the dough cannot rise and the loaf gets dense", 1], ["Babies sleep better after a warm bath", -1], ["Bright light and exciting news keep the brain awake in the evening", 2],
];
const ASK = [
  { label: "Car", q: "Why does my car not start on cold mornings?", good: "The battery is weak at low temperatures, so the starter motor gets too little current.", wrong: "A battery freezes at minus two degrees. The starter motor then gets no current until noon.", off: "Cold mornings come after clear nights, when the ground loses its heat." },
  { label: "Bread", q: "My bread is flat and heavy. What went wrong?", good: "The dough did not rise. Old yeast makes too little gas and a short proofing time leaves the loaf dense.", wrong: "Yeast is a mineral that makes gas. Too much salt turns the dough dense within a minute.", off: "Heavy rain can leave fields flat and under water." },
  { label: "Sleep", q: "Why can I not sleep after I scroll on my phone?", good: "The blue light of the screen delays melatonin, and exciting content keeps the brain awake in the evening.", wrong: "A screen sends out radio light that destroys all melatonin for a week in the evening.", off: "To scroll with one hand, move the bar of the phone to the bottom." },
];
const search = window.wordSearch(DOCS.map((d) => d[0]));

function HydeDemo() {
  const mobile = window.useIsMobile ? window.useIsMobile() : false;
  const [ask, setAsk] = _useState("0");
  const [draft, setDraft] = _useState("good");
  const [own, setOwn] = _useState("");
  const a = ASK[+ask], text = draft === "own" ? own || " " : a[draft], sides = [["THE QUESTION ITSELF", a.q, "#94a3b8"], ["THE INVENTED ANSWER", text, "#fbbf24"]].map(([title, t, col]) => { const s = search(t); return { title, t, col, s, order: window.rankOf(s), words: search.words(t) }; });
  const place = sides.map((v) => { const p = v.order.findIndex((i) => DOCS[i][1] === +ask) + 1; return v.s[v.order[p - 1]] > 0 ? p : 0; }), hits = sides.map((v) => v.order.slice(0, 2).filter((i) => DOCS[i][1] === +ask && v.s[i] > 0).length);
  const mark = (t, words, col) => t.split(" ").map((w, i) => { const on = words.has(search.stem(w)); return <React.Fragment key={i}>{i ? " " : ""}{on ? <b style={{ color: col }}>{w}</b> : w}</React.Fragment>; });

  const mono = { fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.04em", color: "var(--muted)" };
  const stage = (
    <div style={{ width: "100%", display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 14, alignItems: "start" }}>
      {sides.map((v, k) => (
        <div key={k}>
          <div style={{ ...mono, color: v.col, marginBottom: 5 }}>SEARCH WITH {v.title}</div>
          <div style={{ border: `1px solid ${v.col}`, background: `${v.col}14`, borderRadius: 8, padding: "9px 12px", fontSize: 13, lineHeight: 1.45, minHeight: mobile ? 0 : 76 }}>{v.t}</div>
          <div style={{ ...mono, margin: "10px 0 5px" }}>THE SIX BEST OF {DOCS.length} TEXTS</div>
          {v.order.slice(0, 6).map((i, p) => { const right = DOCS[i][1] === +ask; return (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "18px 1fr 34px", gap: 8, alignItems: "center", padding: "6px 8px", marginBottom: 5, borderRadius: 6, border: `1px solid ${right ? "#34d399" : "var(--border)"}`, background: right ? "rgba(52,211,153,0.12)" : "rgba(148,163,184,0.04)", opacity: v.s[i] > 0 ? 1 : 0.4 }}>
              <span style={mono}>{p + 1}</span>
              <span style={{ fontSize: 12, lineHeight: 1.4 }}>{mark(DOCS[i][0], v.words, v.col === "#94a3b8" ? "#fff" : v.col)}</span>
              <span style={{ ...mono, textAlign: "right" }}>{v.s[i].toFixed(2)}</span>
            </div>
          ); })}
        </div>
      ))}
    </div>
  );
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// QUESTION ABOUT" value={ask} onChange={setAsk} options={ASK.map((v, i) => ({ value: String(i), label: v.label }))} />
      <SegmentedControl label="// THE INVENTED ANSWER IS" value={draft} onChange={setDraft} options={[{ value: "good", label: "Good" }, { value: "wrong", label: "Wrong facts" }, { value: "off", label: "Off topic" }, { value: "own", label: "Your own" }]} help="A language model would write it in one call. Here you choose how well that went." />
      {draft === "own" && <TextField label="// YOUR INVENTED ANSWER" value={own} onChange={setOwn} />}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="BEST PLACE WITH THE QUESTION" value={place[0] || "not found"} accent={place[0] === 1 ? "#34d399" : "#f87171"} />
        <StatReadout label="BEST PLACE WITH THE ANSWER" value={place[1] || "not found"} accent={place[1] === 1 ? "#34d399" : "#f87171"} />
        <StatReadout label="RIGHT IN THE TOP 2, QUESTION" value={hits[0] + " of 2"} />
        <StatReadout label="RIGHT IN THE TOP 2, ANSWER" value={hits[1] + " of 2"} accent="#fbbf24" />
      </div>
      <Legend items={[{ color: "#34d399", label: "a text that answers the question" }, { color: "#fbbf24", label: "shared words" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        People ask in everyday words: my car does not start. The text that helps uses other
        words: battery, current, low temperatures. A search for the question finds texts that{" "}
        <b>sound like the question</b>, not texts that answer it.
      </DemoP>
      <DemoUL>
        <DemoLI>
          HyDE lets a language model <b>invent an answer</b> first, and then searches with
          that.
        </DemoLI>
        <DemoLI>
          The invented answer may contain <b>wrong facts</b>. It is only used for the search
          and then thrown away. What counts is that it uses the right words.
        </DemoLI>
        <DemoLI>
          If the model misunderstands the <b>topic</b>, the search follows it to the wrong
          place.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This page compares words, so the effect is easy to see. Real systems compare
        embeddings, which know that a car and a battery belong together. The gap is smaller
        there, but it does not disappear.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        HyDE (Gao et al., 2022) is a query-transformation step that sits in front
        of normal dense retrieval. It pairs with the rest of the RAG stack:{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/embeddings/`} style={{ color: "#a855f7" }}>embeddings</a>{" "}
        and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/vector-search/`} style={{ color: "#a855f7" }}>vector
        search</a> do the lookup, <a href={`${window.__DM_BASE || "../../"}visualize/rag-chunking/`} style={{ color: "#a855f7" }}>chunking</a>{" "}
        decides what's in the index, and HyDE reshapes the <i>query side</i> so it
        lands where the answers live. It's one of a family, alongside multi-query expansion, RAG-Fusion and step-back prompting,
        all spending a cheap extra LLM call to
        make retrieval hit.
      </DemoP>
      <DemoP>
        The tradeoffs the demo makes tangible: HyDE costs a generation per query
        (latency) and can backfire when the model has no idea what a plausible
        answer looks like (its drafts scatter, the centroid drifts). It shines on
        the asymmetric, jargon-light queries where the bare question is a poor search key, and degrades gracefully toward plain retrieval as the
        asymmetry shrinks, which is why you tune it per workload rather than
        switching it on blindly.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="HyDE: Hypothetical Document Embeddings"
      subtitle="Search with an invented answer instead of the question"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Both sides search the same twelve texts.","Left the search uses the question, right an answer invented by a language model.","Green texts really answer the question. Bold words are shared with the search."],
  tries: [
    { ask: "Why does the question miss its answer?",
      set: { "// QUESTION ABOUT": "Car", "// THE INVENTED ANSWER IS": "Good" }, do: [], after: 400, check: ["RIGHT IN THE TOP 2, QUESTION = 0 of 2", "RIGHT IN THE TOP 2, ANSWER = 2 of 2"],
      see: "The question finds a breakfast tip and a flat tire. The invented answer finds both helpful texts.",
      why: "The question shares words like “cold” and “mornings” with the wrong texts. The answer talks about the battery and the starter motor, like the helpful ones." },
    { ask: "Must the invented answer be true?",
      set: { "// QUESTION ABOUT": "Bread", "// THE INVENTED ANSWER IS": "Wrong facts" }, do: [], after: 400, check: ["RIGHT IN THE TOP 2, ANSWER = 2 of 2"],
      see: "The invented answer is nonsense, and still both helpful texts come first.",
      why: "It uses the right words: yeast, gas, dough, dense. The wrong facts are never shown to anyone." },
    { ask: "When does it go wrong?",
      set: { "// QUESTION ABOUT": "Sleep", "// THE INVENTED ANSWER IS": "Off topic" }, do: [], after: 400, check: ["RIGHT IN THE TOP 2, ANSWER = 0 of 2"],
      see: "The search now finds tips for scrolling with one hand.",
      why: "The model misunderstood the question. A search can only be as good as the direction it is given." },
  ],
  math: [String.raw`\hat{d} \sim \text{LLM}(q), \qquad \text{score}(d) = \cos\big(f(\hat{d}),\, f(d)\big)`, "A language model writes an answer d̂ to the question q. The search compares its embedding f with those of the real texts d."],
  trap: "Showing the invented answer to the user. It is only a search key. The final answer must be based on the texts that were found.",
  say: "HyDE turns a question-to-document search into a document-to-document search. It helps most without tuned retrievers. The price is one extra model call, and risk with topics the model does not know.",
};

window.mountDemo(<HydeDemo />);
