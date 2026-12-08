import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const cookieName = "__Host-dinner-session";
export const sessionSeconds = 7 * 24 * 3600;
const sessions = new Map();
const cooldown = 15 * 60 * 1000;
let failedAttempts = 0;
let windowEnds = 0;

export function pinConfigured() {
  return /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(process.env.DINNER_PIN_HASH || "");
}

export function checkPin(pin) {
  if (!pinConfigured())
    throw createError({ statusCode: 503, statusMessage: "PIN not configured" });
  const now = Date.now();
  if (now >= windowEnds) {
    failedAttempts = 0;
    windowEnds = now + cooldown;
  }
  if (failedAttempts >= 8)
    throw createError({ statusCode: 429, statusMessage: "Try later" });
  const [salt, expected] = process.env.DINNER_PIN_HASH.split(":");
  if (
    typeof pin !== "string" ||
    !/^\d{4}$/.test(pin) ||
    !timingSafeEqual(
      scryptSync(pin, Buffer.from(salt, "hex"), 32),
      Buffer.from(expected, "hex"),
    )
  ) {
    failedAttempts++;
    throw createError({ statusCode: 401, statusMessage: "Invalid PIN" });
  }
  failedAttempts = 0;
}

export function openSession() {
  const now = Date.now();
  for (const [key, expires] of sessions)
    if (expires <= now) sessions.delete(key);
  const token = randomBytes(32).toString("hex");
  sessions.set(token, now + sessionSeconds * 1000);
  return token;
}
export function activeSession(token) {
  return (sessions.get(token) || 0) > Date.now();
}
export function closeSession(token) {
  sessions.delete(token);
}
