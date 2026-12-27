#!/usr/bin/env bash
# scripts/security.sh - Run each side's own security.sh
# Usage: ./scripts/security.sh [SIDE...] [OPTIONS]

exec "$(dirname "${BASH_SOURCE[0]}")/each-side.sh" security.sh "$@"
