export default defineEventHandler(async (event) => {
  if (!getHeader(event, "content-type")?.startsWith("application/json"))
    throw createError({ statusCode: 415 });
  const body = await readBody(event);
  try {
    checkPin(body?.pin);
  } catch (error) {
    return sendError(event, error);
  }
  setCookie(event, cookieName, openSession(), {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: sessionSeconds,
  });
  return { ok: true };
});
