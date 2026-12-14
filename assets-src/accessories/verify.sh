#!/usr/bin/env bash
# Rebuild all models and compare to the supplied pack. Optional hat IDs
# restrict a design iteration to just the selected rows.
set -euo pipefail
cd "$(dirname "$0")/../.."
blender=${BLENDER:-"$HOME/.local/opt/blender-5.2.3-linux-x64/blender"}
src=assets-src/accessories
ref=${1:?pass the reference directory as the first argument}
shift
mkdir -p "$src/renders"
"$blender" -b --factory-startup --python-exit-code 1 -P "$src/build_hats.py" -- "$@"
# Batch headless imports so startup for one hat overlaps the others.
printf '%s\n' "${@:-1 2 3 4 5 6 7 8 9}" | xargs -n1 -P3 bash -ec '
    "$1" -b --factory-startup --python-exit-code 1 -P "$2/render_ref.py" -- \
        "public/accessories/hat_$4.glb" "$3/renders/hat_$4"
' _ "$blender" "$ref" "$src"
uv run --with pillow python -I "$src/compare.py" "$ref" "$@"
