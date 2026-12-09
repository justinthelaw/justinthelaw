# Compound profile QA

## Purpose

Answer every supported clause without guessing missing facts. The deployed
browser release is ONNX-only; train a candidate from the pinned Teapot
checkpoint rather than pretending to resume the released adapter.

## Work and acceptance

| Stage | Check |
| --- | --- |
| Public facts | Reconcile the current résumé and cover letter; keep contact details and raw documents out of code, weights, and test artifacts. |
| Synthetic QA | Train on ordered fact pairs and single-fact replay. Freeze different fact pairings and independently written prompts for final evaluation. |
| CPU LoRA | Pilot selective last-layer attention adapters on the cloud VM. Measure time and memory before increasing steps; save resumable checkpoints. |
| Context | Exercise 512, 768, 1024 and longer inputs; preserve the entire question and measure the effective tokenizer/model cap, not just configuration. |
| Release candidate | Compare to the deployed int8 model, checking every answer clause, refusals, unsupported claims, timing and browser compatibility. |

Keep one PR branch. Do not replace the model pin or publish to Hugging Face
until the browser candidate passes review and the owner approves publication.
