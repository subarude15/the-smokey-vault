import assert from "node:assert/strict";
import { test } from "node:test";
import {
  figraniumHealth,
  figraniumRunTask,
  isFigraniumCircuitOpen,
  resetFigraniumCircuitBreaker
} from "./figranium.js";

test("Figranium circuit breaker opens after 2 consecutive network/timeout failures and fails fast without calling fetch", async () => {
  const prevBase = process.env.FIGRANIUM_BASE_URL;
  const prevKey = process.env.FIGRANIUM_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.FIGRANIUM_BASE_URL = "http://figranium.test:3000";
  process.env.FIGRANIUM_API_KEY = "test-key";
  resetFigraniumCircuitBreaker();

  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    const err = new Error("The operation was aborted due to timeout");
    err.name = "TimeoutError";
    throw err;
  }) as typeof fetch;

  try {
    const r1 = await figraniumRunTask("task-1");
    assert.equal(r1.kind, "retryable_error");
    assert.equal(isFigraniumCircuitOpen(), false);
    assert.equal(calls, 1);

    const r2 = await figraniumRunTask("task-1");
    assert.equal(r2.kind, "retryable_error");
    assert.equal(isFigraniumCircuitOpen(), true);
    assert.equal(calls, 2);

    // 3rd call must fail fast without hitting fetch at all.
    const r3 = await figraniumRunTask("task-1");
    assert.equal(r3.kind, "retryable_error");
    assert.match(r3.message, /circuit breaker/i);
    assert.equal(calls, 2);

    // Health check returning ok clears the circuit breaker.
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "content-type": "application/json" }
      })) as typeof fetch;
    const health = await figraniumHealth();
    assert.equal(health.ok, true);
    assert.equal(isFigraniumCircuitOpen(), false);
  } finally {
    resetFigraniumCircuitBreaker();
    globalThis.fetch = prevFetch;
    if (prevBase === undefined) delete process.env.FIGRANIUM_BASE_URL;
    else process.env.FIGRANIUM_BASE_URL = prevBase;
    if (prevKey === undefined) delete process.env.FIGRANIUM_API_KEY;
    else process.env.FIGRANIUM_API_KEY = prevKey;
  }
});

test("caller-aborted signal does not trip Figranium circuit breaker", async () => {
  const prevBase = process.env.FIGRANIUM_BASE_URL;
  const prevKey = process.env.FIGRANIUM_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.FIGRANIUM_BASE_URL = "http://figranium.test:3000";
  process.env.FIGRANIUM_API_KEY = "test-key";
  resetFigraniumCircuitBreaker();

  globalThis.fetch = (async () => {
    const err = new Error("Aborted");
    err.name = "AbortError";
    throw err;
  }) as typeof fetch;

  try {
    const ac = new AbortController();
    ac.abort();
    await figraniumRunTask("task-1", { signal: ac.signal });
    await figraniumRunTask("task-1", { signal: ac.signal });
    assert.equal(isFigraniumCircuitOpen(), false);
  } finally {
    resetFigraniumCircuitBreaker();
    globalThis.fetch = prevFetch;
    if (prevBase === undefined) delete process.env.FIGRANIUM_BASE_URL;
    else process.env.FIGRANIUM_BASE_URL = prevBase;
    if (prevKey === undefined) delete process.env.FIGRANIUM_API_KEY;
    else process.env.FIGRANIUM_API_KEY = prevKey;
  }
});
