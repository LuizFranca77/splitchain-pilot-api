import type { PilotSector } from "./pilotLeads";

export interface PilotLeadDetails {
  empresa?: string;
  contato?: string;
  setor?: PilotSector | string;
  platform?: string;
  email?: string;
  telefone?: string;
}

export interface PilotLeadLogItem {
  id: string;
  event_type: string;
  details: PilotLeadDetails;
  setor?: PilotSector | string | null;
}

export interface PilotLeadsListResponse {
  ok: boolean;
  count: number;
  items: PilotLeadLogItem[];
  error?: string;
}

export interface ListarLeadsPilotoParams {
  setor?: PilotSector | string;
  limit?: number;
}

const PILOT_LEADS_URL =
  "https://splitchain-pilot-api-v2.onrender.com/api/pilot/leads";

export async function listarLeadsPiloto(
  params: ListarLeadsPilotoParams = {}
): Promise<PilotLeadsListResponse> {
  const query = new URLSearchParams();

  if (params.setor && params.setor.trim()) {
    query.set("setor", params.setor.trim());
  }

  if (typeof params.limit === "number" && Number.isFinite(params.limit)) {
    const clampedLimit = Math.min(Math.max(Math.trunc(params.limit), 1), 100);
    query.set("limit", String(clampedLimit));
  }

  const url = query.toString()
    ? `${PILOT_LEADS_URL}?${query.toString()}`
    : PILOT_LEADS_URL;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as PilotLeadsListResponse;

    if (!response.ok) {
      throw new Error(
        data.error || `Falha ao consultar leads (HTTP ${response.status}).`
      );
    }

    return data;
  } finally {
    clearTimeout(timeoutId);
  }
}
