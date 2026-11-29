# Vendored libraries

Served from `web/` like the rest of the app: nothing is loaded from a CDN at runtime.

## barcode-detector (the barcode scanner's backup reader)

- Library: [`barcode-detector`](https://github.com/Sec-ant/barcode-detector) **3.2.3**, MIT
  (`LICENSE-barcode-detector`). File: `dist/iife/ponyfill.js` from the npm package, unchanged. It registers
  `window.BarcodeDetectionAPI` and leaves the browser's own `BarcodeDetector` alone.
- Its reader: [`zxing-wasm`](https://github.com/Sec-ant/zxing-wasm) **3.1.6** (the version
  barcode-detector 3.2.3 depends on), MIT (`LICENSE-zxing-wasm`). File: `dist/reader/zxing_reader.wasm`,
  unchanged. SHA-256 `5003fb4b88c4fbd1fd518a2fd8c8ad365c519e183a08c03a322dddfea3cea84e`, which equals the
  `ZXING_WASM_SHA256` built into `ponyfill.js`.
- Used by `web/barcode.js` only when the browser has no `BarcodeDetector` with EAN-13 (iPhone Safari,
  Firefox, most desktops). `barcode.js` loads the script lazily and points `locateFile` at this folder, so
  the `.wasm` never comes from jsDelivr.

To update: `npm pack barcode-detector@<version>` and `npm pack zxing-wasm@<its dependency version>` in an
empty scratch folder, check the release is at least two weeks old, copy the two files above, compare the
`.wasm` SHA-256 with `ZXING_WASM_SHA256` in `ponyfill.js`, and update the versions here.
