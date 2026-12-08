export default defineEventHandler((event) => {
  closeSession(getCookie(event, cookieName));
  deleteCookie(event, cookieName, {
    secure: true,
    httpOnly: true,
    sameSite: "strict",
    path: "/",
  });
  return { ok: true };
});
