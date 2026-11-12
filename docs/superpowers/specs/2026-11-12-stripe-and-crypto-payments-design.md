# Stripe and Crypto Payments — Design Spec

**Date:** 2026-11-12
**Project:** Art Mento
**Scope:** two new payment rails next to LiqPay in the `orders` context: Stripe in test mode, and self-custody crypto on Base Sepolia (ETH, USDC) and Sui testnet (SUI, USDC). A payment-method choice on the confirmation page, a hold that follows the chosen method, a chain watcher, and a read-only admin list of crypto payments.

---

## 1. Decision

A placed order can be paid three ways: LiqPay (built), Stripe Checkout, or a crypto transfer to an address that belongs to that order alone. Every rail ends in the same place: one transaction that records the payment, moves the order from `pending` to `paid`, and turns the reservation into a stock decrement.

Everything runs on test networks. Stripe uses test-mode keys only; there is no live Stripe account and none is planned in this slice, because Stripe does not onboard Ukrainian businesses. Crypto runs on Base Sepolia and Sui testnet. Moving either rail to real money later is a configuration change plus a new seed phrase, not a redesign.

The shop holds no spending keys. The server knows two extended public keys (xpub), derives a fresh receive address per order, and watches those addresses. The seed phrase stays with the owner, offline. Collecting funds from order addresses is manual.

## 2. Why

- Stripe is the card rail Western buyers expect. Building it now, in test mode, means the integration is proven before there is an entity that can open a live account.
- Crypto lets buyers abroad pay without a card. Self-custody was chosen over a hosted processor (NOWPayments, Coinbase Commerce): no third party holds the money and there is no processor fee. The cost is that we watch the chain ourselves.
- Base was chosen as the first EVM network because its testnet is the easiest to fund (Circle's public faucet for USDC, several ETH faucets), its tooling for Node is mature (viem), the same code later reaches Ethereum, Arbitrum and Polygon, and mainnet fees are low.
- Sui was asked for by the owner. It shares no code with EVM chains, so it is the second network built, after Base proves the flow.
- Buyers pay by copying an address or scanning a QR code, so any wallet or exchange can pay. A "connect wallet" button and Sui's Payment Kit are out of scope for now.

## 3. Goals

1. A buyer on the confirmation page of a `pending` order can choose LiqPay, Stripe, or crypto.
2. Stripe: the buyer is sent to a Stripe-hosted Checkout page, pays with a test card, and the order becomes `paid` only when a signature-verified Stripe webhook says so.
3. Crypto: the buyer picks one of Base ETH, Base USDC, Sui SUI, Sui USDC; sees the exact amount in that coin, the address, a QR code, the network name, and a countdown; pays from any wallet; and the page moves from "waiting" to "transaction seen" to "paid" on its own.
4. The order becomes `paid` only after the watcher sees enough of the right coin, on the right network, at that order's address, with the required confirmations.
5. Underpayment, overpayment, late payment, and payment to a cancelled order are recorded and visible to the owner in `/admin`, never silently lost or silently accepted.
6. The whole flow is testable locally with test cards, the Stripe CLI, and testnet faucets.

## 4. Non-goals

- Live Stripe or mainnet crypto.
- Automatic refunds on any rail. Refunds stay manual, as they are for LiqPay today.
- Automatic sweeping of funds from order addresses to a main wallet.
- Wallet-connect, Sui Payment Kit, Tron, Bitcoin, or any other network.
- An international checkout (foreign phone numbers, EasyPost, foreign addresses). The checkout stays Ukrainian; this slice only adds ways to pay.
- Order confirmation emails. `order.paid` keeps landing in the outbox with no consumer.

## 5. Anti-goals

- The server must never hold a seed phrase, an xprv, or any child private key, not even in tests or in `.env`. An xpub plus any one child private key reveals every key in the branch.
- An order must never become `paid` from a browser redirect, a client-reported transaction hash, or anything else the buyer controls.
- A payment must never be lost silently. If money arrives and the order cannot be paid, the owner sees it in `/admin`.
- No floats near money. Coin amounts are integers in the coin's smallest unit (wei, USDC's 6-decimal unit, MIST); prices are integer kopiyky.

## 6. Constraints

All constraints in `CLAUDE.md` apply. The ones that shape this design:

- Money is integer kopiyky; UAH is the base currency.
- A context is entered only through its `public-api.ts`.
- Payment is confirmed only inside one transaction that also commits stock, and everything after commit goes through the outbox.
- Migrations only, `synchronize` off.
- The existing webhook inbox (`orders.processed_event`, unique on provider and event id) is how duplicates are dropped.

## 7. How it fits the current code

Today `orders` has one `PaymentGateway` behind the `PAYMENT_GATEWAY` token, wired to LiqPay. `ConfirmPaymentHandler` takes a webhook body, asks that gateway to verify it, records it in `PaymentInbox`, checks the amount, calls `order.pay`, commits inventory, and writes the outbox. `PaymentOffer` builds the LiqPay handoff for the confirmation page. The order's hold is `reservedUntil`, set to placement + `ORDER_RESERVATION_MINUTES` (15), and `ReleaseExpiredReservationsJob` cancels pending orders past it every minute.

This slice changes that shape:

1. **Several rails instead of one.** The single token becomes a registry of rails keyed by provider (`liqpay`, `stripe`, `crypto`). The payment step of `ConfirmPaymentHandler` (inbox record, amount check, `order.pay`, inventory commit, outbox) is separated from the verification step so all three rails feed it a verified payment. LiqPay keeps its behaviour and its tests.
2. **The hold follows the chosen method.** Choosing a method on the confirmation page may move `reservedUntil` (see §8.3 and §9.4). This needs a domain method on `Order` that extends the hold of a `pending` order and records it.
3. **The confirmation page gets a method picker.** `OrderByToken.payment` today is one LiqPay handoff or `null`. It becomes the list of enabled methods, and choosing one is a new API call that returns what that method needs (a LiqPay form, a Stripe URL, or a crypto quote).

### 7.1 Payment exceptions

Today a LiqPay payment that cannot pay its order (order cancelled or already paid, amount mismatch) rolls back its transaction, leaves no inbox row, and answers `409`; `apps/api/test/liqpay-webhook.e2e-spec.ts` asserts exactly that. Stripe retries a non-2xx webhook for days, and the anti-goal says money that arrives must be visible. So this changes, for every rail:

- A verified payment that cannot pay its order is recorded in its own committed write as a payment exception (provider, reference, order, amount, reason), and the webhook answers `200`.
- The order and stock are untouched.
- The LiqPay e2e test is updated to the new behaviour.
- `/admin/payments` (§9.7) lists payment exceptions from all rails, next to crypto quotes that need attention.

### 7.2 Hold rules

Agreed with the owner:

- Choosing a method only ever extends `reservedUntil`; it never shortens it.
- No extension goes past placement + 60 minutes. Once that cap is reached, a method can still be chosen but the hold does not move, and a Stripe session or crypto quote that would outlive the hold is not offered.
- One exception: a crypto payment seen in time (§9.4) gets its 30 minutes for confirmations even past the cap.

Which rails are offered is read from configuration, so any rail can be switched off without a deploy of code, matching `docs/system-design.md` ("reduce the menu, not the flow").

## 8. Stripe rail

### 8.1 Flow

1. Buyer chooses "Card (Stripe)".
2. API creates a Stripe Checkout Session: mode `payment`, currency `uah`, one line item with the order total in kopiyky (Stripe's smallest unit for UAH is the kopiyka, so the integer passes through unchanged), `client_reference_id` and `metadata.orderId` set to the order id, success and cancel URLs back to the confirmation page, `expires_at` as in §8.3.
3. Browser is redirected to the session URL. Buyer pays with a Stripe test card.
4. Stripe sends `checkout.session.completed` to `POST /webhooks/stripe`.
5. The webhook verifies the `Stripe-Signature` header against the raw request body with the webhook secret before reading anything else, then hands a verified payment (event id, order id, amount, currency, payment intent id as reference) to the shared payment step.
6. The confirmation page polls as it does today and shows `paid`.

### 8.2 Webhook details

- Signature verification needs the raw body. Nest must be created with raw body support, and only this route reads it.
- Only `checkout.session.completed` with `payment_status: paid` pays an order. Other event types are acknowledged with `200` and ignored.
- The inbox key is the Stripe event id. Stripe retries are dropped by the existing unique index.
- Amount and currency must match the order exactly, as with LiqPay; a mismatch raises the existing `PaymentMismatchError`.

### 8.3 Hold

Stripe refuses a Checkout Session that expires sooner than 30 minutes after creation, while the order's hold is 15 minutes. If nothing changed, a buyer could pay on Stripe after the sweep had cancelled the order. So when the buyer chooses Stripe, the order's hold is extended to the session's `expires_at` (creation + 30 minutes), and the session cannot be paid after that. A webhook that still lands on a cancelled or already paid order becomes a payment exception (§7.1).

An open session is expired through the Stripe API when the buyer chooses another method or the order is paid another way. If that call fails, nothing else fails: a payment that still lands becomes a payment exception.

### 8.4 Local testing

Test-mode secret key and webhook secret in `.env`. The Stripe CLI forwards events to the local API (`stripe listen --forward-to localhost:<api-port>/webhooks/stripe`) and prints the webhook secret to use. Test cards cover success, decline, and 3-D Secure.

## 9. Crypto rail

### 9.1 Keys and addresses

One test seed phrase, created for this slice and used for nothing else. Real money later gets a new phrase. Test and real networks share address derivation, so one phrase across both would put test and real funds on the same addresses.

| Network | Path to the xpub | Receive address of order index *i* |
|---|---|---|
| Base Sepolia | `m/44'/60'/0'` | `…/0/i`, EVM address (Keccak-256 of the public key, last 20 bytes) |
| Sui testnet | `m/54'/784'/0'` | `…/0/i`, Sui secp256k1 address (BLAKE2b-256 of flag byte + compressed public key) |

Sui must use secp256k1 keys (purpose 54). Sui's default Ed25519 path is hardened at every level, so no xpub can derive its addresses.

- The server is configured with the two xpubs only, as environment variables.
- A local script, run by the owner on their own machine, reads the seed phrase from standard input and prints the two xpubs. It never writes the phrase anywhere.
- Each crypto quote takes the next value of a database sequence per network as its index. An index is never reused, even after the order is cancelled.
- The same index can be shown on Base and on Ethereum mainnet, because EVM networks share addresses. A buyer who sends on the wrong EVM network has not lost the money (the owner holds the key) but the watcher will not see it. The network name is shown large on the payment page; such cases arrive as support requests.

### 9.2 Quote

When the buyer picks a coin, the API creates a quote and stores it:

- order id, network, coin, derivation index, address
- price used: kopiyky per one whole coin, and its source and time
- amount due in the coin's smallest unit, rounded up so the shop is never short
- `send_by`: now + 20 minutes
- state (see §9.5)

Prices come from one public price API that quotes ETH, SUI and USDC directly in UAH. Testnet coins have no price of their own, so mainnet prices are used. The adapter turns the price into integer kopiyky per whole coin at the boundary; nothing past the adapter sees a float. If the price API fails, no quote is created and the buyer is told crypto is unavailable right now; the other methods still work.

A buyer may ask for a new quote (another coin, or after `send_by` passed while the order is still held). Each quote gets its own address. Old quotes keep being watched (see §9.6).

### 9.3 What the buyer sees

Network name, coin, exact amount (with a copy button), address (with a copy button), a QR code, the countdown to `send_by`, and the current state: waiting, transaction seen, confirmed. The page polls the order as the confirmation page does today.

For USDC the QR code holds the plain address only. Wallets read token-transfer URIs inconsistently, and a wrong one is worse than none. For ETH the QR code may use the EIP-681 form with chain id and amount; for SUI the plain address.

### 9.4 Hold

Agreed with the owner:

- Choosing crypto extends the order's hold to `send_by` (20 minutes from the quote).
- A payment counts as sent in time if the watcher first sees funds at the address no later than `send_by`. The hold is then extended once more, to `send_by` + 30 minutes, to wait for confirmations.
- If the confirmations do not arrive within that, the order is cancelled by the sweep like any other, and the payment becomes a late payment (§9.5).

### 9.5 States and edge cases

| Situation | What happens |
|---|---|
| Received ≥ due, confirmed, order pending | Order paid. Quote `paid`. |
| Received ≥ 99% of due, confirmed | Counts as paid. Exchanges sometimes take their withdrawal fee from the amount. Quote `paid`, shortfall shown in admin. |
| Received < 99% of due | Order not paid. Quote `underpaid`, shown in admin. If the buyer tops up the same address before the hold ends, the total is checked again. |
| Received more than due | Order paid. Quote `overpaid`, difference shown in admin. Refund is manual. |
| Funds first seen after `send_by`, or on a cancelled order | Order not revived; the item may already be sold. Quote `late`, shown in admin. The owner decides. |
| A second quote of the same order is paid after the order is already paid | Quote `late` (duplicate), shown in admin. |

The 99% threshold is a configuration value.

### 9.6 Watcher

A background job inside the API, like the reservation sweep.

- It reads balances, not transactions. A fresh order address starts empty, so its balance is what was paid; top-ups are summed for free; ETH needs no transaction scan, because plain ETH transfers emit no event to search.
- Base: ETH balance and USDC `balanceOf` read at a block a configured depth below the head, so a balance it sees has that many confirmations. Sui: balances read from a full node are final once in a checkpoint, so no depth is needed.
- On Base the watcher reads two heights: the head, where a balance first appearing stamps `seen_at` and the "transaction seen" state, and the confirmed depth, which decides payment. The in-time rule of §9.4 uses `seen_at`, so confirmation time never makes a punctual buyer late. On Sui one read serves both.
- Addresses of quotes whose order is pending are polled every few seconds. Addresses of cancelled orders and of other quotes are polled less often, for 7 days after their hold ended, to catch late payments.
- RPC endpoints are configuration: the public Base Sepolia and Sui testnet endpoints by default.
- Confirming a payment goes through the same payment step as the webhooks, with the provider `crypto`, the quote id as the event key in the inbox, and the address and network as the reference.

### 9.7 Admin

A read-only list at `/admin/payments` of crypto quotes in states that need a person (`underpaid`, `overpaid`, `late`) and of payment exceptions from every rail (§7.1). Each row shows order number, network, coin, address, due, received, and when it was seen, with a link to the address on the network's explorer. Resolving one (refund, accept) happens outside the shop for now.

## 10. Built in this order

1. Several rails: the rail registry, the shared payment step, the hold extension on `Order`, the method picker on the confirmation page. LiqPay still works end to end.
2. Stripe rail.
3. Crypto on Base: keys script, quotes, watcher, payment page, admin list.
4. Crypto on Sui, on the foundation of step 3.

Each step leaves the shop working.

## 11. Testing

- Domain and pure functions without a database: address derivation against fixed test vectors for both networks, coin amounts from a UAH total and a price, threshold arithmetic, hold extension rules, quote state transitions.
- E2e against real Postgres: the Stripe webhook with a correctly signed fake event, a bad signature, a duplicate, and a mismatched amount; the crypto watcher driven by a fake balance reader through every row of §9.5.
- By hand on the testnets: a test card through Stripe Checkout with the Stripe CLI forwarding, and real faucet funds sent to a Base Sepolia and a Sui testnet address.

## 12. Left to the builder

- The libraries: Stripe's official Node SDK; viem and its BIP-32 support for EVM; the official Sui TypeScript SDK for Sui addresses and balances.
- Which public price API, as long as it quotes all three coins in UAH and is free at our volume.
- Confirmation depth on Base Sepolia, poll intervals, and table shapes.
- The confirmation page layout of the method picker and the crypto payment view, within the existing design system.
