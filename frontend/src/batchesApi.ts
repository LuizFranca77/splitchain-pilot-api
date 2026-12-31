const API_BASE = "https://splitchain-pilot-api.onrender.com";

export async function simulateBatch(cnpj: string) {
  const cleaned = cnpj.replace(/\D/g, "");
  const res = await fetch(`${API_BASE}/api/batches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cnpj: cleaned }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data.batch;
}

export async function listBatches() {
  const res = await fetch(`${API_BASE}/api/batches`);
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data.batches;
}
