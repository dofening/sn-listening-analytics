"""Render the original S/N monogram. Requires Pillow only when changing the artwork."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent.parent
size = 2048
scale = size / 512
image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)
red = (218, 47, 66, 255)


def cubic(a, b, c, d):
    result = []
    for i in range(101):
        t = i / 100
        s = 1 - t
        result.append(tuple(s**3*a[j] + 3*s*s*t*b[j] + 3*s*t*t*c[j] + t**3*d[j] for j in (0, 1)))
    return result


def stroke(points, width):
    points = [(round(x*scale), round(y*scale)) for x, y in points]
    radius = round(width*scale/2)
    draw.line(points, fill=red, width=2*radius, joint="curve")
    for x, y in (points[0], points[-1]):
        draw.ellipse((x-radius, y-radius, x+radius, y+radius), fill=red)


# A curved S and the rising/falling signal of an N, drawn as two independent strokes.
stroke(cubic((208, 171), (168, 127), (67, 135), (67, 205)) +
       cubic((67, 205), (67, 270), (207, 229), (207, 304)) +
       cubic((207, 304), (207, 372), (111, 382), (62, 333)), 40)
stroke([(271, 357), (271, 157), (383, 351), (383, 152)], 40)
stroke([(385, 252), (410, 252), (423, 220), (441, 283), (454, 247), (473, 247)], 14)
image = image.resize((512, 512), Image.Resampling.LANCZOS)
image.save(root / "web" / "icon.png", optimize=True)
image.save(root / "windows" / "icon.ico", sizes=[(n, n) for n in (16,24,32,48,64,128,256)])
