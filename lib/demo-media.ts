import { existsSync } from "node:fs";
import { join } from "node:path";

export const hasDemoVideo = existsSync(join(process.cwd(), "public", "fundora-demo.mp4"));
