export type PilotSector = "industria" | "comercio" | "servicos";

export interface PilotLeadInput {
  empresa: string;
  contato: string;
  setor: PilotSector | string;
  email?: string;
  telefone?: string;
}

export interface PilotLeadResponse {
  ok: boolean;
  logged?: boolean;
  setor?: PilotSector;
  error?: string;
}

const PILOT_LEADS_URL =
  "https://splitchain-pilot-api-v2.onrender.com/api/pilot/leads";

export async function enviarLeadPiloto(
  lead: PilotLeadInput
): Promise<PilotLeadResponse> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await fetch(PILOT_LEADS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        empresa: lead.empresa.trim(),
        contato: lead.contato.trim(),
        setor: lead.setor.trim(),
        ...(lead.email ? { email: lead.email.trim() } : {}),
        ...(lead.telefone ? { telefone: lead.telefone.trim() } : {}),
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as PilotLeadResponse;
    if (!response.ok) {
      throw new Error(data.error || `Falha ao enviar lead (HTTP ${response.status}).`);
    }
    return data;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
