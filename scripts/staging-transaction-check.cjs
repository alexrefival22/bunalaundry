const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw`
      SELECT current_database() AS db,
             current_user AS username
    `;

    if (
      rows[0].db !== "bunalaun_staging" ||
      rows[0].username !== "bunalaun_stage"
    ) {
      throw new Error("STOP: Database bukan staging!");
    }

    console.log("DATABASE VERIFIED:", rows[0].db);
    console.log("TRANSACTION: BERHASIL");
  });

  console.log("RESULT: READY FOR MIGRATION");
}

main()
  .catch((error) => {
    console.error("ERROR:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
