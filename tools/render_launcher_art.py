#!/usr/bin/env python3
"""Package the original YTArk artwork without redrawing it.

Install tools/requirements-branding.txt, then use --write or --check.
The source PNG is immutable: a red play mark with its ring on a white rounded
tile. Android draws its own tile around an icon, so the supplied one showed up as
a second, smaller outline inside it. The mark is lifted off the tile here, pixel
for pixel, and placed larger on a background that fills the whole icon.
"""
from __future__ import annotations

import argparse
import functools
import hashlib
import io
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'branding/ytark-launcher-source.png'
SOURCE_SHA256 = 'de815a58125d65b5e0dd8faab7e80cbeaa9d9a06025575b72968dd0884db4e28'
FONT = ROOT / 'branding/fonts/BarlowCondensed-Bold.ttf'
FONT_SHA256 = 'e476562ec9c1e16cf16475895b511f08c804f438cc9a9f80a44ea50a0eeb5b65'
MIPMAPS = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
# The smallest circle around the mark, in source pixels.
MARK_CENTER = (634, 636)
MARK_RADIUS = 546
# The mark's place inside that square. The supplied tile has stray flecks along its edge.
MARK_COLUMNS, MARK_ROWS = range(31, 1054), range(250, 820)
# The mark is red. Whatever has no more colour than this belongs to the tile:
# its white, its grey shading and edge, and the soft shadow under the mark.
TILE_SHADE = 24
# Android masks operate on the center 72dp of the 108dp layer. The circle around
# the mark is this wide, inside the 66dp that no mask may cut.
ADAPTIVE_SIZE = 65
ICON_FILL = 0.94
XML_HEADER = '<?xml version="1.0" encoding="utf-8"?>\n'


def source_image():
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError('Original launcher artwork changed; restore the supplied source PNG')
    with Image.open(SOURCE) as image:
        if image.size != (1254, 1254) or image.mode != 'RGBA':
            raise ValueError('Expected the original 1254x1254 RGBA artwork')
        return image.copy()


def png(image):
    output = io.BytesIO()
    image.save(output, format='PNG', compress_level=9)
    return output.getvalue()


@functools.lru_cache(maxsize=1)
def mark_image():
    """The supplied mark without the white tile: over white it looks as supplied."""
    x, y = MARK_CENTER
    source = source_image().convert('RGB').crop((x - MARK_RADIUS, y - MARK_RADIUS, x + MARK_RADIUS, y + MARK_RADIUS))
    clear = (255, 255, 255, 0)
    pixels = []
    for index, (red, green, blue) in enumerate(source.get_flattened_data()):
        cover = 255 - min(green, blue)
        colour = red - min(green, blue)
        if (colour <= TILE_SHADE or index // source.width not in MARK_ROWS
                or index % source.width not in MARK_COLUMNS):
            pixels.append(clear)
            continue
        # Undo the mix with white, then fade the light edge out instead of cutting it.
        lift = 255 - cover
        alpha = min(cover, (colour - TILE_SHADE) * 4)
        pixels.append((max(0, red - lift) * 255 // cover, (green - lift) * 255 // cover, (blue - lift) * 255 // cover, alpha))
    mark = Image.new('RGBA', source.size)
    mark.putdata(pixels)
    return mark


def place_mark(canvas, center, width):
    size = round(width)
    mark = mark_image().resize((size, size), Image.Resampling.LANCZOS)
    canvas.alpha_composite(mark, (round(center[0] - size / 2), round(center[1] - size / 2)))
    return canvas


def render_png(size):
    canvas = Image.new('RGBA', (size, size), '#FFFFFF')
    return png(place_mark(canvas, (size / 2, size / 2), size * ICON_FILL))


def launcher_fg_xml():
    return XML_HEADER + f'''<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:width="{ADAPTIVE_SIZE}dp" android:height="{ADAPTIVE_SIZE}dp" android:gravity="center">
        <bitmap android:src="@drawable/ytark_artwork" android:gravity="fill" android:filter="true" />
    </item>
</layer-list>
'''


def launcher_bg_xml():
    return XML_HEADER + '''<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#FFFFFFFF" />
</shape>
'''


def adaptive_icon_xml():
    return XML_HEADER + '''<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ytark_launcher_bg" />
    <foreground android:drawable="@drawable/ytark_launcher_fg" />
    <monochrome android:drawable="@drawable/ytark_launcher_monochrome" />
</adaptive-icon>
'''


def banner_png():
    # The mark straight on the banner, plus pinned OFL Barlow Condensed Bold (not YouTube's font).
    # BASIC layout avoids host-specific shaping engines for this ASCII wordmark.
    if hashlib.sha256(FONT.read_bytes()).hexdigest() != FONT_SHA256:
        raise ValueError('Bundled banner font changed; restore the pinned font')
    image = Image.new('RGBA', (640, 360), '#F5F6F8')
    place_mark(image, (168, 184), 312)
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype(str(FONT), size=112, layout_engine=ImageFont.Layout.BASIC)
    bounds = draw.textbbox((0, 0), 'YTArk', font=font)
    width, height = bounds[2] - bounds[0], bounds[3] - bounds[1]
    # Optical center within the space to the logo's right; never stretch glyphs.
    x = 328 + (288 - width) // 2 - bounds[0]
    y = (360 - height) // 2 - bounds[1]
    draw.text((x, y), 'YTArk', font=font, fill='#14181F')
    return png(image)


def artifacts():
    android = ROOT / 'android-updater'
    files = {
        ROOT / 'branding/ytark-launcher-512.png': render_png(512),
        android / 'drawable-nodpi/ytark_artwork.png': png(mark_image()),
        android / 'drawable-nodpi/ytark_tv_banner.png': banner_png(),
        android / 'ytark_launcher_fg.xml': launcher_fg_xml().encode(),
        android / 'ytark_launcher_bg.xml': launcher_bg_xml().encode(),
        android / 'ytark_banner.xml': (XML_HEADER + '<bitmap xmlns:android="http://schemas.android.com/apk/res/android" android:src="@drawable/ytark_tv_banner" android:gravity="fill" android:filter="true" />\n').encode(),
        android / 'mipmap-anydpi-v26/ytark_launcher.xml': adaptive_icon_xml().encode(),
    }
    for density, size in MIPMAPS.items():
        files[android / f'mipmap-{density}/ytark_launcher.png'] = render_png(size)
    return files


def artifact_matches(path, data):
    if not path.is_file():
        return False
    if path.suffix == '.png':
        # Pillow wheels can use different zlib implementations on Windows and
        # Linux. Require identical pixels, mode and dimensions, not identical
        # lossless compression. source_image() keeps the supplied PNG byte-exact.
        try:
            with Image.open(path) as actual, Image.open(io.BytesIO(data)) as expected:
                return (actual.mode == expected.mode and actual.size == expected.size
                        and actual.tobytes() == expected.tobytes())
        except OSError:
            return False
    return path.read_bytes() == data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--write', action='store_true')
    mode.add_argument('--check', action='store_true')
    args = parser.parse_args()
    files = artifacts()
    stale = []
    for path, data in files.items():
        if args.write:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            print(f'wrote {path.relative_to(ROOT)}')
        elif not artifact_matches(path, data):
            stale.append(str(path.relative_to(ROOT)))
    if stale:
        print('Stale branding artifacts: ' + ', '.join(stale), file=sys.stderr)
        return 1
    print(f'All {len(files)} artwork resources match the supplied source image.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
