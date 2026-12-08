/**
 * Клиент сервиса к приёмнику на ПК: распознать вложение (`/media`) и спросить головную сессию проекта (`/ask`).
 * Адрес и секрет — RUNNER_URL / RUNNER_SECRET (`config.runner`): RUNNER_URL — базовый адрес приёмника, пути
 * `/media` и `/ask` — от него (`http://172.30.0.1:18787` → `http://172.30.0.1:18787/media`; docs/PC_RUNNER.md).
 *
 * Правило владельца (SPEC «Ответы владельца», п. 5): **2 попытки**, затем вызывающему — `unavailable`, а что делать
 * дальше (дописать в задачу вопрос, «подождите», передать владельцу) — решает он. Здесь только клиент; в поток бота
 * пока не подключён.
 *
 * ⚠ В журнал — ни текста, ни байтов, ни ответа: только проект, задача, код.
 */
import { randomBytes } from "node:crypto";
import { signedHeaders } from "./sign.js";
import {
  askBody,
  contextChars,
  MAX_CONTEXT_CHARS,
  MAX_MEDIA_BYTES,
  MAX_QUESTION_CHARS,
  mediaBody,
  validateAnswer,
} from "./protocol.js";
import type {
  AskInput,
  MediaInput,
  MediaKind,
  SessionAnswer,
} from "./protocol.js";

export const PC_ATTEMPTS = 2;
/** Пауза между попытками: ПК мог быть занят (503 busy) или переподключаться. */
export const PC_RETRY_DELAY_MS = 5_000;
export const MEDIA_TIMEOUT_MS = 200_000;
export const ASK_TIMEOUT_MS = 11 * 60_000;

export type PcFailure =
  /** ПК не ответил, занят или модель/сессия недоступна — после PC_ATTEMPTS попыток. */
  | "unavailable"
  /** Речи в записи нет — ответ, а не сбой; повтор не нужен. */
  | "no_speech"
  /** Запрос отвергнут (подпись, формат, неизвестный проект, вложение не того типа) — повтор не поможет. */
  | "rejected"
  /** Слишком большой вход — не отправляли или ПК отверг по размеру. */
  | "too_large";

export type MediaResult =
  { ok: true; text: string } | { ok: false; error: PcFailure; detail?: string };
export type AskResult =
  | { ok: true; answer: SessionAnswer; mode: "resume" | "fresh" }
  | { ok: false; error: PcFailure; detail?: string };

export interface PcDeps {
  runner: { url: string; secret: string } | null;
  post?: (
    url: string,
    headers: Record<string, string>,
    body: string,
    timeoutMs: number,
  ) => Promise<{ status: number; body: string }>;
  nowSec?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: (event: string, data: Record<string, unknown>) => void;
}

const defaultPost: NonNullable<PcDeps["post"]> = async (
  url,
  headers,
  body,
  timeoutMs,
) => {
  const res = await fetch(url, {
    method: "POST",
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { status: res.status, body: await res.text() };
};

export function newRequestId(): string {
  return randomBytes(12).toString("hex");
}

/** Адрес пути приёмника от базового RUNNER_URL: `http://pc:8787` → `http://pc:8787/media`. */
export function runnerPath(runnerUrl: string, path: "media" | "ask"): string {
  return new URL(`./${path}`, runnerUrl).toString();
}

/** Коды ПК, после которых повтор бесполезен: ответ уже окончательный. */
const FINAL_PC_ERRORS: Record<string, PcFailure> = {
  no_speech: "no_speech",
  rejected: "rejected",
  empty: "no_speech",
  bad_answer: "unavailable",
};

type Attempt<T> = { done: true; result: T } | { done: false; detail: string };

async function withRetry<T extends { ok: boolean }>(
  path: "media" | "ask",
  body: string,
  timeoutMs: number,
  deps: PcDeps,
  logData: Record<string, unknown>,
  read: (status: number, data: Record<string, unknown>) => Attempt<T>,
  unavailable: (detail: string) => T,
): Promise<T> {
  const log = deps.log ?? (() => {});
  if (deps.runner === null) return unavailable("not_configured");
  const post = deps.post ?? defaultPost;
  const nowSec = deps.nowSec ?? (() => Math.floor(Date.now() / 1000));
  const sleep =
    deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const url = runnerPath(deps.runner.url, path);
  let detail = "";
  for (let attempt = 1; attempt <= PC_ATTEMPTS; attempt++) {
    try {
      // Подпись — на каждую попытку своя: nonce одноразовый
      const res = await post(
        url,
        signedHeaders(deps.runner.secret, body, nowSec()),
        body,
        timeoutMs,
      );
      let data: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(res.body);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
          data = parsed as Record<string, unknown>;
      } catch {
        /* не JSON — разберёт read по статусу */
      }
      const r = read(res.status, data);
      if (r.done) {
        log(`pc-${path}`, {
          ...logData,
          attempt,
          status: res.status,
          ok: r.result.ok,
        });
        return r.result;
      }
      detail = r.detail;
    } catch (error) {
      detail = (error as Error).name === "TimeoutError" ? "timeout" : "network";
    }
    log(`pc-${path}-retry`, { ...logData, attempt, detail });
    if (attempt < PC_ATTEMPTS) await sleep(PC_RETRY_DELAY_MS);
  }
  log(`pc-${path}-unavailable`, { ...logData, detail });
  return unavailable(detail);
}

/** Общий разбор статуса: 401/400/422 — отказ без повтора; 413 — размер; 5xx/429/408/503 busy — повтор. */
function statusFailure(
  status: number,
  data: Record<string, unknown>,
): { final: PcFailure; detail: string } | { retry: string } {
  const code =
    typeof data.error === "string"
      ? data.error.replace(/[^a-z0-9_-]/gi, "").slice(0, 40)
      : "";
  if (status === 413)
    return { final: "too_large", detail: code || "too_large" };
  if (status >= 500 || status === 429 || status === 408)
    return { retry: code || `http_${status}` };
  return { final: "rejected", detail: code || `http_${status}` };
}

/** Вложение клиента → текст (речь — распознавание, картинка — текст с неё). */
export async function recognizeOnPc(
  input: Omit<MediaInput, "requestId"> & { requestId?: string },
  deps: PcDeps,
): Promise<MediaResult> {
  if (input.bytes.length === 0)
    return { ok: false, error: "rejected", detail: "empty" };
  if (input.bytes.length > MAX_MEDIA_BYTES)
    return { ok: false, error: "too_large" };
  const requestId = input.requestId ?? newRequestId();
  const kind: MediaKind = input.kind;
  return withRetry<MediaResult>(
    "media",
    mediaBody({ ...input, requestId }),
    MEDIA_TIMEOUT_MS,
    deps,
    {
      project: input.project,
      taskId: input.taskId ?? null,
      kind,
      bytes: input.bytes.length,
    },
    (status, data) => {
      if (status !== 200) {
        const f = statusFailure(status, data);
        return "retry" in f
          ? { done: false, detail: f.retry }
          : {
              done: true,
              result: { ok: false, error: f.final, detail: f.detail },
            };
      }
      if (
        data.ok === true &&
        typeof data.text === "string" &&
        data.text.trim() !== ""
      )
        return { done: true, result: { ok: true, text: data.text } };
      const code = typeof data.error === "string" ? data.error : "bad_response";
      const final = FINAL_PC_ERRORS[code];
      return final
        ? { done: true, result: { ok: false, error: final, detail: code } }
        : { done: false, detail: code };
    },
    (detail) => ({ ok: false, error: "unavailable", detail }),
  );
}

/**
 * Вопрос головной сессии проекта → `{ questions_for_client, approach, hours, note }`. Ответ проверяется ещё раз
 * здесь (validateAnswer): ПК — чужая сторона для сервиса, и кривой JSON не должен доехать до клиента.
 */
export async function askHeadSession(
  input: Omit<AskInput, "requestId"> & { requestId?: string },
  deps: PcDeps,
): Promise<AskResult> {
  if (input.question.trim() === "")
    return { ok: false, error: "rejected", detail: "question" };
  if (
    input.question.length > MAX_QUESTION_CHARS ||
    contextChars(input.context) > MAX_CONTEXT_CHARS
  )
    return { ok: false, error: "too_large" };
  const requestId = input.requestId ?? newRequestId();
  return withRetry<AskResult>(
    "ask",
    askBody({ ...input, requestId }),
    ASK_TIMEOUT_MS,
    deps,
    { project: input.project, taskId: input.taskId },
    (status, data) => {
      if (status !== 200) {
        const f = statusFailure(status, data);
        return "retry" in f
          ? { done: false, detail: f.retry }
          : {
              done: true,
              result: { ok: false, error: f.final, detail: f.detail },
            };
      }
      if (data.ok === true) {
        const answer = validateAnswer(data.answer);
        if (answer === null) return { done: false, detail: "bad_answer" };
        return {
          done: true,
          result: {
            ok: true,
            answer,
            mode: data.mode === "fresh" ? "fresh" : "resume",
          },
        };
      }
      // Сессия на ПК не ответила (таймаут, нет сессии, секрет в ответе, кривой JSON) — повтор, затем «недоступна»
      return {
        done: false,
        detail:
          typeof data.error === "string"
            ? data.error.replace(/[^a-z0-9_-]/gi, "").slice(0, 40)
            : "bad_response",
      };
    },
    (detail) => ({ ok: false, error: "unavailable", detail }),
  );
}
