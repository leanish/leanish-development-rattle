# leanish-development-rattle

**Can a tool that guards your dependencies be *proved*, not just tested?**

This experiment rewrites [leanish-development](https://github.com/leanish/leanish-development) in
[Rattle](https://github.com/anthropics/rattle), Anthropic's Rust-like verified language, to find out.

> **Use [the TypeScript project](https://github.com/leanish/leanish-development), not this one.** The rewrite is unfinished,
> and Rattle is a research preview: unmaintained, not security audited, and not for production, according to its authors.

## What "proved" means here

A proof covers one crate, and only the properties stated about it. It trusts the C functions the crate calls, and it doesn't
cover the final executable. So [a probe](tools/probe.mjs) also compares chosen functions with the original's, and
[the plan](docs/plan.md) asks for the same answers on recorded cases.

## Check it yourself

The verdict comes from [`proofs.yml`](.github/workflows/proofs.yml), in CI: it proves every crate and runs its tests.

For a quick trial in Docker, also on a Mac, unpack the toolchain where [the script](tools/rattle.sh) says. Then pick a crate:

```bash
tools/rattle.sh prove gate            # try its proofs
tools/rattle.sh test gate             # run its tests
tools/rattle.sh build supply_chain    # build the program
```

Programs run on x86-64 Linux only. Rattle has no official compiler to download, so
[`toolchain.yml`](.github/workflows/toolchain.yml) builds it from [a fixed commit](toolchain/RATTLE_COMMIT) of Anthropic's
source. That takes about four hours.

[The plan](docs/plan.md) · [Apache-2.0](LICENSE)
