"""python test_props.py : checks the cutout for things in the world, without Forge."""
import numpy as np
from PIL import Image, ImageDraw
import sprites

img = Image.new("RGB", (768, 768), "white")
d = ImageDraw.Draw(img)
d.rectangle((250, 420, 520, 650), fill=(190, 195, 220))            # flat shadow between the legs
d.rectangle((200, 250, 570, 420), fill=(150, 100, 50), outline="black", width=6)  # table top
d.rectangle((300, 300, 340, 340), fill=(235, 225, 200))            # pale detail on it must stay
d.rectangle((200, 420, 250, 650), fill=(120, 80, 40))
d.rectangle((520, 420, 570, 650), fill=(120, 80, 40))
d.rectangle((20, 20, 26, 26), fill=(0, 0, 0))                      # stray speck
for aspect in (1., 2.5 / 1.5, 1.5 / 2.5):
    a = np.asarray(sprites.cut_prop(img, aspect, one=True))
    h, w = a.shape[:2]
    assert abs(w / h - aspect) < .02, (w, h)
    ys, xs = np.nonzero(a[..., 3] > 128)
    top, mid, bottom = ys.min(), (xs.min() + xs.max()) // 2, ys.max()
    assert a[bottom - (bottom - top) // 5, mid, 3] == 0, "the shadow between the legs must go"
    assert a[top + (bottom - top) // 5, mid - w // 20, 3] == 255, "the table top must stay"
    assert (a[..., 3] < 8).mean() > .01, "the game only keeps our cutout if some of it is see-through"
d.rectangle((600, 250, 767, 650), fill=(150, 100, 50))
try:
    sprites.cut_prop(Image.fromarray(np.hstack([np.asarray(img)[:, 190:590]] * 2)), 2., one=True)
    raise SystemExit("two tables must be refused")
except ValueError:
    pass
import backend
assert backend.ADULT_MODEL.search("Lustify.safetensors") and backend.ADULT_MODEL.search("Hentai Studio") and not backend.ADULT_MODEL.search("waiIllustriousSDXL_v15.safetensors")
assert backend.chosen("waifu", ["sub\\Big Waifu.safetensors", "Waifu.safetensors"]) == "sub\\Big Waifu.safetensors" and backend.chosen("Waifu.safetensors", ["sub\\Big Waifu.safetensors", "Waifu.safetensors"]) == "Waifu.safetensors"
print("OK")

import sys
sys.argv = sys.argv[:1]
import bridge
assert [bridge.size(s, 1216 * 832) for s in ("Tall", "Square", "Wide")] == [(832, 1216), (1024, 1024), (1216, 832)]
assert bridge.size("Tall", 1024 * 1024) == (832, 1216) and bridge.size("Wide", 768 * 512) == (768, 512)
assert [bridge.shape({"people": n}) for n in (1, 2, 3, None, "x")] == ["Tall", "Square", "Wide", "Wide", "Wide"]
assert bridge.shape({}) == "Wide" and bridge.shape({"people": 1, "shape": "Wide"}) == "Wide" and bridge.shape({"people": 1, "shape": "Automatic"}) == "Tall"
print("shapes OK")

# Pictures the player doesn't want on their disk: held in memory, limited, and saved only when asked.
import asyncio, json, os, tempfile
with tempfile.TemporaryDirectory() as tmp:
    bridge.OUT = tmp
    bridge.scenes.clear()
    for n in range(bridge.UNSAVED_MAX + 2):
        sc = {"id": f"t{n}", "text": "hi", "status": "done", "file": f"scene_t{n}.png", "saved": False}
        bridge.scenes.append(sc)
        bridge.hold_scene(sc["file"], b"png")
    kept = {"id": "k", "text": "hi", "status": "done", "file": "scene_k.png", "saved": True}
    bridge.scenes.append(kept)
    bridge.save_scene(kept, b"png")
    ids = lambda: [s["id"] for s in asyncio.run(bridge.get_scenes())]
    assert os.listdir(tmp).count("scene_k.png") == 1 and not [f for f in os.listdir(tmp) if f.startswith("scene_t")], "nothing unsaved on disk"
    assert "k" in ids() and "t5" in ids() and "t0" not in ids() and len(ids()) == bridge.UNSAVED_MAX + 1

    class Req:
        def __init__(self, body):
            self.data = body

        async def body(self):
            return self.data
    assert asyncio.run(bridge.post_keep(Req(b'{"id": "t5"}'))) == {"saved": True} and os.path.isfile(os.path.join(tmp, "scene_t5.png")) and "t5" in ids()
    assert asyncio.run(bridge.post_keep(Req(b'{"id": "t0"}'))).status_code == 404
    os.remove(os.path.join(tmp, "scene_k.png"))
    assert "k" not in ids(), "deleted in File Explorer"
    opened = []
    os.startfile = opened.append
    assert asyncio.run(bridge.open_folder(Req(b'{"open": "C:/Windows"}'))).status_code == 400
    assert not opened
    asyncio.run(bridge.open_folder(Req(b'{"open": "scenes"}')))
    assert opened == [tmp]
print("saving OK")

# Who may talk to the bridge: the game and this PC, never a website.
game, me, web = "x AnywhereRPG/0.1 Electron/45.0", "127.0.0.1:8188", "https://evil.example"
for h in ({"host": me, "origin": "file://", "user-agent": game}, {"host": me, "origin": "null", "user-agent": game, "sec-fetch-site": "cross-site"}, {"host": me}, {"host": "localhost:8188", "origin": "http://localhost:8188"}):
    assert bridge.allowed(h), h
for h in ({"host": me, "origin": web}, {"host": me, "origin": "null", "user-agent": "Chrome/156"}, {"host": "evil.example:8188"}, {"host": me, "sec-fetch-site": "cross-site"}, {"host": me, "origin": "http://localhost.evil.example"}, {"host": "127.0.0.1.evil.example"}):
    assert not bridge.allowed(h), h
print("gate OK")

# Scenes typed by hand: who counts as underage, and what then stops the picture. Ordinary adults aren't affected.
for t in ("a twelve-year-old at the well", "12yo apprentice", "a squire aged 12", "a preteen", "a young girl with a kite", "high school student", "a child", "a baby in a cradle", "a 9 year old"):
    assert bridge.TYPED_MINOR.search(t), t
for t in ("a tavern girl pours ale", "a twenty-five-year-old knight", "a woman in a baby blue dress", "a 35 year old smith", "minor scars", "a guard aged 40", "a baby dragon", "ten knights on a hill", "a 112-year-old oak"):
    assert not bridge.TYPED_MINOR.search(t), t
stops = lambda t: bool(bridge.adult(t) or bridge.TYPED_ADULT.search(t))
for t in ("making out", "make love", "stripping", "a swimsuit", "intimate", "kissing", "molest", "incest"):
    assert stops(t), t
for t in ("a treasure chest", "flying a kite", "a flower bed", "eating soup by the fire"):
    assert not stops(t), t
for t in ("a painting of two kids kissing", "romantic portrait of a teen", "statue of teenage lovers"):
    res = asyncio.run(bridge.post_prop(type("R", (), {"body": lambda self, t=t: asyncio.sleep(0, json.dumps({"name": "Painting", "words": t}).encode())})()))
    assert res.status_code == 422, t
print("typed scenes OK")

# A settings file with a typo is set aside, not a reason to stop. One saved by Notepad with a marker at the start still works.
with tempfile.TemporaryDirectory() as tmp:
    was, bridge.SETTINGS_FILE = bridge.SETTINGS_FILE, os.path.join(tmp, "s.json")
    for bad in ('{"steps": 20,}', "", "[1]", '{"steps"'):
        open(bridge.SETTINGS_FILE, "w").write(bad)
        assert bridge.scene_settings()["steps"] == bridge.SCENE_DEFAULTS["steps"] and os.path.isfile(bridge.SETTINGS_FILE + ".bad"), bad
    open(bridge.SETTINGS_FILE, "w", encoding="utf-8-sig").write('{"steps": 20}')
    assert bridge.scene_settings()["steps"] == 20
    bridge.SETTINGS_FILE = was
print("settings OK")

# Portraits: the background goes whatever its color, pockets between strands of hair go too, a white shirt stays, a real scene is kept whole.
for back in [(255, 255, 255), (243, 238, 226)]:
    face = Image.new("RGB", (256, 256), back)
    d = ImageDraw.Draw(face)
    d.ellipse([60, 30, 196, 170], fill=(120, 40, 30), outline=(20, 10, 10), width=3)      # hair
    d.ellipse([70, 150, 92, 168], fill=back, outline=(20, 10, 10), width=2)               # a closed-in gap beside it
    d.rectangle([40, 170, 216, 256], fill=(252, 252, 252), outline=(20, 10, 10), width=3)  # a white shirt
    cut = np.asarray(sprites.cut_portrait(face))
    assert cut.shape[2] == 4 and cut[5, 5, 3] == 0 and cut[100, 128, 3] == 255, back
    assert cut[159, 81, 3] == 0, "the gap in the hair is see-through"
    assert cut[210, 128, 3] == 255, "the shirt stays"
assert sprites.cut_portrait(Image.effect_noise((256, 256), 80)).mode == "RGB", "a drawn background is kept"
dot = Image.new("RGBA", (9, 9)); dot.paste((200, 60, 60, 255), (3, 3, 6, 6))
ring = np.asarray(sprites.crisp(dot))
assert ring.shape == (11, 11, 4) and tuple(ring[3, 5]) == (26, 22, 30, 255) and ring[5, 5, 0] == 200 and ring[0, 0, 3] == 0
print("cutouts OK")

# Sprite LoRAs: one or several, each with its strength; the old single name still works.
assert bridge.lora_list("rpg") == [("rpg", 1.0)] and bridge.lora_list("a:1|b:0.6| c :9|d:x|e|f") == [("a", 1.0), ("b", .6), ("c", 2.0), ("d", 1.0)]
have = {"rpgchara-x", "style-a", "style-b"}
assert bridge.sprite_lora({"sprite_lora": "rpgchara-x:1|style-a:0.6"}, have) == "<lora:rpgchara-x:1> <lora:style-a:0.6>"
assert bridge.sprite_lora({"sprite_lora": "gone"}, have) == "<lora:rpgchara-x:1>", "a known one when theirs isn't there"
assert bridge.sprite_lora({"sprite_lora": ""}, have) == "" and bridge.sprite_lora({"sprite_lora": "gone"}, {"other"}) == ""
print("lora mix OK")

# Your own pictures go first: ours waits until Forge has been free for a moment, and never overlaps another one of ours.
import threading, time
class Busy(backend.Engine):
    name, pause, log, jobs = "Test", .01, [], [1, 1, 0, 1, 0, 0, 0]  # free between two pictures of a batch isn't free
    def busy(self):
        self.log.append(self.waiting)
        return self.jobs.pop(0) if self.jobs else 0
e, inside, most = Busy(), [0], []
def go():
    with e.turn():
        inside[0] += 1; most.append(inside[0]); time.sleep(.02); inside[0] -= 1
threads = [threading.Thread(target=go) for _ in range(3)]
[t.start() for t in threads]; [t.join() for t in threads]
assert max(most) == 1 and len(most) == 3 and not e.jobs and e.log[1] and not e.waiting, (most, e.log)
e.jobs, e.wait = [1] * 9, False
go()
assert len(e.jobs) == 9, "turned off: it doesn't even ask"
e.wait, e.busy = True, lambda: 1 / 0
try:
    go()
    raise SystemExit("Forge closed: that has to be said")
except ZeroDivisionError:
    pass
assert not e.waiting and e.lock.acquire(timeout=1), "nothing stays locked"
print("waiting OK")

# Things are painted over a rough drawing with their real proportions.
import base64, io, shapes
for kind in shapes.KINDS:
    for w, d, h in ((1, 1, .1), (1, 1, 3), (2, 1, 2), (3, 3, 1.5), (1, 2, .5), (8, .5, 8)):
        wide, box = shapes.size(kind, w, d, h)
        rough = shapes.guide(kind, wide, d, h, box, shapes.tint("a red brick thing"))
        assert rough.size == box and min(box) >= 512 and np.asarray(rough).std() > 5, (kind, w, d, h)
        assert (np.asarray(rough)[0] > 200).all(), "white around it"
assert shapes.tint("Tall pine bookcase, brass handles") == shapes.tint("wood") != shapes.tint("brass") and shapes.tint("odd") == (160, 136, 110)
tall = sprites.cut_prop(img.crop((0, 0, 600, 768)), None)
pair = Image.new("RGB", (600, 300), "white"); d = ImageDraw.Draw(pair); [d.rectangle([x, 60, x + 160, 240], fill=(120, 70, 40)) for x in (60, 380)]
used = lambda aspect: np.asarray(sprites.cut_prop(pair, aspect))[..., 3].any(axis=0).sum()
assert used(None) < 200 < used(2.), "furniture that came out twice: one stays. In a bag it may be a pair"
x0, y0, x1, y1 = tall.getchannel("A").point(lambda v: 255 * (v > 25)).getbbox()
assert tall.size == (512, 512) and abs((x1 - x0) / (y1 - y0) - 370 / 400) < .03, "its own proportions, in a size the game doesn't stretch"


class Painter:
    name, asked = "Test", []
    loras = lambda self: {"style"}

    def draw(self, p):
        self.asked.append(p)
        out = io.BytesIO()
        img.crop((0, 0, 600, 768)).save(out, "PNG")
        return out.getvalue()


real, bridge.ART = bridge.ART, Painter()
settings, bridge.scene_settings = bridge.scene_settings, lambda: {**bridge.SCENE_DEFAULTS, "art_lora": "style:0.8|gone:1", "art_words": "inkwash"}
ask = lambda **b: asyncio.run(bridge.post_prop(type("R", (), {"body": lambda self: asyncio.sleep(0, json.dumps(b).encode())})()))
assert ask(name="Bookshelf", shape="shelf", size=[2, 1], tall=2).status_code == 200 and ask(name="Potion", item=True).status_code == 200 and ask(name="Odd", shape="?", size=[0, 99], tall="x").status_code == 400
shelf, potion = bridge.ART.asked
assert shelf["prompt"].startswith("<lora:style:0.8> inkwash, masterpiece") and shelf["denoising_strength"] == .8 and Image.open(io.BytesIO(base64.b64decode(shelf["init_images"][0]))).size == (shelf["width"], shelf["height"])
assert "init_images" not in potion and potion["width"] == 768
# LoRA names and trigger words also go into pictures of children: nothing adult, nobody younger, whether picked in the game or typed into the file.
for bad in ("little girl, swimsuit, bathing", "loli, thighs", "schoolgirl", "LewdLoliMix_v2", "swimsuit, thighs", "Nude-Style", "nsfw_mix:0.8", "teen_girls"):
    assert bridge.unfit(bad), bad
    assert bridge.art_lora({"art_lora": "style:0.8", "art_words": bad}) == "<lora:style:0.8> " and bridge.sprite_lora({"sprite_lora": bad}, {bad}) == ""
    for key in ("sprite_words", "art_words", "sprite_lora", "art_lora"):
        assert asyncio.run(bridge.put_choices(type("R", (), {"json": lambda self: asyncio.sleep(0, {key: bad})})())).status_code == 422, (key, bad)
for fine in ("rpgchara", "rpgchara-anima-base1-v1:1", "DetailTweaker_XL:0.6", "Ghibli_style-v3", "inkwash, thick paint", "SmoothBrush2024"):
    assert not bridge.unfit(fine), fine
bridge.ART, bridge.scene_settings = real, settings


class FakeComfy(backend.Comfy):  # what ComfyUI is asked to do, without ComfyUI
    pick = lambda self: ("model", "clip", "vae")
    upload = lambda self, png: "guide.png"


sent = {}
def fake(url, body=None, timeout=0):
    if url.endswith("/prompt"):
        sent.update(body["prompt"])
        return b'{"prompt_id": "1"}'
    return b'{"1": {"outputs": {"9": {"images": [{"filename": "a"}]}}}}' if "/history/" in url else b"png"
call, backend.call = backend.call, fake
FakeComfy("http://x").make(shelf | {"prompt": "shelf"})
assert sent["7"]["inputs"]["denoise"] == .8 and sent["6"]["class_type"] == "VAEEncode" and sent["10"]["inputs"]["image"] == "guide.png"
sent.clear()
FakeComfy("http://x").make(potion | {"prompt": "potion"})
assert sent["7"]["inputs"]["denoise"] == 1 and sent["6"]["class_type"] == "EmptyLatentImage" and "10" not in sent
backend.call = call
print("drawing OK")

# In 3D: a soft gray shadow around something dark goes, a light gray stone top with an edge stays.
top = Image.new("RGB", (768, 768), (252, 252, 252))
d = ImageDraw.Draw(top)
d.rectangle((150, 250, 620, 330), fill=(190, 190, 195))
d.rectangle((170, 331, 600, 640), fill=(60, 42, 30))
glow = np.asarray(top).astype(float) - 70 * np.exp(-((np.arange(768)[None] - 640) / 40.) ** 2)[..., None] * (np.arange(768)[:, None, None] > 350)
top = Image.fromarray(np.where((np.asarray(top) > 240).all(axis=2, keepdims=True), glow, np.asarray(top)).clip(0, 255).astype(np.uint8))
a = np.asarray(sprites.cut_prop(top, None, render=True))
assert ((np.abs(a[..., :3].astype(int) - (190, 190, 195)).max(axis=2) < 12) & (a[..., 3] > 200)).sum() > .15 * (a[..., 3] > 200).sum(), "the stone top stays"
assert a.shape[1] / a.shape[0] < 1.35, "the shadow beside it is gone"

# 3D people: twelve drawn figures become all eight directions, and back into the game's sheet. Every direction has its own color here.
from PIL import ImageDraw
grid = Image.new("RGB", (512, 1024), "white")
pen = ImageDraw.Draw(grid)
SIDES = [(200, 40, 40), (40, 160, 40), (40, 60, 200), (200, 170, 30)]  # front, left, right, back
for i in range(12):
    x, y = i % 3 * 170 + 85, i // 3 * 256
    pen.ellipse([x - 40, y + 20, x + 40, y + 110], fill=SIDES[i // 3])
    pen.rectangle([x - 28, y + 100, x + 28, y + 235], fill=SIDES[i // 3])
page = sprites.turnaround(grid)
assert page.size == (1536, 1536)
sheet = np.asarray(Image.open(io.BytesIO(sprites.turned_sheet(page, page))))
assert sheet.shape == (2048, 2048, 4)
near = lambda px, c: (np.abs(px[..., :3].astype(int) - c).max(axis=-1) < 25) & (px[..., 3] > 200)
share = [[near(sheet[r * 256:r * 256 + 256, :256], c).sum() for c in SIDES] for r in range(8)]
for r, seen in enumerate([(0,), (0, 1), (1,), (1, 3), (3,), (2, 3), (2,), (0, 2)]):  # south, then clockwise: one side, or the two it's between
    assert {k for k, n in enumerate(share[r]) if n > 1200} == set(seen), (r, share[r])
assert all(sheet[y * 256:y * 256 + 256, x * 256:x * 256 + 256, 3].any() for y in range(8) for x in range(8)), "no empty steps"
hair = page.copy()  # white hair on white paper: what was inside the figure before stays
ImageDraw.Draw(hair).ellipse([100, 30, 156, 86], fill="white")
assert np.asarray(Image.open(io.BytesIO(sprites.turned_sheet(hair, page))))[70:90, 120:136, 3].min() > 200
print("turning OK")

# A checkpoint for adult pictures never draws someone underage, not even if it's picked between two drawings of one request.
import asyncio
class Asked:
    def __init__(self, **kw): self.kw = kw
    async def body(self): return __import__("json").dumps(self.kw).encode()
picked, drawn = ["anima.safetensors", "anima.safetensors", "NSFW-mix.safetensors"], []
forge, comfy, was, real = backend.Forge("http://x"), backend.Comfy("http://x"), bridge.ART, backend.call
forge.busy = comfy.busy = lambda: False
def answer(url, body=None, timeout=0):
    drawn.append(body)
    shot = io.BytesIO(); grid.save(shot, "PNG")
    return __import__("json").dumps({"images": [__import__("base64").b64encode(shot.getvalue()).decode()]})
backend.call = answer
forge.pick = lambda: {"sd_model_checkpoint": picked.pop(0)}
forge.loras = lambda: {"sprite"}
bridge.ART, lora, bridge.sprite_lora = forge, bridge.sprite_lora, lambda *a: "<lora:sprite:1>"
try:
    res = asyncio.run(bridge.post_sprite(Asked(look="ten-year-old, straw hat", safe=True, style="3D")))
    assert res.status_code >= 400 and len(drawn) == 1 and not picked, "the second drawing is refused"
    assert drawn[0]["negative_prompt"].startswith(bridge.SAFE_NEGATIVE) and "safe" not in drawn[0]
    picked += ["anima.safetensors"] * 3; drawn.clear()
    asyncio.run(bridge.post_sprite(Asked(look="ten-year-old, straw hat", safe=True, style="3D")))
    assert len(drawn) >= 2 and all(d["negative_prompt"].startswith(bridge.SAFE_NEGATIVE) for d in drawn) and "<lora" not in drawn[1]["prompt"]
    comfy.pick = lambda: ("hentai.safetensors",)
    try:
        comfy.draw({"safe": True, "prompt": "", "negative_prompt": ""}); raise SystemExit("ComfyUI drew it")
    except backend.NotReady: pass
finally:
    backend.call, bridge.ART, bridge.sprite_lora = real, was, lora
print("age rule OK")
