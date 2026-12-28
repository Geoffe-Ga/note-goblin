#!/usr/bin/env bash
# scripts/check-all.sh - Run each side's own check-all.sh
# Usage: ./scripts/check-all.sh [SIDE...] [OPTIONS]

exec "$(dirname "${BASH_SOURCE[0]}")/each-side.sh" check-all.sh "$@"
