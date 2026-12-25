import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const RUN = fileURLToPath(new URL("../../local/run.sh", import.meta.url));

/** A home where the tool is this script. */
function home(tool) {
  const folder = mkdtempSync(join(tmpdir(), "run-"));
  writeFileSync(join(folder, "start.sh"), tool);
  // Only a Mac has lockf. This one always gets the lock.
  if (!existsSync("/usr/bin/lockf")) {
    writeFileSync(join(folder, "lockf"), '#!/bin/bash\ntouch "$4"\nshift 4\nexec "$@"\n');
    chmodSync(join(folder, "lockf"), 0o755);
  }
  return folder;
}

function run(folder, args, environment = {}) {
  const child = spawn("/bin/bash", [RUN, ...args], {
    env: { PATH: `${folder}:/usr/bin:/bin`, HOME: folder, TMPDIR: folder, TOOL_START: join(folder, "start.sh"), ...environment },
  });
  let output = "";
  let errors = "";
  child.stdout.on("data", (bytes) => (output += bytes));
  child.stderr.on("data", (bytes) => (errors += bytes));
  const ended = new Promise((resolve) => child.once("close", (code) => resolve({ code, output, errors })));
  return { child, ended };
}

const lastLine = (errors) => JSON.parse(errors.trimEnd().split("\n").at(-1));

test("runs the tool, whose own report is the last", async () => {
  const folder = home('echo "$@"; echo reported > "$TOOL_REPORT_MARKER"; echo mine >&2; exit 3');
  const { code, output, errors } = await run(folder, ["bump-it", "run", "acme/one", "--config", "/x y"]).ended;
  assert.deepEqual([code, output, errors], [3, "bump-it run acme/one --config /x y\n", "mine\n"]);
  assert.ok(existsSync(join(folder, ".local/state/leanish/bump-it/locks/acme_one.lock")));
});

test("reports by itself when the tool can't", async () => {
  const died = await run(home("exit 69"), ["secure-it", "review", "acme/one"]).ended;
  const { msg, tool, repo, phase, status, exitCode, source } = lastLine(died.errors);
  assert.deepEqual([died.code, msg, tool, repo, phase, status, exitCode, source], [69, "run finished", "secure-it", "acme/one", "tool-start", "error", 69, "run.sh"]);
  const missing = await run(home(""), ["secure-it", "review", "acme/one"], { TOOL_START: "/missing" }).ended;
  assert.deepEqual([missing.code, lastLine(missing.errors).phase], [78, "tool-files"]);
});

test("refuses other arguments", async () => {
  for (const args of [[], ["setup", "run", "acme/one"], ["bump-it", "test", "acme/one"], ["bump-it", "run", "acme/.."], ["bump-it", "run", "../one"], ["bump-it", "run", "acme/one/x"]]) {
    const { code, errors } = await run(home("exit 0"), args).ended;
    assert.deepEqual([code, lastLine(errors).phase], [64, "arguments"]);
  }
});

test("runs one at a time for each repository", { skip: !existsSync("/usr/bin/lockf") }, async () => {
  const folder = home('echo started >> "$HOME/started"; read -r line < "$HOME/go"');
  const { execFileSync } = await import("node:child_process");
  execFileSync("mkfifo", [join(folder, "go")]);
  const first = run(folder, ["bump-it", "run", "acme/one"]);
  while (!existsSync(join(folder, "started"))) await new Promise((resolve) => setTimeout(resolve, 20));
  const second = await run(folder, ["bump-it", "review", "acme/one"]).ended;
  assert.deepEqual([second.code, lastLine(second.errors).phase], [75, "lock"]);
  writeFileSync(join(folder, "go"), "\n");
  assert.equal((await first.ended).code, 0);
  assert.equal(readFileSync(join(folder, "started"), "utf8"), "started\n");
});
