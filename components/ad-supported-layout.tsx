import type { ReactNode } from "react";

function AdPlaceholder({ format, position }: {
  format: "rail" | "banner";
  position: string;
}) {
  return (
    <div
      className={`ad-placeholder ad-placeholder-${format}`}
      data-ad-position={position}
      aria-label={`${position} advertisement placeholder`}
    >
      <span>Advertisement</span>
      <strong>Reserved ad space</strong>
      <small>{format === "rail" ? "Up to 240 × 600" : "Responsive display placement"}</small>
    </div>
  );
}

export function AdSupportedLayout({ children }: { children: ReactNode }) {
  return (
    <div className="ad-layout-stage">
      <div className="ad-layout">
        <aside className="ad-rail ad-rail-left" aria-label="Left advertising area">
          <AdPlaceholder format="rail" position="Left rail" />
        </aside>

        <div className="app-surface">
          {children}
          <div className="bottom-ad-area">
            <AdPlaceholder format="banner" position="Bottom" />
          </div>
        </div>

        <aside className="ad-rail ad-rail-right" aria-label="Right advertising area">
          <AdPlaceholder format="rail" position="Right rail" />
        </aside>
      </div>
    </div>
  );
}
