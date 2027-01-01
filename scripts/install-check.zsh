#!/bin/zsh -f
set -euo pipefail
mkdir -p .tmp proof
dir=$(mktemp -d "$PWD/.tmp/altered.XXXXX")
cleanup_check() {
  [[ "$dir" == "$PWD"/.tmp/altered.* ]] && /usr/bin/find "$dir" -depth -delete
}
trap cleanup_check EXIT
orca plugin validate release/plugin --json > proof/validate.json
orca plugin inspect release/plugin --json > proof/inspect.json
test -s release/index.html
printf 'install\n' | release/安装并打开.command > proof/cancel.txt 2>&1
cp -R release/plugin release/安装并打开.command "$dir/"
printf '<!-- changed -->\n' >> "$dir/plugin/panel.html"
if printf 'CANCEL\n' | "$dir/安装并打开.command" > proof/altered.txt 2>&1; then
 print -u2 'modified package did not fail'
 exit 1
fi
grep '验收指纹不一致' proof/altered.txt
grep "$(plutil -extract result.contentHash raw -o - proof/inspect.json)" proof/cancel.txt
cp release/plugin/panel.html "$dir/plugin/"
printf '\n// corrupted\n' >> "$dir/plugin/track-8.js"
if printf 'CANCEL\n' | "$dir/安装并打开.command" > proof/altered-track.txt 2>&1; then
 print -u2 'modified song did not fail'
 exit 1
fi
grep '验收指纹不一致' proof/altered-track.txt
cp release/plugin/track-8.js "$dir/plugin/"
printf '\n// corrupted\n' >> "$dir/plugin/lobby-bgm.js"
if printf 'CANCEL\n' | "$dir/安装并打开.command" > proof/altered-lobby.txt 2>&1; then
 print -u2 'modified lobby did not fail'
 exit 1
fi
grep '验收指纹不一致' proof/altered-lobby.txt
cp release/plugin/lobby-bgm.js "$dir/plugin/"
printf '\n// corrupted\n' >> "$dir/plugin/track-23.js"
if printf 'CANCEL\n' | "$dir/安装并打开.command" > proof/altered-b-side.txt 2>&1; then
 print -u2 'modified B-side song did not fail'
 exit 1
fi
grep '验收指纹不一致' proof/altered-b-side.txt
