#!/usr/bin/env bash
# 为 WSLg 桌面安装 MealBox 的桌面入口与图标（任务栏 / 开始菜单使用）。
# 应用在 Wayland 下的 app_id 为 mealbox，桌面入口文件名与 StartupWMClass 需保持一致。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXECUTABLE="$ROOT/release/linux-unpacked/mealbox"
ICON="$ROOT/build/icon.png"

if [ ! -x "$EXECUTABLE" ]; then
  echo "未找到打包后的可执行文件：$EXECUTABLE" >&2
  echo "请先在项目目录执行 npm run package" >&2
  exit 1
fi

if [ ! -f "$ICON" ]; then
  echo "未找到图标文件：$ICON" >&2
  exit 1
fi

DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}"
DESKTOP_DIR="$DATA_DIR/applications"
mkdir -p "$DESKTOP_DIR"

cat > "$DESKTOP_DIR/mealbox.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=开饭盲盒
Name[en]=MealBox
GenericName=餐桌决策与库存管理
Comment=今天吃什么，开一盒就知道。
Exec=$EXECUTABLE
Icon=$ICON
Terminal=false
Categories=Utility;
StartupNotify=true
StartupWMClass=mealbox
EOF

for size in 16 32 48 64 128 256 512; do
  src="$ROOT/build/icons/${size}x${size}.png"
  [ -f "$src" ] || continue
  icon_dir="$DATA_DIR/icons/hicolor/${size}x${size}/apps"
  mkdir -p "$icon_dir"
  cp "$src" "$icon_dir/mealbox.png"
done

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "$DATA_DIR/icons/hicolor" >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DESKTOP_DIR" >/dev/null 2>&1 || true
fi

echo "已安装桌面入口：$DESKTOP_DIR/mealbox.desktop"
echo "已安装图标：$DATA_DIR/icons/hicolor/*/apps/mealbox.png"
