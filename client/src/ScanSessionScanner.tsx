import { BrowserMultiFormatReader, IScannerControls } from "@zxing/browser";
import { Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BluetoothScanPanel, ScanInputModeToggle } from "./BluetoothScanPanel";
import {
  enqueueBluetoothScan,
  loadScanInputMode,
  saveScanInputMode,
  type QueuedBluetoothScan,
  type ScanInputMode
} from "./bluetooth-scanner";
import {
  IMPORT_KIND_LABELS,
  IMPORT_KINDS,
  type ImportKind
} from "./catalog";
import { playScanFeedback } from "./scan-feedback";

type Props = {
  kind: ImportKind;
  onKindChange: (kind: ImportKind) => void;
  onUpc: (upc: string, scannedAt?: number) => Promise<void>;
  paused?: boolean;
  busy?: boolean;
  statusHint?: string;
};

export function ScanSessionScanner({
  kind,
  onKindChange,
  onUpc,
  paused = false,
  busy = false,
  statusHint
}: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | undefined>(undefined);
  const previewStream = useRef<MediaStream | undefined>(undefined);
  const cameraGen = useRef(0);
  const isProcessing = useRef(false);
  const isMounted = useRef(true);
  const scanQueueRef = useRef<QueuedBluetoothScan[]>([]);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const [inputMode, setInputMode] = useState<ScanInputMode>(() => loadScanInputMode());
  const inputModeRef = useRef(inputMode);
  inputModeRef.current = inputMode;
  const [status, setStatus] = useState(() =>
    loadScanInputMode() === "bluetooth" ? "Ready for Bluetooth scanner…" : "Point the camera at a UPC"
  );
  const [manualUpc, setManualUpc] = useState("");
  const [cameraBlocked, setCameraBlocked] = useState(false);
  const [lastBluetoothCode, setLastBluetoothCode] = useState<string | null>(null);
  const [queuedCount, setQueuedCount] = useState(0);

  useEffect(() => () => {
    isMounted.current = false;
    scanQueueRef.current = [];
    stopCamera();
  }, []);

  useEffect(() => {
    if (inputMode !== "camera" || paused || busy) {
      stopCamera();
      if (inputMode === "bluetooth" && !paused && !busy) {
        setStatus(statusHint ?? "Ready for Bluetooth scanner…");
      }
      return;
    }
    const gen = ++cameraGen.current;
    isProcessing.current = false;
    stopCamera();
    setStatus(statusHint ?? "Scanning…");
    void startBarcodeCamera(gen);
    return () => {
      cameraGen.current += 1;
      stopCamera();
    };
    // statusHint is display-only; including it restarts the camera and can loop throws
    // when the parent flips busy ↔ hint during processUpc.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: inputMode/kind/paused/busy only
  }, [inputMode, kind, paused, busy]);

  useEffect(() => {
    if (statusHint) setStatus(statusHint);
  }, [statusHint]);

  useEffect(() => {
    if (!paused && !busy && !isProcessing.current && inputMode === "bluetooth" && scanQueueRef.current.length > 0) {
      const nextScan = scanQueueRef.current.shift();
      setQueuedCount(scanQueueRef.current.length);
      if (nextScan) void processUpc(nextScan.code, "success", nextScan.scannedAt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- drain queued Bluetooth scans when resuming
  }, [paused, busy, inputMode]);

  function stopCamera() {
    controls.current?.stop();
    controls.current = undefined;
    previewStream.current?.getTracks().forEach((track) => track.stop());
    previewStream.current = undefined;
    if (video.current) video.current.srcObject = null;
  }

  function handleInputModeChange(next: ScanInputMode) {
    if (next === inputMode) return;
    setInputMode(next);
    saveScanInputMode(next);
    if (next === "bluetooth") {
      stopCamera();
      setCameraBlocked(false);
      setStatus("Ready for Bluetooth scanner…");
    } else {
      scanQueueRef.current = [];
      setQueuedCount(0);
      setStatus("Point the camera at a UPC");
    }
  }

  async function processUpc(
    upc: string,
    tone: "success" | "warn" | "error" = "success",
    scannedAt = Date.now()
  ) {
    const trimmed = upc.trim();
    if (!trimmed || isProcessing.current) return;
    isProcessing.current = true;
    stopCamera();
    playScanFeedback(tone);
    setStatus("Saving…");
    try {
      await onUpc(trimmed, scannedAt);
    } finally {
      isProcessing.current = false;
      if (isMounted.current && !pausedRef.current) {
        if (inputModeRef.current === "bluetooth" && scanQueueRef.current.length > 0) {
          const nextScan = scanQueueRef.current.shift();
          setQueuedCount(scanQueueRef.current.length);
          if (nextScan) {
            queueMicrotask(() => {
              if (isMounted.current && !pausedRef.current) {
                void processUpc(nextScan.code, "success", nextScan.scannedAt);
              }
            });
            return;
          }
        }
        if (!busy) {
          if (inputModeRef.current === "camera") {
            setStatus("Scanning…");
          } else {
            setStatus("Ready for Bluetooth scanner…");
          }
        }
      }
    }
  }

  function handleBluetoothScan(code: string, scannedAt: number) {
    setLastBluetoothCode(code);
    if (isProcessing.current || busy) {
      const next = enqueueBluetoothScan(scanQueueRef.current, code, scannedAt);
      if (next.added) {
        scanQueueRef.current = next.queue;
        setQueuedCount(next.queue.length);
      }
      return;
    }
    void processUpc(code, "success", scannedAt);
  }

  async function startBarcodeCamera(gen: number) {
    if (inputModeRef.current !== "camera" || isProcessing.current || controls.current || paused || busy) return;
    if (!window.isSecureContext || !navigator.mediaDevices) {
      setCameraBlocked(true);
      setStatus("Live camera needs HTTPS or localhost. Switch to Bluetooth scanner or enter the UPC manually below.");
      return;
    }
    if (!video.current) {
      setStatus("Camera view is not ready yet. Enter the UPC manually below.");
      return;
    }
    setCameraBlocked(false);
    try {
      const reader = new BrowserMultiFormatReader();
      const target = video.current;
      const next = await reader.decodeFromVideoDevice(undefined, target, async (result) => {
        if (!result || cameraGen.current !== gen || isProcessing.current) return;
        try {
          await processUpc(result.getText());
        } catch {
          // Keep the session alive if a single decode callback rejects.
          isProcessing.current = false;
          if (isMounted.current) setStatus("Could not save that scan. Try again.");
        }
      });
      if (cameraGen.current !== gen) {
        next.stop();
        return;
      }
      controls.current = next;
      if (isMounted.current) setStatus(statusHint ?? "Scanning…");
    } catch (error) {
      if (cameraGen.current !== gen) return;
      setCameraBlocked(true);
      setStatus(error instanceof Error ? error.message : "Camera unavailable. Switch to Bluetooth scanner or enter the UPC manually below.");
    }
  }

  async function submitManual(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = manualUpc.trim();
    if (!trimmed) return;
    setManualUpc("");
    await processUpc(trimmed);
  }

  async function photo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setStatus("Reading the barcode…");
      const url = URL.createObjectURL(file);
      const result = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
      URL.revokeObjectURL(url);
      await processUpc(result.getText());
    } catch {
      playScanFeedback("error");
      setStatus("No barcode in that photo. Try again or enter the UPC manually.");
    }
  }

  return (
    <section className="scan-session-scanner">
      <ScanInputModeToggle
        mode={inputMode}
        onChange={handleInputModeChange}
        disabled={busy || isProcessing.current}
      />
      <div className="chip-row" role="tablist" aria-label="What you are scanning">
        {IMPORT_KINDS.map((id) => (
          <button
            type="button"
            key={id}
            className={kind === id ? "chip active" : "chip"}
            onClick={() => onKindChange(id)}
            disabled={busy || isProcessing.current}
          >
            {IMPORT_KIND_LABELS[id]}
          </button>
        ))}
      </div>
      {inputMode === "camera" ? (
        <>
          <div className={`camera-frame${cameraBlocked ? " camera-blocked" : ""}`}>
            <video ref={video} muted playsInline autoPlay />
            {!cameraBlocked && !paused && !busy && <span className="scan-session-target" aria-hidden="true" />}
          </div>
          <p className="scanner-status" aria-live="polite">{status}</p>
          {cameraBlocked && (
            <button
              type="button"
              className="secondary wide scan-switch-bt"
              onClick={() => handleInputModeChange("bluetooth")}
              disabled={busy || isProcessing.current}
            >
              Use Bluetooth / USB scanner instead
            </button>
          )}
        </>
      ) : (
        <BluetoothScanPanel
          onScan={handleBluetoothScan}
          paused={paused}
          busy={busy || isProcessing.current}
          queuedCount={queuedCount}
          lastCode={lastBluetoothCode}
          status={statusHint ?? status}
          allowQueueWhileBusy
        />
      )}
      <form className="scan-session-manual" onSubmit={(event) => void submitManual(event)}>
        <input
          value={manualUpc}
          onChange={(event) => setManualUpc(event.target.value.replace(/\D/g, "").slice(0, 14))}
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="Enter UPC manually"
          aria-label="Enter UPC manually"
          disabled={busy || isProcessing.current}
        />
        <button type="submit" className="secondary" disabled={!manualUpc.trim() || busy || isProcessing.current}>
          Add UPC
        </button>
      </form>
      {inputMode === "camera" && (
        <label className="secondary wide file-button">
          <Camera size={18}/> Snap a barcode photo
          <input type="file" accept="image/*" capture="environment" onChange={(event) => void photo(event)} disabled={busy || isProcessing.current}/>
        </label>
      )}
    </section>
  );
}

