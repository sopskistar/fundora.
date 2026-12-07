import type { Hash } from "viem";

export type RecordItem = {
  order: string; label: string; hash: Hash; block: string; amount?: string;
  released?: string; protected?: string; refunded?: string; settled?: string;
};

export const receiptLabels = {
  OrderCreated: "Order created",
  TermsAccepted: "Terms accepted",
  OrderFunded: "Working capital released",
  DeliverySubmitted: "Delivery submitted",
  OrderClosed: "Order closed",
} as const;

export type LiveEvidence = {
  source: "mainnet" | "fork" | "unconfigured";
  block?: string;
  records: RecordItem[];
};
