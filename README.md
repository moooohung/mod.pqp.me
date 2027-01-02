# mod.pqp.me

The site at https://mod.pqp.me: a static showcase and in-browser trial for game mods. Four pages: `/` (the three mods), `/cards` (sts2-pqp-ai-guide), `/navi` (PqpNavi) and `/arms` (pqp-ZagreusArms).

## Run and Build

```powershell
npm install
npm run dev
npm run build
npm run preview
```

- npm run dev: local Vite dev server.
- npm run build: type-check (tsc --noEmit) and production build into dist/.
- npm run preview: serve dist/ locally at http://127.0.0.1:4173.

Before dev and build, scripts/prepare.mjs cuts the page fonts (public/assets/fonts) to the characters in src/, build/ and public/data/sts2-names.json, and writes the card numbers into src/generated/.

## Deploy

```powershell
$env:MOD_SITE_SSH = '<user>@<server>'
$env:MOD_SITE_KEY = '<key file>'        # when it is not one of ssh's own
npm run deploy                          # npm run build, then scripts/deploy.mjs
```

mod.pqp.me is served by Caddy on the same server as the other pqp.me sites, behind Cloudflare, so its visits are in the same access logs. scripts/deploy.mjs sends dist/ to /srv/pqp/mod and keeps the folder before it as /srv/pqp/mod.previous; to go back, swap the two names. deploy/mod.pqp.me.caddy is the site's block in the server's configuration and sets the response headers: files under /hashed/ carry a content hash in their name and are cached for a year, everything else is revalidated. /cards, /navi and /arms are the addresses; the .html ones redirect to them, and unknown paths answer 404.

## Rebuilding the WASM and Data

The corresponding source of both served WASM files is in wasm/:

- wasm/sts2/engine.patch: the browser decision API, lock/toolchain pins and replay fix applied on top of `moooohung/sts2-pqp-ai-guide` at commit `6ffe8ac5599f0a5d9381f3bc53586792412a32b9` (`engine/`). `node wasm/build.mjs` fetches that commit into `wasm/sts2/source` (gitignored) and applies the patch.
- wasm/pqpnavi: the `pqpnavi_wasm` binding crate and `pqpnavi.patch` applied on top of `moooohung/pqpnavi` tag `v0.2.0` (commit `0238674bfbc1f36d59434fc0c78387b7bdfb1e70`). `node wasm/build.mjs` fetches that commit into `wasm/pqpnavi/source` (gitignored) and applies the patch (AGPL-3.0-or-later).

Building needs rustup (each folder pins its toolchain), Node, and wasm-bindgen CLI 0.2.132 on PATH or named by WASM_BINDGEN:

```powershell
node wasm/build.mjs                     # writes public/wasm/sts2 and public/wasm/pqpnavi
node wasm/build.mjs <out folder> sts2   # one package, somewhere else
```

CARGO_TARGET_DIR selects the build folder. For STS2 the script then runs wasm-opt -O3 from Binaryen version_134.a (Windows archive, SHA-256 checked, downloaded on first use). The script prints each file's size and SHA-256. Two builds from different folders on one Windows machine gave identical files.

STS2 names (titles only, Korean and English, from an installed copy of the game):

```powershell
node scripts/extract-names.mjs <SlayTheSpire2.pck> wasm/sts2/source/crates/sim/src/run/events/native_identity.rs
```

## Editing Page Text

Every visible sentence is in src/i18n/ko.ts and src/i18n/en.ts. The page bodies in src/design/*.html mark their text with data-t (text) and data-ta (label), and the build writes the Korean strings into the markup. Game names come from public/data/sts2-names.json. A missing name is shown as a generic word and reported with console.warn; the known gap is the card DINGY_DAGGER, which has no title in the game files. Names, links and versions of the three mods are in src/data/mods.ts.

## WASM Modules and Data Sources

| Asset | Size (bytes) | Brotli 11 | Source |
| --- | ---: | ---: | --- |
| public/wasm/sts2/sts2_aiplay_bg.wasm | 10,877,020 | 1,993,925 | `moooohung/sts2-pqp-ai-guide` commit `6ffe8ac5599f0a5d9381f3bc53586792412a32b9` (`engine/`) + `wasm/sts2/engine.patch`, after wasm-opt -O3. Its obs_manifest.content matches the policy below. |
| public/data/sts2-policy.safetensors | 5,315,740 | 4,808,441 | https://sts.pqp.me/api/aiplay/policy/weights/22bef00f5d0b96a522261916cc5c17dd95b372f923fa4901bdc0eb468c1ab822.safetensors (file SHA-256 22bef00f...1ab822; checkpoint native-cutover-36f7efa334ef5486d2649ef4072f7a17b90e136e.42100). |
| public/data/sts2-names.json | 113,576 | 32,376 | scripts/extract-names.mjs. |
| public/wasm/pqpnavi/pqpnavi_wasm_bg.wasm | 502,747 | 127,776 | `moooohung/pqpnavi` tag `v0.2.0` (`0238674bfbc1f36d59434fc0c78387b7bdfb1e70`) + `wasm/pqpnavi/pqpnavi.patch` + `wasm/pqpnavi` binding (SHA-256 `c75f70f43f0c46aabbd1dd12bf5c7a554f3c4e410fa8d2b4e5e108171eb7dcd7`). Adds `routeManeuvers` to place turns; leaves the native audio module (`voice.rs`) out of the wasm32 build via `--no-default-features`. |

The STS2 files load only on cards.html and the PqpNavi WASM only on navi.html.

## Real Mod Code vs. Simulated

- **cards.html**: the real Rust simulator and the real neural policy run in a Web Worker via WASM; the AI's move probabilities come from the loaded safetensors policy. The drawing of the fight is the site's own.
- **navi.html**: the real pqpnavi-core::guide cue logic and navpack .dlc parser run via WASM. The town, the car, the autopilot and the Korean speech fallback are browser-side simulations. A .dlc opened by the visitor is read inside the browser and never uploaded. GTA IV and experimental GTA 6 share this trial.
- **arms.html**: a browser illustration using original weapon models (fan work after the designs of Hades and Hades II by Supergiant Games, not affiliated); no Hades II or mod code runs there.

## PqpNavi Korean Voice Clips

The trial plays public/voices/pqpnavi-ko/`<phrase_id>`.mp3: 36 phrases (their words are `phrases` in src/i18n/ko.ts) and the chimes 61440 (arrival), 61441 (start of guidance) and 61442 (last call before a turn). The build lists the clips that exist, and the page requests only those. When a clip of an utterance is missing (and no .dlc pack is loaded) the page uses the browser's Korean speech synthesis (ko-KR). No KakaoNavi voice file is part of this repository.

## Content Security Policy (CSP)

The policy is in deploy/mod.pqp.me.caddy. It allows Cloudflare's analytics beacon (`https://static.cloudflareinsights.com` in `script-src` and `https://cloudflareinsights.com` in `connect-src`), injected by the zone settings. No other outside requests are made. If you switch STS2 policy loading to a remote endpoint (such as sts.pqp.me), add that origin to connect-src and ensure CORS allows GET.

## Licences and Source Links

| Mod | Version | Licence | Source |
| --- | --- | --- | --- |
| sts2-pqp-ai-guide | v0.4.0 | AGPL-3.0-or-later | https://github.com/moooohung/sts2-pqp-ai-guide (Steam Workshop 3829382996) |
| pqpnavi | v0.2.0 | AGPL-3.0-or-later | https://github.com/moooohung/pqpnavi (Demo: https://www.youtube.com/watch?v=3SXaSopyBGw) |
| pqp-ZagreusArms | not released | GPL-3.0 | https://github.com/moooohung/pqp-ZagreusArms |

AGPL-3.0-or-later mods (sts2-pqp-ai-guide, pqpnavi) include prominent links to their source repositories.

The served WASM is built from wasm/, not from the repositories in this table: it adds the browser bindings and the decision API, and the STS2 engine is newer than v0.4.0. The pages link that source next to the two mods (the `WASM` link, src/data/mods.ts), so this repository has to be public when the site is.

This site is AGPL-3.0-or-later (LICENSE). What comes from others is listed in public/third-party-notices.txt, served at /third-party-notices.txt; `node scripts/notices.mjs` writes it again (it needs cargo-about 0.9.3).
