/** Pages reachable without a session (paths without the locale prefix). */
export const PUBLIC_PATHS = ['/login', '/auth/callback', '/403', '/404'];

/** True for a public page; `pathname` includes the locale, e.g. /fr/login. */
export const isPublicPath = (pathname: string): boolean => {
  const withoutLocale = pathname.replace(/^\/[^/]+/, '');
  return PUBLIC_PATHS.some((p) => withoutLocale === p || withoutLocale.startsWith(`${p}/`));
};
