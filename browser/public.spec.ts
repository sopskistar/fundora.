import { test, expect } from "@playwright/test";

test("homepage split, calculator, scroll transformation and genuine receipts", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pay part upfront. Keep the rest protected until delivery." })).toBeVisible();
  await expect(page.locator(".hero .flow")).toHaveClass(/flow-split/);
  const dash = page.locator(".hero .flow-work");
  const sample = () => dash.evaluate(node => getComputedStyle(node).strokeDashoffset);
  const first = await sample();
  await expect.poll(sample).not.toBe(first);

  await page.getByRole("spinbutton", { name: "Total order payment" }).fill("200000");
  await page.getByRole("spinbutton", { name: "Upfront release amount" }).fill("50000");
  const calc = page.locator(".calculator");
  await expect(calc.getByText("₦150,000", { exact: true }).last()).toBeVisible();
  await calc.getByRole("button", { name: "Eligible cancellation" }).click();
  await expect(calc.getByText("Customer receives back")).toBeVisible();
  await calc.getByRole("slider").fill("40");
  await expect(calc.getByRole("spinbutton", { name: "Upfront release amount" })).toHaveValue("80000");

  await page.locator(".story").evaluate(node => {
    window.scrollTo({ top: window.scrollY + node.getBoundingClientRect().top + node.getBoundingClientRect().height * 0.59, behavior: "instant" });
  });
  await expect(page.locator(".story .flow")).toHaveClass(/flow-split/);
  await expect(page.locator(".story .step-count")).not.toContainText("1 of 7");

  await page.locator(".outcomes").getByRole("button", { name: "Eligible cancellation" }).click();
  await expect(page.locator(".outcomes").getByText("Returned to customer", { exact: true })).toBeVisible();
  const track = page.locator(".receipt-row");
  await track.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const transform = () => track.evaluate(node => getComputedStyle(node).transform);
  const movement = await transform();
  await expect.poll(transform).not.toBe(movement);
  await page.getByRole("button", { name: "Pause receipts" }).click();
  await expect(page.getByRole("button", { name: "Resume receipts" })).toBeVisible();
});

test("guided settlement and eligible cancellation", async ({ page }) => {
  await page.goto("/demo");
  const walk = async (actions: string[]) => {
    for (const action of actions) await page.getByRole("button", { name: action, exact: true }).click();
  };
  const setup = ["Create illustrative order", "Agree to payment terms", "Fund ₦100,000", "Continue"];
  await walk([...setup, "Mark as delivered", "Accept delivery"]);
  await expect(page.getByText("Tailor received ₦40,000 upfront and ₦60,000 at acceptance. Customer refund: ₦0.")).toBeVisible();
  await walk(["Eligible cancellation", ...setup, "Approve eligible cancellation", "View refund receipt"]);
  await expect(page.getByText("Tailor received ₦40,000. Customer received a ₦60,000 refund. Protected balance: ₦0.")).toBeVisible();
  await walk(["Replay journey"]);
  await expect(page.getByRole("button", { name: setup[0] })).toBeVisible();
});

test("evidence, security checks, invalid routes and unavailable RPC", async ({ page }) => {
  await page.goto("/evidence");
  await expect(page.getByText("Recorded fork run")).toBeVisible();
  await expect(page.getByText("Full historical fork receipts")).toBeVisible();
  await page.goto("/break");
  await page.getByText("Withdraw before acceptance").click();
  await expect(page.getByText("NotAuthorized", { exact: true }).first()).toBeVisible();
  const invalid = await page.goto("/order/wrong");
  expect(invalid?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "We couldn’t find that page." })).toBeVisible();
  await page.route(url => url.pathname === "/api/evidence", route => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await page.goto("/evidence");
  await expect(page.getByText("Live receipt data is unavailable", { exact: false })).toBeVisible({ timeout: 20000 });
});

for (const width of [1920, 1440, 1280, 768, 390]) {
  test(`responsive rendered layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();
    const oversize = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(oversize).toBe(false);
    await page.locator(".hero").screenshot({ path: `artifacts/qa/hero-${width}.png` });
    if (width === 390) {
      await page.getByText("Menu", { exact: true }).click();
      await expect(page.getByRole("navigation", { name: "Mobile navigation" }).getByText("Break Fundora")).toBeVisible();
    }
  });
}

test("reduced motion preserves readable payment and receipt information", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".flow-source").getByText("₦100,000", { exact: true }).last()).toBeVisible();
  const state = await page.locator(".receipt-row").evaluate(node => getComputedStyle(node).animationName);
  expect(state).toBe("none");
});
