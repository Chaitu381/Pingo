import { describe, expect, it } from "vitest";
import {
  calculateEstimatedCost,
  getSubscriptionStatus,
  hexToRgb,
  normalizeBollard,
  rgbToHex,
} from "../bollard";

const sourceBollard = {
  id: "Bollard_Test",
  raspberryPiId: "RPI_TEST",
  name: "Test Bollard",
  location: "Test Area",
  status: "online",
  lightEnabled: true,
  geminiEnabled: false,
  color: { hex: "#FFFFFF", red: -10, green: 300, blue: 1.4 },
  subscription: { daysRemaining: -2, tokensUsed: -5, costPerToken: -1 },
  lastUpdated: "Now",
};

describe("getSubscriptionStatus", () => {
  it("maps active, expiring and expired values", () => {
    expect(getSubscriptionStatus(31)).toBe("active");
    expect(getSubscriptionStatus(30)).toBe("expiring-soon");
    expect(getSubscriptionStatus(1)).toBe("expiring-soon");
    expect(getSubscriptionStatus(0)).toBe("expired");
    expect(getSubscriptionStatus(-10)).toBe("expired");
  });
});

describe("calculateEstimatedCost", () => {
  it("calculates cost and prevents negative totals", () => {
    expect(calculateEstimatedCost(100, 20)).toBe(2000);
    expect(calculateEstimatedCost(-100, 20)).toBe(0);
    expect(calculateEstimatedCost(100, -20)).toBe(0);
  });
});

describe("RGB helpers", () => {
  it("clamps RGB values and emits uppercase hex", () => {
    expect(rgbToHex(79, 141, 247)).toBe("#4F8DF7");
    expect(rgbToHex(-10, 300, 1)).toBe("#00FF01");
  });

  it("parses valid six-character hex with or without a hash", () => {
    expect(hexToRgb("#4F8DF7")).toEqual({ hex: "#4F8DF7", red: 79, green: 141, blue: 247 });
    expect(hexToRgb("4f8df7")).toEqual({ hex: "#4F8DF7", red: 79, green: 141, blue: 247 });
  });

  it("rejects invalid hex values", () => {
    for (const value of ["#FFF", "ZZZZZZ", "12345", "#1234567"]) {
      expect(hexToRgb(value)).toBeNull();
    }
  });
});

describe("normalizeBollard", () => {
  it("normalizes without mutating its input", () => {
    const snapshot = structuredClone(sourceBollard);
    const normalized = normalizeBollard(sourceBollard);

    expect(sourceBollard).toEqual(snapshot);
    expect(normalized.color).toEqual({ hex: "#00FF01", red: 0, green: 255, blue: 1 });
    expect(normalized.subscription).toEqual({ available: true, daysRemaining: 0, tokensUsed: 0, costPerToken: 0 });
    expect(normalized).not.toBe(sourceBollard);
    expect(normalized.color).not.toBe(sourceBollard.color);
  });
});
