#!/usr/bin/env bash
# scripts/mutation.sh - Run mutation tests with score validation
# Usage: ./scripts/mutation.sh [--min-score SCORE] [--verbose] [--help]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

MIN_SCORE=80  # MAXIMUM QUALITY: 80% mutation score minimum
VERBOSE=false

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --min-score)
            MIN_SCORE="$2"
            shift 2
            ;;
        --verbose)
            VERBOSE=true
            shift
            ;;
        --help)
            cat << EOF
Usage: $(basename "$0") [OPTIONS]

Run mutation tests and validate minimum score threshold.

Mutation testing introduces small changes (mutations) to your code
to verify that your test suite catches them. A high mutation score
indicates effective tests.

OPTIONS:
    --min-score SCORE   Minimum mutation score (default: 80)
    --verbose           Show detailed output
    --help              Display this help message

EXIT CODES:
    0                   Mutation score meets or exceeds minimum
    1                   Mutation score below minimum threshold
    2                   Error running mutation tests

QUALITY STANDARDS:
    MAXIMUM QUALITY:    80% minimum mutation score
    Good:               70-79%
    Acceptable:         60-69%
    Poor:               <60%

EXAMPLES:
    $(basename "$0")                    # Run with 80% minimum
    $(basename "$0") --min-score 70     # Run with 70% minimum
    $(basename "$0") --verbose          # Show detailed output
EOF
            exit 0
            ;;
        *)
            echo "Error: Unknown option: $1" >&2
            exit 2
            ;;
    esac
done

if ! [[ "$MIN_SCORE" =~ ^[0-9]+(\.[0-9]+)?$ ]]; then
    echo "✗ --min-score needs a number, got: $MIN_SCORE" >&2
    exit 2
fi

cd "$PROJECT_ROOT"

# Use the project's own tools even when .venv isn't activated
if [ -d .venv/bin ]; then
    export PATH="$PROJECT_ROOT/.venv/bin:$PATH"
fi

# Set verbosity
if $VERBOSE; then
    set -x
fi

# Check if mutmut is installed
if ! command -v mutmut &> /dev/null; then
    echo "Error: mutmut is not installed" >&2
    echo "Install with: pip install mutmut" >&2
    exit 2
fi

echo "=== Running Mutation Tests ==="
echo "Minimum required score: ${MIN_SCORE}%"
echo ""

# Start clean. mutmut remembers a mutant as killed even after the test that
# killed it is gone.
rm -f .mutmut-cache

# With --CI, mutmut exits non-zero only when it couldn't do its job, for
# example because the tests fail before anything is changed.
echo "Running mutmut (this may take several minutes)..."
if ! mutmut run --CI --no-progress; then
    echo "Error: mutmut stopped before it finished, so there is no score" >&2
    exit 2
fi

echo ""
echo "=== Mutation Test Results ==="
mutmut results
echo ""

# mutmut prints no totals, so count them in its cache.
COUNTS="$(python - << 'PYTHON' | tr -d '\r'
import sqlite3
from contextlib import closing
from pathlib import Path

statuses = ("ok_killed", "bad_survived", "ok_suspicious", "bad_timeout", "untested")
cache = Path(".mutmut-cache").resolve().as_uri() + "?mode=ro"
with closing(sqlite3.connect(cache, uri=True)) as connection:
    query = "SELECT status, COUNT(*) FROM Mutant GROUP BY status"
    counts = dict(connection.execute(query))
print(*(counts.get(status, 0) for status in statuses))
PYTHON
)" || { echo "Error: could not read mutmut's cache" >&2; exit 2; }
read -r KILLED SURVIVED SUSPICIOUS TIMEOUT UNTESTED <<< "$COUNTS"

if [ "$UNTESTED" -gt 0 ]; then
    echo "Error: $UNTESTED mutants were never tested, so there is no score" >&2
    exit 2
fi

# Calculate total and score
TOTAL=$((KILLED + SURVIVED + SUSPICIOUS + TIMEOUT))

if [ "$TOTAL" -eq 0 ]; then
    echo "Error: no mutants ran, so there is no score. Check that" >&2
    echo "note_goblin/ holds code and that [tool.mutmut] points at it" >&2
    exit 2
fi

# Calculate mutation score (killed / total * 100)
SCORE=$(awk "BEGIN {printf \"%.1f\", ($KILLED / $TOTAL) * 100}")

echo "=== Mutation Score ==="
echo "Killed:      $KILLED"
echo "Survived:    $SURVIVED"
echo "Suspicious:  $SUSPICIOUS"
echo "Timeout:     $TIMEOUT"
echo "Total:       $TOTAL"
echo ""
echo "Mutation Score: ${SCORE}%"
echo "Required:       ${MIN_SCORE}%"
echo ""

# Compare score to threshold
if awk "BEGIN {exit !($SCORE >= $MIN_SCORE)}"; then
    echo "✓ Mutation score meets minimum threshold"
    echo ""

    if [ "$SURVIVED" -gt 0 ]; then
        echo "Note: $SURVIVED mutants survived. To view them:"
        echo "  mutmut show <id>"
        echo "  mutmut html  # Generate HTML report"
    fi

    exit 0
else
    echo "✗ Mutation score below minimum threshold" >&2
    echo "" >&2
    echo "Your test suite killed ${SCORE}% of mutants" >&2
    echo "Minimum required: ${MIN_SCORE}%" >&2
    echo "" >&2
    echo "To improve mutation score:" >&2
    echo "  1. View surviving mutants: mutmut show <id>" >&2
    echo "  2. Add tests to catch these mutations" >&2
    echo "  3. Generate HTML report: mutmut html" >&2
    echo "" >&2

    if [ "$SURVIVED" -gt 0 ]; then
        echo "Surviving mutants:" >&2
        mutmut show all 2>&1 | head -60 || true
    fi

    exit 1
fi
