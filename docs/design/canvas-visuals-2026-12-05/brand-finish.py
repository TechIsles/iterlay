"""对 Iterlay 已生成的视觉稿做本地品牌配色，完整保留摄影区域。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps, PngImagePlugin

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "branded"
OUTPUT.mkdir(exist_ok=True)
ICON = ROOT.parents[2] / "src/assets/app-icon-default.png"

SCREENS = {
    "01-workspace-light": {
        "photos": [(622, 144, 1279, 809), (1330, 145, 1707, 455), (1330, 511, 1707, 810), (1807, 1051, 2023, 1124), (28, 253, 102, 492)],
        "selection": [(16, 247, 306, 326), (354, 124, 426, 200)],
        "buttons": [(1520, 1056, 1678, 1118)],
    },
    "02-image-edit-light": {
        "photos": [(505, 183, 1243, 916), (601, 949, 1140, 1096), (1456, 211, 1633, 385), (1508, 594, 1776, 854), (28, 253, 102, 492)],
        "selection": [(16, 247, 306, 326)],
        "buttons": [(1883, 1050, 2021, 1111)],
    },
    "03-workspace-dark": {
        "dark": True,
        "photos": [(575, 184, 1267, 871), (1304, 184, 1795, 504), (1310, 559, 1796, 871), (1803, 1048, 2024, 1125), (28, 253, 102, 492)],
        "selection": [(16, 247, 312, 328), (358, 126, 424, 194)],
        "buttons": [(1166, 1057, 1321, 1114)],
    },
    "04-empty-canvas-light": {
        "photos": [(836, 615, 1048, 815), (1055, 599, 1272, 807), (1281, 621, 1486, 815), (28, 253, 102, 492)],
        "selection": [(16, 247, 306, 326), (354, 124, 426, 200)],
        "buttons": [(891, 370, 1147, 443), (1519, 1057, 1678, 1119)],
    },
}


def within(x, y, boxes):
    return any(l <= x < r and t <= y < b for l, t, r, b in boxes)


for name, spec in SCREENS.items():
    # 侧栏缩略图分别保护，避免将图片外的选中背景一并保留成旧配色。
    spec["photos"] = spec["photos"][:-1] + [(32, 256, 97, 319), (32, 341, 97, 404), (32, 426, 97, 488)]
    if name == "04-empty-canvas-light":
        spec["photos"] = spec["photos"][:-3] + [(32, 341, 97, 404), (32, 426, 97, 488)]
    source = Image.open(ROOT / "screens" / f"{name}.png").convert("RGB")
    image = source.copy()
    pixels = image.load()
    source_pixels = source.load()
    dark = spec.get("dark", False)
    for y in range(image.height):
        for x in range(image.width):
            if within(x, y, spec["photos"]):
                continue
            r, g, b = source_pixels[x, y]
            lum = round(0.2126 * r + 0.7152 * g + 0.0722 * b)
            if dark:
                # 将偏绿的 UI 表面统一为偏蓝石墨灰，摄影不参与换色。
                if max(r, g, b) - min(r, g, b) < 50 and lum < 150:
                    pixels[x, y] = (max(0, lum - 5), lum, min(255, lum + 10))
            elif max(r, g, b) - min(r, g, b) < 42 and lum > 100:
                pixels[x, y] = (min(255, round(lum * 0.97 + 5)), min(255, round(lum * 0.98 + 4)), min(255, round(lum * 0.99 + 5)))
            if within(x, y, spec["selection"]):
                if dark and x < 320:
                    amount = max(0, min(1, (230 - lum) / 140))
                    pixels[x, y] = (max(0, round(lum - 30 * amount)), max(0, round(lum - 12 * amount)), min(255, round(lum + 40 * amount)))
                elif not dark and lum > 150 and g >= b + 3:
                    pixels[x, y] = (max(0, lum - 16), min(255, lum - 3), min(255, lum + 20))
            if within(x, y, spec["buttons"]):
                if not dark and lum < 150:
                    shade = round((lum - 45) * 0.15)
                    pixels[x, y] = (max(0, 36 + shade), max(0, 86 + shade), max(0, 221 + shade))
                elif dark and lum > 125 and g > b:
                    pixels[x, y] = (117, 158, 255)

    # 保留产品现有字标，前置现有蓝色 App 标志。
    word = source.crop((32, 14, 184, 64))
    gray = ImageOps.grayscale(word)
    alpha = gray.point(lambda v: max(0, min(255, (v - 100) * 3))) if dark else gray.point(lambda v: max(0, min(255, (180 - v) * 3)))
    word_color = (238, 243, 255) if dark else (25, 34, 53)
    tinted_word = Image.new("RGB", word.size, word_color)
    draw = ImageDraw.Draw(image)
    header = pixels[225, 40]
    draw.rectangle((20, 10, 239, 71), fill=header)
    image.paste(tinted_word, (86, 14), alpha)
    icon = Image.open(ICON).convert("RGBA")
    icon = icon.crop(icon.getbbox()).resize((42, 42), Image.Resampling.LANCZOS)
    image.paste(icon, (31, 18), icon)
    # 两段短横线呼应标志的叠层结构，作为当前画板的轻量识别细节。
    color = (117, 158, 255) if dark else (36, 86, 221)
    draw.rectangle((369, 77, 405, 79), fill=color)
    draw.rectangle((410, 77, 422, 79), fill=color)

    # 版本框的细线单独替换，版本摄影的内部像素保持原样。
    if name == "02-image-edit-light":
        draw.rounded_rectangle((783, 950, 958, 1095), radius=19, outline=(64, 110, 221), width=3)
        draw.rounded_rectangle((846, 1102, 897, 1134), radius=15, fill=(211, 224, 252))
        label = source.crop((853, 1105, 891, 1131))
        label_mask = ImageOps.grayscale(label).point(lambda v: max(0, min(255, (150 - v) * 3)))
        image.paste(Image.new("RGB", label.size, (25, 34, 53)), (853, 1105), label_mask)
    if dark:
        # 只覆盖原有选中轮廓，图片内部不参与颜色识别。
        draw.rounded_rectangle((1306, 184, 1794, 504), radius=22, outline=(117, 158, 255), width=5)
        draw.rounded_rectangle((360, 129, 419, 191), radius=10, fill=(117, 158, 255))
        arrow = source.crop((371, 139, 409, 183))
        arrow_mask = ImageOps.grayscale(arrow).point(lambda v: max(0, min(255, (130 - v) * 3)))
        image.paste(Image.new("RGB", arrow.size, (22, 31, 49)), (371, 139), arrow_mask)

    metadata = PngImagePlugin.PngInfo()
    metadata.add_text("Description", "Iterlay 画板视觉稿；AI 生成底稿，本地蓝色品牌精修；2048×1152 为本地等比留白交付。")
    metadata.add_text("SourcePrompt", (ROOT / f"{name}.prompt.txt").read_text())
    metadata.add_text("BrandFinish", "现有蓝色 App 标志 + 品牌蓝按钮/选中态 + 冷白/石墨色 UI；摄影区域保留。")
    image.save(OUTPUT / f"{name}.png", pnginfo=metadata)
    print(f"已完成 {name}：{image.width}×{image.height}")
