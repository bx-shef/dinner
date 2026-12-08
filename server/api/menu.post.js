import { randomUUID } from "node:crypto";
export default defineEventHandler(async (e) => {
  const { action, rev } = await readBody(e);
  if (!action || typeof action !== "object")
    throw createError({ statusCode: 400 });
  if (["recipe", "ingredient"].includes(action.type)) action.id = randomUUID();
  return household(action, rev);
});
