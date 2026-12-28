#!/usr/bin/env bash
# scripts/format.sh - Run each side's own format.sh
# Usage: ./scripts/format.sh [SIDE...] [OPTIONS]

exec "$(dirname "${BASH_SOURCE[0]}")/each-side.sh" format.sh "$@"
