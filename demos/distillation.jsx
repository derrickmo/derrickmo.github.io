// demos/distillation.jsx — knowledge distillation (teacher -> student).
//
// A fixed teacher (a prototype-softmax classifier over 3 classes) produces SOFT
// probabilities for each point. A small linear-softmax STUDENT is trained by
// gradient descent on the KD loss:
//   L = (1-α)·CE(student, hard label) + α·T²·KL(teacher_T ‖ student_T),
// where _T means logits divided by temperature T. Soft labels carry "dark
// knowledge" — the relative probabilities of the runner-up classes — that a
// one-hot hard label discards. Raise α and T and the student stops just copying
// the top class and starts matching the teacher's whole confidence structure.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, SegmentedControl, Toggle, TextField,
} = window;

const W = 720, H = 440, COL = ["#60a5fa", "#fbbf24", "#c084fc"], RGB = [[96, 165, 250], [251, 191, 36], [192, 132, 252]], NAMES = ["blue", "yellow", "violet"], CENTER = [[-0.55, 0.35], [0.55, 0.35], [0, -0.55]], GREEN = "#34d399";
const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, point = (r) => { const y = (r() * 3) | 0; return { x: [CENTER[y][0] + 0.42 * gauss(r), CENTER[y][1] + 0.42 * gauss(r)], y }; };
const soft = (z, T = 1) => { const m = Math.max(...z), e = z.map((v) => Math.exp((v - m) / T)), s = e.reduce((a, b) => a + b, 0); return e.map((v) => v / s); }, grade = (m, test) => test.filter((d) => { const z = m.run(d.x); return z.indexOf(Math.max(...z)) === d.y; }).length / test.length;
const cache = {};
// The teacher has seen 900 points. The student sees only a few.
function world(seed) { if (cache[seed]) return cache[seed]; const r = window.repeatableRandom(seed), big = Array.from({ length: 900 }, () => point(r)), test = Array.from({ length: 1200 }, () => point(r)), few = Array.from({ length: 120 }, () => point(r)), teacher = window.tinyNet([2, 24, 24, 3], r); for (let s = 0; s < 450; s++) { for (let b = 0; b < 32; b++) { const d = big[(r() * 900) | 0], p = soft(teacher.run(d.x)); teacher.back(p.map((v, i) => v - (i === d.y ? 1 : 0))); } teacher.step(0.004, 32); } return (cache[seed] = { test, few, teacher, out: few.map((d) => teacher.run(d.x)), acc: grade(teacher, test) }); }
// share: how much of the lesson comes from the teacher. The rest comes from the labels.
function student(w, seed, n, share, T) { const r = window.repeatableRandom(seed * 7 + 5), m = window.tinyNet([2, 12, 12, 3], r); for (let s = 0; s < 700; s++) { for (let b = 0; b < 16; b++) { const k = (r() * n) | 0, d = w.few[k], z = m.run(d.x), p = soft(z), q = soft(z, T), t = soft(w.out[k], T); m.back(p.map((v, i) => (1 - share) * (v - (i === d.y ? 1 : 0)) + share * T * (q[i] - t[i]))); } m.step(0.004, 16); } return m; }

function DistillationDemo() {
  const canvasRef = _useRef(null);
  const [n, setN] = _useState(30);
  const [T, setT] = _useState(2);
  const [share, setShare] = _useState(1);
  const [seed, setSeed] = _useState(1);
  const [pick, setPick] = _useState(0);
  const [mean, setMean] = _useState(null);
  const w = _useMemo(() => world(seed), [seed]), alone = _useMemo(() => student(w, seed, n, 0, 1), [w, seed, n]), taught = _useMemo(() => student(w, seed, n, share, T), [w, seed, n, share, T]), accA = grade(alone, w.test), accT = grade(taught, w.test), k = Math.min(pick, n - 1), doubt = _useMemo(() => w.few.slice(0, n).map((_, i) => i).sort((a, b) => Math.max(...soft(w.out[a])) - Math.max(...soft(w.out[b])))[0], [w, n]);
  _useEffect(() => { setPick(doubt); }, [doubt]);
  _useEffect(() => { setMean(null); let i = 0, a = 0, t = 0, te = 0, stop = false; const next = () => { if (stop) return; i++; const v = world(i); a += grade(student(v, i, n, 0, 1), v.test); t += grade(student(v, i, n, share, T), v.test); te += v.acc; if (i < 8) timer = setTimeout(next, 20); else setMean({ a: a / 8, t: t / 8, te: te / 8 }); }; let timer = setTimeout(next, 350); return () => { stop = true; clearTimeout(timer); }; }, [n, T, share]);

  const S = 222, gap = 27, X = (p) => (p[0] + 1.5) / 3 * S, Y = (p) => 22 + (1.4 - p[1]) / 3 * S;
  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H); const pct = (v) => Math.round(v * 100) + "%";
    const write = (t, x, y, c = "#94a3b8", f = "9px JetBrains Mono, monospace", al = "left") => { ctx.fillStyle = c; ctx.font = f; ctx.textAlign = al; ctx.textBaseline = "alphabetic"; ctx.fillText(t, x, y); };
    [["THE TEACHER", w.teacher, w.acc], ["STUDENT WITH LABELS ONLY", alone, accA], ["STUDENT WITH THE TEACHER", taught, accT]].forEach(([t, m, acc], q) => { const x0 = q * (S + gap); write(t, x0, 13); window.paintRGB(ctx, x0, 22, S, S, (px, py) => { const p = soft(m.run([px / S * 3 - 1.5, 1.4 - py / S * 3])); return [0, 1, 2].map((c) => 12 + 0.62 * p.reduce((s, v, i) => s + v * RGB[i][c], 0)); }, 5); ctx.save(); ctx.beginPath(); ctx.rect(x0, 22, S, S); ctx.clip(); w.few.slice(0, n).forEach((d, i) => { ctx.fillStyle = COL[d.y]; ctx.strokeStyle = i === k ? "#fff" : "#0b1020"; ctx.lineWidth = i === k ? 2.6 : 1; ctx.beginPath(); ctx.arc(x0 + X(d.x), Y(d.x), i === k ? 7 : 4, 0, 7); ctx.fill(); ctx.stroke(); }); ctx.restore(); write(`${pct(acc)} right`, x0, 262, q === 2 ? GREEN : "#e2e8f0", "600 13px JetBrains Mono, monospace"); });
    write("WHAT THE STUDENT IS TOLD ABOUT THE MARKED POINT. CLICK ANOTHER ONE", 0, 292); const d = w.few[k], rows = [["by the label", [0, 1, 2].map((i) => (i === d.y ? 1 : 0))], ["by the teacher", soft(w.out[k])], [`the same with T = ${T}`, soft(w.out[k], T)]]; rows.forEach(([t, p], q) => { const y = 302 + q * 30; write(t, 0, y + 15, "#cbd5e1", "11px JetBrains Mono, monospace"); let x = 140; p.forEach((v, i) => { ctx.fillStyle = COL[i]; ctx.fillRect(x, y, 230 * v, 22); if (v > 0.12) write(pct(v), x + 115 * v, y + 15, "#0b1020", "700 11px JetBrains Mono, monospace", "center"); x += 230 * v; }); });
    write("AVERAGE OF 8 RUNS", 410, 292); [["teacher", mean && mean.te, "#94a3b8"], ["labels only", mean && mean.a, "#f87171"], ["with teacher", mean && mean.t, GREEN]].forEach(([t, v, c], q) => { const y = 302 + q * 30; write(t, 410, y + 15, "#cbd5e1", "11px JetBrains Mono, monospace"); ctx.fillStyle = "rgba(148,163,184,0.10)"; ctx.fillRect(504, y, 160, 22); if (v) { ctx.fillStyle = c; ctx.fillRect(504, y, 160 * Math.max(0, (v - 0.5) / 0.5), 22); write((100 * v).toFixed(1) + "%", W, y + 15, "#e2e8f0", "600 11px JetBrains Mono, monospace", "right"); } else write("computing", 512, y + 15); }); write("bars start at 50%", 504, 406);
    write(`This point is ${NAMES[d.y]}. The teacher is ${pct(Math.max(...soft(w.out[k])))} sure of ${NAMES[w.out[k].indexOf(Math.max(...w.out[k]))]}.`, 0, 418, "#e2e8f0", "11px JetBrains Mono, monospace");
  });
  const click = (e) => { const [x, y] = window.pixelAt(e, W, H), q = Math.floor(x / (S + gap)); let b = -1, low = 16; w.few.slice(0, n).forEach((d, i) => { const l = Math.hypot(q * (S + gap) + X(d.x) - x, Y(d.x) - y); if (l < low) { low = l; b = i; } }); if (b >= 0) setPick(b); };

  const stage = <canvas ref={canvasRef} onClick={click} style={{ maxWidth: "100%", borderRadius: 4, cursor: "pointer" }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// POINTS FOR THE STUDENT" min={15} max={120} step={15} value={n} onChange={setN} help="The teacher has learned from 900 points." />
      <Slider label="// SHARE OF THE TEACHER" min={0} max={1} step={0.25} value={share} onChange={setShare} help="0: only the labels. 1: only the opinions of the teacher." />
      <Slider label="// TEMPERATURE T" min={1} max={8} step={1} value={T} onChange={setT} tone="violet" help="A high temperature makes the opinions of the teacher softer, so that small chances become visible." />
      <DemoButton onClick={() => setSeed((v) => v + 1)}>NEW POINTS</DemoButton>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="LABELS ONLY, ON AVERAGE" value={mean ? (100 * mean.a).toFixed(1) + "%" : "—"} accent="#f87171" />
        <StatReadout label="WITH TEACHER, ON AVERAGE" value={mean ? (100 * mean.t).toFixed(1) + "%" : "—"} accent={GREEN} />
        <StatReadout label="THE TEACHER" value={mean ? (100 * mean.te).toFixed(1) + "%" : "—"} accent="#94a3b8" />
        <StatReadout label="WEIGHTS, STUDENT / TEACHER" value="231 / 747" accent="#c084fc" />
      </div>
      <Legend items={NAMES.map((t, i) => ({ color: COL[i], label: "class " + t }))} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A label says only <b>which</b> class is right. A trained teacher says more: 60% blue,
        38% yellow, 2% violet. This shows that the point lies near a border, and near which one.
        A small student learns much more from it.
      </DemoP>
      <DemoUL>
        <DemoLI>
          With few points, some labels are <b>bad luck</b>: a point far on the wrong side. The
          student with labels bends its border around it.
        </DemoLI>
        <DemoLI>
          The teacher has seen many points. Its opinion corrects such cases, and the borders
          become <b>smooth</b>.
        </DemoLI>
        <DemoLI>
          The <b>temperature</b> makes small chances visible. With three classes this changes
          little. With thousands of classes or words, it matters more.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The student can hardly become better than its teacher, and it copies its mistakes too.
        But it is smaller and faster. Many small language models were trained on the answers of
        large ones.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        Distillation (Hinton et al., 2015) compresses a big, accurate teacher into a
        small, deployable student that punches above its size. It is the third pillar
        of model efficiency alongside{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/quantization/`} style={{ color: "#a855f7" }}>quantization</a>{" "}
        and{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/pruning/`} style={{ color: "#a855f7" }}>pruning</a>,
        and the technique behind DistilBERT, TinyLlama-style models and most
        on-device LLMs. The soft-label and temperature mechanism is exactly the{" "}
        <a href={`${window.__DM_BASE || "../../"}visualize/calibration/`} style={{ color: "#a855f7" }}>temperature scaling</a>{" "}
        idea reused as a training signal.
      </DemoP>
      <DemoP>It goes well beyond classification logits:</DemoP>
      <DemoUL>
        <DemoLI>
          Students can be distilled to match intermediate features or attention maps.
        </DemoLI>
        <DemoLI>
          Sequence-level distillation copies the next-token distribution of a teacher
          LM.
        </DemoLI>
        <DemoLI>
          "Distillation" now also names training small models on the <i>generated</i>{" "}
          data of a large one.
        </DemoLI>
      </DemoUL>
      <DemoP>
        The recurring insight is the one this demo isolates: a full probability
        distribution is a far richer supervisory signal than the bare label, so
        matching the distribution transfers more than matching the answer.
      </DemoP>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="Knowledge Distillation"
      subtitle="A small model learns from the opinions of a large one instead of from labels."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/training-systems/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="violet" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "Three models divide the same area into three classes. The teacher has seen 900 points. Both students see only the few points drawn here. One gets the labels, the other the chances the teacher gives. The bars show both kinds of lesson for the marked point.",
  tries: [
    { ask: "What does the teacher add?",
      set: { "// POINTS FOR THE STUDENT": 30 }, do: [], after: 6000, check: ["LABELS ONLY, ON AVERAGE < 80", "WITH TEACHER, ON AVERAGE > 81"],
      see: "About 78% with labels, 82% with the teacher. The student reaches the teacher.",
      why: "A label says only which class. The teacher also says how close the other classes are, so 30 points are enough to draw smooth borders." },
    { ask: "Is it still useful with more data?",
      set: { "// POINTS FOR THE STUDENT": 120 }, do: [], after: 6500, check: ["LABELS ONLY, ON AVERAGE > 80"],
      see: "The gap almost closes: 81.4% against 82.0%.",
      why: "With many labels, bad luck averages out. The student finds the borders alone." },
    { ask: "How important is the temperature?",
      set: { "// POINTS FOR THE STUDENT": 30, "// TEMPERATURE T": 8 }, do: [], after: 6000, check: ["WITH TEACHER, ON AVERAGE > 81"],
      see: "Practically no difference here, although the bars look much more even.",
      why: "This teacher is unsure anyway, so its chances are already visible. A temperature helps if the teacher gives 99.9% to one class and the rest is hidden in tiny numbers." },
  ],
  math: [String.raw`L = (1-\alpha)\,\mathrm{CE}(y,\, p) + \alpha\, T^2\, \mathrm{KL}\!\left(p^{\text{teacher}}_T \,\big\|\, p^{\text{student}}_T\right)`, "α is the share of the teacher. The temperature T divides the scores before softmax. The factor T² keeps the gradients at the same size when T changes."],
  trap: "Distilling from a teacher that is wrong in your area. The student copies its mistakes with full confidence, and the few true labels can no longer correct them.",
  say: "Distillation trains a small student on the output distribution of a large teacher. The soft targets carry information about how similar the classes are, so the student needs less labeled data. For language models, the student is often simply trained on text the teacher has written.",
};

window.mountDemo(<DistillationDemo />);
