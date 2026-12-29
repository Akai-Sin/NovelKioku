# Third-party notices

[Project license](../LICENSE) · [Documentation map](README.md) · [Release review](phases/12-release/phase-12-production-release.md#122--production-readiness)

The [lockfile](../pnpm-lock.yaml) identifies dependency revisions. These notices cover the components below. Review platform-specific binaries, bundled dependencies, content and artwork independently before redistribution.

## ZIP archives

The application uses [zip.js](https://github.com/gildas-lormeau/zip.js) for EPUB processing. Retain the [BSD notice and terms](zip-js-LICENSE.txt).

## Browser compatibility data

[caniuse-lite](https://github.com/browserslist/caniuse-lite) provides compressed data from [Can I use](https://caniuse.com/) by Alexis Deveria and contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). NovelKioku consumes the packaged compatibility data in its toolchain.

## Native images

[sharp](https://github.com/lovell/sharp) uses [libvips](https://github.com/libvips/libvips). The inspected Windows native package declares Apache-2.0 AND LGPL-3.0-or-later. Preserve its supplied terms. Check the target platform's actual native payload, corresponding source and replacement or relinking arrangements before distributing binaries. A Windows inventory does not identify the hosted Linux payload.

### Build inventory

After Next.js completes, [the inventory script](../scripts/build-inventory.ts) reads the resolved direct dependencies and the package files referenced by Next.js server output traces. Inspect `.next/library-inventory.json` locally or the corresponding Vercel build log for the exact deployment. The file is outside the public directory. The log uses these records.

| Record | Scope |
| --- | --- |
| NK_PACKAGE | Installed name, version, declared license, direct dependency and traced package flags |
| NK_NATIVE | Traced native file basename, owning package and SHA-256 |
| NK_INVENTORY | Build platform and architecture, trace and inventory counts and SHA-256 of the compact JSON |

A direct dependency may be bundled into JavaScript without a separate traced file. Traces identify Next.js build inputs to server packaging. They cannot enumerate code embedded by a bundler or prove a provider made no later changes. Review platform-specific notices and release evidence separately. Keep production builds and promotions manual.

The [operator check](../TESTING.md#runtime-inventory) samples the physical node_modules tree in the running proxy, page and API functions. It counts skipped symbolic links, collects unique declared package names and versions and hashes recognized native files. Each loaded probe instance samples at most once. Scans stop above 50,000 entries, 96 MiB of selected inputs or a 1 MiB manifest. Failure reports only an incomplete marker. No inventory is sent to the browser. This does not identify linked targets outside the tree, the provider runtime, every embedded dependency or code loaded on other routes.

### Linux image dependencies

The [cover processor](../src/infrastructure/postgres/story-cover.ts) imports [sharp](https://github.com/lovell/sharp/tree/v0.35.5). The Linux x64 and ARM64 packages reviewed against the [deployed lockfile](https://github.com/Akai-Sin/NovelKioku/blob/297d4daedc3a1976d37b5c389f36f8a237cdc5e7/pnpm-lock.yaml) have these upstream references.

| Component | Package declaration | Source and notices |
| --- | --- | --- |
| sharp and platform binding 0.35.5 | Apache-2.0 | [License](https://github.com/lovell/sharp/blob/v0.35.5/LICENSE) and [release](https://github.com/lovell/sharp/releases/tag/v0.35.5) |
| @img/sharp-libvips Linux packages 1.3.4 | LGPL-3.0-or-later | [Build scripts](https://github.com/lovell/sharp-libvips/tree/v1.3.4), [component versions](https://github.com/lovell/sharp-libvips/blob/v1.3.4/versions.properties) and [third-party notices](https://github.com/lovell/sharp-libvips/blob/v1.3.4/THIRD-PARTY-NOTICES.md) |
| libvips 8.18.7 within that bundle | See the upstream terms for the individual component | [Source](https://github.com/libvips/libvips/tree/v8.18.7) and [license](https://github.com/libvips/libvips/blob/v8.18.7/LICENSE) |

Both libvips archives contain a shared library and component inventory. The libvips npm archives reviewed did not include a standalone license file. Retain the upstream notices alongside the review. Neither the lockfile nor these references identify which files a hosting platform included. See the [deployment review](../PROJECT_STATUS.md#deployment-review).

## React and React DOM

MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Next.js

The MIT License (MIT)

Copyright (c) 2025 Vercel, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
