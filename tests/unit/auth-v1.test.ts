import { describe, expect, it } from "vitest";
import type { Account, Profile, Session } from "next-auth";
import type { JWT } from "next-auth/jwt";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AccountControl } from "../../src/components/auth/AccountControl";
import {
  authUserFromSessionV1,
  createAuthOptionsV1,
  projectPublicSessionV1,
  resolveAuthEnvironmentV1,
  safeAuthRedirectV1,
} from "../../src/lib/auth/authV1";
import { isOwnerIdV1, ownerIdFromProviderSubjectV1 } from "../../src/lib/auth/ownerIdentityV1";

const COMPLETE_ENVIRONMENT = {
  GITHUB_ID: "github-client-id",
  GITHUB_SECRET: "github-client-secret",
  NEXTAUTH_SECRET: "next-auth-secret-with-sufficient-entropy",
  NEXTAUTH_URL: "https://aes.example",
} as const;

const GOOGLE_ENVIRONMENT = {
  GOOGLE_CLIENT_ID: "123456-example.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "synthetic_client-secret",
} as const;
const SESSION: Session = { expires: "2099-01-01T00:00:00.000Z" };

function optionsFor(source: Record<string, string | undefined>) {
  const resolution = resolveAuthEnvironmentV1(source, "production");
  if (resolution.status !== "READY") throw new Error("Test configuration is invalid");
  return createAuthOptionsV1(resolution.environment);
}

describe("Auth V1 environment boundary", () => {
  it("requires every production secret and has no source fallback", () => {
    for (const missing of Object.keys(COMPLETE_ENVIRONMENT)) {
      const source = { ...COMPLETE_ENVIRONMENT, [missing]: undefined };
      const result = resolveAuthEnvironmentV1(source, "production");
      expect(result.status).toBe("UNAVAILABLE");
      if (result.status === "UNAVAILABLE") expect(result.missing).toContain(missing);
    }
  });

  it("accepts only an origin-only HTTPS production URL", () => {
    expect(resolveAuthEnvironmentV1(COMPLETE_ENVIRONMENT, "production").status).toBe(
      "READY"
    );
    for (const nextAuthUrl of [
      "http://aes.example",
      "https://aes.example/auth",
      "https://aes.example?wildcard=true",
      "not-a-url",
    ]) {
      const result = resolveAuthEnvironmentV1(
        { ...COMPLETE_ENVIRONMENT, NEXTAUTH_URL: nextAuthUrl },
        "production"
      );
      expect(result.status).toBe("UNAVAILABLE");
      if (result.status === "UNAVAILABLE") expect(result.invalid).toContain("NEXTAUTH_URL");
    }
  });

  it.each([
    {},
    { GOOGLE_CLIENT_ID: GOOGLE_ENVIRONMENT.GOOGLE_CLIENT_ID },
    { GOOGLE_CLIENT_SECRET: GOOGLE_ENVIRONMENT.GOOGLE_CLIENT_SECRET },
    { ...GOOGLE_ENVIRONMENT, GOOGLE_CLIENT_SECRET: "   " },
    { ...GOOGLE_ENVIRONMENT, GOOGLE_CLIENT_SECRET: "not a secret" },
    { ...GOOGLE_ENVIRONMENT, GOOGLE_CLIENT_ID: "https://example.com/wrong-id" },
  ])("keeps GitHub enabled when the optional Google pair is unavailable (%j)", (google) => {
    expect(optionsFor({ ...COMPLETE_ENVIRONMENT, ...google }).providers.map(({ id }) => id))
      .toEqual(["github"]);
  });

  it("registers Google with OpenID sign-in scopes and no automatic linking", () => {
    const options = optionsFor({ ...COMPLETE_ENVIRONMENT, ...GOOGLE_ENVIRONMENT });
    expect(options.providers.map(({ id }) => id)).toEqual(["github", "google"]);
    expect(options.providers[1]).toMatchObject({
      idToken: true,
      checks: ["pkce", "state"],
      authorization: { params: { scope: "openid email profile" } },
    });
    expect(options.providers[1]).not.toHaveProperty("allowDangerousEmailAccountLinking", true);
    expect(options.adapter).toBeUndefined();
  });
});

describe("Auth V1 identity and public session", () => {
  const jwt = optionsFor({ ...COMPLETE_ENVIRONMENT, ...GOOGLE_ENVIRONMENT }).callbacks!.jwt!;
  const previous = { ownerId: "github:000123", email: "person@example.com" };
  const user = { id: "unused-user-id", email: previous.email };
  const github: Account = { type: "oauth", provider: "github", providerAccountId: "000123" };
  const google: Account = { type: "oauth", provider: "google", providerAccountId: "000123" };

  it("keeps the exact legacy GitHub subject and gives the same Google subject a different owner", async () => {
    const token = { email: previous.email };
    const githubOnlyJwt = optionsFor(COMPLETE_ENVIRONMENT).callbacks!.jwt!;
    expect(await githubOnlyJwt({ token, user, account: github, trigger: "signIn" }))
      .toEqual(previous);
    const googleToken = await jwt({
      token: previous, user, account: google, profile: { sub: "000123" }, trigger: "signIn",
    });
    expect(authUserFromSessionV1(projectPublicSessionV1(SESSION, googleToken)))
      .toEqual({ ownerId: "google:000123", email: previous.email });
  });

  it("preserves valid existing JWTs and ignores identity injected into client session updates", async () => {
    expect(await jwt({ token: previous, user, account: null })).toEqual(previous);
    expect(await jwt({
      token: previous, user, account: null, trigger: "update",
      session: { user: { ownerId: "google:000123" } },
    })).toEqual(previous);
  });

  it("clears any previous identity on missing, unsupported, or malformed sign-in accounts", async () => {
    const invalid: [Account | null, Profile?][] = [
      [null],
      [{ ...github, provider: "unknown" }],
      [{ ...github, type: "credentials" }],
      [{ ...github, providerAccountId: "000123\n" }],
      [{ ...google, providerAccountId: "person@example.com" }, { sub: "person@example.com" }],
      [google, { sub: "another-subject" }],
      [google],
    ];
    for (const [account, profile] of invalid) {
      const token = await jwt({ token: previous, user, account, profile, trigger: "signIn" });
      expect(token).not.toHaveProperty("ownerId");
      expect(projectPublicSessionV1(SESSION, token)).toEqual(SESSION);
    }
    const githubOnlyJwt = optionsFor(COMPLETE_ENVIRONMENT).callbacks!.jwt!;
    expect(await githubOnlyJwt({
      token: previous, user, account: google, profile: { sub: "000123" }, trigger: "signIn",
    })).toEqual({});
  });

  it("enforces exact provider namespaces and subject lengths without normalizing identities", () => {
    expect(ownerIdFromProviderSubjectV1("github", "0".repeat(20))).toBe(`github:${"0".repeat(20)}`);
    expect(ownerIdFromProviderSubjectV1("github", 123)).toBeNull();
    expect(ownerIdFromProviderSubjectV1("google", "Subject-ID_9")).toBe("google:Subject-ID_9");
    expect(isOwnerIdV1(`google:${"A".repeat(255)}`)).toBe(true);
    for (const ownerId of [
      null, "google:", "Google:123", "google:a:b", "google:a.b", "google:ä",
      "google:123\n", " github:123", "github:123 ", "github:abc", "github:１２３",
      `github:${"9".repeat(21)}`, `google:${"A".repeat(256)}`,
    ]) {
      expect(isOwnerIdV1(ownerId)).toBe(false);
      expect(projectPublicSessionV1(SESSION, { ownerId: ownerId as string })).toEqual(SESSION);
    }
  });

  it("projects only approved display fields and never leaks OAuth tokens", () => {
    const inputSession: Session = {
      expires: "2099-01-01T00:00:00.000Z",
      user: { ownerId: "github:123456", name: "Octo User" },
    };
    const token: JWT = {
      ownerId: "github:123456",
      name: "Octo User",
      email: "octo@example.com",
      picture: "https://avatars.githubusercontent.com/u/123456",
      access_token: "must-not-leak",
      refresh_token: "must-not-leak",
    };
    const projected = projectPublicSessionV1(inputSession, token);

    expect(projected).toEqual({
      expires: inputSession.expires,
      user: {
        ownerId: "github:123456",
        name: "Octo User",
        email: "octo@example.com",
        image: "https://avatars.githubusercontent.com/u/123456",
      },
    });
    expect(JSON.stringify(projected)).not.toMatch(/access_token|refresh_token|must-not-leak/);
    expect(authUserFromSessionV1(projected)).toEqual({
      ownerId: "github:123456",
      displayName: "Octo User",
      email: "octo@example.com",
      image: "https://avatars.githubusercontent.com/u/123456",
    });
  });

  it("rejects sessions without a valid provider-bound owner", () => {
    expect(authUserFromSessionV1(null)).toBeNull();
    expect(
      authUserFromSessionV1({
        expires: "2099-01-01T00:00:00.000Z",
        user: { ownerId: "email:octo@example.com" },
      })
    ).toBeNull();
  });
});

describe("Auth V1 NextAuth configuration", () => {
  it("uses one GitHub provider, JWT sessions, secure cookies, and same-origin redirects", () => {
    const resolution = resolveAuthEnvironmentV1(COMPLETE_ENVIRONMENT, "production");
    expect(resolution.status).toBe("READY");
    if (resolution.status !== "READY") return;

    const options = createAuthOptionsV1(resolution.environment);
    expect(options.providers.map(({ id }) => id)).toEqual(["github"]);
    expect(options.session?.strategy).toBe("jwt");
    expect(options.useSecureCookies).toBe(true);
    expect(options.secret).toBe(COMPLETE_ENVIRONMENT.NEXTAUTH_SECRET);
    expect(
      safeAuthRedirectV1("/saved", COMPLETE_ENVIRONMENT.NEXTAUTH_URL)
    ).toBe("https://aes.example/saved");
    for (const target of [
      "https://attacker.example/steal", "//attacker.example/steal",
      "http://aes.example/saved", "https://attacker@aes.example/saved",
      "blob:https://aes.example/payload",
    ]) {
      expect(safeAuthRedirectV1(target, COMPLETE_ENVIRONMENT.NEXTAUTH_URL))
        .toBe("https://aes.example/");
    }
  });

  it("renders bounded signed-out and signed-in account controls", () => {
    const signedOut = renderToStaticMarkup(
      createElement(AccountControl, { authUser: null })
    );
    expect(signedOut).toContain("Sign in to save");

    const signedIn = renderToStaticMarkup(
      createElement(AccountControl, {
        authUser: {
          ownerId: "github:123456",
          displayName: "Octo Test User",
          email: "octo@example.com",
          image: "https://avatars.githubusercontent.com/u/123456",
        },
      })
    );
    expect(signedIn).toContain("Octo Test User");
    expect(signedIn).toContain("Sign out");
    expect(signedIn).not.toContain("github:123456");
    expect(signedIn).not.toMatch(/access_token|refresh_token/i);
  });
});
