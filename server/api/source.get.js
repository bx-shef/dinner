import { createReadStream, existsSync } from "node:fs";
export default defineEventHandler((e) => {
  const path = "downloads/family-menu.zip";
  if (!existsSync(path)) throw createError({ statusCode: 404 });
  setHeader(e, "Content-Disposition", 'attachment; filename="family-menu.zip"');
  setHeader(e, "Content-Type", "application/zip");
  return sendStream(e, createReadStream(path));
});
