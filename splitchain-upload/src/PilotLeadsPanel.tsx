import { useEffect, useState } from "react";
import { PilotLeadForm } from "./PilotLeadForm";
import { listarLeadsPiloto, type PilotLeadLogItem } from "./pilotLeadsQuery";

export function PilotLeadsPanel() {
  const [setor, setSetor] = useState<string>("servicos");
  const [limit, setLimit] = useState<number>(10);
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [items, setItems] = useState<PilotLeadLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function carregarLeads() {
    setLoading(true);
    setError(null);
    try {
      const res = await listarLeadsPiloto({
        setor: setor === "todos" ? undefined : setor,
        limit,
      });
      setItems(res.items ?? []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void carregarLeads();
  }, [setor, limit, reloadTick]);

  return (
    <section>
      <PilotLeadForm onCreated={() => setReloadTick((n) => n + 1)} />

      <div>
        <select value={setor} onChange={(e) => setSetor(e.target.value)}>
          <option value="todos">Todos os setores</option>
          <option value="industria">Indústria</option>
          <option value="comercio">Comércio</option>
          <option value="servicos">Serviços</option>
        </select>
        <input
          type="number"
          min={1}
          max={100}
          value={limit}
          onChange={(e) => setLimit(Number(e.target.value) || 10)}
        />
        <button type="button" onClick={() => setReloadTick((n) => n + 1)} disabled={loading}>
          {loading ? "Carregando..." : "Atualizar"}
        </button>
      </div>

      {error && <p>{error}</p>}

      <table>
        <thead>
          <tr>
            <th>Empresa</th>
            <th>Contato</th>
            <th>Setor</th>
            <th>Plataforma</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>{item.details?.empresa ?? "-"}</td>
              <td>{item.details?.contato ?? "-"}</td>
              <td>{item.setor ?? item.details?.setor ?? "-"}</td>
              <td>{item.details?.platform ?? "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
