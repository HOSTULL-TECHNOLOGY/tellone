#!/bin/bash
# Builds the website for the DirectAdmin host (Apache/LiteSpeed, static files only) into out/:
#   1. Next.js static export (STATIC_EXPORT=1) with the production address and no demo mode;
#   2. scripts/postbuild.mjs: English at the root, .html -> .htm, .htaccess, and the release checks.
# The Next.js API routes (src/app/api) are not part of a static site (the real API is the Laravel app at /api), so they
# are moved aside for the build and always put back.
#   usage: scripts/build-hosted.sh            (NEXT_PUBLIC_SITE_URL defaults to https://tbhone.com)
set -euo pipefail
cd "$(dirname "$0")/.."

export NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL:-https://tbhone.com}"
export NEXT_PUBLIC_DEMO_MODE=false
export NEXT_TELEMETRY_DISABLED=1
export STATIC_EXPORT=1
unset NEXT_PUBLIC_STATIC_FILE API_DEV_PROXY || true

PARK="$(mktemp -d)"
restore() { if [ -d "$PARK/api" ]; then rm -rf src/app/api && mv "$PARK/api" src/app/api; fi; rm -rf "$PARK"; }
trap restore EXIT
if [ -d src/app/api ]; then mv src/app/api "$PARK/api"; fi

rm -rf out .next
npx next build
node scripts/postbuild.mjs out
echo "Hosted build ready in $(pwd)/out (upload its contents to public_html)"
