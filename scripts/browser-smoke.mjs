import { chromium } from "playwright";
import { spawn, spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tempDir = mkdtempSync(join(tmpdir(), "azadv2ray-browser-"));
const persistDir = join(tempDir, "d1-state");
const envFile = join(tempDir, ".dev.vars");
const bootstrapSecret = "ci-browser-only-bootstrap-secret-never-use";
const ownerPassword = "ci-browser-owner-password-strong";
writeFileSync(envFile, "ADMIN_BOOTSTRAP_TOKEN=" + bootstrapSecret + "\n", { mode: 0o600 });

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let worker;
let browser;
try {
  const migration = spawnSync("npx", [
    "wrangler", "d1", "migrations", "apply", "azadv2ray-dev-db",
    "--local", "--force", "--persist-to", persistDir
  ], { stdio: "inherit" });
  if (migration.status !== 0) throw new Error("Local D1 migrations failed");

  worker = spawn("npx", [
    "wrangler", "dev", "--local", "--persist-to", persistDir,
    "--env-file", envFile, "--ip", "127.0.0.1", "--port", "8788"
  ], { stdio: "inherit" });
  const base = "http://localhost:8788";
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (worker.exitCode !== null) throw new Error("wrangler dev exited before browser test");
    try {
      const response = await fetch(base + "/api/v1/health");
      if (response.status === 200) { ready = true; break; }
    } catch { /* server starting */ }
    await pause(500);
  }
  assert.equal(ready, true, "local Worker did not become ready");

  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const consoleErrors = [];
  const expectedAuth401 = [];
  const pageErrors = [];
  await page.addInitScript(() => {
    window.__cspViolations = [];
    addEventListener("securitypolicyviolation", event => {
      window.__cspViolations.push({
        directive: event.violatedDirective,
        blockedURI: event.blockedURI
      });
    });
  });
  page.on("console", message => {
    if (message.type() !== "error") return;
    if (message.text().includes("401 (Unauthorized)")) expectedAuth401.push(message.text());
    else consoleErrors.push(message.text());
  });
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.route("**/favicon.ico", route => route.fulfill({ status: 204, body: "" }));
  const response = await page.goto(base + "/", { waitUntil: "networkidle" });
  assert.equal(response?.status(), 200);
  assert.match(await page.title(), /AZADV2RAY/);
  assert.equal(await page.locator("#auth").isVisible(), true);
  assert.equal(await page.locator("#dashboard").isVisible(), false);
  const csp = response?.headers()["content-security-policy"] ?? "";
  assert.ok(csp.includes("script-src 'nonce-"));
  assert.ok(csp.includes("style-src 'nonce-"));
  assert.ok(!csp.includes("unsafe-inline"));

  await page.locator("#bootstrapEmail").fill("browser-owner@example.invalid");
  await page.locator("#bootstrapPassword").fill(ownerPassword);
  await page.locator("#bootstrapToken").fill(bootstrapSecret);
  await page.locator("#bootstrapForm button[type=submit]").click();
  await page.getByText("مدیر اصلی ایجاد شد. اکنون با ایمیل و رمز عبور وارد شوید.").waitFor({ timeout: 10000 });

  await page.locator("#email").fill("browser-owner@example.invalid");
  await page.locator("#password").fill(ownerPassword);
  await page.locator("#loginForm button[type=submit]").click();
  await page.locator("#dashboard").waitFor({ state: "visible", timeout: 15000 });
  await page.getByText("مدیریت منابع", { exact: true }).waitFor({ timeout: 10000 });
  await page.getByText("مدیریت کاربران", { exact: true }).waitFor({ timeout: 10000 });

  const viewport = await page.evaluate(() => ({
    width: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth
  }));
  assert.ok(viewport.documentWidth <= viewport.width + 1, "mobile layout overflows horizontally: " + JSON.stringify(viewport));
  assert.deepEqual(await page.evaluate(() => window.__cspViolations), [], "CSP blocked a required resource");
  assert.deepEqual(pageErrors, [], "browser JavaScript runtime errors");
  assert.equal(expectedAuth401.length, 1, "only the expected initial unauthenticated session check should return 401");
  assert.deepEqual(consoleErrors, [], "browser console errors");

  await page.locator("#logout").click();
  await page.locator("#auth").waitFor({ state: "visible", timeout: 10000 });
  await page.locator("#dashboard").waitFor({ state: "hidden", timeout: 10000 });
  assert.deepEqual(await page.evaluate(() => window.__cspViolations), [], "CSP violation after logout");
  assert.deepEqual(pageErrors, [], "browser JavaScript runtime errors after logout");
  assert.equal(expectedAuth401.length, 2, "logout should produce exactly one further expected unauthenticated session check");
  assert.deepEqual(consoleErrors, [], "browser console errors after logout");

  console.log("PASS: Chromium browser, nonce CSP, Persian RTL login/bootstrap/dashboard/logout and 390px mobile layout");
} finally {
  if (browser) await browser.close();
  if (worker && worker.exitCode === null) {
    worker.kill("SIGTERM");
    await Promise.race([
      new Promise(resolve => worker.once("exit", resolve)),
      pause(5000)
    ]);
  }
  rmSync(tempDir, { recursive: true, force: true });
}
