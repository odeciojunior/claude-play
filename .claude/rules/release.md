---
paths:
  - "docs/releases/**"
  - "docs/plans/**/publicacao.md"
  - "plugins/*/.claude-plugin/plugin.json"
  - "tools/gate/**"
---

# Releasing a plugin (as practiced for 2.13.0, 2.14.0 and 2.14.2)

- **Who decides:** push, tag and publication need the owner in person (DEC-015 of `docs/plans/roadmap-pos-2-10-4/decisions.md`); delegated agents never do them. Record the approval as a decision row with the tracker CLI, not by hand.
- **Branches:** work lives on a long-lived release branch (now `release/pos-2.16.0`; 2.16.0 is published); cards go on `feat/...` or `fix/...` branches merged `--no-ff` after their pre-merge gates. Remote `release/...` may sit ahead of `main`.
- **Candidate:** the commit `chore(<plugin>): versão <X>` (both version places, plus the version assertion test of `productivity-tools`) and the note `docs/releases/<date>-<plugin>-<X>.md` (sections "Como voltar", "Medição", "Compatibilidade"). Bump only when publishing: a delivery in progress that resumes on a new plugin version repeats its final review.
- **Rollback branch** `volta/<plugin>-<n>`: a child of the candidate holding the content of the previously published version, numbered with the next free patch above the candidate (2.13.0 got `2.13.1`, 2.14.0 got `2.14.1`, 2.14.2 got `2.14.3` because `2.14.1` was taken). Check that `git diff <published tag> <volta> -- plugins README.md` shows only the version number (`plugin.json`, the `README.md` row and, for `productivity-tools`, `flow.test.mjs`), and run the same gates on it. Rolling back means a fast-forward of `main` to it (owner), or a fix in a new patch.
- **Gates** on the candidate and on the rollback branch:
  - G2 to G7 of `docs/plans/pos-2-10-4-pre-merge-gates.json` through `plugins/productivity-tools/scripts/capture.mjs` (G7 is `tools/gate/isolated-run.mjs`, native, run by agents without the owner). Known limitation of G7: the host `/tmp` stays open on purpose, so a test inside it can still read, write and connect to sockets there.
  - `embed.mjs --check` on all 5 targets (G5 of the gates file runs it on the 5; see `.claude/rules/workflows-and-lib.md`).
  - G8 is the CI (`.github/workflows/tests.yml`, Linux and Windows, Node 24 and 26): after the owner's push, `node tools/gate/ci-status.mjs <sha>` exits 0 on the candidate SHA and on the rollback SHA. A local Windows run of the suite is optional, for cards that touch PATH, Git Bash or `.cmd`, and never at the same time as tests in WSL (port 48731).
  - An opus review of the whole candidate that says publish.
- **Privacy scan** before the first push: read the added lines of every commit (`git log -p origin/main..<candidate>`) for personal paths, private project names, session ids and secrets. If it finds anything, stop and ask the owner; history is not rewritten by default (DEC-055 published one such commit of 2.13.0 as is, by the owner's choice).
- **Order**, model script in `docs/plans/pos-2-10-4-E128/publicacao.md` (written for the older order): privacy scan; the owner pushes `release/...` and `volta/<plugin>-<n>`; `ci-status` green on both SHAs; `git fetch`; confirm `origin/main` is the expected SHA and the tag is absent; `git merge --ff-only <candidate>` on `main`; annotated tag `<plugin>--v<X>` (`git tag -a ... -m "<plugin> <X>"`); `git push --atomic origin main refs/tags/<tag>`.
- **After pushing:** `claude plugin marketplace update claude-play`, `claude plugin update <plugin>@claude-play`, then compare the cache folder with `git archive <tag> plugins/<plugin>` (only `.in_use` may differ). Record the publication with the tracker CLI (`release`, `log`, `set-status`).
- **Paid measurement** of a version needs a spend decision first (`.claude/rules/measure.md`); the owner may waive it before publishing and the lot then runs afterwards (as for 2.14.0).
