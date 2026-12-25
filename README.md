# Asharfi Perfumes — Attar & Perfumer

Standalone Asharfi Perfumes storefront with matching animated header and footer marks, a moving fragrance illustration, animated scent-note rows, compact product cards, product details, search, category filters, price sorting, saved products and a shopping bag. The four products and prices are illustrative. The original cinematic reference frames retain their original bottle label.

The floating WhatsApp button opens a chat with +91 82871 55155. Checkout remains a sample flow and does not process payments or submit orders.

## Preview locally

Open `index.html` in a browser, or serve this folder with any static file server. The site has no build step or runtime dependencies. Keep `assets/frames/` beside the HTML, CSS, and JavaScript files.

## Publish

The `selvaren` folder is the deployable site root. Import this folder into a static hosting provider such as Netlify or Vercel, use the default static settings, and publish. No environment variables are required. All frame paths are relative, so the site can also live under a subpath.

## Included

- Responsive editorial layout with a translucent glass header 20% taller than before, a continuously illuminated SÉLVARÉN wordmark, and Home/The Fragrance/The Notes/Craftsmanship/Story navigation, organized in an Explore/Follow/Visit footer.
- Three product cards with bottle imagery, 50 ml and 100 ml size options, price updates, and add-to-bag actions. The shopping bag supports quantity changes, removal, subtotal calculation, and browser-local persistence.
- Responsive checkout form with basic delivery details and a sample order confirmation. Payment processing and shipping fulfillment are not connected.
- The 300-frame bottle animation is the opening hero visual, with a slow gold orbit and a brighter amber backdrop. It is scrubbed across a long pinned scroll, eases between frame targets, reverses with scroll direction, prioritizes nearby frames, and uses a reduced-motion fallback.
- Expanded fragrance storytelling, including a three-part accord section for rosewood/cardamom, oud/sandalwood/vetiver, and tonka/amber.
- Original 300 JPEG source frames in `assets/frames/` (about 36.7 MB). The frame display uses a centered editorial crop to keep the composition focused on the bottle and outside-edge artefacts out of view; source frames are preserved as supplied.
- Fragrance description and note references based on the official [TOM FORD BEAUTY Oud Wood page](https://www.tomfordbeauty.com/products/oud-wood-eau-de-parfum).
- Keyboard-operable mobile menu, semantic landmarks, focusable links, and concept/brand ownership disclosure.

## Portfolio card suggestion

- **Project:** SÉLVARÉN
- **Category:** Luxury Perfume / 3D Product Animation
- **Description:** An immersive fragrance experience featuring cinematic product visuals, scroll-driven bottle animation, and sculptural liquid-gold effects.
- **Button:** VIEW LIVE DEMO

Add the published URL and a desktop screenshot after deployment. The Rank Right project was not present in this workspace, and no live URL has been created here.
