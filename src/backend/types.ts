import type { OwnerPack, Purchase, SyncTable } from '@/db/types';

export interface Account {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  phone: string | null;
  phoneVerifiedAt: string | null;
  isOwner: boolean;
  createdAt: string;
}

export interface PushChange { table: SyncTable; id: string; baseVersion: number; record: Record<string, unknown>; force?: boolean }
export type PushResult =
  | { table: SyncTable; id: string; status: 'ok'; version: number }
  | { table: SyncTable; id: string; status: 'conflict'; remote: Record<string, unknown>; version: number }
  | { table: SyncTable; id: string; status: 'rejected'; reason?: string };

export interface PullPage { rows: { table: SyncTable; record: Record<string, unknown> }[]; cursor: string; more: boolean }

export interface PaymentProof { orderId: string; paymentId: string; signature: string }

/**
 * Everything DearDay needs from the outside world. The app only ever talks to
 * this interface, so the practice backend and Supabase are interchangeable.
 */
export interface Backend {
  /** 'practice' means sign-in, SMS and payments are stand-ins, and the interface says so. */
  mode: 'practice' | 'supabase';

  /** Practice mode takes a name and email. Supabase ignores them and redirects to Google. */
  signInWithGoogle(practice?: { name: string; email: string }): Promise<Account | null>;
  /** The signed-in account, or null. Throws OfflineError when it cannot be checked. */
  currentAccount(): Promise<Account | null>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;

  sendPhoneCode(phone: string): Promise<{ retryIn: number; practiceCode?: string }>;
  verifyPhoneCode(phone: string, code: string): Promise<Account>;

  push(changes: PushChange[]): Promise<PushResult[]>;
  pull(cursor: string | null): Promise<PullPage>;
  uploadBlob(id: string, blob: Blob): Promise<void>;
  downloadBlob(id: string): Promise<Blob>;

  entitlements(): Promise<Purchase[]>;
  createOrder(packId: string): Promise<{ orderId: string; amount: number; currency: string; keyId?: string }>;
  verifyPayment(proof: PaymentProof): Promise<Purchase>;
  /** Practice mode only: asks the stand-in gateway to approve or decline an order. */
  practicePay?(orderId: string, outcome: 'success' | 'failure'): Promise<PaymentProof>;

  ownerPacks(): Promise<OwnerPack[]>;
  saveOwnerPack(pack: Omit<OwnerPack, 'updatedAt'>): Promise<OwnerPack>;
  deleteOwnerPack(id: string): Promise<void>;
}

export class OfflineError extends Error {
  constructor(message = 'You are offline. This needs an internet connection.') {
    super(message);
    this.name = 'OfflineError';
  }
}
export class SignedOutError extends Error {
  constructor(message = 'Your session has ended. Please sign in again.') {
    super(message);
    this.name = 'SignedOutError';
  }
}
export class RequestError extends Error {
  retryIn?: number;
  constructor(message: string, retryIn?: number) {
    super(message);
    this.name = 'RequestError';
    this.retryIn = retryIn;
  }
}
