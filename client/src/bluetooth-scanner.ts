export type ScanInputMode = "camera" | "bluetooth";

export const SCAN_INPUT_MODE_STORAGE_KEY = "smokey_scan_input_mode";
export const DEFAULT_BLUETOOTH_MAX_GAP_MS = 1200;
export const DEFAULT_BLUETOOTH_MIN_LENGTH = 4;
export const MAX_BLUETOOTH_BUFFER_LENGTH = 64;
export const MAX_BLUETOOTH_QUEUE_SIZE = 20;

const MODIFIER_KEYS = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "CapsLock",
  "NumLock",
  "ScrollLock",
  "Dead",
  "Unidentified"
]);

const START_CHAR_RE = /^[0-9A-Za-z]$/;
const BODY_CHAR_RE = /^[0-9A-Za-z\-_.$/+% ]$/;

type StorageReader = Pick<Storage, "getItem">;
type StorageWriter = Pick<Storage, "setItem">;

function defaultStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadScanInputMode(storage: StorageReader | null = defaultStorage()): ScanInputMode {
  if (!storage) return "camera";
  try {
    return storage.getItem(SCAN_INPUT_MODE_STORAGE_KEY) === "bluetooth" ? "bluetooth" : "camera";
  } catch {
    return "camera";
  }
}

export function saveScanInputMode(mode: ScanInputMode, storage: StorageWriter | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(SCAN_INPUT_MODE_STORAGE_KEY, mode);
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
  }
}

/**
 * Normalizes a barcode string received from a Bluetooth HID keyboard-wedge scanner.
 * Strips control characters and surrounding whitespace; collapses spaces/hyphens only
 * when the remaining payload is purely numeric (e.g. formatted UPC/EAN).
 * Never invents or alters digits.
 */
export function normalizeBluetoothScanCode(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]+/g, "")
    .trim()
    .slice(0, MAX_BLUETOOTH_BUFFER_LENGTH);
  if (!cleaned) return "";
  const compact = cleaned.replace(/[\s-]+/g, "");
  if (/^\d+$/.test(compact)) return compact;
  return cleaned;
}

export function isValidBluetoothScanCode(
  code: string,
  minLength = DEFAULT_BLUETOOTH_MIN_LENGTH
): boolean {
  const normalized = normalizeBluetoothScanCode(code);
  return normalized.length >= minLength;
}

export const TRAILING_TERMINATOR_SUPPRESS_MS = 150;

export type BluetoothWedgeState = {
  buffer: string;
  lastKeyAt: number;
  lastScanAt?: number;
};

export type BluetoothKeyInput = {
  key: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  now: number;
};

export type BluetoothKeyOutcome =
  | { kind: "scan"; code: string; preventDefault: true }
  | { kind: "suppressed"; preventDefault: true }
  | { kind: "buffered"; buffer: string; preventDefault: false }
  | { kind: "cleared"; preventDefault: false }
  | { kind: "ignored"; preventDefault: false };

export function createBluetoothWedgeState(): BluetoothWedgeState {
  return { buffer: "", lastKeyAt: 0, lastScanAt: 0 };
}

export function consumeBluetoothKeyEvent(
  state: BluetoothWedgeState,
  event: BluetoothKeyInput,
  options?: { maxGapMs?: number; minLength?: number }
): { nextState: BluetoothWedgeState; outcome: BluetoothKeyOutcome } {
  const maxGapMs = options?.maxGapMs ?? DEFAULT_BLUETOOTH_MAX_GAP_MS;
  const minLength = options?.minLength ?? DEFAULT_BLUETOOTH_MIN_LENGTH;

  if (event.ctrlKey || event.altKey || event.metaKey) {
    return { nextState: state, outcome: { kind: "ignored", preventDefault: false } };
  }

  if (MODIFIER_KEYS.has(event.key)) {
    return { nextState: state, outcome: { kind: "ignored", preventDefault: false } };
  }

  const isFresh = state.buffer.length > 0 && event.now - state.lastKeyAt <= maxGapMs;

  if (event.key === "Escape") {
    if (!state.buffer) {
      return { nextState: state, outcome: { kind: "ignored", preventDefault: false } };
    }
    return {
      nextState: createBluetoothWedgeState(),
      outcome: { kind: "cleared", preventDefault: false }
    };
  }

  if (event.key === "Backspace") {
    if (!isFresh) {
      return {
        nextState: createBluetoothWedgeState(),
        outcome: { kind: "ignored", preventDefault: false }
      };
    }
    const trimmed = state.buffer.slice(0, -1);
    if (!trimmed) {
      return {
        nextState: createBluetoothWedgeState(),
        outcome: { kind: "cleared", preventDefault: false }
      };
    }
    return {
      nextState: { buffer: trimmed, lastKeyAt: event.now, lastScanAt: state.lastScanAt ?? 0 },
      outcome: { kind: "buffered", buffer: trimmed, preventDefault: false }
    };
  }

  if (event.key === "Enter" || event.key === "Tab") {
    if (!isFresh) {
      if (state.lastScanAt && event.now - state.lastScanAt <= TRAILING_TERMINATOR_SUPPRESS_MS) {
        return {
          nextState: createBluetoothWedgeState(),
          outcome: { kind: "suppressed", preventDefault: true }
        };
      }
      return {
        nextState: createBluetoothWedgeState(),
        outcome: { kind: "ignored", preventDefault: false }
      };
    }
    const code = normalizeBluetoothScanCode(state.buffer);
    if (code.length >= minLength) {
      return {
        nextState: { buffer: "", lastKeyAt: 0, lastScanAt: event.now },
        outcome: { kind: "scan", code, preventDefault: true }
      };
    }
    return {
      nextState: createBluetoothWedgeState(),
      outcome: { kind: "cleared", preventDefault: false }
    };
  }

  if (event.key.length === 1) {
    const base = isFresh ? state.buffer : "";
    if (base.length === 0) {
      if (!START_CHAR_RE.test(event.key)) {
        return {
          nextState: createBluetoothWedgeState(),
          outcome: { kind: "ignored", preventDefault: false }
        };
      }
    } else if (!BODY_CHAR_RE.test(event.key)) {
      return { nextState: state, outcome: { kind: "ignored", preventDefault: false } };
    }

    const nextBuffer = (base + event.key).slice(0, MAX_BLUETOOTH_BUFFER_LENGTH);
    return {
      nextState: { buffer: nextBuffer, lastKeyAt: event.now, lastScanAt: state.lastScanAt ?? 0 },
      outcome: { kind: "buffered", buffer: nextBuffer, preventDefault: false }
    };
  }

  return { nextState: state, outcome: { kind: "ignored", preventDefault: false } };
}

export function isEditableTarget(
  target: { tagName?: string; isContentEditable?: boolean } | null | undefined
): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = typeof target.tagName === "string" ? target.tagName.toUpperCase() : "";
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export type QueuedBluetoothScan = {
  code: string;
  scannedAt: number;
};

export function enqueueBluetoothScan(
  queue: readonly QueuedBluetoothScan[],
  rawCode: string,
  scannedAt = Date.now(),
  maxSize = MAX_BLUETOOTH_QUEUE_SIZE
): { queue: QueuedBluetoothScan[]; added: boolean; code: string } {
  const code = normalizeBluetoothScanCode(rawCode);
  if (!isValidBluetoothScanCode(code) || queue.length >= maxSize) {
    return { queue: [...queue], added: false, code };
  }
  return { queue: [...queue, { code, scannedAt }], added: true, code };
}

/**
 * Prevents an interrupted transmission left inside the focused capture input from
 * being concatenated onto the next scan after a stale gap, while still keeping the
 * previous value visible until new input arrives (so manual Submit works for scanners
 * without an Enter suffix).
 */
export function resolveFocusedScanInput(
  prevValue: string,
  nextValue: string,
  lastInputAt: number,
  now: number,
  maxGapMs = DEFAULT_BLUETOOTH_MAX_GAP_MS
): string {
  if (!nextValue) return "";
  if (!prevValue) return nextValue;
  if (lastInputAt > 0 && now - lastInputAt > maxGapMs && nextValue.startsWith(prevValue) && nextValue.length > prevValue.length) {
    return nextValue.slice(prevValue.length);
  }
  return nextValue;
}

