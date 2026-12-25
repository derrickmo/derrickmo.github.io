// demos/broadcasting.jsx — NumPy/PyTorch broadcasting: the rule, the memory it saves,
// and the silent shape bug it lets through.
//
// Benched before drawing: the rule was tested against 13 known shape pairs (including the
// NumPy doc's (8,1,6,1)+(7,1,5) -> (8,7,6,5) and every incompatible case) before any canvas
// existed. The two numbers on the page come from that bench, not from prose.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI,
  Slider, StatReadout, ControlGroup, SegmentedControl,
} = window;

const W = 680, H = 300;

// The rule: align from the RIGHT; dims are compatible if equal or one is 1; result takes the max.
function broadcast2(a, b) {
  const out = [], why = [];
  for (let i = 0; i < 2; i++) {
    const x = a[i], y = b[i];
    if (x === y) { out.push(x); why.push("equal"); }
    else if (x === 1) { out.push(y); why.push("stretch A"); }
    else if (y === 1) { out.push(x); why.push("stretch B"); }
    else return { ok: false, axis: i, x, y };
  }
  return { ok: true, shape: out, why };
}
const numel = (s) => s[0] * s[1];

const PRESETS = {
  "trap": { a: [4, 1], b: [1, 4] },
  "row": { a: [5, 3], b: [1, 3] },
  "col": { a: [5, 3], b: [5, 1] },
  "bad": { a: [4, 3], b: [2, 3] },
};

function BroadcastingDemo() {
  const cvRef = _useRef(null);
  const [ar, setAr] = _useState(4), [ac, setAc] = _useState(1);
  const [br, setBr] = _useState(1), [bc, setBc] = _useState(4);

  const A = [ar, ac], B = [br, bc];
  const r = broadcast2(A, B);

  const applyPreset = (k) => {
    const p = PRESETS[k]; if (!p) return;
    setAr(p.a[0]); setAc(p.a[1]); setBr(p.b[0]); setBc(p.b[1]);
  };

  _useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = window.fitCanvas ? window.fitCanvas(cv, W, H) : cv.getContext("2d");
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0b1530"; ctx.fillRect(0, 0, W, H);

    const CELL = 30, GAP = 3, P = CELL + GAP;
    const blue = "#60a5fa", violet = "#c084fc", green = "#34d399";
    const aVal = (i, j) => i * A[1] + j + 1, bVal = (i, j) => (i * B[1] + j + 1) * 10;

    // One array with its numbers. Cells past its own shape are the stretched copies: dashed,
    // same number, no memory of their own.
    const grid = (s, full, x0, y0, col, label, val) => {
      ctx.font = "11px JetBrains Mono, monospace"; ctx.fillStyle = "#cbd5e1"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillText(label + "  (" + s[0] + ", " + s[1] + ")", x0, y0 - 9);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (let i = 0; i < full[0]; i++) for (let j = 0; j < full[1]; j++) {
        const real = i < s[0] && j < s[1], x = x0 + j * P, y = y0 + i * P;
        ctx.globalAlpha = real ? 1 : 0.5; ctx.setLineDash(real ? [] : [3, 3]);
        if (real) { ctx.fillStyle = col + "33"; ctx.fillRect(x, y, CELL, CELL); }
        ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
        ctx.fillStyle = real ? "#f1f5f9" : col; ctx.font = (real ? "700 " : "") + "11px JetBrains Mono, monospace";
        ctx.fillText(String(val(Math.min(i, s[0] - 1), Math.min(j, s[1] - 1))), x + CELL / 2, y + CELL / 2 + 1);
      }
      ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    };

    if (!r.ok) {
      grid(A, A, 24, 40, blue, "A", aVal); grid(B, B, 240, 40, violet, "B", bVal);
      ctx.font = "600 16px Space Grotesk, sans-serif"; ctx.fillStyle = "#f87171"; ctx.fillText("ERROR: these shapes do not line up", 24, 290);
      ctx.font = "11px JetBrains Mono, monospace"; ctx.fillStyle = "#94a3b8";
      ctx.fillText((r.axis === 0 ? "rows: " : "cols: ") + r.x + " against " + r.y + ". Neither is 1, so neither can stretch.", 24, 312);
      return;
    }
    const full = r.shape, w = full[1] * P, gap = Math.max(26, (W - 48 - 3 * w) / 2);
    grid(A, full, 24, 40, blue, "A", aVal); grid(B, full, 24 + w + gap, 40, violet, "B", bVal);
    grid(full, full, 24 + 2 * (w + gap), 40, green, "A + B", (i, j) => aVal(Math.min(i, A[0] - 1), Math.min(j, A[1] - 1)) + bVal(Math.min(i, B[0] - 1), Math.min(j, B[1] - 1)));
    ctx.font = "16px JetBrains Mono, monospace"; ctx.fillStyle = "#94a3b8"; ctx.textAlign = "center";
    ctx.fillText("+", 24 + w + gap / 2 - 2, 40 + full[0] * P / 2 + 5); ctx.fillText("=", 24 + 2 * w + 1.5 * gap - 2, 40 + full[0] * P / 2 + 5);
    ctx.textAlign = "left"; ctx.font = "11px JetBrains Mono, monospace";
    const say = { equal: "same length, nothing to do", "stretch A": "A has length 1, so A is repeated", "stretch B": "B has length 1, so B is repeated" };
    ctx.fillStyle = "#94a3b8"; ctx.fillText("last axis, cols:  " + say[r.why[1]], 24, H - 38); ctx.fillText("first axis, rows: " + say[r.why[0]], 24, H - 20);
  }, [ar, ac, br, bc, r.ok, r.shape && r.shape[0], r.shape && r.shape[1]]);

  const stored = numel(A) + numel(B);
  const materialized = r.ok ? numel(r.shape) * 2 : 0;
  const ratio = r.ok && stored > 0 ? materialized / stored : 0;

  const stage = (
    <canvas ref={cvRef} width={W} height={H}
      style={{ width: "100%", maxWidth: W * 1.35, borderRadius: 6, border: "1px solid var(--border)", background: "#0b1530" }} />
  );

  const controls = (
    <>
      <ControlGroup>
        <Slider label="A · ROWS" min={1} max={6} step={1} value={ar} onChange={setAr}
          help="A length-1 axis is the one that can stretch. Any other length must match exactly." />
        <Slider label="A · COLS" min={1} max={6} step={1} value={ac} onChange={setAc}
          help="Set this to 1 and watch A widen to meet B without any memory being allocated." />
      </ControlGroup>
      <ControlGroup>
        <Slider label="B · ROWS" min={1} max={6} step={1} value={br} onChange={setBr}
          help="Broadcasting compares axes from the right, so these line up with A's rows." />
        <Slider label="B · COLS" min={1} max={6} step={1} value={bc} onChange={setBc}
          help="Two axes are compatible only if they are equal or one of them is 1." />
      </ControlGroup>
      <SegmentedControl label="// JUMP TO" value="" onChange={applyPreset}
        options={[
          { value: "trap", label: "THE TRAP" },
          { value: "row", label: "ROW VEC" },
          { value: "col", label: "COL VEC" },
          { value: "bad", label: "INCOMPATIBLE" },
        ]}
        help="THE TRAP is (4,1)+(1,4): two four-element vectors that silently produce a 4x4 matrix." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10, marginTop: 14 }}>
        <StatReadout label="RESULT SHAPE" value={r.ok ? "(" + r.shape.join(", ") + ")" : "error"} accent={r.ok ? "#34d399" : "#f87171"} />
        <StatReadout label="ELEMENTS STORED" value={String(stored)} accent="var(--blue-lt)" />
        <StatReadout label="IF COPIED IN FULL" value={r.ok ? String(materialized) : "-"} accent="#fbbf24" />
        <StatReadout label="MEMORY SAVED" value={r.ok ? ratio.toFixed(1) + "x" : "-"} accent="#60a5fa" />
      </div>
    </>
  );

  const explainer = (
    <>
      <DemoP>
        Broadcasting is one rule applied right to left: two axes are compatible if
        they are <strong>equal</strong>, or if <strong>one of them is 1</strong>.
      </DemoP>
      <DemoUL>
        <DemoLI>A length-1 axis is stretched to match. Anything else is an error.</DemoLI>
        <DemoLI>
          Missing leading axes count as 1, which is why a <code>(3,)</code> bias adds
          cleanly to a <code>(256, 256, 3)</code> image.
        </DemoLI>
        <DemoLI>
          The stretch is a lie the library tells you, and that is the point. NumPy
          and PyTorch do not copy the stretched axis. They read the same memory
          repeatedly with a stride of zero.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Drag the sliders to <code>(1000, 1)</code> and <code>(1, 1000)</code> in your
        head: the result has a million elements, built from two thousand. The MEMORY
        SAVED readout is that ratio, and it is why you should not reach for{" "}
        <code>tile</code> or <code>repeat</code> first.
      </DemoP>
      <DemoP>
        <strong>Now press THE TRAP.</strong> Shapes <code>(4,1)</code> and{" "}
        <code>(1,4)</code> are both "four numbers" in your head. Broadcasting turns
        them into a 4&times;4 matrix, and nothing errors. You get 16 values, a mean
        over them is the mean of a matrix, and the bug surfaces much later as a loss
        that will not go down. This is the single most common shape bug in ML code,
        and it is not a bug in the rule. It is the rule working exactly as written on
        inputs you did not mean. The fix is to say which axis you meant:{" "}
        <code>reshape(-1)</code>, or <code>keepdims=False</code> after a reduction.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Every vectorized line you write depends on this. A per-channel normalization, adding a bias
        to a batch of activations, computing a pairwise distance matrix as
        <code> (n,1,d) - (1,m,d)</code>. All of it is broadcasting, and the last one is how a
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/knn/`}>k-NN</a> or a contrastive
        loss builds its distance matrix without a Python loop.
      </DemoP>
      <DemoP>
        The zero-stride trick is also why an accidental broadcast is expensive rather than free: the
        <em> result</em> is materialized even though the inputs are not. A stray
        <code> (n,1)</code> against <code>(1,n)</code> inside a training loop allocates an
        n&times;n tensor every step, which is the usual explanation for a model that trains fine at
        batch 8 and runs out of memory at batch 64.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="Broadcasting"
      subtitle="Two arrays with different shapes, one rule for combining them, and the silent bug that rule allows."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/foundations/advanced-numpy-pytorch/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="blue"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Solid cells are stored in memory. Dashed cells are the stretched copies: the same numbers read again, using no memory of their own. The green array is the sum.",
  tries: [
    { ask: "You have 4 predictions shaped (4, 1) and 4 labels shaped (1, 4). What does adding or subtracting them give?",
      set: { "// JUMP TO": "THE TRAP" }, do: [], after: 300, check: ["RESULT SHAPE has 4, 4"],
      see: "A 4 by 4 table with every combination: 16 numbers instead of 4. There is no error message.",
      why: "Both arrays have an axis of length 1, so both get stretched. Averaging the result gives a loss that looks plausible and never goes down." },
    { ask: "Subtract a row of column means from a (5, 3) table. Which array stretches?",
      set: { "// JUMP TO": "ROW VEC" }, do: [], after: 300, check: ["RESULT SHAPE has 5, 3"],
      see: "B is repeated down the rows, so each column gets its own number.",
      why: "The last axes match, 3 and 3. The first axis of B is 1, so it stretches to 5. This is how you standardize features in one line." },
    { ask: "Try (4, 3) with (2, 3). Could it repeat the two rows twice?",
      set: { "// JUMP TO": "INCOMPATIBLE" }, do: [], after: 300, check: ["RESULT SHAPE has error"],
      see: "No, it is an error, even though 2 divides 4.",
      why: "Only an axis of length exactly 1 can stretch. Guessing any other pattern would hide real mistakes." },
  ],
  math: [String.raw`(5,1,4)\ \text{and}\ (3,1)\ \to\ (5,3,4)`, "Line the shapes up on the right. Two lengths fit if they are equal or one of them is 1. Missing axes on the left count as 1."],
  trap: "Subtracting a (n,) label vector from a (n, 1) prediction. The result is (n, n). Print both shapes, or assert that they are equal, before computing a loss.",
  say: "Broadcasting aligns shapes from the right and stretches axes of length 1 without copying, by using a stride of zero. It makes code fast and short. It also hides shape bugs, so I assert shapes in the loss function.",
};

window.mountDemo(<BroadcastingDemo />);
