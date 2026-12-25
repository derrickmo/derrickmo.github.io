// demos/semantic-caching.jsx — semantic (embedding) cache for LLM responses.
//
// Instead of caching responses by an EXACT string match (which almost never
// hits, because users paraphrase), a semantic cache embeds the query and serves
// a stored answer when the nearest cached query is within a cosine-similarity
// threshold. That turns many paraphrases of the same intent into one model call.
// The risk is a FALSE HIT: two queries that are close in embedding space but
// actually need different answers — you serve the stale/wrong cached response.
//
// A live stream of queries (points placed around K intent directions in a 2-D
// "embedding space") arrives; each is matched against the cache by cosine
// similarity. The threshold slides between aggressive caching (high hit rate,
// big cost savings, more false hits) and conservative (the opposite). Real
// cosine geometry; the latency/cost numbers are a stylized but honest model.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, ControlGroup, Legend, useIsMobile, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 150, GREEN = "#34d399", RED = "#f87171", BLUE = "#60a5fa", MODEL_MS = 900, CACHE_MS = 20;
// Real systems use embeddings. Here a small list of words with the same meaning does that job.
const SAME = { forgot: "reset", change: "reset", login: "password", money: "refund", parcel: "order", package: "order", delivery: "order", track: "where", arrive: "where", stop: "cancel", end: "cancel", membership: "subscription", plan: "subscription", cost: "price", much: "price", fee: "price", flights: "flight", open: "hours", opening: "hours" };
const plain = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(" ").map((w) => SAME[w] || w).join(" ");
// question, and which answer it needs
const STREAM = [["How do I reset my password?", "pw"], ["I forgot my password", "pw"], ["Where is my order?", "where"], ["Flight from Boston to Paris", "bp"], ["How can I change my password?", "pw"], ["What are your opening hours on Sunday?", "sun"], ["Track my package please", "where"], ["How do I cancel my subscription?", "cs"], ["How do I cancel my order?", "co"], ["Flight from Paris to Boston", "pb"], ["Stop my subscription", "cs"], ["When do you open on Sunday?", "sun"], ["When do you open on Monday?", "mon"], ["How much is the basic plan?", "basic"], ["How much is the family plan?", "family"], ["Password forgot, what now?", "pw"], ["When will my parcel arrive?", "where"], ["Price of the basic subscription", "basic"], ["I want to end my membership", "cs"], ["How do I reset my router?", "router"], ["Flights from Boston to Paris please", "bp"], ["Cancel an order", "co"], ["Is the shop open on Monday?", "mon"], ["Cost of the family plan?", "family"], ["Where is my refund?", "refund"], ["Where is my package?", "where"]];
const search = window.wordSearch(STREAM.map((s) => plain(s[0]))), SIM = STREAM.map((s) => search(plain(s[0]))), KEYS = ["boston", "paris", "sunday", "monday", "basic", "family", "router", "password", "order", "subscription", "refund"], keys = (i) => KEYS.filter((k) => plain(STREAM[i][0]).split(" ").includes(k)).join();
function serve(limit, names) { const cache = []; return STREAM.map(([, id], i) => { let b = -1; for (const c of cache) if ((!names || keys(c) === keys(i)) && (b < 0 || SIM[i][c] > SIM[i][b])) b = c; const hit = b >= 0 && SIM[i][b] >= limit - 1e-9; if (!hit) cache.push(i); return { near: b, sim: b >= 0 ? SIM[i][b] : 0, kind: !hit ? "model" : STREAM[b][1] === id ? "hit" : "wrong" }; }); }
const count = (l) => ({ hit: l.filter((x) => x.kind === "hit").length, wrong: l.filter((x) => x.kind === "wrong").length });

function SemanticCachingDemo() {
  const canvasRef = _useRef(null), mobile = window.useIsMobile ? window.useIsMobile() : false;
  const [limit, setLimit] = _useState(0.6);
  const [names, setNames] = _useState(false);
  const [upto, setUpto] = _useState(STREAM.length);
  const [running, setRunning] = _useState(false);
  const log = serve(limit, names), seen = log.slice(0, upto), c = count(seen), hits = c.hit + c.wrong, curve = _useMemo(() => Array.from({ length: 41 }, (_, i) => count(serve(i / 40, names))), [names]), ms = seen.length ? seen.reduce((s, x) => s + (x.kind === "model" ? MODEL_MS : CACHE_MS), 0) / seen.length : 0;
  _useEffect(() => { if (!running) return; const t = setTimeout(() => { if (upto < STREAM.length) setUpto(upto + 1); else setRunning(false); }, 450); return () => clearTimeout(t); }, [running, upto]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillText("ALL 26 QUESTIONS, FOR EVERY LIMIT", 0, 11); const n = STREAM.length, a = window.drawAxes(ctx, [30, 24, W - 8, H - 28], { x: [0, 1], y: [0, n], xTicks: [0, 0.2, 0.4, 0.6, 0.8, 1], yTicks: [0, 13, 26], xLabel: "limit" }), bw = (W - 38) / 41; curve.forEach((v, i) => { let y = 0; for (const [k, col] of [[v.hit, GREEN], [v.wrong, RED], [n - v.hit - v.wrong, BLUE]]) { const y0 = a.sy(y), y1 = a.sy(y + k); ctx.fillStyle = col; ctx.globalAlpha = col === BLUE ? 0.25 : 0.75; ctx.fillRect(30 + i * bw, y1, bw - 1, y0 - y1); y += k; } }); ctx.globalAlpha = 1; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(30 + (limit * 40 + 0.5) * bw, 24); ctx.lineTo(30 + (limit * 40 + 0.5) * bw, H - 28); ctx.stroke();
  });

  const mono = { fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.03em" }, LOOK = { hit: [GREEN, "from the cache"], wrong: [RED, "wrong answer"], model: [BLUE, "asks the model"] }, cols = mobile ? "minmax(0,1fr) minmax(0,1fr) 30px" : "minmax(0,1.05fr) minmax(0,1fr) 40px 104px";
  const stage = (
    <div style={{ width: "100%", display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gap: 1 }}>
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 8, ...mono, color: "var(--muted)", padding: "0 6px" }}><span>QUESTION</span><span>MOST SIMILAR ONE IN THE CACHE</span><span>SIM.</span>{!mobile && <span>ANSWER</span>}</div>
        {log.map((x, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: cols, gap: 8, alignItems: "center", padding: "1.5px 6px", borderLeft: `3px solid ${i < upto ? LOOK[x.kind][0] : "transparent"}`, background: i < upto && x.kind === "wrong" ? "rgba(248,113,113,0.14)" : "none", opacity: i < upto ? 1 : 0.18, fontSize: 11.5, lineHeight: 1.3 }}><span>{STREAM[i][0]}</span><span style={{ color: "var(--muted)" }}>{i < upto && x.sim > 0 ? STREAM[x.near][0] : ""}</span><span style={{ ...mono, color: x.sim >= limit && x.near >= 0 ? "#fff" : "#64748b" }}>{i < upto && x.sim > 0 ? x.sim.toFixed(2) : ""}</span>{!mobile && <span style={{ ...mono, color: LOOK[x.kind][0] }}>{i < upto ? LOOK[x.kind][1] : ""}</span>}</div>)}
      </div>
      <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />
    </div>
  );
  const controls = (
    <ControlGroup>
      <DemoButton onClick={() => { if (!running && upto >= STREAM.length) setUpto(0); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "PLAY FROM THE START"}</DemoButton>
      <Slider label="// HOW SIMILAR IS SIMILAR ENOUGH?" min={0} max={1} step={0.025} value={limit} onChange={setLimit} help="At this similarity or more, the stored answer is used." />
      <Toggle label="// NAMES AND THINGS MUST MATCH" checked={names} onChange={setNames} help="Also asks for the same city, day, product or object in both questions." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ANSWERED FROM THE CACHE" value={seen.length ? Math.round(100 * hits / seen.length) + "%" : "—"} accent={GREEN} />
        <StatReadout label="WRONG ANSWERS" value={c.wrong} accent={c.wrong ? RED : GREEN} />
        <StatReadout label="CALLS TO THE MODEL" value={`${seen.length - hits} of ${seen.length}`} accent={BLUE} />
        <StatReadout label="AVERAGE WAIT" value={Math.round(ms) + " ms"} accent="#c084fc" />
      </div>
      <Legend items={[{ color: GREEN, label: "right, from the cache" }, { color: RED, label: "wrong, from the cache" }, { color: BLUE, label: "model asked" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Many people ask the same thing in different words. An ordinary cache finds only exactly
        equal texts. A <b>semantic cache</b> compares the meaning, and reuses the stored answer
        if two questions are similar enough.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Every hit saves a call to the model. It is <b>faster</b> and costs almost nothing.
        </DemoLI>
        <DemoLI>
          A low limit mixes up questions that only <b>sound</b> alike. The user gets a wrong
          answer, and nobody notices.
        </DemoLI>
        <DemoLI>
          A high limit is safe, but then most questions go to the model again.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Similar is not the same as <b>equal in what matters</b>. Sunday and Monday, or Boston to
        Paris and Paris to Boston, are close in every embedding, but need different answers.
        Good caches therefore also compare names, numbers and dates, and never store personal
        answers.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Semantic caching (GPTCache and the caching layers in most LLM gateways) is
        one of the cheapest wins in LLM serving: a large fraction of production
        traffic is near-duplicate questions, and a hit is ~100× faster and free.
        It rests directly on{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/embeddings/`} style={{ color: "#a855f7" }}>embeddings</a>{" "}
        and approximate{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/vector-search/`} style={{ color: "#a855f7" }}>vector search</a>, since the cache is just a vector index of past queries, so the
        quality of the embedding model sets the ceiling on how cleanly intents separate.
      </DemoP>
      <DemoP>
        The danger is the false hit: a stale or wrong answer served with full
        confidence, which is why production caches add eviction/TTL, per-namespace
        keys, and sometimes a cheap verifier on the retrieved answer. It's the same
        precision/recall dial as the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/guardrails/`} style={{ color: "#a855f7" }}>guardrail</a>{" "}
        detectors and the cost/quality routing of a{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/model-cascade/`} style={{ color: "#a855f7" }}>model cascade</a>, tuned here for "is this the same question?" instead of "is
        this safe?".
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Semantic Caching"
      subtitle="Reuse an answer when the question means the same"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["26 questions arrive one after the other. Next to each is the most similar one that was asked before.","Green: the stored answer is right. Red: it belongs to a different question. Blue: the model is asked.","The chart counts all three for every limit."],
  tries: [
    { ask: "How much can be saved?",
      set: { "// HOW SIMILAR IS SIMILAR ENOUGH?": 0.6, "// NAMES AND THINGS MUST MATCH": false }, do: [], after: 400, check: ["ANSWERED FROM THE CACHE > 45", "WRONG ANSWERS < 3"],
      see: "More than half of the questions need no call to the model. One answer is wrong: the flight goes in the other direction.",
      why: "People ask the same things in different words. But “Boston to Paris” and “Paris to Boston” contain exactly the same words." },
    { ask: "What does a generous limit cost?",
      set: { "// HOW SIMILAR IS SIMILAR ENOUGH?": 0.4, "// NAMES AND THINGS MUST MATCH": false }, do: [], after: 400, check: ["WRONG ANSWERS > 4"],
      see: "Only a few more hits, but six wrong answers. The question about Monday gets the hours for Sunday.",
      why: "The sentences are almost the same. The one word that differs is the one that matters." },
    { ask: "Can a simple rule help?",
      set: { "// HOW SIMILAR IS SIMILAR ENOUGH?": 0.4, "// NAMES AND THINGS MUST MATCH": true }, do: [], after: 400, check: ["WRONG ANSWERS < 4", "ANSWERED FROM THE CACHE > 55"],
      see: "Half of the wrong answers disappear, and nearly all savings stay.",
      why: "Cities, days and products must now be the same in both questions. The order of two cities still goes unnoticed." },
  ],
  math: [String.raw`\text{hit if } \max_{c \in \text{cache}} \cos\big(e(q), e(c)\big) \ge \tau, \qquad \text{cost} \approx (1 - h)\,C_{\text{model}}`, "e is the embedding of a question and τ the limit. With the hit rate h, only the share 1 − h pays for the model."],
  trap: "Watching only the hit rate. It gets better with every wrong answer the cache gives.",
  say: "Test the limit on pairs that sound alike but mean different things. Give entries an expiry date, keep users apart, and do not cache answers about personal or changing data. Prompt caching is something else: it reuses the computed prefix, not the answer.",
};

window.mountDemo(<SemanticCachingDemo />);
