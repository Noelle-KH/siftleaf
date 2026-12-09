export const API_BASE_URL: string = (
  (import.meta.env?.VITE_API_BASE_URL as string | undefined) ?? ""
).replace(/\/+$/, "");

export function apiUrl(path: string, baseUrl: string = API_BASE_URL): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return cleanBase ? `${cleanBase}${normalizedPath}` : normalizedPath;
}
