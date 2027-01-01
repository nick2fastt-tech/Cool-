#!/bin/bash
# Movie 2: sound of every scene, music, the whole sound track, credits, all parts joined to one file. Steps that are done are skipped.  movie2.sh <python> [sound|join]
cd "$(dirname "$0")/../.."; PY=$1; DO=${2:-all}; export MOVIE=2; V=${V:-b}; E=${E:-build/film/enc_two}; say() { echo "$(date -u +%H:%M:%S) $*"; }
A="ruin took title2 bye mars ring brief suits fort zerog cage prisma frame bridge plot boo split start voyage planet behemoth call grab bombs dog alone rescue last1 last2 last3 newyear wash mars2 party"; Z="wish mask"; M="nice -n 5 $PY mix.py"
if [ $DO != join ]; then
  mix1() { for s in "$@"; do [ -f build/film/cues/$s.json ] || { say "no cue list: $s"; continue; }; if [ ! -f build/film/mix/${s}_f.wav ] || [ build/film/cues/$s.json -nt build/film/mix/${s}_f.wav ]; then (cd tools/film/sound; $M scene $s); fi; done; }
  set -- $A $Z; one=(); two=(); for s in "$@"; do [ ${#one[@]} -gt ${#two[@]} ] && two+=($s) || one+=($s); done; mix1 "${one[@]}" & mix1 "${two[@]}" & wait; say scenes mixed
  (cd tools/film/sound; $M music 0 3 & $M music 1 3 & $M music 2 3 & wait); say music ready; (cd tools/film/sound; $M film $V); say sound track ready
fi
[ $DO = sound ] && exit
for s in $A endroll1 endroll1x endroll2$V endroll3 $Z; do echo "file '$PWD/$E/$s.mp4'"; done > $E/list.txt; for f in $(cut -d"'" -f2 $E/list.txt); do while [ ! -f $f ]; do sleep 5; done; done
o=${O:-output/Battle_Wars_Soul_Stealers_Annihilation.mp4}; ffmpeg -loglevel error -y -f concat -safe 0 -i $E/list.txt -i build/film/mix/film2_$V.wav -map 0:v -map 1:a -c:v copy -tag:v hvc1 -c:a aac -b:a ${AB:-160k} -movflags +faststart "$o"; say "MOVIE 2 READY $o $(stat -c %s "$o") bytes (limit 419430400) $(ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of csv=p=0 "$o" | paste -sd' ')"
