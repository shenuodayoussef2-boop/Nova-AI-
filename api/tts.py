import json, os, hashlib
from http.server import BaseHTTPRequestHandler

# يوفيا — صوت المكالمة: edge-tts (مجاني) بيرجّع mp3
# POST /api/tts  {"text": "...", "voice": "shakir" | "salma"}
VOICES = {
    "shakir": "ar-EG-ShakirNeural",
    "salma": "ar-EG-SalmaNeural",
}
MAX_CHARS = 600
_CACHE = {}

def _synthesize(text, voice):
    import asyncio
    import edge_tts

    async def run():
        com = edge_tts.Communicate(text, voice)
        buf = bytearray()
        async for chunk in com.stream():
            if chunk.get("type") == "audio":
                buf.extend(chunk["data"])
        return bytes(buf)

    return asyncio.run(run())

class handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        body = json.dumps({"ok": True, "voices": list(VOICES.keys()), "max_chars": MAX_CHARS}).encode()
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(min(length, 20000)) if length else b"{}"
            data = json.loads(raw.decode("utf-8", "replace") or "{}")
        except Exception:
            data = {}
        text = str(data.get("text") or "").strip()
        voice_key = str(data.get("voice") or "shakir").strip().lower()
        voice = VOICES.get(voice_key, VOICES["shakir"])
        if not text:
            return self._json(400, {"error": "text مطلوب"})
        if len(text) > MAX_CHARS:
            text = text[:MAX_CHARS]
        key = hashlib.sha256((voice + "|" + text).encode()).hexdigest()
        if key in _CACHE:
            return self._audio(_CACHE[key])
        last = ""
        for _ in range(3):
            try:
                mp3 = _synthesize(text, voice)
                if mp3:
                    if len(_CACHE) > 60:
                        _CACHE.clear()
                    _CACHE[key] = mp3
                    return self._audio(mp3)
                last = "empty audio"
            except Exception as e:
                last = str(e)[:200]
        return self._json(502, {"error": "tts_failed", "detail": last})

    def _audio(self, mp3):
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Cache-Control", "public, max-age=86400")
        self.send_header("Content-Length", str(len(mp3)))
        self.end_headers()
        self.wfile.write(mp3)

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
