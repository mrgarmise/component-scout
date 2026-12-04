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

Append only actual observations, deduplicate exact repeated records, and use the current data.json blob SHA to update the default branch. On conflict refetch and merge, never overwrite history. The dashboard ranks fresh in-stock complete quotes (verified before estimated), one unit for electronics and delivered $/kg for filament. Item pages show all observed offers and history, including incomplete and unavailable quotes. Charts plot daily minima separately by quote confidence, with quantity and total/normalized selectors. No invented history.

The first scheduled Scout ingestion and live Pages deployment must still be confirmed. A fresh repo intentionally starts with no price observations.

## Product thumbnails
Optional `thumbnail_url` on a catalog item or observation: public HTTPS URL of a representative product image (catalog) or exact listing image (observation). Verify the image corresponds to the SKU and can be accessed publicly; do not guess URLs, copy credentials or signed private URLs, or use misleading generic images. Omit if unavailable. The website prefers the offer image, then catalog image, then previously observed image, and finally a placeholder. External image hosts may block embedding.
