// Compares single functions of the port with the original's, or with JavaScript itself, on
// thousands of made-up inputs.
//
// Usage: node tools/probe.mjs <original checkout> <probe command...>
// The seed is fixed, so a failure repeats; PROBE_SEED changes it.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { askCodec } from "./probe-codec.mjs";
import { askFormats } from "./probe-formats.mjs";

const [original, ...command] = process.argv.slice(2);
if (original === undefined || command.length === 0) {
  console.error("usage: node tools/probe.mjs <original checkout> <probe command...>");
  process.exit(64);
}
const root = resolve(original);
const library = createRequire(join(root, "core/gate/package.json"));
const semver = library("semver");
const gate = (file) => import(pathToFileURL(join(root, "core/gate/src", file)).href);
const versions = await gate("versions.ts");
const { compareGradleVersions } = await gate("gradle-versions.ts");

// A small generator (mulberry32), so runs repeat.
let state = Number(process.env.PROBE_SEED ?? 1);
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const below = (n) => Math.floor(random() * n);
const pick = (items) => items[below(items.length)];
const some = (max, make, joint = "") => Array.from({ length: 1 + below(max) }, make).join(joint);

const cases = [];
// `view` turns the port's answer into the original's form, where they differ on purpose.
const ask = (name, args, expected, view = (answer) => answer) => {
  let answer;
  try {
    answer = expected();
  } catch {
    answer = { error: true };
  }
  cases.push({ question: [name, ...args], answer: answer === undefined ? null : answer, view });
};
const sign = (n) => (n < 0 ? -1 : n > 0 ? 1 : 0);

// ---- JSON, numbers and text ----
const jsonText = (depth) => {
  const space = () => pick(["", "", " ", "\n", "\t"]);
  const string = () => JSON.stringify(some(4, () => pick(["a", "é", "\"", "\\", "\n", "\u0001", "😀", "/", "\u2028", "1", ""])));
  const kind = depth > 3 ? below(4) : below(6);
  if (kind === 0) return pick(["null", "true", "false"]);
  if (kind === 1) return pick(["0", "-0", "1.50", "1e3", "-2.5E-7", "123456789012345678901234567890", "0.1", "1e400", "5e-324", "1E+2"]);
  if (kind === 2 || kind === 3) return string();
  const items = Array.from({ length: below(5) }, () => jsonText(depth + 1));
  if (kind === 4) return `[${space()}${items.join(`${space()},${space()}`)}${space()}]`;
  return `{${items.map((item) => `${space()}${pick([string, () => `"${below(12)}"`, () => pick(["\"a\"", "\"b\"", "\"01\"", "\"4294967295\""])])()}${space()}:${item}`).join(",")}${space()}}`;
};
for (let i = 0; i < 3000; i++) {
  let text = jsonText(0);
  if (below(4) === 0) {
    const at = below(text.length + 1);
    text = text.slice(0, at) + pick(["", ",", "}", "]", "\"", "0", "\\", "x"]) + text.slice(at + below(2));
  }
  // Half of a surrogate pair is refused on purpose, and an edit can leave one.
  if (!text.isWellFormed()) continue;
  ask("json", [text], () => JSON.stringify(JSON.parse(text)));
  ask("json-pretty", [text], () => JSON.stringify(JSON.parse(text), null, 2));
}
for (let i = 0; i < 3000; i++) {
  const value = pick([() => random(), () => random() * 10 ** below(30), () => random() / 10 ** below(30), () => below(1e9), () => 10 ** below(25)])();
  ask("number", [String(value)], () => String(value));
}
const ascii = () => String.fromCharCode(32 + below(95));
for (let i = 0; i < 4000; i++) {
  const a = some(6, () => pick([ascii, () => pick(["a", "A", "b", "-", "_", "/", "@", "."])])());
  const b = below(3) === 0 ? a.toUpperCase() : some(6, () => pick([ascii, () => pick(["a", "A", "b", "-", "_", "/", "@", "."])])());
  ask("locale", [a, b], () => sign(a.localeCompare(b)));
  const wide = (text) => text + pick(["", "😀", "\ue000", "é"]);
  const [c, d] = [wide(a.slice(0, 1)), wide(b.slice(0, 1))];
  ask("code-units", [c, d], () => (c < d ? -1 : c > d ? 1 : 0));
}
for (const text of [" \ufeffa\u0085 ", "\u00a0\u2003x\u3000", "", " "]) ask("trim", [text], () => text.trim());

// ---- Instants and paths ----
const digits = (count) => String(below(10 ** count)).padStart(count, "0");
const instant = () => {
  const day = `${pick([() => `20${digits(2)}`, () => digits(4), () => `+0${digits(5)}`, () => `-0${digits(5)}`])()}${pick(["", `-${pick(["01", "02", "06", "12", digits(2)])}`, `-${pick(["01", "02", "11", "12"])}-${pick(["01", "28", "29", "30", "31", digits(2)])}`])}`;
  if (below(4) === 0) return day;
  const time = `${pick(["00", "24", "23", digits(2)])}:${pick(["00", "59", digits(2)])}${pick(["", `:${pick(["00", "59", digits(2)])}`, `:00.${digits(1 + below(5))}`])}`;
  return `${day}T${time}${pick(["Z", "Z", "+02:00", "-0330", "+24:00", "+14:59"])}`;
};
for (let i = 0; i < 6000; i++) {
  const text = instant();
  const date = new Date(text);
  ask("moment", [text], () => (Number.isNaN(date.getTime()) ? null : date.toISOString()));
}
const path = () => some(6, () => pick(["/", "/", "a", "b.c", "..", ".", "...", "é"]));
for (let i = 0; i < 4000; i++) {
  const [a, b] = [path(), path()];
  const resolved = (one) => posix.resolve("/base/x", one);
  ask("path", [a, b], () => [posix.join(a, b), posix.normalize(a), posix.dirname(a), posix.basename(a), resolved(a), posix.relative(resolved(a), resolved(b))]);
}

const toml = await import(pathToFileURL(join(root, "node_modules/smol-toml/dist/index.js")).href);
const xml = await import(pathToFileURL(join(root, "core/gate/src/xml.ts")).href);
askFormats({ root, yaml: library("yaml"), toml, xml, ask, pick, below, some });
askCodec({ ask, pick, below, some });

// ---- Regular expressions ----
const atom = (depth) => {
  const simple = () => pick(["a", "b", "c", "-", " ", ".", "\\d", "\\w", "\\s", "\\S", "\\W", "[ab]", "[^a]", "[a-c]", "[\\d-]", "[^\\s,]", "\\.", "\\b", "\\B", "^", "$"]);
  if (depth > 2 || below(3) > 0) return simple();
  return pick([
    () => `(${alternation(depth + 1)})`,
    () => `(?:${alternation(depth + 1)})`,
    () => `(?=${alternation(depth + 1)})`,
    () => `(?!${alternation(depth + 1)})`,
    () => `(?<=${alternation(depth + 1)})`,
    () => `(?<!${alternation(depth + 1)})`,
  ])();
};
const isAssertion = (text) => /^(?:\^|\$|\\b|\\B|\(\?[=!<])/i.test(text) && !text.startsWith("(?:");
const quantified = (depth) => {
  const text = atom(depth);
  return isAssertion(text) || below(3) > 0 ? text : text + pick(["*", "+", "?", "*?", "+?", "??", "{2}", "{1,2}", "{0,2}?", "{2,}"]);
};
const alternation = (depth) => some(2, () => some(3, () => quantified(depth)), "|");
for (let i = 0; i < 8000; i++) {
  const source = alternation(0) + (below(8) === 0 ? "\\1" : "");
  const flags = pick(["", "", "i", "m", "s"]);
  const text = some(9, () => pick(["a", "b", "c", "A", "1", "-", " ", ",", ".", "\n", "é"]));
  if (source.endsWith("\\1") && !/\((?!\?)/.test(source.replaceAll(/\\./g, "_"))) continue;
  const toBytes = (index) => Buffer.byteLength(text.slice(0, index));
  ask("regex", [source, flags, text], () => [...text.matchAll(new RegExp(source, `${flags}g`))].map((found) => [toBytes(found.index), ...[...found].map((group) => group ?? null)]));
  if (!/\((?!\?)/.test(source.replaceAll(/\\./g, "_"))) ask("split", [source, flags, text], () => text.split(new RegExp(source, flags)));
}

// ---- npm's versions and ranges ----
const number = () => pick(["0", "0", "1", "2", "3", "10", "11"]);
const prerelease = () => some(2, () => pick(["alpha", "beta", "rc", "0", "1", "11", "x", "a-b"]), ".");
const version = () => `${number()}.${number()}.${number()}${below(3) === 0 ? `-${prerelease()}` : ""}${below(8) === 0 ? "+build.1" : ""}`;
const partial = () => pick([version, version, () => `${number()}.${number()}`, number, () => `${number()}.x`, () => `${number()}.${number()}.*`, () => "*", () => "x", () => `v${version()}`, () => "01.2.3", () => "9007199254740991.0.0", () => "9007199254740992", () => ""])();
const comparator = () => `${pick(["", "", "^", "^", "~", "~>", ">", ">=", "<", "<=", "=", "> ", ">= ", "^ ", "~ ", "= ", "v", "=v"])}${partial()}`;
const range = () => some(2, () => (below(6) === 0 ? `${partial()} - ${partial()}` : some(2, comparator, pick([" ", " ", "  "]))), pick(["||", " || "]));
for (let i = 0; i < 12000; i++) {
  const text = below(20) === 0 ? pick(["", " ", "latest", "file:x", "1.2.3 foo", "||", ">", "^", "<0.0.0", "<0.0.0-0", ">=0.0.0", ">=0.0.0-0", "1.2.3+a", ">1 <1"]) : range();
  ask("npm-range", [text], () => semver.validRange(text));
  ask("npm-range-pre", [text], () => semver.validRange(text, { includePrerelease: true }));
  const one = version();
  ask("npm-satisfies", [one, text], () => semver.satisfies(one, text));
  ask("npm-satisfies-pre", [one, text], () => semver.satisfies(one, text, { includePrerelease: true }));
  if (semver.validRange(text) === null) continue;
  ask("npm-lowest", [text], () => semver.minVersion(text)?.version);
  const other = range();
  if (semver.validRange(other) !== null) ask("npm-intersects", [text, other], () => semver.intersects(text, other));
}
for (let i = 0; i < 3000; i++) {
  const [a, b] = [version(), version()];
  ask("npm-compare", [a, b], () => semver.compare(a, b));
  const text = pick([() => partial(), () => ` ${version()} `, () => `=${version()}`, () => `${"1".repeat(250)}.0.0.0`])();
  ask("npm-valid", [text], () => semver.valid(text));
}

// ---- The gate's own version rules ----
const mavenVersion = () => some(5, () => pick(["1", "0", "2", "10", "007", "a", "b", "m", "alpha", "beta", "rc", "cr", "ga", "final", "release", "snapshot", "SNAPSHOT", "sp", "jre", "android", "x", "é", ".", ".", "-", "-", "_", "+"]));
const scheme = (name) => versions.versionScheme(name);
for (let i = 0; i < 12000; i++) {
  const [a, b] = [mavenVersion(), mavenVersion()];
  ask("maven-compare", [a, b], () => sign(scheme("Maven").compare(a, b)));
  ask("gradle-compare", [a, b], () => sign(compareGradleVersions(a, b)));
  ask("version", ["Maven", a], () => [scheme("Maven").line(a), scheme("Maven").isPrerelease(a), scheme("Maven").flavor(a)]);
}
const tag = () => pick([version, () => `v${version()}`, () => `v${number()}`, () => `${number()}.${number()}`, () => "main", () => `v${number()}-beta`, () => "18446744073709551617.0.0"])();
for (let i = 0; i < 4000; i++) {
  const name = pick(["npm", "GitHub Actions"]);
  const [a, b] = [tag(), tag()];
  ask("compare", [name, a, b], () => sign(scheme(name).compare(a, b)));
  ask("version", [name, a], () => [scheme(name).line(a), scheme(name).isPrerelease(a), scheme(name).flavor(a)]);
}
const bare = () => pick([version, version, () => `${number()}.${number()}`, number, () => `${number()}.x`, () => `${number()}.${number()}.*`, () => `${number()}.0.0-jre`])();
const advisory = () => some(4, () => `${pick(["", "", "<", "<=", ">", ">=", "=", "< ", "<= ", "> ", ">= ", "= ", "≤ ", "≥", "=<", "=>", "v"])}${bare()}`, pick([", ", ",", " ", "; ", " || ", " - ", "–", " — ", "  –  "])) + pick(["", "", "", "", " and later", ",", " "]);
for (let i = 0; i < 20000; i++) {
  const name = pick(versions.ECOSYSTEMS);
  const text = advisory();
  const one = name === "Maven" ? pick([version, () => `${version()}-jre`, mavenVersion])() : name === "npm" ? version() : tag();
  ask("advisory", [name, text, one], () => versions.inAdvisoryRange(scheme(name), text, one));
}

// ---- Asking ----
const started = Date.now();
const result = spawnSync(command[0], command.slice(1), { input: cases.map(({ question }) => JSON.stringify(question)).join("\n"), encoding: "utf8", maxBuffer: 1 << 30 });
if (result.status !== 0) {
  console.error(`the probe ended with ${result.status ?? result.signal}: ${result.stderr}`);
  process.exit(2);
}
const answers = result.stdout.trimEnd().split("\n");
if (answers.length !== cases.length) {
  console.error(`${cases.length} questions got ${answers.length} answers`);
  process.exit(2);
}
const tally = new Map();
const wrong = [];
cases.forEach(({ question, answer, view }, i) => {
  const got = view(JSON.parse(answers[i]));
  const failed = got !== null && typeof got === "object" && !Array.isArray(got) && "error" in got;
  const same = answer !== null && typeof answer === "object" && "error" in answer ? failed : JSON.stringify(got) === JSON.stringify(answer);
  const counts = tally.get(question[0]) ?? { asked: 0, wrong: 0 };
  counts.asked++;
  if (!same) {
    counts.wrong++;
    wrong.push({ question, expected: answer, got });
  }
  tally.set(question[0], counts);
});
for (const [name, counts] of tally) console.log(`${name}: ${counts.asked - counts.wrong}/${counts.asked}`);
const shown = new Map();
for (const one of wrong) {
  const count = shown.get(one.question[0]) ?? 0;
  shown.set(one.question[0], count + 1);
  if (count < 5) console.log(JSON.stringify(one));
}
console.log(`${cases.length - wrong.length} of ${cases.length} the same, in ${Date.now() - started} ms`);
process.exit(wrong.length === 0 ? 0 : 1);
