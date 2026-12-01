/**
 * © 2026 MyDebugger Contributors – MIT License
 */

// Tools whose page content is private: no analytics at all (clicks carry labels, errors carry text).
export const PRIVATE_ROUTES = ['/mermaid-editor'];

export const isPrivateRoute = (path = window.location.pathname): boolean =>
  PRIVATE_ROUTES.some((r) => path === r || path.startsWith(`${r}/`));
