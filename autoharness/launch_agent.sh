#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
	echo "usage: $0 RUN_DIR [additional pi args...]" >&2
	exit 1
fi

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$script_dir"
run_dir_input="$1"
shift

mkdir -p -- "$run_dir_input"
run_dir="$(cd -- "$run_dir_input" && pwd)"

cp -rf "$repo_root/boilerplate_workspace/." "$run_dir/"

cmd=(
	pi
	--mode rpc
	--no-extensions
	-e "$repo_root/pi_extensions/live-host-approval.ts"
	-e "$repo_root/pi_extensions/selene-on-lua-write.ts"
	-e "$repo_root/pi_extensions/tic80-first-pass-harness.ts"
)

if [[ $# -gt 0 ]]; then
	cmd+=("$@")
fi

quoted_cmd="$(printf '%q ' "${cmd[@]}")"
exec bash -lc "cd $(printf '%q' "$run_dir") && ${quoted_cmd}"
