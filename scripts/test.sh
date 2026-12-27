#!/usr/bin/env bash
# scripts/test.sh - Run each side's own test.sh
# Usage: ./scripts/test.sh [SIDE...] [OPTIONS]

exec "$(dirname "${BASH_SOURCE[0]}")/each-side.sh" test.sh "$@"
