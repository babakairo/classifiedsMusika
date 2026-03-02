import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // ── Categories ──────────────────────────────────────────────
  const categories = await Promise.all([
    prisma.category.upsert({
      where: { slug: 'property' },
      update: {},
      create: {
        name: 'Property',
        slug: 'property',
        icon: 'home',
        sortOrder: 1,
        metaTitle: 'Property for Sale & Rent in Zimbabwe | ZimClassifieds',
        metaDesc: 'Find houses, flats, rooms and land for sale or rent across Zimbabwe.',
        filtersConfig: {
          filters: [
            { key: 'property_type', type: 'select', label: 'Type', options: ['House', 'Flat/Apartment', 'Room', 'Land', 'Office', 'Warehouse'] },
            { key: 'listing_type', type: 'select', label: 'For', options: ['Rent', 'Sale'] },
            { key: 'bedrooms', type: 'select', label: 'Bedrooms', options: ['1', '2', '3', '4', '5+'] },
            { key: 'bathrooms', type: 'select', label: 'Bathrooms', options: ['1', '2', '3+'] },
            { key: 'furnished', type: 'boolean', label: 'Furnished' },
          ],
        },
      },
    }),
    prisma.category.upsert({
      where: { slug: 'vehicles' },
      update: {},
      create: {
        name: 'Vehicles',
        slug: 'vehicles',
        icon: 'truck',
        sortOrder: 2,
        metaTitle: 'Cars & Vehicles for Sale in Zimbabwe | ZimClassifieds',
        metaDesc: 'Browse thousands of cars, trucks, motorcycles and more for sale in Zimbabwe.',
        filtersConfig: {
          filters: [
            { key: 'vehicle_type', type: 'select', label: 'Type', options: ['Car', 'SUV', 'Truck/Pickup', 'Minibus', 'Motorcycle', 'Tractor', 'Spare Parts'] },
            { key: 'make', type: 'text', label: 'Make' },
            { key: 'model', type: 'text', label: 'Model' },
            { key: 'year_from', type: 'number', label: 'Year From' },
            { key: 'year_to', type: 'number', label: 'Year To' },
            { key: 'fuel', type: 'select', label: 'Fuel', options: ['Petrol', 'Diesel', 'Electric', 'Hybrid'] },
            { key: 'transmission', type: 'select', label: 'Transmission', options: ['Manual', 'Automatic'] },
          ],
        },
      },
    }),
    prisma.category.upsert({
      where: { slug: 'electronics' },
      update: {},
      create: {
        name: 'Electronics',
        slug: 'electronics',
        icon: 'device-phone-mobile',
        sortOrder: 3,
        metaTitle: 'Electronics & Gadgets for Sale in Zimbabwe | ZimClassifieds',
        metaDesc: 'Buy and sell phones, laptops, TVs and electronics in Zimbabwe.',
        filtersConfig: {
          filters: [
            { key: 'electronics_type', type: 'select', label: 'Type', options: ['Phones', 'Laptops', 'TVs', 'Cameras', 'Audio', 'Gaming', 'Accessories', 'Other'] },
            { key: 'brand', type: 'text', label: 'Brand' },
          ],
        },
      },
    }),
    prisma.category.upsert({
      where: { slug: 'jobs' },
      update: {},
      create: {
        name: 'Jobs',
        slug: 'jobs',
        icon: 'briefcase',
        sortOrder: 4,
        metaTitle: 'Jobs & Employment in Zimbabwe | ZimClassifieds',
        metaDesc: 'Find jobs and post vacancies across all industries in Zimbabwe.',
        filtersConfig: {
          filters: [
            { key: 'job_type', type: 'select', label: 'Type', options: ['Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance'] },
            { key: 'industry', type: 'select', label: 'Industry', options: ['Agriculture', 'Construction', 'Finance', 'Healthcare', 'IT', 'Mining', 'Retail', 'Teaching', 'Other'] },
          ],
        },
      },
    }),
    prisma.category.upsert({
      where: { slug: 'services' },
      update: {},
      create: {
        name: 'Services',
        slug: 'services',
        icon: 'wrench-screwdriver',
        sortOrder: 5,
        metaTitle: 'Services in Zimbabwe | ZimClassifieds',
        metaDesc: 'Find plumbers, electricians, mechanics and all services in Zimbabwe.',
      },
    }),
    prisma.category.upsert({
      where: { slug: 'agriculture' },
      update: {},
      create: {
        name: 'Agriculture',
        slug: 'agriculture',
        icon: 'sun',
        sortOrder: 6,
        metaTitle: 'Agriculture & Farming in Zimbabwe | ZimClassifieds',
        metaDesc: 'Buy and sell livestock, crops, equipment and farm supplies in Zimbabwe.',
      },
    }),
    prisma.category.upsert({
      where: { slug: 'animals-pets' },
      update: {},
      create: {
        name: 'Animals & Pets',
        slug: 'animals-pets',
        icon: 'heart',
        sortOrder: 7,
        metaTitle: 'Animals & Pets for Sale in Zimbabwe | ZimClassifieds',
        metaDesc: 'Buy and sell pets, livestock and animals in Zimbabwe.',
      },
    }),
    prisma.category.upsert({
      where: { slug: 'other' },
      update: {},
      create: {
        name: 'Other',
        slug: 'other',
        icon: 'squares-2x2',
        sortOrder: 8,
        metaTitle: 'Miscellaneous Classifieds Zimbabwe | ZimClassifieds',
        metaDesc: 'All other classified ads in Zimbabwe.',
      },
    }),
  ]);

  // ── Locations ────────────────────────────────────────────────
  // Provinces
  const harareProvince = await prisma.location.upsert({
    where: { slug: 'harare' },
    update: {},
    create: { name: 'Harare', slug: 'harare', type: 'province', lat: -17.8292, lng: 31.0522 },
  });

  const bulawayoProvince = await prisma.location.upsert({
    where: { slug: 'bulawayo' },
    update: {},
    create: { name: 'Bulawayo', slug: 'bulawayo', type: 'province', lat: -20.1500, lng: 28.5833 },
  });

  const manicaland = await prisma.location.upsert({
    where: { slug: 'manicaland' },
    update: {},
    create: { name: 'Manicaland', slug: 'manicaland', type: 'province' },
  });

  const masvingo = await prisma.location.upsert({
    where: { slug: 'masvingo' },
    update: {},
    create: { name: 'Masvingo', slug: 'masvingo', type: 'province' },
  });

  await prisma.location.upsert({
    where: { slug: 'midlands' },
    update: {},
    create: { name: 'Midlands', slug: 'midlands', type: 'province' },
  });

  await prisma.location.upsert({
    where: { slug: 'mashonaland-central' },
    update: {},
    create: { name: 'Mashonaland Central', slug: 'mashonaland-central', type: 'province' },
  });

  await prisma.location.upsert({
    where: { slug: 'mashonaland-east' },
    update: {},
    create: { name: 'Mashonaland East', slug: 'mashonaland-east', type: 'province' },
  });

  await prisma.location.upsert({
    where: { slug: 'mashonaland-west' },
    update: {},
    create: { name: 'Mashonaland West', slug: 'mashonaland-west', type: 'province' },
  });

  // Harare suburbs
  const harareSubs = ['Avondale', 'Borrowdale', 'Glen View', 'Highfield', 'Kuwadzana', 'Mabelreign', 'Mount Pleasant', 'Msasa', 'Newlands', 'Waterfalls', 'Chitungwiza', 'Epworth'];
  for (const suburb of harareSubs) {
    await prisma.location.upsert({
      where: { slug: `harare-${suburb.toLowerCase().replace(/\s+/g, '-')}` },
      update: {},
      create: {
        name: suburb,
        slug: `harare-${suburb.toLowerCase().replace(/\s+/g, '-')}`,
        type: 'suburb',
        parentId: harareProvince.id,
      },
    });
  }

  // Bulawayo suburbs
  const bulSubs = ['Suburbs', 'Nketa', 'Pumula', 'Mpopoma', 'Lobengula', 'Tshabalala', 'Luveve'];
  for (const suburb of bulSubs) {
    await prisma.location.upsert({
      where: { slug: `bulawayo-${suburb.toLowerCase().replace(/\s+/g, '-')}` },
      update: {},
      create: {
        name: suburb,
        slug: `bulawayo-${suburb.toLowerCase().replace(/\s+/g, '-')}`,
        type: 'suburb',
        parentId: bulawayoProvince.id,
      },
    });
  }

  // ── Admin user ───────────────────────────────────────────────
  await prisma.user.upsert({
    where: { phone: '+263771000000' },
    update: {},
    create: {
      phone: '+263771000000',
      phoneVerified: true,
      displayName: 'Admin',
      role: 'ADMIN',
      trustScore: 100,
    },
  });

  console.log(`Seeded ${categories.length} categories, locations, and admin user.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
