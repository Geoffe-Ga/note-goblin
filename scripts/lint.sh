#!/usr/bin/env bash
# scripts/lint.sh - Run each side's own lint.sh
# Usage: ./scripts/lint.sh [SIDE...] [OPTIONS]

exec "$(dirname "${BASH_SOURCE[0]}")/each-side.sh" lint.sh "$@"
