import * as SecureStore from 'expo-secure-store';

/** The Keychain keeps values small; a session (JWT + refresh token) is split into chunks. */
const CHUNK = 1800;

/**
 * Supabase Auth's storage on the Keychain (Architecture · Security): this device only, readable
 * after the first unlock so background refresh works. The Keychain outlives deleting the app, so
 * keys carry this install's id: after a reinstall the old session isn't found and the app signs
 * in and restores (Flow 1 · 3) instead of setting up empty under an old session.
 */
export function createSecureSessionStorage(installId: Promise<string>) {
  const at = async (key: string) => `${await installId}.${key}`;
  const storage = {
    async getItem(key: string): Promise<string | null> {
      const base = await at(key);
      const count = await SecureStore.getItemAsync(`${base}.n`);
      if (count === null) return null;
      const parts: string[] = [];
      for (let i = 0; i < Number(count); i += 1) {
        const part = await SecureStore.getItemAsync(`${base}.${i}`);
        if (part === null) return null;
        parts.push(part);
      }
      return parts.join('');
    },
    async setItem(key: string, value: string): Promise<void> {
      await storage.removeItem(key);
      const base = await at(key);
      const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
      const count = Math.ceil(value.length / CHUNK);
      for (let i = 0; i < count; i += 1) {
        await SecureStore.setItemAsync(
          `${base}.${i}`,
          value.slice(i * CHUNK, (i + 1) * CHUNK),
          options,
        );
      }
      await SecureStore.setItemAsync(`${base}.n`, String(count), options);
    },
    async removeItem(key: string): Promise<void> {
      const base = await at(key);
      const count = await SecureStore.getItemAsync(`${base}.n`);
      for (let i = 0; i < Number(count ?? 0); i += 1) {
        await SecureStore.deleteItemAsync(`${base}.${i}`);
      }
      await SecureStore.deleteItemAsync(`${base}.n`);
    },
  };
  return storage;
}
