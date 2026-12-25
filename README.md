# Motorbay

Motorbay is a bilingual Next.js storefront prototype for automotive and motorcycle parts in Bangladesh. It requires Node.js 24 or newer.

## Run locally

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Use `npm run build` to verify the production build.

The storefront starts with a sample catalog. Carts, favorites, reviews, and private order references stay in the browser. Catalog changes, inventory, new orders, staff sessions, and audit events use the server database. Checkout records a COD or pickup order without collecting money or contacting a carrier.

## Staff admin

Set `MOTORBAY_STAFF_PASSWORD` to a unique password of 14–128 characters in your local environment. Then provision an account from a trusted terminal:

```sh
npm run staff -- owner@example.com owner
```

Add the printed setup key to an authenticator as a time-based six-digit account, remove the password from the terminal environment, and sign in at [localhost:3000/admin](http://localhost:3000/admin). There are no default accounts. Running the command again on the same email resets the password and authenticator and revokes its sessions.

- `owner` can access all admin sections and the audit log.
- `catalog` can create, edit and publish products and variants.
- `operations` can adjust available stock and progress or cancel COD and pickup orders.
- `finance` can view the order queue.

The default database is `.motorbay/store.sqlite`. Use `MOTORBAY_DB_PATH` to point the app and provisioning command at the same persistent storage. Keep the database and its backups private. For a production deployment, use HTTPS so the staff cookie is secure. For a local HTTP smoke test with `next start` only, set `MOTORBAY_SECURE_COOKIE=false`.

This implementation runs on a single Node.js server with SQLite. MongoDB Atlas, live fulfillment, payment reconciliation, CSV import, and hosted media are separate SRS release work.

### Vercel deployments

On Vercel, Motorbay serves the bundled sample catalog and browser cart. Checkout, order API requests and the staff panel are unavailable until a durable storage backend is implemented and configured. Vercel's function filesystem is read-only outside temporary instance-local storage. Do not use `MOTORBAY_DB_PATH` with `/tmp` as an order database. For all workflows today, run on a Node.js host with a persistent volume.
