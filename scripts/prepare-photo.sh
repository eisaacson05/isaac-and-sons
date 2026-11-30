#!/bin/sh
# Prepares a photo for one of the static page image slots: resizes and
# center-crops it to the slot's exact dimensions and strips all metadata
# (EXIF, GPS, color profiles). Needs ImageMagick: brew install imagemagick
#
#   scripts/prepare-photo.sh portrait  ~/Desktop/me.jpg
#   scripts/prepare-photo.sh minnesota ~/Desktop/lake.heic
#   scripts/prepare-photo.sh social    ~/Desktop/share.png
set -e

slot="$1"
input="$2"

case "$slot" in
  portrait) width=1200; height=1500 ;;
  minnesota) width=1920; height=1080 ;;
  social) width=1200; height=630 ;;
  *) echo "Usage: $0 <portrait|minnesota|social> <photo>"; exit 1 ;;
esac

if [ ! -f "$input" ]; then
  echo "File not found: $input"
  exit 1
fi

# Size as displayed, after applying the EXIF rotation.
actual=$(magick "$input" -auto-orient -format '%w %h' info:)
actual_width=${actual% *}
actual_height=${actual#* }
if [ "$actual_width" -lt "$width" ] || [ "$actual_height" -lt "$height" ]; then
  echo "Photo is $actual_width x $actual_height. This slot needs at least $width x $height."
  exit 1
fi

mkdir -p public/photos
output="public/photos/$slot.jpg"
magick "$input" -auto-orient -resize "${width}x${height}^" -gravity center \
  -extent "${width}x${height}" -strip -quality 82 "$output"

echo "Wrote $output ($width x $height, metadata stripped)."
echo "Now set staticImages.$slot.src to '/photos/$slot.jpg' in src/site.config.ts."
