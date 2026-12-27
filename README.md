# leanish-development-rattle

**Can a tool that guards your dependencies be *proved*, not just tested?**

This experiment rewrites [leanish-development](https://github.com/leanish/leanish-development) in
[Rattle](https://github.com/anthropics/rattle), Anthropic's Rust-like verified language, to find out.

> **Use [the TypeScript project](https://github.com/leanish/leanish-development), not this one.** Rattle is a
> research preview: unmaintained, not security audited, and not for production, according to its authors.

## What "proved" means here

A proof covers one crate, and only the properties stated about it. It trusts the C functions the crate calls, and it doesn't
cover the final executable. So the port was also [run side by side with the original](docs/checked.md), and [a probe](tools/probe.mjs) compares chosen
functions.

For every crate, the proofs say that safe code has no undefined behavior, overflow or index out of bounds. Only one property of
the gate itself is proved: [a pass requires a result with no recorded failures](crates/gate/src/verdict.rt).

## What there is

The gate, `bump-it`, `secure-it` and their installer, all in native Rattle, following the original's `main` a little after v0.12.2.
[What differs](docs/differences.md) lists what isn't ported, and [what was checked](docs/checked.md) what was never run for real.

## Try it

The programs run on x86-64 Linux only. On a Mac, [`local/start.sh`](local/start.sh) runs them in a container that has nothing
else, and does on the Mac what they ask for. It needs Docker and Node.js 24. For example, to look for known vulnerabilities in
a repository of yours, with [OSV-Scanner](https://github.com/google/osv-scanner) on your `PATH` and a `GITHUB_TOKEN`:

```bash
git clone --branch v0.1.0 https://github.com/leanish/leanish-development-rattle.git
cd leanish-development-rattle
mkdir -p programs && mv "$(tools/program.sh supply-chain programs)" programs/supply-chain
local/start.sh supply-chain scan --head worktree --repo ../my-repo
```

If it finds a Gradle build there, it runs it on your machine, so only do it with code you trust.

## Check it yourself

The verdict comes from [`proofs.yml`](.github/workflows/proofs.yml), in CI: it proves every crate and runs its tests.

For a quick trial in Docker, also on a Mac, unpack the toolchain where [the script](tools/rattle.sh) says. Then pick a crate:

```bash
tools/rattle.sh prove gate            # try its proofs
tools/rattle.sh test gate             # run its tests
tools/rattle.sh build supply_chain    # build the program
```

Rattle has no official compiler to download, so
[`toolchain.yml`](.github/workflows/toolchain.yml) builds it from [a fixed commit](toolchain/RATTLE_COMMIT) of Anthropic's
source. That takes about four hours.

[The plan](docs/plan.md) · [Apache-2.0](LICENSE)
