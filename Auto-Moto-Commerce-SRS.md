# Software requirements specification • Auto & Moto Store

**Version 1.0 · 25 December 2026 · Proposed launch baseline**  
**Audience** Product owner, design, engineering, merchandising, operations and QA

A shopper on a phone should be able to find a part by number or vehicle, understand why it fits, see the delivered price and place an order without creating an account. If the catalog cannot confirm a match, the shopper should be able to ask for help without retyping the vehicle and part details.

## 1. Scope and decisions

The requested stack is **Next.js, MongoDB Atlas, Cloudinary and Resend**. The supplied home, product and cart screens guide the visual design. Product names, logos, dollar amounts, ratings and vehicle imagery in those screens are illustrative.

Requirements in sections 2–9 are **P0** launch criteria unless marked **P1**. P1 features can ship separately. The following proposed defaults keep the first release estimable.

| Decision | Proposed baseline | Owner to confirm before launch |
|---|---|---|
| Market | Bangladesh, BDT (৳), Asia/Dhaka, English and বাংলা | Store owner approves translations, currency and service areas |
| Business | Single retailer, one stock location, cars and motorcycles including scooters | Operations confirms catalog boundaries and pickup locations |
| Payments | Cash on delivery (COD) and one hosted gateway for mobile wallets and cards | Finance selects provider, supported methods, fees, tax treatment and refund process |
| Fulfillment | Zone-based rates, one courier adapter, optional pickup, one fulfillment method per order | Operations supplies zone mapping, cutoffs, rates and carrier restrictions |
| Fuel | Catalog and inquiries available at launch. Sales enabled only for approved combinations | Business owner records applicable approvals, product classification and provider acceptance |
| Fitment | Reviewed supplier or manufacturer data for each supported vehicle configuration | Catalog lead names data sources, review owners and update schedule |

**Outside launch scope** — native apps, multi-vendor payouts, workshop bookings, bulk fuel dispatch, live pump pricing, arbitrary fractional quantities and automatic vehicle identification from plates or VINs.

**Success measures** — track mobile product-to-cart and checkout completion, zero-result searches, requests resolved, wrong-fit returns per delivered part and orders with inventory discrepancies. Establish a baseline over the first 30 days, split by vehicle class and device. Treat duplicate charges, confirmed oversells and unauthorized restricted orders as incidents.

## 2. Mobile experience

### 2.1 Screen contracts

| ID and route | Required behavior |
|---|---|
| UX-01 · Home `/` | Compact logo and account header, visible search field for part numbers or names, light vehicle hero with **Add vehicle** or **Change**, and **Request a part**. Show three illustrated category tiles per row where space permits, View all, then popular and compatible products in two columns. Use a generic silhouette when an accurate vehicle photo is unavailable. |
| UX-02 · Browse `/shop` | Keep the selected vehicle visible. Show result count, active removable filters, sort and a full-height filter sheet with **Show N results**. Cards contain image, name, pack size or position, current price, stock, fit status and save button. Quick add opens a selector if a choice is missing. Preserve filter URL and scroll position on Back. |
| UX-03 · Product `/p/[slug]` | Back and save controls, swipeable gallery with thumbnail buttons and zoom, brand, name, part code, rating when available, price, variant choices, compatibility panel, stock and delivery estimate. Follow with specifications, overview, warranty, returns and related products. Keep quantity and purchase controls within thumb reach. |
| UX-04 · Cart `/cart` | Show every line with thumbnail, chosen variant, vehicle, unit price, quantity stepper, line total and remove with Undo. Show savings, shipping, tax, fees and total. Sticky **Checkout** repeats the total, labeled estimated until the address is known. Cart badge counts units. |
| UX-05 · Checkout `/checkout` | Guest-first single column with contact, delivery or pickup, payment and final review. Collapse completed sections with Edit links. Show one primary **Place order** or **Pay ৳…** button with the exact amount. Keep the summary accessible throughout. |
| UX-06 · After purchase | Confirmation shows order reference, payment status, amount still due, delivery estimate, tracking access and support. Refreshing this page must never submit an order. |

### 2.2 Interaction and visual rules

- **UX-07** Use white surfaces, pale gray image wells, dark navy type, orange accents, rounded cards and large cutout product photography. Use darker orange where white button labels require it. Reserve green for verified matches or success. Pair every status color with text and an icon.
- **UX-08** On primary mobile pages use **Home · Shop · Request (+) · Cart · Account**. Label the center action visibly. Put Orders under Account and expose guest tracking in the menu. Replace the bottom navigation with purchase controls on product, cart and checkout pages. Keep Add to cart and Buy now accessible, placing quantity above them on narrow screens.
- **UX-09** Support 320 CSS pixels upward without page-level horizontal scrolling. Use one product column when two become unreadable. At 768 px and above allow three columns. At 1024 px and above use desktop navigation, a filter sidebar, four-column catalog, split product view and sticky order summary. Reflow at zoom.
- **UX-10** Use at least 44 × 44 CSS pixel hit areas and 16 px body and input text. Respect screen cutouts, bottom safe areas and the open keyboard. Sticky elements must never cover the final row, error or focused field. Allow zoom, keyboard navigation and non-swipe gallery controls.
- **UX-11** Provide stable loading placeholders, retry on failure, useful empty states and explicit offline messaging. Keep entered fields after validation errors. On reconnect, check pending order status before allowing another submission. Never queue offline payments.
- **UX-12** Language switching preserves route, vehicle, cart and selections. Translate navigation, errors, transactional mail and checkout. Preserve original brand names, OEM codes and technical grades. Show a clear language fallback when a product translation is missing.

## 3. Catalog, vehicle garage and discovery

**CAT-01** Group products by category and brand. A product contains one or more sellable variants, each with a unique SKU, price, currency, stock, unit, pack count, weight, images, availability, return policy and fulfillment class. Publish only complete variants. Archive discontinued stock while preserving order history.

| Family | Required category-specific information where applicable |
|---|---|
| Car and motorcycle parts | Manufacturer number, original equipment (OEM) references, dimensions, mounting position, side, axle, pieces per set and vehicle rules |
| Tires, wheels and batteries | Size, rating, construction or electrical specification, terminal layout and dimensions as applicable |
| Oils, lubricants and fluids | Viscosity, standards and approvals as supplied, fluid type, net volume and pack size |
| Fuels and additives | Product type, grade, unit, sealed package size, restrictions, supplier documentation and permitted fulfillment methods |
| Accessories, tools and care | Dimensions, materials, universal or model-specific use and included items |

**CAT-02** Separate product images from variant images. Switching a variant updates the imagery, part number, price, stock, eligibility and fit status together. A pack of four counts as one sellable unit. Display per-liter or per-piece comparisons only for comparable units.

**FIT-01** Allow browsing without a vehicle. Offer Car or Motorcycle → make → model → model year → applicable engine, displacement, trim, market or chassis option. Only request attributes needed to distinguish matches. Guests can retain vehicles locally. Accounts can name, switch and delete multiple vehicles.

**FIT-02** Evaluate compatibility at SKU level against reviewed rules with source, revision, reviewer, applicable years inclusive and required attributes. Apply the following precedence from top to bottom.

| Condition | Shopper message | Purchase behavior |
|---|---|---|
| Explicit applicable exclusion | Does not fit | Block for that vehicle and offer alternatives or change vehicle |
| Reviewed universal item without relevant restrictions | Universal item | Allow, showing dimensions or use limits |
| No selected vehicle for a specific part | Check fit | Offer vehicle selection or purchase by exact part number with acknowledgement |
| Conflicting evidence, incomplete selection, missing rule or unreviewed data | Fit unconfirmed | Explain missing information and offer a request. Require acknowledgement to proceed unless verification is mandatory |
| Complete match to reviewed inclusion | Fits your [vehicle] | Show matched configuration and position, allow purchase |

**FIT-03** For SKUs marked verification required, block unconfirmed purchases, including quick add and Buy now. Never infer compatibility from keyword similarity, shared viscosity or an OEM cross-reference alone. A global vehicle switch updates browsing only. Keep each cart line tied to its original vehicle until explicitly changed. Recheck rules at checkout and invalidate stale acknowledgements.

**SRCH-01** Search names in both languages, brand, SKU, manufacturer number, OEM references and curated synonyms. Preserve leading zeros. Compare normalized codes ignoring spaces, case and hyphens while showing original values. Rank exact code matches above text matches. Show ambiguous results separately. Never silently substitute a similar code.

**SRCH-02** Provide suggestions, category, brand, price, availability, verified fit, grade, volume and relevant technical filters. Support relevance, price and newest sorting with stable pagination. Separate universal items from verified vehicle matches. Empty results offer clear filters and a prefilled request.

**REQ-01** A guest may submit a vehicle, description or part code, optional private photos and a contact method. Return a reference immediately. Staff can assign, request information, propose a product with price and expiry, or close with reason. Acceptance opens a normal cart with fresh checks. A request creates no stock hold or charge.

## 4. Fulfillment and fuel controls

- **FUL-01** Maintain separate SKU classifications for standard, restricted, inquiry-only and blocked products. Default unclassified items to unavailable for sale. Treat fuels, lubricants and additives independently. A category name cannot authorize shipment.
- **FUL-02** A restricted sale requires an active rule matching SKU, destination or pickup point, fulfillment provider, quantity range, payment method and effective dates. Record approver, supporting reference, expiry and any required customer checks. Deny missing, expired or conflicting permissions. Pickup requires its own approval.
- **FUL-03** Show restrictions before purchase. Ask for area early when needed. At checkout compute the intersection of methods allowed for every line, including aggregate quantity limits. If empty, identify affected items and offer to save them for later. Never silently remove products or create additional orders.
- **FUL-04** Recheck eligibility on the server before accepting an order, initiating payment and booking dispatch. A rule revoked after payment puts the order on hold for staff resolution or refund. Log the rule revision used at each decision. Enforce the same restrictions on admin orders, reorders and direct API calls.
- **FUL-05** For eligible items calculate zone rate, weight surcharge, free-shipping threshold and delivery window using configured cutoffs. Pickup shows address, hours and collection instructions. Unsupported destinations must never default to free delivery.

## 5. Cart, checkout and order lifecycle

**ORD-01** Persist guest carts across reloads using an opaque cart identifier. On login merge matching SKU, vehicle and option combinations, flag excess quantity and preserve distinct vehicles. Buy now creates a separate checkout for the selected line and leaves the existing cart intact.

**ORD-02** Collect recipient name, mobile, optional email, district, locality and address for shipping. For pickup collect contact and pickup point only, plus any required verification. Use autofill, appropriate keyboards, inline field errors and editable order notes. Never require registration for guest purchase.

**ORD-03** The server calculates all amounts in integer minor units. Apply eligible promotions once, enforce redemption limits atomically and allocate discounts across lines for returns. Round to the currency minor unit using the configured tax policy. Show included tax separately without adding it twice. Requote any price, availability or delivery change and ask for acceptance before charging.

> Example test basket with tax included in item prices  
> Two filters at ৳450 plus one oil pack at ৳1,200 give a subtotal of ৳2,100. A ৳100 discount and ৳80 delivery bring the payable total to **৳2,080**. The review screen, gateway request, order and receipt must agree.

**ORD-04** Create an order and reserve stock atomically at submission. Available units equal on-hand minus active holds and confirmed allocations. Use conditional writes to prevent overselling. Proposed online hold is 15 minutes. Convert a hold to an allocation on verified payment or COD acceptance. Decrement on-hand and remove the allocation together on dispatch or pickup. Release canceled or expired holds exactly once.

**ORD-05** Reuse one idempotency key per checkout attempt. Repeated identical submissions return the original order. Reject changed payloads under the same key. Persist a snapshot of line details, vehicle, policy versions, totals, address, payment choice and timestamps.

**PAY-01** Redirect online payments to a hosted provider. Verify authenticated provider events and match order, amount, currency and transaction reference before marking paid. Browser redirects alone cannot confirm payment. Deduplicate events and reconcile ambiguous attempts before retry. Late success after stock release requires review and reallocation or refund.

**PAY-02** COD starts as collection due. Track courier collection and settlement separately. Record refunds with amount, reason, actor and provider reference. Cap cumulative refunds at collected funds. Keep pending and failed refunds visible until resolved.

| Record | Normal progression | Exceptions |
|---|---|---|
| Order | Pending → confirmed → packing → dispatched → delivered | Hold, cancel before dispatch, failed delivery or returned |
| Pickup | Confirmed → packing → ready → collected | No-show or cancellation per configured policy |
| Online payment | Pending → paid → partially refunded or refunded | Failed, expired or under review |
| Return | Requested → approved → received → inspected → resolved | Rejected with reason, exchange or refund pending |

**ORD-06** Check allowed transitions and permissions on the server. Record timestamped history. Prevent dispatch of unpaid online orders. Create at most one active courier booking per shipment. On timeout look up the existing booking before retry. Capture tracking number, provider updates and proof of handoff.

**ORD-07** Allow cancellation before packing and a support request afterward. Show the applicable return window and exclusions before purchase. Accept line-level claims for wrong fit, damage or incorrect supply with optional private evidence. Provide approved return instructions for restricted items. Restock only inspected, resellable units. Link exchanges to replacement orders.

## 6. Customers, staff and communications

| ID | Role or service | Required capabilities |
|---|---|---|
| ACC-01 | Guest | Track using a private order access link or a one-time code sent to a verified contact. Provide an SMS adapter for phone-only orders. An order number or phone alone must never reveal details. |
| ACC-02 | Customer | Email sign-in link, saved addresses, garage, wishlist, orders, request history, return claims and reorder with current price, fit and stock checks. Guests can save favorites locally. |
| ADM-01 | Catalog editor | Manage categories, brands, products, translations, images, SEO, fitment and bulk CSV imports. Provide dry run, row errors, duplicate checks and revision history. Imported fitment remains unverified until reviewed. |
| ADM-02 | Operations | Mobile order queue with status, date, reference and SKU filters. Confirm COD, pack, book shipment, print invoice, process pickup, manage requests and record stock adjustments with reasons. |
| ADM-03 | Finance | Reconcile payment attempts, COD settlements and refunds. Export date-filtered totals by payment method with discounts, delivery and returns separated. |
| ADM-04 | Owner | Assign roles, approve restriction rules, configure shipping, tax, promotions, banners and policy pages. Review audit logs, low stock, failed jobs, revenue and wrong-fit return reports. |
| MSG-01 | Resend | Send localized order, payment, dispatch, pickup, cancellation, refund and request updates when email exists. Log delivery outcome and retry transient failures without duplicating events. Never delay order creation for email. |

**ADM-05** On phones replace wide admin tables with summary cards and detail views. Require confirmation for refunds, bulk publishing and stock changes. Detect concurrent edits and offer reload before overwriting.

**P1** Add verified-purchase reviews with moderation, back-in-stock alerts, service reminders, comparison tables and an installable web app. Hide star ratings and notification icons until backed by real data.

## 7. Technical design and interfaces

Use one modular Next.js application with separate catalog, fitment, checkout, inventory and fulfillment modules. Keep business rules shared between customer and admin entry points. The following implementation choices are recommended unless a preferred service is specified.

| Layer | Choice and responsibility |
|---|---|
| Web | Next.js App Router and strict TypeScript. Server-render catalog pages, use client components for interactive controls and Route Handlers for integration endpoints. Tailwind CSS and accessible UI primitives support a shared design system. |
| Persistence | MongoDB Atlas with the official Node.js driver, pooled connections, schema validation, transactional order writes and versioned index migrations. Use Atlas Search for text, autocomplete and facets. Keep exact-code lookup available during search outages. |
| Media | Cloudinary with signed uploads, type and size checks, explicit dimensions, responsive formats and delivery sizes. Separate public catalog assets from access-controlled customer evidence. Strip location metadata. |
| Identity | Maintained authentication library such as Auth.js, server-checked permissions, revocable sessions and mandatory staff MFA. Validate input at service boundaries with Zod or equivalent. |
| Jobs | Persist an outbox event in the same transaction as each business change. A scheduled worker claims jobs with expiring leases, retries with backoff and surfaces exhausted attempts for replay. Use it for Resend, SMS, reconciliation, courier sync and hold expiry. |
| Hosting | Suggested Vercel deployment with a Node.js runtime near Atlas. Isolate development, staging and production accounts, databases, keys and webhooks. Run CI checks and staging smoke tests before promotion. |
| Observability | Structured logs with correlation IDs, redacted error monitoring, uptime probes and mobile performance telemetry. Alert on payment mismatches, stuck jobs and inventory anomalies. |

### 7.1 Data and integrity

| Collections | Constraints and primary lookups |
|---|---|
| `products`, `variants`, `categories`, `brands` | Unique slugs per entity and unique variant SKU. Index normalized codes, publication state, brand and category. |
| `vehicles`, `fitmentRules`, `garages` | Stable configuration IDs. Index vehicle and SKU in both directions. Retain source and rule revisions. |
| `inventory`, `reservations`, `stockMovements` | Unique SKU/location balance, indexed expiry and status, unique movement reference. Release inventory explicitly before cleaning old records. |
| `carts`, `orders`, `promotions`, `redemptions` | Unique public order reference and scoped attempt key. Index customer/date and status/date. Preserve snapshots even after product edits. |
| `payments`, `refunds`, `shipments`, `returns` | Index order ID. Enforce unique provider references when present. Store event history and reconciled state. |
| `zones`, `saleRules`, `partRequests` | Query by destination, SKU, effective dates or queue status. Restrict private attachments to authorized viewers. |
| `users`, `sessions`, `auditEvents`, `outbox`, `providerEvents` | Unique verified identities and provider/event pairs. Index pending work by next attempt and audit history by object and time. |

### 7.2 Minimum interface contracts

All paths below are relative to `/api/v1`. Validate permissions, ownership and input on every operation. Return structured errors with a stable code, field errors and a request ID. Never expose internal exceptions.

| Operation | Inputs and expected result |
|---|---|
| GET `/products` and `/products/{slug}` | Query, filters, vehicle, locale and cursor → cards, facets and next cursor or product variants with fit reasons |
| GET `/vehicles` and POST `/fitment/check` | Parent selections → next choices. SKU and configuration → status, missing fields and rule revision |
| POST `/part-requests` | Contact, description, optional vehicle and authorized asset IDs → request reference |
| PUT `/cart/lines/{id}` | SKU, quantity, vehicle and cart version → updated cart or conflict. Zero quantity removes the line |
| POST `/checkout/quote` | Selected lines, destination, method and coupon → eligible options, itemized amounts, blockers and expiring quote ID |
| POST `/orders` | Quote ID, contact, acknowledgements and idempotency key → order reference, status and next payment action |
| GET `/orders/{ref}` and POST `/orders/{ref}/returns` | Verified access → order timeline or new line-level claim |
| POST `/webhooks/{provider}` | Verified event → durable receipt and deduplicated processing |
| POST `/admin/orders/{ref}/actions` | Permitted action, expected version and reason → updated status and audit entry |

Use HTTP 409 for stale quotes or version conflicts, 422 for invalid selections and 429 for throttling. Private responses must bypass shared caches. Cache public product content only, invalidate on publish and refresh live stock and prices during checkout.

## 8. Quality and operational acceptance

| ID | Measurable requirement |
|---|---|
| NFR-01 · Mobile speed | Target mobile 75th percentile LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.10 by page type over 28 days. Before launch run five cold loads per primary page at 4 Mbps down, 150 ms latency and 4× CPU slowdown. Require median LCP ≤ 2.5 s and CLS ≤ 0.10. Measure interaction latency in scripted searches and cart changes. |
| NFR-02 · Payload | Limit initial home and product transfers to 1 MB compressed each, including at most 220 KB compressed JavaScript. Prioritize only the primary image and lazy-load below-fold media and zoom assets. |
| NFR-03 · Load | Proposed staging fixture of 50,000 SKUs and 100 concurrent shoppers for 15 minutes. Require p95 catalog/search response ≤ 800 ms and internal checkout processing ≤ 1.5 s, excluding external provider wait. Unexpected server errors below 1%. |
| NFR-04 · Accessibility | Target WCAG 2.2 AA. Test keyboard, VoiceOver, TalkBack, visible focus, reduced motion, 200% text enlargement and contrast. Announce quantity, price and validation changes. Provide meaningful image alternatives and focus restoration after dialogs. |
| NFR-05 · Privacy and security | Require HTTPS, secure HttpOnly session cookies, CSRF protection, restrictive content policy, server-only secrets, request throttling and signed, expiring private asset access. Store no raw payment credentials. Redact logs and analytics. Configure retention and deletion by record type before launch. |
| NFR-06 · Continuity | Target 99.9% monthly storefront availability, recovery point ≤ 1 hour and recovery time ≤ 4 hours. Select a backup plan meeting these targets and demonstrate an isolated restore before launch and quarterly. Document deployment rollback and recovery owners. |
| NFR-07 · Discovery | Provide localized canonical URLs, alternate-language links, sitemap, breadcrumbs and accurate Product and Offer structured data. Exclude private routes, internal search and duplicate filter combinations from indexing. Publish ratings only when genuine. |
| NFR-08 · Analytics | Record search outcome, vehicle selection, fit result, product view, request, add to cart, checkout, purchase and refund. Deduplicate purchases by order ID. Exclude contact data and free-text requests. Respect consent settings. |

## 9. Release acceptance tests

Run automated unit tests for rules and totals, integration tests against isolated provider environments and Playwright journeys in CI. Include physical iOS Safari and Android Chrome devices, a lower-end Android phone, and desktop Chrome, Safari and Firefox. Test portrait and landscape at representative widths of 320, 360, 390, 430, 768 and 1280 CSS pixels.

| Test | Scenario and expected result | Coverage |
|---|---|---|
| T01 | In বাংলা at 320 px, open filters, select a product, go back, then fill checkout with keyboard visible. No clipped text or covered actions. List position and selections survive. | UX-01–12, NFR-04 |
| T02 | Search a hyphenated code with leading zeros. Exact result ranks first. Switch pack size and confirm image, unit, total and available stock all change together. | CAT-01–02, SRCH-01–02 |
| T03 | Two motorcycles share a model year but differ in displacement. Missing displacement stays unconfirmed. Matching engine shows verified fit. Excluded engine blocks purchase, including quick add. | FIT-01–03 |
| T04 | Add a car part, switch to a motorcycle and add a second part. Each line retains its own vehicle. A withdrawn fit rule triggers review before payment. | FIT-03, ORD-01 |
| T05 | Submit a no-result request with a photo. Another customer cannot access the image. An expired offer cannot bypass current pricing. | REQ-01, NFR-05 |
| T06 | Combine a delivery-only filter and pickup-only fuel. Checkout explains the conflict. Direct submission fails. After rule expiry pickup also fails. No charge or booking occurs. | FUL-01–05 |
| T07 | Complete the example basket as a guest. Verify ৳2,080 throughout. Change zone to one with a different fee. The old quote is rejected and a revised total needs approval. | ORD-02–05 |
| T08 | Two shoppers simultaneously buy the last unit. Only one obtains a hold. Expiry restores one unit even if the worker runs twice. | ORD-04 |
| T09 | Double-tap Pay, lose connectivity and reopen the page. Replay the payment event twice. Exactly one order, allocation and receipt exist. A wrong amount enters review. | UX-11, PAY-01, MSG-01 |
| T10 | Accept COD, simulate a courier timeout and retry. One shipment exists. Delivery, collection and settlement remain distinct. Refund one line and reject excess refund attempts. | PAY-02, ORD-06–07 |
| T11 | Attempt guest tracking by reference alone and a refund as a catalog editor. Both fail. Authorized actions produce audit records. | ACC-01–02, ADM-01–05 |
| T12 | Disable Resend in staging. The order still completes, queued mail retries after recovery and analytics records one purchase. Restore a backup and reconcile balances. | MSG-01, NFR-06, NFR-08 |

**Release gate** — supply test results, measured performance budgets, accessibility review, provider sandbox evidence, approved policy copy and a successful restore report. Resolve all critical defects and any failing P0 journey before launch. Keep unapproved fuel combinations inquiry-only.

## 10. Delivery sequence

1. **Catalog and mobile prototype** — agree on business defaults, import representative car, motorcycle and fluid SKUs, and validate home through checkout on real phones.
2. **Shopping and operations** — implement search, garage, compatibility, requests, admin permissions, inventory and zone rules. Test incomplete data and restricted baskets early.
3. **Transactions** — connect hosted payments, COD, courier, Resend and SMS. Exercise failure recovery, reconciliation and returns.
4. **Launch and measure** — complete release checks, monitor the first orders through delivery and review the first month of mobile and wrong-fit metrics before selecting P1 features.
