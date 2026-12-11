/** Démarrage du serveur (une fois, avant la première requête). Code Node.js à part : voir instrumentation-node.ts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { migrateOnStart } = await import("./instrumentation-node");
    await migrateOnStart();
  }
}
