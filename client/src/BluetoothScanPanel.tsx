import { Bluetooth, Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  consumeBluetoothKeyEvent,
  createBluetoothWedgeState,
  DEFAULT_BLUETOOTH_MAX_GAP_MS,
  isEditableTarget,
  isValidBluetoothScanCode,
  normalizeBluetoothScanCode,
  resolveFocusedScanInput,
  type ScanInputMode
} from "./bluetooth-scanner";

export function ScanInputModeToggle({
  mode,
  onChange,
  disabled = false
}: {
  mode: ScanInputMode;
  onChange: (next: ScanInputMode) => void;
  disabled?: boolean;
}) {
  return (
    <div className="scan-tabs" role="tablist" aria-label="Scanner input">
      <button
        type="button"
        role="tab"
        aria-selected={mode === "camera"}
        className={mode === "camera" ? "active" : ""}
        onClick={() => onChange("camera")}
        disabled={disabled}
      >
        <Camera size={18} /> Camera
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === "bluetooth"}
        className={mode === "bluetooth" ? "active" : ""}
        onClick={() => onChange("bluetooth")}
        disabled={disabled}
      >
        <Bluetooth size={18} /> Bluetooth / USB
      </button>
    </div>
  );
}

export function BluetoothScanPanel({
  onScan,
  paused = false,
  busy = false,
  queuedCount = 0,
  lastCode = null,
  status,
  allowQueueWhileBusy = false
}: {
  onScan: (code: string, scannedAt: number) => void;
  paused?: boolean;
  busy?: boolean;
  queuedCount?: number;
  lastCode?: string | null;
  status?: string;
  allowQueueWhileBusy?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const wedgeRef = useRef(createBluetoothWedgeState());
  const clearTimerRef = useRef<number | undefined>(undefined);
  const lastInputAtRef = useRef(0);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [inputValue, setInputValue] = useState("");
  const [liveBuffer, setLiveBuffer] = useState("");
  const [inputFocused, setInputFocused] = useState(false);

  const acceptingScans = !paused && (allowQueueWhileBusy || !busy);

  useEffect(() => {
    if (!paused) {
      inputRef.current?.focus({ preventScroll: true });
    } else {
      wedgeRef.current = createBluetoothWedgeState();
      lastInputAtRef.current = 0;
      setInputValue("");
      setLiveBuffer("");
    }
  }, [paused]);

  useEffect(() => {
    if (!acceptingScans) {
      wedgeRef.current = createBluetoothWedgeState();
      setLiveBuffer("");
      return;
    }

    function clearStaleBuffer() {
      if (clearTimerRef.current !== undefined) {
        window.clearTimeout(clearTimerRef.current);
        clearTimerRef.current = undefined;
      }
    }

    function handleWindowKeyDown(event: KeyboardEvent) {
      if (isEditableTarget(event.target as HTMLElement | null)) return;
      const now = Date.now();
      const { nextState, outcome } = consumeBluetoothKeyEvent(wedgeRef.current, {
        key: event.key,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        now
      });
      wedgeRef.current = nextState;

      if (outcome.kind === "buffered") {
        setLiveBuffer(outcome.buffer);
        clearStaleBuffer();
        clearTimerRef.current = window.setTimeout(() => {
          wedgeRef.current = createBluetoothWedgeState();
          setLiveBuffer("");
        }, DEFAULT_BLUETOOTH_MAX_GAP_MS);
        return;
      }

      if (outcome.kind === "cleared") {
        clearStaleBuffer();
        setLiveBuffer("");
        return;
      }

      if (outcome.kind === "suppressed") {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      if (outcome.kind === "scan") {
        event.preventDefault();
        event.stopPropagation();
        clearStaleBuffer();
        setLiveBuffer("");
        onScanRef.current(outcome.code, now);
      }
    }

    window.addEventListener("keydown", handleWindowKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown, true);
      clearStaleBuffer();
    };
  }, [acceptingScans]);

  function submitCapturedValue(raw: string) {
    if (!acceptingScans) return;
    const code = normalizeBluetoothScanCode(raw);
    if (!isValidBluetoothScanCode(code)) return;
    setInputValue("");
    lastInputAtRef.current = 0;
    wedgeRef.current = createBluetoothWedgeState();
    setLiveBuffer("");
    onScan(code, Date.now());
  }

  function handleFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    submitCapturedValue(inputValue);
  }

  function handleInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const now = Date.now();
    const resolved = resolveFocusedScanInput(
      inputValue,
      event.target.value,
      lastInputAtRef.current,
      now
    );
    lastInputAtRef.current = resolved ? now : 0;
    setInputValue(resolved);
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Tab" && isValidBluetoothScanCode(inputValue)) {
      event.preventDefault();
      submitCapturedValue(inputValue);
    } else if (event.key === "Escape") {
      setInputValue("");
      lastInputAtRef.current = 0;
    }
  }

  function handlePanelClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, summary, details, input")) return;
    if (!paused) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }

  const panelState = paused
    ? "paused"
    : busy
      ? "busy"
      : liveBuffer || inputValue
        ? "receiving"
        : "ready";

  const headline = paused
    ? "Scanner paused"
    : busy
      ? queuedCount > 0
        ? `Saving scan… (${queuedCount} queued)`
        : (status || "Saving scan…")
      : liveBuffer
        ? "Receiving barcode…"
        : "Bluetooth / USB scanner ready";

  const displayCode = liveBuffer || inputValue;
  const normalizedInput = normalizeBluetoothScanCode(inputValue);
  const canManualSubmit = acceptingScans && isValidBluetoothScanCode(normalizedInput);

  return (
    <div
      className={`bt-scanner-panel bt-scanner-panel-${panelState}`}
      onClick={handlePanelClick}
    >
      <div className="bt-scanner-head">
        <span className="bt-scanner-badge" aria-hidden="true">
          <span className="bt-scanner-dot" />
          <Bluetooth size={18} />
        </span>
        <div className="bt-scanner-title">
          <strong>{headline}</strong>
          <span>
            {paused
              ? "Return to Scan to resume listening."
              : inputFocused
                ? "Pull the scanner trigger — barcodes submit automatically."
                : "Listening anywhere on this page — pull the scanner trigger to scan."}
          </span>
        </div>
        {queuedCount > 0 && (
          <span className="bt-scanner-pill" aria-live="polite">
            {queuedCount} queued
          </span>
        )}
      </div>

      <form className="bt-scanner-capture" onSubmit={handleFormSubmit}>
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={handleInputChange}
          onKeyDown={handleInputKeyDown}
          onFocus={() => setInputFocused(true)}
          onBlur={() => setInputFocused(false)}
          inputMode="none"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={paused ? "Scanner paused" : "Ready for Bluetooth or USB scan…"}
          aria-label="Bluetooth or USB barcode scanner input"
          disabled={paused || (!allowQueueWhileBusy && busy)}
        />
        {canManualSubmit && (
          <button type="submit" className="secondary">
            Submit
          </button>
        )}
      </form>

      <div className="bt-scanner-meta">
        {displayCode ? (
          <span className="bt-scanner-code">
            Reading: <code>{displayCode}</code>
          </span>
        ) : lastCode ? (
          <span className="bt-scanner-code">
            Last scan: <code>{lastCode}</code>
          </span>
        ) : (
          <span className="bt-scanner-code">
            Works on phone, tablet, or laptop browser (Bluetooth HID or USB cable)
          </span>
        )}
      </div>

      <details className="bt-scanner-setup">
        <summary>Pairing &amp; laptop setup tips</summary>
        <ul>
          <li><strong>Phone / Tablet:</strong> Pair in Bluetooth Settings in <strong>HID / Keyboard mode</strong> (default on Eyoyo EY-009L).</li>
          <li><strong>Laptop / Desktop:</strong> Pair in Windows or macOS Bluetooth Settings <em>or</em> plug in via the USB cable — works in Chrome, Edge, Safari, and Firefox.</li>
          <li>Keep the scanner’s <strong>Enter (CR)</strong> suffix enabled (Tab suffix is also supported).</li>
          <li>No camera permission or HTTPS required — works over local Wi‑Fi.</li>
          <li>On iPhone/iPad, double-click the Eyoyo trigger if you need to toggle the on-screen keyboard.</li>
        </ul>
      </details>
    </div>
  );
}
