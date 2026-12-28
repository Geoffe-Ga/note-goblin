#!/usr/bin/env bash
# scripts/build.sh - Run each side's own build.sh
# Usage: ./scripts/build.sh [SIDE...] [OPTIONS]

exec "$(dirname "${BASH_SOURCE[0]}")/each-side.sh" build.sh "$@"
