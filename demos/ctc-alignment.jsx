// demos/ctc-alignment.jsx — CTC's collapse rule, the alignment explosion it creates, and
// the decoding shortcut everyone uses anyway.
//
// Benched headlessly first, brute-forcing all (V+1)^T paths as the control:
//   · the DP alignment count matches brute force exactly (6/6/15/70/210 on five cases)
//   · "CAT" into T frames: 1, 7, 28, 84, 210, 462 for T = 3..8, and 6,096,454 at T = 40
//   · "CATT" needs FIVE frames, not four - the repeated T must be separated by a blank
//   · the forward algorithm reproduces the brute-force sum to ~1e-15 every time
//   · greedy best-path disagrees with the true most probable labelling 4.2% of the time
//     at tau 0.15 and 86.7% at tau 2.0 (T=8) - it is a good shortcut only for a CONFIDENT
//     model, which is exactly the regime production OCR and ASR models live in.
//
// ⚠ The first sweep used r()^(1/s) as a "sharpness" knob, which INVERTS the axis: s=8 was
// the flattest setting, so disagreement appeared to rise with confidence. Redone with a
// real softmax temperature. Read the parameter, not the label you gave it.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, StatReadout, SegmentedControl, DemoButton, ControlGroup,
} = window;

const W = 720, H = 398;
const SYM = ["-", "C", "A", "T"];          // 0 is the blank
const V = 3;
const TARGETS = { CAT: [1, 2, 3], AA: [2, 2], CATT: [1, 2, 3, 3] };

const mulberry32 = (a) => () => {
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const mkN = (r) => () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// the collapse rule: squash runs of the same label, THEN drop blanks. Both halves matter -
// doing it the other way round would make "AA" unrepresentable.
const collapse = (path) => { const o = []; let p = -1; for (const c of path) { if (c !== p && c !== 0) o.push(c); p = c; } return o; };

const extend = (label) => { const e = [0]; for (const c of label) e.push(c, 0); return e; };

// forward algorithm over the extended sequence: sums every alignment in O(T * S)
function forwardCTC(probs, label) {
  const T = probs.length, ext = extend(label), S = ext.length;
  let a = new Array(S).fill(0);
  a[0] = probs[0][0]; if (S > 1) a[1] = probs[0][ext[1]];
  for (let t = 1; t < T; t++) {
    const b = new Array(S).fill(0);
    for (let s = 0; s < S; s++) {
      let acc = a[s];
      if (s - 1 >= 0) acc += a[s - 1];
      if (s - 2 >= 0 && ext[s] !== 0 && ext[s] !== ext[s - 2]) acc += a[s - 2];
      b[s] = acc * probs[t][ext[s]];
    }
    a = b;
  }
  return a[S - 1] + (S > 1 ? a[S - 2] : 0);
}

// the same recursion with the probabilities replaced by 1 - it COUNTS alignments
function countAlignments(label, T) {
  const ext = extend(label), S = ext.length;
  let a = new Array(S).fill(0); a[0] = 1; if (S > 1) a[1] = 1;
  for (let t = 1; t < T; t++) {
    const b = new Array(S).fill(0);
    for (let s = 0; s < S; s++) {
      if (!a[s]) continue;
      b[s] += a[s];
      if (s + 1 < S) b[s + 1] += a[s];
      if (s + 2 < S && ext[s + 2] !== 0 && ext[s + 2] !== ext[s]) b[s + 2] += a[s];
    }
    a = b;
  }
  return a[S - 1] + (S > 1 ? a[S - 2] : 0);
}

// brute force over every path, so the page can CHECK the forward pass instead of asserting it
function bruteTable(probs) {
  const T = probs.length, tot = new Map(), cur = new Array(T);
  const rec = (i) => {
    if (i === T) {
      const k = collapse(cur).join(",");
      let q = 1; for (let t = 0; t < T; t++) q *= probs[t][cur[t]];
      tot.set(k, (tot.get(k) || 0) + q);
      return;
    }
    for (let c = 0; c <= V; c++) { cur[i] = c; rec(i + 1); }
  };
  rec(0);
  return [...tot.entries()].sort((a, b) => b[1] - a[1]);
}

const show = (key) => (key === "" ? "(empty)" : key.split(",").map((c) => SYM[+c]).join(""));

function CTCDemo() {
  const cvRef = _useRef(null);
  const [T, setT] = _useState(6);
  const [tau, setTau] = _useState(0.6);
  const [target, setTarget] = _useState("CAT");
  const [seedTick, setSeedTick] = _useState(263);

  const label = TARGETS[target];
  const r = mulberry32(1000 + seedTick), N = mkN(r);
  const probs = Array.from({ length: T }, () => {
    const z = Array.from({ length: V + 1 }, () => N() / tau);
    const m = Math.max(...z), e = z.map((v) => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0);
    return e.map((v) => v / s);
  });

  const argmaxPath = probs.map((row) => row.indexOf(Math.max(...row)));
  const greedy = collapse(argmaxPath);
  const table = bruteTable(probs);
  const map = new Map(table);
  const best = table[0];
  const pGreedy = map.get(greedy.join(",")) || 0;
  const agrees = greedy.join(",") === best[0];

  const nAlign = countAlignments(label, T);
  const pTarget = nAlign > 0 ? forwardCTC(probs, label) : 0;
  const pTargetBrute = map.get(label.join(",")) || 0;
  const fwdErr = Math.abs(pTarget - pTargetBrute);

  // the single paths behind the target word, likeliest first
  const paths = []; { const cur = new Array(T), walk = (i, q) => { if (i === T) { if (collapse(cur).join(",") === label.join(",")) paths.push({ path: cur.slice(), q }); return; } for (let c = 0; c <= V; c++) { cur[i] = c; walk(i + 1, q * probs[i][c]); } }; walk(0, 1); paths.sort((a, b) => b.q - a.q); }

  let minT = 0;
  for (let t = 1; t <= 12; t++) if (countAlignments(label, t) > 0) { minT = t; break; }

  _useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = window.fitCanvas(cv, W, H); ctx.clearRect(0, 0, W, H);
    const text = (s, x, y, c = "#94a3b8", font = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = font; ctx.textAlign = al; ctx.fillText(s, x, y); };
    const big = "600 14px JetBrains Mono, monospace", gKey = greedy.join(","), tKey = label.join(",");

    // the emission matrix: rows are symbols, columns are frames
    const pad = 54, cw = (W - pad) / T, ch = 27;
    text("WHAT THE MODEL SAYS IN EACH FRAME. YELLOW = ITS FAVORITE", pad, 11);
    for (let s = 0; s <= V; s++) {
      text(s === 0 ? "blank" : SYM[s], pad - 10, 22 + s * ch + 17, "#e2e8f0", "11px JetBrains Mono, monospace", "right");
      for (let t = 0; t < T; t++) {
        const p = probs[t][s];
        ctx.fillStyle = `rgba(96,165,250,${0.06 + 0.9 * p})`; ctx.fillRect(pad + t * cw + 1, 22 + s * ch + 1, cw - 2, ch - 2);
        if (argmaxPath[t] === s) { ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2; ctx.strokeRect(pad + t * cw + 2, 22 + s * ch + 2, cw - 4, ch - 4); }
        text(p.toFixed(2), pad + (t + 0.5) * cw, 22 + s * ch + 17, p > 0.5 ? "#0b1530" : "#cbd5e1", "10px JetBrains Mono, monospace", "center");
      }
    }
    const yC = 22 + 4 * ch + 26;
    text("favorites", pad - 4, yC, "#94a3b8", undefined, "right");
    argmaxPath.forEach((c, t) => text(SYM[c], pad + (t + 0.5) * cw, yC, "#fbbf24", big, "center"));
    text("REPEATS JOINED, BLANKS REMOVED:", pad, yC + 26); text(greedy.map((c) => SYM[c]).join("") || "(empty)", pad + 196, yC + 27, agrees ? "#34d399" : "#f87171", big);

    // left: words by summed probability.  right: the single paths behind the target word
    const y0 = yC + 62, rh = 24, mx = table[0][1] || 1, half = W * 0.52;
    text("MOST LIKELY WORDS, ALL THEIR PATHS ADDED UP", 0, y0 - 8);
    table.slice(0, 7).forEach(([k, v], i) => {
      const y = y0 + i * rh, col = k === best[0] ? "#34d399" : k === gKey ? "#f87171" : k === tKey ? "#c084fc" : "#60a5fa";
      text(show(k), 0, y + 15, col, "600 12px JetBrains Mono, monospace"); ctx.fillStyle = col + "55"; ctx.fillRect(58, y + 3, (v / mx) * (half - 130), rh - 8); text((v * 100).toFixed(1) + "%", half - 26, y + 15, "#cbd5e1", "10px JetBrains Mono, monospace", "right");
    });
    text("PATHS THAT READ " + target + ", LIKELIEST FIRST", half + 20, y0 - 8);
    if (!paths.length) text(`none: ${target} needs at least ${minT} frames`, half + 20, y0 + 15, "#f87171", "11px JetBrains Mono, monospace");
    const share = paths.reduce((a, p) => a + p.q, 0) || 1;
    paths.slice(0, 6).forEach((p, i) => { p.path.forEach((c, t) => text(SYM[c], half + 26 + t * 19, y0 + i * rh + 15, c ? "#c084fc" : "#64748b", "600 12px JetBrains Mono, monospace", "center")); text((100 * p.q / share).toFixed(0) + "% of " + target, W, y0 + i * rh + 15, "#cbd5e1", "10px JetBrains Mono, monospace", "right"); });
    if (paths.length > 6) text(`and ${paths.length - 6} more`, half + 20, y0 + 6 * rh + 15);
  }, [T, tau, target, seedTick]);

  const stage = <canvas ref={cvRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;

  const controls = (
    <ControlGroup>
      <SegmentedControl label="// TARGET WORD" value={target} onChange={setTarget}
        options={[{ value: "CAT", label: "CAT" }, { value: "AA", label: "AA" }, { value: "CATT", label: "CATT" }]}
        help="The word whose probability is computed. AA and CATT contain a double letter." />
      <Slider label="// FRAMES" min={3} max={8} step={1} value={T} onChange={setT}
        help="How many time steps of audio or columns of an image the model reads." />
      <Slider label="// UNCERTAINTY" min={0.15} max={2} step={0.05} value={tau} onChange={setTau} tone="violet"
        help="The softmax temperature of the model. Low means that it is sure in every frame." />
      <DemoButton onClick={() => setSeedTick((s) => s + 1)} primary>NEW MODEL OUTPUT</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
        <StatReadout label="PATHS FOR THE TARGET" value={nAlign.toLocaleString()} accent="#c084fc" />
        <StatReadout label="ITS PROBABILITY" value={(pTarget === 0 ? "0" : pTarget < 1e-5 ? "< 0.001" : (pTarget * 100).toFixed(pTarget < 0.01 ? 3 : 1)) + "%"} accent="#c084fc" />
        <StatReadout label="GREEDY READS" value={greedy.map((c) => SYM[c]).join("") || "(empty)"} accent={agrees ? "#34d399" : "#f87171"} />
        <StatReadout label="MOST LIKELY WORD" value={show(best[0])} accent="#34d399" />
        <StatReadout label="FORWARD PASS vs ADDING ALL PATHS" value={fwdErr < 1e-12 ? "identical" : "off by " + fwdErr.toExponential(1)} accent={fwdErr < 1e-12 ? "#34d399" : "#f87171"} />
        <StatReadout label="ALL PATHS" value={Math.pow(V + 1, T).toLocaleString()} accent="#94a3b8" />
      </div>
    </ControlGroup>
  );

  const explainer = (
    <>
      <DemoP>
        CTC exists because nobody labeled which audio frame or which pixel column
        produced which character. All you have is an image and the word in it. CTC's
        answer is to let the model emit a symbol or a <em>blank</em> at every frame,
        define a collapse rule that squashes runs of the same symbol and then drops the
        blanks, and score a word by summing over{" "}
        <strong>every path that collapses to it</strong>. The grid shows the model's
        distribution in every frame, and the yellow boxes mark its favorites.
      </DemoP>
      <DemoP>
        The order of the two collapse steps matters, and the TARGET WORD
        control shows why:
      </DemoP>
      <DemoUL>
        <DemoLI>
          Squashing repeats first means a genuine double letter needs a blank wedged
          between its two halves, so <strong>CATT needs five frames, not four</strong>,
          and AA needs three, not two.
        </DemoLI>
        <DemoLI>
          Watch the number of paths. "CAT" has 1 path at 3 frames, 7 at 4, 84 at
          6, 462 at 8, and 6,096,454 at 40, which is why the sum is computed by
          a dynamic program rather than enumerated.
        </DemoLI>
        <DemoLI>
          That program is the forward algorithm. The page checks it by also adding up all
          4<sup>T</sup> paths one by one.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Taking the favorite of each frame, called greedy or best-path decoding, is not the
        same as finding the most likely word. We measured it on 120 random outputs with 8
        frames. At an uncertainty of <strong>0.15</strong> both agree{" "}
        <strong>96%</strong> of the time, at <strong>1</strong> only{" "}
        <strong>28%</strong>, and at 2 the greedy answer is wrong{" "}
        <strong>87%</strong> of the time. So greedy decoding is a good shortcut for a
        confident model, and it fails where the model is unsure. Beam search is the usual
        answer.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        This is how OCR and speech recognition avoid per-frame annotation, and it is why a CTC model
        reports character error rate rather than a per-frame accuracy. There is no frame-level ground truth to score against. The same monotonic-alignment assumption is also its limit:
        CTC cannot reorder, so it does not do translation, and it assumes frame independence given
        the input, which is why a language model is usually fused in at decode time.
      </DemoP>
      <DemoP>
        The gap between the best path and the best labelling is the same gap that
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/beam-search/`}>beam search</a>{" "}
        exists to close: prefix beam search for CTC keeps a beam of <em>labellings</em> and merges
        the paths that collapse together, rather than keeping the highest-scoring paths. And the
        forward recursion here is the same object as the
        {" "}<a href={`${window.__DM_BASE || "../../"}visualize/hmm-viterbi/`}>HMM forward pass</a>:
        sum over hidden state sequences instead of maximising over them.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE}
      title="CTC & the Alignment Problem"
      subtitle="Nobody says which sound belongs to which letter. Add up every way it could fit."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/advanced-cv/ocr/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials"
      tone="violet"
    />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Top: in each frame the model gives a probability to C, A, T or a blank. Below left: whole words, each with the sum over all paths that read it. Right: single paths behind the target word.",
  tries: [
    { ask: "The favorite of each frame gives CTAT. Why is CAT more likely?",
      set: { "// TARGET WORD": "CAT", "// FRAMES": 6, "// UNCERTAINTY": 0.6 }, do: [], after: 300, check: ["GREEDY READS has CTAT", "MOST LIKELY WORD has CAT"],
      see: "84 different paths read CAT. The best one holds only about 10% of its probability.",
      why: "A word collects the probability of all its paths. The single best path can belong to a word with little support otherwise." },
    { ask: "Make the model very sure of itself.",
      set: { "// TARGET WORD": "CAT", "// FRAMES": 6, "// UNCERTAINTY": 0.15 }, do: [], after: 300, check: ["GREEDY READS has CTAT", "MOST LIKELY WORD has CTAT"],
      see: "Now both answers agree.",
      why: "Nearly all probability sits on one path, so its word wins. That is why the cheap greedy method works well with trained models." },
    { ask: "Can four frames spell CATT?",
      set: { "// TARGET WORD": "CATT", "// FRAMES": 4, "// UNCERTAINTY": 0.6 }, do: [], after: 300, check: ["PATHS FOR THE TARGET = 0"],
      see: "No, there is no path at all. With five frames there is exactly one.",
      why: "Repeats are joined, so a double letter needs a blank in between. If a training example is too short for its text, the loss becomes infinite." },
  ],
  math: [String.raw`P(y\mid x)=\sum_{\pi\,:\,B(\pi)=y}\ \prod_t p_t(\pi_t)`, "Add up all paths π that turn into y once repeats are joined and blanks are removed. The forward algorithm does it without listing them."],
  trap: "Joining repeats after removing the blanks. The order matters: first join, then remove. Otherwise no word could contain a double letter.",
  say: "CTC trains sequence models without knowing which frame belongs to which letter. It adds a blank symbol and sums over all alignments with dynamic programming. It assumes that frames are independent given the input, so a language model helps in beam search. Alternatives are RNN-T for streaming speech and attention decoders.",
};

window.mountDemo(<CTCDemo />);
