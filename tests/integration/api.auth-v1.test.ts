import "next/dist/server/node-environment-baseline";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { createRequestStoreForAPI } from "next/dist/server/async-storage/request-store";
import { createWorkStore } from "next/dist/server/async-storage/work-store";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import * as authRouteModule from "../../src/app/api/auth/[...nextauth]/route";
import {
  createAuthRouteHandlerV1,
  createUnavailableAuthHandlerV1,
} from "../../src/lib/auth/authRouteV1";
import { createAuthOptionsV1, resolveAuthEnvironmentV1 } from "../../src/lib/auth/authV1";

describe("Auth V1 App Router boundary", () => {
  it("exports only the canonical NextAuth route handlers", () => {
    expect(Object.keys(authRouteModule).sort()).toEqual(["GET", "POST", "runtime"]);
  });

  it("fails closed without exposing configuration details", async () => {
    const handler = createUnavailableAuthHandlerV1();
    const response = await handler(
      new Request("https://aes.example/api/auth/session")
    );
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(payload).toEqual({
      error: {
        code: "AUTH_UNAVAILABLE",
        message: "Authentication is not configured.",
      },
    });
    expect(JSON.stringify(payload)).not.toMatch(/GITHUB|SECRET|token|process\.env/i);
  });

  it.each([
    [undefined, ["github"]],
    ["synthetic_google-secret", ["github", "google"]],
  ] as const)("exposes exactly the configured NextAuth providers (%#)", async (googleSecret, ids) => {
    const resolution = resolveAuthEnvironmentV1({
      GITHUB_ID: "synthetic-github-id",
      GITHUB_SECRET: "synthetic-github-secret",
      NEXTAUTH_SECRET: "synthetic-auth-secret",
      NEXTAUTH_URL: "https://aes.example",
      GOOGLE_CLIENT_ID: "123456-example.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: googleSecret,
    }, "production");
    if (resolution.status !== "READY") throw new Error("Test configuration is invalid");
    const handler = createAuthRouteHandlerV1(createAuthOptionsV1(resolution.environment));
    const request = new NextRequest("https://aes.example/api/auth/providers", {
      headers: { host: "aes.example", "x-forwarded-proto": "https" },
    });
    const work = createWorkStore({
      page: "/api/auth/[...nextauth]/route",
      buildId: "test",
      previouslyRevalidatedTags: [],
      renderOpts: {
        cacheComponents: false,
        supportsDynamicResponse: true,
        experimental: { isRoutePPREnabled: false, authInterrupts: false },
        onClose: () => {},
        onAfterTaskError: undefined,
        waitUntil: undefined,
      },
    });
    const implicitTags = { tags: [], expirationsByCacheKind: new Map() };
    const store = createRequestStoreForAPI(request, request.nextUrl, implicitTags, undefined, undefined);
    const response = await workAsyncStorage.run(work, () =>
      workUnitAsyncStorage.run(store, () => handler(request, {
        params: Promise.resolve({ nextauth: ["providers"] }),
      }))
    );
    const providers = await response.json();

    expect(response.status).toBe(200);
    expect(Object.keys(providers)).toEqual(ids);
    for (const id of ids) {
      expect(providers[id]).toMatchObject({ id, type: "oauth" });
      expect(new URL(providers[id].callbackUrl).pathname).toBe(`/api/auth/callback/${id}`);
    }
    expect(JSON.stringify(providers)).not.toMatch(/synthetic|googleusercontent/);
  });
});
