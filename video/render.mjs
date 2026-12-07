import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const storyboard = JSON.parse(readFileSync(process.env.FUNDORA_STORYBOARD || "video/storyboard.json", "utf8"));
const folder = process.env.FUNDORA_VIDEO_DIR || "artifacts/video";
mkdirSync(`${folder}/segments`, { recursive: true });
const run = (binary, args) => {
  const result = spawnSync(binary, args, { stdio: "inherit" });
  if (result.status !== 0) throw new Error(`${binary} exited with ${result.status}`);
};

const stage = process.argv[2];
const selected = process.env.FUNDORA_VIDEO_SCENES?.split(",");

for (const item of stage === "--mix-only" ? [] : storyboard) {
  if (selected && !selected.includes(item.id)) continue;
  const seconds = item.end - item.start;
  const source = `${folder}/raw/${item.id}.webm`;
  const dest = `${folder}/segments/${item.id}.mp4`;
  const filters = ["fps=30", "scale=1920:1080:flags=lanczos", "setsar=1"];
  if (item.id === "close" && process.env.FUNDORA_PUBLIC_URL) {
    writeFileSync(`${folder}/display-url.txt`, process.env.FUNDORA_PUBLIC_URL);
    filters.push(`drawtext=textfile=${folder}/display-url.txt:fontsize=34:fontcolor=white:box=1:boxcolor=0x163b30:boxborderw=14:x=(w-tw)/2:y=90`);
  }
  const encoding = ["-c:v", "libx264", "-threads", "3", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p"];
  if (item.cuts?.length) {
    const sources = [...new Set(item.cuts.map(cut => cut.source ?? item.id))];
    const sourceArgs = sources.flatMap(id => ["-threads", "2", "-i", `${folder}/raw/${id}.webm`]);
    const trims = item.cuts.map((cut, index) => {
      const input = sources.indexOf(cut.source ?? item.id);
      const hold = cut.hold ? `,tpad=stop_mode=clone:stop_duration=${cut.hold}` : "";
      const crop = cut.crop ? [`crop=${cut.crop.join(":")}`] : [];
      return `[${input}:v]trim=start=${cut.start}:end=${cut.start + cut.seconds},setpts=PTS-STARTPTS,${[...crop, ...filters].join(",")}${hold}[cut${index}]`;
    });
    const inputs = item.cuts.map((_, index) => `[cut${index}]`).join("");
    const filter = `${trims.join(";")};${inputs}concat=n=${item.cuts.length}:v=1:a=0[shot]`;
    run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...sourceArgs,
      "-filter_complex", filter, "-map", "[shot]", "-t", String(seconds), ...encoding, dest]);
  } else if (item.id === "settle" && !process.env.FUNDORA_STORYBOARD) {
    // Keep the resolved merchant form and confirmed receipt, skipping browser loading time between them.
    const filter = `[0:v]trim=start=9:end=18,setpts=PTS-STARTPTS,${filters.join(",")}[form];[0:v]trim=start=31:end=54,setpts=PTS-STARTPTS,${filters.join(",")}[receipt];[form][receipt]concat=n=2:v=1:a=0[shot]`;
    run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-threads", "2", "-i", source,
      "-filter_complex", filter, "-map", "[shot]", ...encoding, dest]);
  } else {
    run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-threads", "2", "-sseof", `-${seconds + .20}`,
      "-i", source, "-t", String(seconds), "-an", "-vf", filters.join(","), ...encoding, dest]);
  }
}

if (stage === "--segments-only") process.exit();

writeFileSync(`${folder}/concat.txt`, storyboard.map(scene => `file 'segments/${scene.id}.mp4'`).join("\n") + "\n");
run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", `${folder}/concat.txt`,
  "-i", `${folder}/narration.wav`, "-i", `${folder}/fundora.srt`, "-map", "0:v", "-map", "1:a", "-map", "2:s",
  "-c:v", "copy", "-af", "loudnorm=I=-16:LRA=8:TP=-1.5", "-ar", "48000", "-c:a", "aac", "-b:a", "128k",
  "-c:s", "mov_text", "-metadata:s:s:0", "language=eng", "-movflags", "+faststart", `${folder}/fundora-demo.mp4`]);
run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", `${folder}/fundora-demo.mp4`, "-map", "0:v", "-map", "0:a",
  "-map", "0:s?", "-vf", "scale=1280:720", "-c:v", "libx264", "-preset", "fast", "-threads", "3",
  "-crf", "26", "-c:a", "aac", "-b:a", "96k", "-c:s", "mov_text", "-movflags", "+faststart", `${folder}/fundora-demo-web.mp4`]);
