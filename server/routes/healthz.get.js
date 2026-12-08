export default defineEventHandler(async () => {
  if (!pinConfigured()) throw createError({ statusCode: 503 });
  await household();
  return { ok: true };
});
