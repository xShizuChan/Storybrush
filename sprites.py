"""Turns a 3x4 RPG Maker style picture (front, left, right, back rows) into an Anywhere RPG walking sheet.

Game sheet: 8 direction rows (south, south-west, west, north-west, north, north-east, east, south-east)
by 8 frames. Frame 0 of each row is the standing pose. Any size works as long as it is an 8x8 grid.
"""
import io
import numpy as np
from PIL import Image
from scipy import ndimage

CELL = 256           # twice the detail of the game's own 128px frames
HEIGHT, FOOT = 180, 224   # the stock characters' typical height and foot line, at this size
ROWS = [0, 1, 1, 1, 3, 2, 2, 2]      # which picture row each game direction uses
WALK = [1, 0, 0, 1, 1, 2, 2, 1]      # which picture column each walking frame uses (1 = standing)


def cut_out(img):
    """White background -> transparent. Only what touches the edges: closed-in white is nearly always a beard, apron or armor."""
    rgb = np.asarray(img.convert("RGB")).astype(int)
    lab, _ = ndimage.label(rgb.min(axis=2) >= 244)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, edge[edge > 0])
    wide = max(1, rgb.shape[1] // 512)  # the pale fringe next to it is wider in a bigger picture
    for _ in range(wide):
        bg |= ndimage.binary_dilation(bg) & (rgb.min(axis=2) > 170)
    if wide > 1:
        bg = ndimage.binary_dilation(bg)  # and one more dot of blended edge, which the smaller game size never shows
    return np.dstack([rgb, np.where(bg, 0, 255)]).astype(np.uint8)


def split(rgba, rows=4, cols=3):
    """One image per figure, row by row. Whole connected shapes go to the cell holding their center, so nothing is cut at cell edges."""
    h, w = rgba.shape[:2]
    lab, n = ndimage.label(rgba[..., 3] > 0, np.ones((3, 3)))
    cells = [[np.zeros((h, w), bool) for _ in range(cols)] for _ in range(rows)]
    for i, (cy, cx) in enumerate(ndimage.center_of_mass(lab > 0, lab, range(1, n + 1)), 1):
        part = lab == i
        if part.sum() >= 12:  # drop specks
            cells[min(rows - 1, int(cy / h * rows))][min(cols - 1, int(cx / w * cols))] |= part
    out = []
    for row in cells:
        for m in row:
            ys, xs = np.nonzero(m)
            if len(ys) < 400 or ys.max() - ys.min() > h * .33 or xs.max() - xs.min() > w * 1.35 / cols or ys.max() - ys.min() < h * .12:
                raise ValueError("the picture didn't come out as separate figures")
            fig = rgba.copy()
            fig[~m] = 0
            out.append(Image.fromarray(fig[ys.min():ys.max() + 1, xs.min():xs.max() + 1]))
    return out


def crisp(fig):
    """A clean edge and a thin dark outline, so a figure stands out on any ground instead of fading into it."""
    a = np.pad(np.asarray(fig), ((1, 1), (1, 1), (0, 0)))  # room for the outline
    solid = a[..., 3] >= 128
    a[..., 3] = np.where(solid, 255, 0)
    a[ndimage.binary_dilation(solid) & ~solid] = (26, 22, 30, 255)
    return Image.fromarray(a)


def twelve(img):
    rgba = cut_out(img)
    try:
        return split(rgba)
    except ValueError:  # sometimes there is an extra side row: front, left, side, right, back
        figs = split(rgba, 5)
        return figs[:6] + figs[9:]


def game_sheet(img):
    return lay(twelve(img), ROWS)


def lay(figs, rows, edge=True):
    """Figures, three for each direction there is -> the game's sheet. rows: which of those directions each of the game's eight uses."""
    k = HEIGHT / np.median([f.height for f in figs])
    frames = []
    for f in figs:
        f = f.resize((max(1, round(f.width * k)), max(1, round(f.height * k))), Image.LANCZOS)
        cell = Image.new("RGBA", (CELL, CELL))
        f = crisp(f) if edge else f
        cell.paste(f, ((CELL - f.width) // 2, FOOT + 1 - f.height), f if edge else None)  # soft edges as they are
        frames.append(cell)
    sheet = Image.new("RGBA", (CELL * 8, CELL * 8))
    for y, r in enumerate(rows):
        for x, c in enumerate(WALK):
            sheet.paste(frames[r * 3 + c], (x * CELL, y * CELL))
    buf = io.BytesIO()
    sheet.save(buf, "PNG")
    return buf.getvalue()


# The 3D style: all eight directions on one page, so one more drawing turns them into the same smooth figure.
# The picture has no diagonals, so they are worked out from the front and the side: rough, but the drawing cleans them up.
PAGE, TALL = (256, 384), 340  # one figure's place on the page, and its height


def turned(front, side, edge=.5):
    """Someone from the front, and with that front to the left of the picture -> halfway between. Every line of a body is an oval with both pictures wrapped around it.
    edge: how far the front reaches around; a face more than a back, or it gets a third eye."""
    h = len(front)

    def rows(a):  # middle and half width of each line
        m = a[..., 3] > 0
        ok = np.flatnonzero(m.any(axis=1))
        lo, hi = (ndimage.gaussian_filter1d(np.interp(np.arange(h), ok, v[ok]), 2) for v in (m.argmax(axis=1), m.shape[1] - 1 - m[:, ::-1].argmax(axis=1)))
        return (lo + hi)[:, None] / 2, np.maximum(2, (hi - lo) / 2)[:, None]
    (cf, a), (cs, b), s = rows(front), rows(side), .5 ** .5
    w = round(max(front.shape[1], side.shape[1]) * 1.5)
    x = np.arange(w)[None] - w / 2 - (cf - front.shape[1] / 2 + cs - side.shape[1] / 2) * s
    p, q = (1 / a ** 2 + 1 / b ** 2) / 2, x * (1 / a ** 2 - 1 / b ** 2)
    inside = q * q - 4 * p * (x * x * p - 1)
    deep = (np.sqrt(np.maximum(inside, 0)) - q) / (2 * p)
    across, toward = (x + deep) * s, (deep - x) * s  # the spot on the body, as the front and the side see it
    nx, nz = np.maximum(across / a ** 2, 0), np.maximum(toward / b ** 2, 0)
    mix = np.clip((nx / (nx + nz + 1e-9) - edge) * 7 + .5, 0, 1)[..., None]
    line = np.arange(h)[:, None]
    f, g = (pic[line, np.clip(np.round(u), 0, pic.shape[1] - 1).astype(int)] for pic, u in ((front, cf + across), (side, cs - toward)))
    mix = np.where(f[..., 3:] == 0, 1, np.where(g[..., 3:] == 0, 0, mix))
    out = f * (1 - mix) + g * mix
    out[..., 3] = np.where((inside > 0) & (np.maximum(f[..., 3], g[..., 3]) > 0), 255, 0)
    return out


def turnaround(img):
    """The 3x4 picture -> a page with the game's eight directions, three steps each."""
    figs = twelve(img)
    k = min(TALL / np.median([f.height for f in figs]), 236 / max(f.width for f in figs))

    def grown(f):
        a = np.asarray(f.resize((max(8, round(f.width * k)), TALL if k * f.height > TALL * .9 else round(f.height * k)), Image.LANCZOS)).astype(float)
        a = np.pad(a, ((TALL - len(a), 0), (0, 0), (0, 0)))
        a[..., 3] = np.where(a[..., 3] > 127, 255, 0)
        return a
    front, left, right, back = ([grown(f) for f in figs[i:i + 3]] for i in (0, 3, 6, 9))

    def between(faces, sides, edge, flip):
        d = -1 if flip else 1
        return [turned(f[:, ::d], g[:, ::d], edge)[:, ::d] for f, g in zip(faces, sides)]
    page = Image.new("RGBA", (PAGE[0] * 6, PAGE[1] * 4), (255, 255, 255, 0))  # white, and see-through where nobody stands
    for i, row in enumerate([front, between(front, left, .68, False), left, between(back, left, .5, True), back, between(back, right, .5, False), right, between(front, right, .68, True)]):
        for j, a in enumerate(row):
            f = Image.fromarray(a.clip(0, 255).astype(np.uint8))
            f = f.crop(f.getbbox())
            page.paste(f, ((i % 2 * 3 + j) * PAGE[0] + (PAGE[0] - f.width) // 2, i // 2 * PAGE[1] + 22 + TALL - f.height), f)
    return page


def turned_sheet(img, page):
    """The finished page -> the game's sheet. page: what it was drawn over; well inside those figures nothing is background, not even white hair."""
    rgba = cut_out(img)
    body = np.asarray(page)[..., 3] > 0
    low = np.asarray(img.convert("RGB")).min(axis=2)
    out = rgba[..., 3] == 0
    paper = out & (ndimage.uniform_filter(low.astype(float), 3) >= np.median(low[out]) - 4)  # the background is flat, white cloth has shades
    core = ndimage.binary_erosion(body, iterations=20) | ndimage.binary_erosion(body, iterations=5) & ~ndimage.binary_dilation(paper, iterations=5)
    lab, n = ndimage.label((rgba[..., :3].min(axis=2) >= 240) & (rgba[..., 3] > 0) & ~core)
    if n:  # white closed in between an arm and the body. In a white shirt it has shades, or lies where there was a body before
        ids = np.arange(1, n + 1)
        gap = (np.bincount(lab.ravel())[1:] > 12) & (ndimage.standard_deviation(rgba[..., 1], lab, ids) < 5) & (ndimage.mean(body, lab, ids) < .5)
        rgba[..., 3][ndimage.binary_dilation(np.isin(lab, ids[gap]), iterations=2)] = 0
    keep = ndimage.binary_erosion((rgba[..., 3] > 0) | core)
    rgba[..., 3] = np.where(keep, 255, 0)
    figs = split(rgba, 4, 6)
    return lay(figs, range(8), edge=False)


def cut_portrait(img):
    """Cuts away the plain background, whatever its color. It starts from the top and sides, so white hair and shirts stay whole."""
    rgb = np.asarray(img.convert("RGB")).astype(float)
    h, w = rgb.shape[:2]
    rim = np.concatenate([rgb[0], rgb[:, 0], rgb[:, -1]])
    back = np.median(rim, axis=0)  # the background's own color: white, cream, grey...
    far = np.abs(rgb - back).max(axis=2)  # how unlike the background each dot is
    near = far < 16
    near[-1] = False
    lab, _ = ndimage.label(near)
    edge = np.unique(np.concatenate([lab[0], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, edge[edge > 0])
    if bg.mean() < .08:  # it drew a real background: keep the picture whole
        return img.convert("RGB")
    # Closed-in bits of background between strands of hair or under an arm: small, the exact color, and right at the outline.
    pockets, n = ndimage.label((far < 10) & ~bg)
    if n:
        ids = np.arange(1, n + 1)
        size = ndimage.sum(np.ones_like(far), pockets, ids)
        by_edge = ndimage.maximum(ndimage.binary_dilation(bg, iterations=max(2, w // 16)), pockets, ids)
        bg |= np.isin(pockets, ids[(size >= h * w / 6000) & (size <= h * w / 60) & (by_edge > 0)])
    # The outline: dots beside the background fade by how much they look like it, and lose its tint. No pale halo is left.
    alpha = np.where(bg, 0., 1.)
    band = ndimage.binary_dilation(bg, iterations=2) & ~bg
    alpha[band] = np.clip(far[band] / 70, 0, 1)
    a = alpha[..., None]
    rgb = np.where(a > .05, (rgb - (1 - a) * back) / np.maximum(a, .05), rgb).clip(0, 255)
    return Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8))


def cut_prop(img, aspect=1., scale=1., one=False, pale=False, render=False):
    """One object on white -> transparent picture of the given width/height, standing on the bottom edge. No aspect: in its own proportions.
    pale: white or see-through in itself (marble, glass), so white spots inside it stay.
    render: drawn in 3D, with softer shadows and a background that isn't quite white in the gaps."""
    rgb = np.asarray(img.convert("RGB")).astype(int)
    low, spread = rgb.min(axis=2), rgb.max(axis=2) - rgb.min(axis=2)

    def outside(mask):
        lab, _ = ndimage.label(mask)
        edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
        return np.isin(lab, edge[edge > 0])
    rim = np.concatenate([low[0], low[:, 0], low[:, -1]])
    bg = outside(low >= (max(238, np.percentile(rim, 5) - 3) if render else 238))  # there it's even, so white things can be told apart from it
    if bg.mean() < .08:
        raise ValueError("no plain background")
    if one and max((side < 200).mean() for side in (low[0], low[-1], low[:, 0], low[:, -1])) > .02:
        raise ValueError("ran off the picture")
    rows = np.flatnonzero((~bg).mean(axis=1) > .01)
    ground = np.arange(len(low))[:, None] > (rows[0] * .6 + rows[-1] * .4 if len(rows) else 0)  # higher up it would be a shiny helmet, not a shadow
    high = 165 if render and not pale and np.median(low[~bg]) <= 110 else 238  # soft light gray next to something dark is always shadow
    smooth = ndimage.gaussian_gradient_magnitude(low.astype(float), 1) < 6  # no hard edge
    soft = outside((spread <= 34) & ((low >= np.where(ground, 150, high)) & smooth if render else low >= np.where(ground, 150, 225)))  # also takes the pale shadow on the ground; a drawn outline stops it
    if (soft & ~bg).sum() < .3 * (~bg).sum():
        bg = soft
    # Darker shadows: gray without a hard edge between them and the background.
    shadow = ndimage.binary_dilation(outside(bg | ground & (low >= 95) & (spread <= 34) & smooth), iterations=3) & ground & (low >= 95) & (spread <= 34)
    if (shadow & ~bg).sum() < .3 * (~bg).sum():
        bg |= shadow
    # Gaps between legs and spokes: pure background color, or the flat bluish shadow it draws on the ground.
    cool = (low >= 120) & (spread >= 5) & (spread <= 60) & (rgb[..., 2] >= rgb.max(axis=2)) & (np.arange(len(low))[:, None] > .4 * len(low))
    paper = np.median(low[bg]) - 14 if render else 250
    for mask, least, even in () if pale else ((low >= paper, .0004, 10 if render else 7), (cool, .003, 15)):
        lab, n = ndimage.label(mask & ~bg)
        if not n:
            continue
        ids, sizes = np.arange(1, n + 1), np.bincount(lab.ravel())[1:]
        flat = ndimage.standard_deviation(low, lab, ids) < even
        gaps = (sizes > least * bg.size) & flat
        if render and even < 15:  # white on polished metal fades out softly, a gap has an edge
            around = ndimage.grey_dilation(lab, size=(7, 7)) * (lab == 0)
            with np.errstate(invalid="ignore"):  # next to nothing but other gaps
                gaps &= ~(ndimage.mean(low, around, ids) > 205)
        bg |= np.isin(lab, ids[gaps])
    # Keep the object itself, not stray specks around it.
    lab, n = ndimage.label(~bg)
    if not n:
        raise ValueError("empty picture")
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    if (sizes > .5 * sizes.max()).sum() > 1:
        if one:
            raise ValueError("drew it twice")
        if not aspect:  # the last try for furniture: one is better than a pair. Boots in a bag may be two
            sizes[np.arange(len(sizes)) != sizes.argmax()] = 0
    keep = np.isin(lab, np.flatnonzero(sizes > .03 * sizes.max()))
    alpha = ndimage.gaussian_filter(np.where(ndimage.binary_erosion(keep, iterations=2), 255., 0.), .9)
    cut = Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8))
    cut = cut.crop(cut.getbbox())
    if cut.width < 40 or cut.height < 40:
        raise ValueError("too small")
    if not aspect:
        cut.thumbnail((496, 496), Image.LANCZOS)
        out = Image.new("RGBA", (512, 512))  # the game stretches other sizes to 256, 512 or 1024 on each side; it finds the edges of the thing itself
        out.paste(cut, ((512 - cut.width) // 2, 504 - cut.height))
        return out
    w, h = (512, round(512 / aspect)) if aspect >= 1 else (round(512 * aspect), 512)
    k = min(w * .97 / cut.width, h * .97 / cut.height) * scale
    kx = min(k * 1.3, w * .97 / cut.width) if aspect > 1.3 else k  # fences and tables should fill their tiles
    cut = cut.resize((max(1, round(cut.width * kx)), max(1, round(cut.height * k))), Image.LANCZOS)
    out = Image.new("RGBA", (w, h))
    out.paste(cut, ((w - cut.width) // 2, round((h - cut.height) * (.5 + .45 * scale))))
    return out
