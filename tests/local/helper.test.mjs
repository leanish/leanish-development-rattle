import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { commandRunner, containerArguments, frame, frameReader, sharedFolders } from "../../local/helper.mjs";

/** A runner whose frames can be waited for. */
function started() {
  const sent = [];
  let wake = () => {};
  const runner = commandRunner((header, payload) => {
    sent.push({ ...header, text: payload?.toString() });
    wake();
  }, () => {});
  const until = async (isIt) => {
    while (!sent.some(isIt)) await new Promise((resolve) => (wake = resolve));
    return sent.find(isIt);
  };
  const run = (id, script, options = {}, input = "") =>
    runner.handle({ id, run: { program: "sh", arguments: ["-c", script], directory: null, environment: { PATH: "/usr/bin:/bin" }, isAlone: false, keepsInputOpen: false, ...options } }, Buffer.from(input));
  const textOf = (id, event) => sent.filter((one) => one.id === id && one.event === event).map((one) => one.text).join("");
  return { runner, sent, until, run, textOf };
}

const isRunning = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test("reads frames however they come", () => {
  const bytes = Buffer.concat([frame({ id: 1 }, Buffer.from("a\n{")), frame({ id: 2 }), frame({ id: 3 }, Buffer.alloc(200_000, 120))]);
  for (const size of [1, 7, 65_536, bytes.length]) {
    const frames = [];
    const read = frameReader((header, payload) => frames.push([header.id, payload.length]));
    for (let at = 0; at < bytes.length; at += size) read(bytes.subarray(at, at + size));
    assert.deepEqual(frames, [[1, 3], [2, 0], [3, 200_000]]);
  }
});

test("runs a command", async () => {
  const { until, run, textOf, sent } = started();
  run(1, "cat; echo err >&2; exit 3", {}, "in");
  await until((one) => one.event === "closed");
  assert.equal(textOf(1, "output"), "in");
  assert.equal(textOf(1, "errors"), "err\n");
  assert.equal(sent.find((one) => one.event === "exited").code, 3);
  assert.equal(sent[0].event, "started");
  assert.equal(sent.at(-1).event, "closed");
});

test("says why one doesn't start", async () => {
  const { until, run } = started();
  run(1, "", { program: "no-such-program" });
  run(2, "", { program: "/etc/passwd" });
  run(3, "", { directory: "/no-such-folder" });
  assert.equal((await until((one) => one.id === 1)).reason, "spawn no-such-program ENOENT");
  assert.equal((await until((one) => one.id === 2)).reason, "spawn /etc/passwd EACCES");
  assert.equal((await until((one) => one.id === 3)).event, "refused");
});

test("talks with a command", async () => {
  const { runner, until, run, textOf } = started();
  run(1, 'while read line; do echo "got $line"; done; echo over', { keepsInputOpen: true });
  runner.handle({ id: 1, input: true }, Buffer.from("one\n"));
  await until(() => textOf(1, "output") === "got one\n");
  runner.handle({ id: 1, closeInput: true }, Buffer.alloc(0));
  await until((one) => one.event === "closed");
  assert.equal(textOf(1, "output"), "got one\nover\n");
});

test("ends all that a command started", async () => {
  const { runner, until, run, textOf } = started();
  run(1, "sleep 60 >/dev/null 2>&1 & echo $!", { isAlone: true });
  await until((one) => one.event === "closed");
  const orphan = Number(textOf(1, "output"));
  assert.ok(isRunning(orphan));
  runner.handle({ id: 1, endGroup: true }, Buffer.alloc(0));
  await until((one) => one.event === "group-ended");
  assert.ok(!isRunning(orphan));

  run(2, "sleep 60 & echo $!; wait", { isAlone: true });
  await until(() => textOf(2, "output").includes("\n"));
  runner.killAll();
  await until((one) => one.id === 2 && one.event === "closed");
  assert.ok(!isRunning(Number(textOf(2, "output"))));
});

test("shares each folder once, by its real path", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "shared-")));
  for (const name of ["home/tmp", "other"]) mkdirSync(join(root, name), { recursive: true });
  symlinkSync(join(root, "other"), join(root, "link"));
  assert.deepEqual(sharedFolders([join(root, "home"), join(root, "home/tmp"), join(root, "link")]), [join(root, "home"), join(root, "other")]);
});

test("gives the container nothing but its folders", () => {
  const args = containerArguments("image", "/p/x", ["run", "--config=x"], ["/home/dev"]);
  assert.ok(args.join(" ").includes("--network none --read-only --cap-drop ALL"));
  assert.deepEqual(args.slice(args.indexOf("image")), ["image", "/program", "run", "--config=x"]);
  assert.ok(args.includes("type=bind,source=/home/dev,target=/home/dev"));
});
