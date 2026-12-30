#!/bin/sh
set -eu
for size in 640x360 854x480 1280x720 1920x1080; do
for fps in 24 30 60; do
ffmpeg -loglevel error -y -f lavfi -i "color=0x101722:s=$size:r=$fps:d=6,drawgrid=w=80:h=80:t=2:c=0x26394b" -f lavfi -i "color=0x65e4ff:s=80x80:r=$fps:d=6" -filter_complex "overlay=x='(W-w)*(1-cos(t*PI))/2':y='(H-h)*(1-sin(t*PI*2/3))/2'" -c:v libx264 -crf 26 -preset veryfast -movflags faststart -pix_fmt yuv420p public/${size#*x}-$fps.mp4
done
done
