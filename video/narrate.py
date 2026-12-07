"""Generate one offline Kokoro voice and timed caption files from the storyboard."""
import json
import hashlib
import os
import re
import subprocess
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
cache = output / "voice-cache"
cache.mkdir(exist_ok=True)
storyboard = json.loads(Path(os.environ.get("FUNDORA_STORYBOARD", "video/storyboard.json")).read_text())
selected = set(filter(None, os.environ.get("FUNDORA_NARRATION_SCENES", "").split(",")))
if selected - {scene["id"] for scene in storyboard}:
    raise ValueError("Unknown scene in FUNDORA_NARRATION_SCENES.")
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

def recover_scene(path, duration, lead, gap, count):
    with wave.open(str(path), "rb") as handle:
        if (handle.getnchannels(), handle.getsampwidth(), handle.getframerate(), handle.getnframes()) != (1, 2, rate, int(duration * rate)):
            return None
        samples = np.frombuffer(handle.readframes(handle.getnframes()), dtype="<i2")
    silent = np.flatnonzero(np.diff(np.r_[False, samples == 0, False])).reshape(-1, 2)
    starts = [int(lead * rate)]
    ends = []
    for start, end in silent:
        if start <= starts[0] or end - start < int(gap * rate):
            continue
        ends.append(int(start))
        if end < len(samples):
            starts.append(int(end))
    if len(starts) == len(ends) == count:
        return samples.astype(np.float32) / 32767, zip(starts, ends)
    return None

def add_caption(scene, phrase, start, end):
    caption = phrase.replace("Tape Out", "TapeOut").replace("F M", "FM")
    captions.append((scene["start"] + start / rate, scene["start"] + end / rate, caption))

def synthesize(phrase, speed):
    key = hashlib.sha256(f"bm_george:en-gb:{speed}:{phrase}".encode()).hexdigest()
    saved = cache / f"{key}.npy"
    if saved.is_file():
        return np.load(saved, allow_pickle=False)
    audio, _ = voice.create(phrase, voice="bm_george", speed=speed, lang="en-gb")
    temporary = cache / f"{key}.{os.getpid()}.npy"
    np.save(temporary, audio, allow_pickle=False)
    temporary.replace(saved)
    return audio

def adjust_pacing(audio, speed):
    result = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1",
         "-i", "pipe:0", "-af", f"atempo={speed}", "-f", "f32le", "pipe:1"],
        input=audio.astype("<f4", copy=False).tobytes(), capture_output=True, check=True,
    )
    return np.frombuffer(result.stdout, dtype="<f4")

for scene in storyboard:
    if selected and scene["id"] not in selected:
        continue
    duration = scene["end"] - scene["start"]
    phrases = chunks(scene["line"])
    lead = 0.16 if scene["id"] == "hook" else 0.32
    gap = 0.17
    scene_path = output / f"{scene['id']}.wav"
    if os.environ.get("FUNDORA_RESUME_NARRATION") == "1" and scene_path.is_file():
        recovered = recover_scene(scene_path, duration, lead, gap, len(phrases))
        if recovered:
            audio, timing = recovered
            for phrase, (start, end) in zip(phrases, timing):
                add_caption(scene, phrase, start, end)
            full.append(audio)
            print(f"Recovered {scene['id']}", flush=True)
            continue

    def voices_at(speed):
        return [synthesize(phrase, speed) for phrase in phrases]

    samples = voices_at(1.0)
    voiced = sum(len(segment) / rate for segment in samples)
    allowance = duration - lead - len(phrases) * gap - 0.28
    if voiced > allowance:
        speed = min(1.29, voiced / allowance * 1.04)
        samples = [adjust_pacing(segment, speed) for segment in samples]

    audio = np.zeros(int(duration * rate), dtype=np.float32)
    position = int(lead * rate)
    for text, words in zip(phrases, samples):
        end = position + len(words)
        if end > len(audio):
            raise RuntimeError(f"Voice segment exceeds {scene['id']} scene length.")
        audio[position:end] = words
        add_caption(scene, text, position, end)
        position = end + int(gap * rate)
    temporary_path = scene_path.with_suffix(".partial.wav")
    write_wave(temporary_path, audio)
    temporary_path.replace(scene_path)
    full.append(audio)
    print(f"Narrated {scene['id']}", flush=True)

if selected:
    sys.exit()
write_wave(output / "narration.wav", np.concatenate(full))
with (output / "fundora.srt").open("w", encoding="utf-8") as handle:
    for index, (start, end, text) in enumerate(captions, 1):
        handle.write(f"{index}\n{timestamp(start)} --> {timestamp(end)}\n{text}\n\n")
