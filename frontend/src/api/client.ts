const API_BASE = import.meta.env.VITE_API_BASE || "";

export async function apiGet<T>(url: string): Promise<T> {
  const r = await fetch(`${API_BASE}${url}`);
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}

export async function apiPost<T>(url: string, body: any): Promise<T> {
  const r = await fetch(`${API_BASE}${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}