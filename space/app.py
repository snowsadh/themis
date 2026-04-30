import gradio as gr
import spaces
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = "snowsadh/themis-judge-3b"
REVISION = "76dcb54684386249494d3c81fdb9183d721ca90d"
OUTPUT_TOKENS = 512
INPUT_LIMIT = 2048 - OUTPUT_TOKENS

tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=REVISION)
model = AutoModelForCausalLM.from_pretrained(
    MODEL, revision=REVISION, dtype=torch.bfloat16
).eval().to("cuda")


def check(prompt: str) -> dict:
    return {"model": MODEL, "tokens": len(tokenizer.encode(prompt)), "limit": INPUT_LIMIT}


@spaces.GPU(duration=60)
def generate(input_ids):
    with torch.inference_mode():
        tokens = input_ids.to("cuda")
        result = model.generate(
            tokens, attention_mask=torch.ones_like(tokens), max_new_tokens=OUTPUT_TOKENS,
            do_sample=False, eos_token_id=model.config.eos_token_id,
            pad_token_id=model.config.pad_token_id,
        )
        return tokenizer.decode(result[0, tokens.shape[1]:], skip_special_tokens=True)


def judge(prompt: str) -> dict:
    tokens = tokenizer(prompt, return_tensors="pt").input_ids
    result = {"model": MODEL, "tokens": tokens.shape[1], "limit": INPUT_LIMIT}
    if result["tokens"] <= INPUT_LIMIT:
        result["text"] = generate(tokens)
    return result


with gr.Blocks() as app:
    gr.api(check, api_name="check")
    gr.api(judge, api_name="judge")

app.launch()
