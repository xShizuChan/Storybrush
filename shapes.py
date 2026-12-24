"""A rough drawing of a thing, in its real proportions and from the front. The checkpoint paints over it, so everything in a room is seen from the same side."""
import re
from PIL import Image, ImageDraw, ImageFilter

TINTS = [("white|marble|porcelain|ivory|bone|linen", (214, 210, 200)), ("gold|brass|copper|bronze|amber", (190, 146, 72)), ("mahogany|cherry|red|crimson|brick", (140, 72, 52)),
         ("dark wood|walnut|ebony|leather", (98, 66, 46)), ("iron|steel|metal|black|coal|obsidian", (96, 98, 106)), ("silver|chrome|stone|granite|concrete|slate|gr[ae]y|limestone", (168, 166, 160)),
         ("wood|oak|pine|plank|timber|rustic|crate|barrel|brown", (156, 112, 70)), ("green|leaf|leaves|moss|fern|plant|bush|grass", (92, 138, 74)), ("blue|crystal|quartz|glass|ice|water", (110, 158, 190)),
         ("purple|violet|amethyst", (136, 104, 170)), ("yellow|straw|hay", (206, 178, 96))]
# What the picture is called for the checkpoint, and how far it may move away from the rough drawing.
KINDS = {"shelf": ("one wide piece of furniture, flat front", .8), "bed": ("bed seen from the foot end, pillow at the top", .84), "round": ("round, standing upright, seen from the side with a little of its top", .87), "pole": ("tall and thin, upright", .87),
         "tree": ("whole tree with trunk and full round crown", .87), "plant": ("small plant growing up", .87), "stall": ("wooden counter with a cloth roof", .87), "table": ("furniture", .84),
         "stairs": ("flight of steps going up, seen from the front, handrail on both sides", .8), "stairs down": ("square opening in the floor with steps leading down into the dark", .78),
         "fountain": ("stone fountain, wide low basin of water, one column in the middle with a small bowl on top", .82),
         "statue": ("carved statue standing on a low pedestal, whole statue from head to base", .87),
         "pile": ("loose heap of many separate pieces, wide at the bottom, low at the sides", .87),
         "flat": ("lying flat on the ground, no thickness, seen from directly above, top-down view", .87), "box": ("one solid piece, flat front", .8)}


def tint(text):
    """The first color or material named in a description."""
    hits = [(m.start(), c) for w, c in TINTS if (m := re.search(rf"\b({w})", text, re.I))]
    return min(hits)[1] if hits else (160, 136, 110)


def deep(kind, d, h):
    """How much of the top and of the front you see, in tiles."""
    if kind == "flat":
        return d, 0
    if kind in ("tree", "pole", "plant", "statue", "pile"):
        return .2, h
    return d * (.4 if kind in ("round", "fountain") else .7), h * .8  # a round top seen from too high up turns into an egg


def size(kind, w, d, h):
    """Width and height of the picture, for a thing w by d tiles that's h meters tall."""
    if kind in ("tree", "pole", "plant", "statue"):
        w = max(w * .9, h * {"tree": .8, "pole": .36, "plant": 1.1, "statue": .45}[kind])
    elif kind == "round" and w * d <= 1:
        w = min(w, .5 + .5 * h)  # as wide as the game shows it; a flat, wide picture gets filled with two of them
    a = max(.45, min(2.2, w / sum(deep(kind, d, h))))
    return w, tuple(round((900 * 900 * f) ** .5 / 64) * 64 for f in (a, 1 / a))


def guide(kind, w, d, h, box, c):
    """The rough drawing: top and front of the thing in the color c, on white."""
    W, H = box
    im = Image.new("RGB", box, "white")
    g = ImageDraw.Draw(im)
    top, front = deep(kind, d, h)
    s = min(W * .84 / w, H * .88 / (top + front))
    bw, bt, bf, u = w * s, top * s, front * s, min(W, H) / 100
    x0, x1, y1 = (W - bw) / 2, (W + bw) / 2, (H + bt + bf) / 2
    ym, tall = y1 - bf, bt + bf
    y0 = ym - bt

    def f(k):
        return tuple(int(max(0, min(255, v * k))) for v in c)
    line = {"outline": f(.35), "width": max(2, int(u * .5))}

    def rect(a, b, e, z, k, **o):
        g.rectangle([a, b, max(a + 1, e), max(b + 1, z)], fill=f(k), **{**line, **o})

    def oval(a, b, e, z, k):
        g.ellipse([a, b, max(a + 1, e), max(b + 1, z)], fill=f(k), **line)
    if kind == "flat":
        (oval if w == d else rect)(x0, y0, x1, y1, 1)
    elif kind == "bed":
        m = bw * .09
        rect(x0, ym, x1, y1, .7)
        rect(x0, y0, x1, ym, 1)
        g.rounded_rectangle([x0 + m, y0 + min(m * .6, bt * .1), x1 - m, y0 + bt * .3], min(m, bt * .09), fill=(240, 238, 232), **line)
        rect(x0 + m * .4, y0 + bt * .36, x1 - m * .4, ym + bf * .25, 1.15)
    elif kind == "tree":
        wide = min(bw, tall * .75)
        tw = wide * .16
        g.polygon([(W / 2 - tw * .6, y1 - tall * .45), (W / 2 + tw * .6, y1 - tall * .45), (W / 2 + tw * 1.2, y1), (W / 2 - tw * 1.2, y1)], fill=(112, 84, 60), **line)
        for cx, cy, r in ((-.28, .38, .3), (.28, .38, .3), (0, .22, .34), (0, .42, .32), (-.16, .24, .26), (.17, .25, .26)):
            r, x, y = r * wide, W / 2 + cx * wide, y0 + cy * tall
            g.ellipse([x - r, y - r * .85, x + r, y + r * .85], fill=f(1 - .35 * cy))
    elif kind == "pile":
        for i in range(6):  # rows of lumps, each wider than the one above
            y, r, half = y0 + tall * (i + .8) / 6.6, tall / 9, bw * .5 * ((i + 1) / 6) ** .7
            for j in range(2 * i + 1):
                x = W / 2 + (j - i) / max(1, i) * (half - r)
                oval(x - r * 1.2, y - r, x + r * 1.2, y + r, .7 + .12 * ((i * 7 + j * 3) % 5))
    elif kind == "plant":
        for i in range(-4, 5):
            g.polygon([(W / 2 - u, y1), (W / 2 + u, y1), (W / 2 + i * bw * .12, y0 + abs(i) / 10 * tall)], fill=f(1 - .06 * abs(i)))
    elif kind == "pole":
        t = bw * .09
        rect(W / 2 - t, y0 + tall * .2, W / 2 + t, y1 - bw * .1, .8)
        oval(W / 2 - bw * .24, y1 - bw * .16, W / 2 + bw * .24, y1, .65)
        g.rounded_rectangle([W / 2 - bw * .2, y0, W / 2 + bw * .2, y0 + tall * .24], bw * .05, fill=f(1.3), **line)
    elif kind == "round":
        e = min(max(bt, bw * .3), tall * .9) / 2
        oval(x0, y1 - 2 * e, x1, y1, .75)
        if y0 + e < y1 - e:
            g.rectangle([x0 + 2, y0 + e, x1 - 2, y1 - e], fill=f(.8))
            for x in (x0, x1):
                g.line([(x, y0 + e), (x, y1 - e)], fill=f(.35), width=line["width"])
        oval(x0, y0, x1, y0 + 2 * e, 1.15)
    elif kind == "shelf":
        rect(x0, ym, x1, y1, .8)
        rect(x0, y0 + bt * .35, x1, ym, 1.15)
        m, n = bw * .06, max(2, round(h * 2))
        for i in range(n):
            a = ym + m * .6 + (bf - m) * i / n
            rect(x0 + m, a, x1 - m, a + (bf - m) / n - m * .5, .45)
    elif kind == "table":
        t, l = max(bf * .2, u * 2), bw * .09
        rect(x0 + l * .4, ym + t, x1 - l * .4, y1 - bf * .35, .45, outline=None)
        for x in (x0, x1 - l):
            rect(x, ym, x + l, y1, .75)
        rect(x0, y0, x1, ym, 1.15)
        rect(x0, ym, x1, ym + t, .85)
    elif kind == "fountain":
        water, e = (120, 176, 206), max(bw * .09, u * 2)
        r = min(bw * .5, tall * .9)
        oval(W / 2 - r, y1 - 2 * e, W / 2 + r, y1, .7)
        g.rectangle([W / 2 - r + 2, y1 - tall * .16 - e, W / 2 + r - 2, y1 - e], fill=f(.85))
        oval(W / 2 - r, y1 - tall * .16 - 2 * e, W / 2 + r, y1 - tall * .16, 1.2)
        g.ellipse([W / 2 - r * .9, y1 - tall * .16 - 1.8 * e, W / 2 + r * .9, y1 - tall * .16 - e * .2], fill=water)
        rect(W / 2 - r * .1, y0 + tall * .2, W / 2 + r * .1, y1 - tall * .16 - e * .8, .9)
        b, y = r * .42, y0 + tall * .24
        g.pieslice([W / 2 - b, y - b * .5, W / 2 + b, y + b * .6], 0, 180, fill=f(.85), **line)
        oval(W / 2 - b, y - b * .16, W / 2 + b, y + b * .2, 1.2)
        g.ellipse([W / 2 - b * .85, y - b * .11, W / 2 + b * .85, y + b * .15], fill=water)
        rect(W / 2 - r * .05, y0, W / 2 + r * .05, y, 1)
    elif kind == "statue":
        b = min(bw * .5, tall * .2)
        rect(W / 2 - b, y1 - tall * .14, W / 2 + b, y1, .75)
        g.polygon([(W / 2 - b * .5, y0 + tall * .24), (W / 2 + b * .5, y0 + tall * .24), (W / 2 + b * .8, y0 + tall * .5), (W / 2 + b * .6, y1 - tall * .14), (W / 2 - b * .6, y1 - tall * .14), (W / 2 - b * .8, y0 + tall * .5)], fill=f(1), **line)
        oval(W / 2 - tall * .07, y0 + tall * .04, W / 2 + tall * .07, y0 + tall * .24, 1.1)
    elif kind == "stairs":
        n = 7
        for i in range(n):  # every step a little narrower and higher
            a, b, m = y1 - tall * .86 * i / n, y1 - tall * .86 * (i + 1) / n, bw * (.12 + .01 * i)
            rect(x0 + m, b, x1 - m, a, .6)
            rect(x0 + m, b, x1 - m, b + (a - b) * .5, 1.2)
        for x, z in ((x0 + bw * .1, x0 + bw * .16), (x1 - bw * .1, x1 - bw * .16)):
            g.line([(x, y1), (x, y1 - tall * .2), (z, y0), (z, y0 + tall * .2)], fill=f(.45), width=int(bw * .035))
    elif kind == "stairs down":
        rect(x0, y0, x1, y1, 1.15)
        m, n = bw * .11, 6
        for i in range(n):  # and darker the further down
            a, b = y1 - m - (tall - 2 * m) * i / n, y1 - m - (tall - 2 * m) * (i + 1) / n
            rect(x0 + m, b, x1 - m, a, .95 - .15 * i)
            rect(x0 + m, b, x1 - m, b + (a - b) * .35, .5 - .07 * i)
    elif kind == "stall":
        l = bw * .05
        for x in (x0 + l, x1 - l * 2):
            rect(x, y0 + bt * .5, x + l, y1, .7)
        rect(x0 + l, y1 - tall * .36, x1 - l, y1, .8)
        rect(x0 + l * .5, y1 - tall * .42, x1 - l * .5, y1 - tall * .34, 1.1)
        for i in range(6):
            a = x0 + bw * i / 6
            g.rectangle([a, y0, a + bw / 6, y0 + tall * .34], fill=(236, 226, 204) if i % 2 else f(1.1), **line)
    else:
        rect(x0, y0, x1, ym, 1.2)
        rect(x0, ym, x1, y1, .82)
    return im.filter(ImageFilter.GaussianBlur(u * .35))
