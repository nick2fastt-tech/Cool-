#!/bin/bash
# Turns every finished scene into its part of the film as soon as it is drawn, using only spare computer time.
cd "$(dirname "$0")/../.."; E=build/film/enc; mkdir -p $E; CRF=${CRF:-23}
full() { local d=build/film/out/$1 n; [ -f $d/frames.txt ] || return 1; n=$(cat $d/frames.txt); if [[ $1 == credits_* ]]; then [ -f $d/000000.mkv ]; return; fi; [ "$(ls $d | grep -c '^[0-9]*\.mkv$')" = "$(( (n + 239) / 240 ))" ]; }
while :; do left=0
  for s in op1 op2 op3 op4 sky hq1 mall1 dusk clean blip mall2 fight1 low flight lair chase robot throne free deliver morning post credits_a credits_b; do
    [ -f $E/$s.mp4 ] && continue; left=1; full $s || continue
    for f in build/film/out/$s/[0-9]*.mkv; do case $f in *part*) ;; *) echo "file '$PWD/$f'";; esac; done > $E/$s.txt
    nice -n 19 ffmpeg -loglevel error -y -f concat -safe 0 -i $E/$s.txt -an -c:v libx265 -preset medium -crf $CRF -x265-params "log-level=error:keyint=96:min-keyint=24:open-gop=0:vbv-maxrate=9000:vbv-bufsize=12000:aq-mode=3:colorprim=bt709:transfer=bt709:colormatrix=bt709:range=limited" -pix_fmt yuv420p -tag:v hvc1 -video_track_timescale 24000 $E/$s.part.mp4 && mv $E/$s.part.mp4 $E/$s.mp4 && echo "$(date -u +%H:%M:%S) $s $(stat -c %s $E/$s.mp4) bytes, $(cat build/film/out/$s/frames.txt) pictures"
  done; [ $left = 0 ] && break; sleep 5; done; echo ALL ENCODED
