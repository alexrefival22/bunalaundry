const { PrismaClient } = require("@prisma/client");
const { randomBytes, scryptSync } = require("node:crypto");

const prisma = new PrismaClient();

async function main() {
  const url = new URL(process.env.DATABASE_URL || "postgresql://invalid");
  if (url.pathname.replace(/^\//, "") !== "bunalaun_staging") {
    throw new Error("STOP: DATABASE_URL bukan database staging");
  }

  const db = await prisma.$queryRaw`SELECT current_database() AS name`;
  if (db[0]?.name !== "bunalaun_staging") {
    throw new Error("STOP: Koneksi bukan database staging");
  }

  const password = process.env.STAGING_OWNER_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error("STAGING_OWNER_PASSWORD harus minimal 12 karakter");
  }

  const salt = randomBytes(16).toString("hex");
  const digest = scryptSync(password, salt, 64).toString("hex");
  const passwordHash = `scrypt:${salt}:${digest}`;

  const user = await prisma.user.upsert({
    where: { email: "owner@bunalaundry.id" },
    create: {
      name: "Buna Owner",
      email: "owner@bunalaundry.id",
      role: "OWNER",
      passwordHash,
      active: true,
    },
    update: {
      passwordHash,
      active: true,
    },
    select: { email: true, role: true, active: true },
  });

  console.log("OWNER STAGING BERHASIL:", user);
}

main()
  .catch((error) => {
    console.error("GAGAL:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
