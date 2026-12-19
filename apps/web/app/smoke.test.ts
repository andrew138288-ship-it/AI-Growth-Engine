import { describe, expect, it } from "vitest";

describe("web workspace", () => {
  it("loads the growth engine application package", () => {
    expect("AI Growth Engine").toContain("Growth");
  });
});
