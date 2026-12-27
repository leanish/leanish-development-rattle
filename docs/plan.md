# Rewriting leanish-development in Rattle: the plan

The goal is the same tools, in a language that can prove what it does. The rewrite is useful only if it can be checked against the original, so it keeps the original's behavior, not its structure.

**Baseline:** [`leanish/leanish-development`](https://github.com/leanish/leanish-development) at [`eb8dd9d`](https://github.com/leanish/leanish-development/commit/eb8dd9d), on `main` after v0.12.2, about 35,800 lines of TypeScript in six packages. Rattle is pinned to `3237c14`, its only public commit.

## What Rattle allows

- **It only produces x86-64 Linux programs.** The gate already runs there, on GitHub Actions. `bump-it`, `secure-it` and `setup` have to keep running on a Mac with Apple silicon, so there the program runs in a Linux container. Docker Desktop on an M2 runs the AVX2 instructions that Rattle's output needs.
- **Its standard library has no child processes, no TLS and no package registry.** Processes go through a small C file of ours, HTTPS goes through `curl`, and every library the original gets from npm is written here or left out.
- **A proof has limits.** It takes the contract of every C function it calls as an axiom, and no theorem covers the resulting executable. "Verified" can only describe a named crate, and only what is stated and proved about it.

## Decisions

They were made before the port, except where they say that something is done. The comparison (7) ended up being [live runs of both](checked.md) instead of recorded cases, along with [a probe](../tools/probe.mjs) of chosen functions.

1. **Stay compatible with the original:** commands, exit codes, output, configuration files, PR and issue formats. Either implementation can read what the other wrote.
2. **Port in order of value:** gate, tool-runtime, agent-runtime, bump-it, secure-it, setup. Rattle supports the gate's platform, the rest depend on the gate, and a stop at any point leaves something that works.
3. **Five crates of our own below the gate** replace the npm dependencies. Each implements the subset the original uses, and fails with an error on anything else, never with a guess. Only `platform` calls C.

   | Crate | What it has |
   | --- | --- |
   | `data` | JSON, TOML, YAML, XML |
   | `versions` | Versions and ranges of npm, Maven and Gradle |
   | `pattern` | A small backtracking regex engine with JavaScript's semantics, for whole characters |
   | `codec` | SHA-256, SHA-512, HMAC, base64, gzip |
   | `platform` | Processes, HTTP through `curl`, temporary directories, concurrency |

   The reviewer preferred adapters around the existing JavaScript libraries. That would be less work and closer to the original, but the parts that decide would still be TypeScript's.
4. **A regex engine instead of hand-translated patterns.** The original has several hundred regular expressions, some with lookaround. A pattern copied verbatim can be checked; one translated by hand can't. Backtracking on untrusted input can take exponential time, so there is a step limit for each position where a match can start: over it, the program stops, and never says "no match".
5. **Native Rattle, not its Rust dialect,** because the owner wants the rewrite in Rattle itself. Nothing there checks overflow, indices or casts at run time, so each is either proved or written with a checked operation (`get`, `checked_add`). The build that counts is the proved one, without `--unproved`. Every crate so far follows this.
6. **Build the compiler from source in CI, once,** and publish it as a prerelease of this repository. There is no official binary, and a stranger's build of a compiler isn't something to trust. Before the port grows, the bundle has to build several crates together and run one that calls C. Done: [one workflow](../.github/workflows/toolchain.yml) builds the compiler and tries it on a small program, and [another](../.github/workflows/proofs.yml) builds every crate with it.
7. **Compare against the original, not only against our own tests.** The original's CLI runs over fixed trees with its HTTP answers and OSV-Scanner output recorded, and the port replays them over the same trees. The JSON, the report text and the exit code must match, and a request with no recording is a failure. Only named volatile fields (times, temporary paths) are masked. Unit tests cover each crate, with cases taken from the original's tests.
8. **Everything runs locally on a Mac.** This is a requirement.
   - The program runs in a minimal container and asks a small helper on the Mac to run each command (`security`, `git`, `npm`, `codex`, `claude`, `curl`) and to read and write each file. The container shares no folder with the Mac: with Docker's shared folders, about 1 read in 200 of a file that had just been replaced still gave the old one. So the Keychain, the agents' logins, macOS's sandbox, the JDK and launchd schedules keep working as they do today.
   - The helper can't be written in Rattle, so it only does what it's told and decides nothing. It accepts requests from the container it started and no one else.
   - Docker has to be running. In CI, the same program runs its commands itself.
9. **Read and write the original's compressed plans.** It compresses a large plan with brotli, and uncompressed ones wouldn't fit. The tools already need Node to run npm, so the port asks Node's zlib for it.
10. **Keep Gradle init scripts, skill instructions, JSON schemas and shell guards as they are.** They're data for Gradle, the agents and the shell, not TypeScript. Node is still required to run npm.
11. **Prove one small property that matters: incomplete evidence can't give a pass.** The gate's worst possible bug is a false pass, and proving is what Rattle is for. Done in [`verdict.rt`](../crates/gate/src/verdict.rt), from what the run gives: an error or a failure can't become a pass, nor exit code 0. That a check gives an error when it lacks evidence is tested, not proved.
12. **Leave out** npm packaging and publishing, release automation, the agent benchmark and the acceptance fixtures' upkeep. They serve the original project's releases, which this one doesn't replace.

## What must never change

| Command | 0 | 1 | 2 |
|---|---|---|---|
| `compare`, `scan` | completed, passes | completed, fails | couldn't complete |
| `cooldown` | evaluated, held or not | | anything else |

Missing answers, crashes, malformed artifacts and unsupported input stop the affected path. What the original reports as a warning or a coverage gap stays one.

## Done means

- The gate's six commands match the original on every recorded case, among them incomplete inventories, unreadable evidence, held cooldowns and policy failures.
- The reusable workflow runs the Rattle binary on real pull requests of a public repository: one that passes, one that fails, one that can't complete, and a scan of the default branch.
- The gate and the tools run on an Apple silicon Mac with one command, Keychain and sandbox included.
- Each tool matches the original in what it would write to GitHub, on recorded cases. The README lists by name whatever isn't ported, or was ported and not run for real.
- The README never calls the result verified, or ready for production, beyond what was proved and run.
