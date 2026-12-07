import { mkdirSync, readFileSync } from "node:fs";
import { sep, resolve } from "node:path";
import { chromium } from "@playwright/test";

const root = process.env.FUNDORA_BROWSER_URL || "http://127.0.0.1:3030";
const executablePath = process.env.FUNDORA_CHROMIUM;
const demo = process.argv.includes("--demo");
const recording = process.env.FUNDORA_VIDEO_DIR || "artifacts/video";
const mainnet = Boolean(process.env.FUNDORA_STORYBOARD);
const reference = process.argv.includes("--reference");
const viewport = { width: 1920, height: 1080 };
const motionDir = process.env.FUNDORA_MOTION_DIR || "artifacts/motion";
const folder = demo ? `${recording}/raw` : `${motionDir}/raw`;
mkdirSync(folder, { recursive: true });

const browser = await chromium.launch({ executablePath });
if (reference) {
  try {
    const page = await browser.newPage({ viewport });
    await page.goto("https://openrail.incepture.dev/", { waitUntil: "domcontentloaded", timeout: 35_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "artifacts/motion/openrail-top.png" });
    const top = await page.locator("h1").innerText();
    await page.mouse.wheel(0, 1800);
    await page.waitForTimeout(800);
    await page.screenshot({ path: "artifacts/motion/openrail-scroll-a.png" });
    await page.waitForTimeout(900);
    await page.screenshot({ path: "artifacts/motion/openrail-scroll-b.png" });
    console.log("OpenRail headline:", top);
  } finally { await browser.close(); }
  process.exit();
}

const open = async (page, path) => {
  await page.goto(path.startsWith("http") ? path : root + path, { waitUntil: "domcontentloaded" });
  await page.locator("h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
};
const to = async (page, selector, block = "start") => {
  await page.locator(selector).first().evaluate((el, position) => el.scrollIntoView({ behavior: "instant", block: position }), block);
};
const hold = (page, seconds) => page.waitForTimeout(seconds * 1000);

async function record(id, path, action, duration) {
  const output = resolve(folder, id);
  const context = await browser.newContext({ viewport, recordVideo: { dir: output, size: viewport } });
  const page = await context.newPage();
  await open(page, path);
  const started = Date.now();
  await action(page);
  await hold(page, Math.max(0.15, duration - (Date.now() - started) / 1000));
  const video = page.video();
  await context.close();
  if (!video) throw new Error("Missing recorded browser context.");
  await video.saveAs(resolve(folder, `${id}.webm`));
}

if (demo) {
  const storyboard = JSON.parse(readFileSync(process.env.FUNDORA_STORYBOARD || "video/storyboard.json", "utf8"));
  if (process.argv.includes("--receipts-only")) {
    try {
      for (const [id, label] of [
        ["settlement-evidence", "Accept delivery and settle using TapeOut"],
        ["refund-evidence", "Approve cancellation and refund using TapeOut"],
      ]) await record(id, "/evidence", async page => {
        const receipt = page.locator("#evidence .lab-case").filter({ hasText: label });
        await receipt.evaluate(el => el.scrollIntoView({ behavior: "instant", block: "center" }));
        await receipt.getByText("TapeOut evaluated", { exact: false }).waitFor();
      }, 8);
    } finally {
      await browser.close();
    }
    process.exit();
  }
  const scenes = {
    hook: ["/", async page => { await page.screenshot({ path: `${recording}/thumbnail.png` }); }],
    problem: ["/", async page => { await to(page, "#research", "center"); }],
    split: ["/", async page => {
      await to(page, "#calculator", "center");
      await hold(page, 4);
      await page.getByRole("slider", { name: "Upfront percentage" }).press("ArrowRight");
      await hold(page, 2);
      await page.getByRole("slider", { name: "Upfront percentage" }).press("ArrowLeft");
      await hold(page, 3);
      await page.locator("#calculator").getByRole("button", { name: "Eligible cancellation" }).click();
    }],
    settle: ["/create", async page => {
      await page.getByLabel("Service description").fill("Custom outfit");
      await page.getByLabel("Acceptance criteria").fill("Confirm the agreed fit before collection.");
      await hold(page, 7);
      await open(page, "/order/1");
      await page.getByRole("heading", { name: "Final receipt" }).waitFor();
      await to(page, ".order-layout");
      await hold(page, 10);
      await open(page, "/evidence");
      const settlement = page.locator("#evidence .lab-case").filter({ hasText: mainnet ? "Accept delivery and settle using TapeOut" : "Protected settlement" });
      await settlement.scrollIntoViewIfNeeded();
    }],
    refund: ["/order/2", async page => {
      await page.getByRole("heading", { name: "Final receipt" }).waitFor();
      await to(page, ".order-layout");
      await hold(page, 12);
      await open(page, "/evidence");
      await page.locator("#evidence .lab-case").filter({ hasText: mainnet ? "Approve cancellation and refund using TapeOut" : "Protected refund" }).scrollIntoViewIfNeeded();
    }],
    proof: ["/break", async page => {
      await page.getByText(mainnet ? "Withdraw before delivery acceptance" : "Withdraw before acceptance").click();
      await hold(page, 12);
      await open(page, "/evidence");
      await to(page, ".order-layout", "center");
    }],
    market: ["/", async page => {
      await to(page, ".use-cases");
      await hold(page, 6);
      await to(page, "#research", "center");
    }],
    close: [process.env.FUNDORA_PUBLIC_URL || "/", async page => { await hold(page, 1); }],
  };
  try {
    // Independent browser contexts keep each edited shot reproducible.
    const limiter = 2;
    for (let i = 0; i < storyboard.length; i += limiter) {
      await Promise.all(storyboard.slice(i, i + limiter).map(scene => record(scene.id, ...scenes[scene.id], scene.end - scene.start + 1)));
    }
  } finally {
    await browser.close();
  }
} else {
  await record("walkthrough", "/", async page => {
    await hold(page, 5.5);
    await to(page, "#calculator", "center");
    await hold(page, 5);
    await page.getByRole("spinbutton", { name: "Total order payment" }).fill("160000");
    await hold(page, 3);
    await page.getByRole("slider", { name: "Upfront percentage" }).press("End");
    for (let i = 0; i < 4; i++) await page.getByRole("slider", { name: "Upfront percentage" }).press("PageDown");
    await hold(page, 4);
    const story = page.locator(".story");
    const bounds = await story.evaluate(node => ({ top: node.getBoundingClientRect().top + window.scrollY, height: node.getBoundingClientRect().height }));
    for (const ratio of [0.06, .18, .37, .5, .65, .78]) {
      await page.evaluate(y => window.scrollTo({ top: y, behavior: "smooth" }), bounds.top + bounds.height * ratio);
      await hold(page, 2.7);
    }
    await to(page, ".showcase", "center");
    await page.locator(".showcase").getByRole("button", { name: "Review payment" }).click();
    await hold(page, 2);
    await page.locator(".showcase").getByRole("button", { name: "Final receipt" }).click();
    await hold(page, 2);
    await to(page, ".outcomes", "center");
    await hold(page, 4);
    await page.locator(".outcomes").getByRole("button", { name: "Eligible cancellation" }).click();
    await hold(page, 6);
    await to(page, ".receipt-track", "center");
    await page.mouse.move(20, 20);
    await hold(page, 7);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await hold(page, 4);
    await page.mouse.wheel(0, 635);
  }, 74);
  await browser.close();
}

console.log(resolve(folder) + sep);
