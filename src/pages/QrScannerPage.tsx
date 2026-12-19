import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import jsQR from "jsqr";
import QRCode from "qrcode";
import { Camera, QrCode, ShieldAlert, StopCircle } from "lucide-react";
import { ghostApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export function QrScannerPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const [tokenInput, setTokenInput] = useState(searchParams.get("token") || "");
  const [cameraActive, setCameraActive] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);

  // Generator state (for creators/admins generating non-GPS signed plaques)
  const [genCapsuleId, setGenCapsuleId] = useState("");
  const [genLabel, setGenLabel] = useState("");
  const [authorityOk, setAuthorityOk] = useState(false);
  const [generatedQrSvg, setGeneratedQrSvg] = useState<string | null>(null);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const initialToken = searchParams.get("token");
    if (initialToken) {
      void resolvePayload(initialToken);
    }
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopCamera() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  }

  async function resolvePayload(raw: string) {
    setScanError(null);
    setScanSuccess(null);
    try {
      const res = await ghostApi.resolveQr(raw);
      setScanSuccess(`Verified plaque "${res.publicLabel}" → ${res.title}`);
      setTimeout(() => navigate(`/discover/${res.capsuleId}`), 600);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "QR token invalid");
    }
  }

  async function startCameraScan() {
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError("Camera access is not supported in this browser. Paste a plaque token below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(img.data, img.width, img.height);
            if (code?.data) {
              stopCamera();
              void resolvePayload(code.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Camera permission denied.");
      stopCamera();
    }
  }

  async function handleGenerateQr(e: React.FormEvent) {
    e.preventDefault();
    setGenError(null);
    try {
      const res = await ghostApi.generateQr({
        capsuleId: genCapsuleId.trim(),
        publicLabel: genLabel.trim(),
        authorityPermissionConfirmed: authorityOk,
      });
      const svg = await QRCode.toString(res.payloadUrl, {
        type: "svg",
        color: { dark: "#0C1A12", light: "#FFFFFF" },
        margin: 2,
      });
      setGeneratedQrSvg(svg);
      setGeneratedUrl(res.payloadUrl);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Could not generate QR code");
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-8">
      <div className="space-y-2">
        <Badge variant="muted">Opaque Token Plaques</Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink-primary)]">QR Scanner &amp; Plaque Generator</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Vanrah tags encode random hashed identifiers only—never raw GPS coordinates.
          Physical stickers require explicit permission from the property owner or civic authority.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Scanner */}
        <Card>
          <CardHeader>
            <CardTitle>Scan Street Plaque</CardTitle>
            <CardDescription>
              Use your device camera or paste a plaque token (`gsqr_v1_...`).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {cameraActive ? (
              <div className="space-y-3">
                <video ref={videoRef} className="w-full rounded-2xl border border-[var(--border-soft)] bg-black" muted playsInline />
                <canvas ref={canvasRef} className="hidden" />
                <Button type="button" variant="destructive" onClick={stopCamera}>
                  <StopCircle className="h-4 w-4" />
                  Stop Camera
                </Button>
              </div>
            ) : (
              <Button type="button" onClick={startCameraScan}>
                <Camera className="h-4 w-4" />
                Start Camera QR Scanner
              </Button>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void resolvePayload(tokenInput);
              }}
              className="space-y-2 pt-3 border-t border-[var(--border-soft)]"
            >
              <label htmlFor="manual-qr" className="text-xs text-[var(--ink-secondary)]">
                Manual Token / Test Demo Token: <code className="text-[#16A357] font-semibold">gsqr_v1_demo_banyan_bench_token_001</code>
              </label>
              <div className="flex gap-2">
                <Input
                  id="manual-qr"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="gsqr_v1_..."
                />
                <Button type="submit" variant="outline">Resolve</Button>
              </div>
            </form>

            {scanError && <p className="text-xs text-red-600">{scanError}</p>}
            {scanSuccess && <p className="text-xs font-semibold text-[#16A357]">{scanSuccess}</p>}
          </CardContent>
        </Card>

        {/* Generator */}
        <Card>
          <CardHeader>
            <CardTitle>Generate Location Plaque</CardTitle>
            <CardDescription>
              Create a signed non-GPS QR plaque for your approved capsule.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!user ? (
              <p className="text-xs text-[var(--ink-secondary)]">Sign in as a creator or admin to generate plaques.</p>
            ) : (
              <form onSubmit={handleGenerateQr} className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="qr-cap-id" className="text-xs font-semibold text-[var(--ink-primary)]">
                    Capsule ID
                  </label>
                  <Input
                    id="qr-cap-id"
                    required
                    value={genCapsuleId}
                    onChange={(e) => setGenCapsuleId(e.target.value)}
                    placeholder="Capsule UUID"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="qr-label" className="text-xs font-semibold text-[var(--ink-primary)]">
                    Public Plaque Name
                  </label>
                  <Input
                    id="qr-label"
                    required
                    value={genLabel}
                    onChange={(e) => setGenLabel(e.target.value)}
                    placeholder="e.g. Tea Stall Counter Plaque"
                  />
                </div>
                <label className="flex items-start gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={authorityOk}
                    onChange={(e) => setAuthorityOk(e.target.checked)}
                    className="mt-0.5 accent-[#16A357]"
                    required
                  />
                  <span>
                    I confirm explicit written/owner permission for placing this physical QR sticker
                    at a safe public spot.
                  </span>
                </label>

                {genError && (
                  <div className="flex items-center gap-1.5 text-xs text-red-600">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>{genError}</span>
                  </div>
                )}

                <Button type="submit" variant="outline">
                  <QrCode className="h-4 w-4" />
                  Generate Signed Plaque
                </Button>
              </form>
            )}

            {generatedQrSvg && (
              <div className="space-y-2 border-t border-[var(--border-soft)] pt-4">
                <div
                  className="mx-auto w-44 rounded-2xl border border-[var(--border-soft)] p-2 bg-white"
                  dangerouslySetInnerHTML={{ __html: generatedQrSvg }}
                />
                {generatedUrl && (
                  <p className="break-all text-[11px] text-[var(--ink-secondary)]">{generatedUrl}</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
