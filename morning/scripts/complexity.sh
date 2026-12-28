#!/usr/bin/env bash
# scripts/complexity.sh - Code complexity analysis
# Usage: ./scripts/complexity.sh [--verbose] [--help]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

VERBOSE=false

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --verbose)
            VERBOSE=true
            shift
            ;;
        --help)
            cat << EOF
Usage: $(basename "$0") [OPTIONS]

Analyze code complexity using Radon and Xenon.

Metrics:
  - Cyclomatic complexity (should be <= 10)
  - Maintainability index (should be >= 20)

OPTIONS:
    --verbose   Show detailed output
    --help      Display this help message

EXIT CODES:
    0           Complexity acceptable
    1           Complexity exceeds thresholds
    2           Error during analysis

EXAMPLES:
    $(basename "$0")          # Analyze complexity
    $(basename "$0") --verbose # Show detailed output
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

# Set verbosity
if $VERBOSE; then
    set -x
fi

echo "=== Code Complexity Analysis ==="

# Xenon exits 0 when the folder is missing, so a renamed package would pass
# without a line of it being read.
if [ ! -d "note_goblin" ]; then
    echo "✗ note_goblin/ not found, so there is nothing to check" >&2
    exit 2
fi

# Report the numbers with Radon
echo ""
echo "Cyclomatic Complexity (should be <= 10):"
radon cc -a note_goblin/

echo ""
echo "Maintainability Index (should be >= 20):"
radon mi note_goblin/

# Enforce the limit with Xenon (grade B is a complexity of 10 or less)
xenon --max-absolute B --max-modules A --max-average A note_goblin/ ||
    { echo "✗ Complexity exceeds thresholds" >&2; exit 1; }

echo "✓ Complexity analysis completed"
exit 0
