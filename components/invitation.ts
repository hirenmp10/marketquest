const key = "mq-private-invitation";
const valid = /^[a-f0-9]{20}(?:[a-f0-9]{12})?$/;

export function saveInvitation(token: string) {
  if (!valid.test(token)) return false;
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ token, until: Date.now() + 7 * 86400000 }),
    );
    return true;
  } catch {
    return false;
  }
}
export function captureInvitation() {
  const token = new URLSearchParams(location.hash.slice(1)).get("invite");
  if (token && valid.test(token)) {
    if (!saveInvitation(token)) return token;
    history.replaceState(null, "", location.pathname + location.search);
    return token;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (saved?.until > Date.now() && valid.test(saved.token))
      return saved.token as string;
    localStorage.removeItem(key);
  } catch {
    /* Restricted storage can use the original invitation link. */
  }
  return "";
}
export function forgetInvitation() {
  try {
    localStorage.removeItem(key);
  } catch {
    /* Storage is optional. */
  }
}
