const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.$queryRaw`
    SELECT current_database() AS database_name,
           current_user AS database_user,
           to_regclass('public."Setting"')::text AS setting_table
  `;

  const row = rows[0];

  console.log("DATABASE:", row.database_name);
  console.log("USER:", row.database_user);
  console.log("SETTING TABLE:", row.setting_table || "BELUM ADA");

  if (
    row.database_name !== "bunalaun_staging" ||
    row.database_user !== "bunalaun_stage"
  ) {
    throw new Error("Database staging tidak sesuai. STOP.");
  }

  console.log("RESULT: DATABASE STAGING VERIFIED");
}

main()
  .catch((error) => {
    console.error("DATABASE CHECK FAILED:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
