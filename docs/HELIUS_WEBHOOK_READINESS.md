# Helius Webhook Readiness

**Review date:** 17 December 2026  
**Project:** WELP-UP Mainnet launchpad

## Current state

The Helius RPC integration is already configured in Production using `HELIUS_API_KEY`. A separate authenticated Raw webhook receiver is merged on `main` in PR #120 at `POST /api/helius/webhook` (merge commit `23f2e19b0d2e5875db9193871a54427a47d115a6`). Main CI run `49992950483` passed. It is merged but not yet deployed: the current live `GET /api/helius/webhook` returns HTTP 404 and the Vercel Production environment does not yet list `HELIUS_WEBHOOK_AUTH_TOKEN`. No Helius Dashboard webhook has been registered yet.

The receiver requires a separate Sensitive server secret named `HELIUS_WEBHOOK_AUTH_TOKEN`. Helius echoes the configured value in the HTTP `Authorization` header. The application compares it in constant time. Do not reuse `HELIUS_API_KEY`, expose the token to browser code, or paste it into chat. The protected Production workflow syncs this GitHub organization secret into Vercel Production.

After deployment, the receiver accepts Raw transaction batches, invalidates the `/api/pools` response, and returns HTTP 200. Solana RPC remains the source of truth: webhook deliveries do not create a token record, decode a pool, or bypass the full on-chain discovery scan. Duplicate deliveries are safe because cache invalidation is idempotent. No wallet transaction, trading, fee claim or migration is performed.

## Prepare the authentication secret

On Windows PowerShell 5.1, generate a fresh 32-byte random token:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
$token = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
$token
```

Copy the generated value directly into a new **GitHub organization Actions secret**:
- Organization: `Alitiora-Initiative`
- Name: `HELIUS_WEBHOOK_AUTH_TOKEN`
- Repository access: allow `WELP-UP`

Do not send the generated token in chat or commit it to the repository. The next protected Production workflow requires this secret and copies it into Vercel as a Sensitive Production environment variable. Do not dispatch that workflow until the organization secret has been created. After dispatch, the updated smoke test waits for the exact release SHA to reach the custom-domain alias before checking the endpoint. The live `/api/status` response also reports the webhook receiver state as “Receiver secured · Dashboard registration pending” when the secret is present.

## Exact Helius Dashboard settings after the receiver is deployed

Use these settings in the Create webhook form:

| Field | Value |
|---|---|
| Network | **Mainnet** |
| Type | **Raw** |
| Transaction type(s) | Not applicable for Raw; it sends all transactions involving the watched addresses |
| Endpoint | `https://welpup.fun/api/helius/webhook` |
| Authentication header | Paste the exact generated `HELIUS_WEBHOOK_AUTH_TOKEN` value, with no `Bearer ` prefix |
| Account address 1 | WELP partner fee-claimer: `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr` |
| Account address 2 | Blitz PoolConfig: `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs` |
| Account address 3 | Titan PoolConfig: `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn` |

Monitor those three WELP-related addresses only. Do not add the Meteora DBC program ID: that would match DBC transactions across the network and could create unnecessary webhook volume. Raw is intentional because the receiver only needs a reliable “something involving a WELP address happened” signal; it does not depend on Helius recognizing every Meteora DBC instruction as an Enhanced transaction type.

Helius Dashboard supports up to 25 addresses per webhook. The three known addresses fit within that limit. This setup monitors transactions involving those addresses; it is not a universal feed of every creator-owned config or every DBC transaction on Solana.

## Dashboard creation and verification

1. Wait until the receiver PR is merged and a protected Production workflow deploys it. Do not use a preview deployment.
2. Confirm `https://welpup.fun/api/status` returns HTTP 200 and includes the “Helius webhook receiver” row with state “Receiver secured · Dashboard registration pending”.
3. Open the [Helius Dashboard](https://dashboard.helius.dev/) and select the Solana Mainnet project.
4. Choose **Webhooks** → **Add Webhook**.
5. Fill in the exact values in the table above.
6. Select **Add** for each of the three addresses and confirm the counter shows **3 / 25**.
7. Create the webhook once. Do not repeatedly edit it just to test values: Helius charges for webhook management changes.
8. Use the Dashboard test delivery if available. Confirm HTTP 200 from `POST /api/helius/webhook` in Vercel runtime logs and a successful delivery in Helius webhook logs. The endpoint response is `received: true` and `poolFeedInvalidated: true`.
9. Check that the next homepage refresh or `/api/pools` request retrieves the current feed. The webhook is only a cache-invalidation trigger; it does not guarantee that a separate pool scan has no RPC errors.

If the delivery returns 403, the Authorization header does not exactly match the Vercel secret. If it returns 503, the secret was not deployed. Do not keep retrying; correct the secret/endpoint first. Helius does not retry a 403, but it retries several other non-success responses.

## Cost and reliability

- Helius charges 1 credit per webhook event sent, even if the destination fails.
- Webhook create/edit/delete management operations cost 100 credits per request.
- The receiver returns HTTP 200 promptly after authentication and JSON validation; it makes no outbound RPC request in the request path.
- Helius can retry failures up to three times with a one-second gap. Duplicate deliveries are expected and safe.
- Helius may automatically disable webhooks with a delivery failure rate of 95% or higher. The free-plan evaluation window is 24 hours; paid-plan evaluation is seven days.
- This webhook is optional. The existing RPC pool scan remains the authoritative discovery mechanism.

Official references:
- [Helius Webhooks Quickstart](https://www.helius.dev/docs/webhooks/quickstart)
- [Helius Webhooks Overview](https://www.helius.dev/docs/webhooks)
- [Helius Webhooks FAQ](https://www.helius.dev/docs/faqs/webhooks)
- [Helius Webhook Transaction Types](https://www.helius.dev/docs/webhooks/transaction-types)

**Release rule:** The integration is complete only after the receiver is deployed, the Helius Dashboard webhook is created, a test delivery receives HTTP 200, and logs show successful authenticated handling.
