# LizardCam: complete 940 nm Wi-Fi camera packages

**Active buying priority:** get one usable camera moving this week. For the Dec 6, 2026 request, favor a verified delivery or pickup by Fri Dec 11, Eastern time. After that date, this remains the primary LizardCam requirement until the owner changes it. Do not assume an order was placed.

## What counts

- One complete local-Wi-Fi camera path: a documented 940 nm-capable camera, actual 940 nm LED illumination (built in or separately included in the bill of materials), adequate power and cabling, and a supported local video path to the existing observatory. Do not require a new cloud subscription. Document whether setup needs an app, account or firmware.
- Search by capability, not by a fixed SKU list. Prefer simple ESP32 setups. Raspberry Pi is an equal search lane if readily available. Do not make thermal imaging, 5 MP, PoE, multiple cameras or peripheral sensors prerequisites. A turnkey local camera can be labeled as a non-ESP32/Pi fallback, separate from the requested shortlist.
- Do not treat a generic “IR” claim, an 850 nm lamp, a bare sensor, or a Wi-Fi-only camera as a complete match. Check field of view, close focus, accessible IR control and glass reflection risk. Prefer placing the camera/light outside the enclosure for bench validation; do not claim that a wavelength proves animal safety.

## Search lanes

1. **All-in-one ESP32-S3:** [DFRobot DFR1154](https://www.dfrobot.com/product-2899.html) is a starting point, not an exclusive SKU. Camera and four 940 nm LEDs are onboard; account for a USB-C data cable and 5 V USB supply, or explicitly mark them reusable. The included Gravity cable is not a USB programming cable. Verify the local streaming firmware path, not just Wi-Fi.
2. **Reuse ESP32:** evaluate an already purchased ESP32-CAM or XIAO ESP32-S3 Sense only if the exact existing board/camera is established. Price the missing connector-compatible NoIR camera, documented 940 nm LED illuminator and appropriate driver or power supply, programming interface and cabling. Check standalone 940 nm sensitivity and close-range illumination on the bench.
3. **Raspberry Pi:** Zero 2 W or a compatible spare Pi, matching NoIR camera (e.g. [Camera Module 3 NoIR](https://www.raspberrypi.com/documentation/accessories/camera-module-3.html)), correct CSI cable for the board, documented 940 nm LED light and its supply, Pi power, microSD and any required mounting. NoIR alone is not illumination. Show full buy-from-scratch and reuse totals separately, only mark confirmed owned parts as reusable.
4. **Clearly separate turnkey fallback:** e.g. [Tapo C120](https://www.tp-link.com/us/home-networking/cloud-camera/tapo-c120/) with selectable 940 nm and [local RTSP/ONVIF](https://www.tp-link.com/us/support/faq/2680/); requires Tapo app for setup, does not replace the requested ESP32/Pi work, and close-focus suitability still requires testing.

## Quote and publication rules

- Lead with which package can actually arrive soonest. For each recipe record seller and exact links per required component, counted and missing parts, current availability, latest arrival across all components, item subtotal, shipping, tax, other required fees and separate shipping if split across stores. Unknown costs stay unknown. Use destination only inside a permitted nonbinding quote and never publish it. Label any estimates and do not equate “ships immediately” with an arrival date.
- Use catalog item `lizardcam-940-wifi-package` for an exact sold-as-one complete package, including the necessary power/connection parts. For assembled or reuse baskets, report each retail component and the arithmetic as a recipe in the run report. Never publish a multi-seller basket as if it were a single listing. Publish supported observations on existing catalog items via the same deterministic Scout runner; preserve all earlier research and sourcing restrictions.
- Purchase nothing. Stop before order submission and do not sign in, subscribe, or work around retailer restrictions.
