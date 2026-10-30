const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  const identity = await prisma.$queryRaw`
    SELECT current_database() AS db, current_user AS username
  `;

  if (
    identity[0].db !== "bunalaun_staging" ||
    identity[0].username !== "bunalaun_stage"
  ) {
    throw new Error("STOP: Database bukan staging!");
  }

  const tables = await prisma.$queryRaw`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  `;

  console.log("DATABASE STAGING VERIFIED");
  console.log("JUMLAH TABEL:", tables.length);
  console.log("DAFTAR TABEL:");

  for (const table of tables) {
    console.log("-", table.tablename);
  }
}

main()
  .catch((error) => {
    console.error("ERROR:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
