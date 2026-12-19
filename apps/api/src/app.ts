import {researchSkills} from "./research-skills.js";
import { social } from "./social.js";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db.js";
import { decryptSecret, encryptSecret } from "./security.js";

const registerSchema = z.object({
  email: z.string().email().max(254),
  name: z.string().trim().min(2).max(80),
  password: z.string().min(12).max(128),
  workspaceName: z.string().trim().min(2).max(80),
});
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});
const platformSchema = z.enum([
  "TWITCH","DISCORD","SNAPCHAT","KWAI","LEMON8",
  "INSTAGRAM", "FACEBOOK", "TIKTOK", "YOUTUBE", "LINKEDIN", "X", "REDDIT", "PINTEREST", "THREADS",
]);
const taskSchema = z.object({
  type: z.enum(["RESEARCH", "CONTENT_GENERATION", "MEDIA_RENDER", "PUBLISH", "ANALYTICS_SYNC", "CUSTOM"]),
  title: z.string().trim().min(2).max(160),
  payload: z.record(z.string(), z.unknown()).default({}),
  scheduledAt: z.string().datetime().optional(),
});

type AuthUser = { sub: string; workspaceId: string; role: "OWNER" | "ADMIN" | "OPERATOR" | "VIEWER" };

function slugify(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

async function requireAuth(request: FastifyRequest) {
  await request.jwtVerify();
  const auth = request.user as AuthUser;
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: auth.sub, workspaceId: auth.workspaceId } },
    select: { role: true },
  });
  if (!membership) {
    throw Object.assign(new Error("workspace_membership_required"), { statusCode: 403 });
  }
  auth.role = membership.role;
}

function canWrite(role: AuthUser["role"]) {
  return role === "OWNER" || role === "ADMIN" || role === "OPERATOR";
}

export async function buildApp(): Promise<FastifyInstance> {
  if (process.env.NODE_ENV === "production" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters in production");
  }
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  await app.register(cors, {
    origin: process.env.NODE_ENV === "production"
      ? (process.env.WEB_ORIGIN ? [process.env.WEB_ORIGIN] : false)
      : true,
  });
  await app.register(jwt, {
    secret: process.env.JWT_SECRET ?? "local-development-only-change-this-secret-32chars",
    sign: { expiresIn: "8h" },
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "ai-growth-engine-api",
    timestamp: new Date().toISOString(),
  }));

  app.get("/ready", async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: "ready", dependencies: { database: "connected" } };
    } catch {
      return reply.code(503).send({ status: "not_ready", dependencies: { database: "unavailable" } });
    }
  });

  app.post("/auth/register", async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });
    const input = parsed.data;
    const email = input.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return reply.code(409).send({ error: "email_already_registered" });
    const passwordHash = await bcrypt.hash(input.password, 12);
    const workspaceSlug = `${slugify(input.workspaceName) || "workspace"}-${Date.now().toString(36)}`;
    const user = await prisma.user.create({
      data: {
        email,
        name: input.name,
        passwordHash,
        memberships: {
          create: {
            role: "OWNER",
            workspace: { create: { name: input.workspaceName, slug: workspaceSlug } },
          },
        },
      },
      include: { memberships: { include: { workspace: true } } },
    });
    const membership = user.memberships[0]!;
    const token = app.jwt.sign({ sub: user.id, workspaceId: membership.workspaceId, role: membership.role });
    return reply.code(201).send({
      token,
      user: { id: user.id, email: user.email, name: user.name },
      workspace: { id: membership.workspace.id, name: membership.workspace.name, role: membership.role },
    });
  });

  app.post("/auth/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });
    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase() },
      include: { memberships: { include: { workspace: true }, orderBy: { createdAt: "asc" } } },
    });
    if (!user || !user.isActive || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return reply.code(401).send({ error: "invalid_credentials" });
    }
    const membership = user.memberships[0];
    if (!membership) return reply.code(403).send({ error: "workspace_membership_required" });
    const token = app.jwt.sign({ sub: user.id, workspaceId: membership.workspaceId, role: membership.role });
    return {
      token,
      user: { id: user.id, email: user.email, name: user.name },
      workspace: { id: membership.workspace.id, name: membership.workspace.name, role: membership.role },
    };
  });

  app.get("/auth/me", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    const user = await prisma.user.findUnique({ where: { id: auth.sub }, select: { id: true, email: true, name: true, isActive: true } });
    if (!user?.isActive) return reply.code(401).send({ error: "account_disabled" });
    return { user, workspaceId: auth.workspaceId, role: auth.role };
  });

  app.get("/members", { preHandler: requireAuth }, async (request) => {
    const auth = request.user as AuthUser;
    return prisma.membership.findMany({
      where: { workspaceId: auth.workspaceId },
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: { select: { id: true, email: true, name: true, isActive: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  });

  app.patch("/members/:id/role", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (auth.role !== "OWNER" && auth.role !== "ADMIN") {
      return reply.code(403).send({ error: "insufficient_role" });
    }
    const { id } = request.params as { id: string };
    const parsed = z.object({ role: z.enum(["ADMIN", "OPERATOR", "VIEWER"]) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });
    const target = await prisma.membership.findFirst({ where: { id, workspaceId: auth.workspaceId } });
    if (!target) return reply.code(404).send({ error: "membership_not_found" });
    if (target.role === "OWNER") return reply.code(409).send({ error: "workspace_owner_role_is_protected" });
    if (auth.role === "ADMIN" && parsed.data.role === "ADMIN") {
      return reply.code(403).send({ error: "only_owner_can_assign_admin_role" });
    }
    const updated = await prisma.membership.update({ where: { id }, data: { role: parsed.data.role } });
    await prisma.auditLog.create({
      data: {
        workspaceId: auth.workspaceId,
        actorId: auth.sub,
        action: "membership.role_updated",
        resource: "membership",
        resourceId: id,
        details: { previousRole: target.role, newRole: parsed.data.role },
      },
    });
    return { id: updated.id, role: updated.role };
  });

  app.get("/workspace", { preHandler: requireAuth }, async (request) => {
    const auth = request.user as AuthUser;
    return prisma.workspace.findUnique({
      where: { id: auth.workspaceId },
      select: { id: true, name: true, slug: true, createdAt: true, _count: { select: { memberships: true, accounts: true, integrations: true, tasks: true } } },
    });
  });

  app.get("/accounts", { preHandler: requireAuth }, async (request) => {
    const auth = request.user as AuthUser;
    return prisma.socialAccount.findMany({ where: { workspaceId: auth.workspaceId }, orderBy: { createdAt: "desc" } });
  });

  app.post("/accounts", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const schema = z.object({
      platform: platformSchema,
      displayName: z.string().trim().min(2).max(100),
      platformAccountId: z.string().max(180).optional(),
      profileUrl: z.string().url().max(500).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });
    const account = await prisma.socialAccount.create({ data: { ...parsed.data, workspaceId: auth.workspaceId } });
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "account.created", resource: "social_account", resourceId: account.id } });
    return reply.code(201).send(account);
  });

  app.patch("/accounts/:id", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const { id } = request.params as { id: string };
    const parsed = z.object({
      displayName: z.string().trim().min(2).max(100).optional(),
      profileUrl: z.string().url().max(500).nullable().optional(),
      status: z.enum(["NOT_CONNECTED", "PENDING", "CONNECTED", "EXPIRED", "ERROR", "DISABLED"]).optional(),
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });
    const existing = await prisma.socialAccount.findFirst({ where: { id, workspaceId: auth.workspaceId } });
    if (!existing) return reply.code(404).send({ error: "account_not_found" });
    const updated = await prisma.socialAccount.update({ where: { id }, data: parsed.data });
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "account.updated", resource: "social_account", resourceId: id } });
    return updated;
  });

  app.delete("/accounts/:id", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const { id } = request.params as { id: string };
    const existing = await prisma.socialAccount.findFirst({ where: { id, workspaceId: auth.workspaceId } });
    if (!existing) return reply.code(404).send({ error: "account_not_found" });
    await prisma.$transaction([
      prisma.socialGrant.deleteMany({where:{accountId:id,workspaceId:auth.workspaceId}}),
      prisma.publication.updateMany({where:{accountId:id,workspaceId:auth.workspaceId,status:"QUEUED"},data:{status:"CANCELLED"}}),
      prisma.socialAccount.delete({where:{id}})
    ]);
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "account.deleted", resource: "social_account", resourceId: id } });
    return reply.code(204).send();
  });

  app.get("/integrations", { preHandler: requireAuth }, async (request) => {
    const auth = request.user as AuthUser;
    return prisma.apiIntegration.findMany({
      where: { workspaceId: auth.workspaceId },
      select: { id: true, provider: true, label: true, status: true, metadata: true, lastVerifiedAt: true, createdAt: true, updatedAt: true },
      orderBy: { provider: "asc" },
    });
  });

  app.post("/integrations", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const parsed = z.object({
      provider: z.string().trim().min(2).max(60).regex(/^[a-zA-Z0-9._-]+$/),
      label: z.string().trim().min(2).max(80),
      secret: z.string().min(8).max(4096),
      metadata: z.record(z.string(), z.unknown()).default({}),
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });
    let encrypted;
    try { encrypted = encryptSecret(parsed.data.secret); }
    catch { return reply.code(503).send({ error: "credential_encryption_not_configured" }); }
    const integration = await prisma.apiIntegration.create({
      data: { workspaceId: auth.workspaceId, provider: parsed.data.provider, label: parsed.data.label, metadata: parsed.data.metadata as Prisma.InputJsonObject, status: "PENDING", ...encrypted },
      select: { id: true, provider: true, label: true, status: true, metadata: true, createdAt: true },
    });
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "integration.created", resource: "api_integration", resourceId: integration.id } });
    return reply.code(201).send(integration);
  });

  app.delete("/integrations/:id", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const { id } = request.params as { id: string };
    const existing = await prisma.apiIntegration.findFirst({ where: { id, workspaceId: auth.workspaceId } });
    if (!existing) return reply.code(404).send({ error: "integration_not_found" });
    await prisma.apiIntegration.delete({ where: { id } });
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "integration.deleted", resource: "api_integration", resourceId: id } });
    return reply.code(204).send();
  });

  async function executeResearch(workspaceId: string, actorId: string | null, input: {
    query: string; category: "MARKET" | "COMPETITOR" | "CUSTOMER" | "TREND";
    country?: string; industry?: string; timeRange?: string;
  }, watchId?: string) {
    const run = await prisma.researchRun.create({
      data: {
        workspaceId: workspaceId,
        category: input.category, watchId, timeRange: input.timeRange,
        query: input.query,
        country: input.country,
        industry: input.industry,
        status: "RUNNING",
      },
    });
    try {
      const integration = await prisma.apiIntegration.findFirst({
        where: { workspaceId: workspaceId, provider: "tavily", status: { not: "DISABLED" }, secretCiphertext: { not: null }, secretIv: { not: null }, secretTag: { not: null } },
        orderBy: { createdAt: "desc" },
      });
      if (!integration?.secretCiphertext || !integration.secretIv || !integration.secretTag) {
        await prisma.researchRun.update({ where: { id: run.id }, data: { status: "FAILED", error: "tavily_api_key_not_configured", completedAt: new Date() } });
        return { code: 424, payload: { error: "tavily_api_key_not_configured", researchRunId: run.id } };
      }
      const apiKey = decryptSecret({
        secretCiphertext: integration.secretCiphertext,
        secretIv: integration.secretIv,
        secretTag: integration.secretTag,
      });
      const focus = {
        MARKET: "market demand import statistics prices distribution channels",
        COMPETITOR: "product launches pricing promotions and announcements",
        TREND: "recent emerging trends growth evidence and dates",
        CUSTOMER: "public procurement tenders RFQ buyers seeking suppliers",
      };
      const scopedQuery = [input.country, input.industry, input.query, focus[input.category]].filter(Boolean).join(" ");
      const tavilyResponse = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          query: scopedQuery,
          topic: input.category === "TREND" ? "news" : "general",
          search_depth: "basic",
          max_results: 8,
          include_answer: true,
          include_raw_content: false,
          safe_search: true,
          ...(input.timeRange ? { time_range: input.timeRange } : {}),
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!tavilyResponse.ok) {
        const providerStatus = tavilyResponse.status;
        await prisma.researchRun.update({
          where: { id: run.id },
          data: { status: "FAILED", error: `tavily_http_${providerStatus}`, completedAt: new Date() },
        });
        return { code: providerStatus === 429 ? 429 : 502, payload: { error: "research_provider_error", providerStatus, researchRunId: run.id } };
      }
      const data = await tavilyResponse.json() as {
        answer?: string;
        results?: Array<{ title?: string; url?: string; content?: string; score?: number; published_date?: string }>;
      };
      const validSources = (data.results ?? []).filter((item): item is typeof item & { url: string } => !!item.url && URL.canParse(item.url) && /^https?:\/\//i.test(item.url));
      const sources = Array.from(new Map(validSources.map(item => [item.url, item])).values()).slice(0, 8);
      await prisma.researchRun.update({
        where: { id: run.id },
        data: {
          status: "SUCCEEDED",
          answer: data.answer ?? null,
          resultCount: sources.length,
          completedAt: new Date(),
          sources: {
            create: sources.map(item => ({
              title: item.title?.slice(0, 500) || item.url!,
              url: item.url!,
              snippet: item.content?.slice(0, 4000) || "",
              score: typeof item.score === "number" ? item.score : undefined,
              publishedAt: item.published_date && !Number.isNaN(Date.parse(item.published_date)) ? new Date(item.published_date) : undefined,
            })),
          },
        },
      });
      await prisma.auditLog.create({
        data: { workspaceId: workspaceId, actorId: actorId, action: "research.completed", resource: "research_run", resourceId: run.id, details: { category: input.category, resultCount: sources.length } },
      });
      return { code: 201, payload: await prisma.researchRun.findUnique({ where: { id: run.id }, include: { sources: true } }) };
    } catch (error) {
      await prisma.researchRun.update({
        where: { id: run.id },
        data: { status: "FAILED", error: error instanceof Error ? error.message.slice(0, 500) : "research_failed", completedAt: new Date() },
      });
      return { code: 502, payload: { error: "research_execution_failed", researchRunId: run.id } };
    }
  }

  app.patch("/competitors/:id/schedule", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const body = z.object({ daily: z.boolean() }).safeParse(request.body);
    if (!body.success) return reply.code(400).send({error:"invalid_schedule"});
    const { id } = request.params as { id: string };
    const nextCheckAt = body.data.daily ? new Date() : null;
    const result = await prisma.competitorWatch.updateMany({
      where: {id, workspaceId: auth.workspaceId}, data: {nextCheckAt}
    });
    if (!result.count) return reply.code(404).send({error:"watch_not_found"});
    return {nextCheckAt};
  });

  async function checkDue() {
    const due = await prisma.competitorWatch.findMany({
      where: {isActive:true, nextCheckAt:{lte:new Date()}}, take:10, orderBy:{nextCheckAt:"asc"}
    });
    for (const watch of due) {
      const claimed = await prisma.competitorWatch.updateMany({
        where:{id:watch.id, nextCheckAt:watch.nextCheckAt, isActive:true},
        data:{nextCheckAt:new Date(Date.now()+86400000)}
      });
      if (claimed.count) await executeResearch(watch.workspaceId, null, {
        category:"COMPETITOR", timeRange:"week",
        query:[watch.name,watch.website,watch.platform,watch.handle].filter(Boolean).join(" ").slice(0,300)
      },watch.id);
    }
  }
  const timer = setInterval(() => void checkDue().catch(() => app.log.error("Watch check failed")), 60000);
  timer.unref();
  app.addHook("onClose", async () => { clearInterval(timer); });

  app.post("/research/search", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const parsed = z.object({
      category: z.enum(["MARKET", "COMPETITOR", "TREND", "CUSTOMER"]),
      query: z.string().trim().min(3).max(500),
      country: z.string().trim().max(80).optional(),
      industry: z.string().trim().max(120).optional(),
      timeRange: z.enum(["day", "week", "month", "year"]).optional(),
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });

    const result = await executeResearch(auth.workspaceId, auth.sub, parsed.data);
    return reply.code(result.code).send(result.payload);
  });

  app.get("/research/runs", { preHandler: requireAuth }, async (request) => {
    const auth = request.user as AuthUser;
    const query = z.object({
      category: z.enum(["MARKET", "COMPETITOR", "TREND", "CUSTOMER"]).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(30),
    }).parse(request.query);
    return prisma.researchRun.findMany({
      where: { workspaceId: auth.workspaceId, ...(query.category ? { category: query.category } : {}) },
      include: { _count: { select: { sources: true } } },
      orderBy: { createdAt: "desc" },
      take: query.limit,
    });
  });

  app.get("/research/runs/:id", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    const { id } = request.params as { id: string };
    const run = await prisma.researchRun.findFirst({ where: { id, workspaceId: auth.workspaceId }, include: { sources: true } });
    if (!run) return reply.code(404).send({ error: "research_run_not_found" });
    const prior = await prisma.researchRun.findFirst({
      where: { workspaceId:auth.workspaceId, category:run.category, watchId:run.watchId,
        country:run.country, industry:run.industry, query:run.query, timeRange:run.timeRange,
        status:"SUCCEEDED", createdAt:{lt:run.createdAt} },
      orderBy:{createdAt:"desc"}, include:{sources:true}
    });
    return {...run, previousAt:prior?.createdAt, sources:run.sources.map(source=>({
      ...source, isNew: prior ? !prior.sources.some(old=>old.url===source.url) : false
    }))};
  });

  app.get("/competitors", { preHandler: requireAuth }, async (request) => {
    const auth = request.user as AuthUser;
    return prisma.competitorWatch.findMany({ where: { workspaceId: auth.workspaceId }, orderBy: { createdAt: "desc" } });
  });

  app.post("/competitors", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const parsed = z.object({
      name: z.string().trim().min(2).max(120),
      website: z.string().url().max(500).optional(),
      platform: z.string().trim().max(40).optional(),
      handle: z.string().trim().max(120).optional(),
      notes: z.string().trim().max(1000).optional(),
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });
    const competitor = await prisma.competitorWatch.create({ data: { ...parsed.data, workspaceId: auth.workspaceId } });
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "competitor.created", resource: "competitor_watch", resourceId: competitor.id } });
    return reply.code(201).send(competitor);
  });

  app.delete("/competitors/:id", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const { id } = request.params as { id: string };
    const competitor = await prisma.competitorWatch.findFirst({ where: { id, workspaceId: auth.workspaceId } });
    if (!competitor) return reply.code(404).send({ error: "competitor_not_found" });
    await prisma.competitorWatch.delete({ where: { id } });
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "competitor.deleted", resource: "competitor_watch", resourceId: id } });
    return reply.code(204).send();
  });

  app.post("/content/generate", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const parsed = z.object({
      platform: platformSchema,
      language: z.string().trim().min(2).max(40).default("English"),
      goal: z.string().trim().min(2).max(160),
      tone: z.string().trim().min(2).max(100).default("clear, helpful and credible"),
      topic: z.string().trim().min(3).max(240),
      audience: z.string().trim().min(2).max(240),
      keyPoints: z.array(z.string().trim().min(2).max(240)).max(12).default([]),
      productContext: z.string().trim().max(1500).optional(),
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });

    const integration = await prisma.apiIntegration.findFirst({
      where: { workspaceId: auth.workspaceId, provider: "openai", status: { not: "DISABLED" }, secretCiphertext: { not: null }, secretIv: { not: null }, secretTag: { not: null } },
      orderBy: { createdAt: "desc" },
    });
    if (!integration?.secretCiphertext || !integration.secretIv || !integration.secretTag) {
      return reply.code(424).send({ error: "openai_api_key_not_configured" });
    }

    try {
      const apiKey = decryptSecret({
        secretCiphertext: integration.secretCiphertext,
        secretIv: integration.secretIv,
        secretTag: integration.secretTag,
      });
      const model = process.env.OPENAI_TEXT_MODEL ?? "gpt-4.1-mini";
      const prompt = [
        "Create one original, useful social media post for the requested audience.",
        "Follow the selected platform's typical format and keep the language natural rather than generic.",
        "Do not invent product claims, certifications, statistics, customer testimonials, or guarantees.",
        "If the product context lacks evidence for a claim, omit the claim.",
        "Return plain text using this exact structure:",
        "TITLE: <short title>",
        "POST:",
        "<finished post copy>",
        "HASHTAGS: <3-6 relevant hashtags>",
        "",
        `Platform: ${parsed.data.platform}`,
        `Language: ${parsed.data.language}`,
        `Goal: ${parsed.data.goal}`,
        `Tone: ${parsed.data.tone}`,
        `Topic: ${parsed.data.topic}`,
        `Target audience: ${parsed.data.audience}`,
        `Key points: ${parsed.data.keyPoints.join("; ") || "None supplied"}`,
        `Product context: ${parsed.data.productContext || "None supplied"}`,
      ].join("\n");
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          instructions: "You are a careful international social media copywriter. Avoid unsupported claims and respect platform community norms.",
          input: prompt,
          max_output_tokens: 1200,
          store: false,
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) {
        return reply.code(response.status === 429 ? 429 : 502).send({ error: "content_provider_error", providerStatus: response.status });
      }
      const result = await response.json() as {
        id?: string;
        output_text?: string;
        output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
      };
      const generated = result.output_text ?? (result.output ?? [])
        .flatMap(item => item.content ?? [])
        .filter(item => item.type === "output_text" && item.text)
        .map(item => item.text)
        .join("\n");
      if (!generated.trim()) return reply.code(502).send({ error: "empty_content_provider_response" });
      const firstLine = generated.split("\n").find(line => line.trim()) ?? parsed.data.topic;
      const title = firstLine.replace(/^TITLE:\s*/i, "").slice(0, 180) || parsed.data.topic;
      const hashtags = Array.from(new Set(generated.match(/#[\p{L}\p{N}_]+/gu) ?? [])).slice(0, 12);
      const draft = await prisma.contentDraft.create({
        data: {
          workspaceId: auth.workspaceId,
          platform: parsed.data.platform,
          language: parsed.data.language,
          goal: parsed.data.goal,
          tone: parsed.data.tone,
          topic: parsed.data.topic,
          audience: parsed.data.audience,
          title,
          body: generated.slice(0, 12000),
          hashtags,
          aiModel: model,
          providerResponseId: result.id,
        },
      });
      await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "content.generated", resource: "content_draft", resourceId: draft.id } });
      return reply.code(201).send(draft);
    } catch {
      return reply.code(502).send({ error: "content_generation_failed" });
    }
  });

  app.get("/content", { preHandler: requireAuth }, async (request) => {
    const auth = request.user as AuthUser;
    const query = z.object({
      status: z.enum(["DRAFT", "IN_REVIEW", "APPROVED", "REJECTED"]).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(30),
    }).parse(request.query);
    return prisma.contentDraft.findMany({
      where: { workspaceId: auth.workspaceId, ...(query.status ? { status: query.status } : {}) },
      orderBy: { createdAt: "desc" },
      take: query.limit,
    });
  });

  app.post("/content/:id/submit-review", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const { id } = request.params as { id: string };
    const draft = await prisma.contentDraft.findFirst({ where: { id, workspaceId: auth.workspaceId } });
    if (!draft) return reply.code(404).send({ error: "content_draft_not_found" });
    if (draft.status !== "DRAFT" && draft.status !== "REJECTED") return reply.code(409).send({ error: "content_not_submittable" });
    const updated = await prisma.contentDraft.update({ where: { id }, data: { status: "IN_REVIEW", reviewNote: null, reviewedAt: null } });
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "content.submitted_for_review", resource: "content_draft", resourceId: id } });
    return updated;
  });

  app.post("/content/:id/decision", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (auth.role !== "OWNER" && auth.role !== "ADMIN") return reply.code(403).send({ error: "approval_requires_owner_or_admin" });
    const { id } = request.params as { id: string };
    const parsed = z.object({ decision: z.enum(["APPROVE", "REJECT"]), note: z.string().trim().max(1000).optional() }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });
    const draft = await prisma.contentDraft.findFirst({ where: { id, workspaceId: auth.workspaceId } });
    if (!draft) return reply.code(404).send({ error: "content_draft_not_found" });
    if (draft.status !== "IN_REVIEW") return reply.code(409).send({ error: "content_not_in_review" });
    const updated = await prisma.contentDraft.update({
      where: { id },
      data: {
        status: parsed.data.decision === "APPROVE" ? "APPROVED" : "REJECTED",
        reviewNote: parsed.data.note ?? null,
        reviewedAt: new Date(),
      },
    });
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: parsed.data.decision === "APPROVE" ? "content.approved" : "content.rejected", resource: "content_draft", resourceId: id } });
    return updated;
  });

  app.get("/audit-logs", { preHandler: requireAuth }, async (request) => {
    const auth = request.user as AuthUser;
    const query = z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) }).parse(request.query);
    return prisma.auditLog.findMany({
      where: { workspaceId: auth.workspaceId },
      select: {
        id: true, action: true, resource: true, resourceId: true, details: true, createdAt: true,
        actor: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: query.limit,
    });
  });

  app.get("/tasks", { preHandler: requireAuth }, async (request) => {
    const auth = request.user as AuthUser;
    const query = z.object({
      status: z.enum(["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"]).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(30),
    }).parse(request.query);
    return prisma.task.findMany({
      where: { workspaceId: auth.workspaceId, ...(query.status ? { status: query.status } : {}) },
      orderBy: { createdAt: "desc" },
      take: query.limit,
    });
  });

  app.post("/tasks", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const parsed = taskSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "validation_error", details: parsed.error.flatten() });
    const task = await prisma.task.create({
      data: {
        workspaceId: auth.workspaceId,
        type: parsed.data.type,
        title: parsed.data.title,
        payload: parsed.data.payload as Prisma.InputJsonObject,
        scheduledAt: parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : null,
      },
    });
    await prisma.auditLog.create({ data: { workspaceId: auth.workspaceId, actorId: auth.sub, action: "task.queued", resource: "task", resourceId: task.id } });
    return reply.code(201).send(task);
  });

  app.post("/tasks/:id/cancel", { preHandler: requireAuth }, async (request, reply) => {
    const auth = request.user as AuthUser;
    if (!canWrite(auth.role)) return reply.code(403).send({ error: "insufficient_role" });
    const { id } = request.params as { id: string };
    const task = await prisma.task.findFirst({ where: { id, workspaceId: auth.workspaceId } });
    if (!task) return reply.code(404).send({ error: "task_not_found" });
    if (task.status !== "QUEUED") return reply.code(409).send({ error: "only_queued_tasks_can_be_cancelled" });
    return prisma.task.update({ where: { id }, data: { status: "CANCELLED", finishedAt: new Date() } });
  });

  social(app, requireAuth);
  researchSkills(app, requireAuth);
  return app;
}
