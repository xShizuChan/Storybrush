"""Fake ComfyUI server that forwards image jobs to Forge (A1111 API).

Apps that only speak ComfyUI (e.g. Anywhere RPG) point at http://127.0.0.1:8188;
this reads the prompt/size/seed/steps/cfg/model out of the workflow they send and
calls Forge's /sdapi/v1/txt2img instead. Forge must be started with --api.

    python bridge.py [--forge http://127.0.0.1:7860] [--port 8188]
"""
import argparse, asyncio, base64, io, json, os, re, sys, time, urllib.request, uuid
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "lib")]  # lib: what ComfyUI's Python lacks, installed by the launcher
for stream in (sys.stdout, sys.stderr):  # the log goes to a file: any language must fit in it
    stream.reconfigure(encoding="utf-8", errors="replace")
from fastapi import APIRouter, FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
from starlette.datastructures import Headers
import backend
import shapes
import sprites
from fastapi.responses import HTMLResponse, JSONResponse, Response
import uvicorn

ap = argparse.ArgumentParser()
ap.add_argument("--forge", default="http://127.0.0.1:7860")
ap.add_argument("--comfy", help="draw the mod's pictures with a real ComfyUI at this address instead of Forge")
ap.add_argument("--files", help="with --comfy: Anima's model|text encoder|VAE file names")
ap.add_argument("--port", type=int, default=8188)
ap.add_argument("--host", default="127.0.0.1")
ARGS = ap.parse_args()
ART = backend.Comfy(ARGS.comfy, ARGS.files) if ARGS.comfy else backend.Forge(ARGS.forge)
# Pictures and settings live next to the game's saves, so the mod folder can be replaced by a newer one.
DATA = os.path.join(os.environ.get("APPDATA") or HERE, "Anywhere RPG", "storybrush")
OUT = os.path.join(DATA, "output")
os.makedirs(OUT, exist_ok=True)

SAMPLERS = {"euler": "Euler", "euler_ancestral": "Euler a", "heun": "Heun", "dpm_2": "DPM2",
            "dpm_2_ancestral": "DPM2 a", "lms": "LMS", "dpmpp_2s_ancestral": "DPM++ 2S a",
            "dpmpp_sde": "DPM++ SDE", "dpmpp_2m": "DPM++ 2M", "dpmpp_2m_sde": "DPM++ 2M SDE",
            "dpmpp_3m_sde": "DPM++ 3M SDE", "ddim": "DDIM", "uni_pc": "UniPC", "lcm": "LCM",
            "er_sde": "ER SDE"}

history, queue, sockets = {}, asyncio.Queue(), {}


def forge(path, body=None, timeout=600):
    req = urllib.request.Request(ARGS.forge + path, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def model_names():
    # Only the model loaded in Forge: switching via the API drops Forge Neo's separate
    # text encoder/VAE modules (Anima, Krea, Flux...), so the bridge never switches.
    try:
        return [forge("/sdapi/v1/options", timeout=10)["sd_model_checkpoint"]]
    except Exception:
        return []


def workflow_to_txt2img(wf):
    """Pull txt2img params out of a ComfyUI API-format workflow."""
    def node(ref):
        return wf.get(str(ref[0])) if isinstance(ref, list) and ref else None

    def text_of(n, depth=0):  # follow conditioning links back to a text encoder
        if not n or depth > 8:
            return ""
        ins = n.get("inputs", {})
        for k in ("text", "text_g", "prompt"):
            if isinstance(ins.get(k), str):
                return ins[k]
        for v in ins.values():
            t = text_of(node(v), depth + 1) if isinstance(v, list) else ""
            if t:
                return t
        return ""

    p = {"prompt": "", "negative_prompt": "", "width": 1024, "height": 1024, "seed": -1,
         "steps": 25, "cfg_scale": 6, "sampler_name": "Euler a", "batch_size": 1}
    loras = []
    for n in wf.values():
        ct, ins = n.get("class_type", ""), n.get("inputs", {})
        if "KSampler" in ct or ct.startswith("SamplerCustom"):
            p["prompt"] = text_of(node(ins.get("positive")))
            p["negative_prompt"] = text_of(node(ins.get("negative")))
            for src, dst in (("seed", "seed"), ("noise_seed", "seed"), ("steps", "steps"), ("cfg", "cfg_scale")):
                if isinstance(ins.get(src), (int, float)):
                    p[dst] = ins[src]
            p["sampler_name"] = SAMPLERS.get(ins.get("sampler_name"), p["sampler_name"])
            if isinstance(ins.get("scheduler"), str):
                p["scheduler"] = ins["scheduler"]
        if isinstance(ins.get("width"), int) and isinstance(ins.get("height"), int) and "Latent" in ct:
            p["width"], p["height"] = ins["width"], ins["height"]
            p["batch_size"] = ins.get("batch_size", 1) if isinstance(ins.get("batch_size"), int) else 1
        if isinstance(ins.get("noise_seed"), int):
            p["seed"] = ins["noise_seed"]
        if ct.startswith("LoraLoader") and isinstance(ins.get("lora_name"), str):
            name = os.path.splitext(os.path.basename(ins["lora_name"]))[0]
            loras.append(f"<lora:{name}:{ins.get('strength_model', 1)}>")
    if not p["prompt"]:  # no sampler found: first text encoder is the prompt
        p["prompt"] = next((t for t in (text_of(n) for n in wf.values() if "TextEncode" in n.get("class_type", "")) if t), "")
    p["prompt"] = " ".join([p["prompt"], *loras]).strip()
    return drop_unknown_scheduler(p)


def drop_unknown_scheduler(p):
    if p.get("scheduler"):
        try:
            names = {s["name"] for s in forge("/sdapi/v1/schedulers", timeout=10)}
        except Exception:
            names = set()
        if p["scheduler"] not in names:
            p.pop("scheduler")
    return p


def save_node_id(wf):
    return next((k for k, n in wf.items() if n.get("class_type") in ("SaveImage", "PreviewImage")), "9")


async def send(client_id, typ, data):
    targets = [sockets[client_id]] if client_id in sockets else list(sockets.values())
    for ws in targets:
        try:
            await ws.send_json({"type": typ, "data": data})
        except Exception:
            pass


def game_picture(params):
    with ART.turn():
        return forge("/sdapi/v1/txt2img", params)


async def worker():
    while True:
        pid, wf, client_id = await queue.get()
        out_node = save_node_id(wf)
        await send(client_id, "execution_start", {"prompt_id": pid, "timestamp": int(time.time() * 1000)})
        await send(client_id, "executing", {"node": out_node, "prompt_id": pid})
        try:
            params = workflow_to_txt2img(wf)
            print(f"[bridge] {pid[:8]} {params['width']}x{params['height']} seed={params['seed']} :: {params['prompt'][:80]}")
            if not ARGS.comfy:  # the same checkpoint and files as the mod's own pictures, whatever is selected in Forge
                scene_settings()
                params.update(override_settings=await asyncio.to_thread(ART.pick), override_settings_restore_afterwards=True)
            res = await asyncio.to_thread(game_picture, params)
            images = []
            for i, b64 in enumerate(res.get("images", [])[: params["batch_size"]]):
                name = f"{pid}_{i}.png"
                with open(os.path.join(OUT, name), "wb") as f:
                    f.write(base64.b64decode(b64.split(",", 1)[-1]))
                images.append({"filename": name, "subfolder": "", "type": "output"})
            outputs = {out_node: {"images": images}}
            history[pid] = {"prompt": [0, pid, wf, {}, [out_node]], "outputs": outputs,
                            "status": {"status_str": "success", "completed": True, "messages": []}}
            await send(client_id, "progress", {"value": 1, "max": 1, "prompt_id": pid, "node": out_node})
            await send(client_id, "executed", {"node": out_node, "display_node": out_node, "output": outputs[out_node], "prompt_id": pid})
            await send(client_id, "execution_success", {"prompt_id": pid, "timestamp": int(time.time() * 1000)})
        except Exception as e:
            print(f"[bridge] {pid[:8]} failed: {e}")
            err = {"prompt_id": pid, "node_id": out_node, "node_type": "SaveImage", "exception_message": str(e)}
            history[pid] = {"prompt": [0, pid, wf, {}, [out_node]], "outputs": {},
                            "status": {"status_str": "error", "completed": False, "messages": [["execution_error", err]]}}
            await send(client_id, "execution_error", err)
        await send(client_id, "executing", {"node": None, "prompt_id": pid})
        await send(client_id, "status", {"status": {"exec_info": {"queue_remaining": queue.qsize()}}})


r = APIRouter()


@r.post("/prompt")
async def post_prompt(req: Request):
    body = await req.json()
    wf = body.get("prompt") if isinstance(body, dict) else None
    if not isinstance(wf, dict) or not all(isinstance(n, dict) for n in wf.values()):
        return JSONResponse({"error": "no workflow in this request"}, 400)
    pid = str(uuid.uuid4())
    await queue.put((pid, wf, body.get("client_id")))
    return {"prompt_id": pid, "number": queue.qsize(), "node_errors": {}}


@r.get("/prompt")
async def get_prompt():
    return {"exec_info": {"queue_remaining": queue.qsize()}}


@r.get("/history")
async def get_history():
    return history


@r.get("/history/{pid}")
async def get_history_one(pid: str):
    return {pid: history[pid]} if pid in history else {}


@r.get("/view")
async def view(filename: str, type: str = "output", subfolder: str = ""):
    if filename in unsaved:
        return Response(unsaved[filename], media_type="image/png")
    path = os.path.join(OUT, os.path.basename(filename))
    if not os.path.isfile(path):
        return JSONResponse({"error": "not found"}, 404)
    with open(path, "rb") as f:
        return Response(f.read(), media_type="image/png")


@r.get("/object_info")
@r.get("/object_info/{node_class}")
async def object_info(node_class: str = None):
    models = await asyncio.to_thread(model_names)
    info = {
        "CheckpointLoaderSimple": {"input": {"required": {"ckpt_name": [models, {}]}}, "output": ["MODEL", "CLIP", "VAE"],
                                   "name": "CheckpointLoaderSimple", "display_name": "Load Checkpoint", "category": "loaders"},
        "UNETLoader": {"input": {"required": {"unet_name": [models, {}], "weight_dtype": [["default"], {}]}}, "output": ["MODEL"],
                       "name": "UNETLoader", "display_name": "Load Diffusion Model", "category": "advanced/loaders"},
    }
    return {node_class: info[node_class]} if node_class in info else ({} if node_class else info)


@r.get("/models")
async def models_root():
    return ["checkpoints", "diffusion_models"]


@r.get("/models/{folder}")
async def models(folder: str):
    return await asyncio.to_thread(model_names) if folder in ("checkpoints", "diffusion_models") else []


@r.get("/queue")
async def get_queue():
    return {"queue_running": [], "queue_pending": []}


@r.post("/queue")
@r.post("/interrupt")
@r.post("/free")
@r.post("/history")
async def noop():
    return {}


@r.get("/system_stats")
async def system_stats():
    return {"system": {"os": os.name, "comfyui_version": "forge-bridge", "python_version": "", "embedded_python": False},
            "devices": []}


@r.get("/embeddings")
@r.get("/extensions")
async def empty_list():
    return []


@r.websocket("/ws")
async def ws(websocket: WebSocket, clientId: str = None):
    await websocket.accept()
    cid = clientId or uuid.uuid4().hex
    sockets[cid] = websocket
    await websocket.send_json({"type": "status", "data": {"status": {"exec_info": {"queue_remaining": queue.qsize()}}, "sid": cid}})
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        sockets.pop(cid, None)


app = FastAPI()
app.include_router(r)
app.include_router(r, prefix="/api")  # newer ComfyUI clients use /api/...
# The game's page is file://, so its fetches carry Origin "null"; let it read replies.
app.add_middleware(CORSMiddleware, allow_origins=["null", "file://"], allow_methods=["*"], allow_headers=["*"])


def allowed(headers):
    """Only the game and this PC's own pages and tools. A website could post here too, or pretend to be a local file from a sandboxed frame."""
    here, origin = r"(127\.0\.0\.1|localhost)(:\d+)?", headers.get("origin")
    game = "Electron/" in headers.get("user-agent", "")
    if ARGS.host in ("127.0.0.1", "localhost") and not re.fullmatch(here, headers.get("host", "")):
        return False  # a website's own name that was pointed at this PC
    if origin in ("null", "file://") or headers.get("sec-fetch-site") == "cross-site":
        return game
    return origin is None or bool(re.fullmatch("http://" + here, origin))


class Gate:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] in ("http", "websocket") and not allowed(Headers(scope=scope)):
            if scope["type"] == "websocket":
                return await send({"type": "websocket.close", "code": 1008})
            return await JSONResponse({"error": "origin not allowed"}, 403)(scope, receive, send)
        await self.app(scope, receive, send)


app.add_middleware(Gate)  # added last, so it comes first

# ---- Scene images: the game mod posts {"text": ...}; the gallery window shows them. ----
SETTINGS_FILE = os.path.join(DATA, "scene_settings.json")
SCENE_DEFAULTS = {  # Anima defaults; edit scene_settings.json for other models (read on every scene)
    "prefix": "anime illustration, detailed background, cinematic scene. ",
    "negative_prompt": "lowres, worst quality, text, watermark, speech bubble",
    "width": 1216, "height": 832, "steps": 32, "cfg_scale": 4, "sampler_name": "ER SDE", "scheduler": "beta",
    "model": "",  # a checkpoint's file name, or part of it; empty picks one by itself
    "sprite_lora": "rpgchara-anima-base1-v1", "sprite_words": "rpgchara", "sprite_hd": True,  # any LoRA that draws walking sheets, and its trigger words
    "art_lora": "", "art_words": "",  # LoRAs for things, items, places and maps, and their trigger words
    "wait": True,  # let the player's own pictures in Forge or ComfyUI finish first
    "auto": True, "min_gap_secs": 45}  # auto: draw dialogue as it happens, at most this often
# A last check for text typed by hand. Pictures asked for by the game are judged in the game, where ages are known.
MINOR = re.compile(r"\b(child(ren)?|kids?|toddlers?|teen\w*|minors?(?! (?:scar|burn|injur|wound|cut|scratch|bruise|nob))|underage|school[\s-]?(girl|boy|child|uniform)\w*|lolis?|shotas?|little (girl|boy)s?|"
                   r"(?:[1-9]|1[0-7])[\s-]*(years?|yrs?)[\s-]*old)\b", re.I)
ADULT = re.compile(r"\b(sex\w*|nud\w*|naked\w*|topless|undress\w*|lingerie|underwear|panties|bikinis?|breasts?|cleavage|nipples?|erotic\w*|"
                   r"seduc\w*|sensual\w*|revealing|skimpy|sexy|kiss\w*|romantic\w*|lovers?|nsfw|hentai|ecchi)\b", re.I)
# Everyday phrases that only contain such a word.
HARMLESS = re.compile(r"\b(sext(ant|on|et)s?|nudg(e[sd]?|ing)|(chicken|turkey|duck|goose|pheasant)( \w+)? breasts?|breast (pocket|of (chicken|duck|turkey|goose))|naked (eye|blade|sword|steel|flame)s?|"
                      r"(sun|frost|wind|snow|star|moon)[ -]kissed|kissed by the (sun|frost|wind|snow|moon|sea)|(animal|nature|book|food|art|music|cat|dog|horse|plant|tea|wine)[ -]lovers?|"
                      r"revealing (?=(a|an|the) (hidden|secret|dark|old)\b))\b", re.I)
IN_PROPS = re.compile(r"\b(kiss(es|ing)?|romantic\w*|lovers?'?)(?!\w)", re.I)  # a "lovers' bench" or "romantic painting" has nobody in it


def adult(text):
    return ADULT.search(HARMLESS.sub(" , ", text))


# Words that say a typed scene has someone underage in it, and more words that then stop it.
NUM = "[1-9]|1[0-7]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen"
TYPED_MINOR = re.compile(MINOR.pattern + r"|\b(child(like|ish)|bab(y|ies)(?![\s-](blue|pink|dragon|bird|animal|goat|rabbit|wolf|fox|bear|owl)s?\b)|infants?|pre-?teens?|tweens?|adolescen\w*|juveniles?|urchins?|seifuku|sailor (uniform|fuku)|"
                         r"(little|young|small) (girl|boy|lad|lass|kid)(s|es)?|(middle|high|elementary|primary|grade)[\s-]?school\w*)\b"
                         rf"|(?<!\d)(?<!\d[.,])(?<!ty[\s-])\b({NUM})[\s-]*((years?|yrs?)[\s-]*olds?|y\.?/?o)\b|\bage[sd]?( of)? ({NUM})\b(?!\s*(years|yrs|and up))", re.I)
TYPED_ADULT = re.compile(r"\b(unclothed|strip(s|ped|ping)?|disrob\w*|bras?|swimsuits?|swimwear|boobs?|thighs?|butt(ocks)?|groin|crotch|genital\w*|penis|vagina|pussy|arous\w*|lust(ful\w*|s|ing|ed)?|horny|sultry|provocative\w*|moan\w*|orgasm\w*|"
                         r"caress\w*|fondl\w*|grop(e|es|ed|ing)|straddl\w*|mak(e|es|ing) (out|love)|made (out|love)|intima\w*|flirt\w*|molest\w*|rap(e|ed|es|ing)|incest\w*|fetish\w*|bondage|brothel|harem|bath(e|es|ing)|showering|in the shower|"
                         r"porn\w*|hot ?springs?|midriff|loli\w*|shota\w*)\b", re.I)


def unfit(text):
    """LoRA names and trigger words go into pictures of everyone, children too: nothing adult, and nothing that makes someone younger."""
    return any(adult(t) or TYPED_ADULT.search(t) or TYPED_MINOR.search(t) for t in (text, re.sub(r"(?<=[a-z])(?=[A-Z])|[\W_\d]+", " ", text)))


SAFE_PREFIX = ("safe, wholesome family-friendly anime illustration, everyone fully clothed in modest everyday clothing, "
               "friendly everyday moment, detailed background. ")
SAFE_NEGATIVE = ("nsfw, explicit, sensitive, questionable, nude, naked, sexual, suggestive, revealing clothes, cleavage, "
                 "underwear, swimsuit, bare midriff, romantic, kissing, ")
META = ("world", "player", "day", "time", "place", "game", "kind", "title")  # for the storybook
scenes, scene_queue, last_auto = [], asyncio.Queue(), [0]


def save_settings(st):  # written next to it first, so a crash never leaves half a file
    with open(SETTINGS_FILE + ".new", "w", encoding="utf-8") as f:
        json.dump(st, f, indent=2)
    os.replace(SETTINGS_FILE + ".new", SETTINGS_FILE)


def scene_settings():
    st = SCENE_DEFAULTS
    if os.path.isfile(SETTINGS_FILE):
        try:
            with open(SETTINGS_FILE, encoding="utf-8-sig") as f:
                st = {**SCENE_DEFAULTS, **json.load(f)}
        except (ValueError, TypeError) as e:  # a typo after editing it by hand: start fresh, keep theirs to look at
            print(f"[bridge] scene_settings.json can't be read ({e}). It's now scene_settings.json.bad")
            os.replace(SETTINGS_FILE, SETTINGS_FILE + ".bad")
    if not os.path.isfile(SETTINGS_FILE):
        save_settings(st)
    ART.prefer, ART.wait = str(st["model"]).strip(), bool(st["wait"])
    return st


def lora_list(text):
    """"name:weight|name:weight" -> [(name, weight)]. A name alone counts fully, as it did when only one could be picked."""
    out = []
    for part in str(text).split("|")[:MAX_LORAS]:
        name, _, weight = part.strip().partition(":")
        try:
            out.append((name.strip(), min(2.0, max(.05, float(weight or 1)))))
        except ValueError:
            out.append((name.strip(), 1.0))
    return [(n, w) for n, w in out if n]


MAX_LORAS = 4
HD_UPSCALER = "Lanczos"


def sprite_lora(st, names):
    """The player's sprite LoRAs as prompt tags, or a known one when theirs aren't there. Empty means they chose None."""
    if not st["sprite_lora"]:
        return ""
    mine = [(n, w) for n, w in lora_list(st["sprite_lora"]) if n in names and not unfit(n)] or [(n, 1.0) for n in sorted(names) if "rpgchara" in n.lower()][:1]
    return " ".join(f"<lora:{n}:{w:g}>" for n, w in mine)


def art_lora(st):
    """The player's LoRAs for things and places with their words, for the front of a prompt."""
    names = ART.loras() if st["art_lora"] else ()
    tags = "".join(f"<lora:{n}:{w:g}> " for n, w in lora_list(st["art_lora"]) if n in names and not unfit(n))
    return tags + (f"{st['art_words']}, " if tags and st["art_words"] and not unfit(st["art_words"]) else "")


def check_model(safe):
    """Says no before anything else is done. The engine looks again right before it draws ("safe" in what it's asked)."""
    if safe:
        ART.allow(ART.pick(), safe)


SHAPES = {"Tall": 832 / 1216, "Square": 1, "Wide": 1216 / 832}


def shape(body):
    """The shape of a picture with people in it. A standing person fits a tall one, three next to each other a wide one."""
    if body.get("shape") in SHAPES:
        return body["shape"]
    try:
        return {1: "Tall", 2: "Square"}.get(int(body.get("people", 0)), "Wide")
    except (TypeError, ValueError):
        return "Wide"


def size(name, pixels):
    """Width and height for a shape, with about this many pixels, so every shape takes equally long."""
    return tuple(max(256, round((pixels * r) ** .5 / 64) * 64) for r in (SHAPES[name], 1 / SHAPES[name]))


def load_saved_scenes():  # scene_<id>.png + .txt pairs in output/ survive restarts
    for name in sorted(f for f in os.listdir(OUT) if f.startswith("scene_") and f.endswith(".png")):
        txt = os.path.join(OUT, name[:-4] + ".txt")
        text = open(txt, encoding="utf-8").read() if os.path.isfile(txt) else ""
        meta = {}
        try:
            with open(os.path.join(OUT, name[:-4] + ".json"), encoding="utf-8") as f:
                meta = json.load(f)
        except (OSError, ValueError):
            pass  # drawn before the storybook existed
        scenes.append({**meta, "id": name[6:-4], "text": text, "status": "done", "file": name})


UNSAVED_MAX = 30
unsaved = {}  # file name -> PNG, for pictures the player doesn't want on their disk. Gone when the bridge closes


def save_scene(sc, png):
    name = f"scene_{sc['id']}.png"
    with open(os.path.join(OUT, name), "wb") as f:
        f.write(png)
    with open(os.path.join(OUT, name[:-4] + ".txt"), "w", encoding="utf-8") as f:
        f.write(sc["text"])
    with open(os.path.join(OUT, name[:-4] + ".json"), "w", encoding="utf-8") as f:
        json.dump({k: sc[k] for k in META if k in sc}, f)


def hold_scene(name, png):
    """Keeps it in memory only. The oldest one makes room."""
    unsaved[name] = png
    while len(unsaved) > UNSAVED_MAX:
        unsaved.pop(next(iter(unsaved)))


def still_there(sc):  # the player may delete pictures in File Explorer
    return sc["status"] != "done" or sc["file"] in unsaved or os.path.isfile(os.path.join(OUT, sc["file"]))


async def scene_worker():
    while True:
        sc = await scene_queue.get()
        try:
            st = scene_settings()
            params = {k: v for k, v in st.items() if k not in ("prefix", "auto", "wait", "min_gap_secs", "sprite_lora", "sprite_words", "sprite_hd", "art_lora", "art_words", "model")}
            prompt, negative = st["prefix"] + sc["prompt"], st["negative_prompt"]
            if sc["safe"]:  # a minor is in the scene: fixed style, never the user's own prefix or LoRAs
                prompt = SAFE_PREFIX + re.sub(r"<[^>]*>", "", sc["prompt"])
                negative = SAFE_NEGATIVE + negative
            width, height = size(sc["shape"], st["width"] * st["height"])
            params.update(prompt=prompt, negative_prompt=negative, seed=-1, batch_size=1, width=width, height=height)
            print(f"[bridge] scene {sc['id']} :: {sc['text'][:80]}")
            await asyncio.to_thread(check_model, sc["safe"])
            png = await asyncio.to_thread(ART.draw, {**params, "safe": sc["safe"]})
            name = f"scene_{sc['id']}.png"
            if sc["saved"]:
                save_scene(sc, png)
            else:
                hold_scene(name, png)
            sc.update(status="done", file=name)
        except Exception as e:
            print(f"[bridge] scene {sc['id']} failed: {e}")
            sc.update(status="error", error=str(e))


@app.post("/sprite")
async def post_sprite(req: Request):
    """{"look": ..., "gender": ..., "safe": bool, "style": "3D" or nothing} -> walking sheet PNG for the game."""
    try:
        body = json.loads(await req.body())
        look = re.sub(r"<[^>]*>", "", str(body.get("look", ""))).strip()[:500]
    except Exception:
        look, body = "", {}
    if not look:
        return JSONResponse({"error": "no look to draw"}, 400)
    st = scene_settings()
    gender = {"female": "1girl", "male": "1boy"}.get(str(body.get("gender", "")).lower(), "1other")
    words = "" if unfit(st["sprite_words"]) else f"{st['sprite_words']}, "  # checked again: the file can be edited by hand
    params = {"prompt": f"{words}{gender}, {look}, fully clothed, chibi, full body, multiple views, turnaround, walking, "
                        "transparent background, white background, a sprite sheet of full-body pixel art characters arranged in a 3\u00d74 grid, "
                        "featuring front, side, and back views.",
              "negative_prompt": (SAFE_NEGATIVE if body.get("safe") else "nude, ") + "black background, dark background, cropped, text, watermark, blurry, different characters, effects",
              "width": 512, "height": 1024, "steps": 30, "cfg_scale": 4.5, "sampler_name": "Euler a", "scheduler": "beta", "safe": bool(body.get("safe"))}
    try:
        await asyncio.to_thread(check_model, bool(body.get("safe")))
        lora = sprite_lora(st, await asyncio.to_thread(ART.loras))
        if not lora:
            return JSONResponse({"error": "New walking sprites need a sprite LoRA. See F7, Setup"}, 424)
        params["prompt"] = f"{lora} " + params["prompt"]
        if body.get("style") == "3D":  # the same picture first, for who it is and how they walk, then all of it once more as a smooth figure, without the pixel LoRA
            smooth = {**params, "width": 1536, "height": 1536, "steps": 26, "denoising_strength": .48,
                      "prompt": f"masterpiece, best quality, {DEPTH}chibi collectible figurine, {gender}, {look}, fully clothed, full body, multiple views, turnaround, character sheet, walking, simple background, white background",
                      "negative_prompt": params["negative_prompt"] + ", pixel art, pixelated, cast shadow, floor, lowres" + FLAT}
            return await smooth_sprite(params, smooth, look)
        if st["sprite_hd"]:  # drawn at double size and shrunk afterwards: sharp instead of stretched. Forge only; ComfyUI draws as before
            params.update(enable_hr=True, hr_scale=2, hr_upscaler=HD_UPSCALER, denoising_strength=.3, hr_second_pass_steps=12, hr_additional_modules=["Use same choices"])
        print(f"[bridge] sprite :: {look[:80]}")
        for attempt in range(3):  # now and then a picture doesn't split into 12 figures
            png = await asyncio.to_thread(ART.draw, {**params, "seed": -1})
            try:
                return Response(await asyncio.to_thread(sprites.game_sheet, Image.open(io.BytesIO(png))), media_type="image/png")
            except ValueError as e:
                error = str(e)
        return JSONResponse({"error": error}, 422)
    except Exception as e:
        return failed("sprite", e)


async def smooth_sprite(params, smooth, look):
    print(f"[bridge] 3D sprite :: {look[:80]}")
    for attempt in range(3):
        try:
            png = await asyncio.to_thread(ART.draw, {**params, "seed": -1})
            page = await asyncio.to_thread(sprites.turnaround, Image.open(io.BytesIO(png)))
            rough = io.BytesIO()
            page.convert("RGB").save(rough, "PNG")
            png = await asyncio.to_thread(ART.draw, {**smooth, "seed": -1, "init_images": [base64.b64encode(rough.getvalue()).decode()]})
            return Response(await asyncio.to_thread(sprites.turned_sheet, Image.open(io.BytesIO(png)), page), media_type="image/png")
        except ValueError as e:
            error = str(e)
    return JSONResponse({"error": error}, 422)


DEPTH = "3d, blender (medium), smooth stylized 3d render, rounded shapes, soft even lighting, "  # the light in the game does the rest
FLAT = ", 2d, lineart, black outline, flat color, cel shading, sketch"

# Things in the world (barrels, beds, trees), redrawn once for each kind of thing.
PROP_STYLES = {"Anime": "anime style, clean lineart, cel shading, ", "Painted": "hand painted storybook style, soft brushwork, gentle outline, ",
               "Pixel art": "pixel art, 16-bit game sprite, clean pixels, ", "3D": DEPTH.replace("rounded shapes", "clean simple shapes, real proportions")}
PROP_NEGATIVE = ("1girl, 1boy, person, human, hand, holding, fingers, arm, animal, character, face, text, label, watermark, signature, logo, cast shadow, drop shadow, ball, floor, grass, ground, wall, room, scenery, isometric, "
                 "three-quarter view, corner view, rotated, diagonal, tilted, neon colors, multiple views, multiple objects, cropped, blurry, lowres, sketch, flat color, white outline, sticker, worst quality")
ITEM_NEGATIVE = PROP_NEGATIVE.replace("three-quarter view, corner view, rotated, diagonal, tilted, ", "close-up, out of frame, reflection, colored shadow, ")  # a sword may lie at an angle
BOOKS = re.compile(r"book|tome|grimoire|journal|diary|ledger|codex|novel|bible|manual|page", re.I)  # anything else easily comes out lying on a spell book
LENSES = re.compile(r"camera|lens|telescope|spyglass|binocular|projector", re.I)
PALE = re.compile(r"\b(white|marble|porcelain|ivory|bone|linen|cotton|glass|crystal|potion|bottle|vial|flask|phial|elixir|ice|snow|paper|parchment|pearl|mirror|silver|milk|egg)", re.I)


@app.post("/prop")
async def post_prop(req: Request):
    """{"name", "look", "words", "style"} and {"shape", "size", "tall"} for a thing or {"item": true} -> transparent PNG. words: what the player asked for."""
    try:
        body = json.loads(await req.body())
        name, look, words = (re.sub(r"<[^>]*>", "", str(body.get(k) or "")).strip()[:300] for k in ("name", "look", "words"))
        kind, item = str(body.get("shape")), bool(body.get("item"))
        (wide, deep), tall = (min(8., max(.5, float(n))) for n in (body.get("size") or (1, 1))), min(8., max(.05, float(body.get("tall") or 1)))
    except Exception:
        return JSONResponse({"error": "bad request"}, 400)
    if not name:
        return JSONResponse({"error": "nothing to draw"}, 400)
    text = f"{name} {look} {words}"
    if adult(IN_PROPS.sub(" , ", text)) or TYPED_MINOR.search(text) and (adult(text) or TYPED_ADULT.search(text)):  # two lovers on a painting are fine, two kids are not
        return JSONResponse({"error": "not suitable for a prop"}, 422)
    st, style = scene_settings(), PROP_STYLES.get(body.get("style"), PROP_STYLES["Anime"])
    if re.search(r"\bstair|\bsteps\b", name, re.I):
        kind = "stairs down" if re.search(r"\bdown|cellar|basement|descend", name, re.I) else "stairs"
    elif re.search(r"\bstatue|\bsculpture|\bbust\b|\bidol\b|\bgargoyle|\bscarecrow|\bsuit of armou?r|\bmannequin", name, re.I):
        kind = "statue"
    elif re.search(r"\bfountain", name, re.I):
        kind = "fountain"
    elif re.search(r"pile\b|\bheap|\brubble|\bscree\b|\bdebris", name, re.I):
        kind = "pile"
    elif kind not in shapes.KINDS:
        kind = "box"
    if tent := re.search(r"\btent\b|\bte+pee|\byurt|\bwigwam", name, re.I):
        kind = "pile"  # wide at the bottom, narrow at the top
    about, free = shapes.KINDS[kind]
    if tent:
        about = "tent, open entrance in the middle"
    params = {"steps": 24, "cfg_scale": 4.5, "sampler_name": "Euler a", "scheduler": "beta", "negative_prompt": SAFE_NEGATIVE + PROP_NEGATIVE}
    wish = f"({words}:1.3), " if words else ""
    if item:
        params.update(width=768, height=768, prompt=f"masterpiece, best quality, no humans, still life, object focus, {style}item icon, a single {name}, {wish}{look or name}, "
                      "small in the middle, all of it in view from end to end, wide empty margin, nobody wearing it, rich shading, crisp details, soft light from the top left, simple background, white background",
                      negative_prompt=SAFE_NEGATIVE + ("" if BOOKS.search(text) else "book, tome, ") + ITEM_NEGATIVE)
    else:  # painted over a rough drawing, so it has the right proportions and is seen from the same side as everything else
        wide, box = shapes.size(kind, wide, deep, tall)
        rough = io.BytesIO()
        shapes.guide(kind, wide, deep, tall, box, shapes.tint(f"{words} {look} {name}")).save(rough, "PNG")
        if kind == "box" and tall >= 1.2 and wide * deep >= 2:
            about, free = "large machine or piece of furniture standing on the floor", .85
        if re.search(r"shel(f|ves)\b|bookcase", name, re.I):
            about = "open shelves without doors, flat front"
        elif re.search(r"\bwheel|\bgear|\bcog", name, re.I):
            about = "round, circular, seen flat from the front"
        elif kind == "bed" and tall <= .25:
            about = "thin bedding lying on the ground, no bed frame, no legs, pillow at the top"
        never = PROP_NEGATIVE.replace("1girl, 1boy, person, human, hand, holding, fingers, arm, animal, character, face, ", "real person, skin, ") if kind == "statue" else PROP_NEGATIVE  # statues do look like someone
        params["negative_prompt"] = SAFE_NEGATIVE + ("" if LENSES.search(text) else "camera, photo camera, camera lens, lens, ") + ("" if BOOKS.search(text) else "(book, tome, book cover:1.4), ") + "pair, duplicate, " + ("" if kind == "bed" and tall > .25 else "bed frame, ") + never
        view = "" if kind in ("flat", "pile") else "(straight-on front view:1.4), orthographic front elevation, both sides hidden, one object in the middle, "  # "camera" puts a lens on everything, "symmetrical" draws a pair
        params.update(width=box[0], height=box[1], init_images=[base64.b64encode(rough.getvalue()).decode()], denoising_strength=free,
                      prompt=f"masterpiece, best quality, no humans, still life, object focus, {style}game asset, a single {name}, {wish}{look or name}, {about}, {view}"
                             "crisp details, rich shading, detailed materials, soft light from the top left, natural colors, isolated on plain white background, white background")
    if body.get("style") == "3D":
        params["negative_prompt"] += FLAT + ", (shadow, ambient occlusion, ground plane, studio backdrop, gradient background:1.3)"
        if not item and kind in ("shelf", "table", "box", "bed"):
            params["denoising_strength"] = free - (.04 if kind in ("table", "box") else .08)  # or it gets turned to show its side, and beds run off into the distance
    try:
        params["prompt"] = await asyncio.to_thread(art_lora, st) + params["prompt"]
        for attempt in range(3):
            png = await asyncio.to_thread(ART.draw, {**params, "seed": -1})
            try:
                out = io.BytesIO()
                (await asyncio.to_thread(sprites.cut_prop, Image.open(io.BytesIO(png)), 1 if item else None, 1, attempt < 2, bool(PALE.search(text)), body.get("style") == "3D")).save(out, "PNG")
                print(f"[bridge] prop :: {name}")
                return Response(out.getvalue(), media_type="image/png")
            except ValueError as e:
                error = str(e)
                print(f"[bridge] {name}: {error}")
        return JSONResponse({"error": error}, 422)
    except Exception as e:
        return failed("prop", e)


def failed(what, e):
    print(f"[bridge] {what} failed: {e}")
    return JSONResponse({"error": str(e) if isinstance(e, backend.NotReady) else f"{ART.name} couldn't draw it. Is it running?"}, 502)


@app.get("/check")
async def get_check():
    """For the setup check in the F7 menu: what works, and what the player has to fix."""
    out = {"engine": ART.name, "running": False, "problem": None, "lora": False, "model": None}
    try:
        out["lora"] = bool(sprite_lora(scene_settings(), await asyncio.to_thread(ART.loras)))  # always asks, so it notices a closed Forge
        out["running"] = True
        use = await asyncio.to_thread(ART.pick)
        out["model"] = use.get("sd_model_checkpoint", "the one selected in Forge") if isinstance(use, dict) else backend.name_of(use[0])
    except backend.NotReady as e:
        out["problem"] = str(e)
    except Exception:
        out["problem"] = f"{ART.name} doesn't answer. It may still be starting, or it was closed"
    return out


@app.get("/choices")
async def get_choices():
    """Checkpoints and LoRAs to pick from in the F7 menu, and what's picked now."""
    st = scene_settings()
    try:
        models, loras = await asyncio.to_thread(ART.models), sorted(await asyncio.to_thread(ART.loras), key=str.lower)
    except Exception as e:
        return failed("choices", e)
    return {"models": models, "loras": loras, "model": backend.chosen(ART.prefer, models) or "", "sprite_hd": st["sprite_hd"], "wait": st["wait"], "sprite_words": st["sprite_words"], "art_lora": "|".join(f"{n}:{w:g}" for n, w in lora_list(st["art_lora"]) if n in loras), "art_words": st["art_words"],
            "sprite_lora": "|".join(f"{n}:{w}" for n, w in re.findall(r"<lora:([^:>]+):([\d.]+)>", sprite_lora(st, loras)))}


@app.put("/choices")  # PUT, like /auto: other websites can't reach it
async def put_choices(req: Request):
    body = await req.json()
    new = {k: re.sub(r"[<>]", "", str(body[k])).strip()[:1000 if k.endswith("_lora") else 200] for k in ("model", "sprite_lora", "sprite_words", "art_lora", "art_words") if k in body}
    if any(unfit(v) for k, v in new.items() if k != "model"):
        return JSONResponse({"error": "That one isn't suitable for this"}, 422)
    for key in ("sprite_lora", "art_lora"):
        if new.get(key):  # several can be mixed, each with its own strength
            mixed, have = lora_list(new[key]), await asyncio.to_thread(ART.loras)
            if any(n not in have for n, _ in mixed):
                return JSONResponse({"error": "That file isn't there anymore"}, 404)
            new[key] = "|".join(f"{n}:{w:g}" for n, w in mixed)
    if new.get("model") and new["model"] not in await asyncio.to_thread(ART.models):
        return JSONResponse({"error": "That file isn't there anymore"}, 404)
    new.update({k: bool(body[k]) for k in ("sprite_hd", "wait") if k in body})
    save_settings({**scene_settings(), **new})
    scene_settings()
    return {"ok": True}


# The other pictures the game mods ask for: prompt around the mod's text, size.
KINDS = {
    "portrait": ("masterpiece, best quality, anime illustration, {}, solo, upper body portrait, looking at viewer, fully clothed, detailed eyes, detailed shading, soft lighting, plain white background, simple background", 832, 1088),
    "animal": ("masterpiece, best quality, anime illustration, {}, solo, animal focus, upper body portrait, detailed eyes, detailed shading, soft lighting, plain white background, simple background", 832, 1088),
    "perk": ("masterpiece, best quality, anime game skill icon, {}, emblem, one clear big shape filling the whole picture, close-up, detailed shading, glowing accents, dark simple background, no humans, no text", 768, 768),
    "place": ("masterpiece, best quality, highly detailed, no humans, scenery, painterly anime background art. {} Wide establishing shot at eye level, foreground framing, clear focal point, deep perspective, rich color, light and shadow, volumetric light", 1344, 768),
    "dream": ("surreal dreamlike anime painting, floating shapes, soft glowing mist, impossible sky, strange scale, pastel and deep blue light. {}", 1216, 832),
    "photo": ("anime illustration, group picture, everyone looking at viewer, full faces visible, warm light. {}", 1216, 832),
    "monster": ("old bestiary illustration, ink and watercolor on aged parchment, single creature, full body, side view, no text. {}", 1024, 1024),
    "boss": ("dramatic anime key visual, low angle, menacing pose, glowing eyes, sparks and smoke, intense rim light, dark background, solo. {}", 1344, 768),
}


@app.post("/art")
async def post_art(req: Request):
    """{"kind": ..., "text": ..., "safe": bool, "seed": int} -> WEBP. Portraits come with the background cut out."""
    try:
        body = json.loads(await req.body())
        template, width, height = KINDS[body["kind"]]
        text = re.sub(r"<[^>]*>", "", str(body["text"])).strip()[:1500]
        seed = int(body.get("seed", -1))
    except Exception:
        return JSONResponse({"error": "bad request"}, 400)
    if body["kind"] == "photo":
        width, height = size(shape(body), width * height)
        if body.get("people") == 1:  # "group picture" fills it with strangers and copies
            template = template.replace("group picture, everyone looking at viewer, full faces", "solo, looking at viewer, full face")
    st, safe = scene_settings(), bool(body.get("safe"))
    params = {"prompt": ("safe, wholesome, fully clothed in modest everyday clothing. " if safe else "") + template.format(text),
              "negative_prompt": (SAFE_NEGATIVE if safe or body["kind"] in ("perk", "place") else "") + st["negative_prompt"] + ", signature, frame, border" + (", flat color, anime screencap, sketch, nude" if body["kind"] in ("portrait", "animal") else ""),
              "width": width, "height": height, "seed": seed,
              **{k: st[k] for k in ("steps", "cfg_scale", "sampler_name", "scheduler")}}
    try:
        await asyncio.to_thread(check_model, safe)
        print(f"[bridge] {body['kind']} :: {text[:80]}")
        if body["kind"] in ("perk", "place"):
            params["prompt"] = await asyncio.to_thread(art_lora, st) + params["prompt"]
        img = Image.open(io.BytesIO(await asyncio.to_thread(ART.draw, {**params, "safe": safe})))
        if body["kind"] in ("portrait", "animal"):
            img = await asyncio.to_thread(sprites.cut_portrait, img)
        buf = io.BytesIO()
        img.save(buf, "WEBP", quality=90)
        return Response(buf.getvalue(), media_type="image/webp")
    except Exception as e:
        return failed(body["kind"], e)


@app.post("/scene")
async def post_scene(req: Request):
    try:  # body is JSON, but may arrive as text/plain (no-cors fetch)
        body = json.loads(await req.body())
        text = str(body.get("text", "")).strip()[:2000]
        prompt = str(body.get("prompt") or text).strip()[:3000]  # text is the caption
    except Exception:
        return JSONResponse({"error": "send JSON like {\"text\": \"...\"}"}, 400)
    if not text:
        return JSONResponse({"error": "empty text"}, 400)
    if "safe" not in body and TYPED_MINOR.search(prompt):  # typed into the gallery; the game does its own, finer check
        if adult(prompt) or TYPED_ADULT.search(prompt):
            return JSONResponse({"error": "that can't be drawn with someone underage in it"}, 422)
        body["safe"] = True
    if body.get("auto"):
        st = scene_settings()
        if not st["auto"]:
            return JSONResponse({"error": "automatic scenes are off"}, 409)
        if time.time() - last_auto[0] < st["min_gap_secs"] or any(s["status"] == "pending" for s in scenes):
            return JSONResponse({"error": "too soon"}, 429)
        last_auto[0] = time.time()
    if scene_queue.qsize() >= 3:  # don't pile up while Forge is busy
        return JSONResponse({"error": "busy"}, 429)
    sc = {"id": time.strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:4], "text": text, "prompt": prompt, "safe": bool(body.get("safe")), "status": "pending", "shape": shape(body), "saved": body.get("keep") is not False,
          **{k: str(body[k])[:200] for k in META if body.get(k)}}
    scenes.append(sc)
    await scene_queue.put(sc)
    return sc


@app.get("/waiting")
async def get_waiting():
    """The drawing program's name while it's busy with something of the player's own and a picture waits for it."""
    return {"waiting": ART.name if ART.waiting else None}


@app.get("/auto")
async def get_auto():
    return {"auto": scene_settings()["auto"]}


@app.put("/auto")  # PUT is never a "simple" request, so other websites can't reach it
async def put_auto(req: Request):
    st = {**scene_settings(), "auto": bool((await req.json()).get("auto"))}
    save_settings(st)
    return {"auto": st["auto"]}


@app.get("/scenes")
async def get_scenes(all: bool = False):
    there = [s for s in (scenes if all else scenes[-200:]) if still_there(s)]
    return there


@app.post("/keep")
async def post_keep(req: Request):
    """{"id": ...}: saves a scene picture that was only held in memory."""
    try:
        wanted = json.loads(await req.body())["id"]
    except Exception:
        return JSONResponse({"error": "bad request"}, 400)
    sc = next((s for s in scenes if s["id"] == wanted and s.get("file") in unsaved), None)
    if not sc:
        return JSONResponse({"error": "that picture is gone already"}, 404)
    save_scene(sc, unsaved[sc["file"]])
    del unsaved[sc["file"]]
    sc["saved"] = True
    return {"saved": True}


@app.get("/folder")
async def get_folder():
    pics = [f.stat().st_size for f in os.scandir(OUT) if f.name.lower().endswith(".png")]
    return {"count": len(pics), "size": sum(pics), "path": OUT}


@app.post("/folder")
async def open_folder(req: Request):
    """{"open": "scenes" or "mod"}: shows one of these two folders in File Explorer. Never any other path."""
    try:
        path = {"scenes": OUT, "mod": HERE}[json.loads(await req.body())["open"]]
    except Exception:
        return JSONResponse({"error": "bad request"}, 400)
    os.makedirs(path, exist_ok=True)
    os.startfile(path)
    return {"path": path}


@app.get("/book")
async def book():
    with open(os.path.join(HERE, "book.html"), encoding="utf-8") as f:
        return HTMLResponse(f.read())


@app.get("/")
@app.get("/gallery")
async def gallery():
    return HTMLResponse(GALLERY_HTML)


GALLERY_HTML = """<!doctype html><meta charset=utf-8><title>Scene Images</title>
<style>
body{margin:0;background:#141414;color:#ddd;font:14px system-ui;display:flex;flex-direction:column;height:100vh}
#main{flex:1;display:flex;align-items:center;justify-content:center;min-height:0}
#main img{max-width:100%;max-height:100%;object-fit:contain}
#cap{padding:6px 12px;color:#aaa;white-space:pre-line;min-height:1.4em}
#strip{display:flex;gap:6px;overflow-x:auto;padding:6px;background:#0c0c0c}
#strip img,#strip div{height:72px;border:2px solid transparent;cursor:pointer;flex:none}
#strip div{width:108px;display:flex;align-items:center;justify-content:center;background:#222;font-size:12px}
#strip .on{border-color:hotpink}
form{display:flex;gap:6px;padding:6px}
input{flex:1;background:#222;color:#eee;border:1px solid #444;padding:6px}
button{background:#333;color:#eee;border:1px solid #555;padding:6px 12px;cursor:pointer}
label{display:flex;align-items:center;gap:4px;font-size:12px;color:#aaa}
</style>
<div id=main><span>No scenes yet. They appear here as the game sends them.</span></div>
<div id=cap></div><div id=strip></div>
<form id=f><input id=t placeholder="Describe a scene to draw it by hand"><button>Draw</button>
<a href="/book" style="color:#ddd;align-self:center">Storybook</a>
<label><input type=checkbox id=auto style="flex:none">Draw dialogue automatically</label>
<label><input type=checkbox id=follow checked style="flex:none">Show newest</label></form>
<script>
let list = [], shown = null;
const $ = id => document.getElementById(id);
function show(sc) {
  shown = sc.id;
  $('main').innerHTML = sc.status === 'done' ? `<img src="/view?filename=${encodeURIComponent(sc.file)}">`
    : '<span></span>';
  if (sc.status !== 'done') $('main').firstChild.textContent = sc.status === 'error' ? 'Failed: ' + sc.error : 'Drawing...';
  $('cap').textContent = sc.text;
  draw();
}
function draw() {
  $('strip').innerHTML = '';
  for (const sc of [...list].reverse()) {
    const el = sc.status === 'done' ? Object.assign(new Image(), {src: '/view?filename=' + encodeURIComponent(sc.file)})
      : Object.assign(document.createElement('div'), {textContent: sc.status === 'error' ? 'Failed' : 'Drawing...'});
    el.title = sc.text; if (sc.id === shown) el.className = 'on';
    el.onclick = () => { $('follow').checked = false; show(sc); };
    $('strip').append(el);
  }
}
async function poll() {
  try {
    const next = await (await fetch('/scenes')).json();
    const changed = JSON.stringify(next) !== JSON.stringify(list);
    list = next;
    if (changed && list.length) {
      const cur = list.find(s => s.id === shown);
      if ($('follow').checked || !cur) show(list[list.length - 1]); else show(cur);
    }
  } catch (e) {}
  setTimeout(poll, 2000);
}
$('f').onsubmit = async e => {
  e.preventDefault(); const text = $('t').value.trim(); if (!text) return;
  $('follow').checked = true; $('t').value = '';
  await fetch('/scene', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({text})});
};
fetch('/auto').then(r => r.json()).then(s => $('auto').checked = s.auto);
$('auto').onchange = e => fetch('/auto', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({auto: e.target.checked})});
poll();
</script>"""


@app.on_event("startup")
async def start():
    asyncio.create_task(worker())
    load_saved_scenes()
    asyncio.create_task(scene_worker())
    print(f"[bridge] ready on http://{ARGS.host}:{ARGS.port}, drawing with {ART.name} at {ART.url}")
    print(f"[bridge] scene gallery: http://{ARGS.host}:{ARGS.port}/gallery")


if __name__ == "__main__":
    uvicorn.run(app, host=ARGS.host, port=ARGS.port, log_level="warning")
