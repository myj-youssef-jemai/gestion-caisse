import fs from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, login, open, test } from "./fixtures";

/**
 * Petits écrans : rien ne doit sortir de l'écran ni être tronqué. Renvoie la liste des éléments fautifs
 * (le contenu d'une zone prévue pour défiler horizontalement, comme un tableau, est ignoré).
 */
function overflowing(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const issues: string[] = [];
    if (document.documentElement.scrollWidth > vw)
      issues.push(`page : ${document.documentElement.scrollWidth} > ${vw}`);
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || el.closest(".splash, [aria-hidden=true], .sr-only"))
        continue;
      if (el.offsetParent === null && cs.position !== "fixed") continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      let scroller = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== "visible") scroller = true;
      }
      const name = `${el.tagName.toLowerCase()} « ${(el.getAttribute("aria-label") ?? el.innerText ?? "").slice(0, 30)} »`;
      if (!scroller && (r.right > vw + 0.5 || r.left < -0.5)) issues.push(`hors écran : ${name}`);
      if (el instanceof HTMLInputElement && el.type === "date" && r.width < 110) issues.push(`date tronquée : ${name}`);
    }
    return issues;
  });
}

const PAGES = [
  "/",
  "/?period=custom&from=2026-01-01&to=2026-12-31",
  "/transactions",
  "/transactions?from=&to=",
  "/revenues?from=&to=",
  "/categories",
  "/guide",
  "/password",
  "/backups",
];

for (const width of [320, 360]) {
  test(`aucun débordement à ${width} px de large`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    // Page Sauvegardes avec une liste (pas seulement l'état vide).
    fs.mkdirSync("e2e/.data/Sauvegardes", { recursive: true });
    for (const name of ["sauvegarde-auto-2026-11-30.db", "avant-mise-a-jour-2026-12-01-213344.db"]) {
      fs.writeFileSync(path.join("e2e/.data/Sauvegardes", name), "");
    }
    await login(page);
    for (const path of PAGES) {
      await open(page, path);
      expect(await overflowing(page), path).toEqual([]);
    }
    await open(page, "/transactions");
    await page.getByRole("button", { name: "Nouvelle transaction" }).click();
    await expect(page.getByRole("dialog", { name: "Nouvelle transaction" })).toBeVisible();
    expect(await overflowing(page), "fenêtre Nouvelle transaction").toEqual([]);
  });
}
