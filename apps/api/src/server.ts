import Fastify from "fastify";
import cors from "@fastify/cors";

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: process.env.NODE_ENV === "production" ? false : true,
});

app.get("/health", async () => ({
  status: "ok",
  service: "ai-growth-engine-api",
  timestamp: new Date().toISOString(),
}));

app.get("/ready", async (_request, reply) => {
  // Dependency connection checks are added with the database/queue adapters.
  return reply.send({
    status: "ready",
    dependencies: { database: "not_connected", redis: "not_connected" },
  });
});

const port = Number(process.env.API_PORT ?? 4000);
const host = process.env.API_HOST ?? "0.0.0.0";
await app.listen({ port, host });
