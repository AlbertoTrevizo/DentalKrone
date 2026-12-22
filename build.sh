#!/bin/sh
# Copies only the public files into dist/. Cloudflare Pages runs this on every push.
set -e
cd "$(dirname "$0")"
rm -rf dist
mkdir dist
cp -r index.html index2.html script.js style.css tooth3d.js images models vendor dist/
rm -rf dist/models/source
