"use client";
import { useState } from "react";
import { QrCode, Share2 } from "lucide-react";
import { Dialog } from "./shared";

export const productionLink = "https://marketquest-two.vercel.app/";
export default function ShareLink({
  url = productionLink,
  label = "Share MarketQuest",
}: {
  url?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState("");
  const [message, setMessage] = useState("");
  return (
    <>
      <button className="secondary" type="button" onClick={() => setOpen(true)}>
        <Share2 size={16} />
        {label}
      </button>
      {open && (
        <Dialog title={label} close={() => setOpen(false)}>
          <label className="form">
            Shareable link{" "}
            <input
              value={url}
              readOnly
              onFocus={(event) => event.target.select()}
            />
          </label>
          <div className="lesson-adapt">
            <button
              className="secondary"
              onClick={async () => {
                try {
                  if (navigator.share)
                    await navigator.share({ title: "MarketQuest", url });
                  else {
                    await navigator.clipboard.writeText(url);
                    setMessage("Link copied.");
                  }
                } catch (error) {
                  if (!(error instanceof Error) || error.name !== "AbortError")
                    setMessage("Select and copy the link above.");
                }
              }}
            >
              Open share menu
            </button>
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setMessage("Link copied.");
                } catch {
                  setMessage("Select and copy the link above.");
                }
              }}
            >
              Copy link
            </button>
            <button
              className="secondary"
              onClick={async () => {
                try {
                  const { toDataURL } = await import("qrcode");
                  setQr(await toDataURL(url, { width: 224, margin: 3 }));
                } catch {
                  setMessage("QR unavailable. Copy the link above.");
                }
              }}
            >
              <QrCode size={16} /> Show QR code
            </button>
          </div>
          {/* The QR image is generated locally and its encoded URL is provided above. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && (
            <img
              src={qr}
              width={224}
              height={224}
              alt="QR code for the shareable link above"
            />
          )}
          {message && <p role="status">{message}</p>}
        </Dialog>
      )}
    </>
  );
}
