"""Act like a ComfyUI client: list models, queue the default workflow, wait on websocket + poll history, fetch image."""
import asyncio, json, sys, urllib.request, uuid
import websockets

B = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8188"
get = lambda p: json.loads(urllib.request.urlopen(B + p, timeout=30).read())

models = get("/object_info/CheckpointLoaderSimple")["CheckpointLoaderSimple"]["input"]["required"]["ckpt_name"][0]
assert models, "no models listed"
print("models:", models[:5])

wf = {  # ComfyUI default txt2img workflow, API format
    "3": {"class_type": "KSampler", "inputs": {"seed": 42, "steps": 8, "cfg": 5, "sampler_name": "euler_ancestral",
          "scheduler": "normal", "denoise": 1, "model": ["4", 0], "positive": ["6", 0], "negative": ["7", 0], "latent_image": ["5", 0]}},
    "4": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": sys.argv[2] if len(sys.argv) > 2 else models[0]}},
    "5": {"class_type": "EmptyLatentImage", "inputs": {"width": 512, "height": 512, "batch_size": 1}},
    "6": {"class_type": "CLIPTextEncode", "inputs": {"text": "a red apple on a wooden table", "clip": ["4", 1]}},
    "7": {"class_type": "CLIPTextEncode", "inputs": {"text": "blurry", "clip": ["4", 1]}},
    "8": {"class_type": "VAEDecode", "inputs": {"samples": ["3", 0], "vae": ["4", 2]}},
    "9": {"class_type": "SaveImage", "inputs": {"filename_prefix": "x", "images": ["8", 0]}},
}


async def main():
    cid = uuid.uuid4().hex
    async with websockets.connect(B.replace("http", "ws") + f"/ws?clientId={cid}") as ws:
        req = urllib.request.Request(B + "/prompt", json.dumps({"prompt": wf, "client_id": cid}).encode(),
                                     {"Content-Type": "application/json"})
        pid = json.loads(urllib.request.urlopen(req).read())["prompt_id"]
        while True:
            m = json.loads(await asyncio.wait_for(ws.recv(), 600))
            if m["type"] == "executing" and m["data"]["node"] is None and m["data"]["prompt_id"] == pid:
                break
    h = get(f"/history/{pid}")[pid]
    assert h["status"]["completed"], h["status"]
    img = h["outputs"]["9"]["images"][0]
    png = urllib.request.urlopen(f"{B}/view?filename={img['filename']}&type=output&subfolder=").read()
    assert png[:8] == b"\x89PNG\r\n\x1a\n", "not a png"
    print("OK", img["filename"], len(png), "bytes")


asyncio.run(main())
