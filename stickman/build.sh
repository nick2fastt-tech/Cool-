#!/usr/bin/env bash
# Rebuilds stickman-shooter-4k.mp4 from scratch: 360 frames at 3840x2160 / 60 fps + synthesized audio.
# usage: ./build.sh [work_dir]
set -euo pipefail
cd "$(dirname "$0")"
WORK="${1:-$(mktemp -d)}"
FRAMES="$WORK/frames"
mkdir -p "$FRAMES"

node render.js events events.json
python3 audio.py events.json "$WORK/audio.wav"

# three render workers in parallel
node render.js frames "$FRAMES" 0 120 2 8 &
node render.js frames "$FRAMES" 120 240 2 8 &
node render.js frames "$FRAMES" 240 360 2 8 &
wait

ffmpeg -y -loglevel error -framerate 60 -i "$FRAMES/f%04d.png" -i "$WORK/audio.wav" \
  -c:v libx264 -preset slow -crf 14 -tune animation -pix_fmt yuv420p -profile:v high -level 5.2 \
  -c:a aac -b:a 320k -shortest -movflags +faststart stickman-shooter-4k.mp4
echo "wrote $(pwd)/stickman-shooter-4k.mp4"
