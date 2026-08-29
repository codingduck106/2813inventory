import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Starter subteam codes — edit or delete these, or just add your own from
// the Add Item page instead ("+ New subteam"). Nothing in the app assumes
// these specific codes exist.
const STARTER_SUBTEAMS = [
  { id: "MECH", name: "Mechanical" },
  { id: "ELEC", name: "Electrical" },
  { id: "SOFT", name: "Software" },
  { id: "BUS", name: "Business" },
];

async function main() {
  for (const subteam of STARTER_SUBTEAMS) {
    await prisma.subteam.upsert({
      where: { id: subteam.id },
      create: subteam,
      update: {},
    });
  }
  console.log(`Seeded ${STARTER_SUBTEAMS.length} subteams.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
