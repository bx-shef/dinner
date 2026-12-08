import { randomBytes, scryptSync } from "node:crypto";
import { expect, it, vi } from "vitest";
import {
  pinConfigured,
  checkPin,
  openSession,
  activeSession,
  closeSession,
} from "../server/utils/access";

it("requires configuration, revokes sessions and limits PIN guesses", () => {
  vi.stubGlobal("createError", (props) =>
    Object.assign(new Error(props.statusMessage), props),
  );
  const salt = randomBytes(16);
  const pin = String(randomBytes(2).readUInt16BE() % 10000).padStart(4, "0");
  try {
    vi.stubEnv("DINNER_PIN_HASH", "");
    expect(pinConfigured()).toBe(false);
    expect(() => checkPin(pin)).toThrow("PIN not configured");
    vi.stubEnv(
      "DINNER_PIN_HASH",
      salt.toString("hex") + ":" + scryptSync(pin, salt, 32).toString("hex"),
    );
    checkPin(pin);
    const token = openSession();
    expect(activeSession(token)).toBe(true);
    closeSession(token);
    expect(activeSession(token)).toBe(false);
    const wrong = pin === "0000" ? "0001" : "0000";
    for (let i = 0; i < 8; i++)
      expect(() => checkPin(wrong)).toThrow("Invalid PIN");
    expect(() => checkPin(pin)).toThrow("Try later");
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
