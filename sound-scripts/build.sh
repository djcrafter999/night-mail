#!/bin/sh
# Renders every sound script and encodes each WAV into content/sounds/<id>.ogg.
# The JSON beside each .ogg (volume, range, channel, cues) is kept by hand.
# From The Last Day of Calder's sound-scripts/build.sh.
#
#   sh sound-scripts/build.sh [out-dir]    (needs node and ffmpeg with libvorbis)
#
# Run from the game folder. Music (ids starting music_ or ending _music) is encoded at
# quality 3, everything else at 4. The bitexact flags make ffmpeg write the
# same .ogg bytes on every run, so an unchanged sound shows no git diff.
set -e
out="${1:-content/sounds}"
mkdir -p data/audio-out "$out"
for script in sound-scripts/*.mjs; do
  node "$script"
done
for f in data/audio-out/*.wav; do
  id=$(basename "$f" .wav)
  case "$id" in music_*|*_music) q=3 ;; *) q=4 ;; esac
  ffmpeg -hide_banner -loglevel error -y -i "$f" -c:a libvorbis -q:a $q -map_metadata -1 -fflags +bitexact -flags:a +bitexact "$out/$id.ogg"
done
