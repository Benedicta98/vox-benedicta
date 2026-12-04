#!/usr/bin/env bash
# Turns the frame sequences written by the Robolectric moment tests into short videos.
#
#   touch app/build/record_frames            # ask the tests for every frame, not only key stills
#   ./gradlew :app:recordRoborazziDebug --tests '*CeremoniesTest*' --tests '*FinaleTest*' --tests '*LivingWorldTest*'
#   tools/video/make_videos.sh               # -> docs/media/v4/*.mp4 (real time) and a few *.gif previews
#   ONLY=universe tools/video/make_videos.sh # only the life universe's sequences (4.1)
#
# Every sequence becomes an MP4; only the sequences in PREVIEWS also get a small GIF for the
# README (GIFs are large, so the repository keeps just a few).
#
# Frames are rendered by Robolectric's software renderer under a manual clock (32 ms per
# frame, i.e. 31.25 fps), so the timing is exact but the image is not a device screen recording.
set -euo pipefail
cd "$(dirname "$0")/../.."
out=docs/media/v4
mkdir -p "$out"
PREVIEWS=${PREVIEWS:-"moment_great level_3_legendary world_atlantis finale_vitality living_cathedral universe_fly"}
# ONLY=universe limits the run to one test's sequences (the others stay as they are).
for root in app/build/screenshots/v4/${ONLY:-*}/frames; do
  [ -d "$root" ] || continue
  for dir in "$root"/*/; do
    name=$(basename "$dir")
    [ -f "$dir/f000.png" ] || continue
    [ "$(ls "$dir" | wc -l)" -ge 10 ] || continue  # a still, not a moment
    ffmpeg -loglevel error -y -framerate 125/4 -i "$dir/f%03d.png" \
      -vf "scale=720:-2:flags=lanczos,format=yuv420p" -c:v libx264 -preset slow -crf 20 -movflags +faststart "$out/$name.mp4"
    if [[ " $PREVIEWS " == *" $name "* ]]; then
      ffmpeg -loglevel error -y -framerate 125/4 -i "$dir/f%03d.png" \
        -vf "fps=15,scale=240:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" "$out/$name.gif"
    else
      rm -f "$out/$name.gif"
    fi
    echo "$name: $(ls "$dir" | wc -l) frames -> $out/$name.mp4"
  done
done
