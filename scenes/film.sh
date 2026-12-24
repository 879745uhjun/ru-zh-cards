#!/bin/sh
# Frames from film.py -> icons/film. Usage: scenes/film.sh <wide frames dir> [tall frames dir]   (either may be "")
# The take is frames 1-390; 391-570 loop, their last 20 dissolving into the 20 before the loop starts.
set -e
OUT="$(cd "$(dirname "$0")/.." && pwd)/icons/film"; mkdir -p "$OUT"
H264="-c:v libx264 -profile:v high -preset veryslow -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -g 60 -movflags +faststart -an"
GRAIN="noise=alls=3:allf=t,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p"      # keeps the dusk from banding
make() { # name, frames, crf, size
  ffmpeg -y -loglevel error -framerate 30 -start_number 1 -i "$2/%04d.jpg" -frames:v 390 -vf "scale=$4:flags=lanczos,$GRAIN" $H264 -crf "$3" -maxrate 7M -bufsize 10M "$OUT/intro-$1.mp4"
  ffmpeg -y -loglevel error -framerate 30 -start_number 391 -i "$2/%04d.jpg" -framerate 30 -start_number 371 -i "$2/%04d.jpg" -filter_complex \
    "[0]trim=end_frame=180,setpts=PTS-STARTPTS,settb=1/30[a];[1]trim=end_frame=20,setpts=PTS-STARTPTS,settb=1/30[b];[a][b]xfade=duration=0.66667:offset=5.33333,scale=$4:flags=lanczos,$GRAIN" \
    -frames:v 180 $H264 -crf "$3" -maxrate 5M -bufsize 8M "$OUT/loop-$1.mp4"
}
for shape in wide tall; do
  dir="$1"; size=1920:1080; [ $shape = tall ] && { dir="$2"; size=1080:1920; }
  [ -n "$dir" ] || continue
  make $shape "$dir" 23 $size
  cwebp -quiet -q 82 "$dir/0001.jpg" -o "$OUT/first-$shape.webp"; cwebp -quiet -q 82 "$dir/0391.jpg" -o "$OUT/table-$shape.webp"
done
ls -la "$OUT"
