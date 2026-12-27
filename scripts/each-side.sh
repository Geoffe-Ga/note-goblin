#!/usr/bin/env bash
# scripts/each-side.sh - Run a script of the same name in each side
# Usage: ./scripts/each-side.sh SCRIPT [SIDE...] [OPTIONS]

set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

SIDES=(page morning)

if [[ $# -eq 0 ]]; then
    echo "Usage: ./scripts/each-side.sh SCRIPT [SIDE...] [OPTIONS]" >&2
    exit 2
fi
SCRIPT=$1
shift

if [[ ${1:-} == --help ]]; then
    cat << EOF
Usage: ./scripts/$SCRIPT [SIDE...] [OPTIONS]

Run SIDE/scripts/$SCRIPT in each side you name, or in all of them:
${SIDES[*]}. Options go to those scripts.

EXIT CODES:
    0           Passed in every side
    1           Failed in at least one side
    2           There's no such side
EOF
    exit 0
fi

chosen=()
while [[ $# -gt 0 && $1 != -* ]]; do
    if [[ " ${SIDES[*]} " != *" $1 "* ]]; then
        echo "Error: no side is called '$1'. There are: ${SIDES[*]}" >&2
        exit 2
    fi
    chosen+=("$1")
    shift
done
if [[ ${#chosen[@]} -eq 0 ]]; then
    chosen=("${SIDES[@]}")
fi

# The sides share nothing, so they run at the same time. Each one's output
# waits in a file, and is shown in one piece when that side is done. The trap
# runs only when this script ends: Bash doesn't pass it on to the sides.
OUTPUT=$(mktemp -d)
trap 'rm -rf "$OUTPUT"' EXIT

run_side() {
    local side=$1 result=0
    shift
    SECONDS=0
    "./$side/scripts/$SCRIPT" "$@" > "$OUTPUT/$side" 2>&1 || result=$?
    echo "##### $side took ${SECONDS}s" >> "$OUTPUT/$side"
    return "$result"
}

jobs=()
for side in "${chosen[@]}"; do
    echo "Running $SCRIPT in $side"
    run_side "$side" "$@" &
    jobs+=("$!")
done

failed=()
for i in "${!chosen[@]}"; do
    if ! wait "${jobs[$i]}"; then
        failed+=("${chosen[$i]}")
    fi
    echo ""
    echo "##### ${chosen[$i]}: $SCRIPT"
    cat "$OUTPUT/${chosen[$i]}"
done
echo ""

if [[ ${#failed[@]} -gt 0 ]]; then
    echo "✗ $SCRIPT failed in: ${failed[*]}" >&2
    exit 1
fi
echo "✓ $SCRIPT passed in: ${chosen[*]}"
