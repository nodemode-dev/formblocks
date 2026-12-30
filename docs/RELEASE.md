# Releasing FormBlocks

Nothing in this repository pushes, signs or publishes a release. The family's compiler, formcompiler, builds every release from the registry entry; an owner publishes it.

## The pieces

| Piece | Where | Who runs it |
| --- | --- | --- |
| Application release (macOS app and disk image, Windows installers, AppImage, deb, rpm, `SHA256SUMS.txt`) | formcompiler, from `apps/formblocks.json` | formcompiler, after `ci.yml` passed on a `compile_vX.Y.Z` branch |
| `form-app.json` and `formblocks-skills-vX.Y.Z.zip` | formcompiler, from this checkout at the release commit | formcompiler, beside the installers |
| iPhone and iPad app | not in a release: a person builds it with `./formblocks ios` and Xcode (`docs/ios/BUILD.md`). The `ios` workflow checks that it compiles, unsigned | an owner, by hand under Actions; it never starts by itself |
| Registry entry and portal row | `apps/formblocks.json`, `apps/products-row.json` | copied by an owner into formcompiler and the portal on approval |

## A release, step by step

1. Bump the version by hand at every site in one commit: `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` (the shell's own package), `frontend/package.json`, `frontend/package-lock.json` (both fields), `frontend/src/version.ts`, `backend/app/__init__.py`, the version badge and the status badge (`status-Live%20--%20vX.Y.Z`) of `README.md`, and a new `## X.Y.Z` section at the top of `CHANGELOG.md`. A version is three numbers `x.yy.z`: the first and last one digit, the middle 0 to 99; after 0.9.9 comes 0.10.0. `ios/` holds no version: `./formblocks ios` gives Xcode the version of this checkout.
2. Write the changelog section plainly: what changed for the person, then what changed for developers. formcompiler publishes it as the release notes, so the section is written in the words of someone using the app, one change to a bullet, saying what happens now and, for a fix, what went wrong before. It names nothing private, no machine, person, token, bucket or project, and holds no emoji, no long dash and no attribution line. Say what was run for the version and what was not.
3. The release commit comes last on the branch, with the subject `chore(release): version x.y.z (x.y.z)`, and it moves every version site, because the build is made from the version found on `main` after the merge. Land the branch through a pull request with a merge commit, never a squash or a rebase, so each commit stays; `ci.yml` must pass first. Times written anywhere are US Eastern.
4. An owner starts the build, after checking the merged commit; nobody else creates, moves or pushes a `compile_vX.Y.Z` branch or starts the release workflow by hand. formcompiler creates `compile_vX.Y.Z` at that commit, checks that the version file names the version and that `ci.yml` passed, and runs on each runner, from the root of a fresh checkout:

   ```
   ./formblocks install --lite
   ./formblocks install-desktop
   ./formblocks desktop build --config <file>
   ```

   (On Windows the same in Git Bash; `windows_shell: "cmd"` in the entry switches to `formblocks.bat`.) These three run with no question asked and fail with a non-zero exit when they fail.
5. formcompiler signs the installers, makes a draft release tagged `vX.Y.Z` on this repository, and an owner publishes it.
6. After the build, the release page gets its "What's new" text and a table saying which file is for which computer. The notes cover everything since the last version people could download, not only the last version number; a version that was never published is folded in and the first sentence says so. They use the headings New, Improved, Changed, Fixed, Removed, Known issues and Under the hood, in that order, leaving out any that is empty, and say nothing about a weakness that is still open. They claim only what the changelog and the commits of that range say, and never that something was tested unless the repository says so. The table of files, the line saying what the computer needs and the checksums are made from the files really on the release, not written by hand. Pages for a version already published can be corrected afterwards.

## Secrets

This repository holds no signing key, certificate or release token, and its workflows must never be given one. `setup/freeze_backend` signs the frozen engine on macOS with `APPLE_SIGNING_IDENTITY` when formcompiler sets it, and ad hoc otherwise; that is the only signing step here.

## Before the first release

- The desktop bundle takes the app's icons from `src-tauri/icons`, made from the owner's art in `assets/app-icon/`; nobody redraws them. Check that they are present and unchanged.
- A desktop build has been made and run on each system the release names. Until then the release page says which systems it was not run on. Linux x64: formcompiler's three calls have been run from a fresh clone of the 0.7.0 branch with the entry's `tauri_config` (an uncompressed rpm), unsigned, and the deb, the rpm and the AppImage each started, drew the window and the sample car, and ended with nothing left running (`src-tauri/HASHOUT_LOG.md`). macOS and Windows: not built yet; the `desktop` job of `ci.yml` installs, freezes the engine and type-checks the shell on both for every push, and the shell's log lists what the first Mac and Windows runs must look at.
- Linux on arm64, such as Debian on an ARM computer (issue 51), is not in the entry's `platforms`, so no release has it. Nothing in this repository stands in its way: checked for 0.40.0, every package of `backend/requirements.txt` comes ready made for 64-bit ARM Linux, and no script or bundle setting names a processor. It has not been built or run. To release it, formcompiler needs an arm64 Linux runner, and then `linux-arm64` goes into `apps/formblocks.json`. Until then a person with such a computer can run `./formblocks install`, `./formblocks install-desktop` and `./formblocks desktop build` on it.
- The installed app carries `LICENSE` and `NOTICE.md` beside the engine, so the licence and the parts library's attribution travel with every installer.
- The app installs and starts on macOS, Windows and Linux from the installers of the family's candidate build.
- No installer, release asset or extra carries any part of the LDraw Parts Library. A release is checked for it: the frozen engine and the bundle hold no `parts/`, `p/` or `LDConfig.ldr`. The person fetches the library after consent on first run, or points FormBlocks at a copy they have.
- `.fblk` is added to formcompiler's registry of project files, and the owner has approved the trademark notice in `README.md` and `NOTICE.md` and the "instead of" line.
