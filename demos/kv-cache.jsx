// demos/kv-cache.jsx — the KV cache that powers autoregressive LLM inference.
// We run a tiny single-head self-attention with cached vs uncached generation,
// step token by token, and visualize: the K-matrix (left), the V-matrix
// (middle), and the per-step FLOP cost (right bars).

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle, SegmentedControl,
} = window;

const W = 720, H = 430, MAX = 16;
const WORDS = "The cat sat on the mat and watched the rain fall on the old stone wall".split(" ");
// A model of the 7B class: 32 layers, heads of 128 numbers, 2 bytes per number.
const perToken = (kvHeads) => 2 * 32 * kvHeads * 128 * 2, WEIGHTS = 14e9, GPU = 24e9;
const size = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : (b / 1e6).toFixed(b < 1e7 ? 2 : 0) + " MB");

function KVCacheDemo() {
  const canvasRef = _useRef(null);
  const [step, setStep] = _useState(8);
  const [cache, setCache] = _useState(true);
  const [running, setRunning] = _useState(false);
  const [ctxK, setCtxK] = _useState(8);
  const [users, setUsers] = _useState(1);
  const [heads, setHeads] = _useState(32);
  const bytes = perToken(heads), total = bytes * ctxK * 1024 * users, fits = WEIGHTS + total <= GPU;

  _useEffect(() => {
    if (!running) return;
    let raf; const due = window.makePacer();
    const loop = (t) => { for (let i = due(t, 4); i > 0; i--) setStep((s) => { if (s >= MAX) { setRunning(false); return s; } return s + 1; }); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [running]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    const x0 = 52, y0 = 76, cw = 23, rh = 21;
    write("ONE ROW PER NEW WORD: WHOSE KEYS AND VALUES HAVE TO BE CALCULATED?", 0, 10);
    WORDS.forEach((w, j) => { ctx.save(); ctx.translate(x0 + (j + 0.6) * cw, y0 - 6); ctx.rotate(-Math.PI / 3.2); write(w, 0, 0, j < step ? "#e2e8f0" : "#475569", "10px JetBrains Mono, monospace"); ctx.restore(); });
    for (let i = 0; i < MAX; i++) {
      write("step " + (i + 1), 0, y0 + i * rh + 14, i === step - 1 ? "#fbbf24" : i < step ? "#94a3b8" : "#334155");
      for (let j = 0; j <= i; j++) {
        const now = i < step, fresh = i === j, x = x0 + j * cw + 1, y = y0 + i * rh + 1;
        ctx.fillStyle = !now ? "rgba(148,163,184,0.06)" : fresh ? "#60a5fa" : cache ? "rgba(52,211,153,0.20)" : "rgba(248,113,113,0.75)"; ctx.fillRect(x, y, cw - 2, rh - 2);
      }
    }
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.6; ctx.strokeRect(x0, y0 + (step - 1) * rh, step * cw, rh);
    // total work, with and without
    const ax = 474, a = window.drawAxes(ctx, [ax, 32, W - 6, 178], { x: [1, MAX], y: [0, 140], xTicks: [1, 4, 8, 12, 16], yTicks: [0, 40, 80, 120], xLabel: "words written" });
    write("KEY-VALUE PAIRS CALCULATED IN TOTAL", ax - 28, 14);
    for (const [f, c, on] of [[(n) => n * (n + 1) / 2, "#f87171", !cache], [(n) => n, "#60a5fa", cache]]) { ctx.strokeStyle = c; ctx.lineWidth = on ? 3 : 1.6; ctx.globalAlpha = on ? 1 : 0.55; ctx.beginPath(); for (let n = 1; n <= step; n++) ctx.lineTo(a.sx(n), a.sy(f(n))); ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(a.sx(step), a.sy(f(step)), 4, 0, 7); ctx.fill(); write(f(step), Math.min(a.sx(step) + 7, W - 22), a.sy(f(step)) - 5, c, "11px JetBrains Mono, monospace"); ctx.globalAlpha = 1; }
    // the price
    const mx = Math.max(GPU, WEIGHTS + total) * 1.08, X = (b) => ax - 28 + b / mx * (W - ax + 22), y = 290;
    write("THE PRICE: MEMORY OF A 7B MODEL", ax - 28, 236); ctx.fillStyle = "#475569"; ctx.fillRect(X(0), y, X(WEIGHTS) - X(0), 34); ctx.fillStyle = fits ? "#34d399" : "#f87171"; ctx.fillRect(X(WEIGHTS), y, Math.max(1.5, X(WEIGHTS + total) - X(WEIGHTS)), 34);
    write("weights 14 GB", X(0), y + 50, "#cbd5e1", "10px JetBrains Mono, monospace"); write("cache " + size(total), X(0), y + 68, fits ? "#34d399" : "#f87171", "600 12px JetBrains Mono, monospace");
    ctx.strokeStyle = "#fbbf24"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(X(GPU), y - 14); ctx.lineTo(X(GPU), y + 40); ctx.stroke(); ctx.setLineDash([]); write("24 GB GPU", X(GPU) - 4, y - 18, "#fbbf24", undefined, "right");
    write(`${bytes / 1000 < 1000 ? Math.round(bytes / 1000) + " KB" : (bytes / 1e6).toFixed(2) + " MB"} per token × ${(ctxK * 1024).toLocaleString()} tokens × ${users} ${users > 1 ? "users" : "user"}`, ax - 28, y + 90);
  }, [step, cache, total, bytes, users, ctxK, fits]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Toggle label="// KV CACHE" checked={cache} onChange={setCache} help="Keep the keys and values of all earlier words, or calculate them again for every new word." />
      <Slider label="// WORDS WRITTEN" min={1} max={MAX} value={step} onChange={(v) => { setRunning(false); setStep(v); }} help="How many words the model has produced so far." />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DemoButton onClick={() => { if (step >= MAX) setStep(1); setRunning((r) => !r); }} primary>{running ? "PAUSE" : "RUN"}</DemoButton>
        <DemoButton onClick={() => { setRunning(false); setStep((s) => Math.min(MAX, s + 1)); }}>NEXT WORD</DemoButton>
      </div>
      <Slider label="// CONTEXT, THOUSAND TOKENS" min={1} max={128} step={1} value={ctxK} onChange={setCtxK} tone="violet" help="Length of prompt plus answer. The cache grows in proportion to it." />
      <Slider label="// USERS AT ONCE" min={1} max={32} value={users} onChange={setUsers} tone="violet" help="Every conversation needs its own cache. The weights are shared." />
      <SegmentedControl label="// KEY-VALUE HEADS" value={heads} onChange={setHeads} options={[{ value: 32, label: "32" }, { value: 8, label: "8" }, { value: 1, label: "1" }]}
        help="32 query heads can share fewer key-value heads. 8 is grouped-query attention, 1 is multi-query attention." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="CALCULATED IN THIS STEP" value={(cache ? 1 : step) + (cache || step === 1 ? " pair" : " pairs")} accent={cache ? "#60a5fa" : "#f87171"} />
        <StatReadout label="CALCULATED IN TOTAL" value={cache ? step : step * (step + 1) / 2} accent={cache ? "#60a5fa" : "#f87171"} />
        <StatReadout label="CACHE SIZE" value={size(total)} accent={fits ? "#34d399" : "#f87171"} />
        <StatReadout label="FITS ON A 24 GB GPU" value={fits ? "yes" : "no"} accent={fits ? "#34d399" : "#f87171"} />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "new" }, { color: "rgba(52,211,153,0.5)", label: "read from the cache" }, { color: "#f87171", label: "calculated again" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A language model writes one token at a time. For every new one, attention needs
        the <b>key</b> and the <b>value</b> of all earlier tokens. These never change once
        they are calculated, because a token cannot see what comes after it.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Without a cache</b> all of them are calculated again for every new token. The
          total work grows with the square of the length.
        </DemoLI>
        <DemoLI>
          <b>With a cache</b> only one new pair per layer is calculated. Attention still
          has to read all stored pairs, but that is much cheaper.
        </DemoLI>
        <DemoLI>
          The price is <b>memory</b>. It grows with the length of the text and with the
          number of users, and it often decides how many requests fit on one GPU.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This is why the first token takes longer than the following ones. The prompt has
        to be processed in full (prefill), after that every step is short (decode).
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        The KV cache is the single largest reason production LLM inference is
        feasible. Without it, generating a 4k-token response would redo attention on
        the entire prefix at every token, quadratic in length on top of an already
        enormous model. Memory grows linearly ({"2 · L · n_layers · n_heads · d_head"}{" "}
        per request), which is why <b>context length</b> is a hardware question:
        Llama 3 70B at 128k context needs tens of gigabytes of KV alone, per request.
      </DemoP>
      <DemoP>
        Almost every modern inference-time optimization is a tweak on top of it:
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>GQA</b> and <b>MQA</b> have heads share K and V, shrinking the cache 4
          to 8 times.
        </DemoLI>
        <DemoLI>
          <b>PagedAttention</b>, the vLLM trick of treating the cache like virtual
          memory pages, removes the fragmentation.
        </DemoLI>
        <DemoLI>
          <b>Speculative decoding</b> still uses the cache. It just generates several
          tokens per expensive pass.
        </DemoLI>
      </DemoUL>
      <DemoP>The cache is the substrate. The rest is plumbing.</DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="KV Cache"
      subtitle="Why a language model writes fast: it remembers its own arithmetic. And why that costs so much memory."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/llm-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Each row is one step of writing. Every cell in it is an earlier word whose key and value the step needs. Blue ones are calculated for the first time, green ones are read from memory, red ones are calculated again.",
  tries: [
    { ask: "Write 16 words without a cache. How much is calculated twice?",
      set: { "// KV CACHE": false, "// WORDS WRITTEN": 16 }, do: [], after: 300, check: ["CALCULATED IN TOTAL = 136"],
      see: "136 key-value pairs, although there are only 16 different ones.",
      why: "Step n needs n pairs, so the sum is 1 + 2 + … + 16. At 1,000 words it would be half a million." },
    { ask: "Switch the cache on.",
      set: { "// KV CACHE": true, "// WORDS WRITTEN": 16 }, do: [], after: 300, check: ["CALCULATED IN TOTAL = 16"],
      see: "16 pairs, one per word.",
      why: "The key and value of a word depend only on the words before it, so they never change." },
    { ask: "Now the price. A conversation of 32,000 tokens on one GPU.",
      set: { "// KV CACHE": true, "// CONTEXT, THOUSAND TOKENS": 32, "// USERS AT ONCE": 1, "// KEY-VALUE HEADS": "32" }, do: [], after: 300, check: ["FITS ON A 24 GB GPU = no"],
      see: "The cache needs 17 GB, more than the model itself.",
      why: "Set the key-value heads to 8. That is grouped-query attention, and the cache shrinks to a quarter with little loss in quality." },
  ],
  math: [String.raw`\text{bytes}=2\cdot L\cdot h_{kv}\cdot d_h\cdot T\cdot b`, "2 for key and value, times layers, key-value heads, numbers per head, tokens, and bytes per number."],
  trap: "Saying that the cache makes each step constant. The projections are, but attention still reads every stored key. Long contexts therefore get slower, limited by memory speed.",
  say: "Keys and values of past tokens never change, so we store them and turn quadratic recomputation into one new pair per layer and token. The cache then dominates memory: layers × KV heads × head size × length × batch. I reduce it with grouped-query attention, quantization, paging as in vLLM, and shared prefixes.",
};

window.mountDemo(<KVCacheDemo />);
