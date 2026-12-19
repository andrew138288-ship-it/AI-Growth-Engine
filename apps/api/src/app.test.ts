import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";

process.env.JWT_SECRET = "test-secret-that-is-long-enough-for-unit-tests-123456";

describe("API foundation", () => {
  const appPromise = buildApp();
  afterAll(async () => (await appPromise).close());

  it("exposes a health endpoint without authentication", async () => {
    const app = await appPromise;
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "ok", service: "ai-growth-engine-api" });
  });

  it("validates registration input before database access", async () => {
    const app = await appPromise;
    const response = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "not-an-email", name: "A", password: "weak", workspaceName: "x" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toBe("validation_error");
  });

  it("protects workspace endpoints", async () => {
    const app = await appPromise;
    const response = await app.inject({ method: "GET", url: "/workspace" });
    expect(response.statusCode).toBe(401);
  });
});
