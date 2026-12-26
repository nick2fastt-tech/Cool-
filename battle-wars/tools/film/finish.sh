#!/bin/bash
# Everything after the drawing: sound of every scene, music, credits, joining. Steps that are done are skipped.
cd "$(dirname "$0")/../.."; PY=$1; M="nice -n 5 $PY mix.py"; ALL="op1 op2 op3 op4 sky hq1 mall1 dusk clean blip mall2 fight1 low flight lair chase robot throne free deliver morning post"; say() { echo "$(date -u +%H:%M:%S) $*"; }
for s in $ALL; do while [ ! -f build/film/cues/$s.json ]; do sleep 3; done; if [ ! -f build/film/mix/${s}_f.wav ] || [ build/film/cues/$s.json -nt build/film/mix/${s}_f.wav ]; then (cd tools/film/sound; $M scene $s); fi; done; say scenes mixed
(cd tools/film/sound; $M music 0 2 & $M music 1 2 & wait); say music ready
for v in a b; do (cd tools/film/sound; $M film $v); done; say sound track ready
while [ ! -f build/film/out/cred_row/frames.txt ] || ls build/film/out/cred_*/*.part.mkv >/dev/null 2>&1 || [ "$(ls build/film/out/cred_row | grep -c '^[0-9]*\.mkv$')" -lt 3 ]; do sleep 5; done
for s in hq1 mall1 clean blip mall2 fight1 robot throne free deliver morning; do n=$(cat build/film/out/$s/frames.txt 2>/dev/null || echo 99999); while [ "$(ls build/film/out/$s 2>/dev/null | grep -c '^[0-9]*\.mkv$')" != "$(( (n + 239) / 240 ))" ]; do sleep 5; n=$(cat build/film/out/$s/frames.txt 2>/dev/null || echo 99999); done; done
$PY tools/film/stills.py; for v in a b; do [ -f build/film/out/credits_$v/000000.mkv ] || nice -n 5 $PY tools/film/credits.py $v; done; say credits ready
while ! grep -q "ALL ENCODED" tmp/encode.log; do sleep 5; done
for v in a b; do for s in $ALL; do [ $s = post ] && echo "file '$PWD/build/film/enc/credits_$v.mp4'"; echo "file '$PWD/build/film/enc/$s.mp4'"; done > build/film/enc/list_$v.txt; o=output/Battle_Wars_The_Longest_Christmas_Eve$([ $v = b ] && echo _own_music).mp4; ffmpeg -loglevel error -y -f concat -safe 0 -i build/film/enc/list_$v.txt -i build/film/mix/film_$v.wav -map 0:v -map 1:a -c:v copy -tag:v hvc1 -c:a aac -b:a 224k -movflags +faststart "$o"; say "$o $(stat -c %s "$o") bytes $(ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of csv=p=0 "$o" | paste -sd' ')"; done; say FILM READY
