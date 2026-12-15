# POP OCR assets

Files are served from this directory when the user requests recognition. Camera frames are passed from canvas to the local worker. The application sets cacheMethod to none and does not serialize the photograph into application storage.

| npm distribution | Files used | License information |
| --- | --- | --- |
| tesseract.js 6.0.1 (naptha/tesseract.js) | dist/tesseract.esm.min.js and dist/worker.min.js | Apache-2.0, LICENSE.md and bundled dependency notices |
| tesseract.js-core 6.0.0 (naptha/tesseract.js-core) | tesseract-core-lstm.wasm.js, including its WebAssembly payload | Apache-2.0, LICENSE |
| @tesseract.js-data/jpn and @tesseract.js-data/eng 1.0.0 (naptha/tessdata) | 4.0.0_best_int/jpn.traineddata.gz and eng.traineddata.gz | npm package manifests declare MIT. The upstream Tesseract trained models use Apache-2.0. |

[Runtime](https://github.com/naptha/tesseract.js/tree/v6.0.1) · [Core](https://github.com/naptha/tesseract.js-core) · [Model distribution](https://github.com/naptha/tessdata) · [Upstream model license](https://github.com/tesseract-ocr/tessdata_best/blob/main/LICENSE)
