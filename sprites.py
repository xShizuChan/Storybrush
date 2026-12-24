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


def split(rgba, rows=4):
    """One image per figure, row by row. Whole connected shapes go to the cell holding their center, so nothing is cut at cell edges."""
    h, w = rgba.shape[:2]
    lab, n = ndimage.label(rgba[..., 3] > 0, np.ones((3, 3)))
    cells = [[np.zeros((h, w), bool) for _ in range(3)] for _ in range(rows)]
    for i, (cy, cx) in enumerate(ndimage.center_of_mass(lab > 0, lab, range(1, n + 1)), 1):
        part = lab == i
        if part.sum() >= 12:  # drop specks
            cells[min(rows - 1, int(cy / h * rows))][min(2, int(cx / w * 3))] |= part
    out = []
    for row in cells:
        for m in row:
            ys, xs = np.nonzero(m)
            if len(ys) < 400 or ys.max() - ys.min() > h * .33 or xs.max() - xs.min() > w * .45 or ys.max() - ys.min() < h * .12:
                raise ValueError("the picture didn't come out as 12 separate figures")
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


def game_sheet(img):
    rgba = cut_out(img)
    try:
        figs = split(rgba)
    except ValueError:  # sometimes there is an extra side row: front, left, side, right, back
        figs = split(rgba, 5)
        figs = figs[:6] + figs[9:]
    k = HEIGHT / np.median([f.height for f in figs])
    frames = []
    for f in figs:
        f = f.resize((max(1, round(f.width * k)), max(1, round(f.height * k))), Image.LANCZOS)
        cell = Image.new("RGBA", (CELL, CELL))
        f = crisp(f)
        cell.paste(f, ((CELL - f.width) // 2, FOOT + 1 - f.height), f)
        frames.append(cell)
    sheet = Image.new("RGBA", (CELL * 8, CELL * 8))
    for y, r in enumerate(ROWS):
        for x, c in enumerate(WALK):
            sheet.paste(frames[r * 3 + c], (x * CELL, y * CELL))
    buf = io.BytesIO()
    sheet.save(buf, "PNG")
    return buf.getvalue()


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


def cut_prop(img, aspect=1., scale=1., one=False, pale=False):
    """One object on white -> transparent picture of the given width/height, standing on the bottom edge. No aspect: in its own proportions.
    pale: white or see-through in itself (marble, glass), so white spots inside it stay."""
    rgb = np.asarray(img.convert("RGB")).astype(int)
    low, spread = rgb.min(axis=2), rgb.max(axis=2) - rgb.min(axis=2)

    def outside(mask):
        lab, _ = ndimage.label(mask)
        edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
        return np.isin(lab, edge[edge > 0])
    bg = outside(low >= 238)
    if bg.mean() < .08:
        raise ValueError("no plain background")
    if one and max((side < 200).mean() for side in (low[0], low[-1], low[:, 0], low[:, -1])) > .02:
        raise ValueError("ran off the picture")
    rows = np.flatnonzero((~bg).mean(axis=1) > .01)
    ground = np.arange(len(low))[:, None] > (rows[0] * .6 + rows[-1] * .4 if len(rows) else 0)  # higher up it would be a shiny helmet, not a shadow
    soft = outside((low >= np.where(ground, 150, 225)) & (spread <= 34))  # also takes the pale shadow on the ground; a drawn outline stops it
    if (soft & ~bg).sum() < .3 * (~bg).sum():
        bg = soft
    # Darker shadows: gray without a hard edge between them and the background.
    smooth = ndimage.gaussian_gradient_magnitude(low.astype(float), 1) < 6
    shadow = ndimage.binary_dilation(outside(bg | ground & (low >= 95) & (spread <= 34) & smooth), iterations=3) & ground & (low >= 95) & (spread <= 34)
    if (shadow & ~bg).sum() < .3 * (~bg).sum():
        bg |= shadow
    # Gaps between legs and spokes: pure background color, or the flat bluish shadow it draws on the ground.
    cool = (low >= 120) & (spread >= 5) & (spread <= 60) & (rgb[..., 2] >= rgb.max(axis=2)) & (np.arange(len(low))[:, None] > .4 * len(low))
    for mask, least, even in () if pale else ((low >= 250, .0004, 7), (cool, .003, 15)):
        lab, n = ndimage.label(mask & ~bg)
        if not n:
            continue
        ids, sizes = np.arange(1, n + 1), np.bincount(lab.ravel())[1:]
        flat = ndimage.standard_deviation(low, lab, ids) < even
        bg |= np.isin(lab, ids[(sizes > least * bg.size) & flat])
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
