import { beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";
import { RegionsService } from "../src/services/RegionsService.js";
import { RegionsController } from "../src/controllers/RegionsController.js";

const db = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../src/database/pool.js", () => ({ pool: db }));
beforeEach(() => { vi.restoreAllMocks(); db.query.mockReset(); });

describe("municípios atendidos pela distribuidora na UF", () => {
  it("aplica distribuidora e UF tanto à contagem quanto à página", async () => {
    db.query.mockResolvedValueOnce({ rows: [{ total: 1 }] }).mockResolvedValueOnce({ rows: [
      { nome: "Cidade atendida", uf: "SP", total_ativos: 2, lat: -23, lng: -45 },
    ] });
    const result = await new RegionsService().listMunicipio({ distribuidora: " EDP SP ", uf: "sp", pagina: 1, limite: 100 });
    expect(result.dados.map((city) => city.nome)).toEqual(["Cidade atendida"]);
    expect(result.paginacao.total).toBe(1);
    expect(db.query).toHaveBeenCalledTimes(2);
    for (const [sql, values] of db.query.mock.calls) {
      expect(sql).toContain("UPPER(d.nome) = UPPER($1)");
      expect(sql).toContain("UPPER(m.uf) = $2");
      expect(sql).toContain("EXISTS");
      expect(values.slice(0, 2)).toEqual(["EDP SP", "SP"]);
    }
  });

  it("encaminha os dois filtros sem substituir a consulta por um catálogo estadual", async () => {
    const list = vi.spyOn(RegionsService.prototype, "listMunicipio").mockResolvedValue({ dados: [], paginacao: { pagina: 1, limite: 100, total: 0, totalPaginas: 0 } });
    const global = vi.spyOn(RegionsService.prototype, "findGlobalMun");
    const controller = new RegionsController(); const app = Fastify();
    app.get("/municipios", (request, reply) => controller.ListMunicipios(request as Parameters<RegionsController["ListMunicipios"]>[0], reply));
    try {
      const response = await app.inject("/municipios?distribuidora=EDP%20SP&uf=SP&pagina=1&limite=100");
      expect(response.statusCode).toBe(200);
      expect(list).toHaveBeenCalledWith(expect.objectContaining({ distribuidora: "EDP SP", uf: "SP" }));
      expect(global).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });
});
