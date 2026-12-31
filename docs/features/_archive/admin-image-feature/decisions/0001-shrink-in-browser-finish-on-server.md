# 0001. The browser shrinks a photo, and the server makes the store's copy

- **Status:** accepted
- **Date:** 2026-12-27

## Context

Thy can choose photos of up to 10 MB (R5), but Vercel's functions accept at most [4.5 MB](https://vercel.com/docs/functions/limitations) per request and Next.js server actions [1 MB](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions) by default. Shoppers must get at most 300 KB, upright and with no location (R11, R12), and the server has to check for itself that the file is an image (R9).

## Decision

- **In the browser:** decode the photo, crop its center square, shrink it to at most 1000 px a side and send it as JPEG. The browser turns it upright while decoding. This needs no dependency and is also the preview.
- **On the server:** `sharp` decodes what arrives, which refuses anything that isn't an image, and writes a WebP of at most 1000 px with no metadata. It starts at quality 80 and drops to 60, 40, then 20 until the file is within 300 KB.

1000 px is about 1.7 times the product page's widest desktop image (under 600 px).

Measured 2026-12-27 with sharp on 1000 px images of random noise, which compress worse than real photos: the JPEG sent was 223 to 680 KB, under the 1 MB limit. The WebP reached 300 KB at quality 80, 60 and 20 for light, medium and heavy noise.

## Alternatives considered

- **Send the original through a server action:** a 10 MB photo is over Vercel's limit.
- **Upload the original straight from the browser to Blob, then process it:** a second route, short-lived upload tokens, and originals with their location sitting at public addresses.
- **Browser only, no `sharp`:** the server could check only the file's first bytes, and couldn't promise R12 for a request that bypasses the form.
- **Next.js or Vercel image optimization:** resizes per view and has its own free limits. One small file is enough for every place the store shows a photo.

## Consequences

- `sharp` becomes a direct dependency. Next.js already installs it, so nothing new is downloaded.
- The photo is compressed twice. At these sizes that should be hard to see, and step 5's visual check covers it.
- Thy's original isn't kept, so a larger size later means uploading again.
