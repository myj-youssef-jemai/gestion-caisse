import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "@/test/db";
import { clearFailures, isBlocked, MAX_FAILURES, recordFailure, WINDOW_MS } from "./rate-limit";

const IP = "203.0.113.7";

describe("limitation des tentatives de connexion", () => {
  beforeEach(resetDb);

  it(`bloque après ${MAX_FAILURES} échecs dans la fenêtre`, async () => {
    const t0 = 1_000_000;
    for (let i = 0; i < MAX_FAILURES - 1; i++) await recordFailure(IP, t0 + i);
    expect(await isBlocked(IP, t0 + 100)).toBe(false);
    await recordFailure(IP, t0 + 100);
    expect(await isBlocked(IP, t0 + 200)).toBe(true);
    expect(await isBlocked("198.51.100.1", t0 + 200)).toBe(false);
  });

  it("débloque à la fin de la fenêtre, qui démarre au premier échec", async () => {
    const t0 = 1_000_000;
    for (let i = 0; i < MAX_FAILURES; i++) await recordFailure(IP, t0 + i * 1000);
    expect(await isBlocked(IP, t0 + WINDOW_MS - 1)).toBe(true);
    expect(await isBlocked(IP, t0 + WINDOW_MS)).toBe(false);
    // Nouvel échec après expiration : le compteur repart de 1.
    await recordFailure(IP, t0 + WINDOW_MS);
    for (let i = 0; i < MAX_FAILURES - 2; i++) await recordFailure(IP, t0 + WINDOW_MS + 1);
    expect(await isBlocked(IP, t0 + WINDOW_MS + 2)).toBe(false);
  });

  it("une connexion réussie remet le compteur à zéro", async () => {
    for (let i = 0; i < MAX_FAILURES; i++) await recordFailure(IP, 5_000);
    await clearFailures(IP);
    expect(await isBlocked(IP, 5_001)).toBe(false);
  });
});
