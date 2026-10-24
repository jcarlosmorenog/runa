import type { Account } from '../accounts/account';

export interface AccountReader {
  getAccount(id: string): Promise<Account | null>;
  /** Ordered by sortOrder, then name. Archived accounts only when asked. */
  listAccounts(options?: { includeArchived?: boolean }): Promise<Account[]>;
}

export interface AccountWriter {
  /** Insert or update by id. */
  saveAccount(account: Account): Promise<void>;
}
