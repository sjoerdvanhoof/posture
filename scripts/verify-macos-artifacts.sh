#!/usr/bin/env bash

set -euo pipefail

artifact_dir="${1:-release}"
verified=0

verify_app() {
  local app_path="$1"
  local bundle_id

  test -d "$app_path" || {
    echo "Missing application bundle: $app_path" >&2
    return 1
  }

  codesign --verify --deep --strict --verbose=2 "$app_path"
  codesign --display --verbose=2 "$app_path" 2>&1 | grep -q '^Signature=adhoc$'

  bundle_id=$(defaults read "$app_path/Contents/Info" CFBundleIdentifier)
  test "$bundle_id" = "nl.houding.app" || {
    echo "Unexpected bundle identifier: $bundle_id" >&2
    return 1
  }
}

for dmg_path in "$artifact_dir"/*.dmg; do
  test -e "$dmg_path" || continue

  mount_point=$(mktemp -d /tmp/houding-dmg.XXXXXX)
  hdiutil verify "$dmg_path"
  hdiutil attach -readonly -nobrowse -mountpoint "$mount_point" "$dmg_path" >/dev/null

  if ! verify_app "$mount_point/Houding.app"; then
    hdiutil detach "$mount_point" >/dev/null
    rmdir "$mount_point"
    exit 1
  fi

  hdiutil detach "$mount_point" >/dev/null
  rmdir "$mount_point"
  verified=$((verified + 1))
done

test "$verified" -gt 0 || {
  echo "No macOS DMG files found in $artifact_dir" >&2
  exit 1
}

echo "Verified $verified macOS DMG artifact(s)."
