# Component Scout

Static, subscription-free procurement dashboard. Enable Pages in **Settings → Pages → Deploy from a branch → main → /(root)**. The application reads data.json; no backend, credentials or external JavaScript dependencies are required.

## Data contract (v1)

data.json contains projects, items and an append-only observations array. Keep existing catalog entries and observations when appending. Each observation must have:
- item_id: existing catalog ID
- checked_at: ISO 8601 UTC timestamp of actual lookup
- seller, variant: exact seller and SKU/variant/package description
- url: direct HTTPS product/purchase listing
- quantity: positive count of units/packages
- kg: total net filament weight in kg, null for electronics
- subtotal, shipping, tax, fees: nonnegative USD amounts for the entire quoted quantity, or null if unknown. Zero only if confirmed or explicitly estimated as zero.
- stock: in_stock, preorder, backorder, out_of_stock, or unknown
- quote_status: verified (complete non-purchase checkout/delivered quote), estimated (complete quote using documented assumptions), or incomplete
- delivery: stated delivery/lead time or null
- notes: source details, conditional discounts, assumptions and tax basis. No personal address, account details, payment info, or credentials.

Total = subtotal + shipping + tax + fees; never fill unknown values with zero. Record shipping and tax estimates explicitly and distinguish them from confirmed checkout costs. If unavoidable costs cannot be determined, leave null and mark incomplete. Use US delivery tax estimates for the destination region without publishing an exact address. No purchase or checkout submission. Do not publish personal information.

Append only actual observations, deduplicate exact repeated records, and use the current data.json blob SHA to update the default branch. On conflict refetch and merge, never overwrite history. The dashboard ranks fresh in-stock complete quotes (verified before estimated), one unit for ordinary electronics, delivered $/camera across all pack sizes for camera-basis items, and delivered $/kg for filament. When no fresh in-stock delivered total exists, the dashboard shows a clearly labeled advertised-price fallback (availability preferred, then price); it is never counted as a verified deal. Item pages show all observed offers and history, including incomplete and unavailable quotes. Charts plot Eastern-time morning and evening minima separately by quote confidence, with quantity and total/normalized selectors. No invented history.

The first scheduled Scout ingestion and live Pages deployment must still be confirmed. A fresh repo intentionally starts with no price observations.

## Product thumbnails
Optional `thumbnail_url` on a catalog item or observation: public HTTPS URL of a representative product image (catalog) or exact listing image (observation). Verify the image corresponds to the SKU and can be accessed publicly; do not guess URLs, copy credentials or signed private URLs, or use misleading generic images. Omit if unavailable. The website prefers the offer image, then catalog image, then previously observed image, and finally a placeholder. External image hosts may block embedding.

## Research coverage and shipping verification

Each Scout run appends a record to optional top-level `research_runs` in data.json, preserving existing entries. A record has `checked_at` (ISO UTC), optional `notes`, and `sources` (array of objects with `store`, `scope` (items or category searched), `status` (checked, partial, blocked, not_attempted), `method` (direct store, site-restricted search, general search, cart estimator, etc.), `offers_recorded` (nonnegative integer or null), `quote_attempts` (nonnegative integer or null), `notes`). Record actual access and results, including failed attempts; never imply a blocked store was searched exhaustively. No personal information or destination ZIP in public notes, URL query parameters, or other fields. Deduplicate identical run records; on conflict refetch and preserve both arrays.

For known listings, revisit sellers directly when possible; independently discover substitutes and new sellers. For price verification, check product shipping details, shipping policy, public calculator, then anonymous cart and non-binding shipping/tax estimator if available and necessary. Use the user's privately supplied destination ZIP only in retailer quote tools; do not publish it. Stop before any order placement, payment, or account creation; do not change a signed-in personal cart. If exact costs cannot be obtained, use documented, defensible estimates and label them; leave unknowable costs null. Record observed stock and exact variant, and verify marketplace seller quality, minimum order, coupon and delivery conditions. Never bypass access restrictions.

## Camera quantity normalization

For catalog items with `basis: "camera"`, `quantity` is the total number of complete compatible camera kits in the quoted order (not the number of multipacks). Subtotal, shipping, tax and fees cover that entire order. For example a two-pack has quantity 2, two five-packs have quantity 10. Record pack count and contents in variant/notes. The dashboard compares total delivered cost divided by quantity, retains the entire order price and plots per-camera history by default. Search singles and multipacks; never treat programmer-only or sensor-only listings as complete camera kits. The legacy catalog ID `esp32-cam-five-pack` now denotes any quantity of complete OV2640 ESP32-CAM + USB programmer kits. Its target is $4 per camera delivered; business-only prices are excluded.
