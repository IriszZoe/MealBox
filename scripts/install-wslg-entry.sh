#!/usr/bin/env bash
# 为 WSLg 桌面安装 MealBox 的系统级桌面入口与图标（任务栏 / 开始菜单使用）。
# WSLg 的 app_list_monitor_thread 只监听 /usr/share/applications（以及 snap 目录），
# 不扫描 ~/.local/share/applications；且 Wayland 下任务栏图标按 app_id 匹配桌面入口 key，
# 当前 app_id 为 mealbox，所以入口文件名必须是 mealbox.desktop。需要 root 权限。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXECUTABLE="$ROOT/release/linux-unpacked/mealbox"

if [ "$(id -u)" -ne 0 ]; then
  echo "需要 root 权限写入 /usr/share/applications 与 /usr/share/icons（WSLg 只扫描系统级桌面入口）。" >&2
  echo "请执行：sudo bash \"$0\"" >&2
  exit 1
fi

if [ ! -x "$EXECUTABLE" ]; then
  echo "未找到打包后的可执行文件：$EXECUTABLE" >&2
  echo "请先执行 npm run package" >&2
  exit 1
fi

DESKTOP_DIR="/usr/share/applications"
mkdir -p "$DESKTOP_DIR"

for size in 16 32 48 64 128 256 512; do
  src="$ROOT/build/icons/${size}x${size}.png"
  [ -f "$src" ] || continue
  install -Dm644 "$src" "/usr/share/icons/hicolor/${size}x${size}/apps/mealbox.png"
done
install -Dm644 "$ROOT/build/icon.png" "/usr/share/pixmaps/mealbox.png"

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
fi

# 图标就绪后再写桌面入口，避免 WSLg 首次扫描时只看到入口、找不到图标
cat > "$DESKTOP_DIR/mealbox.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=开饭盲盒
Name[en]=MealBox
GenericName=餐桌决策与库存管理
Comment=今天吃什么，开一盒就知道。
Exec=$EXECUTABLE
Icon=mealbox
Terminal=false
Categories=Utility;
StartupNotify=true
StartupWMClass=mealbox
EOF
chmod 644 "$DESKTOP_DIR/mealbox.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DESKTOP_DIR" >/dev/null 2>&1 || true
fi

echo "已安装桌面入口：$DESKTOP_DIR/mealbox.desktop"
echo "已安装图标：/usr/share/icons/hicolor/*/apps/mealbox.png 与 /usr/share/pixmaps/mealbox.png"
echo "WSLg 会监听 /usr/share/applications 变更；如任务栏未立即刷新，请关闭后重新打开 MealBox 窗口。"
