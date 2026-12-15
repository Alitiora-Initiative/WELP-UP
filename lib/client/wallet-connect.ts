/**
 * Await Wallet Standard connection with a bounded wait and abort stale requests.
 */
export async function connectWalletWithTimeout<T>(
  connect: () => Promise<T>,
  reset: () => void,
  timeoutMs = 30_000,
): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      connect(),
      new Promise<T>((_, reject) => {
        timeout = setTimeout(() => reject(new Error(
          'Wallet connection timed out. Open your wallet app, unlock it, approve the connection request, then try again.',
        )), timeoutMs);
      }),
    ]);
  } catch (error) {
    reset();
    throw error;
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}
