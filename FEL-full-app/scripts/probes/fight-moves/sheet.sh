#!/usr/bin/env bash
# sheet.sh <film out dir> <take> [label today] [label new]: one strip (rows: today game, new game, today side, new side) and one mp4 (today beside new).
set -e; D=$1; T=$2; A=${3:-TODAY}; B=${4:-NEW}; F=$D/fr
row() { local n; n=$(ls $F/$T-$1-$2-*.jpg | wc -l); local step=$(( (n + 9) / 10 )); ls $F/$T-$1-$2-*.jpg | awk "NR%$step==1||$step==1" | head -10 | xargs -I{} echo {} | montage @- -tile 10x1 -geometry 240x135+1+1 -background black /tmp/_r_$$_$1_$2.jpg 2>/dev/null || montage $(ls $F/$T-$1-$2-*.jpg | awk "NR%$step==1||$step==1" | head -10) -tile 10x1 -geometry 240x135+1+1 -background black /tmp/_r_$$_$1_$2.jpg; convert /tmp/_r_$$_$1_$2.jpg -gravity NorthWest -fill white -undercolor black -pointsize 16 -annotate +6+4 "$3" /tmp/_r_$$_$1_$2.jpg; }
row today game "$A - game camera"; row new game "$B - game camera"; row today side "$A - side"; row new side "$B - side"
convert /tmp/_r_$$_today_game.jpg /tmp/_r_$$_new_game.jpg /tmp/_r_$$_today_side.jpg /tmp/_r_$$_new_side.jpg -append -quality 82 $D/$T.jpg; rm -f /tmp/_r_$$_*
ffmpeg -loglevel error -y -framerate 15 -i $F/$T-today-game-%03d.jpg -framerate 15 -i $F/$T-new-game-%03d.jpg -framerate 15 -i $F/$T-today-side-%03d.jpg -framerate 15 -i $F/$T-new-side-%03d.jpg -filter_complex "[0][1]hstack[a];[2][3]hstack[b];[a][b]vstack" -c:v libx264 -crf 24 -pix_fmt yuv420p $D/$T.mp4
