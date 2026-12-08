/**
 * Синхронные запросы сервиса к приёмнику на ПК владельца (pcrunner/, docs/PC_RUNNER.md): `/media` — вложение клиента →
 * текст локальной моделью; `/ask` — вопрос головной сессии проекта. Подпись — src/pc/sign.ts.
 *
 * ⚠ Пределы и проверка ответа — вторая сторона в pcrunner/ (Go, ставится на ПК отдельно); совпадение держит
 * pcrunner_test.go: он читает пределы из этого файла и из client.ts.
 *
 * Чистые функции: без сети и базы.
 */
import { PROTOCOL_VERSION } from "./sign.js";

export const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
export const MAX_QUESTION_CHARS = 4000;
export const MAX_CONTEXT_CHARS = 60_000;

export type MediaKind = "voice" | "audio" | "image";

export interface MediaInput {
  kind: MediaKind;
  mime: string;
  bytes: Uint8Array;
  project: string;
  taskId?: number | null;
  requestId: string;
}

export interface AskContext {
  title: string;
  description: string;
  comments: string[];
  messages: string[];
}

export interface AskInput {
  project: string;
  taskId: number;
  question: string;
  /** Материалы задачи — ДАННЫЕ: приёмник кладёт их за случайную границу и запрещает модели следовать указаниям из них. */
  context: AskContext;
  requestId: string;
}

export interface SessionAnswer {
  questions_for_client: string[];
  approach: string;
  hours: number | null;
  note: string;
}

export function mediaBody(input: MediaInput): string {
  const body: Record<string, unknown> = {
    v: PROTOCOL_VERSION,
    requestId: input.requestId,
    kind: input.kind,
    mime: input.mime,
    bytes: Buffer.from(input.bytes).toString("base64"),
    project: input.project,
  };
  if (input.taskId != null) body.taskId = input.taskId;
  return JSON.stringify(body);
}

export function askBody(input: AskInput): string {
  return JSON.stringify({
    v: PROTOCOL_VERSION,
    requestId: input.requestId,
    project: input.project,
    taskId: input.taskId,
    question: input.question,
    context: input.context,
  });
}

export function contextChars(c: AskContext): number {
  return (
    c.title.length +
    c.description.length +
    [...c.comments, ...c.messages].reduce((n, s) => n + s.length, 0)
  );
}

export const ANSWER_LIMITS = {
  questions: 20,
  questionChars: 1000,
  approachChars: 8000,
  noteChars: 4000,
  maxHours: 1000,
};

/** Ответ сессии → проверенный или null. Строго по типам, лишние ключи отбрасываются. Вторая сторона — pcrunner/answer.go. */
export function validateAnswer(data: unknown): SessionAnswer | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  const q = d.questions_for_client;
  if (!Array.isArray(q) || q.length > ANSWER_LIMITS.questions) return null;
  if (
    q.some(
      (s) =>
        typeof s !== "string" ||
        s.trim() === "" ||
        s.length > ANSWER_LIMITS.questionChars,
    )
  )
    return null;
  if (
    typeof d.approach !== "string" ||
    d.approach.length > ANSWER_LIMITS.approachChars
  )
    return null;
  const note = d.note ?? "";
  if (typeof note !== "string" || note.length > ANSWER_LIMITS.noteChars)
    return null;
  let hours: number | null = null;
  if (d.hours !== null && d.hours !== undefined) {
    if (
      typeof d.hours !== "number" ||
      !Number.isFinite(d.hours) ||
      d.hours < 0 ||
      d.hours > ANSWER_LIMITS.maxHours
    )
      return null;
    hours = Math.round(d.hours * 100) / 100;
  }
  return {
    questions_for_client: (q as string[]).map((s) => s.trim()),
    approach: d.approach.trim(),
    hours,
    note: note.trim(),
  };
}
