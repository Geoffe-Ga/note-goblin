#!/usr/bin/env bash
# scripts/build.sh - Build the wheel and check the package is in it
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

Build the project's wheel into dist/ and check that it holds the package.

Uses the build tools pinned in requirements-dev.txt (--no-isolation), so
the result doesn't depend on what the package index serves today.

OPTIONS:
    --verbose   Show detailed output
    --help      Display this help message

EXIT CODES:
    0           Wheel built and complete
    1           Build failed, or the wheel is missing the package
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

# Use the project's own tools even when .venv isn't activated
if [ -d .venv/bin ]; then
    export PATH="$PROJECT_ROOT/.venv/bin:$PATH"
fi

if $VERBOSE; then
    set -x
fi

echo "=== Building Package ==="

rm -rf build dist
python -m build --wheel --no-isolation --outdir dist ||
    { echo "✗ Build failed" >&2; exit 1; }

contents="$(python -m zipfile -l dist/*.whl)"
if ! grep -q "note_goblin/__init__.py" <<< "$contents"; then
    echo "✗ The wheel doesn't contain note_goblin" >&2
    exit 1
fi

echo "✓ Package builds"
exit 0
