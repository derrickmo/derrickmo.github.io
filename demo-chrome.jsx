// demo-chrome.jsx — shared layout for a single Play demo page.
// Provides DemoLayout: header + (stage | controls) + explainer, wrapped in the
// site nav/footer. Loaded after chrome.jsx + controls.jsx, before the demo app.

const { useRef: __useRef, useEffect: __useEffect } = React;
const {
  HudBrackets, GridOverlay, GlowBlob,
  Section, Container, TopNav, Footer, MonoLabel, useIsMobile,
  Connections,
} = window;

// Resolve concept ids for the current page from its slug + registry tags.
// Tries demos first, then games — the slug + the back-link tell us which.
function __resolveAutoConcepts(slug, backHref) {
  const TAGS = window.CONCEPT_TAGS;
  if (!TAGS || !slug) return [];
  const isGame = !!(backHref && /\/play\/?$/.test(backHref));
  const fromKind = (k) => (TAGS[k] && TAGS[k][slug]) || [];
  // Prefer the "right" registry, fall back to the other in case the back-link
  // is set unusually.
  return isGame ? (fromKind("games").length ? fromKind("games") : fromKind("demos"))
                : (fromKind("demos").length ? fromKind("demos") : fromKind("games"));
}

const _BASE = window.__DM_BASE || "../../";
const { useState: _useState, useEffect: _useEffect } = React;

// "Part of these learning paths" callout. paths.js isn't loaded on demo pages by
// default, so load it on demand, then render the paths that include this item.
function PathsCallout({ kind, refId, accent }) {
  const [, setTick] = _useState(0);
  _useEffect(() => {
    if (window.LEARNING_PATHS || !refId) return;
    // import(), not a <script src="paths.js">: see the same note in concept-app.jsx.
    let live = true;
    import("./paths.js").then(() => live && setTick(t => t + 1)).catch(() => {});
    return () => { live = false; };
  }, [refId]);
  const list = (window.DM_PATHS_FOR && refId) ? window.DM_PATHS_FOR(kind, refId) : [];
  if (!list.length) return null;
  const BASE = window.__DM_BASE || "../../";
  return (
    <div style={{ marginTop: 28, paddingTop: 24, borderTop: "1px solid var(--border)" }}>
      <MonoLabel color={accent}>// PART OF THESE LEARNING PATHS</MonoLabel>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
        {list.map(p => {
          const a = p.accent === "violet" ? "var(--violet-lt)" : "var(--blue-lt)";
          const bg = p.accent === "violet" ? "rgba(168,85,247,0.08)" : "rgba(96,165,250,0.08)";
          return (
            <a key={p.id} href={BASE + "paths/" + p.id + "/"} className="t-mono-s"
              style={{ textDecoration: "none", color: a, border: `1px solid ${a}`, background: bg, borderRadius: 999, padding: "6px 13px" }}>
              {p.title} →
            </a>
          );
        })}
      </div>
    </div>
  );
}

// A11Y-0001 -- give every demo canvas an accessible name.
//
// 179 demos and 12 games render their whole output to <canvas>, which exposes
// nothing to a screen reader: the page reads as a heading, some prose, a set of
// controls, and then silence where the algorithm is.
//
// Done here rather than in 191 demo files because the copy already exists in
// play-demos.js / play-games.js -- the same registry the hub card and the topic
// chip read from -- so the label cannot drift from what the demo says it is.
// A demo that wants a better name can set aria-label on its own canvas; this
// only fills in where one is missing.
function __labelCanvases(root, title) {
  if (!root) return;
  const slug = window.__DM_DEMO_SLUG;
  const entry = slug
    ? (((window.PLAY_DEMOS || {}).demos || []).find((d) => d.slug === slug) ||
       ((window.PLAY_GAMES || {}).games || []).find((g) => g.slug === slug))
    : null;
  const blurb = entry && entry.blurb ? entry.blurb : "";
  const name = entry && entry.title ? entry.title : title;
  const label = blurb ? `${name}: ${blurb}` : `${name} - interactive visualization`;
  const canvases = root.querySelectorAll("canvas");
  canvases.forEach((cv, i) => {
    if (cv.getAttribute("aria-label")) return;
    cv.setAttribute("role", "img");
    // Multiple canvases on one stage are panels of one figure; number them so
    // they are distinguishable rather than repeating the same name.
    cv.setAttribute("aria-label", canvases.length > 1 ? `${label} (view ${i + 1} of ${canvases.length})` : label);
  });
}

// A11Y-0003 -- make the click-driven canvases usable from the keyboard.
//
// 18 of the 191 demos take input on the canvas itself; the other 173 are display
// only and are already driven entirely by the controls column, which is real DOM
// and was always keyboard-reachable. For those 18 the click IS the interaction --
// placing a point, dropping a centroid, drawing a wall -- so without this they are
// unusable without a mouse.
//
// The trick that keeps this central: every one of them reads e.clientX/e.clientY off
// the event and subtracts getBoundingClientRect(). So Enter dispatches a real
// PointerEvent at the virtual cursor and the demo's OWN handler runs, unmodified.
// No demo needs to learn about keyboard input, and the two paths cannot drift.
//
// Interactivity is read off the stage's React element tree rather than a list kept
// here, so a demo that gains or loses a pointer handler is classified correctly
// without anyone remembering to update this file.
function __canvasPointerFlags(node, out) {
  if (Array.isArray(node)) { node.forEach((n) => __canvasPointerFlags(n, out)); return out; }
  if (!node || typeof node !== "object" || !node.props) return out;
  if (node.type === "canvas") {
    // onPointerMove counts: two demos (attention, activations) reveal their whole
    // result on HOVER, which is just as unreachable from a keyboard as a click.
    // data-dm-canvas-input is the opt-in for a canvas that binds through
    // addEventListener instead of a prop, where there is nothing here to inspect.
    out.push(Object.keys(node.props).some((k) => /^on(PointerDown|PointerMove|MouseDown|Click)$/.test(k))
      || !!node.props["data-dm-canvas-input"]);
  }
  __canvasPointerFlags(node.props.children, out);
  return out;
}

const __KEY_HINT = "Focus this figure and use the arrow keys to move the cursor, "
  + "Enter or Space to act at it, Home to recentre. Hold Shift to move faster.";

function __wireCanvasKeys(root, stage) {
  if (!root) return;
  const flags = __canvasPointerFlags(stage, []);
  const canvases = root.querySelectorAll("canvas");
  canvases.forEach((cv, i) => {
    if (!flags[i] || cv.dataset.dmKeys) return;
    cv.dataset.dmKeys = "1";
    // role=application asks a screen reader to pass keystrokes through instead of
    // capturing them for its own navigation, which is what this needs.
    cv.setAttribute("role", "application");
    cv.setAttribute("tabindex", "0");
    cv.setAttribute("aria-label", `${cv.getAttribute("aria-label") || ""} ${__KEY_HINT}`.trim());

    // The cursor is a plain element over the canvas, not something painted into it.
    // Demos repaint constantly and would erase anything drawn, and this way no demo
    // has to change its draw function.
    const dot = document.createElement("div");
    dot.setAttribute("aria-hidden", "true");
    dot.style.cssText = "position:absolute;width:15px;height:15px;margin:-8px 0 0 -8px;"
      + "border:2px solid var(--blue-lt);border-radius:50%;pointer-events:none;display:none;"
      + "box-shadow:0 0 0 1px rgba(2,6,23,0.9),0 0 10px rgba(96,165,250,0.7);z-index:3;";
    root.appendChild(dot);

    let x = 0.5, y = 0.5;
    const place = () => {
      const r = cv.getBoundingClientRect(), rr = root.getBoundingClientRect();
      dot.style.left = (r.left - rr.left + x * r.width) + "px";
      dot.style.top = (r.top - rr.top + y * r.height) + "px";
    };
    // Hover demos read pointermove; click demos either ignore it or gate their
    // drag logic on a button being held, which is why this sends buttons: 0.
    const hover = () => {
      const r = cv.getBoundingClientRect();
      cv.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, cancelable: true,
        clientX: r.left + x * r.width, clientY: r.top + y * r.height,
        pointerType: "mouse", isPrimary: true, buttons: 0 }));
    };
    const commit = () => {
      const r = cv.getBoundingClientRect();
      const opts = { bubbles: true, cancelable: true, clientX: r.left + x * r.width,
        clientY: r.top + y * r.height, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1 };
      cv.dispatchEvent(new PointerEvent("pointerdown", opts));
      cv.dispatchEvent(new MouseEvent("mousedown", opts));
      cv.dispatchEvent(new PointerEvent("pointerup", { ...opts, buttons: 0 }));
      cv.dispatchEvent(new MouseEvent("click", { ...opts, buttons: 0 }));
    };
    cv.addEventListener("focus", () => { dot.style.display = "block"; place(); });
    cv.addEventListener("blur", () => {
      dot.style.display = "none";
      // Hover demos highlight whatever the pointer is over; leaving focus should
      // clear that the same way moving the mouse away does.
      cv.dispatchEvent(new PointerEvent("pointerleave", { bubbles: false, pointerType: "mouse" }));
    });
    cv.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 0.1 : 0.02;
      let handled = true;
      if (e.key === "ArrowLeft") x -= step;
      else if (e.key === "ArrowRight") x += step;
      else if (e.key === "ArrowUp") y -= step;
      else if (e.key === "ArrowDown") y += step;
      else if (e.key === "Home") { x = 0.5; y = 0.5; }
      else if (e.key === "Enter" || e.key === " ") commit();
      else handled = false;
      if (!handled) return;
      x = Math.min(1, Math.max(0, x)); y = Math.min(1, Math.max(0, y));
      place(); hover();
      // Arrows would scroll the page and Space would page down, both of which
      // would move the reader away from the figure they are operating.
      e.preventDefault();
    });
    window.addEventListener("resize", () => { if (dot.style.display === "block") place(); });
  });
}

// On a phone a 540px figure is shown at about 60%, which puts a 10px axis label at 6px.
// The enlarge button shows it at its full size inside a stage that scrolls sideways. The
// choice is remembered, so a reader who needs it is not asked again on every demo.
function __useFigureZoom(stageRef) {
  const KEY = "dm-figure-zoom";
  const [zoom, setZoom] = _useState(() => { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } });
  const [small, setSmall] = _useState(false);
  _useEffect(() => {
    // After a timeout because this effect runs before the demo's own mount effect, which
    // is what gives the canvas its size.
    const measure = () => {
      const root = stageRef.current; if (!root) return;
      setSmall([...root.querySelectorAll("canvas")].some((cv) => {
        const w = parseFloat(cv.style.getPropertyValue("--dm-w"));
        return w && w > (root.clientWidth - 32) * 1.12;
      }));
    };
    const id = setTimeout(measure, 0);
    window.addEventListener("resize", measure);
    return () => { clearTimeout(id); window.removeEventListener("resize", measure); };
  }, []);
  const toggle = () => setZoom((z) => { try { localStorage.setItem(KEY, z ? "0" : "1"); } catch (e) {} return !z; });
  return { small, zoomed: small && zoom, toggle };
}
const __ZOOM_CSS = "[data-dm-stage][data-dm-zoomed] canvas{width:var(--dm-w)!important;max-width:none!important;"
  + "touch-action:pan-x pan-y!important}[data-dm-stage][data-dm-zoomed]>*{flex:0 0 auto}";

function DemoLayout({ topic, title, subtitle, stage, controls, explainer, concepts, relatedConcepts, lessonHref, repoHref, tone = "blue", backHref, backLabel = "VISUALIZE" }) {
  const accent = tone === "violet" ? "var(--violet-lt)" : "var(--blue-lt)";
  const mobile = useIsMobile();
  const _backHref = backHref || `${_BASE}visualize/`;
  // Auto-derive concept ids from the page slug if the caller didn't pass any.
  // Demos set window.__DM_DEMO_SLUG so the side-table can find their entry.
  const _slug = typeof window !== "undefined" ? window.__DM_DEMO_SLUG : null;
  const _conceptIds = (relatedConcepts && relatedConcepts.length)
    ? relatedConcepts
    : __resolveAutoConcepts(_slug, _backHref);
  // The topic chip is DERIVED from play-demos.js, which is what the /visualize/ hub
  // card shows, so the two can never disagree. It used to be hand-passed per demo,
  // which drifted into 55 variants contradicting the registry on 48 of 179 demos
  // (CQ-0001). Games keep passing it explicitly — their labels are algorithm names
  // ("GAME · MINIMAX + ALPHA-BETA") that no registry field carries — so an explicit
  // prop still wins for anything the demo registry doesn't know about.
  const _registryTopic = (() => {
    if (!_slug || typeof window === "undefined") return null;
    const d = ((window.PLAY_DEMOS || {}).demos || []).find((x) => x.slug === _slug);
    return d && d.topic ? d.topic : null;
  })();
  const _topic = _registryTopic || topic;
  // Same idea for "READ THE LESSON": every demo used to hand-pass the /learn/ HUB, so
  // the link dropped the reader at a 25-module index to find the lesson themselves.
  // play-demos.js carries a `lesson` path per demo; prefer it and fall back to whatever
  // was passed (the hub) for demos that have no single owning lesson yet (CQ-0003).
  const _registryLesson = (() => {
    if (!_slug || typeof window === "undefined") return null;
    const d = ((window.PLAY_DEMOS || {}).demos || []).find((x) => x.slug === _slug);
    return d && d.lesson ? `${_BASE}${d.lesson}` : null;
  })();
  const _lessonHref = _registryLesson || lessonHref;
  // No dep array: a few demos swap their canvas when a control changes shape,
  // and the labeller skips anything already named, so re-running is cheap.
  const _stageRef = __useRef(null);
  __useEffect(() => { __labelCanvases(_stageRef.current, title); });
  __useEffect(() => { __wireCanvasKeys(_stageRef.current, stage); });
  const _fig = __useFigureZoom(_stageRef);

  // A11Y-0001 part 2 -- narrate the demo's live state.
  //
  // Naming the canvas says what the demo IS; this says what it is DOING, which is
  // the half that makes a running algorithm followable without seeing it. The
  // values already exist as text in the controls column (190 of 191 demos use
  // StatReadout), so this reads the rendered DOM instead of asking every demo to
  // hand-write a status line -- and a demo that adds a readout is covered for free.
  //
  // Two deliberate limits. It announces only when the text CHANGED, and at most
  // once every 2s: a 60 fps live region floods a screen reader and is worse than
  // silence. And it writes through a ref rather than React state, so polling a
  // running simulation never re-renders the demo underneath it.
  const _liveRef = __useRef(null);
  const _statsRef = __useRef(null);
  __useEffect(() => {
    let last = "";
    const id = setInterval(() => {
      const host = _statsRef.current, out = _liveRef.current;
      if (!host || !out) return;
      const txt = Array.from(host.querySelectorAll("[data-dm-stat]"))
        .map((el) => el.getAttribute("data-dm-stat")).join(", ");
      if (txt && txt !== last) { last = txt; out.textContent = txt; }
    }, 2000);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      <TopNav />
      <main id="main" tabIndex={-1}>
      <Section id="top" padded={false} style={{ paddingTop: 132, paddingBottom: 48, position: "relative", overflow: "hidden" }}>
        <GridOverlay mode="dark" spacing={80} opacity={0.35} />
        <GlowBlob color={tone} size={460} x={"80%"} y={"-10%"} opacity={0.18} />
        <HudBrackets mode="dark" inset={28} size={28} />
        <Container>
          {/* breadcrumb */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
            <a href={_backHref} className="t-mono-s" style={{ color: "var(--muted)", textDecoration: "none" }}>← {backLabel}</a>
            <span className="t-mono-s" style={{ color: "var(--dim)" }}>/</span>
            <MonoLabel color={accent}>{_topic}</MonoLabel>
          </div>

          <h1 style={{
            fontFamily: "var(--f-display)", fontWeight: 700,
            fontSize: "clamp(36px, 4.5vw, 60px)", letterSpacing: "-0.025em",
            lineHeight: 1.0, margin: 0, color: "var(--white)",
          }}>{title}</h1>
          {subtitle && (
            <div className="t-body" style={{ color: "var(--muted)", maxWidth: 680, fontSize: 17, lineHeight: 1.55, marginTop: 14 }}>
              {subtitle}
            </div>
          )}

          {/* stage | controls */}
          <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "minmax(0, 1fr) 300px", gap: 24, marginTop: 36, alignItems: "start" }}>
            <div style={{ minWidth: 0 }}>
              <style>{__ZOOM_CSS}</style>
              {_fig.small && (
                <button type="button" data-dm-help="" onClick={_fig.toggle} aria-pressed={_fig.zoomed} className="t-mono-s" style={{
                  display: "block", marginLeft: "auto", marginBottom: 8, padding: "9px 14px", borderRadius: 4, cursor: "pointer",
                  border: "1px solid var(--border)", background: "rgba(13,24,52,0.4)", color: accent,
                }}>{_fig.zoomed ? "FIT TO SCREEN" : "ENLARGE FIGURE"}</button>
              )}
              <div ref={_stageRef} data-dm-stage="" data-dm-zoomed={_fig.zoomed ? "" : undefined} role="group" aria-label={`${title}, interactive visualization`} style={{
                position: "relative", overflowX: _fig.zoomed ? "auto" : "hidden", overflowY: "hidden",
                border: "1px solid var(--border)", borderRadius: 8,
                background: "rgba(5, 8, 22, 0.6)", padding: 16, colorScheme: "dark",
                display: "flex", alignItems: "center", justifyContent: _fig.zoomed ? "flex-start" : "center", minHeight: 360,
              }}>
                <HudBrackets mode="dark" inset={8} size={18} />
                {stage}
              </div>
            </div>
            <div ref={_statsRef} style={{
              border: "1px solid var(--border)", borderRadius: 8,
              background: "rgba(13, 24, 52, 0.4)", padding: "20px 18px", colorScheme: "dark",
            }}>
              {controls}
              <div ref={_liveRef} className="sr-only" role="status" aria-live="polite" aria-atomic="true" />
            </div>
          </div>
        </Container>
      </Section>

      {explainer && (
        <Section style={{ paddingTop: 8, paddingBottom: 48 }}>
          <GridOverlay mode="dark" spacing={80} opacity={0.2} />
          <Container style={{ maxWidth: 860 }}>
            <MonoLabel color={accent}>// WHAT'S HAPPENING</MonoLabel>
            <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 14 }}>
              {explainer}
            </div>
            {concepts && (
              <div style={{ marginTop: 30, paddingTop: 26, borderTop: "1px solid var(--border)" }}>
                <MonoLabel color={accent}>// CORE CONCEPTS · WHERE THIS SHOWS UP IN ML/DL</MonoLabel>
                <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 14 }}>
                  {concepts}
                </div>
              </div>
            )}
            {_conceptIds && _conceptIds.length > 0 && Connections && (
              <Connections ids={_conceptIds} />
            )}
            {_registryLesson && <__TestYourself href={_registryLesson.slice(_BASE.length)} accent={accent} />}
            {_slug && <PathsCallout kind="demo" refId={_slug} accent={accent} />}
            {(_lessonHref || repoHref) && (
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 24 }}>
                {_lessonHref && (
                  <a href={_lessonHref} className="t-mono-s" style={{
                    padding: "12px 20px", border: `1px solid ${accent}`, borderRadius: 4,
                    color: "var(--white)", textDecoration: "none", background: "rgba(59,130,246,0.10)",
                  }}>READ THE LESSON →</a>
                )}
                {repoHref && (
                  <a href={repoHref} target="_blank" rel="noopener" className="t-mono-s" style={{
                    padding: "12px 20px", border: "1px solid var(--border)", borderRadius: 4,
                    color: "var(--muted)", textDecoration: "none",
                  }}>SOURCE ON GITHUB →</a>
                )}
              </div>
            )}
          </Container>
        </Section>
      )}

      </main>
      <Footer />
    </>
  );
}

// ─── Test yourself ────────────────────────────────────────────
// Three interview questions from the lesson this demo belongs to, answers hidden. Watching an
// algorithm run and being able to explain it are different skills, and the second is the one
// an interview checks.
//
// Nothing loads until the block is near the screen, and then only the small index that says
// whether this lesson has questions (about half the demos link to one that does). The module's
// question file, a few hundred KB, waits for the button. If a file does not load, the block
// stays away or says so: it must never take the demo down with it.
function __TestYourself({ href, accent }) {
  const box = __useRef(null);
  const [lesson, setLesson] = _useState(null);
  const [qs, setQs] = _useState(null);       // null: not asked for yet
  const [from, setFrom] = _useState(0);
  const [open, setOpen] = _useState({});
  const [state, setState] = _useState("");
  __useEffect(() => {
    if (!box.current || typeof IntersectionObserver === "undefined") return;
    let alive = true;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      fetch(`${_BASE}interview-manifest.json`).then((r) => (r.ok ? r.json() : null))
        .then((m) => { const l = m && m.lessons.find((x) => x.href === href); if (alive && l && l.questions) setLesson(l); })
        .catch(() => {});
    }, { rootMargin: "400px" });
    io.observe(box.current);
    return () => { alive = false; io.disconnect(); };
  }, [href]);
  const load = () => {
    setState("LOADING");
    fetch(`${_BASE}interview/${lesson.module}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((j) => {
        // Two short ones, then one that needs a paragraph; the long derivations stay on the lesson.
        const mine = j.questions.filter((q) => q.lesson === lesson.lesson);
        const quick = mine.filter((q) => q.tier === "quick"), std = mine.filter((q) => q.tier === "standard");
        const out = [];
        while (quick.length || std.length) out.push(...quick.splice(0, 2), ...std.splice(0, 1));
        setQs(out); setState("");
      })
      .catch(() => setState("COULD NOT LOAD THE QUESTIONS. TRY AGAIN."));
  };
  const btn = { padding: "12px 20px", border: `1px solid ${accent}`, borderRadius: 4, color: "var(--white)", background: "rgba(59,130,246,0.10)", cursor: "pointer" };
  return (
    <div ref={box}>
      {lesson && (
        <div style={{ marginTop: 30, paddingTop: 26, borderTop: "1px solid var(--border)" }}>
          <MonoLabel color={accent}>// TEST YOURSELF</MonoLabel>
          <p className="t-body" style={{ color: "var(--muted)", fontSize: 15, lineHeight: 1.6, margin: "12px 0 16px" }}>
            Interview questions from the lesson{" "}
            <a href={`${_BASE}${lesson.href}#interview`} style={{ color: "var(--blue-lt)" }}>{lesson.title}</a>.
            Say your answer out loud before you open one.
          </p>
          {!qs && <button type="button" className="t-mono-s" onClick={load} disabled={state === "LOADING"} style={btn}>{state === "LOADING" ? "LOADING" : "SHOW 3 QUESTIONS"}</button>}
          {state && state !== "LOADING" && <div role="status" className="t-mono-s" style={{ color: "#fbbf24", marginTop: 12 }}>{state}</div>}
          {qs && qs.slice(from, from + 3).map((q) => (
            <div key={q.id} style={{ borderBottom: "1px solid var(--border)", padding: "14px 0" }}>
              <button type="button" aria-expanded={!!open[q.id]} onClick={() => setOpen((o) => ({ ...o, [q.id]: !o[q.id] }))} className="t-body"
                style={{ display: "flex", gap: 12, alignItems: "baseline", width: "100%", textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--white)", fontSize: 16, lineHeight: 1.55 }}>
                <span aria-hidden="true" className="t-mono-s" style={{ color: accent }}>{open[q.id] ? "–" : "+"}</span>
                <span style={{ minWidth: 0 }}>{q.q}</span>
              </button>
              {open[q.id] && <div className="t-body" style={{ color: "var(--muted)", fontSize: 15, lineHeight: 1.65, whiteSpace: "pre-wrap", padding: "10px 0 0 22px", overflowWrap: "anywhere" }}>{q.a}</div>}
            </div>
          ))}
          {qs && qs.length > 3 && (
            <button type="button" className="t-mono-s" onClick={() => { setOpen({}); setFrom((f) => (f + 3 >= qs.length ? 0 : f + 3)); }} style={{ ...btn, marginTop: 16 }}>
              {from + 3 >= qs.length ? "BACK TO THE FIRST 3" : "NEXT 3"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Mount a demo once its fonts are in. Every demo and game ends with mountDemo(<App />).
//
// Canvas text uses whatever font is loaded at the moment it is drawn and is never repainted
// when a web font arrives. Most demos draw once on mount, so on a first visit their labels
// came out in Times, at different widths from the ones the layout was tuned for. Waiting is
// capped at half a second; past that the monospace fallback in each font string is used.
function mountDemo(app) {
  const root = ReactDOM.createRoot(document.getElementById("root"));
  let done = false;
  const go = () => { if (!done) { done = true; root.render(app); } };
  const faces = ['400 12px "JetBrains Mono"', '700 12px "JetBrains Mono"', '600 20px "Space Grotesk"', '700 20px "Space Grotesk"'];
  if (!document.fonts || !document.fonts.load) return go();
  Promise.all(faces.map((f) => document.fonts.load(f))).then(go, go);
  setTimeout(go, 500);
}

// Small helper for explainer paragraphs
function DemoP({ children }) {
  return <p className="t-body" style={{ color: "var(--white)", opacity: 0.88, fontSize: 16, lineHeight: 1.65, margin: 0 }}>{children}</p>;
}

// Bulleted explainer copy. Same type as DemoP so a list and a paragraph can sit
// next to each other without the text size shifting.
//
// House rule: at most THREE items per level. A list longer than that is a
// paragraph that has not been edited yet, and `audit-demo-prose.mjs` fails on it.
// Nest by putting a <DemoUL> inside a <DemoLI> for the second level.
function DemoUL({ children, nested = false }) {
  return (
    <ul
      className="t-body"
      style={{
        color: "var(--white)", opacity: 0.88, fontSize: 16, lineHeight: 1.65,
        margin: nested ? "6px 0 0" : 0, paddingLeft: nested ? 20 : 20,
        listStyle: "none", display: "flex", flexDirection: "column",
        gap: nested ? 4 : 8,
      }}
    >
      {children}
    </ul>
  );
}

// `marker` overrides the bullet glyph. The nested level uses a lighter dash so
// the two levels are distinguishable without indentation alone carrying it.
function DemoLI({ children, nested = false }) {
  return (
    <li style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
      <span aria-hidden="true" style={{ color: nested ? "var(--dim)" : "var(--blue-lt)", flex: "0 0 auto", fontSize: nested ? 13 : 15, lineHeight: 1.65 }}>
        {nested ? "–" : "▸"}
      </span>
      <span style={{ minWidth: 0 }}>{children}</span>
    </li>
  );
}

Object.assign(window, { mountDemo, DemoLayout, DemoP, DemoUL, DemoLI });
