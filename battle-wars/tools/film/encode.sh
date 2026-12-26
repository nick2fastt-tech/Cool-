#!/bin/bash
# When the last scenes are being drawn: turns every finished scene into its part of the film, two at a time, all at the same quality (busy scenes get more room).
cd "$(dirname "$0")/../.."; E=build/film/enc; mkdir -p $E; 
full() { local d=build/film/out/$1 n; [ -f $d/frames.txt ] || return 1; n=$(cat $d/frames.txt); if [[ $1 == credits_* ]]; then [ -f $d/000000.mkv ]; return; fi; [ "$(ls $d | grep -c '^[0-9]*\.mkv$')" = "$(( (n + 239) / 240 ))" ]; }
one() { local s=$1 q=${CRF:-32}; [[ $s == credits_* ]] && q=30; [ -f $E/$s.mp4 ] && return; while ! full $s; do sleep 3; done
  for f in build/film/out/$s/[0-9]*.mkv; do case $f in *part*) ;; *) echo "file '$PWD/$f'";; esac; done > $E/$s.txt
  nice -n 19 ffmpeg -loglevel fatal -y -f concat -safe 0 -i $E/$s.txt -an -c:v libx265 -preset ${PRE:-veryfast} -crf $q -x265-params "log-level=error:keyint=120:min-keyint=24:open-gop=0:vbv-maxrate=9000:vbv-bufsize=14000:rc-lookahead=30:aq-mode=3:colorprim=bt709:transfer=bt709:colormatrix=bt709:range=limited" -pix_fmt yuv420p -tag:v hvc1 -video_track_timescale 24000 $E/$s.part.mp4 && mv $E/$s.part.mp4 $E/$s.mp4 && echo "$(date -u +%H:%M:%S) $s $(stat -c %s $E/$s.mp4) bytes, $(cat build/film/out/$s/frames.txt) pictures"; }
while [ -s tmp/rq.txt ]; do sleep 5; done
(for s in clean throne low flight op1 op2 op3 op4 sky credits_a hq1; do one $s; done) & (for s in blip robot fight1 mall2 free chase lair post deliver morning dusk mall1 credits_b; do one $s; done) & wait; echo ALL ENCODED
