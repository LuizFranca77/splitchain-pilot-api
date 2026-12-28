import { useState, type FormEvent } from "react";
import { enviarLeadPiloto, type PilotLeadResponse } from "./pilotLeads";

interface PilotLeadFormProps {
  onCreated?: () => void;
}

export function PilotLeadForm({ onCreated }: PilotLeadFormProps) {
  const [empresa, setEmpresa] = useState("");
  const [contato, setContato] = useState("");
  const [setor, setSetor] = useState("industria");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PilotLeadResponse | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await enviarLeadPiloto({ empresa, contato, setor });
      setResult(res);
      setEmpresa("");
      setContato("");
      if (res?.ok) {
        onCreated?.();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <input value={empresa} onChange={(e) => setEmpresa(e.target.value)} placeholder="Empresa" required />
      <input value={contato} onChange={(e) => setContato(e.target.value)} placeholder="Contato" required />
      <select value={setor} onChange={(e) => setSetor(e.target.value)}>
        <option value="industria">Indústria</option>
        <option value="comercio">Comércio</option>
        <option value="servicos">Serviços</option>
      </select>
      <button type="submit" disabled={loading}>
        {loading ? "Enviando (aguarde se o Render acordar)..." : "Enviar lead"}
      </button>
      {error && <p>{error}</p>}
      {result?.ok && <p>Lead registrado no setor: {result.setor}</p>}
    </form>
  );
}
