#!/usr/bin/env bash
# scripts/build.sh - Compile the project into dist/
# Usage: ./scripts/build.sh [--verbose] [--help]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

VERBOSE=false

while [[ $# -gt 0 ]]; do
    case $1 in
        --verbose)
            VERBOSE=true
            shift
            ;;
        --help)
            cat << EOF
Usage: $(basename "$0") [OPTIONS]

Compile src/ into dist/ into one script with esbuild, beside the files in public.

OPTIONS:
    --verbose   Show detailed output
    --help      Display this help message

EXIT CODES:
    0           Build succeeded
    1           Build failed
EOF
            exit 0
            ;;
        *)
            echo "Error: Unknown option: $1" >&2
            exit 2
            ;;
    esac
done

cd "$PROJECT_ROOT"

if $VERBOSE; then
    set -x
fi

echo "=== Building (esbuild) ==="

rm -rf dist
npm run --silent build || { echo "✗ Build failed" >&2; exit 1; }

echo "✓ Build succeeded"
exit 0
