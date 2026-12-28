#!/usr/bin/env bash
# scripts/lint.sh - Run linting checks with Ruff, Pylint and Vulture
# Usage: ./scripts/lint.sh [--fix] [--check] [--verbose] [--help]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

FIX=false
VERBOSE=false

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --fix)
            FIX=true
            shift
            ;;
        --check)
            shift  # Checking is the default; accepted for symmetry
            ;;
        --verbose)
            VERBOSE=true
            shift
            ;;
        --help)
            cat << EOF
Usage: $(basename "$0") [OPTIONS]

Run linting checks with Ruff (style, bugs, security, modern syntax),
Pylint (names and members that don't exist) and Vulture (dead code).

OPTIONS:
    --fix       Auto-fix linting issues where possible
    --check     Check only, fail if issues found (default mode)
    --verbose   Show detailed output
    --help      Display this help message

EXIT CODES:
    0           All checks passed
    1           Linting issues found
    2           Error running checks

EXAMPLES:
    $(basename "$0")              # Run checks in check mode
    $(basename "$0") --fix         # Auto-fix issues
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

echo "=== Linting (Ruff) ==="

if $FIX; then
    if $VERBOSE; then
        echo "Fixing linting issues..."
    fi
    ruff check . --fix || { echo "✗ Ruff found issues" >&2; exit 1; }
else
    if $VERBOSE; then
        echo "Checking for linting issues..."
    fi
    ruff check . || { echo "✗ Ruff found issues" >&2; exit 1; }
fi

echo "=== Linting (Pylint) ==="
pylint note_goblin/ tests/ || { echo "✗ Pylint found issues" >&2; exit 1; }

echo "=== Dead Code (Vulture) ==="
vulture || { echo "✗ Vulture found unused code" >&2; exit 1; }

echo "✓ Linting checks passed"
exit 0
