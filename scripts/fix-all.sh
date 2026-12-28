#!/usr/bin/env bash
# scripts/fix-all.sh - Run each side's own fix-all.sh
# Usage: ./scripts/fix-all.sh [SIDE...] [OPTIONS]

exec "$(dirname "${BASH_SOURCE[0]}")/each-side.sh" fix-all.sh "$@"
