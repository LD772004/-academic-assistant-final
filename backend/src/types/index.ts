/**
 * Types used by the backend services.
 * Header comment: this file contains lightweight types only.
 */
export type TxReceipt = {
  transactionHash?: string;
  status?: string | number;
  [key: string]: any;
};

export type WalletClient = any;
