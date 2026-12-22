// Run with: npm run test:unit  (node --test, using Node's built-in TypeScript type stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import { publicOrigin, safeNextPath } from "./site-url.ts";

test("SITE_URL gives the public origin, whatever the request URL says", () => {
  const origin = publicOrigin("http://localhost:8080/auth/callback", "https://assistant.example.org/some/path");
  assert.equal(origin, "https://assistant.example.org");
});

test("an invalid SITE_URL is ignored", () => {
  for (const bad of ["not a url", "javascript:alert(1)", "ftp://x.example", ""]) {
    assert.equal(publicOrigin("http://localhost:8080/x", bad), "http://localhost:8080", bad);
  }
});

test("without SITE_URL, the request URL is used (local development)", () => {
  assert.equal(publicOrigin("http://localhost:3000/auth/callback?code=1", undefined), "http://localhost:3000");
});

test("publicOrigin takes no input from request headers, so X-Forwarded-Host cannot steer it", () => {
  // The function has no headers parameter: a caller-supplied host can never reach the redirect.
  assert.equal(publicOrigin.length, 1);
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
