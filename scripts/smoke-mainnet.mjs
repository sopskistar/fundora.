import { readFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";

const [baseURL, archivePath, planPath] = process.argv.slice(2);
if (!baseURL?.startsWith("https://") || !archivePath || !planPath) {
  throw new Error("Pass the HTTPS production URL, verified archive, and approved plan.");
}
const read = path => JSON.parse(readFileSync(path, "utf8"));
const evidence = read(archivePath);
const plan = read(planPath);
if (evidence.receipts.length !== 13 || !evidence.accounting || !evidence.attacks.length) throw new Error("Mainnet proof is incomplete.");
const browser = await chromium.launch({ executablePath: process.env.FUNDORA_CHROMIUM });
const [merchant, customer] = plan.wallets.slice(1);
try {
  for (const [role, wallet, viewport] of [
    ["merchant", merchant, { width: 1440, height: 900 }],
    ["customer", customer, { width: 390, height: 844 }],
  ]) {
    const context = await browser.newContext({ baseURL, viewport });
    // This fixture exercises role-specific reads without signing or broadcasting.
    await context.addInitScript(address => {
      Object.defineProperty(window, "ethereum", { value: { on() {}, removeListener() {}, async request({ method }) {
        if (method === "eth_chainId") return "0xc4";
        if (method === "eth_accounts" || method === "eth_requestAccounts") return [address];
        throw new Error(`Smoke wallet only supports reads: ${method}`);
      } } });
    }, wallet.address);
    const page = await context.newPage();
    for (const [id, status, field] of [[1, "Completed", "Later paid to merchant"], [2, "Cancelled", "Returned to customer"]]) {
      const response = await page.goto(`/order/${id}`);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Final receipt" })).toBeVisible({ timeout: 15000 });
      await expect(page.locator(".page-intro .pill")).toContainText(status);
      await expect(page.getByText(field, { exact: true }).locator("..")).toContainText("60,000");
      await expect(page.getByText("Released to merchant", { exact: true }).locator("..")).toContainText("40,000");
      await page.getByRole("button", { name: "Connect wallet" }).click();
      await expect(page.getByText(`Using the ${role} wallet.`)).toBeVisible();
    }
    await page.goto("/orders");
    await page.getByRole("button", { name: "Load my orders" }).click();
    await expect(page.getByRole("link", { name: "#1 · Custom outfit (Fundora demo)" })).toBeVisible();
    await expect(page.getByRole("link", { name: "#2 · Custom outfit (Fundora demo)" })).toBeVisible();
    await context.close();
  }
  const page = await browser.newPage({ baseURL });
  await page.goto("/evidence");
  await expect(page.getByText("Full mainnet demonstration receipts")).toBeVisible();
  for (const receipt of [evidence.receipts[7], evidence.receipts[12]]) {
    await expect(page.getByRole("link", { name: receipt.hash })).toBeVisible();
  }
  const response = await page.request.get("/api/evidence");
  expect(response.ok()).toBe(true);
  const live = await response.json();
  expect(live.source).toBe("mainnet");
  expect(BigInt(live.block ?? "0")).toBeGreaterThanOrEqual(BigInt(evidence.receipts[12].block));
  for (const closing of [evidence.receipts[7], evidence.receipts[12]]) {
    expect(live.records.some(item => item.hash === closing.hash)).toBe(true);
  }
  await page.goto("/break");
  await expect(page.getByRole("heading", { name: "Checks on X Layer mainnet" })).toBeVisible();
  await page.getByText("Withdraw before delivery acceptance").click();
  await expect(page.locator("details[open]").getByText("NotAuthorized")).toBeVisible();
  for (const path of ["/demo", "/how-it-works"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Try a protected order." })).toBeVisible();
    await page.getByRole("button", { name: "Create illustrative order" }).click();
    await expect(page.getByRole("button", { name: "Agree to payment terms" })).toBeVisible();
  }
  if (process.env.FUNDORA_VERIFY_DEMO_MEDIA === "1") {
    await page.goto("/demo#watch");
    const video = page.getByLabel("Fundora product demonstration");
    await expect(video).toBeVisible();
    await expect.poll(() => video.evaluate(el => el.duration), { timeout: 15000 }).toBeCloseTo(151, 0);
    await expect.poll(() => video.evaluate(el => el.textTracks[0]?.cues?.length ?? 0)).toBeGreaterThan(0);
    const range = await page.request.get("/fundora-demo.mp4", { headers: { Range: "bytes=0-1023" } });
    expect(range.status()).toBe(206);
    console.log("Verified public video duration, loaded captions and byte-range playback.");
  }
  await page.goto("/create");
  await expect(page.getByRole("button", { name: "Review in wallet and create order" })).toBeVisible();
  console.log("Verified production archive, final receipts and both wallet roles, Break Fundora, demo, How it works and order form.");
} finally {
  await browser.close();
}
