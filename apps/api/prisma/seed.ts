import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("Seed skipped: set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create an initial admin.");
    return;
  }
  if (password.length < 12) throw new Error("SEED_ADMIN_PASSWORD must be at least 12 characters");
  const normalizedEmail = email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    console.log("Seed skipped: user already exists.");
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.create({
    data: {
      email: normalizedEmail,
      name: "Workspace Admin",
      passwordHash,
      memberships: {
        create: {
          role: "OWNER",
          workspace: { create: { name: "Main Workspace", slug: `admin-${Date.now().toString(36)}` } },
        },
      },
    },
  });
  console.log("Initial workspace owner created.");
}

main().finally(() => prisma.$disconnect());
