"""Draws pictures with Forge (its API) or a real ComfyUI. Anima is the default; all-in-one checkpoints like Illustrious work too. Both use the same A1111-style settings."""
import base64, contextlib, json, os, re, struct, threading, time, urllib.error, urllib.parse, urllib.request, uuid

COMFY_SAMPLERS = {"Euler": "euler", "Euler a": "euler_ancestral", "ER SDE": "er_sde", "DPM++ 2M": "dpmpp_2m", "DPM++ SDE": "dpmpp_sde"}


ADULT_MODEL = re.compile(r"hentai|nsfw|porn|lewd|lust(?!r)|erotic|explicit|uncensored|xxx|r18", re.I)  # not Illustrious


class NotReady(Exception):
    """Something the player has to fix; the message is shown in the game."""


def call(url, body=None, timeout=600):
    req = urllib.request.Request(url, None if body is None else json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def header(path):
    """Tensor names and shapes of a .safetensors file, without loading it."""
    try:
        with open(path, "rb") as f:
            n = struct.unpack("<Q", f.read(8))[0]
            return json.loads(f.read(n)) if n < 50_000_000 else {}
    except (OSError, ValueError, struct.error):
        return {}


def kind(path):
    """'model', 'encoder' or 'vae' for the three files Anima needs, whatever they're named; 'full' for an all-in-one checkpoint."""
    h = header(path) if path.endswith(".safetensors") else {}
    if any(".llm_adapter." in k or k.startswith("llm_adapter.") for k in h):
        return "model"
    if any(k.startswith(("conditioner.embedders.", "cond_stage_model.")) for k in h):
        return "full"
    emb = next((v for k, v in h.items() if k.endswith("embed_tokens.weight")), None)
    if emb and emb["shape"] == [151936, 1024]:
        return "encoder"
    conv = h.get("encoder.conv1.weight")
    if conv and len(conv["shape"]) == 5 and "conv1.weight" in h:
        return "vae"


def name_of(path):
    return re.split(r"[\\/]", path)[-1]


def chosen(prefer, paths):
    """The one the player picked: its exact name, or a part of it."""
    p = prefer.lower()
    return next((f for f in paths if p and name_of(f).lower() == p), None) or next((f for f in paths if p and p in name_of(f).lower()), None)


def for_tags(p):
    """Illustrious, Pony and other SDXL checkpoints follow words less closely than Anima, so the plain background is asked for harder."""
    if "white background" not in p["prompt"]:
        return p
    return {**p, "cfg_scale": 6, "prompt": p["prompt"].replace("white background", "(white background:1.5), isolated", 1),
            "negative_prompt": p["negative_prompt"] + ", (grey background, gradient background, wall, scenery:1.3)"}


class Engine:
    """One picture at a time, and never in the middle of what the player is drawing there by hand."""
    wait, waiting, pause = True, False, 2

    def __init__(self):
        self.lock = threading.Lock()

    def taken(self):
        try:
            return self.busy()
        except TimeoutError:  # too busy to answer, loading a big model for example
            return True

    def allow(self, use, safe):
        """Pictures with a child or teenager in them are never drawn with a checkpoint made for adult pictures. Asked right before each drawing, as another one can be picked in between."""
        if safe and ADULT_MODEL.search(self.checkpoint(use)):
            raise NotReady("Not drawn: someone here is underage and your checkpoint is made for adult pictures. Pick another one in F7, Setup")

    @contextlib.contextmanager
    def turn(self):
        with self.lock:  # our own pictures are in here, so anything still running now belongs to someone else
            try:
                if self.wait and self.taken():
                    self.waiting, free = True, 0
                    print(f"[bridge] {self.name} is busy with something else. Waiting")
                    while self.wait and free < 3:  # free for a moment, not just between two pictures of a batch
                        time.sleep(self.pause)
                        free = 0 if self.taken() else free + 1
            finally:
                self.waiting = False
            yield


class Forge(Engine):
    name = "Forge"

    def __init__(self, url):
        super().__init__()
        self.url, self.picked, self.prefer = url, None, ""

    def busy(self):
        state = json.loads(call(self.url + "/sdapi/v1/progress?skip_current_image=true", timeout=20))["state"]
        return bool(state.get("job") or state.get("job_count"))

    def pick(self):
        """The files to draw with. Sent with each picture, so it doesn't matter which model is selected in Forge."""
        if not self.picked or self.picked["prefer"] != self.prefer:
            models = [m["filename"] for m in json.loads(call(self.url + "/sdapi/v1/sd-models", timeout=20))]
            modules = [m["filename"] for m in json.loads(call(self.url + "/sdapi/v1/sd-modules", timeout=20))]
            now = json.loads(call(self.url + "/sdapi/v1/options", timeout=20))
            current = re.sub(r" \[\w+\]$", "", now.get("sd_model_checkpoint") or "")
            models.sort(key=lambda p: (bool(ADULT_MODEL.search(os.path.basename(p))), os.path.basename(p) != os.path.basename(current), "anima" not in p.lower()))
            modules.sort(key=lambda p: not re.search("anima|qwen_image", os.path.basename(p).lower()))
            model = chosen(self.prefer, models) or next((p for k in ("model", "full") for p in models if kind(p) == k), None)
            if not model:
                raise NotReady("Forge has no checkpoint for this. Anima works best, then Illustrious")
            use = {"sd_model_checkpoint": os.path.basename(model), "forge_additional_modules": []}
            if kind(model) == "model":
                parts = [next((p for p in modules if kind(p) == k), None) for k in ("encoder", "vae")]
                if not all(parts):
                    raise NotReady("Anima's text encoder or VAE is missing in Forge")
                use["forge_additional_modules"] = [os.path.basename(p) for p in parts]
            elif kind(model) != "full":  # Flux and others: only Forge knows which encoder and VAE belong to it
                if os.path.basename(model) != os.path.basename(current):
                    raise NotReady(f"{os.path.basename(model)} needs extra files. Select it in Forge first, with its text encoder and VAE")
                use = {}
            self.picked = {"prefer": self.prefer, "use": use}
            print(f"[bridge] drawing with {self.picked['use']}")
        return self.picked["use"]

    def models(self):
        return sorted(os.path.basename(m["filename"]) for m in json.loads(call(self.url + "/sdapi/v1/sd-models", timeout=20)))

    def loras(self):
        return {l["name"] for l in json.loads(call(self.url + "/sdapi/v1/loras", timeout=20))}

    def checkpoint(self, use):
        return use.get("sd_model_checkpoint") or json.loads(call(self.url + "/sdapi/v1/options", timeout=20)).get("sd_model_checkpoint") or ""

    def draw(self, p):
        use, safe, p = self.pick(), p.get("safe"), {k: v for k, v in p.items() if k != "safe"}
        body = {**(p if use.get("forge_additional_modules") else for_tags(p)), "override_settings": use, "override_settings_restore_afterwards": True}
        try:
            with self.turn():
                self.allow(use, safe)
                res = json.loads(call(self.url + ("/sdapi/v1/img2img" if body.get("init_images") else "/sdapi/v1/txt2img"), body))
        except urllib.error.HTTPError:
            self.picked = None  # perhaps a file was renamed; look again next time
            raise
        return base64.b64decode(res["images"][0].split(",", 1)[-1])


class Comfy(Engine):
    name = "ComfyUI"

    def __init__(self, url, names=""):
        super().__init__()
        self.url, self.prefer, self.names = url, "", [n for n in (names or "").split("|") if n]  # model|encoder|vae, from the launcher

    def busy(self):
        q = json.loads(call(self.url + "/queue", timeout=20))
        return bool(q["queue_running"] or q["queue_pending"])

    def files(self, node, field):
        return json.loads(call(f"{self.url}/object_info/{node}", timeout=20))[node]["input"]["required"][field][0]

    def models(self):
        return sorted({name_of(f) for f in self.files("UNETLoader", "unet_name") + self.files("CheckpointLoaderSimple", "ckpt_name")})

    def pick(self):
        """(all-in-one checkpoint,) or Anima's (model, encoder, VAE)."""
        def first(node, field, pattern):
            files = self.files(node, field)
            return (node == "UNETLoader" and mine) or next((f for f in files if name_of(f) in self.names), None) or next((f for f in files if re.search(pattern, f.lower())), None)
        full = self.files("CheckpointLoaderSimple", "ckpt_name")
        mine = chosen(self.prefer, self.files("UNETLoader", "unet_name"))
        if not mine and (f := chosen(self.prefer, full)):
            return (f,)
        found = first("UNETLoader", "unet_name", "anima"), first("CLIPLoader", "clip_name", "qwen_?3_0?6b|anima"), first("VAELoader", "vae_name", "qwen_image_vae|anima|wan_2.1")
        if not found[0] and full:
            return (min(full, key=lambda f: bool(ADULT_MODEL.search(f))),)
        if not found[0]:
            raise NotReady("ComfyUI has no checkpoint for this. Anima works best, then Illustrious")
        if not all(found):
            raise NotReady("Anima's text encoder or VAE is missing in ComfyUI")
        return found

    def loras(self):
        return {os.path.splitext(re.split(r"[\\/]", n)[-1])[0] for n in self.files("LoraLoaderModelOnly", "lora_name")}

    def upload(self, png):
        """Hands ComfyUI a picture to start from. Always the same name, so its input folder doesn't fill up."""
        edge = uuid.uuid4().hex
        body = b"".join(f'--{edge}\r\nContent-Disposition: form-data; name="{name}"{extra}\r\n\r\n'.encode() + data + b"\r\n" for name, extra, data in (
            ("image", '; filename="storybrush-guide.png"\r\nContent-Type: image/png', png), ("overwrite", "", b"true"))) + f"--{edge}--\r\n".encode()
        req = urllib.request.Request(self.url + "/upload/image", body, {"Content-Type": f"multipart/form-data; boundary={edge}"})
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())["name"]

    def draw(self, p):
        with self.turn():
            return self.make(p)

    def checkpoint(self, use):
        return use[0]

    def make(self, p):
        picked = self.pick()
        self.allow(picked, p.get("safe"))
        if len(picked) == 1:
            p = for_tags(p)
            wf = {"1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": picked[0]}}}
            model, clip, vae = ["1", 0], ["1", 1], ["1", 2]
        else:
            wf = {"1": {"class_type": "UNETLoader", "inputs": {"unet_name": picked[0], "weight_dtype": "default"}},
                  "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": picked[1], "type": "stable_diffusion"}},
                  "3": {"class_type": "VAELoader", "inputs": {"vae_name": picked[2]}}}
            model, clip, vae = ["1", 0], ["2", 0], ["3", 0]
        files = self.files("LoraLoaderModelOnly", "lora_name") if "<lora:" in p["prompt"] else []
        for i, (name, w) in enumerate(re.findall(r"<lora:([^:>]+):([\d.]+)>", p["prompt"])):
            file = next((f for f in files if os.path.splitext(name_of(f))[0] == name), None)
            if file and len(picked) == 1:
                wf[f"l{i}"] = {"class_type": "LoraLoader", "inputs": {"model": model, "clip": clip, "lora_name": file, "strength_model": float(w), "strength_clip": float(w)}}
                model, clip = [f"l{i}", 0], [f"l{i}", 1]
            elif file:
                wf[f"l{i}"] = {"class_type": "LoraLoaderModelOnly", "inputs": {"model": model, "lora_name": file, "strength_model": float(w)}}
                model = [f"l{i}", 0]
        seed, start, denoise = p.get("seed", -1), {"class_type": "EmptyLatentImage", "inputs": {"width": p["width"], "height": p["height"], "batch_size": 1}}, 1
        if p.get("init_images"):  # paints over a rough drawing
            wf["10"] = {"class_type": "LoadImage", "inputs": {"image": self.upload(base64.b64decode(p["init_images"][0]))}}
            start, denoise = {"class_type": "VAEEncode", "inputs": {"pixels": ["10", 0], "vae": vae}}, p["denoising_strength"]
        wf.update({
            "4": {"class_type": "CLIPTextEncode", "inputs": {"clip": clip, "text": re.sub(r"<lora:[^>]*>", "", p["prompt"]).strip()}},
            "5": {"class_type": "CLIPTextEncode", "inputs": {"clip": clip, "text": p["negative_prompt"]}},
            "6": start,
            "7": {"class_type": "KSampler", "inputs": {
                "model": model, "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["6", 0], "denoise": denoise, "steps": p["steps"], "cfg": p["cfg_scale"],
                "seed": seed if seed >= 0 else uuid.uuid4().int >> 80, "sampler_name": COMFY_SAMPLERS.get(p["sampler_name"], "euler"), "scheduler": p.get("scheduler", "beta")}},
            "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": vae}},
            "9": {"class_type": "PreviewImage", "inputs": {"images": ["8", 0]}}})
        pid = json.loads(call(self.url + "/prompt", {"prompt": wf}))["prompt_id"]
        for _ in range(1200):
            job = json.loads(call(f"{self.url}/history/{pid}", timeout=20)).get(pid)
            if job and job["outputs"].get("9"):
                return call(self.url + "/view?" + urllib.parse.urlencode(job["outputs"]["9"]["images"][0]))
            if job and job.get("status", {}).get("status_str") == "error":
                raise RuntimeError(next((m[1].get("exception_message") for m in job["status"]["messages"] if m[0] == "execution_error"), "ComfyUI failed"))
            time.sleep(.5)
        raise TimeoutError("ComfyUI took too long")
