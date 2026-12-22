// The YAML, TOML and XML questions of probe.mjs: the original's own workflows, made-up documents,
// and both with random edits that often break them.
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function askFormats({ root, yaml, toml, xml, ask, pick, below, some }) {
  const mutated = (text, pieces) => {
    let out = text;
    for (let i = 1 + below(3); i > 0; i--) {
      const at = below(out.length + 1);
      out = out.slice(0, at) + pick(pieces) + out.slice(at + below(3));
    }
    return out;
  };

  // ---- YAML ----
  const describe = (text, doc, node) => {
    if (node === null || node === undefined) return null;
    const bytes = (index) => Buffer.byteLength(text.slice(0, index));
    const inner = (one) => describe(text, doc, one);
    const row = (kind, comment, held) => [kind, bytes(node.range[0]), bytes(node.range[1]), comment ?? null, held];
    if (yaml.isAlias(node)) {
      const target = node.resolve(doc);
      return row("alias", node.comment, target === undefined ? null : bytes(target.range[0]));
    }
    if (yaml.isScalar(node)) return row("scalar", node.comment, node.value);
    if (yaml.isMap(node)) return row("map", null, node.items.flatMap((pair) => [inner(pair.key), inner(pair.value)]));
    return row("seq", null, node.items.map(inner));
  };
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const askYaml = (text) => {
    // What the port refuses on purpose, and text that isn't whole characters.
    if (!text.isWellFormed() || /%YAML\s+1\.1|binary|timestamp|merge|!!(?:set|omap|pairs)/.test(text)) return;
    const doc = yaml.parseDocument(text);
    // The port refuses the value of a document with a collection as a key.
    let hasCollectionKey = false;
    const resolved = (node) => (yaml.isAlias(node) ? node.resolve(doc) : node);
    yaml.visit(doc, { Pair: (_, pair) => { hasCollectionKey ||= yaml.isCollection(resolved(pair.key)); } });
    if (!hasCollectionKey) ask("yaml", [text], () => plain(yaml.parse(text, { logLevel: "error" })));
    ask("yaml-nodes", [text], () => {
      if (doc.errors.length > 0) throw doc.errors[0];
      return plain(describe(text, doc, doc.contents));
    });
  };
  const pieces = ["", "", " ", "  ", "\n", "\n\n", "\n  ", "\t", ":", ": ", "- ", "-", "#", " # c", "'", "\"", "[", "]", "{", "}", ",", "&a ", "*a", "*a ", "!!str ", "!x ", "|", "|\n", ">-\n", "|2+\n", "? ", "---\n", "...\n", "\r\n", "\r", "%", "@", "\\", "\\n", "é", "😀", "~", "1", "a", "null", "<<: "];
  const scalars = [
    "a", "b c", "1", "2.50", "0x1f", "true", "~", "", "'q ''x'", "\"d\\t\\u00e9\"", "é", "x:y", "a#b", "-1", ".5", "1e3", "-", "- x", "a: b",
    "a\n    b", "'a\n\n    b'", "\"a \\\n    b\"", "*a", "&a v", "&b", "!!str 1", "owner/repo@v1",
    "|\n      x\n        y\n\n      z", ">\n      x\n      y\n\n       z\n      w", "|-\n      x\n\n", ">+\n      x\n\n",
    "[a, b]", "{a: 1, b}", "[a: b, ? c]", "[\n    a, # one\n    b # two\n    ]", "{ uses: x, # one\n      with: y }",
  ];
  const tail = () => pick(["", "", "", " ", " # c", " #", "  # v1.2.3", "#x"]);
  const block = (depth, indent) => {
    const pad = " ".repeat(indent);
    const filler = () => pick(["", "", "", "", "\n", `${pad}# before\n`, "# out\n", `${pad}  # in\n`]);
    const isSeq = below(3) === 0;
    return some(3, () => {
      const lead = isSeq ? "-" : `${pick(["a", "b", "c", "uses", "'k'", "1", `? x\n${pad}`, "&a k", "*a "])}:`;
      if (depth >= 3 || below(3) > 0) return `${filler()}${pad}${lead} ${pick(scalars)}${tail()}\n`;
      const inner = indent + (isSeq || below(6) > 0 ? 2 : 0);
      const nested = block(depth + 1, inner);
      const fitsOnLine = isSeq && below(2) === 0 && !/^\s*(?:#|\n)/.test(nested);
      return fitsOnLine ? `${filler()}${pad}- ${nested.slice(inner)}` : `${filler()}${pad}${lead}${tail()}\n${nested}`;
    });
  };
  const files = globSync("{.github,docs,core,secure-it,bump-it}/**/*.{yml,yaml}", { cwd: root, exclude: (path) => String(path).includes("node_modules") });
  if (files.length === 0) throw new Error("the original's YAML files weren't found");
  for (const file of files) {
    const text = readFileSync(join(root, file), "utf8");
    askYaml(text);
    askYaml(text.replaceAll("\n", "\r\n"));
    for (let i = 0; i < 40; i++) askYaml(mutated(text, pieces));
  }
  for (let i = 0; i < 12000; i++) {
    const text = pick(["", "", "", "---\n", "--- ", "%TAG ! tag:x,1:\n---\n", "\ufeff"]) + block(0, 0) + pick(["", "", "", "", "...\n", "---\nb\n", "# end\n"]);
    askYaml(below(3) === 0 ? mutated(text, pieces) : text);
  }
  for (let i = 0; i < 12000; i++) askYaml(some(10, () => pick(pieces)));

  // ---- XML ----
  // The original groups an element's children by name, so the port's are compared grouped too.
  const element = (one) => [xml.text(one) ?? null, ...xml.children(one).flatMap(([name, child]) => [name, element(child)])];
  const grouped = (row) => {
    if (!Array.isArray(row)) return row;
    const byName = new Map();
    for (let i = 1; i < row.length; i += 2) byName.set(row[i], [...(byName.get(row[i]) ?? []), grouped(row[i + 1])]);
    return [row[0], ...[...byName].flatMap(([name, all]) => all.flatMap((one) => [name, one]))];
  };
  const askXml = (text) => {
    // An entity with markup in its text, CDATA that isn't, and names that look like array indexes.
    if (!text.isWellFormed() || /<!ENTITY[^>]*[<>][^>]*>|<!\[(?!CDATA\[)|<!\[CDATA\]|version\s*=\s*["']\s*1\.1/.test(text)) return;
    ask("xml", [text, "project"], () => {
      const found = xml.xmlRoot(text, "project");
      return found === undefined ? null : element(found);
    }, grouped);
  };
  const xmlText = () => pick(["1.10", " a ", "&amp;", "&#46;", "&#x2E;", "&#0;", "&#xD800;", "&#1114112;", "&v;", "&v", "&no;", "&copy;", "&# 65;", "&#x0x41;", "<![CDATA[ <a>&amp; ]]>", "<!-- c -->", "<!-- <b> -->", "\n", "é", "${v}", "x > y", "", "&" + "a".repeat(32) + ";", "&#" + "0".repeat(29) + "65;"]);
  const xmlName = () => pick(["version", "scm", "url", "a", "b", "p:url", "p:q:r", "toString", "é", "a-b", "a.b"]);
  const xmlAttributes = () => pick(["", "", "", " x='1'", " x=\">\"", " x='/'", " ", "\t", "\n y=\"'\"", " /"]);
  const xmlBody = (depth) => some(4, () => {
    const kind = depth > 3 ? 0 : below(6);
    if (kind < 3) return xmlText();
    if (kind === 3) return `<${xmlName()}${xmlAttributes()}/>`;
    if (kind === 4 && below(4) === 0) return pick(["<?pi x='1'?>", "<?pi?>", "<__proto__/>", "<constructor>", "<#text>", "< a>"]);
    const name = xmlName();
    return `<${name}${xmlAttributes()}>${xmlBody(depth + 1)}</${below(12) === 0 ? xmlName() : name}${pick(["", "", " "])}>`;
  });
  const doctypes = ["<!DOCTYPE project>", "<!DOCTYPE project SYSTEM \"a>b\">", "<!DOCTYPE project [<!ENTITY v \"1.2\">]>", "<!DOCTYPE project [ <!ENTITY v '2'> <!-- > < --> <!ELEMENT a (b,c)*> <!ELEMENT b EMPTY><!ELEMENT c ANY> ]>",
    "<!DOCTYPE project [<!ATTLIST a b CDATA \"x\"><!NOTATION n PUBLIC \"a\" 'b'><!NOTATION m SYSTEM \"a\">]>", "<!DOCTYPE project [<!ENTITY v SYSTEM \"a\">]>", "<!DOCTYPE project [<!ENTITY % v \"a\">]>", "<!DOCTYPE project [<!ENTITY w \"&v;\"><!ENTITY amp \"and\">]>", "<!DOCTYPE project [<!FOO>]>"];
  const xmlPieces = ["", " ", "<", ">", "/", "\"", "'", "&", ";", "<!--", "-->", "]]>", "?>", "[", "]", "a", "\r\n", "\r", "\u00a0", "</a>", "<a>", "!", "-"];
  for (let i = 0; i < 15000; i++) {
    const head = pick(["", "", "<?xml version=\"1.0\"?>\n", "\ufeff", "text ", "<!-- c -->"]) + (below(4) === 0 ? pick(doctypes) : "");
    const name = pick(["project", "project", "project", "p:project", "other"]);
    const end = pick(["", "", "", "\n", "<!-- c -->\n", "<?pi?>", " x", "<!-- c", "<a/>"]);
    const text = `${head}<${name}${xmlAttributes()}>${xmlBody(0)}</${pick(["project", "project", "p:project", "project ", "p.q-r:project", ":project", name])}>${end}`;
    askXml(below(3) === 0 ? mutated(text, xmlPieces) : text);
  }

  // ---- TOML ----
  // Dates are null in the port, and its keys are sorted.
  const byBytes = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
  const settled = (value) => {
    if (value instanceof Date) return null;
    if (Array.isArray(value)) return value.map(settled);
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(Object.keys(value).sort(byBytes).map((key) => [key, settled(value[key])]));
  };
  const askToml = (text) => {
    if (text.isWellFormed()) ask("toml", [text], () => plain(settled(toml.parse(text))));
  };
  const key = () => some(2, () => pick(["a", "b", "c", "a-b", "'q'", "\"d.e\"", "1", "\"\""]), pick([".", ".", " . "]));
  const values = [
    "1", "+1", "-0", "0", "1_000", "1__0", "01", "0x1F", "0o17", "0b101", "0b2", "1.5", "1.", "-1.5e3", "1e+3", "1_0.0_1", "inf", "-inf", "nan",
    "9007199254740991", "9007199254740992", "true", "false", "tru", "'x'", "\"x\"", "\"\\u00e9\\t\"", "\"\\q\"", "\"\"\"a\nb \\\n   c\"\"\"",
    "'''\nx''y'''", "\"\"", "\"g:n:1\"", "2020-01-02", "2020-01-02T03:04:05Z", "2020-01-02 03:04:05.6+07:00", "03:04:05",
  ];
  const value = (depth) => {
    const kind = depth > 2 ? 0 : below(8);
    if (kind === 6) return `[${some(3, () => value(depth + 1), pick([",", ", ", " ,\n # c\n"]))}${pick(["", ",", "\n"])}]`;
    if (kind === 7) return `{${some(3, () => `${key()} = ${value(depth + 1)}`, ", ")}${pick(["", "", ","])}}`;
    return pick(values);
  };
  const line = () => pick([
    () => `${key()} = ${value(0)}${pick(["", "", " # c", " x"])}`,
    () => `${key()} = ${value(0)}`,
    () => `[${key()}]`,
    () => `[[${key()}]]`,
    () => "# c",
    () => "",
  ])();
  const edits = ["", " ", "\n", "=", ".", "[", "]", "{", "}", ",", "'", "\"", "\\", "#", "_", "1", "a", "é", "\r"];
  for (let i = 0; i < 15000; i++) {
    const text = some(6, line, pick(["\n", "\n", "\r\n"]));
    askToml(below(4) === 0 ? mutated(text, edits) : text);
  }
}
