export function resolveShowcaseUrl(url: string): string {
  if (!url) return "";
  const pathname = (globalThis as { location?: { pathname?: string } }).location?.pathname ?? "";
  const isSubpath = pathname === "/invite" || pathname.startsWith("/invite/");
  if (isSubpath && url.startsWith("/showcase/")) {
    return `/invite${url}`;
  }
  return url;
}
