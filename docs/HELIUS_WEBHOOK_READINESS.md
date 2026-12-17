# Helius Webhook Readiness

**Review date:** 17 December 2026  
**Project:** WELP-UP Mainnet launchpad

## Current state: not configured in WELP-UP

The repository uses `HELIUS_API_KEY` and optional `HELIUS_RPC_URL` for server-side JSON-RPC. The webhook receiver is being added at `POST /api/helius/webhook`; it requires the separate `HELIUS_WEBHOOK_AUTH_TOKEN` secret and only invalidates the cached pool feed. No Helius Dashboard webhook is registered yet.

The webhook receiver is implemented in the current review branch but is not live until merged and deployed. The protected Production workflow will sync the separate `HELIUS_WEBHOOK_AUTH_TOKEN` secret into Vercel Production. Therefore WELP-UP has not yet registered or received a production Helius webhook. The Helius account dashboard was not inspected, so an independently created dashboard webhook cannot be ruled out from repository evidence alone.

**Do not create a webhook against `welpup.fun` until a receiver route has been implemented and deployed.** A webhook is an HTTP POST delivery. Without a real receiver it will fail, consume webhook credits, and may eventually be automatically disabled by Helius. Webhooks are optional for the current read-only discovery path; RPC polling already supplies the data used by the homepage.

## What must exist before dashboard setup

1. A public HTTPS receiver route, for example `POST /api/helius/webhook`, deployed to Production.
2. A server-only delivery-authentication check using the Authorization header configured in Helius. Do not put an RPC key or webhook secret in browser-visible variables.
3. Fast acknowledgement: return HTTP 200 in under one second after validating and accepting a payload. Handle heavier work outside the request path.
4. Duplicate-safe processing keyed by transaction signature or event identity. Helius may retry delivery and may send duplicate events.
5. A defined consumer. For the current WELP site, the receiver would need a specific job such as invalidating the cached pool feed after relevant Meteora DBC events. Merely receiving and logging a webhook does not update pool listings.
6. Regression tests for rejected authentication, malformed payloads, duplicate signatures, allowed event types, successful 200 acknowledgement and cache invalidation.

A webhook should not be treated as a replacement for a full on-chain inventory scan. It can signal new activity; RPC remains the source of truth for re-reading and verifying pool/config accounts.

## Helius Dashboard setup — only after the receiver is live

Helius' current dashboard flow is:

1. Open the [Helius Dashboard](https://dashboard.helius.dev/) and select the Solana Mainnet project.
2. Open **Webhooks** and select **Add Webhook**.
3. Set **Webhook URL** to the deployed receiver URL returned by the completed code release (not a placeholder or preview URL).
4. Choose the webhook type and transaction filters that match the implemented handler. For an initial diagnostic, Helius recommends a broad event filter only long enough to confirm delivery, then narrowing it to the event types the handler actually processes.
5. Add the exact monitored address list chosen by the implementation. The Dashboard supports up to 25 addresses per webhook; larger lists require the API or SDK.
6. Set an Authorization header value and make sure it exactly matches the receiver's server-side verification configuration.
7. Create the webhook, send a test event from the Dashboard, and confirm a 200 response in Vercel runtime logs and a successful delivery in Helius webhook logs.
8. Verify duplicate deliveries do not create duplicate actions, then leave it enabled only after live delivery and error monitoring pass.

## Cost and reliability checks

- Helius charges 1 credit per webhook event processed and sent, regardless of whether the endpoint processes it successfully.
- Webhook management operations such as create, edit or delete cost 100 credits per request.
- Helius retries certain failed deliveries up to three times with a one-second gap. The endpoint should return HTTP 200 within one second, and the application must handle duplicate events.
- Helius may automatically disable webhooks with a delivery failure rate of 95% or higher. The free-plan evaluation window is 24 hours; paid-plan evaluation is seven days. A disabled webhook must be fixed before re-enabling it.

Official references:
- [Helius Webhooks Quickstart](https://www.helius.dev/docs/webhooks/quickstart)
- [Helius Webhooks Overview](https://www.helius.dev/docs/webhooks)
- [Helius Webhooks FAQ](https://www.helius.dev/docs/faqs/webhooks)

**Release rule:** Do not mark Helius webhook setup complete until the receiver is live, the Dashboard webhook is created, a test delivery receives HTTP 200, and logs show successful authenticated handling.
