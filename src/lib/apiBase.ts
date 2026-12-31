/**
 * Resolves the API prefix automatically so the exact same build runs cleanly
 * both on root domains (localhost:8238, invites.navigatorslab.com) and subpath
 * deployments (navigatorslab.com/invite/).
 */
export function getApiPrefix(): string {
  if (typeof window === "undefined") return "/api";
  const path = window.location.pathname;
  if (path === "/invite" || path.startsWith("/invite/")) {
    return "/invite/api";
  }
  return "/api";
}

export function apiUrl(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${getApiPrefix()}${clean}`;
}
