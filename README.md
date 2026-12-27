# Motorbay

Motorbay is a bilingual Next.js storefront for automotive and motorcycle parts in Bangladesh. It requires Node.js 24 or newer.

## Run locally

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Without a database connection the storefront displays the bundled sample catalog. Configure a MongoDB replica set or an Atlas cluster to enable checkout and staff admin. Use a separate database for development.

## Connect Atlas to Vercel

1. In Atlas, grant the database user `readWrite` on the Motorbay database and allow connections from the deployment and the trusted machine used to create staff accounts.
2. In the Motorbay Vercel project's Environment Variables, add a **sensitive** `MONGODB_URI` to Production. Use the Atlas driver URI with the database username and percent-encoded password. Set `MONGODB_DB` to `motorbay` if you want the default database explicitly. Use a separate database for Preview if you enable checkout there.
3. Redeploy. Motorbay creates its indexes and seeds the starter catalog on first access. Subsequent starts preserve product edits. Check that `/admin` displays Staff sign-in.

Keep credentials out of Git, client-side environment variables, and chat. The earlier SQLite files are untouched. Existing SQLite orders and accounts require a separate migration if they need to be retained.

## Create the first staff account

On a trusted computer with Atlas access, set the same `MONGODB_URI` and `MONGODB_DB` as Vercel in a private `.env.local` or in your shell environment. Set `MOTORBAY_STAFF_PASSWORD` to a unique password of 14–128 characters for the provisioning command.

```sh
npm run staff -- owner@example.com owner
```

Replace the example address with your email. Add the printed setup key to an authenticator as a time-based, six-digit account. Keep that key private and remove the password from your environment after setup. Sign in at the deployed site's `/admin` route with your email, password and current authenticator code.

There are no default accounts. The optional `--reset` flag rotates an existing account's password and authenticator key and revokes its sessions. For a local HTTP smoke test with `next start` only, set `MOTORBAY_SECURE_COOKIE=false`.

- `owner` can access all admin sections and the audit log.
- `catalog` can create, edit, and publish products and variants.
- `operations` can adjust stock and process COD and pickup orders.
- `finance` can view the order queue.

Carts, favorites, reviews, and private order references stay in the browser. Catalog changes, stock, new orders, staff sessions, and audit events are stored in MongoDB. Checkout records COD or pickup orders. Live fulfillment, payment reconciliation, CSV import, and hosted media are separate SRS release work.
