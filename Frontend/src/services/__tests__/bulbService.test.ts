import { beforeEach, describe, expect, it, vi } from "vitest";
import { API_ENDPOINTS } from "../../config";

const { apiRequestMock } = vi.hoisted(() => ({
  apiRequestMock: vi.fn(),
}));

vi.mock("../apiClient", async () => {
  class ApiError extends Error {
    status: number;
    details: unknown;

    constructor(message: string, status: number, details?: unknown) {
      super(message);
      this.status = status;
      this.details = details;
    }
  }

  return {
    ApiError,
    apiRequest: apiRequestMock,
  };
});

import { getBulbStatus, setBulbPower } from "../bulbService";

describe("setBulbPower", () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
    apiRequestMock.mockResolvedValue({});
  });

  it("sends OFF to the physical bulb endpoint", async () => {
    await setBulbPower(false);

    expect(apiRequestMock).toHaveBeenCalledWith(
      API_ENDPOINTS.bulbOff,
      { method: "POST" },
    );
  });

  it("sends ON to the physical bulb endpoint", async () => {
    await setBulbPower(true);

    expect(apiRequestMock).toHaveBeenCalledWith(
      API_ENDPOINTS.bulbOn,
      { method: "POST" },
    );
  });

  it("normalizes uppercase OFF status responses", async () => {
    apiRequestMock.mockResolvedValueOnce({ state: "OFF" });

    await expect(getBulbStatus()).resolves.toMatchObject({ isOn: false });
    expect(apiRequestMock).toHaveBeenCalledWith(API_ENDPOINTS.bulbStatus);
  });
});
