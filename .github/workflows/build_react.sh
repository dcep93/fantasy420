#!/bin/bash

# npm create vite@latest app -- --template react-ts

set -euo pipefail

# Only fetch seasons where the league snapshot has advanced. A delayed NFL
# feed must not block deployment. Wrapped shows the last available week.
python3 scripts/refresh_injuries.py || echo "::warning::Using saved injury history"

cd app/fantasy420
npm install
yarn build
rm -rf node_modules
