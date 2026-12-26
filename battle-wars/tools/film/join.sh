#!/bin/bash
# The end of the work: pictures for the credits, both credits, then both versions of the film.
cd "$(dirname "$0")/../.."; PY=$1; ALL="${ALL:-op1 op2 op3 op4 sky hq1 mall1 dusk clean blip mall2 fight1 low flight lair chase robot throne free deliver morning post base city home signal}"; VS=${VS:-a b}; say() { echo "$(date -u +%H:%M:%S) $*"; }
for f in hq1/000960 mall1/001440 clean/001920 blip/001680 mall2/000240 fight1/000240 robot/000240 throne/001440 free/000480 deliver/001200 morning/000960 cred_row/000000; do while [ ! -f build/film/out/$f.mkv ]; do sleep 5; done; done
$PY tools/film/stills.py; for v in $VS; do [ -f build/film/out/credits_$v/000000.mkv ] || nice -n 15 $PY tools/film/credits.py $v & done; wait; say credits ready
part() { local f=build/film/enc2/$1.mp4; [ -n "$FIRST" ] || [ ! -f $f ] && f=build/film/enc/$1.mp4; echo "file '$PWD/$f'"; }
for v in $VS; do for s in $ALL; do [ $s = post ] && part credits_$v; part $s; done > build/film/enc/list_$v.txt; done
for v in $VS; do for f in $(cut -d"'" -f2 build/film/enc/list_$v.txt); do while [ ! -f $f ]; do sleep 5; done; done; o=output/Battle_Wars_The_Longest_Christmas_Eve$([ $v = b ] && echo _own_music).mp4
  ffmpeg -loglevel error -y -f concat -safe 0 -i build/film/enc/list_$v.txt -i build/film/mix/film_$v.wav -map 0:v -map 1:a -c:v copy -tag:v hvc1 -c:a aac -b:a ${AB:-192k} -movflags +faststart "$o"; say "FILM $v READY $o $(stat -c %s "$o") bytes (limit 419430400) $(ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of csv=p=0 "$o" | paste -sd' ')"; done
