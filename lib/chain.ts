import {
  createPublicClient, createWalletClient, custom, defineChain, http, isAddress, isAddressEqual,
  formatUnits, parseUnits, parseAbi, type Address, type EIP1193Provider,
} from "viem";

export const xLayerRpc = "https://rpc.xlayer.tech";
export const processor = "0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF";
export const circuitId = 1n;
export const circuitBlock = 77885023n;
export const explorer = "https://www.okx.com/web3/explorer/xlayer";
const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 196);
const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL || xLayerRpc;
export const environment = process.env.NEXT_PUBLIC_ENVIRONMENT === "fork" ? "fork" : chainId === 196 ? "mainnet" : "local";
export const chain = defineChain({
  id: chainId,
  name: environment === "fork" ? "Local X Layer mainnet fork" : chainId === 196 ? "X Layer" : "Local network",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
  ...(environment === "mainnet" ? { blockExplorers: { default: { name: "OKX Explorer", url: explorer } } } : {}),
});

function address(value?: string): Address | undefined {
  return value && isAddress(value) ? value : undefined;
}
export const vault = address(process.env.NEXT_PUBLIC_FUNDORA_ADDRESS);
export const asset = address(process.env.NEXT_PUBLIC_ASSET_ADDRESS);
const start = process.env.NEXT_PUBLIC_DEPLOYMENT_BLOCK;
export const deploymentBlock = start && /^[1-9]\d*$/.test(start) ? BigInt(start) : undefined;
export const assetLabel = "FDO-DEMO";
export const statuses = ["Unknown", "Created", "Accepted", "Funded", "Delivery submitted", "Disputed", "Completed", "Cancelled"] as const;

export const vaultAbi = parseAbi([
  "struct Terms { address customer; address resolver; uint128 total; uint128 upfront; uint64 deadline; uint64 reviewPeriod; string service; string acceptance; }",
  "struct Order { address merchant; Terms terms; bytes32 termsHash; uint128 released; uint128 settled; uint128 refunded; uint64 resolveBy; uint8 status; }",
  "function create(Terms terms) returns (uint256 id)",
  "function getOrder(uint256 id) view returns (Order)",
  "function accept(uint256 id, bytes32 expectedTerms)",
  "function fund(uint256 id, bytes32 expectedTerms)",
  "function submitDelivery(uint256 id)",
  "function dispute(uint256 id)",
  "function actionCommitment(uint256 id, uint8 action) view returns (bytes32)",
  "function execute(uint256 id, uint8 action, bytes32 expectedAction)",
  "function asset() view returns (address)",
  "function decimals() view returns (uint8)",
  "function liability() view returns (uint256)",
  "function orderCount() view returns (uint256)",
  "event OrderCreated(uint256 indexed id, address indexed merchant, address indexed customer, bytes32 termsHash)",
  "event TermsAccepted(uint256 indexed id, bytes32 termsHash)",
  "event OrderFunded(uint256 indexed id, uint256 total, uint256 released, uint256 protectedAmount)",
  "event DeliverySubmitted(uint256 indexed id)",
  "event DisputeOpened(uint256 indexed id, address indexed actor, uint64 resolveBy)",
  "event OrderClosed(uint256 indexed id, uint8 indexed action, address indexed recipient, uint256 amount)",
  "event TapeOutDecision(uint256 indexed id, bytes32 indexed commitment, uint8 action, uint8 input, bytes1 output)",
  "error InvalidTerms()", "error InvalidState()", "error NotAuthorized()", "error UnsupportedAsset()",
  "error TermsMismatch()", "error UnknownOrder()", "error WindowOpen()", "error WindowClosed()",
  "error ActionMismatch()", "error CircuitRejected()",
]);

export const erc20Abi = parseAbi([
  "function approve(address spender, uint256 value) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address owner) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
]);

export const publicClient = createPublicClient({ chain, transport: http(rpcUrl, { timeout: 5500, retryCount: 1 }) });
const circuitAbi = parseAbi([
  "function eval(uint256 id, bytes input) view returns (bytes)",
  "function circuitInfo(uint256 id) view returns (uint32, uint32, uint32, uint32)",
  "function netlist(uint256 id) view returns (bytes)",
]);

export function getCircuitClient() {
  return createPublicClient({ transport: http(xLayerRpc, { timeout: 5500, retryCount: 1 }) });
}
export { circuitAbi };

export function provider() {
  return (window as Window & { ethereum?: EIP1193Provider }).ethereum;
}

export async function connectWallet() {
  const injected = provider();
  if (!injected) throw new Error("Open Fundora in an Ethereum wallet browser or install an injected wallet such as OKX Wallet.");
  const wallet = createWalletClient({ chain, transport: custom(injected) });
  const [account] = await wallet.requestAddresses();
  if (!account) throw new Error("The wallet returned no account.");
  if (await wallet.getChainId() !== chain.id) {
    try {
      await wallet.switchChain({ id: chain.id });
    } catch (error) {
      const cause = error as { code?: number; cause?: { code?: number } };
      if (cause.code !== 4902 && cause.cause?.code !== 4902) throw error;
      await wallet.addChain({ chain });
      if (await wallet.getChainId() !== chain.id) await wallet.switchChain({ id: chain.id });
    }
  }
  return { wallet, account };
}

export async function readDeployment() {
  if (!vault || !asset) throw new Error("The Fundora demo vault is not configured on this site.");
  if (await publicClient.getChainId() !== chain.id) throw new Error("The configured RPC returned the wrong chain.");
  const [boundAsset, precision, symbol] = await Promise.all([
    publicClient.readContract({ address: vault, abi: vaultAbi, functionName: "asset" }),
    publicClient.readContract({ address: vault, abi: vaultAbi, functionName: "decimals" }),
    publicClient.readContract({ address: asset, abi: erc20Abi, functionName: "symbol" }),
  ]);
  if (!isAddressEqual(boundAsset, asset) || precision !== 6 || symbol !== assetLabel) {
    throw new Error("The deployment is not bound to the expected demonstration asset.");
  }
  return { address: vault, token: asset, precision };
}

export function parseAmount(value: string, precision: number) {
  if (!/^\d+(\.\d+)?$/.test(value.trim()) || (value.trim().split(".")[1]?.length ?? 0) > precision) {
    throw new Error(`Enter a whole amount or a decimal with up to ${precision} decimal places.`);
  }
  return parseUnits(value.trim(), precision);
}

export function amount(value: bigint, precision = 6) {
  const [whole, fractional] = formatUnits(value, precision).split(".");
  return `${BigInt(whole).toLocaleString("en-NG")}${fractional ? `.${fractional}` : ""}`;
}

export function same(left: Address | undefined, right: Address) {
  return Boolean(left && isAddressEqual(left, right));
}

export function paymentError(error: unknown) {
  const err = error as { name?: string; cause?: { reason?: string; data?: { errorName?: string } }; shortMessage?: string; message?: string };
  const reason = err.cause?.data?.errorName || err.cause?.reason;
  const known: Record<string, string> = {
    NotAuthorized: "This wallet is not authorized for that order action.",
    InvalidState: "This action is unavailable at the order’s current stage.",
    TermsMismatch: "The accepted terms do not match this order. Reload and review the terms.",
    WindowOpen: "The cancellation or dispute window is still open.",
    WindowClosed: "The deadline for this action has passed.",
    CircuitRejected: "TapeOut did not authorize this action. The protected balance is unchanged.",
    UnknownOrder: "We couldn’t find that order on the configured vault.",
    ActionMismatch: "The order state changed before this action. Reload the order before trying again.",
  };
  if (reason && known[reason]) return known[reason];
  return (err.shortMessage || err.message || "The request failed. Please try again.").split("\n")[0];
}

export function timestamp(value: bigint) {
  if (value < 0n || value > 8_640_000_000_000n) return `${value} (Unix seconds)`;
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos",
  }).format(Number(value) * 1000) + " WAT";
}
