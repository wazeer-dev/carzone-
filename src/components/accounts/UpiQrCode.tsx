"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

export function UpiQrCode({
  uri,
  size = 200,
  className = "",
}: {
  uri: string;
  size?: number;
  className?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    QRCode.toDataURL(uri, {
      width: size,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0F172A",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [uri, size]);

  if (failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-3 text-center text-[11px] text-slate-500 ${className}`}
      >
        Unable to render QR code
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`animate-pulse rounded-lg border border-slate-200 bg-slate-100 ${className}`}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt="UPI Payment QR Code"
      className={`rounded-lg border border-slate-200 bg-white ${className}`}
    />
  );
}
