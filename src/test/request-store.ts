/** Requête simulée lue par les `cookies()` / `headers()` de Next (mock dans setup.ts). Sans dépendance. */
export const request = { headers: new Headers(), cookies: new Map<string, string>() };
