# AES internal Scanner review — not a public release

This disposable branch is based on PR #34 at 5f1aa3c9a99a20893ca6d26a1cd5485fa0499f84.
Only an authenticated, access-restricted Vercel Preview is authorized.
The build is restricted to VERCEL_ENV=preview and the exact dedicated branch.
It stages the existing model from its pinned historical Git revision, verifies
the pinned size and SHA-256 using the existing stage script and Next config,
and enables automatic loading. No new model binary is committed.
Keep Vercel Authentication enabled; grant access to named development-team
members only. Do not create unrestricted share links, disable protection,
assign a public domain, or merge/promote this branch to production.
The owner confirms model use and distribution authorization. Corresponding
Source and license-scope review remain unresolved; internal review does not
constitute legal clearance or waive applicable license obligations.
The model notices and existing public-model-disabled release remain unchanged.
