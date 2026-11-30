#!/usr/bin/env bash
set -euo pipefail
command -v docker >/dev/null || { echo 'Docker is required on the Linux VPS.'; exit 1; }
mkdir -p generated
cd generated
echo 'The official LiveKit generator will ask for your LiveKit hostname (for example lk.example.com).'
echo 'Point that DNS A record to this VPS public IPv4 address before continuing.'
docker pull livekit/generate
docker run --rm -it -v "$PWD:/output" livekit/generate
echo
echo 'Generated files:'
find . -maxdepth 3 -type f | sort
echo
echo 'Follow the official VM deployment instructions in generated init_script.sh or cloud-init file.'
