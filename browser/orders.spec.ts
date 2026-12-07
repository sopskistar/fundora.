import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const rpc = process.env.FUNDORA_BROWSER_FORK;
test.skip(!rpc, "Set FUNDORA_BROWSER_FORK to exercise an isolated local Anvil fork.");
if (rpc && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(rpc)) throw new Error("The wallet fixture only accepts a loopback fork.");

async function rpcRequest(method: string, params: unknown[] = []) {
  const response = await fetch(rpc!, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }) });
  const result = await response.json();
  if (result.error) throw new Error(result.error.message);
  return result.result;
}

async function injectWallet(context: BrowserContext, account: string) {
  await context.exposeBinding("testWalletRpc", async (_, request: { method: string; params?: unknown[] }) => {
    if (request.method === "eth_requestAccounts" || request.method === "eth_accounts") return [account];
    if (request.method === "wallet_switchEthereumChain" || request.method === "wallet_addEthereumChain") return null;
    if (request.method === "eth_sendTransaction") {
      const transaction = request.params?.[0] as { from?: string };
      if (transaction.from?.toLowerCase() !== account.toLowerCase()) throw new Error("This test context cannot send as another actor.");
      return rpcRequest(request.method, request.params);
    }
    if (["eth_chainId", "eth_getTransactionCount"].includes(request.method)) return rpcRequest(request.method, request.params);
    throw new Error(`Unsupported wallet RPC method ${request.method}`);
  });
  await context.addInitScript(() => {
    type Injected = Window & { testWalletRpc: (request: unknown) => Promise<unknown> };
    Object.defineProperty(window, "ethereum", { value: { request: (request: unknown) => (window as unknown as Injected).testWalletRpc(request), on() {}, removeListener() {} } });
  });
}

async function connect(page: Page) {
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await expect(page.getByRole("button", { name: /^Wallet 0x/ })).toBeVisible();
}

test("merchant and customer settle one order and cancel another using distinct wallets", async ({ browser, baseURL }) => {
  const [merchantAddress, customerAddress] = await rpcRequest("eth_accounts") as string[];
  expect(merchantAddress).not.toBe(customerAddress);
  const merchant = await browser.newContext({ baseURL, timezoneId: "UTC" });
  const customer = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    await Promise.all([injectWallet(merchant, merchantAddress), injectWallet(customer, customerAddress)]);
    const shop = await merchant.newPage();
    const buyer = await customer.newPage();
    for (const [index, cancel] of [false, true].entries()) {
      await shop.goto("/create");
      await shop.getByLabel("Customer wallet").fill(customerAddress);
      await shop.getByLabel("Service description").fill(`Custom outfit browser ${index + 1}`);
      const block = await rpcRequest("eth_getBlockByNumber", ["latest", false]);
      const timestamp = Math.max(Date.now(), Number(BigInt(block.timestamp)) * 1000) + 86_400_000;
      await shop.getByLabel("Delivery deadline").fill(new Date(timestamp).toISOString().slice(0, 16));
      await shop.getByLabel("Acceptance criteria").fill("Fit agreed at collection");
      await shop.getByRole("button", { name: "Review in wallet and create order" }).click();
      await expect(shop).toHaveURL(/\/order\/\d+$/, { timeout: 25000 });

      await buyer.goto(shop.url());
      await expect(buyer.getByRole("heading", { name: `Custom outfit browser ${index + 1}` })).toBeVisible();
      await connect(buyer);
      await buyer.getByRole("button", { name: "Accept these exact terms" }).click();
      await expect(buyer.getByRole("button", { name: "Approve and fund order" })).toBeVisible({ timeout: 20000 });
      await buyer.getByRole("button", { name: "Approve and fund order" }).click();
      await expect(buyer.getByText("Still protected")).toBeVisible({ timeout: 25000 });
      await expect(buyer.getByText("Order #", { exact: false }).first()).toContainText("Funded");
      await shop.reload();
      await connect(shop);
      if (!cancel) await shop.locator(".order-layout").screenshot({ path: "artifacts/qa/funded-interface.png" });

      if (cancel) {
        await shop.getByRole("button", { name: "Approve protected refund" }).click();
        await expect(shop.getByText("Order #", { exact: false }).first()).toContainText("Cancelled", { timeout: 22000 });
        await buyer.reload();
        await expect(buyer.getByRole("heading", { name: "Final receipt" })).toBeVisible();
        await expect(buyer.getByText("Returned to customer").locator("..")).toContainText("60,000");
      } else {
        await shop.getByRole("button", { name: "Submit delivery" }).click();
        await expect(shop.getByText("Order #", { exact: false }).first()).toContainText("Delivery submitted", { timeout: 22000 });
        await buyer.reload();
        await connect(buyer);
        await buyer.getByRole("button", { name: "Accept delivery and pay tailor" }).click();
        await expect(buyer.getByRole("heading", { name: "Final receipt" })).toBeVisible({ timeout: 22000 });
        await expect(buyer.getByText("Later paid to merchant").locator("..")).toContainText("60,000");
      }
      await buyer.screenshot({ path: `artifacts/qa/${cancel ? "cancelled" : "settled"}-customer.png`, fullPage: true });
      if (!cancel) {
        await shop.reload();
        await expect(shop.getByRole("heading", { name: "Final receipt" })).toBeVisible();
        await shop.locator(".order-layout").screenshot({ path: "artifacts/qa/settled-interface.png" });
      }
    }
  } finally {
    await Promise.all([merchant.close(), customer.close()]);
  }
});

test("wallet unavailable and RPC failure", async ({ page }) => {
  await page.goto("/orders");
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await expect(page.getByText("Open Fundora in an Ethereum wallet browser", { exact: false })).toBeVisible();

  await page.route(url => url.origin === rpc, route => route.abort());
  await page.goto("/order/1");
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible({ timeout: 15000 });
});
