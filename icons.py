"""Fabrique les icônes de Mes Heures : une horloge, avec l'arc jaune des heures sup.
Lancer : python icons.py"""
import math
from PIL import Image, ImageDraw

BLUE, BLUE2, WHITE, SUN = (43, 102, 254), (27, 71, 214), (255, 255, 255), (255, 198, 61)
S = 2048  # dessin en grand puis réduit, pour des bords nets


def icon():
    # fond : dégradé vertical discret, plein cadre (le téléphone arrondit lui-même les coins)
    grad = Image.new('RGB', (1, 256))
    for y in range(256):
        t = y / 255
        grad.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(BLUE, BLUE2)))
    img = grad.resize((S, S))
    d = ImageDraw.Draw(img)
    c, r, w = S / 2, S * .285, S * .082
    box = [c - r, c - r, c + r, c + r]

    def dot(angle, color, size):
        a = math.radians(angle)
        x, y = c + (r - w / 2) * math.cos(a), c + (r - w / 2) * math.sin(a)
        d.ellipse([x - size / 2, y - size / 2, x + size / 2, y + size / 2], fill=color)

    d.arc(box, 0, 360, fill=WHITE, width=round(w))
    d.arc(box, -90, 15, fill=SUN, width=round(w))
    for angle in (-90, 15):
        dot(angle, SUN, w)

    def hand(x, y, width):
        d.line([c, c, x, y], fill=WHITE, width=round(width))
        for px, py in ((c, c), (x, y)):
            d.ellipse([px - width / 2, py - width / 2, px + width / 2, py + width / 2], fill=WHITE)

    hand(c, c - r * .52, S * .060)
    hand(c + r * .38, c + r * .24, S * .060)
    return img


big = icon()
for name, size in (('icon-512.png', 512), ('icon-180.png', 180)):
    big.resize((size, size), Image.LANCZOS).save(name, optimize=True)
print('ok')
