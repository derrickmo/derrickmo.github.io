// components/controls.jsx — reusable HUD-styled controls for the Play demos.
// Loaded as a module script before each demo app; exposes components on window.

const { useState: _useState } = React;

// ─── Help ("?" beside a parameter) ───────────────────────────
// This was a <sup title="...">, so the explanation of every parameter on the site was
// reachable only by hovering a mouse: not by touch, and not from a keyboard. It is now a
// real button that opens the text in place. The title stays, so hovering still works.
//
// useHelp returns the two halves separately because the button sits beside the label
// while the text belongs on its own line below it.
function useHelp(text, label) {
  const [open, setOpen] = _useState(false);
  const id = React.useId();
  if (!text) return { tip: null, note: null };
  const tip = (
    <button type="button" data-dm-help="" title={open ? undefined : text}
      aria-label={"Help: " + (typeof label === "string" ? label : "this control")}
      aria-expanded={open} aria-controls={id}
      onClick={() => setOpen((v) => !v)}
      style={{ position: "relative", margin: "-6px 0 -6px 1px", padding: 6, border: 0, background: "none", cursor: "help", lineHeight: 1, flex: "0 0 auto" }}>
      <span aria-hidden="true" style={{ display: "inline-block", minWidth: 7, textAlign: "center", color: open ? "var(--white)" : "var(--blue-lt)", background: open ? "rgba(59,130,246,0.35)" : "transparent", fontFamily: "var(--f-mono)", fontSize: 9, fontWeight: 700, border: "1px solid var(--border)", borderRadius: 999, padding: "2px 4px" }}>?</span>
    </button>
  );
  const note = (
    <span id={id} hidden={!open} className="t-body"
      style={{ display: open ? "block" : "none", fontSize: 13, lineHeight: 1.5, color: "var(--white)", opacity: 0.85, borderLeft: "2px solid var(--blue-lt)", paddingLeft: 10 }}>{text}</span>
  );
  return { tip, note };
}

// ─── Control registry ─────────────────────────────────────────
// Every control on the page reports its label, current value and setter here, so that the
// shared layout can put the demo into a given state: the TRY THIS card, a link that carries
// settings, and RESET SETTINGS all work this way. It calls the demo's own onChange, so a demo
// needs no code for any of it, and a control that is not one of these components is simply
// not settable.
window.__dmControls = window.__dmControls || new Map();
function useControl(entry) {
  const key = React.useRef(null);
  if (!key.current) key.current = {};
  // Runs after every render on purpose: a setter closes over the state it was made with.
  React.useLayoutEffect(() => {
    const was = window.__dmControls.get(key.current);
    window.__dmControls.set(key.current, { ...entry, start: was ? was.start : entry.value });
  });
  React.useLayoutEffect(() => () => { window.__dmControls.delete(key.current); }, []);
}
function __textOf(node) {
  if (node == null || typeof node === "boolean") return "";
  if (Array.isArray(node)) return node.map(__textOf).join("");
  return typeof node === "object" ? __textOf(node.props && node.props.children) : String(node);
}

// Round a value to the precision its own slider can produce. Sliders printed the raw
// float, so stepping by 0.01 showed "0.18000000000000002".
function __stepValue(value, step, min) {
  if (typeof value !== "number" || !isFinite(value)) return value;
  const dec = (n) => { const m = /(?:\.(\d+))?(?:e-(\d+))?$/.exec(String(n)); return (m[1] || "").length + (+m[2] || 0); };
  return String(+value.toFixed(Math.min(12, Math.max(dec(step), dec(min)))));
}

// ─── Pacing ───────────────────────────────────────────────────
// How many steps are due on this animation frame, for a speed given in steps per SECOND. Counting
// per frame ran a demo twice as fast on a 120 Hz screen, and at one step per frame a run that
// converges in 40 steps was over before anyone could follow it.
//   const due = window.makePacer();  ...in the loop:  for (let i = due(t, speed); i > 0; i--) step();
window.makePacer = function makePacer() {
  let last = null, owed = 1;
  return (t, perSecond) => {
    if (last !== null) owed += Math.min(0.25, (t - last) / 1000) * perSecond;
    last = t;
    const n = Math.floor(owed); owed -= n;
    return n;
  };
};

// ─── Repeatable random draws ──────────────────────────────────
// A drop-in for Math.random for demos that build a data set. Call restart() at the top of
// the generator and the same draws come back, so moving a slider changes only what the
// slider controls. Without it the data was re-drawn on every move and the reader could not
// tell the effect of the parameter from the luck of the new sample. next() is for the
// "new data" button.
window.repeatableRandom = function repeatableRandom(seed = 1) {
  let a = 0;
  const rand = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  rand.restart = () => { a = Math.imul(seed, 7919); };
  rand.next = () => { seed++; rand.restart(); };
  rand.restart();
  return rand;
};

// ─── Slider ───────────────────────────────────────────────────
function Slider({ label, min, max, step = 1, value, onChange, suffix = "", tone = "blue", help }) {
  const accent = tone === "violet" ? "var(--violet-lt)" : "var(--blue-lt)";
  useControl({ kind: "slider", label: __textOf(label), value, min, max, step, set: onChange });
  const { tip, note } = useHelp(help, label);
  const id = React.useId();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ display: "inline-flex", alignItems: "center" }}>
          <label htmlFor={id} className="t-mono-s" style={{ color: "var(--muted)", ...__asIs }}>{__caps(label)}</label>{tip}
        </span>
        <span className="t-mono" style={{ color: accent, fontSize: 13 }}>{__stepValue(value, step, min)}{suffix}</span>
      </span>
      {note}
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width: "100%", accentColor: accent, cursor: "pointer" }} />
    </div>
  );
}

// ─── Segmented control ────────────────────────────────────────
function SegmentedControl({ label, options, value, onChange, tone = "blue", help }) {
  const accent = tone === "violet" ? "var(--violet-lt)" : "var(--blue-lt)";
  useControl({ kind: "choice", label: __textOf(label), value, options: options.map((o) => ({ value: o.value, label: __textOf(o.label) })), set: onChange });
  const { tip, note } = useHelp(help, label);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {label && (
        <span style={{ display: "inline-flex", alignItems: "center" }}>
          <span className="t-mono-s" style={{ color: "var(--muted)", ...__asIs }}>{__caps(label)}</span>{tip}
        </span>
      )}
      {note}
      <div role="group" aria-label={typeof label === "string" ? label : undefined} style={{ display: "flex", flexWrap: "wrap", gap: 6, border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 4 }}>
        {options.map(o => {
          const active = o.value === value;
          return (
            <button key={o.value} onClick={() => onChange(o.value)} aria-pressed={active}
              className="t-mono-s"
              style={{
                flex: "1 1 auto", padding: "8px 10px", borderRadius: 4,
                border: "1px solid transparent", cursor: "pointer",
                background: active ? "rgba(59,130,246,0.14)" : "transparent",
                color: active ? accent : "var(--muted)",
                borderColor: active ? accent : "transparent",
                transition: "all .15s", whiteSpace: "nowrap",
              }}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Toggle ───────────────────────────────────────────────────
// `value` and `checked` mean the same. Reading only one of them left switches that could never be turned off.
function Toggle({ label, value, checked = value, onChange, tone = "blue", help }) {
  const accent = tone === "violet" ? "var(--violet-lt)" : "var(--blue-lt)";
  useControl({ kind: "toggle", label: __textOf(label), value: !!checked, set: onChange });
  const { tip, note } = useHelp(help, label);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{
        display: "flex", alignItems: "center", borderRadius: "var(--r-md)",
        border: "1px solid var(--border)", background: "rgba(13,24,52,0.4)", paddingRight: tip ? 6 : 0,
      }}>
        <button role="switch" aria-checked={!!checked} onClick={() => onChange(!checked)}
          style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            gap: 12, padding: "10px 12px", cursor: "pointer", border: 0, background: "none", flex: "1 1 auto", minWidth: 0,
          }}>
          <span className="t-mono-s" style={{ color: "var(--muted)", textAlign: "left", ...__asIs }}>{__caps(label)}</span>
          <span style={{
            width: 38, height: 20, borderRadius: 999, position: "relative",
            background: checked ? accent : "var(--dim)", transition: "background .2s", flexShrink: 0,
          }}>
            <span style={{
              position: "absolute", top: 2, left: checked ? 20 : 2, width: 16, height: 16,
              borderRadius: 999, background: "var(--bg-deep)", transition: "left .2s",
            }} />
          </span>
        </button>
        {tip}
      </div>
      {note}
    </div>
  );
}

// ─── Button ───────────────────────────────────────────────────
function DemoButton({ onClick, children, tone = "blue", primary = false, disabled = false }) {
  const accent = tone === "violet" ? "var(--violet-lt)" : "var(--blue-lt)";
  useControl({ kind: "button", label: __textOf(children), disabled, press: onClick });
  return (
    <button onClick={onClick} disabled={disabled}
      className="t-mono-s"
      style={{
        padding: "10px 16px", borderRadius: 4, cursor: disabled ? "not-allowed" : "pointer",
        border: `1px solid ${primary ? accent : "var(--border)"}`,
        background: primary ? "rgba(59,130,246,0.16)" : "transparent",
        color: disabled ? "var(--dim)" : primary ? "var(--white)" : "var(--muted)",
        opacity: disabled ? 0.5 : 1, transition: "all .15s", flex: "1 1 auto",
        boxShadow: primary ? "0 0 18px rgba(59,130,246,0.18)" : "none",
      }}>
      {children}
    </button>
  );
}

// ─── Canvas sizing ────────────────────────────────────────────
// The two ways a demo sizes its canvas. Both keep the figure's proportions, which is the
// part that used to break: demos set a fixed width AND a fixed height in CSS, the stage
// then capped only the width, and on a phone two thirds of the figures on the site were
// squashed sideways by 1.4x to 1.9x. Circles were ellipses and slopes were wrong.
//
// sizeCanvas(cv, W, H) -- call once from the mount effect, keep the return value as the
//   dpr for setTransform. For demos that draw in W x H coordinates at a fixed scale.
// fitCanvas(cv, W, H)  -- call at the top of every draw, returns a scaled context. For
//   demos whose displayed width comes from their own CSS.
//
// Neither may set a CSS height in pixels. `npm run sweep` fails on a squashed canvas.
const MAX_FIGURE_SCALE = 1.4;   // a 540px figure fills the 758px stage
window.sizeCanvas = function sizeCanvas(cv, W, H) {
  if (!cv) return 1;
  const dpr = window.devicePixelRatio || 1;
  const stage = cv.closest("[data-dm-stage]");
  // Several canvases on one stage are laid out side by side, so growing them would push
  // them onto separate rows. Those keep their own size.
  const grow = stage && stage.querySelectorAll("canvas").length === 1 ? MAX_FIGURE_SCALE : 1;
  // Grow to fill the stage, but not past the height of the window, and never below W.
  const cap = Math.min(W * grow, Math.max(W, window.innerHeight * 0.78 * W / H));
  const room = stage ? stage.clientWidth - 32 : cap;
  const ratio = Math.min(3, Math.max(1, Math.min(cap, room) / W) * dpr);
  cv.width = Math.round(W * ratio); cv.height = Math.round(H * ratio);
  cv.style.width = Math.round(cap) + "px";
  cv.style.maxWidth = "100%";
  cv.style.height = "auto";
  cv.style.setProperty("--dm-w", W + "px");
  return ratio;
};

window.fitCanvas = function fitCanvas(cv, W, H) {
  if (!cv) return null;
  const dpr = window.devicePixelRatio || 1;
  // A lone figure grows to fill the stage, up to most of the window's height. The demos that size
  // themselves through CSS used to stop at their drawing width, about half the space they had.
  const stage = cv.closest("[data-dm-stage]");
  if (stage && stage.querySelectorAll("canvas").length === 1) {
    const cap = Math.round(Math.min(W * 1.75, Math.max(W, window.innerHeight * 0.78 * W / H))) + "px";
    if (cv.style.maxWidth !== cap) { cv.style.width = "100%"; cv.style.maxWidth = cap; }
  }
  const cssW = cv.getBoundingClientRect().width || W;
  const s = Math.min(4, Math.max(1, cssW / W) * dpr);
  const bw = Math.round(W * s), bh = Math.round(H * s);
  // Assigning width/height CLEARS the canvas, so only do it when it actually changed -
  // otherwise every frame wipes itself and demos that draw incrementally break.
  if (cv.width !== bw || cv.height !== bh) {
    cv.width = bw; cv.height = bh;
    cv.style.height = "auto";
    cv.style.setProperty("--dm-w", W + "px");
  }
  const ctx = cv.getContext("2d");
  ctx.setTransform(s, 0, 0, s, 0, 0);
  return ctx;
};

// ─── Smooth color fields ──────────────────────────────────────
// Class regions and heat maps, sampled every `step` pixels and interpolated on the way up, so the
// boundary is a line and not a staircase. f(px, py) gets a position inside the box.
// paintRGB: f returns [r, g, b]. paintField: f returns -1 (sure of class A, blue) to 1 (sure of
// class B, violet), and the color fades out toward 0, where the model cannot decide.
window.paintRGB = function paintRGB(ctx, x, y, w, h, f, step = 5) {
  const n = Math.max(2, Math.round(w / step)), m = Math.max(2, Math.round(h / step)), off = document.createElement("canvas");
  off.width = n; off.height = m;
  const o = off.getContext("2d"), img = o.createImageData(n, m);
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < n; i++, k += 4) {
    const c = f((i + 0.5) / n * w, (j + 0.5) / m * h);
    img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
  }
  o.putImageData(img, 0, 0);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(off, x, y, w, h); ctx.restore();
};
const FIELD_A = [28, 60, 124], FIELD_B = [80, 40, 126], FIELD_0 = [8, 12, 28];
window.paintField = function paintField(ctx, x, y, w, h, f, { step = 5, a = FIELD_A, b = FIELD_B } = {}) {
  window.paintRGB(ctx, x, y, w, h, (px, py) => { const v = Math.max(-1, Math.min(1, f(px, py))), c = v < 0 ? a : b, t = v ? 0.22 + 0.78 * Math.abs(v) : 0; return [0, 1, 2].map((q) => FIELD_0[q] + (c[q] - FIELD_0[q]) * t); }, step);
};

// Draws the line where f crosses `level`, with the caller's stroke style (marching squares).
window.strokeLevel = function strokeLevel(ctx, x, y, w, h, f, level = 0, step = 6) {
  const n = Math.ceil(w / step), m = Math.ceil(h / step), g = [];
  for (let j = 0; j <= m; j++) { g[j] = []; for (let i = 0; i <= n; i++) g[j][i] = f(i * w / n, j * h / m) - level; }
  const at = (i, j, a, b) => { const p = g[j][i], q = g[b][a], t = p / (p - q); return [x + (i + (a - i) * t) * w / n, y + (j + (b - j) * t) * h / m]; };
  ctx.beginPath();
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const s = [[i, j, i + 1, j], [i + 1, j, i + 1, j + 1], [i, j + 1, i + 1, j + 1], [i, j, i, j + 1]].filter(([a, b, c, d]) => (g[b][a] < 0) !== (g[d][c] < 0)).map((e) => at(...e));
    for (let k = 0; k + 1 < s.length; k += 2) { ctx.moveTo(...s[k]); ctx.lineTo(...s[k + 1]); }
  }
  ctx.stroke();
};

// ─── A smooth surface with contour lines ──────────────────────
// Loss surfaces and densities used to be painted as thousands of small squares. Their edges
// showed through as a mesh, and the bright blue-to-violet ramp fought with the path drawn on
// top. This samples f on a coarse grid, interpolates, and adds level lines, so distance between
// lines reads as steepness. The ramp is dark on purpose: the path is the subject.
// f(px, py) gets a position inside the box and returns 0 (low) to 1 (high).
const SURFACE_STOPS = [[0, 7, 11, 26], [0.35, 17, 36, 88], [0.7, 42, 60, 146], [1, 98, 60, 164]];
window.SURFACE = { low: "#070b1a", high: "#623ca4", border: "1px solid rgba(148,163,184,0.5)" };
window.paintSurface = function paintSurface(ctx, x, y, w, h, f, { lines = 12, step = 4 } = {}) {
  const k = Math.min(2, Math.max(1, ctx.getTransform().a)), nx = Math.ceil(w / step) + 1, ny = Math.ceil(h / step) + 1;
  const g = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = f(Math.min(w, i * step), Math.min(h, j * step)); g[j * nx + i] = v < 0 || v !== v ? 0 : v > 1 ? 1 : v; }
  const bw = Math.round(w * k), bh = Math.round(h * k), cv = document.createElement("canvas"); cv.width = bw; cv.height = bh;
  const c = cv.getContext("2d"), im = c.createImageData(bw, bh), d = im.data;
  const at = (px, py) => { const u = Math.min(nx - 1.001, px / k / step), v = Math.min(ny - 1.001, py / k / step), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * nx + i; return (g[o] * (1 - a) + g[o + 1] * a) * (1 - b) + (g[o + nx] * (1 - a) + g[o + nx + 1] * a) * b; };
  for (let py = 0, o = 0; py < bh; py++) for (let px = 0; px < bw; px++, o += 4) {
    const v = at(px, py); let s = 1; while (s < SURFACE_STOPS.length - 1 && v > SURFACE_STOPS[s][0]) s++;
    const A = SURFACE_STOPS[s - 1], B = SURFACE_STOPS[s], t = (v - A[0]) / (B[0] - A[0]);
    let line = 0;
    if (lines) { const L = v * lines, slope = Math.hypot(at(px + 1, py) * lines - L, at(px, py + 1) * lines - L), n = Math.round(L); if (slope > 1e-5 && n > 0 && n < lines) line = Math.max(0, 1 - Math.abs(L - n) / slope / 0.9) * 0.3; }
    for (let q = 0; q < 3; q++) { const base = A[q + 1] + (B[q + 1] - A[q + 1]) * t; d[o + q] = base + ([190, 205, 255][q] - base) * line; }
    d[o + 3] = 255;
  }
  c.putImageData(im, 0, 0); ctx.drawImage(cv, x, y, w, h);
};

// ─── Chart axes ───────────────────────────────────────────────
// A frame, round-number ticks and axis names. box is [x0, y0, x1, y1] with y0 the top;
// x and y are [min, max]. Returns the two scales, so the caller plots with the same ones.
window.niceTicks = function niceTicks(lo, hi, n = 4) {
  const raw = (hi - lo) / n || 1, p = Math.pow(10, Math.floor(Math.log10(raw))), s = [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= raw) || raw, out = [];
  for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(+v.toPrecision(10));
  return out;
};
window.drawAxes = function drawAxes(ctx, box, { x, y, xLabel, yLabel, xTicks, yTicks, xFmt = String, yFmt = String, grid = true }) {
  const [x0, y0, x1, y1] = box, sx = (v) => x0 + (v - x[0]) / (x[1] - x[0]) * (x1 - x0), sy = (v) => y1 - (v - y[0]) / (y[1] - y[0]) * (y1 - y0);
  ctx.save();
  ctx.font = "9px JetBrains Mono, monospace"; ctx.lineWidth = 1;
  if (y) { ctx.textAlign = "right"; ctx.textBaseline = "middle"; for (const v of yTicks || window.niceTicks(y[0], y[1])) { const Y = sy(v); if (grid) { ctx.strokeStyle = "rgba(148,163,184,0.10)"; ctx.beginPath(); ctx.moveTo(x0, Y); ctx.lineTo(x1, Y); ctx.stroke(); } ctx.fillStyle = "#94a3b8"; ctx.fillText(yFmt(v), x0 - 6, Y); } }
  if (x) { ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillStyle = "#94a3b8"; const edge = ctx.canvas.width / ctx.getTransform().a; for (const v of xTicks || window.niceTicks(x[0], x[1], 5)) { const t = xFmt(v); ctx.fillText(t, Math.min(sx(v), edge - ctx.measureText(t).width / 2 - 1), y1 + 6); } }   // the last number stays inside the picture
  ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.fillStyle = "#cbd5e1";
  if (yLabel) { ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(yLabel, x0, y0 - 7); }
  if (xLabel) { ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.fillText(xLabel, x1, y1 + 18); }
  ctx.restore();
  return { sx, sy };
};

// ─── Edge weights on a drawn graph ────────────────────────────
// Weights used to be printed at each edge's midpoint, so two edges that cross near the
// middle printed one number on top of the other. This slides each label along its own edge
// until it is clear of the labels already placed and of the nodes, and backs it with the
// figure's background so the line does not run through the digits.
// items: [{ a, b, text, color }] with a and b as {x, y}; nodes: [{ x, y }].
window.drawEdgeLabels = function drawEdgeLabels(ctx, items, nodes = [], bg = "#0b1530", px = 9) {
  const placed = [];
  ctx.save();
  ctx.font = px + "px JetBrains Mono, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const { a, b, text, color } of items) {
    const at = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const crowd = (p) => placed.filter((q) => Math.abs(q.x - p.x) < px * 1.7 && Math.abs(q.y - p.y) < px * 1.2).length
      + nodes.filter((n) => Math.hypot(n.x - p.x, n.y - p.y) < px + 7).length;
    let best = at(0.5), bc = crowd(best);
    for (const t of [0.42, 0.58, 0.35, 0.65, 0.28, 0.72]) { if (!bc) break; const p = at(t), c = crowd(p); if (c < bc) { best = p; bc = c; } }
    placed.push(best);
    const w = ctx.measureText(String(text)).width + 3;
    ctx.fillStyle = bg; ctx.fillRect(best.x - w / 2, best.y - px * 0.6, w, px * 1.2);
    ctx.fillStyle = color; ctx.fillText(text, best.x, best.y + 0.5);
  }
  ctx.restore();
};

// ─── Stat readout ─────────────────────────────────────────────
// Control and readout names are set in capitals. A CSS transform would also turn σ into Σ, β into
// B and n into N, which are different symbols, so only whole ASCII words are raised here. Pairs of
// letters are left alone too unless they are ordinary words, because dz and pA are not.
const __SHORT = new Set(["am", "an", "as", "at", "by", "in", "is", "it", "no", "of", "on", "or", "to", "up", "vs"]);
const __caps = (s) => (typeof s === "string" ? s.replace(/(^|[^\p{L}\p{N}_'])([a-z][a-z']+)(?![\p{L}\p{N}_])/gu, (_, a, w) => a + (w.length > 2 || __SHORT.has(w) ? w.toUpperCase() : w)) : s);
const __asIs = { textTransform: "none" };

// Small images side by side, grown to fill the figure. panes: [{label, ref, w, h, k, min, on}]
// where w x h are image pixels and k is how many canvas pixels each one gets, so that text and
// lines drawn on top stay sharp. stretch: [cw, ch] gives the canvas its own size when its shape differs.
function PixelPanes({ panes }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 14, width: "100%", justifyContent: "center", alignItems: "flex-start" }}>
      {panes.map((p, i) => (
        <div key={i} style={{ flex: `${p.w / p.h} 1 ${p.min || 220}px`, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          <span className="t-mono-s" style={{ color: "var(--muted)", fontSize: 10 }}>{p.label}</span>
          <canvas ref={p.ref} width={p.stretch ? p.stretch[0] : p.w * (p.k || 1)} height={p.stretch ? p.stretch[1] : p.h * (p.k || 1)} data-dm-stretch={p.stretch ? "" : undefined} {...(p.on || {})}
            style={{ width: "100%", height: "auto", aspectRatio: `${p.w} / ${p.h}`, imageRendering: (p.k || 1) > 2 ? "auto" : "pixelated", borderRadius: 4, border: "1px solid var(--border)", touchAction: p.on ? "none" : undefined, cursor: p.on ? "crosshair" : undefined }} />
        </div>
      ))}
    </div>
  );
}

// Paint a w x h image at k canvas pixels per image pixel. f(i) gives a gray value or [r, g, b], 0..255.
// Leaves the context scaled by k, so overlays can be drawn in image coordinates.
function paintPixels(ctx, w, h, k, f) {
  const off = document.createElement("canvas"); off.width = w; off.height = h;
  const o = off.getContext("2d"), im = o.createImageData(w, h), d = im.data;
  for (let i = 0; i < w * h; i++) { const v = f(i), j = i * 4; if (typeof v === "number") d[j] = d[j + 1] = d[j + 2] = v; else { d[j] = v[0]; d[j + 1] = v[1]; d[j + 2] = v[2]; } d[j + 3] = 255; }
  o.putImageData(im, 0, 0); ctx.setTransform(k, 0, 0, k, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0);
}
// Where in the image a pointer event happened, in image pixels.
function pixelAt(e, w, h) { const r = e.currentTarget.getBoundingClientRect(); return [Math.max(0, Math.min(w - 1, Math.floor((e.clientX - r.left) / r.width * w))), Math.max(0, Math.min(h - 1, Math.floor((e.clientY - r.top) / r.height * h)))]; }
window.PixelPanes = PixelPanes; window.paintPixels = paintPixels; window.pixelAt = pixelAt;

function StatReadout({ label, value, accent = "var(--blue-lt)" }) {
  return (
    // data-dm-stat is how DemoLayout's live region finds these. The label and value
    // are two separate spans on screen, which reads as two loose strings to a screen
    // reader, so the pair is also carried on the container as one string.
    <div data-dm-stat={`${label}: ${value}`} style={{
      padding: "12px 14px", border: "1px solid var(--border)", borderRadius: "var(--r-md)",
      background: "rgba(13,24,52,0.4)", display: "flex", flexDirection: "column", gap: 4,
    }}>
      <span className="t-mono-s" style={{ color: "var(--muted)", fontSize: 10, ...__asIs }}>{__caps(label)}</span>
      <span style={{ fontFamily: "var(--f-display)", fontWeight: 700, fontSize: 22, color: accent, letterSpacing: "-0.01em", lineHeight: 1 }}>{value}</span>
    </div>
  );
}

// ─── Legend ───────────────────────────────────────────────────
function Legend({ items }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
      {items.map(it => (
        <span key={it.label} style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
          <span style={{ width: 12, height: 12, borderRadius: 3, background: it.color, border: it.border || "none" }} />
          <span className="t-mono-s" style={{ color: "var(--muted)", fontSize: 10, ...__asIs }}>{__caps(it.label)}</span>
        </span>
      ))}
    </div>
  );
}

// ─── Text field ───────────────────────────────────────────────
function TextField({ label, value, onChange, placeholder, rows = 2, tone = "blue" }) {
  const accent = tone === "violet" ? "var(--violet-lt)" : "var(--blue-lt)";
  useControl({ kind: "text", label: __textOf(label), value, set: onChange });
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {label && <span className="t-mono-s" style={{ color: "var(--muted)", ...__asIs }}>{__caps(label)}</span>}
      <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={rows}
        className="t-body"
        style={{
          resize: "vertical", width: "100%", boxSizing: "border-box",
          padding: "10px 12px", borderRadius: "var(--r-md)", border: "1px solid var(--border)",
          background: "rgba(5,8,22,0.6)", color: "var(--white)", fontSize: 14,
          fontFamily: "var(--f-body)", outline: "none", lineHeight: 1.4,
        }}
        onFocus={e => { e.target.style.borderColor = accent; }}
        onBlur={e => { e.target.style.borderColor = "var(--border)"; }} />
    </label>
  );
}

// ─── Control group wrapper ────────────────────────────────────
function ControlGroup({ children }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>{children}</div>;
}

Object.assign(window, {
  Slider, SegmentedControl, Toggle, DemoButton, StatReadout, Legend, ControlGroup, TextField,
});

// A small controller for games that learn by evolution (neuroevolution, self-driving): I inputs, H tanh
// units, one output, all weights in one flat array.
//   net.make()                 almost blank weights     net.run(w, x) → the output, before any squashing
//   net.next(ranked, n, rate)  the next generation from weights ranked best first: the best two stay as they are
//   net.draw(ctx, box, w, x, names, out)   the network with its live signals
window.evoNet = function evoNet(I, H, { start = 0.05, change = 0.3, parents = 0.2 } = {}) {
  const n = (I + 2) * H + 1, gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  const run = (w, x, h = []) => {
    let k = 0, o = 0;
    for (let j = 0; j < H; j++) { let s = w[k++]; for (let i = 0; i < I; i++) s += w[k++] * x[i]; h[j] = Math.tanh(s); }
    for (let j = 0; j < H; j++) o += w[k++] * h[j];
    return o + w[k];
  };
  const make = () => Float64Array.from({ length: n }, () => start * gauss());
  const next = (ranked, count, rate) => {
    const top = Math.max(2, Math.round(ranked.length * parents)), pick = () => ranked[(Math.random() * top) | 0], out = [ranked[0], ranked[1]];
    while (out.length < count) { const a = pick(), b = pick(); out.push(a.map((v, i) => (Math.random() < 0.5 ? v : b[i]) + (Math.random() < rate ? change * gauss() : 0))); }
    return out;
  };
  function draw(ctx, [x0, y0, x1, y1], w, x, names, out) {
    const h = [], o = Math.tanh(run(w, x, h)), at = (m, i) => y0 + (y1 - y0) * (i + 0.5) / m, xi = x0 + 72, xo = x1 - 66, xh = (xi + xo) / 2;
    const edge = (ax, ay, bx, by, v) => { ctx.strokeStyle = v > 0 ? "#60a5fa" : "#fb7185"; ctx.globalAlpha = Math.min(0.9, 0.08 + 0.5 * Math.abs(v)); ctx.lineWidth = Math.min(3, 0.5 + Math.abs(v)); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.globalAlpha = 1; };
    for (let j = 0; j < H; j++) { for (let i = 0; i < I; i++) edge(xi, at(I, i), xh, at(H, j), w[j * (I + 1) + 1 + i]); edge(xh, at(H, j), xo, at(1, 0), w[(I + 1) * H + j]); }
    const dot = (px, py, v) => { ctx.fillStyle = "#0b1226"; ctx.beginPath(); ctx.arc(px, py, 5.5, 0, 7); ctx.fill(); ctx.fillStyle = v > 0 ? "#60a5fa" : "#fb7185"; ctx.globalAlpha = 0.15 + 0.85 * Math.min(1, Math.abs(v)); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = "rgba(226,232,240,0.6)"; ctx.lineWidth = 1; ctx.stroke(); };
    ctx.font = "10px JetBrains Mono, monospace"; ctx.fillStyle = "#94a3b8"; ctx.textAlign = "right"; names.forEach((t, i) => ctx.fillText(t, xi - 10, at(I, i) + 3.5)); ctx.textAlign = "left"; ctx.fillStyle = "#e2e8f0"; ctx.fillText(out(o), xo + 10, at(1, 0) + 3.5);
    for (let i = 0; i < I; i++) dot(xi, at(I, i), x[i]); h.forEach((v, j) => dot(xh, at(H, j), v)); dot(xo, at(1, 0), o);
  }
  return { make, run, next, draw };
};

// ─── A small neural network ───────────────────────────────────
// For demos that train a real network in the page. Hidden layers use tanh (or leaky ReLU),
// the last layer is linear.
//   const net = window.tinyNet([2, 16, 1], rand);
//   const out = net.run(x);            one input, returns the output
//   const dIn = net.back(dOut);        adds the gradients of the last run, returns d loss / d input
//   net.step(0.01, n);                 one Adam step with the gradients divided by n
window.tinyNet = function tinyNet(sizes, rand = Math.random, { leaky = false, scale = 1 } = {}) {
  const g = () => { let u = 0; while (!u) u = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand()); }, z = (n) => new Float64Array(n);
  const L = sizes.slice(1).map((n, l) => { const m = sizes[l]; return { n, m, w: z(n * m).map(() => g() * scale * Math.sqrt((leaky ? 2 : 1) / m)), b: z(n), gw: z(n * m), gb: z(n), mw: z(n * m), vw: z(n * m), mb: z(n), vb: z(n) }; });
  let acts = [], t = 0; const last = L.length - 1;
  return {
    layers: L,
    run(x) { acts = [x]; L.forEach((l, k) => { const a = acts[k], o = z(l.n); for (let i = 0; i < l.n; i++) { let s = l.b[i]; for (let j = 0; j < l.m; j++) s += l.w[i * l.m + j] * a[j]; o[i] = k === last ? s : leaky ? (s > 0 ? s : 0.1 * s) : Math.tanh(s); } acts.push(o); }); return acts[acts.length - 1]; },
    back(d) { for (let k = last; k >= 0; k--) { const l = L[k], a = acts[k], o = acts[k + 1], e = z(l.m); for (let i = 0; i < l.n; i++) { const q = d[i] * (k === last ? 1 : leaky ? (o[i] > 0 ? 1 : 0.1) : 1 - o[i] * o[i]); l.gb[i] += q; for (let j = 0; j < l.m; j++) { l.gw[i * l.m + j] += q * a[j]; e[j] += q * l.w[i * l.m + j]; } } d = e; } return d; },
    step(lr, n = 1, b1 = 0.9, b2 = 0.999) { t++; const c1 = 1 - b1 ** t, c2 = 1 - b2 ** t, up = (p, gr, m, v) => { for (let i = 0; i < p.length; i++) { const q = gr[i] / n; m[i] = b1 * m[i] + (1 - b1) * q; v[i] = b2 * v[i] + (1 - b2) * q * q; p[i] -= lr * m[i] / c1 / (Math.sqrt(v[i] / c2) + 1e-8); gr[i] = 0; } }; for (const l of L) { up(l.w, l.gw, l.mw, l.vw); up(l.b, l.gb, l.mb, l.vb); } },
    clear() { for (const l of L) { l.gw.fill(0); l.gb.fill(0); } },
  };
};

// ─── Word search ──────────────────────────────────────────────
// TF-IDF with cosine similarity, small and exact. For the retrieval demos.
//   const search = window.wordSearch(["first text", "second text"]);
//   const scores = search("a question");        one number from 0 to 1 per text
//   search.words("a question")                  the words that count, as a Set
const STOP_WORDS = new Set("a an and are as at be by do does for from how i if in into is it its my no not of on or so that the their them they this to was we what when why will with you your can".split(" "));
const stemWord = (w) => { w = w.toLowerCase().replace(/[^a-z0-9]/g, ""); return w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w; };
window.wordSearch = function wordSearch(texts) {
  const count = (t) => { const m = new Map(); for (const w of t.split(/\s+/)) { const s = stemWord(w); if (s.length > 1 && !STOP_WORDS.has(s) && !STOP_WORDS.has(w.toLowerCase().replace(/[^a-z]/g, ""))) m.set(s, (m.get(s) || 0) + 1); } return m; };
  const T = texts.map(count), df = new Map(); T.forEach((m) => m.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1)));
  const idf = (t) => Math.log(1 + texts.length / (df.get(t) || 1)), size = (m) => Math.sqrt([...m].reduce((s, [t, c]) => s + (c * idf(t)) ** 2, 0)) || 1, N = T.map(size);
  const search = (q) => { const m = count(q), n = size(m); return T.map((d, i) => [...m].reduce((s, [t, c]) => s + (d.has(t) ? c * d.get(t) * idf(t) ** 2 : 0), 0) / n / N[i]); };
  search.words = (t) => new Set(count(t).keys()); search.stem = stemWord; return search;
};
window.rankOf = (scores) => scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b);

// ─── Sound ────────────────────────────────────────────────────
//   const P = window.powerSpectrum(x, size)     strength of the frequencies k * rate / size, for k < size / 2.
//                                               size is a power of two; a shorter x is filled up with zeros
//   window.playSound(x, rate)                   plays the samples once. Call it only from a click
window.powerSpectrum = function powerSpectrum(x, size = x.length) {
  const n = size, re = new Float64Array(n), im = new Float64Array(n); re.set(x.length > n ? x.slice(0, n) : x);
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
  for (let s = 2; s <= n; s <<= 1) for (let k = 0; k < s / 2; k++) { const c = Math.cos(-2 * Math.PI * k / s), d = Math.sin(-2 * Math.PI * k / s); for (let i = k; i < n; i += s) { const j = i + s / 2, u = re[j] * c - im[j] * d, v = re[j] * d + im[j] * c; re[j] = re[i] - u; im[j] = im[i] - v; re[i] += u; im[i] += v; } }
  return Array.from({ length: n / 2 }, (_, i) => re[i] * re[i] + im[i] * im[i]);
};
let audio = null, playing = null;
window.playSound = function playSound(x, rate) {
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
  try {
    audio = audio || new Ctx(); audio.resume(); if (playing) playing.stop();
    const b = audio.createBuffer(1, x.length, rate), d = b.getChannelData(0), fade = Math.min(rate * 0.015, x.length / 2);
    let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v));
    for (let i = 0; i < x.length; i++) d[i] = 0.3 * x[i] / m * Math.min(1, i / fade, (x.length - 1 - i) / fade);
    playing = audio.createBufferSource(); playing.buffer = b; playing.connect(audio.destination); playing.start();
  } catch (e) { console.warn("No sound:", e.message); }
};
