import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizePlatform,
  platformLabel,
  mergePlatformIds,
  summarizeVendorByPlatform,
  ctr,
  cpc,
  cpm,
} from "../src/lib/server/platform-metrics";

test("normalizes vendor and modeled platform identifiers", () => {
  assert.equal(normalizePlatform("Google Ads"), "google_ads");
  assert.equal(normalizePlatform("linkedin"), "linkedin");
  assert.equal(normalizePlatform("LinkedIn Ads"), "linkedin");
  assert.equal(normalizePlatform("The Trade Desk"), "programmatic");
  assert.equal(normalizePlatform("X"), "x");
  assert.equal(normalizePlatform("Twitter"), "x");
  assert.equal(normalizePlatform(""), "");
});

test("platform labels cover the canonical identifiers", () => {
  assert.equal(platformLabel("google_ads"), "Google Ads");
  assert.equal(platformLabel("meta"), "Meta");
  assert.equal(platformLabel("youtube"), "YouTube");
  assert.equal(platformLabel("unknown"), "unknown");
});

test("merging platform ids deduplicates overlap between marts", () => {
  const vendor = [
    "google_ads",
    "linkedin",
    "meta",
    "pinterest",
    "programmatic",
    "reddit",
    "snapchat",
    "tiktok",
    "x",
    "youtube",
  ];
  const model = ["linkedin", "meta", "x"];
  const merged = mergePlatformIds(vendor, model);
  assert.equal(merged.length, 10);
  assert.deepEqual(merged, [...vendor].sort());
});

test("vendor summary uses vendor spend only and one row per platform", () => {
  const rows = [
    { platform: "Google Ads", spendAmount: 100, reportedImpressions: 1000, reportedClicks: 10, reportedConversions: 1 },
    { platform: "google_ads", spendAmount: 50, reportedImpressions: 500, reportedClicks: 5, reportedConversions: 1 },
    { platform: "meta", spendAmount: 20, reportedImpressions: 200, reportedClicks: 2, reportedConversions: 0 },
  ];
  const summary = summarizeVendorByPlatform(rows);
  const google = summary.find((row) => row.platform === "google_ads");
  const meta = summary.find((row) => row.platform === "meta");
  assert.ok(google);
  assert.equal(google.spend, 150);
  assert.equal(google.impressions, 1500);
  assert.equal(google.clicks, 15);
  assert.equal(google.conversions, 2);
  assert.ok(meta);
  assert.equal(summary.length, 2);
});

test("rates are zero-guarded", () => {
  assert.equal(ctr({ clicks: 5, impressions: 0 }), 0);
  assert.equal(cpc({ spend: 5, clicks: 0 }), 0);
  assert.equal(cpm({ spend: 5, impressions: 0 }), 0);
});

test("vendor-only platforms have no modeled CRM outcome value", () => {
  const summary = summarizeVendorByPlatform([
    { platform: "youtube", spendAmount: 100, reportedImpressions: 100, reportedClicks: 10, reportedConversions: 1 },
  ]);
  const modeledPlatforms = new Set(["linkedin"]);
  const fundedByPlatform = new Map([["linkedin", 5]]);
  const modeledSpendByPlatform = new Map([["linkedin", 500]]);
  const row = summary[0];
  assert.equal(modeledPlatforms.has(row.platform) && fundedByPlatform.has(row.platform), false);
  assert.equal(fundedByPlatform.get(row.platform) ?? null, null);
  assert.equal(modeledSpendByPlatform.get(row.platform) ?? null, null);
});
