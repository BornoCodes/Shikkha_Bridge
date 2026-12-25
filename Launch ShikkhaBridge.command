#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "[ShikkhaBridge] Node.js is required. Install Node.js LTS from https://nodejs.org/"
  read -p "Press Enter to close..."
  exit 1
fi
node "./launch.mjs"
