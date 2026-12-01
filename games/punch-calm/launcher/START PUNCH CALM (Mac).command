#!/bin/bash
# PUNCH CALM - macOS. Không cần Internet. Lần đầu: chuột phải → Open (macOS hỏi vì tệp tải từ nơi khác).
cd "$(dirname "$0")" || exit 1
NODE="./runtime/darwin-$(uname -m | sed 's/x86_64/x64/')/node"
[ -x "$NODE" ] || NODE="$(command -v node)"
if [ -z "$NODE" ]; then echo "Thiếu Node runtime — chép lại gói đầy đủ."; read -r; exit 1; fi
xattr -dr com.apple.quarantine . 2>/dev/null
if "$NODE" server/syscheck.mjs --running --data data >/dev/null 2>&1; then open "http://localhost:8780/"; exit 0; fi
"$NODE" server/arena-server.mjs --dir app --data data --open
echo "Máy chủ PUNCH CALM đã dừng."; read -r
