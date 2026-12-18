import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const boundary = readFileSync(new URL("./FarmErrorBoundary.tsx", import.meta.url), "utf8");
const entry = readFileSync(new URL("./main.tsx", import.meta.url), "utf8");

describe("NOVARA Farming render failure visibility", () => {
  it("wraps the Farming React tree in an error boundary", () => {
    expect(entry).toContain("<FarmErrorBoundary><App /></FarmErrorBoundary>");
  });

  it("reports the original render exception and shows an on-screen reload path", () => {
    expect(boundary).toContain("NOVARA_FARM_RENDER_FAILURE");
    expect(boundary).toContain("getDerivedStateFromError");
    expect(boundary).toContain('role="alert"');
    expect(boundary).toContain("Reload Farm");
  });
});
