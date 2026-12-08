"""
Yovia-1 Self-Hosted Inference Server (OpenAI-compatible /v1/chat/completions)
Runs ONLY the trained local/HuggingFace Yovia-1 weights with zero external API calls.
Deploy on RunPod, Modal, Hugging Face Spaces (Docker), or any GPU VPS.
"""

import json
import os
import secrets
import time
from typing import Optional

import torch
from fastapi import Depends, FastAPI, HTTPException, Header
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL_PATH = os.environ.get("YOVIA_MODEL_PATH", "training/artifacts/yovia-1-merged")
SERVER_SECRET = os.environ.get("YOVIA_SERVER_SECRET", "")
MODEL_ID = os.environ.get("YOVIA_MODEL_ID", "yovia-1")

DEFAULT_SYSTEM = os.environ.get(
    "YOVIA_SYSTEM",
    "أنت Yovia 1 (يوفيا 1)، مساعد ذكاء اصطناعي مصري مستقل من تطوير يوسف شنوده في شركة Yovia AI.",
)

app = FastAPI(title="Yovia-1 Self-Hosted Inference Server", version="1.0.0")

_tokenizer = None
_model = None


def load_model():
    global _tokenizer, _model
    if _model is not None:
        return _tokenizer, _model
    hf_token = os.environ.get("HF_TOKEN") or None
    _tokenizer = AutoTokenizer.from_pretrained(MODEL_PATH, token=hf_token)
    if _tokenizer.pad_token is None:
        _tokenizer.pad_token = _tokenizer.eos_token
    dtype = torch.bfloat16 if torch.cuda.is_available() and torch.cuda.is_bf16_supported() else (
        torch.float16 if torch.cuda.is_available() else torch.float32
    )
    _model = AutoModelForCausalLM.from_pretrained(
        MODEL_PATH,
        token=hf_token,
        torch_dtype=dtype,
        device_map="auto" if torch.cuda.is_available() else None,
    )
    _model.eval()
    return _tokenizer, _model


def verify_secret(authorization: Optional[str] = Header(default=None)):
    if not SERVER_SECRET:
        return
    token = ""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if not token or not secrets.compare_digest(token, SERVER_SECRET):
        raise HTTPException(status_code=401, detail="Unauthorized")


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatCompletionRequest(BaseModel):
    model: Optional[str] = MODEL_ID
    messages: list[ChatMessage]
    temperature: float = Field(default=0.6, ge=0.0, le=2.0)
    max_tokens: int = Field(default=1024, ge=16, le=4096)
    stream: bool = False


@app.on_event("startup")
def startup_event():
    if os.environ.get("YOVIA_LAZY_LOAD", "0") != "1":
        load_model()


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL_ID, "loaded": _model is not None, "cuda": torch.cuda.is_available()}


@app.get("/v1/models")
def list_models(_: None = Depends(verify_secret)):
    return {
        "object": "list",
        "data": [{"id": MODEL_ID, "object": "model", "owned_by": "yovia-ai"}],
    }


@app.post("/v1/chat/completions")
def chat_completions(req: ChatCompletionRequest, _: None = Depends(verify_secret)):
    tokenizer, model = load_model()
    msgs = [{"role": m.role, "content": m.content} for m in req.messages]
    if not any(m["role"] == "system" for m in msgs):
        msgs.insert(0, {"role": "system", "content": DEFAULT_SYSTEM})

    input_ids = tokenizer.apply_chat_template(
        msgs, tokenize=True, add_generation_prompt=True, return_tensors="pt"
    )
    if torch.cuda.is_available():
        input_ids = input_ids.to(model.device)

    do_sample = req.temperature > 0.05
    with torch.no_grad():
        output_ids = model.generate(
            input_ids=input_ids,
            max_new_tokens=req.max_tokens,
            temperature=max(req.temperature, 0.01) if do_sample else 1.0,
            do_sample=do_sample,
            pad_token_id=tokenizer.pad_token_id,
        )

    gen_ids = output_ids[0][input_ids.shape[-1]:]
    reply = tokenizer.decode(gen_ids, skip_special_tokens=True).strip()
    cid = f"chatcmpl-yovia-{int(time.time())}"
    created = int(time.time())

    if req.stream:
        def event_stream():
            chunk = {
                "id": cid,
                "object": "chat.completion.chunk",
                "created": created,
                "model": MODEL_ID,
                "choices": [{"index": 0, "delta": {"role": "assistant", "content": reply}, "finish_reason": None}],
            }
            yield f"data: {json.dumps(chunk, ensure_ascii=False)}\n\n"
            done_chunk = {
                "id": cid,
                "object": "chat.completion.chunk",
                "created": created,
                "model": MODEL_ID,
                "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}],
            }
            yield f"data: {json.dumps(done_chunk, ensure_ascii=False)}\n\n"
            yield "data: [DONE]\n\n"

        return StreamingResponse(event_stream(), media_type="text/event-stream")

    return {
        "id": cid,
        "object": "chat.completion",
        "created": created,
        "model": MODEL_ID,
        "choices": [
            {
                "index": 0,
                "message": {"role": "assistant", "content": reply},
                "finish_reason": "stop",
            }
        ],
        "usage": {
            "prompt_tokens": int(input_ids.shape[-1]),
            "completion_tokens": int(gen_ids.shape[-1]),
            "total_tokens": int(input_ids.shape[-1] + gen_ids.shape[-1]),
        },
    }
