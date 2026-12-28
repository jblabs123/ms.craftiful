background-removal.bin: silueta.onnx, a compact 8-bit U^2-Net background-removal model, Apache License 2.0, compressed with gzip.
Model: https://github.com/xuebinqin/U-2-Net  ONNX file: https://github.com/danielgatis/rembg/releases/tag/v0.0.0
Named .bin so that web servers do not unpack it on their own; web/src/design/cutout.worker.ts does that.
Runs in the buyer's browser; pictures are not sent to any outside service to be processed.
