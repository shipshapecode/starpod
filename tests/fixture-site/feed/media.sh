#!/usr/bin/env bash
# Regenerates the fixture feed's media with ffmpeg. Every file is generated:
# colour bars and solid colours, so nothing here is anyone's content.
# (media/quiet-5min.mp3, five minutes of near silence, is kept as is.)
set -euo pipefail
cd "$(dirname "$0")"
files=files
people=../src/img/people
ff() { ffmpeg -hide_banner -loglevel error -y "$@"; }

rm -rf "$files/media/video" "$files/art"
mkdir -p "$files/media/video" "$files/art" "$people"

# The video episodes' stream: five minutes of colour bars over silence, as
# ten-second HLS segments behind a master playlist that names its codecs,
# as a real host's does (H.264 Main and AAC).
ff -f lavfi -i "smptebars=size=192x108:rate=5" -f lavfi -i "anullsrc=r=44100:cl=mono" \
  -t 300 -c:v libx264 -profile:v main -level 3.0 -pix_fmt yuv420p -g 50 -crf 40 \
  -c:a aac -b:a 24k -hls_time 10 -hls_playlist_type vod \
  -hls_segment_filename "$files/media/video/segment%03d.ts" \
  -master_pl_name master.m3u8 "$files/media/video/stream.m3u8"

art() { ff -f lavfi -i "color=c=$2:size=$3x$3" -frames:v 1 "$1"; }
art "$files/art/show.jpg" 0x3a2a6e 1400
art "$files/art/episode-teal.jpg" 0x1f7a7a 1400
art "$files/art/episode-amber.jpg" 0xb8742a 1400
art "$files/art/episode-plum.png" 0x6a2a5a 1400
# This ffmpeg has no WebP encoder; sharp (a dev dependency) does.
node -e "require('sharp')({create:{width:1400,height:1400,channels:3,background:'#6a8a5a'}}).webp().toFile('$files/art/episode-sage.webp')"
art "$files/art/episode-large.jpg" 0x2a3a7a 3000
art "$files/art/person-feed.jpg" 0x7a3a5a 400
# Ada's photo is a WebP, which src/img/people takes too; sharp encodes it.
art "$people/ada-host.jpg" 0x2a4a8a 400
node -e "require('sharp')('$people/ada-host.jpg').webp().toFile('$people/ada-host.webp')"
rm "$people/ada-host.jpg"
art "$people/grace-byte.jpg" 0x8a2a4a 400
# Grace's config photo is a URL on the art host, as the hosted platform's are.
art "$files/art/grace-host.jpg" 0x8a2a4a 400
art "$people/casey-archer.jpg" 0x4a8a2a 400
# Devon's photo is an SVG URL, which Starpod serves as it is.
cat > "$files/art/devon-ray.svg" <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" fill="oklch(0.55 0.12 150)"/><circle cx="200" cy="160" r="80" fill="oklch(0.85 0.05 150)"/></svg>
SVG
