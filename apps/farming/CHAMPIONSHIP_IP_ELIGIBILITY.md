# NOVARA Level 100 Championship — IP Eligibility Guard

**Status:** staging implementation proposal; migration not applied and production not deployed.

## Confirmed rule
- One public IP address can claim eligibility for **one** Telegram player account for the Level 100 First-Completion Championship.
- Other legitimate accounts sharing that IP may still log in and play the normal game, but are not eligible for this championship.
- This is a championship-only restriction, not a global login ban.
- No browser/device fingerprinting is used.

## First-completion prize plan
- Planned prize pool: **US$100,000**, intended for one first-place winner: the first verified, championship-eligible player to reach server-calculated Level 100.
- The authoritative completion time must come from a server transaction/audit record, never the browser clock. If completion events are tied at database precision, use the earliest committed Level 100 award transaction; if still indistinguishable, pause winner declaration for manual audit rather than guess.
- The current IP claim is only an eligibility gate. It does not rank players, lock the prize, prove one human, or pay funds.
- The feature branch contains SQL migrations that define a serialized Level 100 completion ledger and a server-side recorder. The recorder is designed to insert eligible completions once, using a transaction-scoped advisory lock; rows start as `pending_manual_review`. The later eligibility migration also handles players who reach Level 100 before making their IP claim.
- **Deployment status:** these migrations are present in the Draft Farming feature branch. They have not been applied to Staging or Production, so this ledger is not currently active in either environment. The implementation is not yet a live winner-ranking service.
- The winner record does not issue a token or cash transfer. Manual verification and separately secured prize funding/rules remain mandatory.
- The prize is a **planned** pool only. Do not call it funded, guaranteed, or live until the full funds are secured, official rules are published, and eligibility, payment, tax and jurisdictional legal reviews are complete.

## Privacy and enforcement
- Cloudflare Worker reads the platform-provided `CF-Connecting-IP` header; it does not trust an IP value sent by the client.
- The Worker HMAC-SHA256 hashes the address with a dedicated secret (`NOVARA_CHAMPIONSHIP_IP_SECRET`). Raw IP addresses are never stored; only a keyed digest is sent to Supabase.
- Supabase stores only the 64-character digest, Telegram account ID and claim timestamp. A unique constraint on the digest serializes competing claims from the same public IP.
- Telegram identity and 18+ active-player eligibility are verified server-side.
- A player keeps the first successful IP claim. A later IP change does not create a second eligible account.
- If the dedicated secret, IP header or database RPC is unavailable, normal game login continues but championship eligibility fails closed.
- Before Staging activation, configure `NOVARA_CHAMPIONSHIP_IP_SECRET` as a Cloudflare Worker secret with at least 32 characters. Keep it stable: rotating it without a reviewed digest migration would create a new IP namespace and weaken the one-IP rule.
- The authenticated `POST /api/championship/eligibility` route refreshes the claim after the player completes their 18+ profile; the UI displays the server response but cannot grant eligibility itself.

## Important limitations
- Public IP is an imperfect household identity signal: mobile carrier NAT, offices, schools and shared Wi-Fi may cause unrelated people to share an IP. The agreed rule intentionally means only the first account on that public IP can enter this championship.
- VPNs, proxies, dynamic IPs and IPv6 privacy addresses can weaken IP-only controls. IP eligibility is not proof of one human; retain server-side Telegram identity, XP audit, rate limits and exploit review.
- Do not describe the $100,000 prize as funded or guaranteed until funding, official rules, payment, tax and legal review are complete.

## Activation boundary
- The SQL migrations are committed to the Draft Farming feature branch only. They must be reviewed and explicitly applied to the intended Staging database before the RPC can work.
- No championship migration has been applied to Supabase Staging or Production; no Production deployment has occurred.
- The championship claim response is an eligibility signal only. It does not itself award or reserve the prize.
