/**
 * Demo data for local development and demos. Wipes existing data first.
 *
 * Demo logins (all use the same development password below):
 *   admin@serviceward.test     – Administrator
 *   nimal@serviceward.test     – Engineer, assigned to City General Hospital
 *   kavindi@serviceward.test   – Engineer, assigned to both hospitals
 *   dr.perera@serviceward.test – Doctor at City General Hospital (view only)
 *   nurse.silva@serviceward.test – Nurse at Lakeside Teaching Hospital (view only)
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import type { DeviceStatus, MaintenanceType } from "../src/generated/prisma/enums";

export const DEV_PASSWORD = "ServiceWard#Dev2026";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
const daysAgo = (n: number) => new Date(todayUtc - n * DAY);

async function main() {
  // Clear in dependency order.
  await db.auditLog.deleteMany();
  await db.maintenanceRecord.deleteMany();
  await db.device.deleteMany();
  await db.deviceType.deleteMany();
  await db.department.deleteMany();
  await db.engineerAssignment.deleteMany();
  await db.user.deleteMany();
  await db.hospital.deleteMany();

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 10);

  const city = await db.hospital.create({
    data: { name: "City General Hospital", address: "12 Hospital Road, Colombo 08", phone: "011 269 1111" },
  });
  const lakeside = await db.hospital.create({
    data: { name: "Lakeside Teaching Hospital", address: "45 Lake Drive, Kandy", phone: "081 222 3337" },
  });

  const dept = async (hospitalId: string, name: string, location: string) =>
    db.department.create({ data: { hospitalId, name, location } });

  const cityRadiology = await dept(city.id, "Radiology", "Ground floor, Wing A");
  const cityIcu = await dept(city.id, "Intensive Care Unit", "Level 3");
  const cityTheatre = await dept(city.id, "Operating Theatres", "Level 2");
  const lakeRadiology = await dept(lakeside.id, "Radiology", "Block B");
  const lakeIcu = await dept(lakeside.id, "Intensive Care Unit", "Block C, Level 1");
  const lakeCardio = await dept(lakeside.id, "Cardiology", "Block C, Level 2");

  const type = async (name: string, category: string, riskLevel: "HIGH" | "MEDIUM" | "LOW", defaultIntervalDays: number) =>
    db.deviceType.create({ data: { name, category, riskLevel, defaultIntervalDays } });

  const mri = await type("MRI Scanner", "Imaging", "MEDIUM", 180);
  const ct = await type("CT Scanner", "Imaging", "MEDIUM", 180);
  const xray = await type("X-ray Machine", "Imaging", "MEDIUM", 365);
  const vent = await type("Ventilator", "Life support", "HIGH", 90);
  const monitor = await type("Patient Monitor", "Monitoring", "MEDIUM", 180);
  const pump = await type("Infusion Pump", "Therapy", "HIGH", 180);
  const anaes = await type("Anaesthesia Machine", "Life support", "HIGH", 90);
  const defib = await type("Defibrillator", "Life support", "HIGH", 180);
  const ecg = await type("ECG Machine", "Diagnostics", "LOW", 365);
  const lights = await type("Surgical Light", "Theatre equipment", "LOW", 365);

  const admin = await db.user.create({
    data: { name: "Ayesha Fernando", email: "admin@serviceward.test", passwordHash, role: "ADMIN", jobTitle: "Head of Clinical Engineering" },
  });
  const nimal = await db.user.create({
    data: {
      name: "Nimal Jayasinghe",
      email: "nimal@serviceward.test",
      passwordHash,
      role: "ENGINEER",
      jobTitle: "Biomedical Engineer",
      assignments: { create: [{ hospitalId: city.id }] },
    },
  });
  const kavindi = await db.user.create({
    data: {
      name: "Kavindi Rathnayake",
      email: "kavindi@serviceward.test",
      passwordHash,
      role: "ENGINEER",
      jobTitle: "Senior Biomedical Engineer",
      assignments: { create: [{ hospitalId: city.id }, { hospitalId: lakeside.id }] },
    },
  });
  await db.user.create({
    data: { name: "Dr. Sunil Perera", email: "dr.perera@serviceward.test", passwordHash, role: "STAFF", jobTitle: "Consultant Radiologist", hospitalId: city.id },
  });
  await db.user.create({
    data: { name: "Dilini Silva", email: "nurse.silva@serviceward.test", passwordHash, role: "STAFF", jobTitle: "Nursing Officer, ICU", hospitalId: lakeside.id },
  });

  type DeviceSeed = {
    tag: string;
    dept: { id: string };
    type: { id: string; defaultIntervalDays: number };
    manufacturer: string;
    model: string;
    serial: string;
    installedYearsAgo: number;
    /** days since last scheduled service; null = never serviced */
    lastServiceDaysAgo: number | null;
    status?: DeviceStatus;
    engineer: { id: string };
  };

  const devices: DeviceSeed[] = [
    { tag: "CGH-RAD-001", dept: cityRadiology, type: mri, manufacturer: "Siemens Healthineers", model: "MAGNETOM Altea 1.5T", serial: "MA15-20419", installedYearsAgo: 4, lastServiceDaysAgo: 40, engineer: nimal },
    { tag: "CGH-RAD-002", dept: cityRadiology, type: ct, manufacturer: "GE HealthCare", model: "Revolution EVO", serial: "REV-88213", installedYearsAgo: 6, lastServiceDaysAgo: 165, engineer: nimal },
    { tag: "CGH-RAD-003", dept: cityRadiology, type: xray, manufacturer: "Philips", model: "DigitalDiagnost C90", serial: "DDC90-1182", installedYearsAgo: 3, lastServiceDaysAgo: 395, engineer: kavindi },
    { tag: "CGH-ICU-001", dept: cityIcu, type: vent, manufacturer: "Dräger", model: "Evita V600", serial: "EV600-3301", installedYearsAgo: 2, lastServiceDaysAgo: 30, engineer: nimal },
    { tag: "CGH-ICU-002", dept: cityIcu, type: vent, manufacturer: "Dräger", model: "Evita V600", serial: "EV600-3302", installedYearsAgo: 2, lastServiceDaysAgo: 104, engineer: nimal },
    { tag: "CGH-ICU-003", dept: cityIcu, type: monitor, manufacturer: "Philips", model: "IntelliVue MX750", serial: "MX750-0441", installedYearsAgo: 5, lastServiceDaysAgo: 60, engineer: kavindi },
    { tag: "CGH-ICU-004", dept: cityIcu, type: pump, manufacturer: "B. Braun", model: "Infusomat Space", serial: "IS-77120", installedYearsAgo: 4, lastServiceDaysAgo: 172, status: "FAULTY", engineer: nimal },
    { tag: "CGH-OT-001", dept: cityTheatre, type: anaes, manufacturer: "GE HealthCare", model: "Carestation 750", serial: "CS750-5521", installedYearsAgo: 3, lastServiceDaysAgo: 20, engineer: kavindi },
    { tag: "CGH-OT-002", dept: cityTheatre, type: defib, manufacturer: "ZOLL", model: "R Series", serial: "ZR-99031", installedYearsAgo: 7, lastServiceDaysAgo: 150, engineer: nimal },
    { tag: "CGH-OT-003", dept: cityTheatre, type: lights, manufacturer: "Stryker", model: "Visum LED II", serial: "VL2-2048", installedYearsAgo: 8, lastServiceDaysAgo: 200, engineer: nimal },
    { tag: "CGH-OT-004", dept: cityTheatre, type: anaes, manufacturer: "Mindray", model: "WATO EX-65", serial: "WEX65-0012", installedYearsAgo: 11, lastServiceDaysAgo: 400, status: "OUT_OF_SERVICE", engineer: kavindi },
    { tag: "LTH-RAD-001", dept: lakeRadiology, type: ct, manufacturer: "Canon Medical", model: "Aquilion Prime SP", serial: "APSP-3390", installedYearsAgo: 5, lastServiceDaysAgo: 210, engineer: kavindi },
    { tag: "LTH-RAD-002", dept: lakeRadiology, type: mri, manufacturer: "Philips", model: "Ingenia 3.0T", serial: "ING30-7712", installedYearsAgo: 2, lastServiceDaysAgo: 90, engineer: kavindi },
    { tag: "LTH-RAD-003", dept: lakeRadiology, type: xray, manufacturer: "Siemens Healthineers", model: "Multix Impact", serial: "MXI-4410", installedYearsAgo: 1, lastServiceDaysAgo: null, engineer: kavindi },
    { tag: "LTH-ICU-001", dept: lakeIcu, type: vent, manufacturer: "Hamilton Medical", model: "HAMILTON-C6", serial: "HC6-1209", installedYearsAgo: 3, lastServiceDaysAgo: 75, engineer: kavindi },
    { tag: "LTH-ICU-002", dept: lakeIcu, type: monitor, manufacturer: "Mindray", model: "BeneVision N17", serial: "BVN17-6605", installedYearsAgo: 4, lastServiceDaysAgo: 100, engineer: kavindi },
    { tag: "LTH-ICU-003", dept: lakeIcu, type: pump, manufacturer: "Fresenius Kabi", model: "Agilia VP", serial: "AVP-21934", installedYearsAgo: 6, lastServiceDaysAgo: 186, engineer: kavindi },
    { tag: "LTH-CAR-001", dept: lakeCardio, type: ecg, manufacturer: "GE HealthCare", model: "MAC 2000", serial: "MAC2K-1188", installedYearsAgo: 5, lastServiceDaysAgo: 120, engineer: kavindi },
    { tag: "LTH-CAR-002", dept: lakeCardio, type: defib, manufacturer: "Philips", model: "HeartStart Intrepid", serial: "HSI-50217", installedYearsAgo: 2, lastServiceDaysAgo: 175, engineer: kavindi },
    { tag: "LTH-CAR-003", dept: lakeCardio, type: monitor, manufacturer: "Philips", model: "IntelliVue MX450", serial: "MX450-9921", installedYearsAgo: 9, lastServiceDaysAgo: 330, status: "UNDER_MAINTENANCE", engineer: kavindi },
  ];

  for (const d of devices) {
    const interval = d.type.defaultIntervalDays;
    const records: { type: MaintenanceType; performedAt: Date; findings: string; outcome: "PASSED" | "PASSED_WITH_NOTES" | "FAILED"; statusAfter: DeviceStatus }[] = [];

    if (d.lastServiceDaysAgo !== null) {
      // The service before the latest one, then the latest one.
      records.push({
        type: "PREVENTIVE",
        performedAt: daysAgo(d.lastServiceDaysAgo + interval),
        findings: "Routine preventive maintenance per manufacturer checklist. All checks within limits.",
        outcome: "PASSED",
        statusAfter: "OPERATIONAL",
      });
      records.push({
        type: "PREVENTIVE",
        performedAt: daysAgo(d.lastServiceDaysAgo),
        findings: "Routine preventive maintenance completed. Filters cleaned, firmware checked, functional tests passed.",
        outcome: "PASSED",
        statusAfter: "OPERATIONAL",
      });
    }
    if (d.status === "FAULTY") {
      records.push({
        type: "CORRECTIVE",
        performedAt: daysAgo(3),
        findings: "Occlusion alarm triggering without cause. Pressure sensor suspected; replacement part ordered.",
        outcome: "FAILED",
        statusAfter: "FAULTY",
      });
    }

    const lastPreventive = records.filter((r) => r.type === "PREVENTIVE").at(-1)?.performedAt ?? null;

    const device = await db.device.create({
      data: {
        assetTag: d.tag,
        departmentId: d.dept.id,
        deviceTypeId: d.type.id,
        manufacturer: d.manufacturer,
        model: d.model,
        serialNumber: d.serial,
        installDate: daysAgo(d.installedYearsAgo * 365 + 30),
        warrantyExpiry: daysAgo(d.installedYearsAgo * 365 + 30 - 3 * 365),
        serviceIntervalDays: interval,
        status: d.status ?? "OPERATIONAL",
        lastServicedAt: lastPreventive,
        nextDueAt: lastPreventive ? new Date(lastPreventive.getTime() + interval * DAY) : null,
        maintenanceRecords: {
          create: records.map((r) => ({ ...r, engineerId: d.engineer.id })),
        },
      },
    });

    await db.auditLog.create({
      data: {
        userId: admin.id,
        action: "device.create",
        entityType: "Device",
        entityId: device.id,
        summary: `Added machine ${d.tag} (demo data)`,
      },
    });
  }

  console.log(`Seeded 2 hospitals, 6 departments, ${devices.length} machines and 5 users.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
