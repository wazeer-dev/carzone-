import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { calculateGstInvoice } from "../src/lib/gst";

const prisma = new PrismaClient();

function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function daysAgo(days: number, hour = 11, minute = 30): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function monthsAgo(months: number, day = 15): Date {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  d.setDate(Math.min(day, 26));
  d.setHours(13, 15, 0, 0);
  return d;
}

async function main() {
  console.log("Seeding CarZone Pro database...");

  // Clear existing data in dependency order
  await prisma.auditLog.deleteMany();
  await prisma.dailyReconciliation.deleteMany();
  await prisma.ledgerEntry.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.workJobItem.deleteMany();
  await prisma.workJob.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();

  // 1. Users
  const adminHash = await bcrypt.hash("Admin@123", 10);
  const accountsHash = await bcrypt.hash("Accounts@123", 10);

  const admin = await prisma.user.create({
    data: {
      name: "Arjun Menon",
      email: "admin@carzonepro.in",
      phone: "+91 98470 54321",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
      lastLoginAt: hoursFromNow(-2),
    },
  });

  const accountant = await prisma.user.create({
    data: {
      name: "Meera Nair",
      email: "accounts@carzonepro.in",
      phone: "+91 98471 88210",
      passwordHash: accountsHash,
      role: "ACCOUNTANT",
      isActive: true,
      lastLoginAt: hoursFromNow(-1),
    },
  });

  await prisma.user.create({
    data: {
      name: "Rahul Krishnan",
      email: "rahul.accounts@carzonepro.in",
      phone: "+91 97450 33190",
      passwordHash: accountsHash,
      role: "ACCOUNTANT",
      isActive: true,
    },
  });

  // 2. Car Accessories Product Catalog
  const productSeed = [
    {
      sku: "AUD-SNY-XAV3200",
      name: 'Sony XAV-AX3200 6.95" CarPlay & Android Auto Stereo',
      category: "Audio & Infotainment",
      compatibleModels: "Universal 2-DIN (Creta / Swift / Baleno / Innova)",
      hsnCode: "8527",
      purchasePrice: 13800,
      sellingPrice: 16900,
      gstRate: 28,
      stock: 7,
      lowStockThreshold: 3,
      unit: "PCS",
      supplierName: "Kochi Auto Sound Distributors",
    },
    {
      sku: "AUD-JBL-STG600",
      name: "JBL Stage3 607C 6.5-Inch Component Speaker Set",
      category: "Audio & Infotainment",
      compatibleModels: "Hyundai Creta / Kia Seltos / Maruti Baleno / Tata Nexon",
      hsnCode: "8518",
      purchasePrice: 4600,
      sellingPrice: 6400,
      gstRate: 28,
      stock: 11,
      lowStockThreshold: 4,
      unit: "SET",
      supplierName: "Kochi Auto Sound Distributors",
    },
    {
      sku: "AUD-PIO-TSWX130",
      name: "Pioneer TS-WX130DA Compact Active Underseat Subwoofer",
      category: "Audio & Infotainment",
      compatibleModels: "Universal Hatchback / Sedan / SUV",
      hsnCode: "8518",
      purchasePrice: 8200,
      sellingPrice: 10800,
      gstRate: 28,
      stock: 2,
      lowStockThreshold: 3,
      unit: "PCS",
      supplierName: "Kochi Auto Sound Distributors",
    },
    {
      sku: "LGT-OSR-H4LED",
      name: "Osram Night Breaker LED H4 50W Headlight Bulb Pair",
      category: "Lighting & Fog Lamps",
      compatibleModels: "Maruti Swift / Alto / i20 / Tata Punch / WagonR",
      hsnCode: "8512",
      purchasePrice: 2650,
      sellingPrice: 3650,
      gstRate: 18,
      stock: 16,
      lowStockThreshold: 5,
      unit: "PAIR",
      supplierName: "AutoLux Electricals Pvt Ltd",
    },
    {
      sku: "LGT-IPH-BILED3",
      name: "IPH M617 Tri-Color 3-Inch Bi-LED Projector Fog Lamp Kit",
      category: "Lighting & Fog Lamps",
      compatibleModels: "Hyundai Creta / Mahindra Thar / Toyota Innova / XUV700",
      hsnCode: "8512",
      purchasePrice: 4200,
      sellingPrice: 5900,
      gstRate: 18,
      stock: 3,
      lowStockThreshold: 4,
      unit: "KIT",
      supplierName: "AutoLux Electricals Pvt Ltd",
    },
    {
      sku: "LGT-AMB-64C",
      name: "64-Color Symphony Acrylic Car Ambient Lighting Kit (10pc)",
      category: "Lighting & Fog Lamps",
      compatibleModels: "Creta / Seltos / Virtus / Slavia / City / Scorpio-N",
      hsnCode: "8512",
      purchasePrice: 3100,
      sellingPrice: 4800,
      gstRate: 18,
      stock: 9,
      lowStockThreshold: 3,
      unit: "KIT",
      supplierName: "AutoLux Electricals Pvt Ltd",
    },
    {
      sku: "SEAT-NAPA-CRETA",
      name: "Custom-Fit Nappa Leatherette Diamond Stitch Seat Covers",
      category: "Seat Covers & Upholstery",
      compatibleModels: "Hyundai Creta (2020-2026) / Kia Seltos",
      hsnCode: "9401",
      purchasePrice: 6800,
      sellingPrice: 9800,
      gstRate: 18,
      stock: 4,
      lowStockThreshold: 2,
      unit: "SET",
      supplierName: "Cochin Auto Trim Works",
    },
    {
      sku: "SEAT-AIR-SWIFT",
      name: "Airbag-Compatible Perforated PU Seat Cover Set (Black/Red)",
      category: "Seat Covers & Upholstery",
      compatibleModels: "Maruti Swift (2018-2026) / Fronx / Baleno",
      hsnCode: "9401",
      purchasePrice: 5200,
      sellingPrice: 7600,
      gstRate: 18,
      stock: 2,
      lowStockThreshold: 3,
      unit: "SET",
      supplierName: "Cochin Auto Trim Works",
    },
    {
      sku: "MAT-7D-SUV",
      name: "7D Luxury Quilted Floor Mat Set with Removable Grass Layer",
      category: "Floor Mats & Boot Mats",
      compatibleModels: "Hyundai Creta / Kia Seltos / Grand Vitara / Nexon",
      hsnCode: "8708",
      purchasePrice: 2150,
      sellingPrice: 3450,
      gstRate: 18,
      stock: 12,
      lowStockThreshold: 4,
      unit: "SET",
      supplierName: "Cochin Auto Trim Works",
    },
    {
      sku: "MAT-GFX-INNOVA",
      name: "GFX Life-Long TPE All-Weather Floor & Trunk Tray Set",
      category: "Floor Mats & Boot Mats",
      compatibleModels: "Toyota Innova Hycross / Crysta (7-Seater)",
      hsnCode: "8708",
      purchasePrice: 3300,
      sellingPrice: 4950,
      gstRate: 18,
      stock: 6,
      lowStockThreshold: 3,
      unit: "SET",
      supplierName: "Cochin Auto Trim Works",
    },
    {
      sku: "SEC-70M-A810",
      name: "70mai A810 4K HDR Dual-Channel Dashcam (Sony Starvis 2)",
      category: "Dashcam & Security",
      compatibleModels: "Universal All Cars",
      hsnCode: "8525",
      purchasePrice: 14200,
      sellingPrice: 17900,
      gstRate: 18,
      stock: 5,
      lowStockThreshold: 2,
      unit: "KIT",
      supplierName: "ShieldTech Mobility Imports",
    },
    {
      sku: "SEC-AHD-CAM360",
      name: "1080P Sony Lens AHD 360-Degree Bird's Eye Camera Kit",
      category: "Dashcam & Security",
      compatibleModels: "Universal Android Stereo Compatible",
      hsnCode: "8525",
      purchasePrice: 4800,
      sellingPrice: 6900,
      gstRate: 18,
      stock: 1,
      lowStockThreshold: 3,
      unit: "KIT",
      supplierName: "ShieldTech Mobility Imports",
    },
    {
      sku: "DET-CER-9HPRO",
      name: "CarPro CQuartz 9H Ceramic Coating Kit (50ml + Applicator)",
      category: "Detailing & Care",
      compatibleModels: "Universal Paint Protection",
      hsnCode: "3405",
      purchasePrice: 3600,
      sellingPrice: 5400,
      gstRate: 18,
      stock: 8,
      lowStockThreshold: 3,
      unit: "KIT",
      supplierName: "Kerala Car Care Supplies",
    },
    {
      sku: "DET-MIC-SHAMP",
      name: "Meguiar's Gold Class Car Wash & Microfiber Drying Pack",
      category: "Detailing & Care",
      compatibleModels: "Universal Exterior Care",
      hsnCode: "3402",
      purchasePrice: 850,
      sellingPrice: 1350,
      gstRate: 12,
      stock: 22,
      lowStockThreshold: 6,
      unit: "PACK",
      supplierName: "Kerala Car Care Supplies",
    },
    {
      sku: "EXT-GAR-SUNFILM",
      name: "Garware Ice Cool Nano-Ceramic Heat Rejection Sun Film Roll",
      category: "Exterior Styling",
      compatibleModels: "Universal Sedan / SUV / Hatchback (4-Door + Rear)",
      hsnCode: "3919",
      purchasePrice: 3200,
      sellingPrice: 4800,
      gstRate: 18,
      stock: 10,
      lowStockThreshold: 3,
      unit: "CAR-SET",
      supplierName: "Malabar Glass & Film Co.",
    },
    {
      sku: "INT-SUN-PERF",
      name: "My Shaldan Japanese Squash Organic Dashboard Air Freshener",
      category: "Interior Accessories",
      compatibleModels: "Universal",
      hsnCode: "3307",
      purchasePrice: 280,
      sellingPrice: 450,
      gstRate: 5,
      stock: 30,
      lowStockThreshold: 8,
      unit: "PCS",
      supplierName: "Kerala Car Care Supplies",
    },
    {
      sku: "HRN-BOS-SYMP",
      name: "Bosch Symphony Dual-Tone Windtone Horn Kit + Relay Harness",
      category: "Horns & Electricals",
      compatibleModels: "Universal 12V Vehicles",
      hsnCode: "8512",
      purchasePrice: 780,
      sellingPrice: 1250,
      gstRate: 18,
      stock: 15,
      lowStockThreshold: 5,
      unit: "KIT",
      supplierName: "AutoLux Electricals Pvt Ltd",
    },
  ];

  const products: Record<string, Awaited<ReturnType<typeof prisma.product.create>>> = {};
  for (const p of productSeed) {
    const created = await prisma.product.create({ data: p });
    products[p.sku] = created;
  }

  // 3. Work Pipeline Jobs (covering Pending, In Progress, Due Soon, Overdue, Completed unbilled & billed)
  const job1 = await prisma.workJob.create({
    data: {
      jobNumber: "JOB-2026-101",
      vehicleNumber: "KL-07-CZ-4821",
      customerName: "Vikramaditya Varma",
      customerPhone: "+91 98950 11234",
      carMakeModel: "Hyundai Creta SX(O) 2025",
      accessoriesSummary: "Sony XAV-AX3200 Stereo + JBL Component Speakers + 7D Floor Mats",
      laborCharge: 1800,
      laborGstRate: 18,
      assignedTechnician: "Suresh Babu",
      priority: "HIGH",
      status: "IN_PROGRESS",
      deadline: hoursFromNow(1.2), // Due within 2 hours (Amber alert!)
      notes: "Steering wheel control coupler verified; reverse camera feed testing remaining.",
      stockDeducted: true,
      items: {
        create: [
          {
            productId: products["AUD-SNY-XAV3200"].id,
            itemName: products["AUD-SNY-XAV3200"].name,
            sku: "AUD-SNY-XAV3200",
            quantity: 1,
            unitPrice: products["AUD-SNY-XAV3200"].sellingPrice,
            gstRate: products["AUD-SNY-XAV3200"].gstRate,
          },
          {
            productId: products["AUD-JBL-STG600"].id,
            itemName: products["AUD-JBL-STG600"].name,
            sku: "AUD-JBL-STG600",
            quantity: 1,
            unitPrice: products["AUD-JBL-STG600"].sellingPrice,
            gstRate: products["AUD-JBL-STG600"].gstRate,
          },
          {
            productId: products["MAT-7D-SUV"].id,
            itemName: products["MAT-7D-SUV"].name,
            sku: "MAT-7D-SUV",
            quantity: 1,
            unitPrice: products["MAT-7D-SUV"].sellingPrice,
            gstRate: products["MAT-7D-SUV"].gstRate,
          },
        ],
      },
    },
  });

  const job2 = await prisma.workJob.create({
    data: {
      jobNumber: "JOB-2026-102",
      vehicleNumber: "KL-01-BX-9012",
      customerName: "Ananya Pillai",
      customerPhone: "+91 94471 67890",
      carMakeModel: "Mahindra Thar Roxx MX5",
      accessoriesSummary: "IPH Bi-LED Projector Fog Lamps + 70mai 4K Dual Dashcam",
      laborCharge: 1500,
      laborGstRate: 18,
      assignedTechnician: "Nikhil Das",
      priority: "HIGH",
      status: "IN_PROGRESS",
      deadline: hoursFromNow(-2.5), // Overdue (Red alert!)
      notes: "Customer requested hardwire parking mode wiring for dashcam.",
      stockDeducted: true,
      items: {
        create: [
          {
            productId: products["LGT-IPH-BILED3"].id,
            itemName: products["LGT-IPH-BILED3"].name,
            sku: "LGT-IPH-BILED3",
            quantity: 1,
            unitPrice: products["LGT-IPH-BILED3"].sellingPrice,
            gstRate: products["LGT-IPH-BILED3"].gstRate,
          },
          {
            productId: products["SEC-70M-A810"].id,
            itemName: products["SEC-70M-A810"].name,
            sku: "SEC-70M-A810",
            quantity: 1,
            unitPrice: products["SEC-70M-A810"].sellingPrice,
            gstRate: products["SEC-70M-A810"].gstRate,
          },
        ],
      },
    },
  });

  const job3 = await prisma.workJob.create({
    data: {
      jobNumber: "JOB-2026-103",
      vehicleNumber: "KL-11-AA-7734",
      customerName: "Faizal Muhammed",
      customerPhone: "+91 98462 45901",
      carMakeModel: "Maruti Swift ZXi 2024",
      accessoriesSummary: "Airbag PU Seat Covers + Osram LED Headlights + Bosch Horn",
      laborCharge: 1200,
      laborGstRate: 18,
      assignedTechnician: "Rakesh Kumar",
      priority: "MEDIUM",
      status: "PENDING",
      deadline: hoursFromNow(-18), // Overdue Pending
      notes: "Waiting for bay #2 clearance.",
      stockDeducted: true,
      items: {
        create: [
          {
            productId: products["SEAT-AIR-SWIFT"].id,
            itemName: products["SEAT-AIR-SWIFT"].name,
            sku: "SEAT-AIR-SWIFT",
            quantity: 1,
            unitPrice: products["SEAT-AIR-SWIFT"].sellingPrice,
            gstRate: products["SEAT-AIR-SWIFT"].gstRate,
          },
          {
            productId: products["LGT-OSR-H4LED"].id,
            itemName: products["LGT-OSR-H4LED"].name,
            sku: "LGT-OSR-H4LED",
            quantity: 1,
            unitPrice: products["LGT-OSR-H4LED"].sellingPrice,
            gstRate: products["LGT-OSR-H4LED"].gstRate,
          },
          {
            productId: products["HRN-BOS-SYMP"].id,
            itemName: products["HRN-BOS-SYMP"].name,
            sku: "HRN-BOS-SYMP",
            quantity: 1,
            unitPrice: products["HRN-BOS-SYMP"].sellingPrice,
            gstRate: products["HRN-BOS-SYMP"].gstRate,
          },
        ],
      },
    },
  });

  const job4 = await prisma.workJob.create({
    data: {
      jobNumber: "JOB-2026-104",
      vehicleNumber: "KL-07-DK-3319",
      customerName: "Dr. Pradeep Kurian",
      customerPhone: "+91 99951 22440",
      carMakeModel: "Toyota Innova Hycross VX",
      accessoriesSummary: "GFX TPE Floor & Boot Mats + Garware Nano-Ceramic Sun Film + Ceramic Coating",
      laborCharge: 2500,
      laborGstRate: 18,
      assignedTechnician: "Suresh Babu",
      priority: "LOW",
      status: "PENDING",
      deadline: hoursFromNow(26), // On time (Green!)
      notes: "Full dust-free detailing bay booked for tomorrow morning.",
      stockDeducted: true,
      items: {
        create: [
          {
            productId: products["MAT-GFX-INNOVA"].id,
            itemName: products["MAT-GFX-INNOVA"].name,
            sku: "MAT-GFX-INNOVA",
            quantity: 1,
            unitPrice: products["MAT-GFX-INNOVA"].sellingPrice,
            gstRate: products["MAT-GFX-INNOVA"].gstRate,
          },
          {
            productId: products["EXT-GAR-SUNFILM"].id,
            itemName: products["EXT-GAR-SUNFILM"].name,
            sku: "EXT-GAR-SUNFILM",
            quantity: 1,
            unitPrice: products["EXT-GAR-SUNFILM"].sellingPrice,
            gstRate: products["EXT-GAR-SUNFILM"].gstRate,
          },
          {
            productId: products["DET-CER-9HPRO"].id,
            itemName: products["DET-CER-9HPRO"].name,
            sku: "DET-CER-9HPRO",
            quantity: 1,
            unitPrice: products["DET-CER-9HPRO"].sellingPrice,
            gstRate: products["DET-CER-9HPRO"].gstRate,
          },
        ],
      },
    },
  });

  // Completed jobs READY FOR BILLING (unbilled!)
  const job5Ready = await prisma.workJob.create({
    data: {
      jobNumber: "JOB-2026-105",
      vehicleNumber: "KL-07-EF-8190",
      customerName: "Sandeep Warrier",
      customerPhone: "+91 98477 60123",
      carMakeModel: "Kia Seltos HTX 2025",
      accessoriesSummary: "Nappa Diamond Seat Covers + 64-Color Ambient Lighting + 7D Floor Mats",
      laborCharge: 2200,
      laborGstRate: 18,
      assignedTechnician: "Nikhil Das",
      priority: "HIGH",
      status: "COMPLETED",
      deadline: hoursFromNow(-1),
      completedAt: hoursFromNow(-1.5),
      notes: "QC passed. Ready for GST billing at accounts desk.",
      stockDeducted: true,
      items: {
        create: [
          {
            productId: products["SEAT-NAPA-CRETA"].id,
            itemName: products["SEAT-NAPA-CRETA"].name,
            sku: "SEAT-NAPA-CRETA",
            quantity: 1,
            unitPrice: products["SEAT-NAPA-CRETA"].sellingPrice,
            gstRate: products["SEAT-NAPA-CRETA"].gstRate,
          },
          {
            productId: products["LGT-AMB-64C"].id,
            itemName: products["LGT-AMB-64C"].name,
            sku: "LGT-AMB-64C",
            quantity: 1,
            unitPrice: products["LGT-AMB-64C"].sellingPrice,
            gstRate: products["LGT-AMB-64C"].gstRate,
          },
          {
            productId: products["MAT-7D-SUV"].id,
            itemName: products["MAT-7D-SUV"].name,
            sku: "MAT-7D-SUV",
            quantity: 1,
            unitPrice: products["MAT-7D-SUV"].sellingPrice,
            gstRate: products["MAT-7D-SUV"].gstRate,
          },
        ],
      },
    },
  });

  const job6Ready = await prisma.workJob.create({
    data: {
      jobNumber: "JOB-2026-106",
      vehicleNumber: "TN-09-CQ-5501",
      customerName: "Karthik Subramanian",
      customerPhone: "+91 98401 77420",
      carMakeModel: "Volkswagen Virtus GT",
      accessoriesSummary: "Sony AHD 360 Camera Kit + Pioneer Underseat Subwoofer",
      laborCharge: 2400,
      laborGstRate: 18,
      assignedTechnician: "Suresh Babu",
      priority: "MEDIUM",
      status: "COMPLETED",
      deadline: hoursFromNow(1),
      completedAt: hoursFromNow(-0.5),
      notes: "Calibration mat alignment completed. Customer coming at 5 PM.",
      stockDeducted: true,
      items: {
        create: [
          {
            productId: products["SEC-AHD-CAM360"].id,
            itemName: products["SEC-AHD-CAM360"].name,
            sku: "SEC-AHD-CAM360",
            quantity: 1,
            unitPrice: products["SEC-AHD-CAM360"].sellingPrice,
            gstRate: products["SEC-AHD-CAM360"].gstRate,
          },
          {
            productId: products["AUD-PIO-TSWX130"].id,
            itemName: products["AUD-PIO-TSWX130"].name,
            sku: "AUD-PIO-TSWX130",
            quantity: 1,
            unitPrice: products["AUD-PIO-TSWX130"].sellingPrice,
            gstRate: products["AUD-PIO-TSWX130"].gstRate,
          },
        ],
      },
    },
  });

  // Completed jobs ALREADY BILLED (for historical & today's invoice linkage)
  const job7Billed = await prisma.workJob.create({
    data: {
      jobNumber: "JOB-2026-098",
      vehicleNumber: "KL-08-BL-2204",
      customerName: "Rohan Thomas",
      customerPhone: "+91 97442 19876",
      carMakeModel: "Tata Nexon Fearless",
      accessoriesSummary: "70mai A810 4K Dashcam + Garware Sun Film",
      laborCharge: 1200,
      laborGstRate: 18,
      assignedTechnician: "Rakesh Kumar",
      priority: "MEDIUM",
      status: "COMPLETED",
      deadline: daysAgo(0, 11, 0),
      completedAt: daysAgo(0, 10, 30),
      stockDeducted: true,
      items: {
        create: [
          {
            productId: products["SEC-70M-A810"].id,
            itemName: products["SEC-70M-A810"].name,
            sku: "SEC-70M-A810",
            quantity: 1,
            unitPrice: products["SEC-70M-A810"].sellingPrice,
            gstRate: products["SEC-70M-A810"].gstRate,
          },
          {
            productId: products["EXT-GAR-SUNFILM"].id,
            itemName: products["EXT-GAR-SUNFILM"].name,
            sku: "EXT-GAR-SUNFILM",
            quantity: 1,
            unitPrice: products["EXT-GAR-SUNFILM"].sellingPrice,
            gstRate: products["EXT-GAR-SUNFILM"].gstRate,
          },
        ],
      },
    },
  });

  const job8Billed = await prisma.workJob.create({
    data: {
      jobNumber: "JOB-2026-095",
      vehicleNumber: "KL-07-CA-1109",
      customerName: "Deepak Rajendran",
      customerPhone: "+91 98955 88321",
      carMakeModel: "Hyundai i20 Asta",
      accessoriesSummary: "Osram H4 LED Bulbs + 64-Color Ambient Lighting + Air Freshener",
      laborCharge: 900,
      laborGstRate: 18,
      assignedTechnician: "Nikhil Das",
      priority: "LOW",
      status: "COMPLETED",
      deadline: daysAgo(3, 17, 0),
      completedAt: daysAgo(3, 16, 15),
      stockDeducted: true,
      items: {
        create: [
          {
            productId: products["LGT-OSR-H4LED"].id,
            itemName: products["LGT-OSR-H4LED"].name,
            sku: "LGT-OSR-H4LED",
            quantity: 1,
            unitPrice: products["LGT-OSR-H4LED"].sellingPrice,
            gstRate: products["LGT-OSR-H4LED"].gstRate,
          },
          {
            productId: products["LGT-AMB-64C"].id,
            itemName: products["LGT-AMB-64C"].name,
            sku: "LGT-AMB-64C",
            quantity: 1,
            unitPrice: products["LGT-AMB-64C"].sellingPrice,
            gstRate: products["LGT-AMB-64C"].gstRate,
          },
        ],
      },
    },
  });

  // Helper to create invoice + ledger entries cleanly
  async function createSeedInvoice(input: {
    invoiceNumber: string;
    invoiceDate: Date;
    workJobId?: string;
    customerName: string;
    customerPhone: string;
    customerGstin?: string;
    vehicleNumber?: string;
    carMakeModel?: string;
    taxType: "INTRA_STATE" | "INTER_STATE";
    placeOfSupply: string;
    discount: number;
    paidAmountOverride?: number; // undefined = fully paid
    paymentMode: "CASH" | "UPI" | "BANK_TRANSFER" | "CREDIT";
    lines: Array<{
      productId?: string | null;
      sku?: string | null;
      name: string;
      hsnCode?: string;
      quantity: number;
      unitPrice: number;
      gstRate: number;
    }>;
  }) {
    const calc = calculateGstInvoice(input.lines, input.discount, input.taxType);
    const paidAmount =
      input.paidAmountOverride !== undefined
        ? Math.min(input.paidAmountOverride, calc.grandTotal)
        : calc.grandTotal;
    const balanceDue = Math.max(0, Math.round((calc.grandTotal - paidAmount) * 100) / 100);
    const paymentStatus =
      balanceDue <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";

    const inv = await prisma.invoice.create({
      data: {
        invoiceNumber: input.invoiceNumber,
        invoiceDate: input.invoiceDate,
        workJobId: input.workJobId ?? null,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerGstin: input.customerGstin ?? null,
        vehicleNumber: input.vehicleNumber ?? null,
        carMakeModel: input.carMakeModel ?? null,
        taxType: input.taxType,
        placeOfSupply: input.placeOfSupply,
        subtotal: calc.subtotal,
        discount: calc.discount,
        taxableAmount: calc.taxableAmount,
        cgstAmount: calc.cgstAmount,
        sgstAmount: calc.sgstAmount,
        igstAmount: calc.igstAmount,
        totalGst: calc.totalGst,
        roundOff: calc.roundOff,
        grandTotal: calc.grandTotal,
        paidAmount,
        balanceDue,
        paymentStatus,
        paymentMode: input.paymentMode,
        createdById: accountant.id,
        items: {
          create: calc.items.map((i) => ({
            productId: i.productId,
            sku: i.sku,
            name: i.name,
            hsnCode: i.hsnCode,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            gstRate: i.gstRate,
            taxableValue: i.taxableValue,
            cgst: i.cgst,
            sgst: i.sgst,
            igst: i.igst,
            total: i.total,
          })),
        },
      },
    });

    // Customer Debit (Billed)
    await prisma.ledgerEntry.create({
      data: {
        entryDate: input.invoiceDate,
        partyType: "CUSTOMER",
        partyName: input.customerName,
        partyPhone: input.customerPhone,
        entryType: "DEBIT",
        transactionKind: "INVOICE_BILLED",
        amount: calc.grandTotal,
        paymentMode: "CREDIT",
        reference: input.invoiceNumber,
        notes: `GST Invoice ${input.invoiceNumber}`,
        invoiceId: inv.id,
      },
    });

    // Customer Credit (Payment collected)
    if (paidAmount > 0) {
      await prisma.ledgerEntry.create({
        data: {
          entryDate: input.invoiceDate,
          partyType: "CUSTOMER",
          partyName: input.customerName,
          partyPhone: input.customerPhone,
          entryType: "CREDIT",
          transactionKind: "CUSTOMER_PAYMENT",
          amount: paidAmount,
          paymentMode: input.paymentMode === "CREDIT" ? "CASH" : input.paymentMode,
          reference: input.invoiceNumber,
          notes: `Payment received against ${input.invoiceNumber}`,
          invoiceId: inv.id,
        },
      });
    }

    return inv;
  }

  // 4. Seed Invoices (Today + This Month + Past 5 Months for Analytics Charts)
  // Today's invoices (Cash, UPI, Bank Transfer, Partial Udhaar)
  await createSeedInvoice({
    invoiceNumber: "CZ-2026-0141",
    invoiceDate: daysAgo(0, 10, 45),
    workJobId: job7Billed.id,
    customerName: "Rohan Thomas",
    customerPhone: "+91 97442 19876",
    vehicleNumber: "KL-08-BL-2204",
    carMakeModel: "Tata Nexon Fearless",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 500,
    paymentMode: "UPI",
    lines: [
      {
        productId: products["SEC-70M-A810"].id,
        sku: "SEC-70M-A810",
        name: products["SEC-70M-A810"].name,
        hsnCode: "8525",
        quantity: 1,
        unitPrice: products["SEC-70M-A810"].sellingPrice,
        gstRate: 18,
      },
      {
        productId: products["EXT-GAR-SUNFILM"].id,
        sku: "EXT-GAR-SUNFILM",
        name: products["EXT-GAR-SUNFILM"].name,
        hsnCode: "3919",
        quantity: 1,
        unitPrice: products["EXT-GAR-SUNFILM"].sellingPrice,
        gstRate: 18,
      },
      {
        name: "Fitment & Wiring Installation Charges",
        hsnCode: "9987",
        quantity: 1,
        unitPrice: 1200,
        gstRate: 18,
      },
    ],
  });

  await createSeedInvoice({
    invoiceNumber: "CZ-2026-0142",
    invoiceDate: daysAgo(0, 11, 50),
    customerName: "Malabar Fleet Travels",
    customerPhone: "+91 94460 55110",
    customerGstin: "32AABFM8821R1Z4",
    vehicleNumber: "KL-07-CC-9988",
    carMakeModel: "Toyota Innova Crysta",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 800,
    paidAmountOverride: 10000, // Partial payment -> creates Receivable!
    paymentMode: "BANK_TRANSFER",
    lines: [
      {
        productId: products["MAT-GFX-INNOVA"].id,
        sku: "MAT-GFX-INNOVA",
        name: products["MAT-GFX-INNOVA"].name,
        hsnCode: "8708",
        quantity: 2,
        unitPrice: products["MAT-GFX-INNOVA"].sellingPrice,
        gstRate: 18,
      },
      {
        productId: products["LGT-OSR-H4LED"].id,
        sku: "LGT-OSR-H4LED",
        name: products["LGT-OSR-H4LED"].name,
        hsnCode: "8512",
        quantity: 2,
        unitPrice: products["LGT-OSR-H4LED"].sellingPrice,
        gstRate: 18,
      },
    ],
  });

  await createSeedInvoice({
    invoiceNumber: "CZ-2026-0143",
    invoiceDate: daysAgo(0, 12, 15),
    customerName: "Gokul Menon",
    customerPhone: "+91 96331 00412",
    vehicleNumber: "KL-07-AT-4410",
    carMakeModel: "Maruti Fronx Delta+",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 0,
    paymentMode: "CASH",
    lines: [
      {
        productId: products["DET-MIC-SHAMP"].id,
        sku: "DET-MIC-SHAMP",
        name: products["DET-MIC-SHAMP"].name,
        hsnCode: "3402",
        quantity: 2,
        unitPrice: products["DET-MIC-SHAMP"].sellingPrice,
        gstRate: 12,
      },
      {
        productId: products["INT-SUN-PERF"].id,
        sku: "INT-SUN-PERF",
        name: products["INT-SUN-PERF"].name,
        hsnCode: "3307",
        quantity: 3,
        unitPrice: products["INT-SUN-PERF"].sellingPrice,
        gstRate: 5,
      },
      {
        productId: products["HRN-BOS-SYMP"].id,
        sku: "HRN-BOS-SYMP",
        name: products["HRN-BOS-SYMP"].name,
        hsnCode: "8512",
        quantity: 1,
        unitPrice: products["HRN-BOS-SYMP"].sellingPrice,
        gstRate: 18,
      },
    ],
  });

  // This month earlier invoices (including Unpaid credit invoice + Inter-state IGST invoice)
  await createSeedInvoice({
    invoiceNumber: "CZ-2026-0136",
    invoiceDate: daysAgo(3, 16, 40),
    workJobId: job8Billed.id,
    customerName: "Deepak Rajendran",
    customerPhone: "+91 98955 88321",
    vehicleNumber: "KL-07-CA-1109",
    carMakeModel: "Hyundai i20 Asta",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 300,
    paymentMode: "UPI",
    lines: [
      {
        productId: products["LGT-OSR-H4LED"].id,
        sku: "LGT-OSR-H4LED",
        name: products["LGT-OSR-H4LED"].name,
        hsnCode: "8512",
        quantity: 1,
        unitPrice: products["LGT-OSR-H4LED"].sellingPrice,
        gstRate: 18,
      },
      {
        productId: products["LGT-AMB-64C"].id,
        sku: "LGT-AMB-64C",
        name: products["LGT-AMB-64C"].name,
        hsnCode: "8512",
        quantity: 1,
        unitPrice: products["LGT-AMB-64C"].sellingPrice,
        gstRate: 18,
      },
      {
        name: "Ambient & Headlight Installation",
        hsnCode: "9987",
        quantity: 1,
        unitPrice: 900,
        gstRate: 18,
      },
    ],
  });

  await createSeedInvoice({
    invoiceNumber: "CZ-2026-0134",
    invoiceDate: daysAgo(5, 14, 20),
    customerName: "Coimbatore Car Lounge (Wholesale)",
    customerPhone: "+91 98422 90876",
    customerGstin: "33AAACC7741L1Z9",
    taxType: "INTER_STATE",
    placeOfSupply: "Tamil Nadu (33)",
    discount: 1500,
    paidAmountOverride: 15000, // Partial Udhaar
    paymentMode: "BANK_TRANSFER",
    lines: [
      {
        productId: products["AUD-SNY-XAV3200"].id,
        sku: "AUD-SNY-XAV3200",
        name: products["AUD-SNY-XAV3200"].name,
        hsnCode: "8527",
        quantity: 1,
        unitPrice: products["AUD-SNY-XAV3200"].sellingPrice,
        gstRate: 28,
      },
      {
        productId: products["AUD-JBL-STG600"].id,
        sku: "AUD-JBL-STG600",
        name: products["AUD-JBL-STG600"].name,
        hsnCode: "8518",
        quantity: 2,
        unitPrice: products["AUD-JBL-STG600"].sellingPrice,
        gstRate: 28,
      },
    ],
  });

  await createSeedInvoice({
    invoiceNumber: "CZ-2026-0131",
    invoiceDate: daysAgo(7, 17, 5),
    customerName: "Mathew Chacko",
    customerPhone: "+91 98470 77889",
    vehicleNumber: "KL-05-AX-6102",
    carMakeModel: "Mahindra XUV700 AX7",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 0,
    paidAmountOverride: 0, // Unpaid Udhaar!
    paymentMode: "CREDIT",
    lines: [
      {
        productId: products["DET-CER-9HPRO"].id,
        sku: "DET-CER-9HPRO",
        name: products["DET-CER-9HPRO"].name,
        hsnCode: "3405",
        quantity: 1,
        unitPrice: products["DET-CER-9HPRO"].sellingPrice,
        gstRate: 18,
      },
      {
        productId: products["LGT-IPH-BILED3"].id,
        sku: "LGT-IPH-BILED3",
        name: products["LGT-IPH-BILED3"].name,
        hsnCode: "8512",
        quantity: 1,
        unitPrice: products["LGT-IPH-BILED3"].sellingPrice,
        gstRate: 18,
      },
    ],
  });

  // Historical invoices across past 5 months for Revenue vs Expense Analytics
  const historicalMonths = [
    { m: 1, num: "CZ-2026-0118", customer: "Aravind S.", phone: "+91 98460 11101", sku1: "AUD-SNY-XAV3200", qty1: 2, sku2: "MAT-7D-SUV", qty2: 3 },
    { m: 2, num: "CZ-2026-0097", customer: "BlueLine Motors", phone: "+91 98460 22202", sku1: "SEC-70M-A810", qty1: 2, sku2: "SEAT-NAPA-CRETA", qty2: 2 },
    { m: 3, num: "CZ-2026-0074", customer: "Nithin Joseph", phone: "+91 98460 33303", sku1: "AUD-JBL-STG600", qty1: 3, sku2: "LGT-IPH-BILED3", qty2: 2 },
    { m: 4, num: "CZ-2026-0052", customer: "Kochi Cab Rentals", phone: "+91 98460 44404", sku1: "MAT-GFX-INNOVA", qty1: 4, sku2: "LGT-OSR-H4LED", qty2: 4 },
    { m: 5, num: "CZ-2026-0031", customer: "Vishnu Prasad", phone: "+91 98460 55505", sku1: "AUD-SNY-XAV3200", qty1: 1, sku2: "DET-CER-9HPRO", qty2: 2 },
  ];

  for (const h of historicalMonths) {
    const p1 = products[h.sku1];
    const p2 = products[h.sku2];
    await createSeedInvoice({
      invoiceNumber: h.num,
      invoiceDate: monthsAgo(h.m, 14),
      customerName: h.customer,
      customerPhone: h.phone,
      taxType: "INTRA_STATE",
      placeOfSupply: "Kerala (32)",
      discount: 400,
      paymentMode: "UPI",
      lines: [
        {
          productId: p1.id,
          sku: p1.sku,
          name: p1.name,
          hsnCode: p1.hsnCode,
          quantity: h.qty1,
          unitPrice: p1.sellingPrice,
          gstRate: p1.gstRate,
        },
        {
          productId: p2.id,
          sku: p2.sku,
          name: p2.name,
          hsnCode: p2.hsnCode,
          quantity: h.qty2,
          unitPrice: p2.sellingPrice,
          gstRate: p2.gstRate,
        },
      ],
    });
  }

  // 5. Expenses & Supplier Purchase Bills
  async function createSeedExpense(input: {
    expenseNumber: string;
    expenseDate: Date;
    type: "SHOP_EXPENSE" | "SUPPLIER_PURCHASE";
    category: string;
    title: string;
    vendorName?: string;
    billNumber?: string;
    amount: number;
    gstAmount: number;
    paidAmountOverride?: number;
    paymentMode: "CASH" | "UPI" | "BANK_TRANSFER" | "CREDIT";
  }) {
    const totalAmount = Math.round((input.amount + input.gstAmount) * 100) / 100;
    const paidAmount =
      input.paidAmountOverride !== undefined
        ? Math.min(input.paidAmountOverride, totalAmount)
        : totalAmount;
    const paymentStatus =
      paidAmount >= totalAmount ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";

    const exp = await prisma.expense.create({
      data: {
        expenseNumber: input.expenseNumber,
        expenseDate: input.expenseDate,
        type: input.type,
        category: input.category,
        title: input.title,
        vendorName: input.vendorName ?? null,
        billNumber: input.billNumber ?? null,
        amount: input.amount,
        gstAmount: input.gstAmount,
        totalAmount,
        paidAmount,
        paymentStatus,
        paymentMode: input.paymentMode,
        createdById: accountant.id,
      },
    });

    if (input.type === "SUPPLIER_PURCHASE" && input.vendorName) {
      await prisma.ledgerEntry.create({
        data: {
          entryDate: input.expenseDate,
          partyType: "SUPPLIER",
          partyName: input.vendorName,
          entryType: "CREDIT",
          transactionKind: "PURCHASE_BILL",
          amount: totalAmount,
          paymentMode: "CREDIT",
          reference: input.billNumber || input.expenseNumber,
          notes: input.title,
          expenseId: exp.id,
        },
      });
      if (paidAmount > 0) {
        await prisma.ledgerEntry.create({
          data: {
            entryDate: input.expenseDate,
            partyType: "SUPPLIER",
            partyName: input.vendorName,
            entryType: "DEBIT",
            transactionKind: "SUPPLIER_PAYMENT",
            amount: paidAmount,
            paymentMode: input.paymentMode === "CREDIT" ? "BANK_TRANSFER" : input.paymentMode,
            reference: input.billNumber || input.expenseNumber,
            notes: `Paid against ${input.billNumber || input.expenseNumber}`,
            expenseId: exp.id,
          },
        });
      }
    }

    return exp;
  }

  // Today's shop expense
  await createSeedExpense({
    expenseNumber: "EXP-2026-081",
    expenseDate: daysAgo(0, 11, 15),
    type: "SHOP_EXPENSE",
    category: "Tea & Misc",
    title: "Customer Refreshments, Tea & Bay Cleaning Consumables",
    vendorName: "Edappally Local Store",
    amount: 480,
    gstAmount: 0,
    paymentMode: "CASH",
  });

  // This month's operating expenses & supplier purchase bills
  await createSeedExpense({
    expenseNumber: "EXP-2026-080",
    expenseDate: daysAgo(2, 10, 0),
    type: "SHOP_EXPENSE",
    category: "Rent",
    title: "Showroom & Fitment Bay Monthly Rent",
    vendorName: "NH-66 Commercial Complex",
    billNumber: "RENT-DEC-2026",
    amount: 28000,
    gstAmount: 0,
    paymentMode: "BANK_TRANSFER",
  });

  await createSeedExpense({
    expenseNumber: "EXP-2026-079",
    expenseDate: daysAgo(4, 15, 30),
    type: "SHOP_EXPENSE",
    category: "Electricity",
    title: "KSEB Commercial Electricity Bill (3-Phase Bay)",
    vendorName: "KSEB Edappally",
    billNumber: "KSEB-994021",
    amount: 4650,
    gstAmount: 0,
    paymentMode: "UPI",
  });

  await createSeedExpense({
    expenseNumber: "EXP-2026-078",
    expenseDate: daysAgo(5, 18, 0),
    type: "SHOP_EXPENSE",
    category: "Tool Purchase",
    title: "Bosch Cordless Trim Panel Driver & Heat Gun Kit",
    vendorName: "Cochin Industrial Tools",
    billNumber: "CIT-4412",
    amount: 5500,
    gstAmount: 990,
    paymentMode: "UPI",
  });

  // Supplier Stock Purchase Bills (with Payables due!)
  await createSeedExpense({
    expenseNumber: "EXP-2026-077",
    expenseDate: daysAgo(3, 13, 0),
    type: "SUPPLIER_PURCHASE",
    category: "Stock Purchase",
    title: "Sony Head Units & JBL Speaker Restock Lot #44",
    vendorName: "Kochi Auto Sound Distributors",
    billNumber: "KASD/26-27/884",
    amount: 32000,
    gstAmount: 8960,
    paidAmountOverride: 25000, // Partial -> Payable balance ₹15,960
    paymentMode: "BANK_TRANSFER",
  });

  await createSeedExpense({
    expenseNumber: "EXP-2026-076",
    expenseDate: daysAgo(6, 16, 10),
    type: "SUPPLIER_PURCHASE",
    category: "Stock Purchase",
    title: "IPH Projector Fog Lamps & Osram LED Consignment",
    vendorName: "AutoLux Electricals Pvt Ltd",
    billNumber: "ALX/INV/1209",
    amount: 18500,
    gstAmount: 3330,
    paidAmountOverride: 0, // Unpaid -> Payable balance ₹21,830
    paymentMode: "CREDIT",
  });

  // Historical monthly expenses for chart continuity
  const pastExpenses = [
    { m: 1, num: "EXP-2026-065", title: "Showroom Rent & Salaries", cat: "Staff Salary", amt: 42000 },
    { m: 2, num: "EXP-2026-052", title: "Inventory Restock & Rent", cat: "Stock Purchase", amt: 48500 },
    { m: 3, num: "EXP-2026-039", title: "Showroom Rent & Audio Stock", cat: "Stock Purchase", amt: 39000 },
    { m: 4, num: "EXP-2026-024", title: "Detailing & Mat Stock Lot", cat: "Stock Purchase", amt: 44000 },
    { m: 5, num: "EXP-2026-011", title: "Opening Monthly Operations", cat: "Rent", amt: 34000 },
  ];

  for (const pe of pastExpenses) {
    await createSeedExpense({
      expenseNumber: pe.num,
      expenseDate: monthsAgo(pe.m, 10),
      type: pe.cat === "Stock Purchase" ? "SUPPLIER_PURCHASE" : "SHOP_EXPENSE",
      category: pe.cat,
      title: pe.title,
      vendorName: pe.cat === "Stock Purchase" ? "Cochin Auto Trim Works" : "Monthly Operations",
      amount: pe.amt,
      gstAmount: 0,
      paymentMode: "BANK_TRANSFER",
    });
  }

  // 6. Seed Audit Logs
  await prisma.auditLog.createMany({
    data: [
      {
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "WORK_CREATED",
        entityType: "WorkJob",
        entityId: job1.id,
        details: `Created job ${job1.jobNumber} for ${job1.vehicleNumber} (${job1.carMakeModel})`,
        createdAt: hoursFromNow(-4),
      },
      {
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "WORK_COMPLETED",
        entityType: "WorkJob",
        entityId: job5Ready.id,
        details: `Marked ${job5Ready.jobNumber} (${job5Ready.vehicleNumber}) as COMPLETED`,
        createdAt: hoursFromNow(-1.5),
      },
      {
        userId: accountant.id,
        userName: accountant.name,
        userRole: accountant.role,
        action: "INVOICE_CREATED",
        entityType: "Invoice",
        details: "Generated GST Invoice CZ-2026-0141 for JOB-2026-098 (UPI Paid)",
        createdAt: hoursFromNow(-2),
      },
      {
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "PRODUCT_STOCK_ALERT",
        entityType: "Product",
        details: "4 SKUs are currently at or below low-stock threshold",
        createdAt: hoursFromNow(-1),
      },
    ],
  });

  console.log("Seed completed successfully!");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

