#!/bin/sh
# Rebuild chrome-extension/sedori-asin-panel.zip from chrome-extension/extension/
set -e
cd "$(dirname "$0")/../chrome-extension"
rm -f sedori-asin-panel.zip
mkdir -p .tmp/sedori-asin-panel
cp ../common/fees.js extension/fees.js
cp extension/* .tmp/sedori-asin-panel/
(cd .tmp && zip -qr ../sedori-asin-panel.zip sedori-asin-panel)
rm -rf .tmp
echo "built chrome-extension/sedori-asin-panel.zip"
