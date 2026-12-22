# Rewriting leanish-development in Rattle: the plan

Baseline: [`leanish/leanish-development`](https://github.com/leanish/leanish-development)
at `1677af0` (0.12.0 in development), about 35,800 lines of TypeScript in six
packages. Rattle is pinned to `3237c14`, its only public commit.

## What Rattle allows

- Its compiler only produces x86-64 Linux programs. The gate already runs there
  (GitHub Actions). `bump-it`, `secure-it` and `setup` run on a Mac with Apple silicon,
  and have to keep doing so: there, the program runs in a Linux container. Docker Desktop
  on an M2 runs the AVX2 instructions that Rattle's output needs (tried with a small
  program built by `rustc`, not yet with one built by Rattle).
- Its standard library has no child processes, no TLS and no package registry.
  Processes go through libc (`posix_spawnp`), HTTPS goes through `curl`, and every
  library the original gets from npm has to be written here or left out.
- A proof takes the contract of every C function it calls as an axiom, and no theorem
  covers the resulting executable. "Verified" can only ever describe a named crate,
  and only for what is stated and proved about it.

## Items

Each has a claim, its reason and whether it's worth doing.

1. **Keep the original's behavior, not its structure.** The commands, exit codes,
   output, configuration files, PR and issue formats stay compatible, so either
   implementation can read what the other wrote. Reason: a rewrite is only useful
   if it can be checked against the original. Worth doing: yes.
2. **Port in order of value: gate, tool-runtime, agent-runtime, bump-it, secure-it,
   setup.** Reason: the gate is the part whose platform Rattle supports, the rest
   depend on it, and a stop at any point leaves something that works. Worth doing: yes.
3. **Five crates of our own below the gate**, all without C calls except `platform`:
   `data` (JSON, TOML, YAML, XML), `versions` (npm's semver), `pattern` (a small
   backtracking regex engine with JavaScript's semantics), `codec` (SHA-256, SHA-512,
   HMAC, base64, gzip, tar) and `platform` (processes, HTTP through `curl`,
   temporary directories, concurrency). Reason: they replace npm dependencies.
   Each implements the subset the original uses and fails with an error on anything
   else, never with a guess. The reviewer preferred adapters around the existing
   JavaScript libraries; that would be less work and closer to the original, but the
   parts that decide would still be TypeScript's. Worth doing: yes.
4. **A regex engine instead of hand-translated patterns.** The original has several
   hundred regular expressions, some with lookaround. Reason: copying a pattern
   verbatim is checkable; translating each by hand isn't. It needs a step limit,
   because backtracking on untrusted input can take exponential time; over the limit
   the program stops, and never says "no match". Worth doing: yes.
5. **Native Rattle, not its Rust dialect.** Reason: the owner wants the rewrite in
   Rattle itself. Nothing checks overflow, indices or casts at run time there, so each
   is either proved or written with a checked operation (`get`, `checked_add`); the
   build that counts is the proved one, without `--unproved`. The first crates were
   written in the dialect (`#![dialect(Rust)]`) and have to be converted before the
   port goes on. `rustc` can no longer check the code, so this waits for the Rattle
   compiler. Worth doing: yes.
6. **Build the compiler from source in CI, once**, and publish the bundle as a
   prerelease of this repository. Reason: there's no official binary, and a
   stranger's build of a compiler isn't something to trust. Before the port grows, the
   bundle has to build several crates together and run one that calls C. Worth doing:
   yes (running).
7. **Compare against the original, not only against our own tests.** The original's
   CLI runs over fixed trees with its HTTP answers and OSV-Scanner output recorded;
   the port runs over the same trees with those recordings replayed; the JSON, the
   report text and the exit code must match, and a request with no recording is a
   failure. Only named volatile fields (times, temporary paths) are masked. Unit tests
   cover each crate, with cases taken from the original's tests. Worth doing: yes.
8. **Everything runs locally on a Mac.** The Rattle program runs in a minimal container
   and asks a small helper on the Mac to run each command (`security`, `git`, `npm`,
   `codex`, `claude`, `curl`), with the working folders mounted at the same paths.
   Reason: the Keychain, the agents' logins, macOS's sandbox, the JDK and launchd
   schedules keep working as they do today, and in CI the same program runs its commands
   itself. The helper can't be written in Rattle, so it only does what it's told and
   decides nothing; it accepts requests from the container it started and no one else.
   Docker has to be running. Worth doing: yes, it's a requirement.
9. **Compressed plan blocks, both ways.** The original compresses a large plan with
   brotli. The tools already need Node to run npm, so the port asks Node's zlib for it.
   Reason: uncompressed brotli wouldn't fit in the cases that need it, and a compressor
   of our own isn't worth writing. Worth doing: yes.
10. **Keep as they are:** Gradle init scripts, skill instructions, JSON schemas and shell
    guards. Reason: they're data for Gradle, the agents and the shell, not TypeScript.
    Node is still required to run npm itself. Worth doing: yes.
11. **Prove one small property that matters: incomplete evidence can't give a pass.**
    Reason: it's what Rattle is for, and the gate's worst possible bug is a false pass.
    The port doesn't need it to work. Worth doing: only after the gate matches the original.
12. **Leave out:** npm packaging and publishing, release automation, the agent
    benchmark, the acceptance fixtures' upkeep. Reason: they serve the original project's
    releases, which this one doesn't replace. Worth doing: no.

## What must never change

| Command | 0 | 1 | 2 |
|---|---|---|---|
| `compare`, `scan` | completed, passes | completed, fails | couldn't complete |
| `cooldown` | evaluated, held or not | | anything else |

Missing answers, crashes, malformed artifacts and unsupported input stop the affected
path. What the original reports as a warning or a coverage gap stays one.

## Done means

- The gate's six commands match the original on every recorded case, among them
  incomplete inventories, unreadable evidence, held cooldowns and policy failures.
- The reusable workflow runs the Rattle binary on real pull requests of a public
  repository: one that passes, one that fails, one that can't complete, and a scan of the
  default branch.
- The gate and the tools run on an Apple silicon Mac with one command, Keychain and
  sandbox included.
- Each tool matches the original in what it would write to GitHub, on recorded cases.
  Whatever isn't ported, or was ported and not run for real, is listed in the README by
  name.
- The README never calls the result verified, or ready for production, beyond what
  was proved and run.
