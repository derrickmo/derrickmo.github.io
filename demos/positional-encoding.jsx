// demos/positional-encoding.jsx — sinusoidal PE heatmap + RoPE rotation view.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, SegmentedControl, StatReadout, Legend, ControlGroup, Toggle, DemoButton,
} = window;

const W = 720, H = 440;
const CODES = {
  sin: (p, d, dim, base) => { const a = p / Math.pow(base, 2 * Math.floor(d / 2) / dim); return d % 2 ? Math.cos(a) : Math.sin(a); },
  number: (p) => p / 8,
  binary: (p, d) => ((p >> d) & 1 ? 1 : -1),
  table: (p, d) => { let h = Math.imul(p * 131 + d * 7 + 1, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return ((h >>> 0) / 4294967296) * 2 - 1; },
};
// -1 is cyan, 0 is dark, +1 is violet
const color = (v) => { const t = Math.max(-1, Math.min(1, v)), c = t < 0 ? [34, 211, 238] : [192, 132, 252], a = Math.abs(t); return [10 + (c[0] - 10) * a, 20 + (c[1] - 20) * a, 40 + (c[2] - 40) * a]; };

function PositionalEncodingDemo() {
  const canvasRef = _useRef(null);
  const [mode, setMode] = _useState("sin");
  const [len, setLen] = _useState(64);
  const [dim, setDim] = _useState(32);
  const [exp, setExp] = _useState(4);
  const [mark, setMark] = _useState(20);
  const base = Math.pow(10, exp), at = Math.min(mark, len - 1);
  const { PE, S, gap, far } = _useMemo(() => {
    const PE = Array.from({ length: len }, (_, p) => Array.from({ length: dim }, (_, d) => CODES[mode](p, d, dim, base)));
    const S = PE.map((a) => PE.map((b) => { let s = 0; for (let i = 0; i < dim; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s / dim); }));   // how different two positions look
    let gap = Infinity; for (let i = 0; i < len; i++) for (let j = 0; j < i; j++) gap = Math.min(gap, S[i][j]);
    // is a position farther away also more different? compare one step with the average of all steps from the same place
    let one = 0, two = 0, n = 0; for (let i = 0; i + 16 < len; i++) { one += S[i][i + 1]; two += S[i][i + 16]; n++; } return { PE, S, gap, far: n ? one / two : 1 };
  }, [mode, len, dim, base]);

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    const write = (s, x, y, c = "#94a3b8", al = "left") => { ctx.fillStyle = c; ctx.font = "9px JetBrains Mono, monospace"; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y); };
    const paint = (x, y, w, h, nx, ny, f) => { const o = document.createElement("canvas"); o.width = nx; o.height = ny; window.paintPixels(o.getContext("2d"), nx, ny, 1, (i) => f(i % nx, (i / nx) | 0)); ctx.imageSmoothingEnabled = false; ctx.drawImage(o, x, y, w, h); };
    const y0 = 22, ph = 262, w1 = 380, x2 = 458, w2 = W - x2;
    write("ONE ROW PER POSITION: THE NUMBERS ADDED TO THE WORD. CLICK A ROW", 0, 11); paint(0, y0, w1, ph, dim, len, (d, p) => color(PE[p][d]));
    write("HOW DIFFERENT TWO POSITIONS LOOK", x2, 11); const mx = Math.max(1e-6, ...S.flat()); paint(x2, y0, w2, ph, len, len, (i, j) => { const v = S[j][i] / mx; return [5 + 245 * v * v, 8 + 180 * v, 22 + 60 * v + 100 * v * (1 - v)]; });
    const ym = y0 + (at + 0.5) / len * ph; ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.6; ctx.strokeRect(0, ym - ph / len / 2, w1, ph / len); ctx.beginPath(); ctx.moveTo(x2, ym); ctx.lineTo(W, ym); ctx.stroke(); write(at, w1 + 6, ym + 3, "#fbbf24");
    const a = window.drawAxes(ctx, [34, 318, W - 4, H - 22], { x: [0, len - 1], y: [0, mx * 1.05], xTicks: window.niceTicks(0, len - 1, 8), yFmt: (v) => v.toFixed(1), yTicks: window.niceTicks(0, mx, 3) });
    write(`DIFFERENCE BETWEEN POSITION ${at} AND EVERY OTHER ONE`, 0, 306); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.beginPath(); S[at].forEach((v, i) => ctx.lineTo(a.sx(i), a.sy(v))); ctx.stroke();
  }, [PE, S, at]);

  const onDown = (e) => { const r = e.currentTarget.getBoundingClientRect(), y = (e.clientY - r.top) / r.height * H; if (y > 22 && y < 284) setMark(Math.min(len - 1, Math.floor((y - 22) / 262 * len))); };
  const stage = <canvas ref={canvasRef} onPointerDown={onDown} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// ENCODING" value={mode} onChange={setMode}
        options={[{ value: "sin", label: "Sinusoidal" }, { value: "number", label: "Just the number" }, { value: "binary", label: "Binary digits" }, { value: "table", label: "Random table" }]}
        help="Four ways to write down a position. The random table is what a learned table looks like before training." />
      <Slider label="// POSITIONS" min={16} max={160} step={16} value={len} onChange={setLen} help="How many positions the text has." />
      <Slider label="// VECTOR SIZE" min={4} max={64} step={4} value={dim} onChange={setDim} help="How many numbers encode one position." />
      <Slider label="// BASE, POWER OF TEN" min={1} max={5} step={0.5} value={exp} onChange={setExp} tone="violet"
        help="Sets the slowest wave. 4 means 10,000, the value of the original paper. Used by the sinusoidal code only." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="MOST SIMILAR PAIR DIFFERS BY" value={gap.toFixed(2)} accent={gap < 0.03 ? "#f87171" : "#34d399"} />
        <StatReadout label="LARGEST VALUE" value={Math.max(...PE.flat().map(Math.abs)).toFixed(1)} accent={Math.max(...PE.flat()) > 2 ? "#f87171" : "#60a5fa"} />
        <StatReadout label="1 STEP AWAY, COMPARED WITH 16" value={Math.round(far * 100) + "%"} accent={far < 0.6 ? "#34d399" : "#f87171"} />
        <StatReadout label="BASE" value={Math.round(base).toLocaleString()} accent="var(--violet-lt)" />
      </div>
      <Legend items={[{ color: "#22d3ee", label: "−1" }, { color: "#0a1428", label: "0" }, { color: "#c084fc", label: "+1" }]} />
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        Attention has no built-in sense of order, so we inject position directly.{" "}
        <b>Sinusoidal</b> encoding gives every position a fixed vector built from
        sines and cosines at geometrically spaced frequencies:{" "}
        <i>PE(pos, 2i) = sin(pos / θ^(2i/d))</i>, and the cosine for the odd index.
      </DemoP>
      <DemoUL>
        <DemoLI>
          Left columns are high-frequency and flip every few positions.
        </DemoLI>
        <DemoLI>
          Right columns are low-frequency and drift slowly. That mix lets the model
          read both fine and coarse position.
        </DemoLI>
        <DemoLI>
          Raise the <b>base θ</b> and the stripes stretch into longer wavelengths,
          which is better for long contexts.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The other codes show why it is done this way. Plain numbers grow without limit and
        drown the word itself. Binary digits jump: from 31 to 32 all lower digits change
        at once. A table with one learned vector per position works, but it ends at the
        longest text in training. Most current language models rotate the vectors
        instead, see <a href={`${window.__DM_BASE || "../../"}visualize/rope/`}>RoPE</a>.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Position encoding is the unsung fix for the order-blindness of attention. Without it,
        "dog bites man" and "man bites dog" look identical to a transformer. Every
        transformer needs one, and the choice has real downstream effect: it largely
        determines how gracefully a model handles sequences longer than it was trained on.
      </DemoP>
      <DemoP>
        This is an active frontier, not settled history. The field moved from fixed
        sinusoidal to learned to <b>RoPE</b> (rotary), now standard in Llama, Mistral, and
        most open LLMs precisely because rotations encode <i>relative</i> position. The
        base-θ knob you're dragging is the same one behind context-length-extension methods
        (position interpolation, NTK-aware and YaRN scaling) that stretch a model from a few
        thousand tokens to hundreds of thousands.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Positional Encoding"
      subtitle="Attention does not know the order of words. Compare four ways to tell it."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Left: one row of numbers per position, added to the word at that place. Right: how different any two positions look, dark means similar. Below: the same for the marked position.",
  tries: [
    { ask: "Look at the dark diagonal. What does it tell the model?",
      set: { "// ENCODING": "Sinusoidal", "// POSITIONS": 64, "// VECTOR SIZE": 32, "// BASE, POWER OF TEN": 4 }, do: [], after: 300, check: ["1 STEP AWAY, COMPARED WITH 16 < 60%", "LARGEST VALUE = 1.0"],
      see: "Neighbors look alike, and the pattern is the same at every position.",
      why: "Fast waves on the left tell neighbors apart, slow ones on the right give the rough place. The difference depends only on the distance." },
    { ask: "Why not simply add the number of the position?",
      set: { "// ENCODING": "Just the number", "// POSITIONS": 160, "// VECTOR SIZE": 32 }, do: [], after: 300, check: ["LARGEST VALUE > 10"],
      see: "The values grow with the length of the text, here to about 20.",
      why: "Word vectors have values around 1. A large position would drown the word, and longer texts bring values that training never showed." },
    { ask: "And binary digits?",
      set: { "// ENCODING": "Binary digits", "// POSITIONS": 64, "// VECTOR SIZE": 32 }, do: [], after: 300, check: ["1 STEP AWAY, COMPARED WITH 16 > 90%"],
      see: "One step can look as different as sixteen steps.",
      why: "From 31 to 32 six digits change at once. Sine waves are the smooth version of binary digits." },
  ],
  math: [String.raw`PE_{p,2i}=\sin\!\big(p/\theta^{2i/d}\big),\qquad PE_{p,2i+1}=\cos\!\big(p/\theta^{2i/d}\big)`, "Each pair of columns is a sine and a cosine with its own speed. θ, usually 10,000, sets the slowest one."],
  trap: "Leaving it out by mistake. The model still trains, but it sees a bag of words: “dog bites man” equals “man bites dog”.",
  say: "Attention treats its input as a set, so order has to be added. Sinusoids are fixed, bounded and make a shift a simple rotation. Learned tables work equally well but end at the training length. Most current models use RoPE, which rotates queries and keys instead of adding something, or ALiBi, which subtracts a penalty for distance.",
};

window.mountDemo(<PositionalEncodingDemo />);
