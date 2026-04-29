"""Deterministic inference stand-in for browser tests ONLY. Never imported by the app."""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"data":[{"id":"test-fixture"}]}' if self.path == "/v1/models" else b"test fixture")

    def do_POST(self):
        payload = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        if self.path == "/tokenize":
            self.send_response(200)
            self.end_headers()
            self.wfile.write(json.dumps({"count": len(payload["prompt"].split())}).encode())
            return
        raw = self.path.endswith("/completions") and "prompt" in payload
        if raw:
            prompt = payload["prompt"]
            argument = prompt.split("### CurrentArgument:\n", 1)[1].split("\n\n### Judge Response:")[0]
            followup = "FOLLOWUP" in argument
            score = 2 if "### Side:\nPETITIONER" in prompt or "TIE:" in argument else 1
            pending = "### Previous Judge Response:\nNone\n" not in prompt
            content = json.dumps({'delta_scores': {'legal_application': score, 'issue_relevance': score, 'argument_flow': score, 'bench_handling': score if pending else None}, 'judge_response': 'Counsel, explain why the safeguard is insufficient.' if followup else 'The submission applies the issue to the facts. The bench will hear the other side.', 'speaker_switch': not followup, 'judge_notes': 'Test fixture: assessment for deterministic flow verification.'})
        else:
            content = 'The respondent submits that the measure must be considered alongside safeguards. The petitioner has not shown why targeted safeguards would be insufficient. The court should examine necessity on the supplied facts rather than presume every restriction invalid.'
        response = json.dumps({'choices': [{'text': content} if raw else {'message': {'content': content}}]}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(response)

if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', int(os.getenv('THEMIS_FIXTURE_PORT', '8011'))), Handler).serve_forever()
