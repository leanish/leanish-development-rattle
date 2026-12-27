# How it was checked against the original

On 2026-12-25, against [`eb8dd9d`](https://github.com/leanish/leanish-development/commit/eb8dd9d), on `main` after v0.12.2. These are runs of both programs over the same input at the same time, with the real network. They aren't a proof, and nothing repeats them automatically.

**The gate**, on an Apple silicon Mac, over two synthetic repositories and local clones of three real ones, with npm, Gradle and GitHub Actions between them: `compare`, `scan`, `candidates` with both rules, `gradle-inventory`, `cooldown` and `npm-signatures`. The output, the reports and the exit codes were the same, except for [what differs on purpose](differences.md).

**`bump-it` and `secure-it`**, whole, with [`tests/whole/run.sh`](../tests/whole/run.sh): the real npm, Gradle and git, Claude Haiku as the coding agent, and a stand-in for GitHub's writes.

| Case | Result in both |
|---|---|
| A routine upgrade and three majors, npm and Actions | The same four PRs |
| The same with Gradle and its wrapper | The same four PRs, two majors deferred |
| A major that breaks the code (`lru-cache` 6 to 11) | The agent adapted the code the same way, in one PR |
| A major that brings a vulnerability | Refused, with no PR |
| Security fixes in npm, and in npm with Gradle | The same issues and PRs |
| A second run | Nothing new: what's open is recognized |
| A review with green checks | The PRs become ready |
| Reviews with red checks | Two attempts to adapt, then the PR is closed and its branch deleted |

The commits' contents, the plans and the tables of the PRs were the same. What the agent writes differs from run to run, and so do the signatures and the plans' digests. The port took between 1.2 and 3 times as long. With nothing to do, its published programs take 7 seconds and the original 4.

**[The reusable workflow](../.github/workflows/supply-chain.yml)**, in this repository: a scan of `main`, and four PRs against a small npm and Gradle project. [One passes](https://github.com/leanish/leanish-development-rattle/pull/3), [one adds vulnerabilities and fails](https://github.com/leanish/leanish-development-rattle/pull/4), [one has an unreadable lockfile and doesn't complete](https://github.com/leanish/leanish-development-rattle/pull/5), and [one is right but has to wait for the cooldown](https://github.com/leanish/leanish-development-rattle/pull/6).

**`setup`**, on the same Mac with an empty home: `doctor`, `release` (it installed v0.1.0 and recognized it the second time) and `configure`.

Interrupting `bump-it` while its agent works ends with code 130 and leaves no agent, container or PR behind.

**Not run for real:**

- Codex as the coding agent, and secrets in the real Keychain
- the rest of `setup`: enrolling tokens, adopting the gate and its schedules
- taking a young security fix early, and removing a floor that's no longer needed
- `bump-it` and `secure-it` writing to the real GitHub
