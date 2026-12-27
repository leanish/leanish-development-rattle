# What differs from the original

The port follows [`leanish/leanish-development`](https://github.com/leanish/leanish-development) at [`eb8dd9d`](https://github.com/leanish/leanish-development/commit/eb8dd9d), on `main` after v0.12.2. These differences are deliberate, or cost more to remove than they matter. Anything else that differs is a bug.

## Not ported

- `document-it`, and what only serves the original's own releases: npm publishing, the agent benchmark, the acceptance fixtures and `setup`'s commands for them.
- Agents run only in the coding agent's own sandbox (`sandbox` confinement) and only with write access.

## Everywhere

- The texts of JSON, YAML, network and command-line option errors are ours or `curl`'s. When something fails, it fails in both, except for what's refused below.
- A lone surrogate in JSON, a time without a zone, a pax size that isn't decimal digits and a lockfile field of the wrong type are refused. A lockfile needs its `packages` map.
- The YAML reader refuses `%YAML 1.1`, the scalar tags `!!binary`, `!!timestamp` and `!!merge`, and the collection tags `!!set`, `!!omap` and `!!pairs`.
- XML entities that stand for markup stay as written.
- A registry address with credentials or an IPv6 host isn't accepted as plain.
- When several things run at once and more than one fails, the first in order is reported, not the first in time.
- Texts are cut by characters, not UTF-16 units, and an agent's captured stdout and stderr are limited to 8 MiB each.
- Ages are rounded from exact milliseconds.
- Costs are whole millionths of a dollar, rounded once per model.

## The gate

- A `.` key at the top of npm's `overrides` is reported as unrecorded in the floors.
- npm archives are checked against their SHA-512 before they're unpacked.
- `candidates` writes its JSON with its keys in one fixed order.
- `npm-signatures` drops npm's last blank line.
- A comparison that can't evaluate the cooldown fails, so no report says it wasn't evaluated.
- `install-scanner` takes the place of the original's script.
- The gate and the tools' cleanup stop on unreadable files or invalid exception entries. If the tools can read the exceptions but can't safely edit them in place, they skip the cleanup and log why.

Two limits of the original's gate are here too, and [its security model](https://github.com/leanish/leanish-development/blob/eb8dd9d/docs/security-model.md#the-ci-gate) explains them. A pull request that changes the Gradle build, or a plugin that the build runs, can falsify both inventories. And a pull request can narrow its own coverage, for example by dropping a lockfile or a build from the gate's configuration. So a person has to review those changes.

## `bump-it` and `secure-it`

- Plans can be read by either implementation, but their digests differ.
- With no Node, a compressed plan can't be read, and that's a failure.
- GitHub credentials are only sent to `https://github.com/` addresses.
- The advisory cache is always on, and only keeps answers of one page.
- The scanner is only installed once its hash matches. The state folder can't go through a broken link.
- npm runs in a sandbox with the whole exported copy. Of Gradle, only `./gradlew` does.
- `CODEX_HOME` has to be an absolute path. An unreadable login entry keeps the run's own home.
- The agent gets its input as YAML of the same content, not the same bytes. For a floor's removal, it also gets the files that the tool wrote.
- A review prepares its branch once, with the merge, instead of twice.
- An issue or PR that stopped being ours between two reads is left alone.
- In `secure-it`: a hold has either its evidence or why there's none, not both. A plan has no `malware` field and always has its lists. Compact JSON files stay compact when rewritten. The final report leaves out empty lists and the PR's `number`, and doesn't repeat a single unit's result. Being rate limited is a failure like any other.
- Some notes, issue texts and failures are worded a little differently.

## `setup` and running on a Mac

- Docker has to be running: the programs only run on Linux.
- It installs this repository's releases, in `~/.local/share/leanish/rattle-releases`. It checks each program's SHA-256 as GitHub gives it, where the original runs `npm ci`. There are no release candidates.
- A configuration's lock that a dead process left has to be removed by hand.
- What it adds to a configuration is written in one line, and a new configuration has our own layout.
- A caller of the gate whose `uses` isn't in a block of its own has to be moved by hand.
