#!/usr/bin/env bash
# scripts/security.sh - Check dependencies for known vulnerabilities
# Usage: ./scripts/security.sh [--verbose] [--help]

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

Check every package in package-lock.json against the npm advisory
database. Needs network access, and fails without it rather than
reporting a pass it didn't check.

OPTIONS:
    --verbose   Show detailed output
    --help      Display this help message

EXIT CODES:
    0           No known vulnerabilities
    1           Vulnerable packages found, or the database was unreachable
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

echo "=== Security Checks (npm audit) ==="

npm audit || { echo "✗ npm audit found issues or could not run" >&2; exit 1; }

echo "✓ Security checks passed"
exit 0
