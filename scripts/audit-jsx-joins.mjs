#!/usr/bin/env node
// audit-jsx-joins.mjs - words glued together by JSX whitespace rules, in every .jsx file.
//
// JSX DELETES a newline that sits next to a tag instead of collapsing it to a space, so
//     exactly what an
//     <code>nn.Module</code> is
// renders "exactly what annn.Module is". 54 of these were fixed in demos/ and games/ on
// 2026-09-18, and the check written then (audit-demo-prose.mjs) reads only those two folders,
// so the same defect stayed live in the flagship lessons for three months.
//
// This one does not pattern-match source lines. It compiles each file the way the build does
// and looks at the children React will actually receive: text that ends in a word touching an
// inline element that starts with one. That covers every folder, every inline tag including
// <a>, and nested tags, none of which a line regex can see.
//
//   node scripts/audit-jsx-joins.mjs          report and fail
//   node scripts/audit-jsx-joins.mjs --fix    append {" "} where the source breaks the line there

import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { parseAst } from "rollup/parseAst";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FIX = process.argv.includes("--fix");
const INLINE = new Set(["a", "b", "i", "em", "strong", "code", "span", "kbd", "mark", "small"]);
// <sub> and <sup> are left out: I<sub>x</sub>u is notation and is meant to touch.

// Emphasis inside one word, written on one line on purpose.
const ON_PURPOSE = new Set(["demos/calibration.jsx|under|confident"]);

const files = [];
for (const d of ["", "components", "demos", "games", "lessons"])
  for (const f of readdirSync(join(ROOT, d))) if (f.endsWith(".jsx")) files.push(d ? `${d}/${f}` : f);

const isEl = (n) => n?.type === "CallExpression" && n.callee.type === "MemberExpression" && n.callee.property.name === "createElement";
const tagOf = (n) => (n.arguments[0]?.type === "Literal" ? n.arguments[0].value : null);
const lit = (n) => (n?.type === "Literal" && typeof n.value === "string" ? n.value : null);
// First / last rendered text of a node, or null when it is not knowable statically.
const edge = (n, last) => {
  const s = lit(n);
  if (s !== null) return s;
  if (!isEl(n) || !INLINE.has(tagOf(n))) return null;
  const kids = n.arguments.slice(2);
  return kids.length ? edge(last ? kids.at(-1) : kids[0], last) : null;
};

const rows = [];
for (const rel of files) {
  const src = readFileSync(join(ROOT, rel), "utf8");
  const { code } = transformSync(src, { loader: "jsx", jsxFactory: "React.createElement", jsxFragment: "React.Fragment", charset: "utf8" });
  const hits = [];
  (function walk(n) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (isEl(n)) {
      const kids = n.arguments.slice(2);
      for (let i = 0; i + 1 < kids.length; i++) {
        // One side must be bare text: two adjacent elements are usually a styled row.
        if (lit(kids[i]) === null && lit(kids[i + 1]) === null) continue;
        const a = edge(kids[i], true), b = edge(kids[i + 1], false);
        if (a && b && /[\p{L}\p{N}.,;:!?)%]$/u.test(a) && /^[\p{L}\p{N}(]/u.test(b)) {
          // "nn" + ".Module", "f(" + "x" and "x" + "(1)" are notation, not prose.
          if (/^\(/.test(b) && lit(kids[i]) === null) continue;
          hits.push([a.slice(-16), b.slice(0, 16)]);
        }
      }
    }
    for (const k in n) if (k !== "type" && k !== "start" && k !== "end") walk(n[k]);
  })(parseAst(code).body);
  for (const [a, b] of hits) {
    const key = `${rel}|${a.split(/\s/).at(-1)}|${b.split(/[^\p{L}\p{N}]/u)[0]}`;
    if (!ON_PURPOSE.has(key)) rows.push({ rel, a, b, key });
  }
}

if (FIX && rows.length) {
  let fixed = 0;
  for (const rel of new Set(rows.map((r) => r.rel))) {
    const lines = readFileSync(join(ROOT, rel), "utf8").split("\n");
    for (const r of rows.filter((x) => x.rel === rel)) {
      const tail = r.a.trim().slice(-10), head = r.b.trim().slice(0, 10);
      const strip = (s) => s.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
      const i = lines.findIndex((l, k) => k + 1 < lines.length && !/\{" "\}\s*$/.test(l) && strip(l).trimEnd().endsWith(tail) && strip(lines[k + 1]).trimStart().startsWith(head) && (/>\s*$/.test(l) || /^\s*</.test(lines[k + 1])));
      if (i < 0) { console.log(`  by hand: ${rel}  ...${r.a}|${r.b}...`); continue; }
      lines[i] = lines[i].trimEnd() + '{" "}'; fixed++;
    }
    writeFileSync(join(ROOT, rel), lines.join("\n"));
  }
  console.log(`fixed ${fixed} of ${rows.length}`);
  process.exit(0);
}

for (const r of rows.slice(0, 80)) console.log(`  ${r.rel}  ...${r.a}|${r.b}...`);
if (rows.length > 80) console.log(`  … ${rows.length - 80} more`);
console.log(`jsx joins: ${files.length} files · ${rows.length} glued`);
if (rows.length) { console.log('FAIL - end the line with {" "} (a trailing space is stripped too), or run with --fix'); process.exit(1); }
console.log("OK - no words glued together by a line break next to a tag.");
