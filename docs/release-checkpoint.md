# Release and recovery checkpoint

All 13 transactions in the approved X Layer mainnet plan succeeded and were checked against both official RPCs. Actual gas was 0.000078706863935343 OKB. The deployment and both protected payouts are final. Do not broadcast the plan again. The vault and FDO-DEMO have Sourcify exact matches. The evidence archive records addresses, transaction hashes, Cerebr circuit 1 outputs, zero remaining liability and the six mainnet authorization checks.

- [Production application](https://fundora-one-iota.vercel.app)
- [Evidence archive](../evidence/mainnet.json)
- [Test evidence](test-evidence.md)
- [Submission answers](submission.md)
- [Official submission form](https://forms.gle/EoDNbxQ65dev1wFd9)

Production mainnet functionality and the public browser suite were verified before recording. Final media uses the eight captured production scenes and signed-off narration text in [the storyboard](../video/mainnet-storyboard.json). Existing capture assets and encoded scenes are in the ignored local directory `artifacts/mainnet-video`. The production motion walkthrough is `artifacts/mainnet-motion/Fundora-mainnet-motion.webm` (81.32 seconds).

The 1080p master is `artifacts/mainnet-video/fundora-demo.mp4` (151 seconds, 5,282,985 bytes). The Windows Downloads copy is `C:\Users\ADMIN\Downloads\Fundora-mainnet-demo.mp4`. Both have SHA-256 `aa7002b4fefb8fe96b2ef7b5e47bfe9a62f000dafca8fe6343e3f8ca21af46f1`. The submission video is published with captions at [Fundora demo](https://fundora-one-iota.vercel.app/demo#watch).

If interrupted during media publication, preserve the raw footage, scene MP4s, narration WAVs and voice cache. Once all eight WAVs exist, resume caption assembly with `FUNDORA_RESUME_NARRATION=1` using the offline model and paths in [the narration notes](narration.md). Then render with `node video/render.mjs --mix-only`, using `FUNDORA_VIDEO_DIR=artifacts/mainnet-video` and `FUNDORA_STORYBOARD=video/mainnet-storyboard.json`. Publish the verified web encode, thumbnail and WebVTT alongside the release, and confirm public playback at `/demo#watch`. The official form requires manual submission.
