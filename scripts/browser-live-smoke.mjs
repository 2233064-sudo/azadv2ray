import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = (process.env.AZADV2RAY_STAGING_URL ?? "https://azadv2ray-staging.tir140412.workers.dev").replace(/\/$/, "");
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const consoleErrors = [];
  const pageErrors = [];
  const nonReadRequests = [];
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
    if (message.type() === "error" && !message.text().includes("401")) consoleErrors.push(message.text());
  });
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("request", request => {
    if (!["GET", "HEAD"].includes(request.method())) {
      nonReadRequests.push({ method: request.method(), url: request.url() });
    }
  });
  await page.route("**/favicon.ico", route => route.fulfill({ status: 204, body: "" }));
  const response = await page.goto(base + "/", { waitUntil: "domcontentloaded", timeout: 30000 });
  assert.equal(response?.status(), 200, "live staging home page must return HTTP 200");
  assert.match(await page.title(), /AZADV2RAY/, "live staging page title");
  await page.locator("#auth").waitFor({ state: "visible", timeout: 10000 });
  assert.equal(await page.locator("#dashboard").isVisible(), false, "dashboard must remain hidden without authentication");
  const viewport = await page.evaluate(() => ({
    width: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth
  }));
  assert.ok(viewport.documentWidth <= viewport.width + 1, "live staging mobile layout overflows: " + JSON.stringify(viewport));
  assert.deepEqual(nonReadRequests, [], "read-only browser smoke must not send mutating requests");
  assert.deepEqual(await page.evaluate(() => window.__cspViolations), [], "live staging CSP violations");
  assert.deepEqual(pageErrors, [], "live staging browser runtime errors");
  assert.deepEqual(consoleErrors, [], "live staging browser console errors");
  console.log("PASS: live staging UI loaded at 390px, login gate visible, dashboard hidden, no writes, no browser/CSP errors");
} finally {
  await browser.close();
}
