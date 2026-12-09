// T3's route. The hosted web app keeps it in the path (/env/thread); the
// desktop app uses hash history (#/env/thread), so the path there is always "/".

const isHashRoute = (win) => typeof win.location.hash === "string" && win.location.hash.startsWith("#/");

/** The T3 route path, from the hash under desktop hash history, else from the URL path. */
export function routePath(win) {
  if (!isHashRoute(win)) return win.location.pathname;
  const path = win.location.hash.slice(1);
  const end = path.search(/[?#]/);
  return end === -1 ? path : path.slice(0, end);
}

/** The URL to push for a route path, matching how T3 keeps its routes in this window. */
export function routeHref(win, path) {
  return isHashRoute(win) ? `#${path}` : path;
}
