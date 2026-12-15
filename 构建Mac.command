#!/bin/bash
set -eu
cd "$(dirname "$0")"
bash build-mac.sh
echo "构建完成，应用位于 build/UNIT.app"
open -R "$PWD/build/UNIT.app"
