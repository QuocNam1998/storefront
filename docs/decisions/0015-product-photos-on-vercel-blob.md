# 0015. Product photos on Vercel Blob, never overwritten or deleted

- **Status:** accepted
- **Date:** 2026-12-27
- **Raised by:** admin-image-feature

## Context

Thy uploads product photos from the admin pages. integrate-real-service rules out keeping the files in the database, and Vercel's functions have no disk that lasts, so they need object storage. It has to be free at demo traffic (admin-image-feature R17), and its host has to join `TRUSTED_IMAGE_HOSTS` (integrate-real-service R21).

Vercel Blob's free limits, checked 2026-12-27 on [its pricing page](https://vercel.com/docs/vercel-blob/usage-and-pricing): 1 GB of storage, 10 GB of transfer, 10,000 simple operations and 2,000 advanced operations (an upload is one) a month. Going over cuts off access to Blob for 30 days, with no charge.

Against the store: 24 photos of at most 300 KB are 7.2 MB. Storage holds over 3,000 photos of that size, and 10 GB of transfer is about 1,400 visitors a month each loading every photo with nothing cached.

Preview deployments read a copy of the production database, so they hold the addresses of production's photos.

## Decision

- **One public Vercel Blob store**, connected to the Vercel project's Production environment only. Previews show production's photos but can't save new ones.
- **The [`@vercel/blob`](https://vercel.com/docs/vercel-blob/using-blob-sdk) client**, called only from server code. It reads its credentials from the settings Vercel adds.
- **A photo's file is never changed.** Its name comes from its content (`products/<sha-256>.webp`), so a new photo has a new address and no browser or CDN shows an old copy in its place. Files are cached for a year. Saving the same photo again writes the same file.
- **Replaced and removed photos' files are kept.** Only the product's address changes.
- **The store's host is listed exactly** in `TRUSTED_IMAGE_HOSTS`, not as "any Vercel Blob store", which anyone can have.

## Alternatives considered

- **Cloudflare R2 or another S3-style store:** larger free limits, but another account, more secrets, and a larger client or hand-written request signing. The database keeps full addresses, so the store can move later.
- **Postgres:** ruled out by integrate-real-service, and it would spend Neon's 5 GB of monthly transfer on images.
- **Files in the repo under `public/`:** needs a developer and a deploy for each photo.
- **Deleting replaced files:** saves a few hundred kilobytes each, but pages already open would lose their photo, and any later code that deletes from a preview could remove a photo production still uses.

## Consequences

- David creates the store once and adds its host to the list. Until then, saving a photo fails with the form's usual message.
- Blob has no local version. Browser tests use a small stand-in server, reached through the client's `VERCEL_BLOB_API_URL` setting. That setting isn't in the documentation pages we read, so a client upgrade could break the tests, though not the store.
- Saving photos in local development needs a separate development store in `.env.local`. Never use production's.
- Unused files build up. At 300 KB each it takes over 3,000 to fill the free storage.
- If the limits are passed, photos fall back to the placeholder (integrate-real-service R22) and the rest of the store keeps working.
