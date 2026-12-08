#!/usr/bin/env python3
"""
Yovia-1 Fine-Tuning Script (QLoRA via Unsloth or Hugging Face PEFT/TRL)
Runs on Google Colab (free T4 16GB), Kaggle, or any NVIDIA CUDA GPU server.
Produces a merged standalone Yovia-1 model directory ready for self-hosted serving.
"""

import argparse
import json
import os
from pathlib import Path


def load_jsonl(path: str) -> list[dict]:
    rows = []
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if s:
                rows.append(json.loads(s))
    return rows


def train_with_unsloth(args) -> None:
    from datasets import Dataset
    from unsloth import FastLanguageModel
    from trl import SFTConfig, SFTTrainer

    print(f"[Yovia-1] Loading base model with Unsloth: {args.base_model}")
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=args.base_model,
        max_seq_length=args.max_seq_length,
        dtype=None,
        load_in_4bit=True,
    )

    model = FastLanguageModel.get_peft_model(
        model,
        r=args.lora_r,
        target_modules=[
            "q_proj", "k_proj", "v_proj", "o_proj",
            "gate_proj", "up_proj", "down_proj",
        ],
        lora_alpha=args.lora_alpha,
        lora_dropout=0.0,
        bias="none",
        use_gradient_checkpointing="unsloth",
        random_state=42,
    )

    def format_row(example):
        text = tokenizer.apply_chat_template(
            example["messages"],
            tokenize=False,
            add_generation_prompt=False,
        )
        return {"text": text}

    train_data = Dataset.from_list(load_jsonl(args.dataset)).map(format_row)
    eval_data = None
    if args.eval_dataset and os.path.exists(args.eval_dataset):
        rows = load_jsonl(args.eval_dataset)
        if rows:
            eval_data = Dataset.from_list(rows).map(format_row)

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    sft_args = SFTConfig(
        output_dir=str(out_dir / "checkpoints"),
        per_device_train_batch_size=args.batch_size,
        gradient_accumulation_steps=args.grad_accum,
        warmup_steps=5,
        num_train_epochs=args.epochs,
        learning_rate=args.lr,
        fp16=not FastLanguageModel.is_bfloat16_supported() if hasattr(FastLanguageModel, "is_bfloat16_supported") else True,
        logging_steps=5,
        optim="adamw_8bit",
        weight_decay=0.01,
        lr_scheduler_type="cosine",
        seed=42,
        dataset_text_field="text",
        max_seq_length=args.max_seq_length,
        report_to="none",
    )

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=train_data,
        eval_dataset=eval_data,
        args=sft_args,
    )

    print(f"[Yovia-1] Starting training on {len(train_data)} examples for {args.epochs} epochs...")
    trainer.train()

    lora_dir = out_dir / "yovia-1-lora"
    merged_dir = out_dir / "yovia-1-merged"
    model.save_pretrained(str(lora_dir))
    tokenizer.save_pretrained(str(lora_dir))

    print(f"[Yovia-1] Merging LoRA weights into standalone model -> {merged_dir}")
    model.save_pretrained_merged(str(merged_dir), tokenizer, save_method="merged_16bit")

    if args.export_gguf:
        gguf_dir = out_dir / "yovia-1-gguf"
        print(f"[Yovia-1] Exporting Q4_K_M GGUF -> {gguf_dir}")
        model.save_pretrained_gguf(str(gguf_dir), tokenizer, quantization_method="q4_k_m")

    if args.push_to_hub:
        token = os.environ.get("HF_TOKEN") or args.hf_token
        if not token:
            raise ValueError("--push-to-hub requires HF_TOKEN env var or --hf-token")
        print(f"[Yovia-1] Pushing merged model to Hugging Face Hub: {args.push_to_hub}")
        model.push_to_hub_merged(args.push_to_hub, tokenizer, save_method="merged_16bit", token=token, private=args.private_hub)

    run_sanity_check(model, tokenizer, unsloth_mode=True)


def train_with_peft_fallback(args) -> None:
    import torch
    from datasets import Dataset
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
    from trl import SFTConfig, SFTTrainer

    print(f"[Yovia-1] Loading base model with Transformers/PEFT: {args.base_model}")
    bnb_cfg = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_compute_dtype=torch.float16,
        bnb_4bit_use_double_quant=True,
    )
    tokenizer = AutoTokenizer.from_pretrained(args.base_model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    model = AutoModelForCausalLM.from_pretrained(
        args.base_model,
        quantization_config=bnb_cfg,
        device_map="auto",
    )
    model = prepare_model_for_kbit_training(model)
    lora_cfg = LoraConfig(
        r=args.lora_r,
        lora_alpha=args.lora_alpha,
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
    )
    model = get_peft_model(model, lora_cfg)

    def format_row(example):
        return {
            "text": tokenizer.apply_chat_template(
                example["messages"], tokenize=False, add_generation_prompt=False
            )
        }

    train_data = Dataset.from_list(load_jsonl(args.dataset)).map(format_row)
    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    trainer = SFTTrainer(
        model=model,
        processing_class=tokenizer,
        train_dataset=train_data,
        args=SFTConfig(
            output_dir=str(out_dir / "checkpoints"),
            per_device_train_batch_size=args.batch_size,
            gradient_accumulation_steps=args.grad_accum,
            num_train_epochs=args.epochs,
            learning_rate=args.lr,
            fp16=True,
            logging_steps=5,
            dataset_text_field="text",
            max_length=args.max_seq_length,
            report_to="none",
        ),
    )
    trainer.train()

    lora_dir = out_dir / "yovia-1-lora"
    model.save_pretrained(str(lora_dir))
    tokenizer.save_pretrained(str(lora_dir))
    print(f"[Yovia-1] Saved LoRA adapter to {lora_dir}")
    run_sanity_check(model, tokenizer, unsloth_mode=False)


def run_sanity_check(model, tokenizer, unsloth_mode: bool) -> None:
    import torch

    if unsloth_mode:
        from unsloth import FastLanguageModel
        FastLanguageModel.for_inference(model)

    prompts = [
        "انت مين ومين عملك؟",
        "اكتب رد سريع ومهذب لعميل بيسأل عن باقات الشركات في يوفيا.",
    ]
    print("\n=== Yovia-1 Post-Training Sanity Check ===")
    for p in prompts:
        msgs = [
            {"role": "system", "content": "أنت Yovia 1 (يوفيا 1)، مساعد ذكاء اصطناعي مصري من تطوير يوسف شنوده في شركة Yovia AI."},
            {"role": "user", "content": p},
        ]
        input_ids = tokenizer.apply_chat_template(
            msgs, tokenize=True, add_generation_prompt=True, return_tensors="pt"
        ).to(model.device)
        with torch.no_grad():
            out = model.generate(input_ids=input_ids, max_new_tokens=160, temperature=0.3, do_sample=True)
        reply = tokenizer.decode(out[0][input_ids.shape[-1]:], skip_special_tokens=True)
        print(f"User : {p}\nYovia: {reply.strip()}\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Train Yovia-1 standalone model")
    parser.add_argument("--base-model", default="Qwen/Qwen2.5-3B-Instruct", help="Base open-weight model (e.g. Qwen/Qwen2.5-3B-Instruct or Qwen/Qwen2.5-7B-Instruct)")
    parser.add_argument("--dataset", default="training/yovia_dataset.jsonl", help="Training JSONL path")
    parser.add_argument("--eval-dataset", default="training/yovia_dataset_eval.jsonl", help="Eval JSONL path")
    parser.add_argument("--output-dir", default="training/artifacts", help="Output directory")
    parser.add_argument("--epochs", type=int, default=4)
    parser.add_argument("--batch-size", type=int, default=2)
    parser.add_argument("--grad-accum", type=int, default=4)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--max-seq-length", type=int, default=2048)
    parser.add_argument("--lora-r", type=int, default=16)
    parser.add_argument("--lora-alpha", type=int, default=32)
    parser.add_argument("--export-gguf", action="store_true", help="Also export Q4_K_M GGUF for CPU/Ollama serving")
    parser.add_argument("--push-to-hub", default="", help="Hugging Face repo id (e.g. novaaistudio2026/yovia-1)")
    parser.add_argument("--private-hub", action="store_true", help="Make pushed HF repo private")
    parser.add_argument("--hf-token", default="")
    args = parser.parse_args()

    try:
        import unsloth  # noqa: F401
        train_with_unsloth(args)
    except ImportError:
        print("[Yovia-1] Unsloth not found, using standard Transformers + PEFT + TRL fallback.")
        train_with_peft_fallback(args)


if __name__ == "__main__":
    main()
