# AES-09AB authentication and research handoff

## OAuth provider configuration

NextAuth.js v4 uses JWT sessions. The existing required server variables are `GITHUB_ID`, `GITHUB_SECRET`, `NEXTAUTH_SECRET`, and `NEXTAUTH_URL`. Use an HTTPS origin for production. Local development can also use HTTP on `localhost` or `127.0.0.1`. HTTPS uses secure session cookies. Keep the same secret when rolling out the change so valid existing JWTs remain readable.

Google additionally requires `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The resolver trims surrounding whitespace, accepts a Web OAuth client ID ending in `.apps.googleusercontent.com`, and accepts a nonempty client secret made of ASCII letters, digits, underscores, and hyphens. A missing or malformed value leaves Google out of `GET /api/auth/providers`. GitHub continues to use its existing configuration. Local syntax validation cannot establish whether the client exists, its secret is active, or its redirect URI is authorized.

Create an OAuth client of type **Web application** in Google Cloud, configure the OAuth consent screen and intended audience, and add test users while an external app is in Testing. Each environment needs its exact authorized redirect URI, `<NEXTAUTH_URL origin>/api/auth/callback/google`. For example, `http://localhost:3000/api/auth/callback/google` can be used for a local OAuth client. Use the intended environment's server-side secret storage to provide the credentials. The integration requests only `openid email profile` for sign-in and account display. Real sign-in verification requires a configured client and a browser session.

## Ownership and database migration

The owner is the authenticated provider account. GitHub retains its exact 1–20 digit subject, including leading zeroes, under `github:`. Google uses the verified OpenID Connect subject under `google:`, with a case-sensitive 1–255 character ASCII subject containing letters, digits, underscores, or hyphens. The callback checks that the Google provider account ID matches the ID token subject. An invalid account reaching the JWT callback yields an unauthenticated session. A client-side session update cannot set the owner. Email, display name, and avatar are display fields.

Each provider sign-in represents a separate account, including when both providers return the same email. A future linking flow could require fresh authentication with both provider accounts and explicit user confirmation. AES-09AB enables neither automatic email linking nor account merging.

Apply [migration 0004](../migrations/0004_provider_scoped_owner_ids.sql) after migrations 0001–0003 on the intended database before Google is enabled for Saved Analysis and Procedure Log. The transaction expands the two owner constraints and validates them against the existing rows. It changes no stored owner values, record formats, or owner-scoped indexes. Both repositories match the entire owner ID for list, lookup, and delete.

## AES-09C frontend integration

1. Discover available sign-in providers with NextAuth v4's `getProviders()`, which reads `GET /api/auth/providers`. Only offer entries returned by that contract. Show Google only when its entry is present.
2. Replace direct GitHub actions in AccountControl and the save flows with one provider chooser. Use `signIn(providerId, { callbackUrl })` with a confirmed same-origin return path. The server redirect callback also enforces the application origin and rejects URLs carrying credentials.
3. Keep guest evaluation and navigation available if the user dismisses the chooser or authentication is unavailable. Require sign-in for the existing saved-data operations.
4. Localize provider labels, chooser and account actions, and guest, loading, error, and unavailable states. Explain that each provider has its own saved analyses and procedure logs.
5. Integrate after AES-08 before removing the public Research and Benchmark routes and links.

## Research evidence and public history

The private `AES_Research_Evidence_07BC.zip` comes from baseline `46ca921c598bed1f13773d77776566e111a0fb12`. The archived benchmark evidence matches artifact commit `c2bba6d04a4d1bb08ff5aa36bb20537d578973e9` and identifies measured source `fc85fd7310ab9994e019ef32f5fba31de35213f8`. Its manifest records the SHA-256 and byte size of each archive payload. The embedded README explains how to verify the evidence and reproduce the benchmark in an isolated checkout.

Generate and verify the ZIP from a clone containing the pinned commits and this branch:

```sh
python3 scripts/aes_export_research.py /tmp/AES_Research_Evidence_07BC.zip
python3 scripts/aes_export_research.py --verify /tmp/AES_Research_Evidence_07BC.zip
```

Removing the public routes changes what a subsequent version of the product serves. Historical commits in the public repository and older public deployments remain accessible according to their own visibility and retention settings.
