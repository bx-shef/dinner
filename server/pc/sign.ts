/**
 * Подпись запросов сервиса к приёмнику на ПК владельца (pcrunner/, протокол — pcrunner/README.md):
 *   `X-Runner-Signature = hex(HMAC-SHA256(RUNNER_SECRET, ts + "." + nonce + "." + сырое тело))`,
 *   `X-Runner-Ts` — секунды Unix, `X-Runner-Nonce` — одноразовая строка. ПК принимает ±300 с и nonce один раз.
 *
 * ⚠ Вторая сторона — `pcrunner/protocol.go` (`Sign`). Совпадение держит общий тестовый вектор: он записан и здесь
 * (tests/pcSign.test.ts), и в pcrunner_test.go — правишь одну сторону, правь и вторую.
 *
 * Чистые функции: без сети и базы.
 */
import { createHmac, randomBytes } from "node:crypto";

export const PROTOCOL_VERSION = 1;
export const HEADER_TS = "x-runner-ts";
export const HEADER_NONCE = "x-runner-nonce";
export const HEADER_SIGNATURE = "x-runner-signature";

export function sign(
  secret: string,
  ts: string,
  nonce: string,
  rawBody: string,
): string {
  return createHmac("sha256", secret)
    .update(`${ts}.${nonce}.${rawBody}`)
    .digest("hex");
}

export function newNonce(): string {
  return randomBytes(16).toString("hex");
}

/** Заголовки подписанного запроса. */
export function signedHeaders(
  secret: string,
  rawBody: string,
  nowSec: number,
  nonce: string = newNonce(),
): Record<string, string> {
  const ts = String(nowSec);
  return {
    "content-type": "application/json",
    [HEADER_TS]: ts,
    [HEADER_NONCE]: nonce,
    [HEADER_SIGNATURE]: sign(secret, ts, nonce, rawBody),
  };
}
