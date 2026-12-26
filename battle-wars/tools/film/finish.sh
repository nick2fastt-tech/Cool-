#!/bin/bash
# The sound of every scene, the music and the whole sound track, then join.sh. Steps that are done are skipped.
cd "$(dirname "$0")/../.."; PY=$1; M="nice -n 5 $PY mix.py"; ALL="op1 op2 op3 op4 sky hq1 mall1 dusk clean blip mall2 fight1 low flight lair chase robot throne free deliver morning post base city home signal"; say() { echo "$(date -u +%H:%M:%S) $*"; }
for s in $ALL; do while [ ! -f build/film/cues/$s.json ]; do sleep 3; done; if [ ! -f build/film/mix/${s}_f.wav ] || [ build/film/cues/$s.json -nt build/film/mix/${s}_f.wav ]; then (cd tools/film/sound; $M scene $s); fi; done; say scenes mixed
(cd tools/film/sound; $M music 0 2 & $M music 1 2 & wait); say music ready
for v in a b; do (cd tools/film/sound; $M film $v); done; say sound track ready
exec bash tools/film/join.sh $PY
