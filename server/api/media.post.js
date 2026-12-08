import { recognizeOnPc } from "../pc/client";
import { classify } from "../utils/food";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
export default defineEventHandler(async (e) => {
  if (Number(getHeader(e, "content-length")) > 12 * 1024 * 1024)
    throw createError({ statusCode: 413 });
  const parts = await readMultipartFormData(e);
  const photo = parts?.find((x) => x.name === "file"),
    kind = parts?.find((x) => x.name === "kind")?.data.toString();
  if ((photo?.data.length || 0) > 11 * 1024 * 1024)
    throw createError({ statusCode: 413 });
  if (!photo?.data.length || !["voice", "dish", "product"].includes(kind))
    throw createError({ statusCode: 400 });
  const runner =
    process.env.RUNNER_URL && process.env.RUNNER_SECRET
      ? { url: process.env.RUNNER_URL, secret: process.env.RUNNER_SECRET }
      : null;
  if (runner) {
    const res = await recognizeOnPc(
      {
        project: process.env.RUNNER_PROJECT || "family-menu",
        kind: kind === "voice" ? "voice" : "image",
        mime: photo.type || "application/octet-stream",
        bytes: photo.data,
      },
      { runner },
    );
    if (res.ok) return { text: res.text, source: "Ваш ПК" };
    if (kind === "voice")
      throw createError({
        statusCode: 503,
        data: { message: "ПК не распознал запись: " + res.error },
      });
  }
  if (kind === "voice")
    throw createError({
      statusCode: 503,
      data: {
        message:
          "Для распознавания записи укажите RUNNER_URL и RUNNER_SECRET в .env.",
      },
    });
  if (kind === "dish") {
    const choices = await classify(photo.data);
    return { text: choices[0], choices, source: "Локальная модель Food-101" };
  }
  const dir = await mkdtemp(join(tmpdir(), "menu-ocr-"));
  try {
    const path = join(dir, "image");
    await writeFile(path, photo.data);
    const { stdout } = await promisify(execFile)(
      "tesseract",
      [path, "stdout", "--tessdata-dir", resolve("models"), "-l", "rus"],
      { timeout: 25000 },
    );
    return { text: stdout.trim(), source: "Надпись на упаковке" };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
