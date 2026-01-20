// import { PrismaClient } from '@prisma/client';

// const prisma = new PrismaClient();

// async function main() {
//   console.log('🌱 Starting database seeding...');

//   const storageCentersData = [
//     {
//       name: 'Lyon Gerland',
//       address: '354 Avenue Jean Jaurès',
//       city: 'Lyon',
//       country: 'France',
//       postalCode: '69007',
//       lat: 45.7256,
//       lng: 4.829,
//     },
//     {
//       name: 'Casablanca Marina',
//       address: '42 Boulevard Moulay Youssef',
//       city: 'Casablanca',
//       country: 'Morocco',
//       postalCode: '20250',
//       lat: 33.5992,
//       lng: -7.6185,
//     },
//     {
//       name: 'Marrakech Gueliz',
//       address: '27 Rue Moulay Ali',
//       city: 'Marrakech',
//       country: 'Morocco',
//       postalCode: '40000',
//       lat: 31.6301,
//       lng: -8.0101,
//     },
//   ];

//   const unitSections = ['A', 'B', 'C', 'D'];

//   for (const center of storageCentersData) {
//     console.log(`🚀 Creating storage center: ${center.name}`);

//     // Create 20 storage units per center
//     const units = Array.from({ length: 3 }).map((_, index) => {
//       const section = unitSections[Math.floor(index / 5)];
//       const unitNumber = (index % 5) + 1;
//       const sizeCategory = index % 4;

//       const sizeConfig = [
//         { volume: 6, basePrice: 49 },
//         { volume: 10, basePrice: 79 },
//         { volume: 20, basePrice: 119 },
//         { volume: 30, basePrice: 179 },
//         { volume: 40, basePrice: 179 },
//       ][sizeCategory];

//       // const priceMultiplier =
//       //   {
//       //     USA: 1.5,
//       //     Japan: 1.5,
//       //     'United Kingdom': 1.5,
//       //     France: 1.2,
//       //     Germany: 1.2,
//       //     Australia: 1.2,
//       //     Spain: 0.9,
//       //     Morocco: 0.7,
//       //     Turkey: 0.7,
//       //   }[center.country] || 1.0;

//       // const finalPrice = Math.round(
//       //   sizeConfig.basePrice * priceMultiplier * (0.8 + Math.random() * 0.4),
//       // );

//       return {
//         code: `${section}${unitNumber}`,
//         images: [
//           'https://i.pinimg.com/736x/70/fb/19/70fb19b15c19e99b5dc68ad936c8eae9.jpg',
//           'https://i.pinimg.com/736x/3b/e9/80/3be980337ca1f432ed14be75a26bb85c.jpg',
//           'https://i.pinimg.com/736x/0d/e7/bd/0de7bd365d4efe1b8912798f785a755f.jpg',
//         ],
//         volume: sizeConfig.volume,
//         pricePerMonth: 1,
//         available: true,
//       };
//     });

//     await prisma.storageCenter.create({
//       data: {
//         ...center,
//         units: { create: units },
//       },
//     });

//     console.log(`✅ Created ${center.name} with ${units.length} units`);
//   }

//   console.log('🎉 Seeding completed successfully!');
// }

// main()
//   .catch((error) => {
//     console.error('❌ Error seeding database:', error);
//     process.exit(1);
//   })
//   .finally(async () => {
//     await prisma.$disconnect();
//   });
// prisma/seed.js
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.soldes.findFirst();
  if (!existing) {
    await prisma.soldes.create({
      data: {
        solde: 10,
      },
    });
  }
}

main()
  .catch((e) => console.error(e))
  .finally(() => prisma.$disconnect());
