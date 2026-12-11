import { describe, expect, it } from "vitest";
import {
  cellAmount,
  cellBool,
  cellDate,
  ImportRejected,
  parseImportRows,
  previewImport,
  readSheet,
  suggestMatch,
  type FieldSpec,
} from "./excel-import";
import { MAX_IMPORT_ROWS } from "./limits";
import { z } from "zod";

const csv = (content: string, name = "import.csv") => new File([content], name, { type: "text/csv" });

const FIELDS = {
  date: { label: "Date", kind: "date", required: true, aliases: ["date", "jour"] },
  amount: { label: "Montant TTC", required: true, aliases: ["montant", "montant ttc"] },
  note: { label: "Note", aliases: ["note"] },
} satisfies Record<string, FieldSpec>;

describe("cellDate", () => {
  it("lit les dates Excel (UTC) et les numéros de série", () => {
    expect(cellDate(new Date(Date.UTC(2026, 10, 15)))).toBe("2026-11-15");
    expect(cellDate(46341)).toBe("2026-11-15");
  });

  it("lit les dates texte, dans l'ordre demandé", () => {
    expect(cellDate("2026-11-15")).toBe("2026-11-15");
    expect(cellDate("2026/11/5")).toBe("2026-11-05");
    expect(cellDate("2026-11-15T10:30:00Z")).toBe("2026-11-15");
    expect(cellDate("2026-11-15 10:30")).toBe("2026-11-15");
    expect(cellDate("15/11/2026")).toBe("2026-11-15");
    expect(cellDate("5.11.26")).toBe("2026-11-05");
    expect(cellDate("11/15/2026", "mdy")).toBe("2026-11-15");
  });

  it.each(["", "abc", "12", "31/02/2026", "15/13/2026", "2026-11-15 n'importe quoi", 12, null])(
    "%j n'est pas une date",
    (v) => {
      expect(cellDate(v)).toBeNull();
    },
  );
});

describe("cellAmount", () => {
  it("arrondit au millième", () => {
    expect(cellAmount(12.3456)).toEqual({ ok: true, millis: 12_346 });
    expect(cellAmount("1 250,5")).toEqual({ ok: true, millis: 1_250_500 });
  });

  it.each([
    ["", "Montant manquant."],
    ["abc", "Montant « abc » invalide."],
    [0, "Le montant doit être supérieur à 0."],
    [-2, "Le montant doit être supérieur à 0."],
    [1e12, "Montant trop élevé."],
  ])("%j → %s", (v, error) => {
    expect(cellAmount(v)).toEqual({ ok: false, error });
  });
});

describe("cellBool", () => {
  it("comprend oui / non et laisse la valeur par défaut si vide", () => {
    expect(cellBool("Oui", false)).toBe(true);
    expect(cellBool("INACTIVE", true)).toBe(false);
    expect(cellBool("", true)).toBe(true);
    expect(cellBool("peut-être", true)).toBeNull();
  });
});

describe("suggestMatch", () => {
  const options = [
    { value: "1", label: "Matières premières" },
    { value: "2", label: "Énergie" },
    { value: "3", label: "Transport" },
  ];
  it("propose l'option la plus proche, sans tenir compte des accents", () => {
    expect(suggestMatch("energie steg", options)).toBe("2");
    expect(suggestMatch("matiere premiere", options)).toBe("1");
    expect(suggestMatch("TRANSPORT", options)).toBe("3");
    expect(suggestMatch("loyer", options)).toBeUndefined();
  });
});

describe("readSheet", () => {
  it("reconnaît les colonnes par leur intitulé, même sous une ligne de titre", async () => {
    const res = await readSheet(csv("Relevé de novembre\nMontant TTC;Jour;Note\n12,5;15/11/2026;café\n"), FIELDS);
    expect(res.needsMapping).toBe(false);
    if (res.needsMapping) return;
    expect(res.info.mapping.headerRow).toBe(1);
    expect(res.rows).toEqual([{ line: 3, cells: { date: "15/11/2026", amount: "12,5", note: "café" } }]);
  });

  it("devine l'ordre des dates (MM/JJ) à partir des valeurs", async () => {
    const res = await readSheet(csv("date,montant\n11/25/2026,10\n"), FIELDS);
    expect(!res.needsMapping && res.dateOrder).toBe("mdy");
  });

  it("demande la correspondance si un champ obligatoire n'est pas reconnu", async () => {
    const res = await readSheet(csv("Quand,Combien\n15/11/2026,10\n"), FIELDS);
    expect(res.needsMapping).toBe(true);
    expect(res.info.source.map((c) => c.header)).toEqual(["Quand", "Combien"]);
  });

  it("applique une correspondance choisie, après contrôle", async () => {
    const file = csv("Quand,Combien\n15/11/2026,10\n");
    const mapping = { headerRow: 0, hasHeader: true, columns: { date: 0, amount: 1 }, dateOrder: "dmy" as const };
    const res = await readSheet(file, FIELDS, { mapping });
    expect(!res.needsMapping && res.rows).toEqual([{ line: 2, cells: { date: "15/11/2026", amount: "10" } }]);

    const twice = { ...mapping, columns: { date: 0, amount: 0 } };
    await expect(readSheet(file, FIELDS, { mapping: twice })).rejects.toThrow(ImportRejected);
  });

  it("refuse un fichier vide", async () => {
    await expect(readSheet(csv(" \n\n"), FIELDS)).rejects.toThrow("Le fichier est vide.");
  });
});

describe("previewImport", () => {
  const form = (file: File) => {
    const fd = new FormData();
    fd.set("file", file);
    return fd;
  };

  it("contrôle le format du fichier", async () => {
    const res = await previewImport(form(csv("x", "notes.txt")), FIELDS, () => ({ rows: [], errors: [] }));
    expect(res).toEqual({ ok: false, error: expect.stringContaining("Format non pris en charge") });
  });

  it("renvoie les lignes résolues avec la correspondance utilisée", async () => {
    const res = await previewImport(form(csv("date;montant\n15/11/2026;10\n")), FIELDS, (rows) => ({
      rows: rows.map((r) => ({ line: r.line })),
      errors: [],
    }));
    expect(res.ok && res.data?.rows).toEqual([{ line: 2 }]);
    expect(res.ok && res.data?.mapping?.mapping.columns).toEqual({ date: 0, amount: 1, note: null });
  });

  it("transforme un refus de lecture en message affichable", async () => {
    const res = await previewImport(form(csv("\n")), FIELDS, () => ({ rows: [], errors: [] }));
    expect(res).toEqual({ ok: false, error: "Le fichier est vide." });
  });
});

describe("parseImportRows", () => {
  const schema = z.object({ line: z.number() });
  it("revalide les lignes renvoyées par le navigateur", () => {
    expect(parseImportRows(schema, [{ line: 1 }])).toEqual([{ line: 1 }]);
    expect(parseImportRows(schema, [])).toBeNull();
    expect(parseImportRows(schema, [{ line: "1" }])).toBeNull();
    expect(
      parseImportRows(
        schema,
        Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => ({ line: i })),
      ),
    ).toBeNull();
  });
});
