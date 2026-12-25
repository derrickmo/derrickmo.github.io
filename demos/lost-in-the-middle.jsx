// demos/lost-in-the-middle.jsx — position bias in long contexts.
//
// Liu et al. (2023) found that an LLM uses information best when it sits at the
// START or END of its context and worst in the MIDDLE — accuracy vs the position
// of the relevant passage is U-shaped, and the dip deepens as the context grows.
//
// We place one "gold" passage (holding the answer) among N retrieved passages
// and model P(answer correct | gold position) as that U-curve, parameterized by
// a middle-drop knob and amplified by context length. A reorder toggle moves the
// gold passage to the front (what reranking does in practice) so you can watch
// the accuracy jump. Honest simulation of the documented curve, not a real model.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, Toggle, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, TextField,
} = window;

const W = 720, H = 430, MOST = 20;
// How often is the answer right if it stands at place p of n? A drawn curve with the shape that
// Liu et al. (2023) measured: good at both ends, a sag in the middle that grows with the length.
const usable = (p, n, sag) => { const x = n > 1 ? (p - 1) / (n - 1) : 0, long = Math.max(0, n - 2) / (MOST - 2); return Math.max(0, 0.96 - 0.2 * long - sag * (0.35 + 0.65 * long) * (n > 2 ? Math.exp(-(((x - 0.52) / 0.27) ** 2)) : 0)); };
// The search puts the answer first with probability q, second with (1 - q)q, and so on.
const rankChance = (r, q) => q * (1 - q) ** (r - 1);
const ORDERS = {
  first: { label: "Best first", color: "#60a5fa", f: (n) => Array.from({ length: n }, (_, i) => i + 1) },
  last: { label: "Best last", color: "#fbbf24", f: (n) => Array.from({ length: n }, (_, i) => n - i) },
  ends: { label: "Best at both ends", color: "#34d399", f: (n) => { const o = new Array(n); let a = 0, b = n - 1; for (let r = 1; r <= n; r++) { if (r % 2) o[a++] = r; else o[b--] = r; } return o; } },
};
const total = (o, n, q, sag) => ORDERS[o].f(n).reduce((s, r, i) => s + rankChance(r, q) * usable(i + 1, n, sag), 0);

function LostInTheMiddleDemo() {
  const canvasRef = _useRef(null);
  const [n, setN] = _useState(15);
  const [order, setOrder] = _useState("first");
  const [sag, setSag] = _useState(0.55);
  const [q, setQ] = _useState(0.25);
  const line = ORDERS[order].f(n), right = total(order, n, q, sag), inside = 1 - (1 - q) ** n, all = Array.from({ length: MOST }, (_, i) => total(order, i + 1, q, sag)), best = all.indexOf(Math.max(...all)) + 1;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const cw = Math.min(64, (W - 4) / n), x0 = (W - cw * n) / 2; write("THE PROMPT. NUMBERS ARE THE PLACES IN THE SEARCH RESULT, 1 IS THE BEST MATCH", 0, 11);
    line.forEach((r, i) => { const u = usable(i + 1, n, sag), x = x0 + i * cw; ctx.fillStyle = `rgba(52,211,153,${0.08 + 0.75 * Math.max(0, (u - 0.3) / 0.66) ** 1.6})`; ctx.fillRect(x + 1.5, 22, cw - 3, 46); write(r, x + cw / 2, 51, "#fff", "600 14px JetBrains Mono, monospace", "center"); const h = 38 * rankChance(r, q) / Math.max(q, 0.12); ctx.fillStyle = "#c084fc"; ctx.fillRect(x + cw * 0.22, 124 - h, cw * 0.56, h); });
    write("start", x0 + 2, 80); write("end", x0 + cw * n - 2, 80, undefined, undefined, "right"); ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.beginPath(); ctx.moveTo(x0, 124.5); ctx.lineTo(x0 + cw * n, 124.5); ctx.stroke(); write("green: how well the model uses this place", 0, 143, "#34d399"); write("violet: how likely the answer is here", W, 143, "#c084fc", undefined, "right");
    const pct = (v) => Math.round(v * 100) + "%"; write("RIGHT ANSWERS IF THE PASSAGE IS AT THIS PLACE", 0, 176); const a = window.drawAxes(ctx, [36, 190, 330, H - 26], { x: [1, Math.max(2, n)], y: [0, 1], xTicks: window.niceTicks(1, Math.max(2, n), 5).filter((v) => v % 1 === 0), yTicks: [0, 0.25, 0.5, 0.75, 1], yFmt: pct, xLabel: "place in the prompt" });
    ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2.4; ctx.beginPath(); for (let p = 1; p <= n; p++) ctx.lineTo(a.sx(p), a.sy(usable(p, n, sag))); ctx.stroke(); for (let p = 1; p <= n; p++) { ctx.fillStyle = "#34d399"; ctx.beginPath(); ctx.arc(a.sx(p), a.sy(usable(p, n, sag)), 3, 0, 7); ctx.fill(); }
    write("RIGHT ANSWERS IN TOTAL, FOR EVERY NUMBER OF PASSAGES", 372, 176); const b = window.drawAxes(ctx, [408, 190, W - 8, H - 26], { x: [1, MOST], y: [0, 1], xTicks: [1, 5, 10, 15, 20], yTicks: [0, 0.25, 0.5, 0.75, 1], yFmt: pct, xLabel: "passages in the prompt" });
    ctx.setLineDash([4, 4]); ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 1.4; ctx.beginPath(); for (let k = 1; k <= MOST; k++) ctx.lineTo(b.sx(k), b.sy(1 - (1 - q) ** k)); ctx.stroke(); ctx.setLineDash([]);
    for (const [id, o] of Object.entries(ORDERS)) { ctx.strokeStyle = o.color; ctx.globalAlpha = id === order ? 1 : 0.32; ctx.lineWidth = id === order ? 2.6 : 1.4; ctx.beginPath(); for (let k = 1; k <= MOST; k++) ctx.lineTo(b.sx(k), b.sy(total(id, k, q, sag))); ctx.stroke(); } ctx.globalAlpha = 1; ctx.fillStyle = ORDERS[order].color; ctx.beginPath(); ctx.arc(b.sx(n), b.sy(right), 6, 0, 7); ctx.fill(); write("the answer is in the prompt", W - 12, b.sy(1 - (1 - q) ** 16) + 14, "#c084fc", undefined, "right");
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// PASSAGES IN THE PROMPT" min={1} max={MOST} step={1} value={n} onChange={setN} help="More passages make it more likely that the answer is among them." />
      <SegmentedControl label="// ORDER" value={order} onChange={setOrder} options={Object.entries(ORDERS).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// DEPTH OF THE SAG" min={0} max={0.8} step={0.05} value={sag} onChange={setSag} tone="violet" help="How badly the model uses the middle of a long prompt. Newer models have a smaller sag." />
      <Slider label="// THE SEARCH IS RIGHT AT ONCE" min={0.05} max={0.9} step={0.05} value={q} onChange={setQ} tone="violet" help="How often the best match is really the passage with the answer." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="ANSWER IS IN THE PROMPT" value={Math.round(inside * 100) + "%"} accent="#c084fc" />
        <StatReadout label="RIGHT ANSWERS" value={Math.round(right * 100) + "%"} accent={ORDERS[order].color} />
        <StatReadout label="FOUND BUT NOT USED" value={Math.round((inside - right) * 100) + "%"} accent="#f87171" />
        <StatReadout label="BEST NUMBER OF PASSAGES" value={best} />
      </div>
      <Legend items={Object.values(ORDERS).map((o) => ({ color: o.color, label: o.label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A model may have room for a whole book and still miss a sentence in the middle of it.
        Studies found that facts at the <b>start</b> and at the <b>end</b> of a long prompt
        are used far more reliably than those in between.
      </DemoP>
      <DemoUL>
        <DemoLI>
          More passages raise the chance that the answer is <b>in the prompt</b>.
        </DemoLI>
        <DemoLI>
          But they also make the prompt longer, and the sag in the middle <b>deeper</b>. At
          some point another passage does more harm than good.
        </DemoLI>
        <DemoLI>
          The <b>order</b> costs nothing. Put the best matches at both ends and the doubtful
          ones in the middle.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The green curve is drawn after published measurements, not measured here. How deep it
        sags depends on the model and the task, so test it with your own: hide one fact at
        different places and count how often it is found.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        "Lost in the middle" (Liu et al., 2023) is the empirical position bias of
        transformer context windows. Useful information in the middle is
        under-attended, and the effect grows with context length. It is a direct
        consequence of how{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/attention/`} style={{ color: "#a855f7" }}>attention</a>{" "}
        and positional encoding allocate weight over long sequences, and it is why a
        bigger context window is not the same as effectively using it.
      </DemoP>
      <DemoP>
        It is the other half of the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/rag-chunking/`} style={{ color: "#a855f7" }}>RAG chunking</a>{" "}
        story. Chunking decides <i>what</i> gets retrieved, ordering decides{" "}
        <i>whether the model uses it</i>. The practical playbook falls out of this
        curve:
      </DemoP>
      <DemoUL>
        <DemoLI>Rerank with a cross-encoder, and put the top hit first or last.</DemoLI>
        <DemoLI>Keep contexts tight rather than maximal.</DemoLI>
        <DemoLI>
          Prefer fewer high-precision chunks over many noisy ones. Newer long-context
          models flatten the curve but rarely erase it.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Lost in the Middle"
      subtitle="Why more text in the prompt can give worse answers"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/rag-agents/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["The row at the top is the prompt. Bright green places are used well by the model.","The violet bars show how likely the answer is at each place.","Lower right: more passages find more answers, but not all of them are used."],
  tries: [
    { ask: "Do more passages always help?",
      set: { "// PASSAGES IN THE PROMPT": 20, "// ORDER": "Best first" }, do: [], after: 400, check: ["ANSWER IS IN THE PROMPT > 95", "RIGHT ANSWERS < 68", "BEST NUMBER OF PASSAGES < 15"],
      see: "The answer is nearly always in the prompt, but only about two thirds of the replies are right. Half as many passages do better.",
      why: "The extra passages make the prompt longer and the sag deeper. That also hurts the good passages." },
    { ask: "Can a better order help?",
      set: { "// PASSAGES IN THE PROMPT": 20, "// ORDER": "Best at both ends" }, do: [], after: 400, check: ["RIGHT ANSWERS > 67"],
      see: "The same passages give several points more. Look at the violet bars: the likely ones are at both ends now.",
      why: "The doubtful passages fill the weak places in the middle. Nothing else has changed, and it costs nothing." },
    { ask: "And a better search?",
      set: { "// PASSAGES IN THE PROMPT": 5, "// ORDER": "Best first", "// THE SEARCH IS RIGHT AT ONCE": 0.7 }, do: [], after: 400, check: ["RIGHT ANSWERS > 85"],
      see: "Five passages are enough for nearly 90% right answers.",
      why: "If the search puts the answer first most of the time, the prompt can stay short, and the sag hardly matters." },
  ],
  math: [String.raw`P(\text{right}) = \sum_{i=1}^{n} P(\text{answer at place } i)\cdot P(\text{right} \mid \text{place } i,\, n)`, "The first factor belongs to the search, the second to the model. More passages n help the first and hurt the second."],
  trap: "Filling the window because it is there. A large context window says how much fits, not how much is used.",
  say: "Test with a needle in a haystack at different depths. Long-context models have improved a lot, but tasks that combine several facts still suffer. Reranking and fewer passages are the usual cure.",
};

window.mountDemo(<LostInTheMiddleDemo />);
