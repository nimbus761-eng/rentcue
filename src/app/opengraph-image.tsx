import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "RentCue — Tenant Billing Portal";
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
          backgroundColor: "#16211E",
          backgroundImage:
            "radial-gradient(circle at 50% 0%, rgba(198, 83, 45, 0.24) 0%, rgba(22, 33, 30, 0) 65%)",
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
            borderRadius: 28,
            border: "1px solid rgba(255, 255, 255, 0.12)",
            backgroundColor: "rgba(255, 255, 255, 0.02)",
            padding: "48px 64px",
          }}
        >
          {/* Elevated White Emblem Box with Exact RentCue Logo */}
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: 24,
              backgroundColor: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 16px 36px rgba(0, 0, 0, 0.32)",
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

          {/* Wordmark + Role Badge */}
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
                color: "#F7F5F0",
                letterSpacing: "-0.03em",
                lineHeight: 1.05,
              }}
            >
              RentCue
            </div>

            <div
              style={{
                marginTop: 18,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "8px 20px",
                borderRadius: 9999,
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                border: "1px solid rgba(255, 255, 255, 0.14)",
                color: "#F28C68",
                fontSize: 16,
                fontWeight: 600,
                letterSpacing: "0.14em",
              }}
            >
              TENANT BILLING PORTAL
            </div>
          </div>

          {/* Subtitle */}
          <div
            style={{
              marginTop: 28,
              fontSize: 26,
              fontWeight: 400,
              color: "#C8D0CD",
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
