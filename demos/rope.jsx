// demos/rope.jsx — Rotary Position Embedding (RoPE) explorer.
//
// RoPE encodes position by rotating Q and K in 2-D pair-blocks by an angle
// theta_i(m) = m * 10000^(-2i/d). The killer property: the attention score
// q_m · k_n depends ONLY on the relative position (m - n), not on m and n
// individually. The demo shows three things at once:
//
//   - left: a 2-D vector pair (one rotation band) for Q at position m_q and
//     K at every position 0..L. The k-vectors rotate by an amount that grows
//     linearly with position.
//   - middle: the resulting attention score q·k at each position, plotted
//     as a curve. Sliding m_q just translates this curve — the relative-
//     position invariance you can SEE.
//   - right: a heatmap of attention(m, n) over all (m,n) pairs to confirm
//     the diagonal-banded structure RoPE produces.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, DemoButton, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const W = 720, H = 440, MAXP = 256, BANDS = 8;
// Each band is a pair of numbers that is turned by position × speed. Band 0 is the fastest.
const speed = (i, base) => Math.pow(base, -i / BANDS);
// Two vectors that match perfectly when they stand at the same place. Their score depends on the distance only.
const rate = (delta, base, squeeze) => { let s = 0; for (let i = 0; i < BANDS; i++) s += Math.cos(delta * squeeze * speed(i, base)); return s / BANDS; };

function RopeDemo() {
  const canvasRef = _useRef(null);
  const [q, setQ] = _useState(20);
  const [k, setK] = _useState(12);
  const [exp, setExp] = _useState(4);
  const [trained, setTrained] = _useState(64);
  const [squeeze, setSqueeze] = _useState(false);
  const base = Math.pow(10, exp), sq = squeeze ? trained / MAXP : 1, delta = q - k, now = rate(delta, base, sq);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    write("FOUR OF THE EIGHT PAIRS OF NUMBERS. BLUE = QUERY, AMBER = KEY, EACH TURNED BY ITS POSITION", 0, 11);
    [0, 2, 4, 6].forEach((i, c) => {
      const cw = W / 4, cx = (c + 0.5) * cw, cy = 100, R = 62, w = speed(i, base) * sq, aq = q * w + 0.6, ak = k * w + 0.6, d = delta * w;
      ctx.strokeStyle = "rgba(148,163,184,0.3)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
      const wrap = Math.atan2(Math.sin(d), Math.cos(d)); ctx.fillStyle = "rgba(52,211,153,0.22)"; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 30, -ak, -(ak + wrap), wrap > 0); ctx.fill();
      for (const [a, col] of [[ak, "#fbbf24"], [aq, "#60a5fa"]]) { const x = cx + Math.cos(a) * R, y = cy - Math.sin(a) * R; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }
      write(`pair ${i + 1}: ${w > 0.01 ? "one turn per " + Math.round(2 * Math.PI / w) : "almost still"}`, cx, cy + R + 18, "#cbd5e1", undefined, "center"); write("match " + Math.cos(d).toFixed(2), cx, cy + R + 32, "#34d399", "10px JetBrains Mono, monospace", "center");
    });
    write("SCORE BETWEEN THE QUERY AND A KEY AT EVERY POSITION", 0, 222);
    const a = window.drawAxes(ctx, [34, 234, W - 6, H - 30], { x: [0, MAXP], y: [-0.4, 1.05], xTicks: [0, 32, 64, 96, 128, 160, 192, 224, 256], yTicks: [0, 0.5, 1], yFmt: (v) => v.toFixed(1), xLabel: "position of the key" });
    // distances that never occurred in training
    const lim = trained / sq; ctx.fillStyle = "rgba(248,113,113,0.10)"; for (const [l, r] of [[0, q - lim], [q + lim, MAXP]]) if (r > l) { const x1 = a.sx(Math.max(0, l)), x2 = a.sx(Math.min(MAXP, r)); ctx.fillRect(x1, 234, x2 - x1, H - 264); if (x2 - x1 > 120) write("distance never seen in training", (x1 + x2) / 2, 246, "#fca5a5", undefined, "center"); }
    ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2; ctx.beginPath(); for (let p = 0; p <= MAXP; p += 0.5) ctx.lineTo(a.sx(p), a.sy(rate(q - p, base, sq))); ctx.stroke();
    for (const [p, col, s] of [[q, "#60a5fa", "query"], [k, "#fbbf24", "key"]]) { const y = a.sy(p === q && s === "query" ? 1 : now); ctx.strokeStyle = col; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a.sx(p), 234); ctx.lineTo(a.sx(p), H - 30); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a.sx(p), y, 5, 0, 7); ctx.fill(); }
  }, [q, k, base, trained, sq]);

  const move = (n) => { const m = Math.max(-Math.min(q, k), Math.min(MAXP - Math.max(q, k), n)); setQ(q + m); setK(k + m); };
  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// QUERY AT POSITION" min={0} max={MAXP} step={1} value={q} onChange={setQ} help="Where the asking word stands in the text." />
      <Slider label="// KEY AT POSITION" min={0} max={MAXP} step={1} value={k} onChange={setK} tone="violet" help="Where the other word stands." />
      <div style={{ display: "flex", gap: 8 }}>
        <DemoButton onClick={() => move(50)} primary>MOVE BOTH BY 50</DemoButton>
        <DemoButton onClick={() => move(-50)}>BACK BY 50</DemoButton>
      </div>
      <Slider label="// BASE, POWER OF TEN" min={2} max={6} step={0.5} value={exp} onChange={setExp} tone="violet"
        help="A larger base makes the slow pairs even slower. 4 means 10,000, the original value. Models for long texts use up to a million." />
      <Slider label="// TRAINED UP TO" min={32} max={256} step={32} value={trained} onChange={setTrained} help="The longest text in training. Larger distances have never been seen by the model." />
      <Toggle label="// SQUEEZE POSITIONS" value={squeeze} onChange={setSqueeze} help="Position interpolation: shrink all positions so that 256 fits into the trained range." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="SCORE" value={now.toFixed(3)} accent="#34d399" />
        <StatReadout label="DISTANCE" value={Math.abs(delta)} />
        <StatReadout label="POSITIONS" value={q + " and " + k} accent="#fbbf24" />
        <StatReadout label="SEEN IN TRAINING" value={Math.abs(delta) * sq <= trained ? "yes" : "no"} accent={Math.abs(delta) * sq <= trained ? "#34d399" : "#f87171"} />
      </div>
      <Legend items={[{ color: "#60a5fa", label: "query" }, { color: "#fbbf24", label: "key" }, { color: "#34d399", label: "score" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        Rotary Position Embedding injects token position into a transformer by{" "}
        <b>rotating</b> the Q and K vectors in 2-D blocks, by an angle that grows
        linearly with position: <i>theta_i(m) = m · 10000<sup>−2i/d</sup></i>. Each
        block, or band, rotates at its own frequency, and together they form a
        position fingerprint you can read out as relative position via a dot product.
      </DemoP>
      <DemoUL>
        <DemoLI>
          When both words move by the same amount, both vectors turn by the same angle.
          The score depends only on their <b>distance</b>.
        </DemoLI>
        <DemoLI>
          Fast pairs tell neighbors apart. Slow pairs tell apart words that are far from
          each other.
        </DemoLI>
        <DemoLI>
          Nothing has to be added to the word vectors and there is no table to learn.
        </DemoLI>
      </DemoUL>
      <DemoP>
        RoPE does not make a model work on longer texts by itself. Distances that never
        occurred in training produce angles the model has never seen, and quality drops
        sharply. Two remedies are common: <b>squeezing</b> the positions into the trained
        range, and a larger <b>base</b>, both followed by some more training.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        RoPE is the positional encoding behind almost every modern open-weight LLM:
        Llama 1/2/3, Mistral, Qwen, DeepSeek, and Gemma all use it. Sinusoidal
        positional encodings (the original 2017 transformer) get added once at the
        input; RoPE acts <i>inside</i> the attention dot product, every layer. That
        recurrence is what makes the relative-position structure clean enough to
        extend with tricks like NTK-aware scaling, YaRN, and dynamic context-length
        stretching.
      </DemoP>
      <DemoP>
        The <b>base frequency</b> is the most consequential single knob: bumping it
        from 10k to 500k+ is the standard recipe behind long-context fine-tunes (32k →
        128k → 1M tokens). The high-frequency bands carry fine local position; the
        low-frequency bands carry coarse "where in the document" signal. Look at the
        bottom panel: when you crank the base, the high bands flatten and the model
        sees longer effective context before wrap-around.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="RoPE Explorer"
      subtitle="Turn each vector by its position, and the score between two words depends only on their distance."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/transformers/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: pairs of numbers inside the query and the key, turned by their position. The left pair turns fast, the right one slowly. Below: how well the query matches a key at every position.",
  tries: [
    { ask: "Move both words by 100 positions. What happens to the score?",
      set: { "// QUERY AT POSITION": 20, "// KEY AT POSITION": 12, "// BASE, POWER OF TEN": 4, "// SQUEEZE POSITIONS": false }, do: ["MOVE BOTH BY 50", 300, "MOVE BOTH BY 50"], after: 300, check: ["DISTANCE = 8", "POSITIONS has 120"],
      see: "All arrows turn, but the angle between blue and amber stays the same, and so does the score.",
      why: "The dot product of two vectors depends on the angle between them, and that depends only on the distance." },
    { ask: "Put 208 positions between them. The model was trained up to 64.",
      set: { "// QUERY AT POSITION": 220, "// KEY AT POSITION": 12, "// TRAINED UP TO": 64, "// SQUEEZE POSITIONS": false }, do: [], after: 300, check: ["SEEN IN TRAINING = no"],
      see: "The key lies in the red zone.",
      why: "The slow pairs take on angles that never occurred in training. RoPE can compute them, but the model never learned what they mean." },
    { ask: "Squeeze the positions.",
      set: { "// QUERY AT POSITION": 220, "// KEY AT POSITION": 12, "// TRAINED UP TO": 64, "// SQUEEZE POSITIONS": true }, do: [], after: 300, check: ["SEEN IN TRAINING = yes"],
      see: "Everything fits into the known range. The curve gets wider, and close neighbors are harder to tell apart.",
      why: "Position 256 is treated like 64. After a little more training this works well. Newer methods squeeze only the slow pairs, so that neighbors stay distinct." },
  ],
  math: [String.raw`(R_m q)\cdot(R_n k)=q\cdot R_{\,n-m}\,k,\qquad \theta_i=\text{base}^{-2i/d}`, "Turning q by m and k by n is the same as turning k by the distance n − m. Each pair i has its own speed θ."],
  trap: "Rotating the values as well, or the embedding once at the start. RoPE is applied to queries and keys only, in every layer.",
  say: "RoPE rotates pairs of query and key dimensions by an angle proportional to the position. The dot product then depends on relative distance, without extra parameters. It does not extrapolate by itself. To extend the context I would interpolate positions or use YaRN and fine-tune, or train with a larger base from the start.",
};

window.mountDemo(<RopeDemo />);
