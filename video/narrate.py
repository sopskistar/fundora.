"""Generate one offline Kokoro voice and timed caption files from the storyboard."""
import json
import os
import re
import sys
import wave
from pathlib import Path

import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro

model, voices = sys.argv[1:3]
options = ort.SessionOptions()
options.intra_op_num_threads = 2
options.inter_op_num_threads = 1
options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
voice = Kokoro.from_session(ort.InferenceSession(model, sess_options=options, providers=["CPUExecutionProvider"]), voices)
output = Path(os.environ.get("FUNDORA_VIDEO_DIR", "artifacts/video"))
output.mkdir(parents=True, exist_ok=True)
storyboard = json.loads(Path(os.environ.get("FUNDORA_STORYBOARD", "video/storyboard.json")).read_text())
captions = []
full = []
rate = 24000

def write_wave(path, audio):
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(rate)
        handle.writeframes((np.clip(audio, -1.0, 1.0) * 32767).astype("<i2").tobytes())

def timestamp(seconds):
    milliseconds = round(seconds * 1000)
    hours, part = divmod(milliseconds, 3600000)
    minutes, part = divmod(part, 60000)
    secs, millis = divmod(part, 1000)
    return f"{hours:02}:{minutes:02}:{secs:02},{millis:03}"

def chunks(line):
    sentences = re.split(r"(?<=[.!?])\s+", line)
    result = []
    for sentence in sentences:
        words = sentence.split()
        count = (len(words) + 13) // 14
        width = (len(words) + count - 1) // count
        result.extend(" ".join(words[i:i + width]) for i in range(0, len(words), width))
    return result

for scene in storyboard:
    duration = scene["end"] - scene["start"]
    phrases = chunks(scene["line"])
    lead = 0.16 if scene["id"] == "hook" else 0.32
    gap = 0.17

    def voices_at(speed):
        return [voice.create(phrase, voice="bm_george", speed=speed, lang="en-gb")[0] for phrase in phrases]

    samples = voices_at(1.0)
    voiced = sum(len(segment) / rate for segment in samples)
    allowance = duration - lead - len(phrases) * gap - 0.28
    if voiced > allowance:
        speed = min(1.29, voiced / allowance * 1.04)
        samples = voices_at(speed)

    audio = np.zeros(int(duration * rate), dtype=np.float32)
    position = int(lead * rate)
    for text, words in zip(phrases, samples):
        end = position + len(words)
        if end > len(audio):
            raise RuntimeError(f"Voice segment exceeds {scene['id']} scene length.")
        audio[position:end] = words
        captions.append((scene["start"] + position / rate, scene["start"] + end / rate, text.replace("Tape Out", "TapeOut").replace("F M", "FM")))
        position = end + int(gap * rate)
    write_wave(output / f"{scene['id']}.wav", audio)
    full.append(audio)
    print(f"Narrated {scene['id']}", flush=True)

write_wave(output / "narration.wav", np.concatenate(full))
with (output / "fundora.srt").open("w", encoding="utf-8") as handle:
    for index, (start, end, text) in enumerate(captions, 1):
        handle.write(f"{index}\n{timestamp(start)} --> {timestamp(end)}\n{text}\n\n")
