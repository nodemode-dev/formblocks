# Releasing

Nothing in this repository pushes, signs or publishes a release. formcompiler (the nodemode-dev/formcompiler repository) builds every release from its registry entry for FormBlocks (kept here as `apps/formblocks.json`), after `ci.yml` has passed on the release commit. `docs/RELEASE.md` is the repository's own step by step; this page is the summary.

## The flow

1. **The release commit.** The last commit of the branch moves every version site together: `chore(release): version x.y.z (x.y.z)`. `CHANGELOG.md` gets a new `## vX.Y.Z · date` section written for the person using the app, saying what was run and what was not; formcompiler publishes it as the release notes.
2. **The pull request.** `fpush` signs the commits, opens the pull request and merges it with a merge commit once `ci.yml` passes. Never squash or rebase.
3. **The build.** The owner runs `formai-build`. It offers FormBlocks when the version on `main` is new and, after the owner types `BUILD`, creates or moves `compile_vX.Y.Z` to main's head, which starts formcompiler's release. Nobody else creates or pushes a `compile_v*` branch.
4. **What formcompiler builds.** Desktop builds for `macos-arm64`, `macos-x64`, `linux-x64` and `windows-x64` in contract mode, from a fresh checkout: `./formblocks install --lite`, `./formblocks install-desktop`, `./formblocks desktop build --config <file>` (Windows in Git Bash). The installers are signed by formcompiler; `setup/freeze_backend` signs the frozen engine on macOS with `APPLE_SIGNING_IDENTITY` when set. The **experimental android extra** runs `setup/build_android "$FORMCOMPILER_VERSION"` with Python 3.13 and Java 17 and attaches `release-dist/*.apk` · see [[Android]]. formcompiler also ships a form-app.json file and a skills zip beside the installers.
5. **Publish.** An owner reviews the draft `vX.Y.Z` release and publishes it.

The iPhone and iPad app is in no release. The `ios` workflow (`.github/workflows/ios.yml`) builds it unsigned to check that it compiles; it starts only by hand, under Actions, and blocks nothing · see [[iOS]].

## Version sites

From the last release commit (`git show --stat 2fae4ff`) and `docs/RELEASE.md`:

| Site | Field |
|---|---|
| `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` | The shell's version (the lockfile's own package) |
| `frontend/package.json`, `frontend/package-lock.json` | `version` (both lockfile fields) |
| `frontend/src/version.ts` | `VERSION` |
| `backend/app/__init__.py` | `__version__` |
| `README.md` | The version badge and the status badge (`status-Live%20--%20vX.Y.Z`) |
| `CHANGELOG.md` | The new section |

`ios/` is not a version site: nothing in it holds a number, `./formblocks ios` gives Xcode the version of this checkout. `docs/ios/BUILD.md` names the version once, in its note that the app has not been compiled; take that note away after a real build.

A version is three numbers `x.yy.z`: the first and last one digit, the middle 0 to 99; after 0.9.9 comes 0.10.0.

## Checks before a release

- No installer, release asset or extra carries any part of the LDraw Parts Library.
- The installed app carries `LICENSE`, `NOTICE.md` and the licence texts in `src-tauri/licenses/`.
- `./formblocks agents check` passes, so the skills zip and the manifest are current.

## Related

[[Development-Workflow]] · [[Desktop-Shell]] · [[Android]] · [[iOS]] · [[Building]]
