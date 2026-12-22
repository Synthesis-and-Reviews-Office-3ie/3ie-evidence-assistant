// Run with: npm run test:unit  (node --test, using Node's built-in TypeScript type stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import { publicOrigin, safeNextPath } from "./site-url.ts";

const headers = (h: Record<string, string>) => ({
  get: (name: string) => h[name.toLowerCase()] ?? null,
});

test("SITE_URL wins over headers and the request URL", () => {
  const origin = publicOrigin(
    "http://localhost:8080/auth/callback",
    headers({ "x-forwarded-host": "other.example", "x-forwarded-proto": "https" }),
    "https://assistant.example.org/some/path",
  );
  assert.equal(origin, "https://assistant.example.org");
});

test("an invalid SITE_URL is ignored", () => {
  for (const bad of ["not a url", "javascript:alert(1)", "ftp://x.example", ""]) {
    const origin = publicOrigin("http://localhost:8080/x", headers({}), bad);
    assert.equal(origin, "http://localhost:8080");
  }
});

test("behind a proxy, the forwarded host and protocol give the public origin", () => {
  const origin = publicOrigin(
    "http://localhost:8080/auth/callback",
    headers({ "x-forwarded-host": "frontend-production.up.railway.app", "x-forwarded-proto": "https" }),
    undefined,
  );
  assert.equal(origin, "https://frontend-production.up.railway.app");
});

test("only the first of several forwarded values is used, and an unknown protocol becomes https", () => {
  const origin = publicOrigin(
    "http://localhost:8080/x",
    headers({ "x-forwarded-host": "a.example, b.example", "x-forwarded-proto": "gopher" }),
    undefined,
  );
  assert.equal(origin, "https://a.example");
});

test("a malformed forwarded host is rejected", () => {
  for (const host of ["evil.example/path", "user@evil.example", "evil.example:99999999", "<script>"]) {
    const origin = publicOrigin("http://localhost:3000/x", headers({ "x-forwarded-host": host }), undefined);
    assert.equal(origin, "http://localhost:3000", host);
  }
});

test("without a setting or headers, the request URL is used (local development)", () => {
  assert.equal(publicOrigin("http://localhost:3000/auth/callback?code=1", headers({}), undefined), "http://localhost:3000");
});

test("safeNextPath keeps same-site paths", () => {
  assert.equal(safeNextPath("/dashboard"), "/dashboard");
  assert.equal(safeNextPath("/r/abc?tab=documents#x"), "/r/abc?tab=documents#x");
});

test("safeNextPath refuses anything that could leave the site", () => {
  for (const bad of [null, "", "dashboard", "@evil.example", "//evil.example", "/\\evil.example",
    "https://evil.example", "/path\\..\\x", "/a\nb", "/a\u0000b"]) {
    assert.equal(safeNextPath(bad), "/dashboard", String(bad));
  }
  assert.equal(safeNextPath("@evil.example", "/"), "/");
});
