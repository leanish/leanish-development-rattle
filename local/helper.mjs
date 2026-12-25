// Starts a program in its container, and does on this Mac what it asks for: running commands, and reading and writing
// files. It decides nothing: which commands, with what environment and for how long is all the program's.
//
// Both sides write frames: a line of JSON, and after it as many bytes as its `bytes` says. The program's side is
// crates/platform/src/remote.rt.
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { constants } from "node:os";
import { pathToFileURL } from "node:url";

const SIGNALS = ["SIGHUP", "SIGINT", "SIGTERM"];
/** How long a killed group may take to go, and how often to look. */
const GROUP_LIMIT_MS = 5000;
const GROUP_PAUSE_MS = 25;
/** What the program has to clean up and report after a signal. */
const ENDING_LIMIT_MS = 30_000;

export function frame(header, payload = Buffer.alloc(0)) {
  return Buffer.concat([Buffer.from(`${JSON.stringify({ ...header, bytes: payload.length })}\n`), payload]);
}

/** Gives `onFrame` each frame, however the bytes come. */
export function frameReader(onFrame) {
  let pieces = [];
  let length = 0;
  let wanted = 1;
  return (piece) => {
    pieces.push(piece);
    length += piece.length;
    // Joining only when there may be enough: a large payload comes in many pieces.
    if (length < wanted) return;
    let buffer = Buffer.concat(pieces);
    for (;;) {
      const end = buffer.indexOf(10);
      wanted = 1;
      if (end < 0) break;
      const header = JSON.parse(buffer.subarray(0, end).toString());
      const stop = end + 1 + (header.bytes ?? 0);
      if (buffer.length < stop) {
        wanted = stop;
        break;
      }
      onFrame(header, buffer.subarray(end + 1, stop));
      buffer = buffer.subarray(stop);
    }
    pieces = [buffer];
    length = buffer.length;
  };
}

function hasGroup(id) {
  try {
    process.kill(-id, 0);
    return true;
  } catch (error) {
    // On a Mac, a group whose processes are all ending answers EPERM.
    return error.code === "EPERM";
  }
}

function killGroup(id) {
  try {
    process.kill(-id, "SIGKILL");
  } catch {
    // It's gone already.
  }
}

const KINDS = [["file", "isFile"], ["folder", "isDirectory"], ["link", "isSymbolicLink"]];

function entry(stats) {
  return { kind: KINDS.find(([, is]) => stats[is]())?.[0] ?? "other", size: stats.size, mode: stats.mode & 0o7777 };
}

/** Each gives the answer's fields, or the bytes that were read. crates/platform/src/disk.rt says what they mean. */
const DISK = {
  read: ({ path }) => fs.readFileSync(path),
  write: ({ path }, payload) => fs.writeFileSync(path, payload),
  append: ({ path }, payload) => fs.appendFileSync(path, payload),
  writeNewPrivate: ({ path }, payload) => fs.writeFileSync(path, payload, { flag: "wx", mode: 0o600 }),
  link: ({ path, to }) => fs.symlinkSync(to, path),
  linkTarget: ({ path }) => ({ path: fs.readlinkSync(path) }),
  setMode: ({ path, mode }) => fs.chmodSync(path, mode),
  entry: ({ path }) => entry(fs.statSync(path)),
  linkEntry: ({ path }) => entry(fs.lstatSync(path)),
  names: ({ path }) => ({ names: fs.readdirSync(path) }),
  realPath: ({ path }) => ({ path: fs.realpathSync.native(path) }),
  makeFolders: ({ path }) => void fs.mkdirSync(path, { recursive: true }),
  makePrivateFolders: ({ path }) => void fs.mkdirSync(path, { recursive: true, mode: 0o700 }),
  makeTemporaryFolder: ({ path }) => void fs.mkdirSync(path, { mode: 0o700 }),
  rename: ({ path, to }) => fs.renameSync(path, to),
  removeFile: ({ path }) => fs.unlinkSync(path),
  removeFolder: ({ path }) => fs.rmSync(path, { recursive: true }),
};

/** The header of the answer and its payload. */
export function onDisk(request, payload) {
  try {
    const answer = DISK[request.disk](request, payload);
    return Buffer.isBuffer(answer) ? [{ event: "done" }, answer] : [{ event: "done", ...answer }];
  } catch (error) {
    // Node ends the message with the call and the paths, which the program adds by itself.
    const reason = error.syscall === undefined ? error.message : error.message.split(`, ${error.syscall}`)[0];
    return [{ event: "failed", reason, isMissing: error.code === "ENOENT" || error.code === "ENOTDIR" }];
  }
}

/** The commands of one program. `send` takes a frame's header and payload; `print`, what goes to the standard output. */
export function commandRunner(send, print) {
  const children = new Map();
  /** The groups that are to be killed if the program ends without doing it. */
  const groups = new Set();

  function run(id, { program, arguments: args, directory, environment, isAlone, keepsInputOpen }, input) {
    let child;
    const refuse = (error) => {
      children.delete(id);
      send({ id, event: "refused", reason: error.message });
    };
    try {
      child = spawn(program, args, { cwd: directory ?? undefined, env: environment, detached: isAlone, stdio: "pipe" });
    } catch (error) {
      refuse(error);
      return;
    }
    child.once("error", (error) => {
      if (child.pid === undefined) refuse(error);
    });
    // One that doesn't read its input ends all the same.
    child.stdin.on("error", () => {});
    if (child.pid === undefined) return;
    children.set(id, child);
    if (isAlone) groups.add(child.pid);
    send({ id, event: "started" });
    child.stdout.on("data", (bytes) => send({ id, event: "output" }, bytes));
    child.stderr.on("data", (bytes) => send({ id, event: "errors" }, bytes));
    child.once("exit", (code) => send({ id, event: "exited", code }));
    child.once("close", () => {
      send({ id, event: "closed" });
      if (!isAlone) children.delete(id);
    });
    if (input.length > 0) child.stdin.write(input);
    if (!keepsInputOpen) child.stdin.end();
  }

  function kill(child) {
    child.kill("SIGKILL");
    if (groups.has(child.pid)) killGroup(child.pid);
  }

  async function endGroup(id, child) {
    if (child !== undefined && groups.has(child.pid)) {
      killGroup(child.pid);
      for (const limit = Date.now() + GROUP_LIMIT_MS; hasGroup(child.pid) && Date.now() < limit; ) {
        await new Promise((resolve) => setTimeout(resolve, GROUP_PAUSE_MS));
      }
      groups.delete(child.pid);
    }
    children.delete(id);
    send({ id, event: "group-ended" });
  }

  function killAll() {
    for (const group of groups) killGroup(group);
    for (const child of children.values()) child.kill("SIGKILL");
  }

  function handle(header, payload) {
    const { id } = header;
    const child = children.get(id);
    if (header.print) print(payload);
    else if (header.disk) {
      const [answer, bytes] = onDisk(header, payload);
      send({ id, ...answer }, bytes);
    }
    else if (header.killGroups) for (const group of groups) killGroup(group);
    else if (header.run) run(id, header.run, payload);
    else if (header.endGroup) void endGroup(id, child);
    else if (child === undefined) return;
    else if (header.input) child.stdin.write(payload);
    else if (header.closeInput) child.stdin.end();
    else if (header.kill) kill(child);
  }

  return { handle, killAll };
}

export function containerArguments(image, program, args) {
  return [
    ...["run", "--rm", "-i", "--platform", "linux/amd64", "--network", "none", "--read-only", "--cap-drop", "ALL"],
    ...["--security-opt", "no-new-privileges", "--user", "65534:65534", "--env", "LEANISH_HELPER=1"],
    ...["--mount", `type=bind,source=${program},target=/program,readonly`, image, "/program", ...args],
  ];
}

async function main([image, program, ...args]) {
  // Docker's own settings may come from the environment; the program gets the environment in the first frame.
  const container = spawn("docker", containerArguments(image, program, args), {
    // Away from the terminal's Ctrl-C, which would end it before it cleans up.
    detached: true,
    stdio: ["pipe", "pipe", "inherit"],
  });
  container.stdin.on("error", () => {});
  const runner = commandRunner(
    (header, payload) => container.stdin.write(frame(header, payload)),
    (bytes) => process.stdout.write(bytes),
  );
  container.stdout.on("data", frameReader(runner.handle));
  container.stdin.write(frame({ environment: process.env, directory: process.cwd() }));

  let signalled;
  for (const signal of SIGNALS) {
    process.on(signal, () => {
      if (signalled !== undefined) return;
      signalled = signal;
      container.stdin.write(frame({ event: "signal", number: constants.signals[signal] }));
      setTimeout(() => container.stdin.destroy(), ENDING_LIMIT_MS).unref();
    });
  }
  const code = await new Promise((resolve) => {
    container.once("error", (error) => {
      console.error(`helper: ${error.message}`);
      resolve(69);
    });
    container.once("close", (code) => resolve(code ?? 1));
  });
  runner.killAll();
  process.exitCode = signalled === undefined ? code : 128 + constants.signals[signalled];
  // A command that nobody waits for could still hold this open.
  process.stdout.write("", () => process.exit());
}

if (import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) await main(process.argv.slice(2));
