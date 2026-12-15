import { describe, expect, it } from "vitest";
import { MigrationError, migrateDocument, migrateRaw, type Migration } from "@/core/migrations";
import { createCv } from "@/core/model/factory";
import { SCHEMA_VERSION } from "@/core/model/schema";

describe("migrations", () => {
  it("passes through current-version documents", () => {
    const doc = createCv({ language: "he" });
    expect(migrateDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });

  it("1 → 2: adds theme.datePosition by document language", () => {
    for (const language of ["he", "en"] as const) {
      const doc = JSON.parse(JSON.stringify(createCv({ language })));
      delete doc.theme.datePosition;
      doc.schemaVersion = 1;
      const out = migrateDocument(doc);
      expect(out.schemaVersion).toBe(SCHEMA_VERSION);
      // 1 → 2 gives Hebrew a date column; 2 → 3 then moves it above the entry.
      expect(out.theme.datePosition).toBe(language === "he" ? "above" : "end");
    }
  });

  it("2 → 3: Hebrew documents on the old date column move to dates above the entry", () => {
    const cases = [
      ["he", "start", "above"],
      ["he", "end", "end"],
      ["en", "start", "start"],
      ["en", "end", "end"],
    ] as const;
    for (const [language, before, after] of cases) {
      const doc = JSON.parse(JSON.stringify(createCv({ language })));
      doc.theme.datePosition = before;
      doc.schemaVersion = 2;
      expect(migrateDocument(doc).theme.datePosition).toBe(after);
    }
  });

  it("rejects input without a schemaVersion", () => {
    const { schemaVersion: _omit, ...rest } = createCv({ language: "en" });
    void _omit;
    expect(() => migrateDocument(rest)).toThrow(MigrationError);
    expect(() => migrateDocument("nope")).toThrow(MigrationError);
  });

  it("rejects documents from a newer app version", () => {
    const doc = { ...createCv({ language: "en" }), schemaVersion: SCHEMA_VERSION + 1 };
    expect(() => migrateDocument(doc)).toThrow(/newer/);
  });

  it("applies a migration chain in order", () => {
    const chain: Migration[] = [
      { from: 1, description: "rename a → b", up: (d) => ({ ...d, b: d.a, a: undefined }) },
      { from: 2, description: "b → c (uppercase)", up: (d) => ({ ...d, c: String(d.b).toUpperCase() }) },
    ];
    const out = migrateRaw({ schemaVersion: 1, a: "x" }, chain, 3);
    expect(out).toMatchObject({ schemaVersion: 3, b: "x", c: "X" });
  });

  it("fails when a migration step is missing", () => {
    expect(() => migrateRaw({ schemaVersion: 1 }, [], 2)).toThrow(/No migration/);
  });

  it("rejects structurally invalid documents", () => {
    const doc = { ...createCv({ language: "he" }), language: "fr" };
    expect(() => migrateDocument(doc)).toThrow(/Invalid document/);
  });
});
