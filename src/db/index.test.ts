import { describe, expect, it } from "vitest";
import { resetDb } from "@/test/db";
import { categories } from "./schema";
import { db, isUniqueViolation } from ".";

describe("isUniqueViolation", () => {
  it("reconnaît le refus d'un doublon par la base, et seulement lui", async () => {
    await resetDb();
    await db.insert(categories).values({ name: "Eau", color: "#2a78d6" });
    const error = await db
      .insert(categories)
      .values({ name: "Eau", color: "#2a78d6" })
      .catch((e: unknown) => e);
    expect(isUniqueViolation(error)).toBe(true);
    expect(isUniqueViolation(new Error("autre chose"))).toBe(false);
    expect(isUniqueViolation("texte")).toBe(false);
  });
});
