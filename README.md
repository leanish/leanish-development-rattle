# leanish-development-rattle

A rewrite of [leanish-development](https://github.com/leanish/leanish-development) in
[Rattle](https://github.com/anthropics/rattle), Anthropic's Rust-like verified language.

**Status: experimental and in progress.** The TypeScript project is the one to use. Rattle is a research preview: it is
not maintained, not security audited, and its authors say not to use it in production. Its programs run on x86-64 Linux
only.

## Toolchain

Rattle has no official prebuilt compiler. [`toolchain.yml`](.github/workflows/toolchain.yml) bootstraps it from
Anthropic's source at the commit in [`toolchain/RATTLE_COMMIT`](toolchain/RATTLE_COMMIT), which takes about four hours,
and packs it with the compiled standard library.

## Checking it

- [`proofs.yml`](.github/workflows/proofs.yml) proves every crate with Bazel and runs its tests. Only that is a verdict.
- `tools/rattle.sh prove|test|build CRATE` does a quicker trial in Docker, also on a Mac. The script says what it needs.
- `node tools/probe.mjs ORIGINAL COMMAND..` asks `crates/probe` about single functions, and compares its answers with
  the original's.

## License

Apache-2.0, as the original.
