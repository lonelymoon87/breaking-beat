#!/bin/zsh -f
set -eu
set -o pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
unset ORCA_PAIRING_CODE ORCA_ENVIRONMENT ORCA_CLI_COMMAND
cd -- "$(dirname -- "$0")"
cli='/Applications/Orca.app/Contents/Resources/bin/orca'
dir="$PWD/plugin"
verify() {
  (cd "$dir" && /usr/bin/shasum -a 256 -c - <<'SHAS'
SHA_TABLE
SHAS
  ) || { print -u2 '验收指纹不一致，停止安装。'; exit 1; }
  "$cli" plugin validate "$dir"
  found=$("$cli" plugin inspect "$dir" --json | /usr/bin/plutil -extract result.contentHash raw -o - -)
  [[ "$found" == 'HASH_VALUE' ]] || { print -u2 '验收指纹不一致，停止安装。'; exit 1; }
}
verify
print '验收指纹 HASH_VALUE'
print 'Install {{enName}} · {{zhName}} {{version}}. {{taglineEn}} Settings, history and scores stay on this device. Break reminders use read-only agent status.'
print '安装 {{zhName}} {{version}} · {{enName}}。{{taglineZh}}。设置、训练记录、打卡和成绩保存在本机。只读访问 Agent 状态，用于提醒你休息。'
read -r 'answer?输入 INSTALL 后安装到本机 Orca，其他输入取消 / Type INSTALL to install, anything else to cancel > '
[[ "$answer" == INSTALL ]] || exit 0
verify
# Ask Orca itself for the version/file/grant-bound approval. Never approve stale or ambiguous replies.
if reply=$("$cli" plugin install "$dir" --environment local --json); then
  print -r -- "$reply"
else
  result=$?
  [[ $result == 3 ]] || { print -u2 -r -- "$reply"; exit 1; }
  reason=$(print -r -- "$reply" | /usr/bin/plutil -extract error.code raw -o - -)
  [[ "$reason" == approval_required ]] || exit 1
  approval=$(print -r -- "$reply" | /usr/bin/grep -Eo 'ap1-[A-Za-z0-9_-]+' | /usr/bin/sort -u)
  [[ -n "$approval" && "$(print -r -- "$approval" | /usr/bin/wc -l)" -eq 1 ]] || exit 1
  verify
  "$cli" plugin install "$dir" --environment local --approve "$approval"
fi
"$cli" plugin open 'local.{{pluginId}}' --environment local --panel game
