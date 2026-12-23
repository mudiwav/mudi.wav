/** Läuft einmal beim Start des Servers: Hintergrund-Versand des Postausgangs starten */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startMailWorker } = await import("./lib/mailer");
  startMailWorker();
}
