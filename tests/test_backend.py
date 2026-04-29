import json
import os
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import app
from backend.judge import parse_evaluation, JudgeUnavailable, providers, completion, counsel_history

CASE = {"title": "Practice case", "facts": "A blanket surveillance measure is challenged.", "issues": ["Is it proportionate?"], "precedents": ["Puttaswamy"]}
RESULT = {"delta_scores": {"legal_application": 2, "issue_relevance": 3, "argument_flow": 1, "bench_handling": None}, "judge_response": "Counsel, address necessity.", "speaker_switch": False, "judge_notes": "Apply the test to the facts."}
PAYLOAD = {"role": "Petitioner", "text": "The measure is disproportionate.", "selectedCase": CASE}

class BackendTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.environment = patch.dict(os.environ, {"THEMIS_BASE_URL": "http://127.0.0.1:9999/v1", "THEMIS_MODEL": "themis-adapter", "OPENAI_API_KEY": "test-secret"}, clear=True)
        self.environment.start()
        self.addCleanup(self.environment.stop)

    def test_primary_uses_training_schema(self):
        with patch('backend.judge.completion', return_value=json.dumps(RESULT)) as call:
            response = self.client.post('/argue', json=PAYLOAD)
        self.assertEqual(response.status_code, 200)
        body = response.json()['response']
        self.assertEqual(body['provider'], 'Fine-tuned judge')
        self.assertFalse(body['fallback_used'])
        self.assertIsNone(body['delta_scores']['bench_handling'])
        self.assertEqual(call.call_args.args[1], (
            "### Case Summary:\nA blanket surveillance measure is challenged.\n\n"
            "### Legal Issue:\nIs it proportionate?\n\n### Relevant Laws:\nPuttaswamy\n\n"
            "### Side:\nPETITIONER\n\n### Opposing Counsel Argument:\nNone\n\n"
            "### Previous Judge Response:\nNone\n\n### CurrentArgument:\nThe measure is disproportionate.\n\n"
            "### Judge Response:\n"
        ))

    def test_space_judge_uses_the_hearing_prompt_and_its_own_context_check(self):
        from backend.judge_runtime import SPACE_JUDGE
        settings = {"THEMIS_SPACE_URL": "https://example.hf.space", "THEMIS_MODEL": "owner/judge"}
        metadata = {"model": "owner/judge", "tokens": 100, "limit": 1536}
        with patch.dict(os.environ, settings), patch("backend.judge_runtime.Client") as client:
            job = client.return_value.submit.return_value
            job.result.return_value = metadata
            ready = self.client.post("/judge/check", json=CASE)
            self.assertEqual(ready.json(), {"model": "owner/judge", "context_checked": True})
            self.assertEqual(client.return_value.submit.call_args.kwargs["api_name"], "/check")
            job.result.return_value = {**metadata, "text": json.dumps(RESULT)}
            ruling = self.client.post("/argue", json=PAYLOAD).json()["response"]
            self.assertEqual(ruling["provider"], SPACE_JUDGE)
            self.assertFalse(ruling["speaker_switch"])
            self.assertFalse(ruling["fallback_used"])
            prompt, = client.return_value.submit.call_args.args
            self.assertTrue(prompt.endswith("### Judge Response:\n"))
            self.assertEqual(client.return_value.submit.call_args.kwargs["api_name"], "/judge")
            job.result.return_value = {**metadata, "tokens": 1537}
            oversized = self.client.post("/argue", json=PAYLOAD)
            self.assertEqual(oversized.status_code, 422)
            job.result.return_value = {**metadata, "model": "other"}
            self.assertEqual(self.client.post("/judge/check", json=CASE).status_code, 503)

    def test_followup_and_history(self):
        result = {**RESULT, 'delta_scores': {**RESULT['delta_scores'], 'bench_handling': 3}}
        history = [{'role': 'Judge', 'argument': 'Why?', 'speaker': 'petitioner', 'interrupt': True}]
        with patch('backend.judge.completion', return_value=json.dumps(result)) as call:
            response = self.client.post('/argue', json={**PAYLOAD, 'history': history})
        self.assertEqual(response.json()['response']['delta_scores']['bench_handling'], 3)
        self.assertIn('### Previous Judge Response:\nWhy?\n', call.call_args.args[1])

    def test_malformed_primary_falls_back(self):
        with patch('backend.judge.completion', side_effect=['not JSON', json.dumps(RESULT)]) as call:
            body = self.client.post('/argue', json={**PAYLOAD, 'options': {'allow_fallback': True}}).json()['response']
        self.assertEqual(call.call_count, 2)
        self.assertEqual(body['provider'], 'OpenAI fallback')
        self.assertTrue(body['fallback_used'])

    def test_failure_never_scores_or_leaks(self):
        with patch('backend.judge.completion', side_effect=JudgeUnavailable('test-secret')):
            response = self.client.post('/argue', json=PAYLOAD)
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('delta_scores', response.text)
        self.assertNotIn('test-secret', response.text)

    def test_invalid_endpoint_is_recoverable(self):
        with patch("backend.judge.check_context"), self.assertRaises(JudgeUnavailable):
            completion(("Fine-tuned judge", "not-a-url", "themis", "secret"), [])

    def test_disable_fallback(self):
        with patch('backend.judge.completion', side_effect=JudgeUnavailable('offline')) as call:
            response = self.client.post('/argue', json={**PAYLOAD, 'options': {'allow_fallback': False}})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(call.call_count, 1)

    def test_override_is_request_scoped(self):
        with patch('backend.judge.completion', side_effect=['invalid', json.dumps(RESULT)]) as call:
            self.client.post('/argue', json={**PAYLOAD, 'options': {'allow_fallback': True, 'openai_key': 'override', 'openai_model': 'custom-model'}})
        self.assertEqual(call.call_args.args[0][2:], ('custom-model', 'override'))
        self.assertEqual(providers({'allow_fallback': True})[-1][3], 'test-secret')
        self.assertNotIn('test-secret', self.client.get('/health').text)
        self.assertNotIn('override', self.client.get('/health').text)

    def test_opponent_checks_selected_key_and_cues_stay_out_of_argument(self):
        with patch("backend.judge.completion", return_value="OK") as call:
            settings = {"openai_key": "personal-key"}
            for choice, expected in (("openai", "test-secret"), ("personal", "personal-key")):
                resp = self.client.post("/counsel/check", json={"provider": choice, "options": settings})
                self.assertEqual(resp.status_code, 200)
                self.assertEqual(call.call_args.args[0][3], expected)
                self.assertNotIn(expected, resp.text)
            self.assertEqual(self.client.post("/counsel/check", json={"provider": "personal"}).status_code, 503)
            self.assertEqual(call.call_count, 2)
        with patch("backend.judge.completion", return_value="[firm] The restriction is too broad."):
            reply = self.client.post("/counsel", json={"role": "Petitioner", "selectedCase": CASE, "provider": "openai"})
        self.assertEqual(reply.json()["text"], "The restriction is too broad.")
        self.assertEqual(reply.json()["delivery"], "firm")

    def test_validation(self):
        for text in ['', '   ', 'x' * 6001]:
            self.assertEqual(self.client.post('/argue', json={**PAYLOAD, 'text': text}).status_code, 422)
        response = self.client.post('/argue', json={**PAYLOAD, 'role': 'Invalid', 'options': {'openai_key': 'secret-sentinel'}})
        self.assertEqual(response.status_code, 422)
        self.assertNotIn('secret-sentinel', response.text)
        for value in [4, -4, 2.5, True, '2']:
            with self.assertRaises(ValueError):
                parse_evaluation(json.dumps({**RESULT, 'delta_scores': {**RESULT['delta_scores'], 'legal_application': value}}))

    def test_counsel_and_websocket(self):
        with patch('backend.judge.completion', return_value='The respondent submits that safeguards address the issue.'):
            response = self.client.post('/counsel', json={'role': 'Respondent', 'selectedCase': CASE, 'provider': 'openai'})
        self.assertEqual(response.status_code, 200)
        self.assertIn('respondent', response.json()['text'])
        with self.client.websocket_connect('/ws') as ws:
            ws.send_text('invalid')
            self.assertIn('error', ws.receive_json())
            with patch('backend.judge.completion', return_value=json.dumps(RESULT)):
                ws.send_json(PAYLOAD)
                self.assertIn('delta_scores', ws.receive_json())

    def test_openai_counsel_selection_keeps_fine_tuned_judge(self):
        with patch.dict(os.environ, {"COUNSEL_BASE_URL": "http://127.0.0.1:9998/v1", "COUNSEL_MODEL": "local-counsel"}):
            with patch('backend.judge.completion', side_effect=['Opposing submission.', json.dumps(RESULT)]) as call:
                options = {"allow_fallback": False}
                counsel = self.client.post('/counsel', json={'role': 'Respondent', 'selectedCase': CASE, 'options': options, 'provider': 'openai'})
                judge = self.client.post('/argue', json={**PAYLOAD, 'options': options})
        self.assertEqual(counsel.json()['provider'], 'OpenAI')
        self.assertEqual(judge.json()['response']['provider'], 'Fine-tuned judge')
        self.assertEqual(call.call_args_list[0].args[0][2], 'gpt-4o-mini')
        self.assertEqual(call.call_args_list[1].args[0][2], 'themis-adapter')

    def test_counsel_history_keeps_complete_recent_turns(self):
        turns = [{"role": "Petitioner", "argument": "a" * 6000}, {"role": "Judge", "argument": "Question?"}, {"role": "Respondent", "argument": "b" * 6000}]
        self.assertEqual(counsel_history(turns), turns[1:])
        self.assertEqual(counsel_history(turns, budget=12009), turns)

    def test_health_distinguishes_primary_from_fallback(self):
        with patch.dict(os.environ, {"THEMIS_BASE_URL": "", "THEMIS_MODEL": ""}):
            status = self.client.get('/health').json()
        self.assertFalse(status['judge_configured'])
        self.assertFalse(status['primary_judge_configured'])
        self.assertTrue(status['openai_configured'])


class JudgeReadinessTests(unittest.TestCase):
    def test_oversized_prompt_is_rejected_before_inference(self):
        import httpx
        from unittest.mock import patch
        from backend.judge_runtime import check_context, ContextLimitError

        result = httpx.Response(200, json={"count": 1537}, request=httpx.Request("POST", "http://fixture/tokenize"))
        with patch("backend.judge_runtime.httpx.post", return_value=result):
            with self.assertRaisesRegex(ContextLimitError, "1536 input tokens"):
                check_context(("Fine-tuned judge", "http://fixture/v1/completions", "themis", ""), "long prompt")

if __name__ == '__main__':
    unittest.main()
