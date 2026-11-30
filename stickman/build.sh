#!/usr/bin/env bash
# Rebuilds the 21 s stickman + banana video: 4K frames at 60 fps, synthesized sound effects
# and the "You what?" meme clip for the banana's line.
# usage: ./build.sh <you_what_clip.mp4> [vertical|wide] [work_dir]
#   vertical = 2160x3840 YouTube Shorts version (default), wide = 3840x2160
set -euo pipefail
cd "$(dirname "$0")"
MEME="$1"
LAYOUT="${2:-vertical}"
WORK="${3:-$(mktemp -d)}"
FRAMES="$WORK/frames"
mkdir -p "$FRAMES"

ffmpeg -y -loglevel error -i "$MEME" -vn -ac 1 -ar 48000 -c:a pcm_s16le "$WORK/youwhat.wav"
node render.js events events.json --layout="$LAYOUT"
python3 audio.py events.json "$WORK/audio.wav" "$WORK/youwhat.wav"

# 1260 frames (21 s) split over three render workers
node render.js frames "$FRAMES" 0 420 2 8 --layout="$LAYOUT" &
node render.js frames "$FRAMES" 420 840 2 8 --layout="$LAYOUT" &
node render.js frames "$FRAMES" 840 1260 2 8 --layout="$LAYOUT" &
wait

OUT="stickman-banana-$LAYOUT-4k.mp4"
ffmpeg -y -loglevel error -framerate 60 -i "$FRAMES/f%04d.png" -i "$WORK/audio.wav" \
  -c:v libx264 -preset slow -crf 16 -tune animation -pix_fmt yuv420p -profile:v high -level 5.2 \
  -c:a aac -b:a 320k -shortest -movflags +faststart "$OUT"
echo "wrote $(pwd)/$OUT"
