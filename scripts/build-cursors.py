#!/usr/bin/env python3
"""生成 MealBox 暖色主题光标（基于系统 Adwaita 光标的形状重新上色）。

- 输入：/usr/share/icons/Adwaita/cursors（Xcursor 二进制）
- 输出：build/cursors/mealbox/{index.theme,cursors/*}
- 颜色：默认 / 手型 / 文本 / 缩放等统一用奶油白填充 + 深棕描边（在各皮肤下都协调）；
  禁止类用暖红描边；动画光标 wait/progress 只保留第一帧（避免 9MB 体积，且静态即可）
- 仅用 Python 标准库；生成结果提交到仓库，运行时不需要系统依赖。
"""
import math
import os
import shutil
import struct

SRC = '/usr/share/icons/Adwaita/cursors'
OUT_ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'build', 'cursors')
THEME = 'mealbox'
OUT_CURSORS = os.path.join(OUT_ROOT, THEME, 'cursors')

CREAM = (0xFF, 0xF7, 0xEC)
DANGER_FILL = (0xFF, 0xD3, 0xC8)
BROWN = (0x4A, 0x2F, 0x1B)
DANGER_OUTLINE = (0xA3, 0x3A, 0x3A)

DANGER_CURSORS = {'not-allowed', 'no-drop'}
ANIMATED_THIN = {'wait', 'progress'}
# Adwaita 最小图块为 24px；补充更小的名义尺寸，避免缩小光标时被放大到 24px
DERIVED_SIZES = (12, 16, 20, 32)


def scheme_for(name):
    if name in DANGER_CURSORS:
        return DANGER_FILL, DANGER_OUTLINE
    return CREAM, BROWN


def read_xcursor(path):
    data = open(path, 'rb').read()
    magic, header_len, version, ntoc = struct.unpack('<4sIII', data[:16])
    if magic != b'Xcur':
        raise ValueError(f'not an Xcursor file: {path}')
    images = []
    for i in range(ntoc):
        typ, subtype, pos = struct.unpack('<III', data[16 + i * 12:28 + i * 12])
        if typ != 0xFFFD0002:
            continue
        (hdr, ctype, nominal, cver, width, height, xhot, yhot, delay) = struct.unpack(
            '<IIIIIIIII', data[pos:pos + 36]
        )
        pixels = list(struct.unpack('<%dI' % (width * height), data[pos + 36:pos + 36 + width * height * 4]))
        images.append({
            'subtype': subtype,
            'nominal': nominal,
            'version': cver,
            'width': width,
            'height': height,
            'xhot': xhot,
            'yhot': yhot,
            'delay': delay,
            'pixels': pixels,
        })
    return images


def recolor_pixels(pixels, fill, outline):
    out = []
    fr, fg, fb = fill
    orr, og, ob = outline
    for p in pixels:
        a = (p >> 24) & 0xFF
        if a == 0:
            out.append(0)
            continue
        r = (p >> 16) & 0xFF
        g = (p >> 8) & 0xFF
        b = p & 0xFF
        # Xcursor 像素为预乘 ARGB，先还原灰度：Adwaita 光标主体为黑色、外描边为白色，
        # 因此黑色映射为主题填充色、白色映射为深色描边（t=1 为白色）
        if a < 255:
            cr = min(255, round(r * 255 / a))
            cg = min(255, round(g * 255 / a))
            cb = min(255, round(b * 255 / a))
        else:
            cr, cg, cb = r, g, b
        t = ((cr + cg + cb) / 3) / 255
        nr = round(fr + (orr - fr) * t)
        ng = round(fg + (og - fg) * t)
        nb = round(fb + (ob - fb) * t)
        # 重新预乘
        nr = round(nr * a / 255)
        ng = round(ng * a / 255)
        nb = round(nb * a / 255)
        out.append((a << 24) | (nr << 16) | (ng << 8) | nb)
    return out


def scale_image(src, size):
    """对预乘 ARGB 图像做面积平均缩小，生成小尺寸图块。"""
    sw, sh = src['width'], src['height']
    pixels = src['pixels']
    out = []
    for y in range(size):
        y0, y1 = y * sh / size, (y + 1) * sh / size
        for x in range(size):
            x0, x1 = x * sw / size, (x + 1) * sw / size
            sa = sr = sg = sb = wsum = 0.0
            for sy in range(int(y0), min(sh, math.ceil(y1))):
                wy = min(sy + 1, y1) - max(sy, y0)
                if wy <= 0:
                    continue
                for sx in range(int(x0), min(sw, math.ceil(x1))):
                    wx = min(sx + 1, x1) - max(sx, x0)
                    if wx <= 0:
                        continue
                    w = wx * wy
                    p = pixels[sy * sw + sx]
                    sa += ((p >> 24) & 0xFF) * w
                    sr += ((p >> 16) & 0xFF) * w
                    sg += ((p >> 8) & 0xFF) * w
                    sb += (p & 0xFF) * w
                    wsum += w
            if wsum == 0:
                out.append(0)
                continue
            a = min(255, round(sa / wsum))
            r = min(a, round(sr / wsum))
            g = min(a, round(sg / wsum))
            b = min(a, round(sb / wsum))
            out.append((a << 24) | (r << 16) | (g << 8) | b)
    return {
        'subtype': size,
        'nominal': size,
        'version': src['version'],
        'width': size,
        'height': size,
        'xhot': max(0, min(size - 1, round(src['xhot'] * size / sw))),
        'yhot': max(0, min(size - 1, round(src['yhot'] * size / sh))),
        'delay': src['delay'],
        'pixels': out,
    }


def write_xcursor(path, images):
    ntoc = len(images)
    header = struct.pack('<4sIII', b'Xcur', 16, 0x00010000, ntoc)
    toc_len = ntoc * 12
    pos = 16 + toc_len
    toc = []
    chunks = []
    for img in images:
        toc.append(struct.pack('<III', 0xFFFD0002, img['nominal'], pos))
        chunk = struct.pack(
            '<IIIIIIIII',
            36,
            0xFFFD0002,
            img['nominal'],
            img['version'],
            img['width'],
            img['height'],
            img['xhot'],
            img['yhot'],
            img['delay'],
        )
        chunk += struct.pack('<%dI' % len(img['pixels']), *img['pixels'])
        chunks.append(chunk)
        pos += len(chunk)
    with open(path, 'wb') as f:
        f.write(header + b''.join(toc) + b''.join(chunks))


def main():
    if not os.path.isdir(SRC):
        raise SystemExit(f'找不到系统光标主题：{SRC}')
    if os.path.isdir(OUT_ROOT):
        shutil.rmtree(OUT_ROOT)
    os.makedirs(OUT_CURSORS, exist_ok=True)

    for entry in sorted(os.scandir(SRC), key=lambda e: e.name):
        src = entry.path
        dst = os.path.join(OUT_CURSORS, entry.name)
        if entry.is_symlink():
            os.symlink(os.readlink(src), dst)
            continue
        images = read_xcursor(src)
        if entry.name in ANIMATED_THIN:
            # 只保留每个尺寸的第一帧（原始文件为 60 帧 × 6 尺寸）
            seen = set()
            first_frame = []
            for img in images:
                if img['nominal'] in seen:
                    continue
                seen.add(img['nominal'])
                first_frame.append(img)
            images = first_frame
        fill, outline = scheme_for(entry.name)
        for img in images:
            img['pixels'] = recolor_pixels(img['pixels'], fill, outline)
        # 基于最大的 96px 图块补充小尺寸图块（12/16/20/32），缩小光标时保持清晰
        largest = max(images, key=lambda img: img['width'])
        existing = {img['nominal'] for img in images}
        for size in DERIVED_SIZES:
            if size not in existing:
                images.append(scale_image(largest, size))
        images.sort(key=lambda img: img['nominal'])
        write_xcursor(dst, images)

    with open(os.path.join(OUT_ROOT, THEME, 'index.theme'), 'w', encoding='utf-8') as f:
        f.write('[Icon Theme]\nName=MealBox\nComment=MealBox warm cursor theme\nInherits=Adwaita\n')

    # Chromium 在 Wayland 下按 GTK 设置请求光标主题名（可能是 default / Adwaita / Yaru 等），
    # 把常见主题名做成指向 mealbox 的别名，配合 XCURSOR_PATH 优先命中我们的主题
    for alias in ('default', 'Adwaita', 'Yaru', 'whiteglass'):
        link = os.path.join(OUT_ROOT, alias)
        if os.path.lexists(link):
            os.remove(link)
        os.symlink(THEME, link)

    total = sum(
        os.path.getsize(os.path.join(dp, fn))
        for dp, _, fns in os.walk(OUT_ROOT)
        for fn in fns
        if not os.path.islink(os.path.join(dp, fn))
    )
    print(f'生成主题 {THEME}，共 {len(os.listdir(OUT_CURSORS))} 个光标条目，约 {total / 1024 / 1024:.2f} MB')


if __name__ == '__main__':
    main()
