"""Check the scene path: post a scene, wait for its image, and confirm websites are refused."""
import json, sys, time, urllib.error, urllib.request

B = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8188"


def post(body, origin=None):
    h = {"Content-Type": "text/plain", "User-Agent": "Electron/"}  # what the game sends
    if origin:
        h["Origin"] = origin
    try:
        with urllib.request.urlopen(urllib.request.Request(B + "/scene", json.dumps(body).encode(), h)) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


assert post({"text": "x"}, "https://evil.example")[0] == 403, "website origin not refused"
assert post({"text": "  "}, "null")[0] == 400, "empty text not refused"
code, sc = post({"text": "a knight and a fox share a campfire under the stars"}, "null")
assert code == 200, sc
for _ in range(600):
    cur = next(s for s in json.loads(urllib.request.urlopen(B + "/scenes").read()) if s["id"] == sc["id"])
    if cur["status"] != "pending":
        break
    time.sleep(1)
assert cur["status"] == "done", cur
png = urllib.request.urlopen(f"{B}/view?filename={cur['file']}").read()
assert png[:8] == b"\x89PNG\r\n\x1a\n", "not a png"
assert "Scene Images" in urllib.request.urlopen(B + "/gallery").read().decode()
print("OK", cur["file"], len(png), "bytes")
