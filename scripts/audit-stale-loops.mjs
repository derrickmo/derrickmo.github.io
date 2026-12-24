#!/usr/bin/env node
// audit-stale-loops.mjs - animation loops that ignore a control while they run.
//
// A demo starts its requestAnimationFrame loop inside useEffect(..., [running]). The loop keeps
// the functions from the render that started it, so any React state those functions read directly
// is frozen until the reader stops and starts again. The slider moves, its label changes, the
// canvas does not. Usually silent; sometimes fatal: shrinking the state count on
// /visualize/distributional-rl/ indexed past the end of an array and killed the loop.
// 7 of 83 loops had this on 2026-12-24, most of them under an eslint-disable that hid it.
//
// For every effect that starts a loop: collect the state it reads, through the component's own
// functions and derived values, and fail if the dependency list does not name it. Reading it
// through a ref is fine and is not reported.

import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { parseAst } from "rollup/parseAst";

const ROOT = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), "..");
const kids = (n) => Object.entries(n).filter(([k]) => k !== "type" && k !== "start" && k !== "end")
  .flatMap(([, v]) => (Array.isArray(v) ? v : [v])).filter((v) => v && typeof v === "object" && v.type);
// Names a node refers to. `a.b` refers to a; `{ k: v }` refers to v.
const idents = (n, out = new Set()) => {
  if (!n) return out;
  if (n.type === "Identifier") out.add(n.name);
  else if (n.type === "MemberExpression") { idents(n.object, out); if (n.computed) idents(n.property, out); }
  else if (n.type === "Property") { if (n.computed) idents(n.key, out); idents(n.value, out); }
  else kids(n).forEach((k) => idents(k, out));
  return out;
};
const isHook = (n, h) => n?.type === "CallExpression" && n.callee.type === "Identifier" && n.callee.name.replace(/^_/, "") === h;

let loops = 0;
const rows = [];
for (const dir of ["demos", "games"]) for (const f of readdirSync(join(ROOT, dir)).filter((x) => x.endsWith(".jsx"))) {
  const { code } = transformSync(readFileSync(join(ROOT, dir, f), "utf8"), { loader: "jsx", jsxFactory: "React.createElement", charset: "utf8" });
  for (const fn of parseAst(code).body.filter((n) => n.type === "FunctionDeclaration")) {
    const state = new Set(), uses = new Map(), effects = [];
    for (const st of fn.body.body) {
      if (st.type === "FunctionDeclaration") uses.set(st.id.name, st.body);
      if (st.type === "VariableDeclaration") for (const v of st.declarations) {
        if (isHook(v.init, "useState")) { if (v.id.type === "ArrayPattern" && v.id.elements[0]) state.add(v.id.elements[0].name); }
        else if (v.init && !isHook(v.init, "useRef")) for (const name of idents(v.id)) uses.set(name, v.init);
      }
      if (st.type === "ExpressionStatement" && isHook(st.expression, "useEffect")) effects.push(st.expression);
    }
    const reads = (node, seen = new Set(), out = new Set()) => {
      for (const i of idents(node)) {
        if (state.has(i)) out.add(i);
        else if (uses.has(i) && !seen.has(i)) { seen.add(i); reads(uses.get(i), seen, out); }
      }
      return out;
    };
    for (const e of effects) {
      const [cb, deps] = e.arguments;
      if (deps?.type !== "ArrayExpression" || !/requestAnimationFrame|setInterval/.test(code.slice(cb.start, cb.end))) continue;
      loops++;
      const named = reads(deps);
      const stale = [...reads(cb.body)].filter((x) => !named.has(x));
      if (stale.length) rows.push(`${dir}/${f}  [${deps.elements.map((x) => code.slice(x.start, x.end)).join(", ")}] never sees changes to: ${stale.join(", ")}`);
    }
  }
}
for (const r of rows) console.log("  " + r);
console.log(`stale loops: ${loops} animation loops checked · ${rows.length} stale`);
if (!process.argv[2] && loops < 50) { console.log("FAIL - found almost no loops, so this check no longer matches how demos are written"); process.exit(1); }
if (rows.length) { console.log("FAIL - add the names to the effect's dependency list, or read them through a ref"); process.exit(1); }
console.log("OK - every running demo responds to its controls.");
