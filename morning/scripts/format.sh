#!/usr/bin/env bash
# scripts/format.sh - Format code with Black and isort
# Usage: ./scripts/format.sh [--fix] [--check] [--verbose] [--help]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

CHECK=true
VERBOSE=false

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --fix)
            CHECK=false
            shift
            ;;
        --check)
            CHECK=true
            shift
            ;;
        --verbose)
            VERBOSE=true
            shift
            ;;
        --help)
            cat << EOF
Usage: $(basename "$0") [OPTIONS]

Format code using Black and isort.

OPTIONS:
    --fix       Apply formatting changes
    --check     Check only, fail if changes needed (default)
    --verbose   Show detailed output
    --help      Display this help message

EXIT CODES:
    0           Code is properly formatted
    1           Formatting issues found
    2           Error running checks

EXAMPLES:
    $(basename "$0") --fix         # Apply formatting
    $(basename "$0") --check       # Check only
    $(basename "$0") --verbose     # Show detailed output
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

echo "=== Formatting (Black + isort) ==="

# Determine mode
MODE=()
if $CHECK; then
    MODE=(--check)
fi

# Run isort
if $VERBOSE; then
    echo "Running isort..."
fi
isort "${MODE[@]+"${MODE[@]}"}" . || { echo "✗ isort failed" >&2; exit 1; }

# Run Black
if $VERBOSE; then
    echo "Running Black..."
fi
black "${MODE[@]+"${MODE[@]}"}" . || { echo "✗ Black failed" >&2; exit 1; }

if $CHECK; then
    echo "✓ Code formatting check passed"
else
    echo "✓ Code formatted successfully"
fi
exit 0
