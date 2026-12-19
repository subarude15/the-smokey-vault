/**
 * Focused tests for Bluetooth HID barcode scanner mode (Eyoyo EY-009L & similar):
 * - keyboard-wedge state machine (Enter/Tab suffix, slow iOS cadence, shortcuts, stale reset)
 * - barcode normalization without inventing digits
 * - rapid-fire shelf-scan queue helper
 * - persisted Camera vs Bluetooth input mode
 * - Keeper-only wiring & camera shutdown in Bluetooth mode
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  consumeBluetoothKeyEvent,
  createBluetoothWedgeState,
  DEFAULT_BLUETOOTH_MAX_GAP_MS,
  enqueueBluetoothScan,
  isEditableTarget,
  isValidBluetoothScanCode,
  loadScanInputMode,
  MAX_BLUETOOTH_QUEUE_SIZE,
  normalizeBluetoothScanCode,
  resolveFocusedScanInput,
  saveScanInputMode,
  SCAN_INPUT_MODE_STORAGE_KEY,
  TRAILING_TERMINATOR_SUPPRESS_MS,
  type QueuedBluetoothScan
} from "../client/src/bluetooth-scanner.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sessionScannerSrc = readFileSync(join(root, "client/src/ScanSessionScanner.tsx"), "utf8");
const sessionSrc = readFileSync(join(root, "client/src/ScanSession.tsx"), "utf8");
const singleScannerSrc = readFileSync(join(root, "client/src/Scanner.tsx"), "utf8");
const panelSrc = readFileSync(join(root, "client/src/BluetoothScanPanel.tsx"), "utf8");
const appSrc = readFileSync(join(root, "client/src/App.tsx"), "utf8");
const shellSrc = readFileSync(join(root, "client/src/shell-nav.ts"), "utf8");

function feedKeys(
  keys: string[],
  options?: { startAt?: number; stepMs?: number; maxGapMs?: number }
) {
  let state = createBluetoothWedgeState();
  let now = options?.startAt ?? 1000;
  const stepMs = options?.stepMs ?? 15;
  let lastOutcome = null;
  for (const key of keys) {
    const res = consumeBluetoothKeyEvent(
      state,
      { key, now },
      options?.maxGapMs ? { maxGapMs: options.maxGapMs } : undefined
    );
    state = res.nextState;
    lastOutcome = res.outcome;
    now += stepMs;
  }
  return { state, lastOutcome };
}

test("loadScanInputMode / saveScanInputMode persist cleanly and fail safe", () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    }
  };

  assert.equal(loadScanInputMode(storage), "camera");
  saveScanInputMode("bluetooth", storage);
  assert.equal(map.get(SCAN_INPUT_MODE_STORAGE_KEY), "bluetooth");
  assert.equal(loadScanInputMode(storage), "bluetooth");
  saveScanInputMode("camera", storage);
  assert.equal(loadScanInputMode(storage), "camera");

  // Unknown stored values fall back to camera
  map.set(SCAN_INPUT_MODE_STORAGE_KEY, "weird");
  assert.equal(loadScanInputMode(storage), "camera");

  // Storage throwing (private mode / blocked storage) never crashes
  const broken = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    }
  };
  assert.equal(loadScanInputMode(broken), "camera");
  assert.doesNotThrow(() => saveScanInputMode("bluetooth", broken));
  assert.equal(loadScanInputMode(null), "camera");
});

test("normalizeBluetoothScanCode strips control chars without altering digits", () => {
  assert.equal(normalizeBluetoothScanCode("080244009250\r\n"), "080244009250");
  assert.equal(normalizeBluetoothScanCode("  0 80244 00925 0 \t"), "080244009250");
  assert.equal(normalizeBluetoothScanCode("080-244-009250"), "080244009250");
  assert.equal(normalizeBluetoothScanCode("ABC-12345"), "ABC-12345");
  assert.equal(normalizeBluetoothScanCode("\u0002083300072045\u0003"), "083300072045");
  assert.equal(normalizeBluetoothScanCode("   \r\n  "), "");

  assert.equal(isValidBluetoothScanCode("080244009250"), true);
  assert.equal(isValidBluetoothScanCode("123"), false);
});

test("Bluetooth wedge captures standard Eyoyo HID burst with Enter suffix", () => {
  const { state, lastOutcome } = feedKeys([..."080244009250", "Enter"], { stepMs: 12 });
  assert.deepEqual(lastOutcome, {
    kind: "scan",
    code: "080244009250",
    preventDefault: true
  });
  assert.equal(state.buffer, "");
});

test("Bluetooth wedge supports slow iOS/iPadOS HID cadence and Tab suffix", () => {
  const { lastOutcome } = feedKeys([..."083300072045", "Tab"], { stepMs: 110 });
  assert.deepEqual(lastOutcome, {
    kind: "scan",
    code: "083300072045",
    preventDefault: true
  });
});

test("Bluetooth wedge tolerates interleaved Shift keys for alphanumeric barcodes", () => {
  const { lastOutcome } = feedKeys(["Shift", "A", "Shift", "B", "1", "2", "3", "4", "Enter"]);
  assert.deepEqual(lastOutcome, {
    kind: "scan",
    code: "AB1234",
    preventDefault: true
  });
});

test("Bluetooth wedge ignores browser shortcuts and preserves normal Enter/Space on buttons", () => {
  const initial = createBluetoothWedgeState();

  const enterIdle = consumeBluetoothKeyEvent(initial, { key: "Enter", now: 1000 });
  assert.deepEqual(enterIdle.outcome, { kind: "ignored", preventDefault: false });

  const spaceIdle = consumeBluetoothKeyEvent(initial, { key: " ", now: 1000 });
  assert.deepEqual(spaceIdle.outcome, { kind: "ignored", preventDefault: false });

  const shortcut = consumeBluetoothKeyEvent(initial, { key: "r", metaKey: true, now: 1000 });
  assert.deepEqual(shortcut.outcome, { kind: "ignored", preventDefault: false });
  assert.equal(shortcut.nextState.buffer, "");
});

test("Bluetooth wedge drops stale stray keys before a new scan and rejects short accidental bursts", () => {
  let state = createBluetoothWedgeState();
  // Stray keypress long before scan
  state = consumeBluetoothKeyEvent(state, { key: "9", now: 1000 }).nextState;
  // Wait longer than maxGapMs, then real scan arrives
  const startNext = 1000 + DEFAULT_BLUETOOTH_MAX_GAP_MS + 100;
  let now = startNext;
  let outcome = null;
  for (const key of [..."080686001027", "Enter"]) {
    const res = consumeBluetoothKeyEvent(state, { key, now });
    state = res.nextState;
    outcome = res.outcome;
    now += 15;
  }
  assert.deepEqual(outcome, {
    kind: "scan",
    code: "080686001027",
    preventDefault: true
  });

  // Short burst (<4 chars) + Enter clears without scanning or hijacking Enter
  const shortRes = feedKeys(["1", "2", "Enter"]);
  assert.deepEqual(shortRes.lastOutcome, { kind: "cleared", preventDefault: false });
  assert.equal(shortRes.state.buffer, "");
});

test("Bluetooth wedge supports Backspace and Escape", () => {
  let state = createBluetoothWedgeState();
  state = consumeBluetoothKeyEvent(state, { key: "0", now: 1000 }).nextState;
  state = consumeBluetoothKeyEvent(state, { key: "8", now: 1010 }).nextState;
  state = consumeBluetoothKeyEvent(state, { key: "9", now: 1020 }).nextState;
  const back = consumeBluetoothKeyEvent(state, { key: "Backspace", now: 1030 });
  assert.equal(back.nextState.buffer, "08");
  const esc = consumeBluetoothKeyEvent(back.nextState, { key: "Escape", now: 1040 });
  assert.equal(esc.nextState.buffer, "");
  assert.deepEqual(esc.outcome, { kind: "cleared", preventDefault: false });
});

test("isEditableTarget distinguishes inputs from buttons and page chrome", () => {
  assert.equal(isEditableTarget({ tagName: "INPUT" }), true);
  assert.equal(isEditableTarget({ tagName: "textarea" }), true);
  assert.equal(isEditableTarget({ tagName: "SELECT" }), true);
  assert.equal(isEditableTarget({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(isEditableTarget({ tagName: "BUTTON" }), false);
  assert.equal(isEditableTarget({ tagName: "BODY" }), false);
  assert.equal(isEditableTarget(null), false);
});

test("enqueueBluetoothScan buffers rapid-fire scans in FIFO order with arrival timestamps and cap", () => {
  let queue: QueuedBluetoothScan[] = [];
  const first = enqueueBluetoothScan(queue, "080244009250\r", 1000);
  assert.equal(first.added, true);
  queue = first.queue;

  const second = enqueueBluetoothScan(queue, "080244009250", 4000);
  assert.equal(second.added, true);
  queue = second.queue;

  assert.deepEqual(queue, [
    { code: "080244009250", scannedAt: 1000 },
    { code: "080244009250", scannedAt: 4000 }
  ]);

  const invalid = enqueueBluetoothScan(queue, "12", 5000);
  assert.equal(invalid.added, false);
  assert.deepEqual(invalid.queue, queue);

  const fullQueue: QueuedBluetoothScan[] = Array.from(
    { length: MAX_BLUETOOTH_QUEUE_SIZE },
    (_, i) => ({ code: `0802440092${String(i).padStart(2, "0")}`, scannedAt: 1000 + i * 100 })
  );
  const overflow = enqueueBluetoothScan(fullQueue, "080686001027", 9999);
  assert.equal(overflow.added, false);
  assert.equal(overflow.queue.length, MAX_BLUETOOTH_QUEUE_SIZE);
});

test("resolveFocusedScanInput resets stale partial reads when a new scan begins", () => {
  // Normal active burst keeps appending
  assert.equal(resolveFocusedScanInput("0802", "08024", 1000, 1020), "08024");
  // After stale gap (> maxGapMs), an interrupted prefix is discarded when the next scan starts
  assert.equal(
    resolveFocusedScanInput("0802", "08020", 1000, 1000 + DEFAULT_BLUETOOTH_MAX_GAP_MS + 50),
    "0"
  );
  // Clearing or editing/backspacing still works cleanly
  assert.equal(resolveFocusedScanInput("0802", "", 1000, 5000), "");
  assert.equal(resolveFocusedScanInput("0802", "080", 1000, 5000), "080");
  assert.equal(resolveFocusedScanInput("", "083300072045", 0, 5000), "083300072045");
});

test("Shelf Scan and Single Scan wire Camera/Bluetooth toggle, stop camera in Bluetooth mode, and stay Keeper-only", () => {
  assert.ok(sessionScannerSrc.includes("<ScanInputModeToggle"));
  assert.ok(sessionScannerSrc.includes("<BluetoothScanPanel"));
  assert.ok(sessionScannerSrc.includes('if (inputMode !== "camera" || paused || busy)'));
  assert.ok(sessionScannerSrc.includes("allowQueueWhileBusy"));

  assert.ok(singleScannerSrc.includes("<ScanInputModeToggle"));
  assert.ok(singleScannerSrc.includes("<BluetoothScanPanel"));
  assert.ok(singleScannerSrc.includes('if (inputMode !== "camera")'));

  assert.ok(panelSrc.includes("isEditableTarget"));
  assert.ok(panelSrc.includes("consumeBluetoothKeyEvent"));
  assert.ok(panelSrc.includes("resolveFocusedScanInput"));
  assert.ok(panelSrc.includes('inputMode="none"'));

  // Guest boundary remains unchanged
  assert.ok(shellSrc.includes('"scan"'));
  assert.ok(appSrc.includes('{admin && (page === "scan" || shelfSessionMode !== "idle")'));
});

test("Bluetooth wedge suppresses trailing duplicate Enter (CRLF) within 150ms without blocking later Enter", () => {
  const { state, lastOutcome } = feedKeys([..."080244009250", "Enter"], { startAt: 1000, stepMs: 10 });
  assert.equal(lastOutcome?.kind, "scan");
  const scanAt = state.lastScanAt ?? 0;
  assert.ok(scanAt > 0);

  // Immediate trailing Enter (e.g. \r\n) is suppressed so focused buttons are never clicked
  const trailing = consumeBluetoothKeyEvent(state, { key: "Enter", now: scanAt + 20 });
  assert.deepEqual(trailing.outcome, { kind: "suppressed", preventDefault: true });

  // A deliberate manual Enter well after the scan passes through normally
  const later = consumeBluetoothKeyEvent(state, {
    key: "Enter",
    now: scanAt + TRAILING_TERMINATOR_SUPPRESS_MS + 50
  });
  assert.deepEqual(later.outcome, { kind: "ignored", preventDefault: false });
});

test("ScanPage collapses Single Scan behind explicit button, auto-starts Shelf Scan on hardware scan, and ScanSession prompts inline for existing bottles", () => {
  assert.ok(appSrc.includes("Open single-bottle lookup"));
  assert.ok(appSrc.includes("singleScanOpen"));
  assert.ok(appSrc.includes("initialScan={pendingInitialScan}"));

  assert.ok(sessionSrc.includes("promptExisting: true"));
  assert.ok(sessionSrc.includes("/admin/inventory/scan-session/add-existing"));
  assert.ok(sessionSrc.includes("scan-session-confirm"));
  assert.ok(sessionScannerSrc.includes("Use Bluetooth / USB scanner instead"));
});

