# Branching Model

The branch structure for FormBlocks. The project is maintained by its owner and co-owner with agents doing much of the work, so the process is light: one protected release branch, short-lived work branches, and every change landing through a pull request merged with a merge commit.

## The branches

```
main ──────●──────────●──────────●──────── protected, always releasable, tagged v*.*.*
            \        /  \        /
             fix/...      feat/...           work branches, short-lived,
                                             deleted after merge
```

| Branch | Role | Rules |
|---|---|---|
| `main` | The release branch, releasable at any commit | Protected. Every change arrives as a pull request. No force-push. Releases are tagged `vX.Y.Z` on main by formcompiler's draft release. |
| `feat/<topic>-<x.y.z>` | New capability | Branch from `main`, pull request back to `main`. |
| `fix/<topic>-<x.y.z>` | Bug fix | Branch from `main`, pull request back to `main`. |
| `docs/<topic>` | README, wiki, manual, spec wording | Branch from `main`, pull request back to `main`. |
| `chore/<topic>` | Tooling, scripts, dependencies, CI | Branch from `main`, pull request back to `main`. |
| `compile_vX.Y.Z` | Reserved for formcompiler | Created or moved only by `formai-build`. Never create or push one by hand. |

Recent examples from the history: `feat/android-suite-0.25.0`, `feat/manuals-and-editing-0.24.0`, `fix/dat-uv-and-0.24-reports`.

## Workflow

1. `git switch main && git pull`, then `git switch -c feat/<topic>-<x.y.z>`.
2. Read the `HASHOUT_LOG.md` beside the code you change, make hand-made single-region edits, and add a log entry in the same commit.
3. Commit in small steps with Conventional Commits and the version in the summary. No attribution lines; no emoji. nodemode-ai's own work has one author and committer, `nodemode-ai <mackin@nodemode.ai>`; a contributor, and any chat or agent working for one, commits under the contributor's own name and GitHub email, and nobody else's commits are re-authored, re-signed, squashed or rebased.
4. The last commit of a release branch is `chore(release): version x.y.z (x.y.z)`, moving every version site together (listed in the wiki's Releasing page and `docs/RELEASE.md`).
5. For nodemode-ai's own work, `fpush` signs the commits, opens the pull request into `main` and merges it with a **merge commit** once `ci.yml` passes. Never squash and never rebase-merge.
6. Delete the branch after the merge.

## Versioning and tags

Versions are `x.yy.z`: the first and last number one digit, the middle 0 to 99. Tags read `v` then three dot-separated integers, always with dots (`v0.26.0`). Tags live on `main` only and come from the draft release formcompiler opens after `formai-build` starts it.

## GitHub protection settings

Set once in the GitHub UI under Settings, Branches (or a ruleset):

- Default branch: `main`
- `main`: require a pull request, require the `ci` jobs (`frontend`, `backend`, `scripts`, `desktop`, `agents`), allow merge commits only, block force pushes, block deletions

## The wiki

Edit pages in `.docs/wiki/` on a `docs/*` branch. `.github/workflows/wiki.yml` publishes the folder to the GitHub wiki on every push to `main` that touches it. The GitHub wiki needs one page created by hand once before the first publish.
