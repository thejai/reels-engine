#!/usr/bin/env bash
# Generator 2.0, one-time setup: the free Hindi voice (Python). JavaScript parts come from "pnpm install".
set -euo pipefail
cd "$(dirname "$0")"
[ -e .venv ] || python3 -m venv .venv
.venv/bin/pip -q install "sherpa-onnx<2" numpy sympy
mkdir -p models
if [ ! -f models/kokoro-multi-lang-v1_0/model.onnx ]; then
  curl -fL --retry 4 -o models/k.tar.bz2 \
    https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2
  tar -xjf models/k.tar.bz2 -C models && rm models/k.tar.bz2
fi
command -v ffmpeg >/dev/null || { echo "Please install ffmpeg"; exit 1; }
echo "Generator 2.0 is ready"
