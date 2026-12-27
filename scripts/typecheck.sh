#!/usr/bin/env bash
# scripts/typecheck.sh - Run each side's own typecheck.sh
# Usage: ./scripts/typecheck.sh [SIDE...] [OPTIONS]

exec "$(dirname "${BASH_SOURCE[0]}")/each-side.sh" typecheck.sh "$@"
