# Notices

FormBlocks
Copyright 2026 NodeAgentc, Inc.
https://github.com/nodemode-dev/formblocks

This product is licensed under the Apache License 2.0 (see `LICENSE`, SPDX `Apache-2.0`).

## Third-party works

Every dependency, binary, font or asset gets a row here before it lands, with its licence and where it is used.

The licence texts and copyright lines of everything the installers ship are in `src-tauri/licenses/` (`python.txt` for the engine, `npm.txt` for the window, `rust.txt` for the desktop shell), and every installer carries that folder beside this file. `setup/collect_licenses.py` writes them from the installed packages and the cargo registry; run it with the engine's venv after a dependency changes.

### Adapted from the Form family

FormBlocks was made from FormAnything's app template, which is FormCAD's skeleton with everything about drafting and modelling taken out. Every file it adapts comes from an Apache-2.0 family app.

| Work | Licence | Where |
| --- | --- | --- |
| FormCAD 0.31.0 (nodemode-dev/formCAD): the launcher, the setup scripts and their batch twins, the agents kit (`setup/agents.py`), the check workflow, the engine's entry, core layout and command registry, the root documents | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `formblocks`, `formblocks.bat`, `formblocks_oc_install`, `build_app`, `setup/`, `.github/workflows/ci.yml`, `backend/`, the root `.md` files |
| FormVis (nodemode-dev/formvis): the design tokens, theme boot, shell, splash and window state | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `frontend/`, `src-tauri/` |
| The family's shared agent dock module, copied unchanged and listed file by file in its `MANIFEST.json` | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `frontend/src/dock/` |
| FormMaterials, the family's shared material library, copied unchanged from FormShot (nodemode-dev/formshot): 2,978 presets, each a recipe and its picture, the engine and routes that draw them, and its window. The presets are recipes written for the Form apps in Patina's recipe language and copy nothing from Patina | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `backend/app/form_presets/`, `backend/app/form_patina.py`, `backend/app/form_patina_routes.py`, `frontend/src/patina/`; its words in other languages from FormShot in `frontend/src/ui/i18n/shared/` |

### Window (frontend)

| Work | Licence | Where |
| --- | --- | --- |
| @fontsource/inter 5.3.0, @fontsource/jetbrains-mono 5.3.0 | OFL-1.1 (fonts), MIT (package) | `frontend/package.json` |
| @tauri-apps/api 2.12.5 | Apache-2.0 OR MIT | `frontend/package.json` |
| @xterm/xterm 6.0.0, @xterm/addon-fit 0.11.0 | MIT, Copyright (c) 2017-2019 The xterm.js authors and others; the agent dock's terminal, loaded only when a tab opens | `frontend/package.json` |
| three 0.186.1 | MIT, Copyright 2010-2026 three.js authors; the 3D viewport and the part thumbnails | `frontend/package.json`, `frontend/src/view/` |
| @types/three 0.186.0 | MIT, from the DefinitelyTyped project; type declarations for three, development only and erased by the build | `frontend/package.json` (development) |
| @tauri-apps/cli 2.12.5, typescript 7.0.2, vite 8.3.5 | Apache-2.0 OR MIT, Apache-2.0, MIT | build tools, not shipped |

### Engine (backend)

| Work | Licence | Where |
| --- | --- | --- |
| fastapi 0.141.1 (with starlette and pydantic) | MIT (fastapi, pydantic), BSD-3-Clause (starlette) | `backend/requirements.txt` |
| uvicorn 0.53.0 with its standard extra (uvloop, httptools, watchfiles, websockets, python-dotenv, PyYAML) | BSD-3-Clause (uvicorn, websockets, python-dotenv), MIT OR Apache-2.0 (uvloop), MIT (httptools, watchfiles, PyYAML) | `backend/requirements.txt`; the built engine leaves out uvloop, watchfiles and PyYAML |
| pytest 9.2.0 and httpx 0.29.0 (with httpcore, iniconfig, pluggy, packaging), for the check workflow's tests only, never in a build | MIT (pytest, iniconfig, pluggy); BSD-3-Clause (httpx, httpcore); Apache-2.0 OR BSD-2-Clause (packaging) | `backend/requirements-dev.txt` |
| ptyprocess 0.7.0 | ISC; pure Python, the agent dock's pseudo-terminals on macOS and Linux | `backend/requirements.txt` (macOS and Linux only) |
| pywinpty 3.0.5 | MIT; the agent dock's pseudo-terminals on Windows | `backend/requirements.txt` (Windows only) |
| keyring 25.7.0 (with jaraco.classes, jaraco.functools, jaraco.context, more-itertools; SecretStorage and jeepney on Linux, pywin32-ctypes on Windows) | MIT (keyring, the jaraco packages, more-itertools, jeepney), BSD-3-Clause (SecretStorage, pywin32-ctypes); provider keys in the system keychain | `backend/requirements.txt`, `backend/app/core/form_secrets.py` |
| cryptography 51.0.1 (with cffi and pycparser) | Apache-2.0 OR BSD-3-Clause (cryptography, pycparser BSD-3-Clause, cffi MIT); the shared key store's AES-GCM file where no keychain answers | `backend/requirements.txt`, `backend/app/core/form_secrets.py` |
| The family's shared key store `form_secrets.py`, copied unchanged | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `backend/app/core/form_secrets.py` |
| numpy 2.5.4 | BSD-3-Clause; its Linux wheel carries OpenBLAS (BSD-3-Clause), libgfortran (GPL-3.0 with the GCC Runtime Library Exception) and libquadmath (LGPL-2.1) as separate, unmodified shared libraries in `numpy.libs`, replaceable by the user | `backend/requirements.txt`, the part meshes in `backend/app/mesh/` |
| Python, the interpreter and standard library the freeze carries (3.12 in formcompiler's build, by `toolchain.python` in `apps/formblocks.json`) | PSF-2.0 (Python Software Foundation License); its text is the first entry of `src-tauri/licenses/python.txt` | the frozen engine in `src-tauri/engine/` |
| PyInstaller 6.22.3 | GPL-2.0-or-later with the bootloader exception | build tool only; the exception covers the bootloader inside the frozen engine |

### Desktop shell

| Work | Licence | Where |
| --- | --- | --- |
| tauri 2.12.5, tauri-plugin-shell 2.6.0, tauri-plugin-single-instance 2.5.5, regex 1.13.1, serde 1.0.229, serde_json 1.0.154 | MIT OR Apache-2.0 | `src-tauri/Cargo.toml`, the versions as `src-tauri/Cargo.lock` holds them |
| tauri-plugin-dialog 2.8.4 | MIT OR Apache-2.0; the desktop's file dialogs for open, save and choosing a library folder, allowed to the window by `dialog:allow-open` and `dialog:allow-save` and called through `@tauri-apps/api` without its own JavaScript package | `src-tauri/Cargo.toml`, `src-tauri/capabilities/default.json`, `frontend/src/io/dialog.ts` |
| tauri-build 2.7.4 | MIT OR Apache-2.0; the shell's build script, not shipped | `src-tauri/Cargo.toml` (build dependency), exact version in `src-tauri/Cargo.lock` |
| windows-sys 0.61.2 (Windows) | MIT OR Apache-2.0 | `src-tauri/Cargo.toml` |
| objc2 0.6.5, objc2-app-kit 0.3.2 (macOS) | MIT (objc2), Zlib OR Apache-2.0 OR MIT (objc2-app-kit) | `src-tauri/Cargo.toml`, the versions as `src-tauri/Cargo.lock` holds them |

### Android app

The APK carries its own `THIRD-PARTY-NOTICES.txt`, written by `setup/notices_android.py` on every build from what is installed into it.

| Work | Licence | Where |
| --- | --- | --- |
| Chaquopy 17.2.0 and the CPython 3.13 runtime it embeds, with OpenSSL 3, SQLite 3, bzip2 1.0.8 and xz 5.4.6 | MIT (Chaquopy), PSF-2.0 (Python), Apache-2.0 (OpenSSL), public domain (SQLite), bzip2-1.0.6, 0BSD and public domain (xz) | `android/`, texts in `setup/licence_texts/android/` |
| AndroidX AppCompat 1.7.1, Activity 1.10.1 and WebKit 1.14.0; the Kotlin 2.2.21 standard library | Apache-2.0 | `android/app/build.gradle.kts` |
| numpy 1.26.2 from Chaquopy's repository, with chaquopy-openblas 0.2.20, chaquopy-libgfortran 4.9 and chaquopy-libcxx as separate shared libraries | BSD-3-Clause (numpy, OpenBLAS), GPL-3.0 with the GCC Runtime Library Exception (libgfortran), Apache-2.0 WITH LLVM-exception (libc++) | `backend/requirements_android.txt` |
| cryptography 42.0.8 and cffi 1.17.1 (with chaquopy-libffi 3.3), Chaquopy's Android builds | Apache-2.0 OR BSD-3-Clause (cryptography), MIT (cffi, libffi) | `backend/requirements_android.txt` |
| pydantic-core 2.50.5, built for Android by `setup/android_wheels.py`; wsproto 1.2.0 and the engine's other pure Python packages | MIT | `backend/requirements_android.txt` |
| The family's shared Android files `Termux.kt`, `EngineProvider.kt` and `SecretKey.kt`, copied unchanged but for the package line | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `android/app/src/main/java/ai/nodemode/formblocks/` |
| Builders adapted from FormCAD: `setup/android_wheels.py`, and the Android shell's layout from FormPDF's | Apache-2.0, Copyright 2026 NodeAgentc, Inc. | `setup/`, `android/` |

### iPhone and iPad app

The app carries its own `THIRD-PARTY-NOTICES.txt`, written by `setup/notices_ios.py` each time `./formblocks ios` runs. Every download is pinned by its SHA-256 in `setup/ios_wheels.py` and `backend/requirements_ios.txt`.

| Work | Licence | Where |
| --- | --- | --- |
| Python-Apple-support 3.13-b20: CPython 3.13.18 for iOS, with OpenSSL 3.5.10, libFFI 3.4.7, mpdecimal 4.0.0, bzip2 1.0.8 and xz 5.6.4 (SQLite and zlib are iOS' own) | MIT (the support package), PSF-2.0 (Python), Apache-2.0 (OpenSSL), MIT (libFFI), BSD-2-Clause (mpdecimal), bzip2-1.0.6, 0BSD (xz) | `setup/ios_wheels.py`, texts in `setup/licence_texts/ios/` and `setup/licence_texts/android/` |
| numpy 2.6.0rc1, the NumPy project's own iPhone wheel from PyPI, which uses iOS' Accelerate | BSD-3-Clause | `backend/requirements_ios.txt` |
| pydantic 2.14.3 with pydantic-core 2.50.4, built from PyPI's source by `setup/ios_wheels.py` with maturin 1.16.0 (MIT OR Apache-2.0, build tool only); a third party's ready-made iPhone wheel only when `--prebuilt` is given | MIT | `backend/requirements_ios.txt`, `setup/ios_wheels.py` |
| wsproto 1.2.0, click 8.5.1, keyring 25.7.0 with the jaraco packages and more-itertools, and the engine's other pure Python packages | MIT; BSD-3-Clause (click, starlette, uvicorn, idna); PSF-2.0 (typing-extensions) | `backend/requirements_ios.txt` |
| certifi 2026.11.20, used unedited: iOS gives Python no list of trusted certificates | MPL-2.0 | `backend/requirements_ios.txt`, `backend/formblocks_ios.py` |

### The app's own art

| Work | Licence | Where |
| --- | --- | --- |
| The FormBlocks icon and mark, drawn by the owner: the six originals as sent, and every size made from them by resampling, nothing redrawn | the owner's own work, Copyright 2026 NodeAgentc, Inc. | `assets/formblocks_icon.png`, `assets/app-icon/`, `src-tauri/icons/`, `frontend/public/favicon.png`, `favicon.ico`, `apple-touch-icon.png`, `mark.png` |
| A picture of the FormBlocks window with a small model, taken from the running app; the parts in it are drawn from the LDraw Parts Library, by its many authors, from library.ldraw.org, under CC BY 2.0 and CC BY 4.0 | the window: Apache-2.0 like the app; the parts drawn: CC BY 2.0 and CC BY 4.0 | `assets/screenshot.png` |

### The network that sharpens material pictures

| Work | Licence | Where |
| --- | --- | --- |
| The weights of Real-ESRGAN's general models `realesr-general-x4v3` and `realesr-general-wdn-x4v3` (github.com/xinntao/Real-ESRGAN, release v0.2.5.0), averaged and stored in half precision; the code that runs them is our own | BSD-3-Clause, Copyright (c) 2021, Xintao Wang; the text is in `LICENSE.txt` beside them | `backend/app/data/sharpen/` |

### Environments

| Work | Licence | Where |
| --- | --- | --- |
| 16 photographed environments from Poly Haven (polyhaven.com), at 8,192 by 4,096 pixels, by the photographers named one by one in `pack.json`, packed anew from the originals as a WebP picture and a small one for how bright each place is, with the small preview of each that FormCraft (nodemode-dev/formcraft) made from it; the choice of the 16 is FormCraft's | CC0 1.0; the licence and each source page are in `LICENSE.txt` and `pack.json` beside them | `backend/app/data/environments/` |

### Programs downloaded on request, never bundled

| Program | Licence | Where |
| --- | --- | --- |
| Patina 1.1.0 by Kim2091 (https://github.com/Kim2091/patina-toolset, commit 57d4a62) | Apache-2.0, with shape formulas by Inigo Quilez under MIT; its `LICENSE`, `NOTICE` and `THIRD_PARTY_NOTICES.md` are kept in the install | draws the materials of FormMaterials; its source is downloaded from GitHub into the Form apps' shared cache folder only when the person presses Download FormMaterials, compared with a pinned SHA-256 over the files kept, and run as a separate process. Its Blender worker (GPL-3.0-or-later) and its game-engine asset files are left out and never written to disk |
| uv 0.11.32 by Astral, with the CPython 3.13 it sets up for Patina (python-build-standalone) | uv: Apache-2.0 OR MIT; CPython: PSF-2.0 | part of the same download; uv is compared with a pinned SHA-256 and checks CPython itself |
| Patina's Python packages: numpy, scipy, pillow, wgpu (with wgpu-native), rendercanvas, xatlas, pydantic, pydantic-core, annotated-types, typing-extensions, typing-inspection, cffi, pycparser | BSD-3-Clause (numpy, scipy, pycparser), MIT-CMU (pillow), BSD-2-Clause (wgpu, rendercanvas), PSF-2.0 (typing-extensions), MIT-0 (cffi), MIT (the others) | part of the same download, from PyPI, checked by uv against the hashes in Patina's `uv.lock`; Remove FormMaterials deletes all of it |

### Data fetched by the person, never bundled

| Work | Licence | Where |
| --- | --- | --- |
| The LDraw Parts Library, by its many authors, from `https://library.ldraw.org/library/updates/complete.zip` | CC BY 2.0 and CC BY 4.0; each file's `!LICENSE` line says which applies, and `CAreadme.txt`, `CAlicense.txt` and `CAlicense4.txt` come with the library | fetched by the person on first run, after the consent the library card shows, into FormBlocks' data folder, or read in place from a folder the person already has; never in this repository, an installer or a release |

| The optional shadow library of connection data, by its authors, from `https://github.com/RolandMelkert/LDCadShadowLibrary/archive/HEAD.zip` | CC BY-SA 4.0, as its authors give it | only when the person fetches it after the consent its card shows, or chooses a folder of theirs; read unchanged, never passed on, never in this repository, an installer or a release. Third-party data that may lag behind the parts library or stop being maintained; FormBlocks gives no warranty for it |

FormBlocks shows this attribution in the About box and beside the download consent:

> Parts and colours: the LDraw Parts Library, by its many authors, from library.ldraw.org. Licensed under CC BY 2.0 and CC BY 4.0 (creativecommons.org/licenses/by/2.0 and creativecommons.org/licenses/by/4.0); each part's author and licence are in its own file, and CAreadme.txt is included with the library. FormBlocks draws the parts from these files and does not change them. LDraw is a trademark owned and licensed by the Estate of James Jessiman. FormBlocks is not made or endorsed by LDraw.org.

## Trademarks

LEGO, BrickLink and BrickLink Studio are either registered trademarks or trademarks of the LEGO Group in the United States and/or other countries. LDraw is a trademark owned and licensed by the Estate of James Jessiman. FormBlocks is not affiliated with or endorsed by the LEGO Group or by LDraw.org; the names describe file formats and compatibility only. They appear only in this file, the README's "instead of" line, `spec/PROVENANCE.md` (to name the public pages read) and the `alt_of` field of `apps/products-row.json` (what FormPortal shows the app is offered instead of), never in its code, commands or window.
