#!/usr/bin/env bash
# Run directly in the user's terminal so Cast receives hidden password input.
set +x
set -euo pipefail
umask 077
unset CAST_PASSWORD ETH_PASSWORD ETH_PASSWORD_FILE

fundora_keystores="$HOME/.foundry/keystores"
fundora_cast="$HOME/.foundry/bin/cast"
fundora_names=(fundora-deployer fundora-merchant fundora-customer)

if [[ ! -t 0 || ! -t 1 ]]; then
  printf '%s\n' "Run this directly in your interactive terminal." >&2
  exit 1
fi

case "${1:-}" in
  "")
    mkdir -p -m 700 "$fundora_keystores"
    for fundora_name in "${fundora_names[@]}"; do
      fundora_path="$fundora_keystores/$fundora_name"
      if [[ -e "$fundora_path" || -L "$fundora_path" ]]; then
        printf 'Already exists: %s\n' "$fundora_name" >&2
        exit 1
      fi
    done

    for fundora_name in "${fundora_names[@]}"; do
      "$fundora_cast" wallet new --eoa "$fundora_keystores" "$fundora_name"
      chmod 600 "$fundora_keystores/$fundora_name"
    done
    ;;
  --verify) ;;
  *) printf '%s\n' "Usage: bash scripts/create-wallets.sh [--verify]" >&2; exit 1 ;;
esac

declare -A fundora_seen=()
declare -A fundora_addresses=()
for fundora_name in "${fundora_names[@]}"; do
  fundora_path="$fundora_keystores/$fundora_name"
  [[ -f "$fundora_path" && ! -L "$fundora_path" ]]
  [[ "$(stat -c '%a' "$fundora_path")" == 600 ]]
  printf 'Unlock %s\n' "$fundora_name" >&2
  fundora_public=$("$fundora_cast" wallet address --keystore "$fundora_path")
  [[ "$fundora_public" =~ ^0x[0-9a-fA-F]{40}$ ]]
  [[ -z "${fundora_seen[${fundora_public,,}]:-}" ]]
  fundora_seen[${fundora_public,,}]=1
  fundora_addresses[$fundora_name]=$fundora_public
done
for fundora_name in "${fundora_names[@]}"; do
  printf '%s %s\n' "$fundora_name" "${fundora_addresses[$fundora_name]}"
done
