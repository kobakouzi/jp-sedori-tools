#!/bin/sh
# Rebuild chrome-extension/invoice-saver/amazon-invoice-saver.zip from chrome-extension/invoice-saver/extension/
set -e
cd "$(dirname "$0")/../chrome-extension/invoice-saver"
rm -f amazon-invoice-saver.zip
mkdir -p .tmp/amazon-invoice-saver
cp extension/* .tmp/amazon-invoice-saver/
(cd .tmp && zip -qr ../amazon-invoice-saver.zip amazon-invoice-saver)
rm -r .tmp
echo "built chrome-extension/invoice-saver/amazon-invoice-saver.zip"
