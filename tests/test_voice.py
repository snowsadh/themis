import os
import unittest
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from backend.main import app


class VoiceTests(unittest.TestCase):
    def test_fish_audio_routes_send_supported_formats_and_server_settings(self):
        client = TestClient(app)
        mp3 = b"fixture audio"
        request = httpx.Request("POST", "https://api.fish.audio")
        responses = [
            httpx.Response(200, request=request, json={"text": "  Narrower safeguards exist. "}),
            httpx.Response(200, request=request, content=mp3, headers={"content-type": "audio/mpeg"}),
        ]
        with patch.dict(os.environ, {"FISH_API_KEY": "fixture-key", "FISH_JUDGE_VOICE_ID": "voice-for-bench"}):
            self.assertTrue(client.get("/health").json()["fish_audio_configured"])
            with patch("backend.voice.httpx.AsyncClient.post", side_effect=responses) as post:
                draft = client.post("/voice/transcribe", content=b"recording", headers={"content-type": "audio/webm; codecs=opus"})
                speech = client.post("/voice/speak", json={"text": "Counsel, explain your position."})
        self.assertEqual(draft.json(), {"text": "Narrower safeguards exist."})
        self.assertEqual(speech.content, mp3)
        self.assertEqual(speech.headers["content-type"], "audio/mpeg")
        asr, tts = post.call_args_list
        self.assertTrue(asr.args[0].endswith("/v1/asr"))
        self.assertEqual(asr.kwargs["headers"]["model"], "transcribe-2-pro")
        self.assertEqual(asr.kwargs["files"]["audio"], ("argument.webm", b"recording", "audio/webm"))
        self.assertTrue(tts.args[0].endswith("/v1/tts"))
        self.assertEqual(tts.kwargs["json"]["reference_id"], "voice-for-bench")
        self.assertEqual(client.post("/voice/transcribe", content=b"", headers={"content-type": "audio/webm"}).status_code, 422)
        self.assertEqual(client.post("/voice/transcribe", content=b"unsupported", headers={"content-type": "text/plain"}).status_code, 415)

    def test_solo_hearing_voice_pairs(self):
        client = TestClient(app)
        request = httpx.Request("POST", "https://api.fish.audio")
        response = httpx.Response(200, request=request, content=b"clip", headers={"content-type": "audio/mpeg"})
        with patch.dict(os.environ, {"FISH_API_KEY": "fixture-key"}), patch(
            "backend.voice.httpx.AsyncClient.post", return_value=response
        ) as post:
            for character, speaker, voice in [
                ("phoenix", "counsel", "536d3a5e000945adb7038665781a4aca"),
                ("phoenix", "judge", "47e0fe010fc1468fa2b389a3dc1db037"),
                ("maya", "counsel", "933563129e564b19a115bedd57b7406a"),
                ("maya", "judge", "48c00551da8d482289de1579ea739096"),
            ]:
                with self.subTest(character=character, speaker=speaker):
                    res = client.post("/voice/speak", json={"character": character, "speaker": speaker, "text": "Counsel."})
                    self.assertEqual(res.status_code, 200)
                    self.assertEqual(post.call_args.kwargs["json"]["reference_id"], voice)
