export default defineEventHandler((event) => {
  const path = getRequestURL(event).pathname;
  const read = ["GET", "HEAD"].includes(event.method);
  if (read && path.startsWith("/_nuxt/")) return;
  setResponseHeader(event, "Cache-Control", "private, no-store");
  if (read && (path === "/login" || path === "/healthz")) return;
  if (!pinConfigured())
    throw createError({ statusCode: 503, statusMessage: "PIN not configured" });
  if (path === "/access/login" && event.method === "POST") return;
  if (activeSession(getCookie(event, cookieName))) return;
  if (read && path === "/") return sendRedirect(event, "/login", 302);
  return sendError(
    event,
    createError({ statusCode: 401, statusMessage: "Sign in required" }),
  );
});
