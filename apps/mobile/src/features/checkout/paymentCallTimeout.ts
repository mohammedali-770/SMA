/**
 * A limit on how long the app waits for payment-initiate or payment-verify.
 *
 * While one of them runs, the payment dialog shows a spinner and offers no way
 * out (owner, 2026-12-28: a Cancel there invites leaving in the middle of a
 * payment). Nothing under it gives up by itself (lib/readTimeoutFetch.ts leaves
 * the Edge Functions alone), so without this limit a stalled connection would
 * hold the customer there until they killed the app.
 *
 * Giving up here cancels nothing: the request may still finish at the server.
 * That is safe because the saved session is kept. Trying again reuses the same
 * session and its invoice, and payment-verify decides what happened. The late
 * answer itself is dropped, so it can never open the payment page or a receipt
 * over whatever the customer is doing by then.
 *
 * Framework-free, so it is unit tested under Node.
 */
export const PAYMENT_CALL_TIMEOUT_MS = 30_000;

/** The wording is what lib/errors/userMessage.ts classifies as a timeout. */
export function withPaymentTimeout<T>(call: Promise<T>, ms: number = PAYMENT_CALL_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('payment call timed out')), ms);
    call.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}
