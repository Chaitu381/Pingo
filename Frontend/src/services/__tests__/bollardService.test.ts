import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Bollard } from "../../types/bollard";

const {
  apiRequestMock,
  setBulbPowerMock,
  getBulbStatusMock,
  setBulbRgbMock,
  setBulbBrightnessMock,
} = vi.hoisted(() => ({
  apiRequestMock: vi.fn(),
  setBulbPowerMock: vi.fn(),
  getBulbStatusMock: vi.fn(),
  setBulbRgbMock: vi.fn(),
  setBulbBrightnessMock: vi.fn(),
}));

vi.mock("../apiClient", () => ({
  apiRequest: apiRequestMock,
}));

vi.mock("../bulbService", () => ({
  setBulbPower: setBulbPowerMock,
  getBulbStatus: getBulbStatusMock,
  setBulbRgb: setBulbRgbMock,
  setBulbBrightness: setBulbBrightnessMock,
}));

import { updateLight } from "../bollardService";

const bollard: Bollard = {
  id: "BLD-001",
  backendId: "1",
  raspberryPiId: "RPI-001",
  name: "Main Entrance",
  location: "Main Entrance",
  status: "online",
  lightEnabled: true,
  reportedLightEnabled: true,
  geminiEnabled: true,
  color: { hex: "#FFFFFF", red: 255, green: 255, blue: 255 },
  reportedColor: { hex: "#FFFFFF", red: 255, green: 255, blue: 255 },
  brightness: 255,
  reportedBrightness: 255,
  commandVersion: 1,
  subscription: {
    available: true,
    daysRemaining: 30,
    tokensUsed: 0,
    costPerToken: 0,
  },
  lastUpdated: "now",
};

describe("updateLight OFF reliability", () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
    setBulbPowerMock.mockReset();
    getBulbStatusMock.mockReset();

    setBulbPowerMock.mockResolvedValue(undefined);
    getBulbStatusMock.mockResolvedValue({ isOn: false, online: true });
  });

  it("still sends the physical OFF command when desired-state persistence fails", async () => {
    apiRequestMock.mockRejectedValueOnce(new Error("persistence failed"));

    await expect(
      updateLight(bollard, {
        lightEnabled: false,
        color: bollard.color,
      }),
    ).rejects.toThrow(/physical light command was sent/i);

    expect(setBulbPowerMock).toHaveBeenCalledWith(false);
    expect(getBulbStatusMock).toHaveBeenCalled();
  });
});
