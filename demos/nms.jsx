// demos/nms.jsx — object detection cleanup: Intersection-over-Union + Non-Maximum
// Suppression. Real IoU and the greedy NMS algorithm on a scene of noisy,
// overlapping candidate boxes with confidence scores.

const { useRef: _useRef, useState: _useState, useEffect: _useEffect, useMemo: _useMemo } = React;
const {
  DemoLayout, DemoP, DemoUL, DemoLI, Slider, DemoButton, StatReadout, Legend, ControlGroup, Toggle,
} = window;

const W = 720, H = 440, PW = 468;

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Five people. Two of them stand close together, which is where the greedy rule gets into trouble.
const OBJECTS = [
  { x: 26, y: 60, w: 74, h: 176 }, { x: 142, y: 214, w: 82, h: 196 },
  { x: 262, y: 96, w: 82, h: 200 }, { x: 285, y: 104, w: 82, h: 200 }, { x: 388, y: 40, w: 62, h: 150 },
];
function genScene(seed) {
  const rng = mulberry32(seed), boxes = [];
  OBJECTS.forEach((o) => {
    const n = 4 + ((rng() * 2) | 0), top = 0.78 + rng() * 0.2;
    for (let i = 0; i < n; i++) { const k = i ? 1 : 0.25; boxes.push({ x: o.x + (rng() - 0.5) * 18 * k, y: o.y + (rng() - 0.5) * 30 * k, w: o.w + (rng() - 0.5) * 18 * k, h: o.h + (rng() - 0.5) * 34 * k, score: i ? top * (0.6 + rng() * 0.36) : top }); }
  });
  // weak detections where nothing is
  for (const [x, y, w, h] of [[30, 292, 70, 120], [232, 20, 90, 60], [392, 250, 60, 150]]) boxes.push({ x: x + rng() * 8, y: y + rng() * 8, w, h, score: 0.12 + rng() * 0.3 });
  return boxes.sort((a, b) => b.score - a.score).map((b, id) => ({ ...b, id }));
}
function iou(a, b) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y), x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1), uni = a.w * a.h + b.w * b.h - inter;
  return uni > 0 ? inter / uni : 0;
}
// Runs the rule and records each round: which box was kept and what it did to the others.
function runNms(boxes, iouT, confT, soft) {
  let pool = boxes.filter((b) => b.score >= confT).map((b) => ({ b, s: b.score })); const rounds = [];
  while (pool.length) {
    pool.sort((p, q) => q.s - p.s); const top = pool.shift(), hit = [];
    pool = pool.filter((p) => { const v = iou(top.b, p.b); if (soft) { p.s *= Math.exp(-(v * v) / 0.3); if (p.s < Math.max(confT, 0.05)) { hit.push(p.b); return false; } return true; } if (v > iouT) { hit.push(p.b); return false; } return true; });
    rounds.push({ keep: top.b, hit });
  }
  return rounds;
}
// Which kept boxes are the first good match of a person, which are repeats, and which match nobody.
function judge(kept) {
  const seen = new Set(), kind = new Map();
  for (const b of kept) { let best = -1, bv = 0.5; OBJECTS.forEach((o, i) => { const v = iou(o, b); if (v >= bv && (!seen.has(i) || best < 0)) { if (seen.has(i) && best >= 0) return; best = i; bv = v; } }); if (best < 0) kind.set(b, "false"); else if (seen.has(best)) kind.set(b, "twice"); else { seen.add(best); kind.set(b, "found"); } }
  return { kind, found: seen.size };
}

function NMSDemo() {
  const canvasRef = _useRef(null);
  const [seed, setSeed] = _useState(5);
  const [iouT, setIouT] = _useState(0.45);
  const [confT, setConfT] = _useState(0.35);
  const [soft, setSoft] = _useState(false);
  const [step, setStep] = _useState(null);          // null = run to the end, otherwise number of rounds shown
  const boxes = _useMemo(() => genScene(seed), [seed]);
  const rounds = _useMemo(() => runNms(boxes, iouT, confT, soft), [boxes, iouT, confT, soft]);
  _useEffect(() => { setStep((s) => (s == null ? s : 0)); }, [rounds]);
  const n = step == null ? rounds.length : Math.min(step, rounds.length), shown = rounds.slice(0, n), last = step == null ? null : shown[n - 1];
  const kept = shown.map((r) => r.keep), gone = new Set(shown.flatMap((r) => r.hit)), { kind, found } = judge(kept);
  const count = (k) => kept.filter((b) => kind.get(b) === k).length;

  _useEffect(() => {
    const ctx = window.fitCanvas(canvasRef.current, W, H); ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0a1022"; ctx.fillRect(0, 0, PW, H);
    for (const o of OBJECTS) { ctx.fillStyle = "rgba(148,163,184,0.28)"; const c = o.x + o.w / 2, r = o.w * 0.24; ctx.beginPath(); ctx.arc(c, o.y + r + 3, r, 0, 7); ctx.fill(); ctx.beginPath(); ctx.roundRect(o.x + o.w * 0.12, o.y + r * 2 + 6, o.w * 0.76, o.h * 0.45, 12); ctx.fill(); ctx.fillRect(o.x + o.w * 0.24, o.y + r * 2 + o.h * 0.44, o.w * 0.21, o.h * 0.56 - r * 2 - 2); ctx.fillRect(o.x + o.w * 0.55, o.y + r * 2 + o.h * 0.44, o.w * 0.21, o.h * 0.56 - r * 2 - 2); }
    const COL = { found: "#34d399", twice: "#fbbf24", false: "#fb923c" }, status = (b) => (b.score < confT ? "weak" : kind.get(b) || (gone.has(b) ? "gone" : "wait"));
    for (const b of [...boxes].reverse()) { const s = status(b); if (COL[s]) continue; const now = last && last.hit.includes(b); ctx.strokeStyle = s === "weak" ? "rgba(100,116,139,0.35)" : s === "gone" ? (now ? "#f87171" : "rgba(248,113,113,0.4)") : "rgba(147,197,253,0.75)"; ctx.lineWidth = now ? 1.8 : 1; ctx.setLineDash(s === "wait" ? [] : [4, 3]); ctx.strokeRect(b.x, b.y, b.w, b.h); }
    ctx.setLineDash([]); ctx.font = "10px JetBrains Mono, monospace"; ctx.textAlign = "left";
    for (const b of kept) { ctx.strokeStyle = COL[kind.get(b)]; ctx.lineWidth = last && last.keep === b ? 4 : 2.4; ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.fillStyle = COL[kind.get(b)]; ctx.fillRect(b.x - 1, Math.max(0, b.y - 14), 32, 14); ctx.fillStyle = "#04140c"; ctx.fillText(b.score.toFixed(2), b.x + 3, Math.max(0, b.y - 14) + 10.5); }
    // the list the algorithm works on
    const lx = PW + 20, rh = Math.min(17, (H - 26) / boxes.length); ctx.fillStyle = "#94a3b8"; ctx.font = "9px JetBrains Mono, monospace"; ctx.fillText("BOXES BY CONFIDENCE", lx, 11);
    boxes.forEach((b, i) => { const y = 20 + i * rh, s = status(b), c = COL[s] || (s === "gone" ? "#f87171" : s === "weak" ? "#475569" : "#93c5fd"); ctx.globalAlpha = s === "gone" || s === "weak" ? 0.45 : 1; ctx.fillStyle = c; ctx.fillRect(lx, y, 96 * b.score, rh - 4); ctx.fillText(b.score.toFixed(2), lx + 102, y + rh - 6.5); ctx.fillText({ found: "kept", twice: "kept: repeat", false: "kept: nobody", gone: "removed", weak: "too weak", wait: "waiting" }[s], lx + 134, y + rh - 6.5); ctx.globalAlpha = 1; });
  }, [boxes, rounds, n, step, confT]);

  const stage = <canvas ref={canvasRef} style={{ maxWidth: "100%", borderRadius: 4 }} />;
  const controls = (
    <ControlGroup>
      <Slider label="// IoU THRESHOLD" min={0.1} max={0.9} step={0.05} value={iouT} onChange={setIouT}
        help="A box is removed if it overlaps a kept box by more than this. IoU is the shared area divided by the area covered by both." />
      <Slider label="// CONFIDENCE THRESHOLD" min={0} max={0.95} step={0.05} value={confT} onChange={setConfT} tone="violet"
        help="Boxes below this score are dropped before anything else happens." />
      <Toggle label="// SOFT-NMS" value={soft} onChange={setSoft}
        help="Lower the score of overlapping boxes instead of deleting them. The IoU threshold is not used then." />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <DemoButton onClick={() => setStep((s) => (s == null || s >= rounds.length ? 1 : s + 1))} primary>NEXT ROUND</DemoButton>
        <DemoButton onClick={() => setStep(null)}>RUN ALL</DemoButton>
        <DemoButton onClick={() => setSeed((s) => s + 1)}>NEW SCENE</DemoButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <StatReadout label="PEOPLE FOUND" value={found + " of " + OBJECTS.length} accent={found === OBJECTS.length ? "#34d399" : "#f87171"} />
        <StatReadout label="REPEATED BOXES" value={count("twice")} accent="#fbbf24" />
        <StatReadout label="BOXES ON NOBODY" value={count("false")} accent="#fb923c" />
        <StatReadout label="REMOVED" value={gone.size} accent="#f87171" />
      </div>
      <Legend items={[{ color: "#34d399", label: "kept, correct" }, { color: "#fbbf24", label: "kept, repeat" }, { color: "#fb923c", label: "kept, nobody there" }, { color: "#f87171", label: "removed" }]} />
    </ControlGroup>
  );
  const explainer = (
    <>
      <DemoP>
        A detector does not emit one clean box per object. It fires dozens of
        overlapping candidates, each with a confidence score.{" "}
        <b>Non-Maximum Suppression</b> cleans that up with a greedy rule: take the
        highest-scoring box, throw away every other box that overlaps it too much,
        and repeat.
      </DemoP>
      <DemoUL>
        <DemoLI>
          "Too much" is measured by <b>Intersection-over-Union</b>, the shared area
          divided by the combined area of two boxes.
        </DemoLI>
        <DemoLI>
          Drag the <b>IoU threshold</b>. Low values suppress aggressively, giving one
          box per object; high values let near-duplicates survive.
        </DemoLI>
        <DemoLI>
          The <b>confidence threshold</b> drops weak detections entirely, grayed out,
          before NMS even runs.
        </DemoLI>
      </DemoUL>
      <DemoP>
        Tuning these two knobs is the everyday reality of shipping an object
        detector. Too strict and you miss real objects, too loose and the image fills
        with duplicate boxes. <b>Soft-NMS</b> is the gentler version: it lowers the score of an
        overlapping box instead of deleting it, which helps when two people really do stand
        close together.
      </DemoP>
    </>
  );

  const concepts = (
    <>
      <DemoP>
        NMS is the universal cleanup step at the end of nearly every object detector.
        YOLO, Faster R-CNN and SSD all emit a flood of overlapping boxes and lean on
        it to reduce them to one per object. It runs in real-world vision everywhere:
        self-driving perception, retail shelf analytics, medical imaging and face
        detection.
      </DemoP>
      <DemoP>The IoU metric you are tuning does double duty:</DemoP>
      <DemoUL>
        <DemoLI>It drives the suppression itself.</DemoLI>
        <DemoLI>
          It also defines how detection accuracy is scored, as mAP at various IoU
          thresholds against ground truth.
        </DemoLI>
        <DemoLI>
          The weakness of the greedy algorithm, wrongly suppressing two genuinely
          overlapping objects, motivated Soft-NMS and ultimately NMS-free detectors
          like DETR that learn set prediction end-to-end. That is a clean example of a
          hand-coded heuristic being gradually absorbed into the network.
        </DemoLI>
      </DemoUL>
    </>
  );

  return (
    <DemoLayout
      guide={GUIDE} title="IoU & Non-Max Suppression"
      subtitle="Five people, two dozen boxes. Keep one box per person without deleting a person."
      stage={stage} controls={controls} explainer={explainer} concepts={concepts}
      lessonHref={`${window.__DM_BASE || "../../"}learn/advanced-cv/`}
      repoHref="https://github.com/derrickmo/machine_learning_tutorials" tone="blue" />
  );
}

// What the page says around the figure. `npm run sweep -- --guides` runs every try in a browser
// and evaluates its check, so change the text and the check together.
const GUIDE = {
  read: "A detector fires several boxes per person. The rule keeps the most confident box and removes everything that overlaps it too much, again and again. The list on the right shows what happened to each box.",
  tries: [
    { ask: "Press NEXT ROUND a few times until one person disappears. Which one, and why?",
      set: { "// IoU THRESHOLD": 0.45, "// SOFT-NMS": false }, do: [], after: 300, check: ["PEOPLE FOUND has 4 of 5"],
      see: "Of the two people standing close together, only one is found.",
      why: "Their boxes overlap by more than 45%. The rule takes the second person for a repeat of the first." },
    { ask: "Raise the threshold to 0.8 to save that person.",
      set: { "// IoU THRESHOLD": 0.8, "// SOFT-NMS": false }, do: [], after: 300, check: ["PEOPLE FOUND has 5 of 5", "REPEATED BOXES > 4"],
      see: "All five are found, but now several people have more than one box.",
      why: "Real repeats survive as well. In a crowd no single threshold is right everywhere." },
    { ask: "Go back to 0.45 and switch on Soft-NMS.",
      set: { "// IoU THRESHOLD": 0.45, "// SOFT-NMS": true }, do: [], after: 300, check: ["PEOPLE FOUND has 5 of 5", "REPEATED BOXES < 3"],
      see: "All five, without repeats.",
      why: "Overlapping boxes only lose confidence. A strong second detection survives that, a weak repeat falls below the limit." },
  ],
  math: [String.raw`\text{IoU}=\frac{|A\cap B|}{|A\cup B|},\qquad s\leftarrow s\,e^{-\text{IoU}^2/\sigma}`, "Overlap divided by the area of both. Soft-NMS multiplies the score by the second formula instead of deleting the box."],
  trap: "Running it across all classes together. A person on a bicycle overlaps the bicycle, and one of the two is deleted. Run it per class.",
  say: "NMS sorts by score, keeps the best box, removes others above an IoU threshold and repeats. It is greedy and quadratic in the number of boxes. It fails in crowds, where Soft-NMS helps. DETR avoids it by matching predictions one to one during training, and YOLOv10 does something similar.",
};

window.mountDemo(<NMSDemo />);
