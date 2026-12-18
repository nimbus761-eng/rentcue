import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "RentCue — Rental & Utility Billing";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default async function Image() {
  const logoBuffer = await readFile(join(process.cwd(), "public", "logo.png"));
  const logoDataUri = `data:image/png;base64,${logoBuffer.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 40,
          backgroundColor: "#1E2B3A",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 24,
            border: "1px solid #2D3E52",
            backgroundColor: "#1E2B3A",
            padding: "48px 64px",
          }}
        >
          {/* Crisp White Emblem Box with RentCue Logo */}
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: 22,
              backgroundColor: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 14px 32px rgba(0, 0, 0, 0.25)",
              marginBottom: 28,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoDataUri}
              alt="RentCue"
              width={72}
              height={72}
              style={{
                objectFit: "contain",
              }}
            />
          </div>

          {/* Wordmark + Subtle Teal Accent Line */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                fontSize: 64,
                fontWeight: 700,
                color: "#F4F7F8",
                letterSpacing: "-0.03em",
                lineHeight: 1.05,
              }}
            >
              RentCue
            </div>

            <div
              style={{
                marginTop: 18,
                width: 56,
                height: 3,
                borderRadius: 9999,
                backgroundColor: "#158A82",
              }}
            />
          </div>

          {/* Subtitle */}
          <div
            style={{
              marginTop: 24,
              fontSize: 25,
              fontWeight: 400,
              color: "#9EB0C0",
              textAlign: "center",
              lineHeight: 1.4,
            }}
          >
            Simple, transparent monthly rent &amp; utility statements.
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
