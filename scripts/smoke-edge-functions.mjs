#!/usr/bin/env node
/**
 * Safe post-deployment smoke tests for Supabase Edge Functions:
 * - chat-billing
 * - mcp-bridge
 *
 * Usage:
 *   node scripts/smoke-edge-functions.mjs --dry-run
 *   node scripts/smoke-edge-functions.mjs
 *
 * Reads SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY from process.env or .env.local.
 * Never logs credential values. Never charges credits or mutates data.
 *
 * Optional read-only authenticated checks (off unless explicitly provided):
 *   SMOKE_TEST_MCP_API_KEY="vfai_live_..." node scripts/smoke-edge-functions.mjs
 */

import fs from "node:fs";
import path from "node:path";

const DEFAULT_PROJECT_REF = "ysneikxgxrgibapajuur";
const dryRun = process.argv.includes("--dry-run");

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const envLocal = loadEnvLocal();
const supabaseUrl = (
  process.env.SUPABASE_URL ||
  envLocal.SUPABASE_URL ||
  `https://${DEFAULT_PROJECT_REF}.supabase.co`
).replace(/\/+$/, "");

const publishableKey = (
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  envLocal.SUPABASE_PUBLISHABLE_KEY ||
  ""
).trim();

const mcpApiKey = (process.env.SMOKE_TEST_MCP_API_KEY || "").trim();

const cases = [
  {
    name: "chat-billing: OPTIONS CORS preflight returns 204",
    fn: "chat-billing",
    method: "OPTIONS",
    headers: {},
    expectedStatuses: [204],
  },
  {
    name: "chat-billing: GET rejects with 405 Method Not Allowed",
    fn: "chat-billing",
    method: "GET",
    headers: {},
    expectedStatuses: [405],
  },
  {
    name: "chat-billing: POST without Authorization rejects with 401",
    fn: "chat-billing",
    method: "POST",
    headers: { "content-type": "application/json" },
    body: { action: "claim_welcome" },
    expectedStatuses: [401],
  },
  {
    name: "chat-billing: POST with invalid Bearer JWT rejects with 401",
    fn: "chat-billing",
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer invalid.smoke.jwt",
    },
    body: { action: "claim_welcome" },
    expectedStatuses: [401],
  },
  {
    name: "mcp-bridge: OPTIONS CORS preflight returns 204",
    fn: "mcp-bridge",
    method: "OPTIONS",
    headers: {},
    expectedStatuses: [204],
  },
  {
    name: "mcp-bridge: GET rejects with 405 Method Not Allowed",
    fn: "mcp-bridge",
    method: "GET",
    headers: {},
    expectedStatuses: [405],
  },
  {
    name: "mcp-bridge: POST without x-api-key rejects with 401",
    fn: "mcp-bridge",
    method: "POST",
    headers: { "content-type": "application/json" },
    body: { action: "auth_check" },
    expectedStatuses: [401],
  },
  {
    name: "mcp-bridge: POST with retired vfai_test_ key rejects with 401",
    fn: "mcp-bridge",
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": "vfai_test_retired_smoke_key",
    },
    body: { action: "auth_check" },
    expectedStatuses: [401],
  },
  {
    name: "mcp-bridge: POST with unknown vfai_live_ key rejects with 401",
    fn: "mcp-bridge",
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": "vfai_live_nonexistent_smoke_key_000000",
    },
    body: { action: "auth_check" },
    expectedStatuses: [401],
  },
  {
    name: "mcp-bridge: POST with client-supplied userId rejects with 400",
    fn: "mcp-bridge",
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": "vfai_live_nonexistent_smoke_key_000000",
    },
    body: {
      action: "auth_check",
      userId: "00000000-0000-0000-0000-000000000000",
    },
    expectedStatuses: [400],
  },
];

if (mcpApiKey) {
  cases.push({
    name: "mcp-bridge: authenticated read-only auth_check returns 200",
    fn: "mcp-bridge",
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": mcpApiKey,
    },
    body: { action: "auth_check" },
    expectedStatuses: [200],
  });
}

async function main() {
  console.log(`Target Supabase URL: ${supabaseUrl}`);
  console.log(`Publishable key configured: ${publishableKey ? "yes" : "no"}`);
  console.log(`Total smoke checks: ${cases.length}`);

  if (dryRun) {
    for (const c of cases) {
      console.log(`[DRY-RUN] ${c.name} -> expected HTTP ${c.expectedStatuses.join("/")}`);
    }
    process.exit(0);
  }

  let failures = 0;
  for (const c of cases) {
    const url = `${supabaseUrl}/functions/v1/${c.fn}`;
    const headers = {
      ...(publishableKey ? { apikey: publishableKey } : {}),
      ...c.headers,
    };

    try {
      const res = await fetch(url, {
        method: c.method,
        headers,
        body: c.body ? JSON.stringify(c.body) : undefined,
        signal: AbortSignal.timeout(10000),
      });
      const ok = c.expectedStatuses.includes(res.status);
      if (ok) {
        console.log(`[PASS] ${c.name} (HTTP ${res.status})`);
      } else {
        failures += 1;
        console.error(
          `[FAIL] ${c.name} — got HTTP ${res.status}, expected ${c.expectedStatuses.join("/")}`,
        );
      }
    } catch (err) {
      failures += 1;
      const msg = err instanceof Error ? err.message : "Network error";
      console.error(`[FAIL] ${c.name} — ${msg}`);
    }
  }

  if (failures > 0) {
    console.error(`\nSmoke suite failed: ${failures}/${cases.length} check(s) failed.`);
    process.exit(1);
  }
  console.log(`\nSmoke suite passed: ${cases.length}/${cases.length} check(s) passed.`);
}

main();
