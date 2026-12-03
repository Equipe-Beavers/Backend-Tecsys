import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../src/database/pool.js", () => ({ pool: database }));
vi.mock("../src/database/supabase.js", () => ({ supabase: {} }));

import { createTestApp } from "./helpers/create-test-app.js";

beforeEach(() => database.query.mockReset());

const importedPoint = {
  origem: "bdgd",
  id_ativo_bdgd: "POSTE:123",
  tipo_ativo: "POSTE",
  rotulo: "123",
  papel: "candidato",
  prioridade: null,
  latitude: -23.55,
  longitude: -46.63,
  relevo_m: null,
  atributos: { material: "concreto" },
};

describe("POST /study/:id/points", () => {
  it("continues accepting a single point for the study boundary", async () => {
    database.query
      .mockResolvedValueOnce({ rows: [{ id_estudo: 12 }] })
      .mockResolvedValueOnce({ rows: [{ id_estudo_ponto: 31 }] });
    const app = createTestApp();

    const response = await app.inject({
      method: "POST",
      url: "/study/12/points",
      payload: {
        id_estudo: 12,
        origem: "manual",
        id_ativo_bdgd: null,
        tipo_ativo: null,
        rotulo: "Vértice 1",
        papel: "ambos",
        prioridade: null,
        latitude: -23.55,
        longitude: -46.63,
        relevo_m: 760.4,
        atributos: { tipo_ponto: "vertice_area", indice: 0 },
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json().data.id_estudo_ponto).toBe(31);
    await app.close();
  });

  it("persists imported points through the same endpoint used for single points", async () => {
    database.query
      .mockResolvedValueOnce({ rows: [{ id_estudo: 12 }] })
      .mockResolvedValueOnce({ rows: [{ id_estudo_ponto: 32 }] });
    const app = createTestApp();

    const response = await app.inject({
      method: "POST",
      url: "/study/12/points",
      payload: { pontos: [importedPoint] },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json().data.inseridos).toBe(1);
    expect(database.query.mock.calls[1]?.[0]).toContain("jsonb_to_recordset");
    expect(database.query.mock.calls[1]?.[1]).toEqual([
      12,
      JSON.stringify([importedPoint]),
    ]);
    await app.close();
  });

  it("rejects a batch larger than the supported limit before database writes", async () => {
    const app = createTestApp();

    const response = await app.inject({
      method: "POST",
      url: "/study/12/points",
      payload: { pontos: Array.from({ length: 251 }, () => importedPoint) },
    });

    expect(response.statusCode).toBe(400);
    expect(database.query).not.toHaveBeenCalled();
    await app.close();
  });
});
