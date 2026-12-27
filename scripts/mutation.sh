#!/usr/bin/env bash
# scripts/mutation.sh - Run each side's own mutation.sh
# Usage: ./scripts/mutation.sh [SIDE...] [OPTIONS]

exec "$(dirname "${BASH_SOURCE[0]}")/each-side.sh" mutation.sh "$@"
