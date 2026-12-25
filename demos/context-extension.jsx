// demos/context-extension.jsx — extending a RoPE model's context window.
//
// A model trained at context length L_train sees rotary positions in [0, L_train].
// Run it on a longer context and the unseen positions are out-of-distribution:
// naive extrapolation makes perplexity explode just past the training length.
// The fixes rescale how inference positions map onto the trained rotary range:
//   - none  (extrapolate)     : use raw positions -> blows up beyond L_train
//   - PI     (Chen 2023)      : linearly compress positions by L_train/L_target;
//                               bounded everywhere but a uniform resolution cost
//   - NTK-aware               : change the RoPE base so high freqs barely move and
//                               low freqs stretch -> better, no fine-tune
//   - YaRN   (Peng 2023)      : per-frequency NTK + attention scaling -> best
//
// The perplexity-vs-position curves are a STYLIZED but faithful model of the
// published behavior of each method (extrapolation cliff; PI's flat tax; NTK/YaRN
// holding low) — not a live LLM. "Usable context" = the farthest position whose
// perplexity stays under a quality threshold.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, StatReadout, ControlGroup, Legend, useIsMobile, Toggle, DemoButton, TextField,
} = window;

const W = 720, H = 440, PAIRS = 16, TRAIN = 4096, COLS = 128, TAU = 2 * Math.PI;
const RULES = { none: { label: "Nothing", color: "#f87171" }, pi: { label: "Squeeze all", color: "#fbbf24" }, ntk: { label: "NTK-aware", color: "#60a5fa" }, yarn: { label: "YaRN", color: "#34d399" } };
const BASE = Array.from({ length: PAIRS }, (_, k) => 10000 ** (-k / PAIRS));   // turning speed of each pair, radians per token
// The new speed of pair k if the context is stretched by s.
function speed(rule, k, s) {
  const w = BASE[k]; if (rule === "none" || s <= 1) return w; if (rule === "pi") return w / s; if (rule === "ntk") return w * s ** (-k / (PAIRS - 1)); const turns = TRAIN * w / TAU, part = Math.max(0, Math.min(1, (32 - turns) / 31)); return w * ((1 - part) + part / s);   // YaRN: pairs with many turns stay, slow ones are squeezed
}
// A pair that never finishes a turn during training has angles it never saw. The others have seen all.
const limit = (k) => (TRAIN * BASE[k] >= TAU ? Infinity : TRAIN * BASE[k]);
const unseen = (rule, s) => { let n = 0; for (let k = 0; k < PAIRS; k++) for (let c = 0; c < COLS; c++) if ((c + 0.5) / COLS * TRAIN * s * speed(rule, k, s) > limit(k) * 1.0001) n++; return n / PAIRS / COLS; };
const sharp = (rule, s) => { let v = 0; for (let k = 0; k < 6; k++) v += speed(rule, k, s) / BASE[k] / 6; return v; };   // how far neighbors stay apart in the six fast pairs

function ContextExtensionDemo() {
  const canvasRef = _useRef(null);
  const [rule, setRule] = _useState("none");
  const [s, setS] = _useState(4);
  const col = RULES[rule].color, bad = unseen(rule, s), keep = sharp(rule, s);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    const x0 = 58, gw = W - x0 - 4, cw = gw / COLS, rh = 12; write("THE ANGLE OF EACH PAIR AT EVERY POSITION. RED: NEVER SEEN IN TRAINING", 0, 11); write("fast", 0, 32); write("pairs", 0, 32 + 90); write("slow", 0, 22 + PAIRS * rh - 3);
    for (let k = 0; k < PAIRS; k++) for (let c = 0; c < COLS; c++) { const a = (c + 0.5) / COLS * TRAIN * s * speed(rule, k, s), y = 22 + k * rh; if (a > limit(k) * 1.0001) ctx.fillStyle = "#b91c1c"; else { const perCol = TRAIN * s / COLS * speed(rule, k, s), v = perCol > 2 ? 0.5 : 0.5 + 0.5 * Math.cos(a); ctx.fillStyle = `rgb(${Math.round(20 + 60 * v)},${Math.round(32 + 120 * v)},${Math.round(70 + 170 * v)})`; } ctx.fillRect(x0 + c * cw, y, cw + 0.4, rh - 1); }
    const xt = x0 + gw / s; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(xt, 18); ctx.lineTo(xt, 22 + PAIRS * rh + 4); ctx.stroke(); ctx.setLineDash([]); write("0", x0, 230); write("4,096: end of training", Math.min(xt, W - 130), 230, "#fff", undefined, s > 1.3 ? "center" : "right"); if (s > 1.6) write(Math.round(TRAIN * s).toLocaleString("en-US") + " tokens", W - 4, 230, undefined, undefined, "right");
    write("HOW FAR NEIGHBORS STAY APART, PER PAIR", 0, 262); const bw = 290 / PAIRS; for (let k = 0; k < PAIRS; k++) { const v = speed(rule, k, s) / BASE[k], x = 36 + k * bw; ctx.fillStyle = "rgba(148,163,184,0.12)"; ctx.fillRect(x + 1, 276, bw - 3, 128); ctx.fillStyle = col; ctx.fillRect(x + 1, 404 - 128 * v, bw - 3, 128 * v); } write("100%", 30, 283, undefined, undefined, "right"); write("0%", 30, 404, undefined, undefined, "right"); write("fast pairs", 36, 419); write("slow pairs", 326, 419, undefined, undefined, "right");
    write("ANGLES NEVER SEEN IN TRAINING, FOR EVERY STRETCH", 372, 262); const a = window.drawAxes(ctx, [410, 276, W - 8, H - 26], { x: [1, 16], y: [0, 0.4], xTicks: [1, 4, 8, 12, 16], xFmt: (v) => v + "×", yTicks: [0, 0.2, 0.4], yFmt: (v) => Math.round(v * 100) + "%", xLabel: "stretch" }); for (const r of Object.keys(RULES)) { ctx.strokeStyle = RULES[r].color; ctx.globalAlpha = r === rule ? 1 : 0.4; ctx.lineWidth = r === rule ? 2.6 : 1.5; ctx.beginPath(); for (let q = 1; q <= 16; q += 0.5) ctx.lineTo(a.sx(q), a.sy(Math.min(0.4, unseen(r, q)))); ctx.stroke(); } ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a.sx(s), a.sy(Math.min(0.4, bad)), 6, 0, 7); ctx.fill();
  });

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <SegmentedControl label="// WHAT TO CHANGE" value={rule} onChange={setRule} options={Object.entries(RULES).map(([value, o]) => ({ value, label: o.label }))} />
      <Slider label="// STRETCH THE CONTEXT" min={1} max={16} step={0.5} value={s} onChange={setS} suffix="×" help="How many times longer than in training the text is." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="LENGTH OF THE TEXT" value={Math.round(TRAIN * s).toLocaleString("en-US")} accent="#60a5fa" />
        <StatReadout label="ANGLES NEVER SEEN" value={(bad * 100).toFixed(bad > 0 && bad < 0.1 ? 1 : 0) + "%"} accent={bad > 0.02 ? "#f87171" : "#34d399"} />
        <StatReadout label="SHARPNESS KEPT" value={Math.round(keep * 100) + "%"} accent={keep > 0.8 ? "#34d399" : "#fbbf24"} />
      </div>
      <Legend items={Object.values(RULES).map((o) => ({ color: o.color, label: o.label.toLowerCase() }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        With rotary positions, a model knows the place of a token by <b>angles</b>. Pairs of
        numbers turn like the hands of a clock, some fast and some very slowly. If the text is
        longer than in training, the slow hands reach angles that the model has{" "}
        <b>never seen</b>.
      </DemoP>
      <DemoUL>
        <DemoLI>
          <b>Squeezing</b> all positions keeps every angle in the known range. But neighbors
          now lie closer together, and the model gets worse at telling them apart.
        </DemoLI>
        <DemoLI>
          The fast hands have long seen <b>every</b> angle. They need no change at all.
        </DemoLI>
        <DemoLI>
          So NTK-aware scaling and YaRN slow down mostly the <b>slow</b> hands and leave the
          fast ones nearly alone.
        </DemoLI>
      </DemoUL>
      <DemoP>
        This page only shows the geometry, which can be computed exactly. How well a stretched
        model really reads has to be measured. A short extra training with long texts usually
        helps much, whichever method is used.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Context-length extension is how a 4k or 8k model becomes a 128k+ model
        without retraining from scratch. It rests entirely on{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/rope/`} style={{ color: "#a855f7" }}>RoPE</a>{" "}
        and the broader idea of{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/positional-encoding/`} style={{ color: "#a855f7" }}>positional
        encoding</a>: because RoPE's relative structure is a smooth function of
        position, you can reparameterize it post-hoc. PI, NTK-aware scaling, and
        YaRN are the methods that shipped in real long-context releases (Llama,
        Qwen, Code Llama).
      </DemoP>
      <DemoP>
        Bigger windows aren't free even when perplexity holds: the KV cache and
        attention cost grow with length, which is why context extension is always
        paired with{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/kv-cache-eviction/`} style={{ color: "#a855f7" }}>KV-cache
        eviction</a> and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/paged-attention/`} style={{ color: "#a855f7" }}>paged
        attention</a>. And a low perplexity doesn't guarantee the model <i>uses</i>{" "}
        the long context well, so see{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/lost-in-the-middle/`} style={{ color: "#a855f7" }}>lost
        in the middle</a>.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Context Extension"
      subtitle="How to read texts longer than anything seen in training"
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: ["Each row is one pair of numbers that turns with the position. The fast pairs turn too often to draw.","Red: angles that never came up in training. The dashed line is the end of the training length.","Lower left: how clearly neighbors can still be told apart."],
  tries: [
    { ask: "What goes wrong without a change?",
      set: { "// WHAT TO CHANGE": "Nothing", "// STRETCH THE CONTEXT": 4 }, do: [], after: 400, check: ["ANGLES NEVER SEEN > 15", "SHARPNESS KEPT = 100%"],
      see: "Behind the dashed line, the slowest pairs are red.",
      why: "These pairs did not even finish one turn in training. Every further position is a new angle for them." },
    { ask: "Does squeezing solve it?",
      set: { "// WHAT TO CHANGE": "Squeeze all", "// STRETCH THE CONTEXT": 4 }, do: [], after: 400, check: ["ANGLES NEVER SEEN = 0%", "SHARPNESS KEPT = 25%"],
      see: "No red is left. But neighbors are now only a quarter as far apart.",
      why: "All positions were divided by four. Position 16,000 looks like 4,000, and position 1 like a quarter." },
    { ask: "Can we have both?",
      set: { "// WHAT TO CHANGE": "YaRN", "// STRETCH THE CONTEXT": 4 }, do: [], after: 400, check: ["ANGLES NEVER SEEN = 0%", "SHARPNESS KEPT = 100%"],
      see: "No unseen angles, and the fast pairs keep their full sharpness.",
      why: "Pairs that have made many turns know every angle and stay as they are. Only the slow ones are squeezed." },
  ],
  math: [String.raw`\theta_k(p) = p \cdot \omega_k, \quad \omega_k = 10000^{-2k/d}, \qquad \text{squeezed: } \theta_k(p) = \frac{p}{s}\,\omega_k`, "Pair k turns by ω per position p. Dividing by the stretch s keeps all angles in the known range, but also makes the steps between neighbors s times smaller."],
  trap: "Trusting the number on the box. A model that accepts 128,000 tokens may use only a part of them well. Test with facts hidden at different places.",
  say: "Position interpolation needs a short fine-tuning, NTK-aware scaling works to some degree without. YaRN also adjusts the attention temperature. Other designs, such as ALiBi, avoid unseen angles from the start.",
};

window.mountDemo(<ContextExtensionDemo />);
