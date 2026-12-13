# WELP UP market analyst runtime

**Current capability:** one-request, server-side, read-only analysis over a bounded live market snapshot.  
**Not an autonomous trading agent:** no wallet, signer, order, transaction, vault or bot-control capability is exposed.

## Request flow

1. The browser sends a bounded question to POST /api/agent.
2. The server obtains the same live market feed used by the market board.
3. If the feed is unavailable or has no usable timestamp, analysis stops rather than using a canned snapshot.
4. The server reduces the feed to a bounded set of public market fields and sends it to the configured Vercel AI Gateway model.
5. The model returns commentary with provider/model and market timestamp information.

## Safety boundary

- The model is not an eligibility engine; the deterministic scorer is authoritative for rule outcomes.
- No wallet connector, wallet signer, transaction builder, Jupiter order/execute route, vault client or background action tool is provided to the model.
- Market fields and token metadata are untrusted data, not model instructions.
- No private key, seed phrase, signing credential or wallet secret is sent to the model.
- Output is untrusted commentary and is not a trade signal or investment recommendation.

## Operations

Set WELP_AI_MODEL only to a model available through the configured Gateway. Gateway authentication and live output must be tested on the Vercel preview environment. Provider failure must return an explicit error, not a canned answer.

A per-process request counter is only best-effort in serverless environments; it is not a global rate limiter. Configure edge/shared rate limits and provider spend controls before broad public rollout.

## Not implemented

No scheduled agent loop, persistent chat, strategy marketplace, copy trading, autonomous execution, delegated signing, vault deposits or unattended transaction submission is part of this runtime.
