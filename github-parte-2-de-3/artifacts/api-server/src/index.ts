import app from "./app";
import { logger } from "./lib/logger";
import { seed } from "./lib/seed";
import { seedRequestedCoverage } from "./lib/coverage-defaults";
import { seedSectorDays } from "./lib/sector-defaults";
import { purgeExpiredDocuments } from "./routes/documents";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

await seed();
await seedRequestedCoverage();
await seedSectorDays();
purgeExpiredDocuments().catch(()=>logger.error("Falha na exclusão por retenção"));
setInterval(()=>{purgeExpiredDocuments().catch(()=>logger.error("Falha na exclusão por retenção"));},3600000).unref();
app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
