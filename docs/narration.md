# Fundora demo narration and shot list

The [mainnet storyboard](../video/mainnet-storyboard.json) is the editable narration and timing source for the 2 minute 31 second cut. It opens with “Pay part upfront. Keep the rest protected until delivery.” The animated illustration shows ₦100,000 paid, ₦40,000 released and ₦60,000 protected. The separate 100,000-unit on-chain examples use nonredeemable FDO-DEMO.

| Time | Production footage |
|---|---|
| 0:00 | Hero payment split and approved opening. |
| 0:05 | Documented Port Harcourt and Lagos complaints and licensed editorial photography. |
| 0:24 | Changing the illustrative payment allocation. |
| 0:43 | Merchant form, completed order and verified TapeOut settlement receipt. |
| 1:15 | Cancelled order and verified protected-balance refund. |
| 1:36 | Break Fundora authorization check against the deployed vault and the evidence page. |
| 2:02 | Initial customer market and commercial hypothesis. |
| 2:22 | Positioning and live Fundora URL. |

Voice: one offline Kokoro-82M English voice, `bm_george`, generated through the pinned `kokoro-onnx` runtime. Captions are timed to the individual voice segments. No private data or signing material appears in the recording. The tailoring image and typefaces are credited in the [research notes](research.md). [Kokoro-82M model and license](https://huggingface.co/hexgrad/Kokoro-82M)

Earlier fork recordings and narration stay in `artifacts/video`. The final production capture, mix, and exports use `artifacts/mainnet-video`.

Local resume command for the installed offline model and voice bundle:

```bash
FUNDORA_VIDEO_DIR=artifacts/mainnet-video FUNDORA_STORYBOARD=video/mainnet-storyboard.json \
  FUNDORA_RESUME_NARRATION=1 OPENBLAS_NUM_THREADS=2 OMP_NUM_THREADS=2 \
  /tmp/fundora-neural-voice/bin/python video/narrate.py /tmp/fundora-kokoro.onnx /tmp/fundora-kokoro-voices.bin
```
