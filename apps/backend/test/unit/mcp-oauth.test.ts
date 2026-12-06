import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import {
  displayPrefix,
  generateToken,
  hashSecret,
  isAllowedRedirectUri,
  mcpResourceUrl,
  parseScope,
  redirectUriMatches,
  resourceMatches,
  tokenType,
  verifyPkce,
  withParams,
} from "../../dist/mcp/oauth/oauth-utils.js";

const challengeFor = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

describe("MCP tokens", () => {
  it("generates prefixed, distinct tokens and recognises their type", () => {
    const a = generateToken("personal");
    const b = generateToken("personal");
    assert.match(a, /^agsk_[A-Za-z0-9_-]{43}$/);
    assert.notEqual(a, b);
    assert.equal(tokenType(a), "personal");
    assert.equal(tokenType(generateToken("access")), "access");
    assert.equal(tokenType(generateToken("refresh")), "refresh");
    assert.equal(tokenType(generateToken("code")), "code");
    assert.equal(tokenType("agsk_short"), null);
    assert.equal(tokenType("Bearer whatever"), null);
  });

  it("hashes with SHA-256 and shows only a short prefix", () => {
    const t = generateToken("personal");
    assert.equal(hashSecret(t), createHash("sha256").update(t).digest("hex"));
    assert.equal(displayPrefix(t).length, 12);
    assert.ok(t.startsWith(displayPrefix(t)));
  });
});

describe("PKCE (S256)", () => {
  const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";

  it("accepts the matching verifier", () => {
    assert.equal(verifyPkce(verifier, challengeFor(verifier)), true);
    // RFC 7636 appendix B example.
    assert.equal(verifyPkce(verifier, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"), true);
  });

  it("rejects a wrong, short or malformed verifier or challenge", () => {
    assert.equal(verifyPkce(verifier + "x", challengeFor(verifier)), false);
    assert.equal(verifyPkce("tooshort", challengeFor("tooshort")), false);
    assert.equal(verifyPkce(verifier, "not-a-challenge"), false);
    assert.equal(verifyPkce(verifier, verifier), false); // "plain" method isn't allowed
  });
});

describe("redirect URIs", () => {
  it("allows https, loopback http and app schemes", () => {
    assert.equal(isAllowedRedirectUri("https://claude.ai/api/mcp/auth_callback"), true);
    assert.equal(isAllowedRedirectUri("http://localhost:6274/oauth/callback"), true);
    assert.equal(isAllowedRedirectUri("http://127.0.0.1:33418/callback"), true);
    assert.equal(isAllowedRedirectUri("cursor://anysphere.cursor-retrieval/oauth/callback"), true);
  });

  it("refuses plain http elsewhere, dangerous schemes, fragments and credentials", () => {
    assert.equal(isAllowedRedirectUri("http://evil.example/callback"), false);
    assert.equal(isAllowedRedirectUri("javascript:alert(1)"), false);
    assert.equal(isAllowedRedirectUri("data:text/html,hi"), false);
    assert.equal(isAllowedRedirectUri("https://app.example/cb#frag"), false);
    assert.equal(isAllowedRedirectUri("https://user:pw@app.example/cb"), false);
    assert.equal(isAllowedRedirectUri("not a url"), false);
  });

  it("matches exactly, except any port on loopback", () => {
    const registered = ["https://app.example/cb", "http://127.0.0.1:1234/callback"];
    assert.equal(redirectUriMatches(registered, "https://app.example/cb"), true);
    assert.equal(redirectUriMatches(registered, "https://app.example/cb/"), false);
    assert.equal(redirectUriMatches(registered, "https://app.example/other"), false);
    assert.equal(redirectUriMatches(registered, "http://127.0.0.1:5555/callback"), true);
    assert.equal(redirectUriMatches(registered, "http://127.0.0.1:5555/elsewhere"), false);
    assert.equal(redirectUriMatches(registered, "http://localhost:5555/callback"), false);
  });

  it("adds parameters, keeping existing ones", () => {
    const url = new URL(withParams("https://app.example/cb?x=1", { code: "abc", state: "s t", skipped: undefined }));
    assert.equal(url.searchParams.get("x"), "1");
    assert.equal(url.searchParams.get("code"), "abc");
    assert.equal(url.searchParams.get("state"), "s t");
    assert.equal(url.searchParams.has("skipped"), false);
  });
});

describe("scope and resource", () => {
  it("defaults to insights:read and refuses anything else", () => {
    assert.equal(parseScope(undefined), "insights:read");
    assert.equal(parseScope(""), "insights:read");
    assert.equal(parseScope("insights:read insights:read"), "insights:read");
    assert.equal(parseScope("insights:read orders:write"), null);
  });

  it("binds tokens to this server's MCP URL", () => {
    assert.equal(mcpResourceUrl("https://agrisync.example/"), "https://agrisync.example/api/mcp");
    assert.equal(resourceMatches("https://agrisync.example", undefined), true);
    assert.equal(resourceMatches("https://agrisync.example", "https://agrisync.example/api/mcp/"), true);
    assert.equal(resourceMatches("https://agrisync.example", "https://other.example/api/mcp"), false);
  });
});
