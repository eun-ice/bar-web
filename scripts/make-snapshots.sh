#!/usr/bin/env bash
# From a light engine package to the snapshots that skirmishes go on from (docs/site.md, "Snapshots
# of a loaded game"), one for each width, each tried in a second page. Prints the folder that the
# hosting's `ops snapshots --made` takes.
#
# Usage: scripts/make-snapshots.sh <engine package> <work folder> [option of --make-snapshots...]
#   <engine package>  the folder that package-engine.sh or build-site-engine.sh --light printed
#   <work folder>     emptied of earlier snapshots, else kept between runs
set -euo pipefail
SCRIPTS="$(cd "$(dirname "$0")" && pwd)"
source "$SCRIPTS/lib.sh"

(($# >= 2)) || die "usage: $0 <engine package> <work folder> [option...]"
package=$(realpath "$1")
[[ -f $package/manifest.json ]] || die "no engine package at $package"
mkdir -p "$2"
work=$(realpath "$2")
shift 2

"$SCRIPTS/browser-replay.sh" --skirmish --site-only --headless "$work" >&2
rm -rf "$work/site/content/snapshots"
"$SCRIPTS/browser-test.sh" --make-snapshots --profile "$work/profile" "$@" "$work/site" "$package" >&2
echo "$work/site/content"
