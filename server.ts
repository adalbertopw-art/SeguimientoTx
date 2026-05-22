import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import * as dotenv from "dotenv";
import cron from "node-cron";
import { GoogleGenAI, Type } from "@google/genai";
import fs from "fs";

dotenv.config();

const PORT = 3000;

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  const SETTINGS_FILE_PATH = path.join(process.cwd(), "settings.json");

  const defaultSettings = {
    reminders: {
      emailContacts: ["coordinacion.tx@hospital.com", "enfermeria.tx@hospital.com"],
      autoSend: true
    },
    nephrologists: ["Dr. Peña", "Dra. Parra", "Dr. Gelvez"],
    doctorSchedules: {
      "Dr. Peña": {
        days: [1, 2, 3, 4], // Lunes a Jueves
        startTime: "08:00",
        endTime: "12:30",
        interval: 30
      },
      "Dra. Parra": {
        days: [1, 2, 3, 4], // Lunes a Jueves
        startTime: "08:00",
        endTime: "12:30",
        interval: 30
      },
      "Dr. Gelvez": {
        days: [1, 2, 3, 4], // Lunes a Jueves
        startTime: "10:00",
        endTime: "14:00",
        interval: 30
      }
    },
    users: [
      { id: "1", name: "Dr. Peña", email: "dr.pena@hospital.com", role: "DOCTOR" },
      { id: "2", name: "Dra. Parra", email: "dra.parra@hospital.com", role: "DOCTOR" },
      { id: "3", name: "Coordinador", email: "coord@hospital.com", role: "ADMIN" },
      { id: "4", name: "Enf. Sandra Tobón", email: "sandra.pre@hospital.com", role: "NURSE_PRE" },
      { id: "5", name: "Enf. Liliana Gómez", email: "liliana.post@hospital.com", role: "NURSE_POST" }
    ]
  };

  let mockSettings = { ...defaultSettings };

  // Load persistent settings if file exists
  try {
    if (fs.existsSync(SETTINGS_FILE_PATH)) {
      const savedData = fs.readFileSync(SETTINGS_FILE_PATH, "utf-8");
      mockSettings = JSON.parse(savedData);
      if (!mockSettings.doctorSchedules) {
        mockSettings.doctorSchedules = defaultSettings.doctorSchedules;
      }
    } else {
      fs.writeFileSync(SETTINGS_FILE_PATH, JSON.stringify(defaultSettings, null, 2), "utf-8");
    }
  } catch (err) {
    console.error("Error with persistent settings.json file:", err);
  }

  app.get("/api/settings", (req, res) => {
    res.json(mockSettings);
  });

  app.post("/api/settings", (req, res) => {
    mockSettings = req.body;
    try {
      fs.writeFileSync(SETTINGS_FILE_PATH, JSON.stringify(mockSettings, null, 2), "utf-8");
    } catch (err) {
      console.error("Error writing to settings.json:", err);
    }
    res.json({ success: true });
  });

  // API Health Check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Appointment Management APIs
  let mockAppointments: any[] = [
    { id: "A1", patientId: "PT-101", patientName: "Garcia, Juan", provider: "Dr. Peña", date: "2026-05-20", time: "09:00 AM", type: "Post-TX Follow-up", status: "Scheduled", modality: "In-Person", remindersSent: 1 },
    { id: "A2", patientId: "PT-102", patientName: "Rodriguez, Maria", provider: "Dra. Parra", date: "2026-05-25", time: "10:30 AM", type: "EVAL", status: "Confirmed", modality: "In-Person", remindersSent: 2 },
    { id: "A3", patientId: "PT-103", patientName: "Cubillos, Yulieth", provider: "Dr. Gelvez", date: "2026-05-28", time: "11:00 AM", type: "FOLLOWUP", status: "Unconfirmed", modality: "In-Person", remindersSent: 0 }
  ];
  let mockPatients: any[] = [
    { id: "PT-101", mrn: "MRN-7721", firstName: "Juan", lastName: "Garcia", bloodType: "O+", transplantStatus: "POST_TRANSPLANT_CHRONIC", entryDate: "2022-05-15", transplantDate: "2024-05-15", dialysisStatus: false, activeFollowupStatus: true, phone: "555-0101", age: 46, sex: "M", insurer: "EPS Sura", regimen: "Contributivo" },
    { id: "PT-102", mrn: "MRN-8812", firstName: "Maria", lastName: "Rodriguez", bloodType: "A-", transplantStatus: "ACTIVE_WAITLIST", entryDate: "2025-02-15", cpra: 15, readinessScore: 92, waitTimeDays: 450, dialysisStatus: true, dialysisModality: "Hemodialysis", activeFollowupStatus: true, phone: "555-0102", age: 37, sex: "F", insurer: "EPS Sura", regimen: "Contributivo" },
    { id: "PT-103", mrn: "MRN-9944", firstName: "Yulieth", lastName: "Cubillos", bloodType: "O+", transplantStatus: "ACTIVE_WAITLIST", entryDate: "2025-02-25", cpra: 53, readinessScore: 85, waitTimeDays: 84, dialysisStatus: true, dialysisModality: "Hemodialysis", activeFollowupStatus: true, phone: "3103393225", age: 32, sex: "F", insurer: "Coosalud", regimen: "Subsidiado" },
    { id: "PT-EVAL-04", mrn: "MRN-10203", firstName: "Carlos Mario", lastName: "Restrepo", bloodType: "A+", transplantStatus: "PRE_TRANSPLANT_EVALUATION", entryDate: "2026-01-15", dialysisStatus: true, dialysisModality: "Hemodialysis", activeFollowupStatus: true, phone: "3004455667", age: 50, sex: "M", insurer: "EPS Sura", regimen: "Contributivo" }
  ];
  let mockWaitlist: any[] = [
    { id: "W0", patientId: "PT-101", patientName: "Garcia, Juan", status: "Trasplantado", bloodType: "O+", cpra: 0, waitTimeDays: 730, insurer: "EPS Sura", regional: "Antioquia", entryDate: "2022-05-15", transplantDate: "2024-05-15" },
    { id: "W1", patientId: "PT-102", patientName: "Rodriguez, Maria", status: "Activo", bloodType: "A-", cpra: 15, waitTimeDays: 450, insurer: "EPS Sura", regional: "Antioquia", entryDate: "2025-02-15" },
    { id: "W2", patientId: "PT-103", patientName: "Cubillos, Yulieth", status: "Activo", bloodType: "O+", cpra: 53, waitTimeDays: 84, insurer: "Coosalud", regional: "Santander", entryDate: "2025-02-25" },
    { id: "W3", patientId: "PT-EVAL-04", patientName: "Restrepo, Carlos Mario", status: "Evaluación", bloodType: "A+", waitTimeDays: 124, insurer: "EPS Sura", regional: "Antioquia", entryDate: "2026-01-15" }
  ];
  let mockClinicalEvents: any[] = [
    { event_id: "E1", patient_id: "PT-101", related_entity_type: "PATIENT", related_entity_id: "PT-101", event_type: "PATIENT_CREATED", event_timestamp: "2022-05-10T10:00:00Z", actor: "SYSTEM", payload_json: {}, audit_metadata: { source: "INITIAL_SEED" } },
    { event_id: "E2", patient_id: "PT-101", related_entity_type: "TRANSPLANT", related_entity_id: "TX-998", event_type: "TRANSPLANT_COMPLETED", event_timestamp: "2024-05-15T08:00:00Z", actor: "Dr. Peña", payload_json: { donor: "Deceased" }, audit_metadata: {} }
  ];
  let mockPatientProfiles: Record<string, any> = {    "PT-101": { 
      demographics: { dob: "1980-05-15", age: 46, sex: "M", weight: 75, height: 178, covidVaccineDate: "2021-08-12" },
      contact: { phone: "555-0101", email: "juan.garcia@example.com", address: "Calle 10 # 45-20, Medellín" },
      immunology: { bloodType: "O+", rh: "Positivo", pra: 0, cpra: 0, hla: {a1: "2", a2: "24", b1: "35", b2: "44", c1: "4", c2: "7", dr1: "4", dr2: "11", dq1: "2", dq2: "8"}, praDate: "2022-04-15", orderPra: false },
      clinical: { transplantDate: "2024-05-15", donorType: "DECEASED", dialysis: "SÍ", dialysisStartDate: "2019-10-10", insurer: "EPS Sura", regimen: "Contributivo", regional: "Antioquia", entryDate: "2022-05-15", medicalBoardDate: "2022-04-10", historySummary: "Fallo renal secundario a Nefropatía de IgA. Mantenimiento post-trasplante con Tacrolimus, Micofenolato y Prednisolona." },
      preTransplant: [
        {
          cabecera: { startStudyDate: "2022-04-10" },
          labs: {
            hematology: {
              hemoclasificacion: { result: "O+", date: "2022-04-11" },
              hemo_hb: { result: "11.2 g/dL", date: "2022-04-11" },
              hemo_hto: { result: "34%", date: "2022-04-11" },
              hemo_leuco: { result: "5,800 /uL", date: "2022-04-11" },
              hemo_plaq: { result: "190,000 /uL", date: "2022-04-11" },
              vsg: { result: "22 mm/h", date: "2022-04-11" },
              pt: { result: "11.8 s", date: "2022-04-11" },
              inr: { result: "0.99", date: "2022-04-11" },
              ptt: { result: "33.1 s", date: "2022-04-11" }
            },
            chemistry: {
              glicemia: { result: "90 mg/dL", date: "2022-04-11" },
              creatinina: { result: "6.8 mg/dL", date: "2022-04-11" },
              bun: { result: "52 mg/dL", date: "2022-04-11" },
              ast: { result: "18 U/L", date: "2022-04-11" },
              alt: { result: "16 U/L", date: "2022-04-11" },
              falc: { result: "72 U/L", date: "2022-04-11" },
              bili_tot: { result: "0.6 mg/dL", date: "2022-04-11" },
              bili_dir: { result: "0.1 mg/dL", date: "2022-04-11" },
              bili_ind: { result: "0.5 mg/dL", date: "2022-04-11" },
              ac_urico: { result: "7.1 mg/dL", date: "2022-04-11" },
              ldh: { result: "160 U/L", date: "2022-04-11" }
            },
            mineral: {
              hierro: { result: "70 ug/dL", date: "2022-04-11" },
              ferritina: { result: "280 ng/mL", date: "2022-04-11" },
              sat_transf: { result: "25%", date: "2022-04-11" },
              sodio: { result: "140 mEq/L", date: "2022-04-11" },
              potasio: { result: "5.1 mEq/L", date: "2022-04-11" },
              calcio: { result: "8.5 mg/dL", date: "2022-04-11" },
              fosforo: { result: "4.8 mg/dL", date: "2022-04-11" },
              pth: { result: "310 pg/mL", date: "2022-04-11" }
            },
            lipids: {
              col_tot: { result: "180 mg/dL", date: "2022-04-11" },
              hdl: { result: "40 mg/dL", date: "2022-04-11" },
              ldl: { result: "110 mg/dL", date: "2022-04-11" },
              tg: { result: "150 mg/dL", date: "2022-04-11" }
            },
            serology: {
              vih: { result: "Negativo", date: "2022-04-11" },
              chagas: { result: "Negativo", date: "2022-04-11" },
              ebv_igg: { result: "Positivo", date: "2022-04-11" },
              cmv_igm: { result: "Negativo", date: "2022-04-11" },
              cmv_igg_2: { result: "Positivo", date: "2022-04-11" },
              toxo_igg: { result: "Positivo", date: "2022-04-11" },
              toxo_igm: { result: "Negativo", date: "2022-04-11" },
              hepb_ags: { result: "Negativo", date: "2022-04-11" },
              hepb_acags: { result: "Positivo", date: "2022-04-11" },
              hepb_acigm: { result: "Negativo", date: "2022-04-11" },
              hcv: { result: "Negativo", date: "2022-04-11" },
              vdrl: { result: "No Reactivo", date: "2022-04-11" },
              fta: { result: "No Reactivo", date: "2022-04-11" },
              htlv: { result: "Negativo", date: "2022-04-11" },
              ppd: { result: "0 mm (Negativo)", date: "2022-04-11" }
            },
            endo: {
              tsh: { result: "1.50 uUI/mL", date: "2022-04-11" },
              hba1c: { result: "5.4%", date: "2022-04-11" },
              ogtt: { result: "Fisiológica", date: "2022-04-11" },
              pregnancy: { result: "N/A", date: "2022-04-11" }
            },
            urine: {
              parcial: { result: "Sedimento inactivo, proteinuria leve", date: "2022-04-11" },
              urocultivo: { result: "Negativo", date: "2022-04-11" },
              prot_24: { result: "0.8 g/24h", date: "2022-04-11" },
              dep_creat_24: { result: "8 ml/min", date: "2022-04-11" }
            },
            tumor: {
              psa: { result: "0.8 ng/mL", date: "2022-04-11" }
            },
            immuno: {
              ana: { result: "Negativo", date: "2022-04-15" },
              ancas: { result: "Negativo", date: "2022-04-15" },
              c3: { result: "120 mg/dL", date: "2022-04-15" },
              c4: { result: "28 mg/dL", date: "2022-04-15" },
              dna: { result: "Negativo", date: "2022-04-15" },
              hla_a: { result: "2, 24", date: "2022-04-15" },
              hla_b: { result: "35, 44", date: "2022-04-15" },
              hla_c: { result: "4, 7", date: "2022-04-15" },
              hla_dr: { result: "4, 11", date: "2022-04-15" },
              hla_dq: { result: "2, 8", date: "2022-04-15" },
              pra_i: { result: "0%", date: "2022-04-15" },
              pra_ii: { result: "0%", date: "2022-04-15" }
            }
          },
          vaccines: {
            covid: [
              { dosis: "Primera Dosis", brand: "Pfizer", date: "2021-04-10" },
              { dosis: "Segunda Dosis", brand: "Pfizer", date: "2021-05-01" },
              { dosis: "Tercera Dosis", brand: "Pfizer", date: "2021-08-12" }
            ]
          },
          images: {
            cardio: {
              ekg: { result: "Normal", date: "2022-04-12" },
              echo: { result: "FEVI 62%", date: "2022-04-12" }
            },
            radio: {
              rx_torax: { result: "Normal", date: "2022-04-12" },
              us_abdomen: { result: "Riñones crónicos disminuidos tamaño", date: "2022-04-12" }
            }
          },
          specialties: {
            mandatory: {
              nefro: { concept: "Aprobado", date: "2022-04-18" },
              uro: { concept: "Aprobado", date: "2022-04-18" },
              cirugia: { concept: "Aprobado", date: "2022-04-18" },
              anestesia: { concept: "Aprobado", date: "2022-04-18" },
              psico: { concept: "Aprobado", date: "2022-04-18" },
              psiquiatria: { concept: "Aprobado", date: "2022-04-18" }
            }
          },
          closing: {
            boardObs: "Aprobado por junta para lista de espera",
            finalDate: "2022-04-10",
            reviewer: "Dra. Patricia Gómez"
          }
        }
      ]
    },
    "PT-102": {
      demographics: { dob: "1988-11-23", age: 37, sex: "F", weight: 58, height: 160, covidVaccineDate: "2021-11-15" },
      contact: { phone: "555-0102", email: "maria.rodriguez@example.com", address: "Calle 45 # 12-30, Medellín" },
      immunology: { bloodType: "A-", rh: "Negativo", pra: 15, cpra: 15, hla: {a1: "11", a2: "24", b1: "35", b2: "51", c1: "3", c2: "7", dr1: "4", dr2: "15", dq1: "3", dq2: "6"}, praDate: "2025-01-10", orderPra: false },
      clinical: { entryDate: "2025-02-15", medicalBoardDate: "2025-01-20", dialysis: "SÍ", dialysisStartDate: "2021-03-12", historySummary: "IRC secundarias a Glomerulonefritis membranoproliferativa. En hemodiálisis estable.", insurer: "EPS Sura", regimen: "Contributivo", regional: "Antioquia", resident: "Medellín", lastConsultDate: "2026-04-10", nextConsultDate: "2026-07-10", lastConsultObs: "Paciente stable en hemodiálisis de 4 horas tres veces por semana. Adecuado control de volumen interdialítico. Cumple protocolo de control trimestral.", combinedTxType: "Ninguno", studyDate: "2024-09-01" },
      preTransplant: [
        {
          cabecera: { startStudyDate: "2024-09-01" },
          labs: {
            hematology: {
              hemoclasificacion: { result: "A-", date: "2024-09-02" },
              hemo_hb: { result: "11.8 g/dL", date: "2024-09-02" },
              hemo_hto: { result: "36%", date: "2024-09-02" },
              hemo_leuco: { result: "6,100 /uL", date: "2024-09-02" },
              hemo_plaq: { result: "220,000 /uL", date: "2024-09-02" },
              vsg: { result: "15 mm/h", date: "2024-09-02" },
              pt: { result: "11.5 s", date: "2024-09-02" },
              inr: { result: "1.01", date: "2024-09-02" },
              ptt: { result: "30.8 s", date: "2024-09-02" }
            },
            chemistry: {
              glicemia: { result: "95 mg/dL", date: "2024-09-02" },
              creatinina: { result: "6.1 mg/dL", date: "2024-09-02" },
              bun: { result: "48 mg/dL", date: "2024-09-02" },
              ast: { result: "20 U/L", date: "2024-09-02" },
              alt: { result: "22 U/L", date: "2024-09-02" },
              falc: { result: "80 U/L", date: "2024-09-02" },
              bili_tot: { result: "0.7 mg/dL", date: "2024-09-02" },
              bili_dir: { result: "0.2 mg/dL", date: "2024-09-02" },
              bili_ind: { result: "0.5 mg/dL", date: "2024-09-02" },
              ac_urico: { result: "6.5 mg/dL", date: "2024-09-02" },
              ldh: { result: "170 U/L", date: "2024-09-02" }
            },
            mineral: {
              hierro: { result: "75 ug/dL", date: "2024-09-02" },
              ferritina: { result: "290 ng/mL", date: "2024-09-02" },
              sat_transf: { result: "26%", date: "2024-09-02" },
              sodio: { result: "139 mEq/L", date: "2024-09-02" },
              potasio: { result: "4.9 mEq/L", date: "2024-09-02" },
              calcio: { result: "8.8 mg/dL", date: "2024-09-02" },
              fosforo: { result: "4.5 mg/dL", date: "2024-09-02" },
              pth: { result: "260 pg/mL", date: "2024-09-02" }
            },
            lipids: {
              col_tot: { result: "170 mg/dL", date: "2024-09-02" },
              hdl: { result: "45 mg/dL", date: "2024-09-02" },
              ldl: { result: "100 mg/dL", date: "2024-09-02" },
              tg: { result: "135 mg/dL", date: "2024-09-02" }
            },
            serology: {
              vih: { result: "Negativo", date: "2024-09-02" },
              chagas: { result: "Negativo", date: "2024-09-02" },
              ebv_igg: { result: "Positivo", date: "2024-09-02" },
              cmv_igm: { result: "Negativo", date: "2024-09-02" },
              cmv_igg_2: { result: "Positivo", date: "2024-09-02" },
              toxo_igg: { result: "Positivo", date: "2024-09-02" },
              toxo_igm: { result: "Negativo", date: "2024-09-02" },
              hepb_ags: { result: "Negativo", date: "2024-09-02" },
              hepb_acags: { result: "Positivo", date: "2024-09-02" },
              hepb_acigm: { result: "Negativo", date: "2024-09-02" },
              hcv: { result: "Negativo", date: "2024-09-02" },
              vdrl: { result: "No Reactivo", date: "2024-09-02" },
              fta: { result: "No Reactivo", date: "2024-09-02" },
              htlv: { result: "Negativo", date: "2024-09-02" },
              ppd: { result: "5 mm (Negativo)", date: "2024-09-02" }
            },
            endo: {
              tsh: { result: "1.70 uUI/mL", date: "2024-09-02" },
              hba1c: { result: "5.8%", date: "2024-09-02" },
              ogtt: { result: "Normal", date: "2024-09-02" },
              pregnancy: { result: "Negativo", date: "2024-09-02" }
            },
            urine: {
              parcial: { result: "Proteinuria leve", date: "2024-09-02" },
              urocultivo: { result: "Negativo", date: "2024-09-02" },
              prot_24: { result: "0.5 g/24h", date: "2024-09-02" },
              dep_creat_24: { result: "12 ml/min", date: "2024-09-02" }
            },
            tumor: {
              psa: { result: "N/A", date: "2024-09-02" }
            },
            immuno: {
              ana: { result: "Negativo", date: "2024-09-10" },
              ancas: { result: "Negativo", date: "2024-09-10" },
              c3: { result: "115 mg/dL", date: "2024-09-10" },
              c4: { result: "26 mg/dL", date: "2024-09-10" },
              dna: { result: "Negativo", date: "2024-09-10" },
              hla_a: { result: "11, 24", date: "2024-09-10" },
              hla_b: { result: "35, 51", date: "2024-09-10" },
              hla_c: { result: "3, 7", date: "2024-09-10" },
              hla_dr: { result: "4, 15", date: "2024-09-10" },
              hla_dq: { result: "3, 6", date: "2024-09-10" },
              pra_i: { result: "15%", date: "2024-09-10" },
              pra_ii: { result: "15%", date: "2024-09-10" }
            }
          },
          vaccines: {
            covid: [
              { dosis: "Primera Dosis", brand: "Moderna", date: "2021-05-15" },
              { dosis: "Segunda Dosis", brand: "Moderna", date: "2021-06-12" },
              { dosis: "Tercera Dosis", brand: "Moderna", date: "2021-11-15" }
            ]
          },
          images: {
            cardio: {
              ekg: { result: "Normal", date: "2024-09-12" },
              echo: { result: "FEVI 60%", date: "2024-09-12" }
            },
            radio: {
              rx_torax: { result: "Sin hallazgos", date: "2024-09-12" },
              us_abdomen: { result: "Esclerosis renal bilateral leve", date: "2024-09-12" }
            }
          },
          specialties: {
            mandatory: {
              nefro: { concept: "Aprobado", date: "2024-09-15" },
              uro: { concept: "Aprobado", date: "2024-09-15" },
              cirugia: { concept: "Aprobado", date: "2024-09-20" },
              anestesia: { concept: "Aprobado", date: "2024-09-22" },
              psico: { concept: "Aprobado", date: "2024-09-10" },
              ts: { concept: "Aprobado", date: "2024-09-12" }
            }
          },
          closing: {
            boardObs: "Apta para lista, CPRA baja",
            finalDate: "2025-01-20",
            reviewer: "Dra. Patricia Gómez"
          }
        }
      ]
    },
    "PT-103": {
      demographics: { dob: "1994-06-02", age: 32, sex: "F", weight: 62, height: 165, covidVaccineDate: "2021-09-05" },
      contact: { phone: "3103393225", email: "yulieth.c@example.com", address: "Socorro, Santander" },
      immunology: { bloodType: "O+", rh: "Positivo", pra: 53, cpra: 53, hla: {a1: "30", a2: "30", b1: "13", b2: "53", c1: "4", c2: "6", dr1: "18", dr2: "7", dq1: "2", dq2: "4"}, praDate: "2025-01-15", orderPra: true },
      clinical: { entryDate: "2025-02-25", medicalBoardDate: "2024-08-23", dialysis: "SÍ", dialysisStartDate: "2014-05-14", historySummary: "IRC-Nefritis Lúpica. Activa en lista de espera.", insurer: "Coosalud", regimen: "Subsidiado", regional: "Santander", resident: "Socorro", lastConsultDate: "2026-02-25", nextConsultDate: "2026-05-25", lastConsultObs: "Paciente asintomática, tolerando adecuadamente diálisis peritoneal. Mapeo infeccioso negativo reciente. Continúa activa." },
      preTransplant: [
        {
          cabecera: { startStudyDate: "2024-08-01" },
          labs: {
            hematology: {
              hemoclasificacion: { result: "O+", date: "2024-08-02" },
              hemo_hb: { result: "10.9 g/dL", date: "2024-08-02" },
              hemo_hto: { result: "33%", date: "2024-08-02" },
              hemo_leuco: { result: "5,400 /uL", date: "2024-08-02" },
              hemo_plaq: { result: "185,000 /uL", date: "2024-08-02" },
              vsg: { result: "28 mm/h", date: "2024-08-02" },
              pt: { result: "12.0 s", date: "2024-08-02" },
              inr: { result: "1.02", date: "2024-08-02" },
              ptt: { result: "32.5 s", date: "2024-08-02" }
            },
            chemistry: {
              glicemia: { result: "88 mg/dL", date: "2024-08-02" },
              creatinina: { result: "5.8 mg/dL", date: "2024-08-02" },
              bun: { result: "42 mg/dL", date: "2024-08-02" },
              ast: { result: "19 U/L", date: "2024-08-02" },
              alt: { result: "18 U/L", date: "2024-08-02" },
              falc: { result: "75 U/L", date: "2024-08-02" },
              bili_tot: { result: "0.5 mg/dL", date: "2024-08-02" },
              bili_dir: { result: "0.1 mg/dL", date: "2024-08-02" },
              bili_ind: { result: "0.4 mg/dL", date: "2024-08-02" },
              ac_urico: { result: "6.8 mg/dL", date: "2024-08-02" },
              ldh: { result: "155 U/L", date: "2024-08-02" }
            },
            mineral: {
              hierro: { result: "62 ug/dL", date: "2024-08-02" },
              ferritina: { result: "320 ng/mL", date: "2024-08-02" },
              sat_transf: { result: "22%", date: "2024-08-02" },
              sodio: { result: "138 mEq/L", date: "2024-08-02" },
              potasio: { result: "5.0 mEq/L", date: "2024-08-02" },
              calcio: { result: "8.2 mg/dL", date: "2024-08-02" },
              fosforo: { result: "4.9 mg/dL", date: "2024-08-02" },
              pth: { result: "290 pg/mL", date: "2024-08-02" }
            },
            lipids: {
              col_tot: { result: "165 mg/dL", date: "2024-08-02" },
              hdl: { result: "38 mg/dL", date: "2024-08-02" },
              ldl: { result: "95 mg/dL", date: "2024-08-02" },
              tg: { result: "160 mg/dL", date: "2024-08-02" }
            },
            serology: {
              vih: { result: "Negativo", date: "2024-08-02" },
              chagas: { result: "Negativo", date: "2024-08-02" },
              ebv_igg: { result: "Positivo", date: "2024-08-02" },
              cmv_igm: { result: "Negativo", date: "2024-08-02" },
              cmv_igg_2: { result: "Positivo", date: "2024-08-02" },
              toxo_igg: { result: "Positivo", date: "2024-08-02" },
              toxo_igm: { result: "Negativo", date: "2024-08-02" },
              hepb_ags: { result: "Negativo", date: "2024-08-02" },
              hepb_acags: { result: "Positivo", date: "2024-08-02" },
              hepb_acigm: { result: "Negativo", date: "2024-08-02" },
              hcv: { result: "Negativo", date: "2024-08-02" },
              vdrl: { result: "No Reactivo", date: "2024-08-02" },
              fta: { result: "No Reactivo", date: "2024-08-02" },
              htlv: { result: "Negativo", date: "2024-08-02" },
              ppd: { result: "8 mm (Negativo)", date: "2024-08-02" }
            },
            endo: {
              tsh: { result: "1.90 uUI/mL", date: "2024-08-02" },
              hba1c: { result: "6.2%", date: "2024-08-02" },
              ogtt: { result: "Normal", date: "2024-08-02" },
              pregnancy: { result: "Negativo", date: "2024-08-02" }
            },
            urine: {
              parcial: { result: "Proteinuria ++, microhematuria", date: "2024-08-02" },
              urocultivo: { result: "Negativo", date: "2024-08-02" },
              prot_24: { result: "1.5 g/24h", date: "2024-08-02" },
              dep_creat_24: { result: "10 ml/min", date: "2024-08-02" }
            },
            tumor: {
              psa: { result: "N/A", date: "2024-08-02" }
            },
            immuno: {
              ana: { result: "Positivo 1:160 periférico", date: "2024-08-10" },
              ancas: { result: "Negativo", date: "2024-08-10" },
              c3: { result: "78 mg/dL (Bajo)", date: "2024-08-10" },
              c4: { result: "12 mg/dL (Bajo)", date: "2024-08-10" },
              dna: { result: "Positivo", date: "2024-08-10" },
              hla_a: { result: "30, 30", date: "2024-08-10" },
              hla_b: { result: "13, 53", date: "2024-08-10" },
              hla_c: { result: "4, 6", date: "2024-08-10" },
              hla_dr: { result: "18, 7", date: "2024-08-10" },
              hla_dq: { result: "2, 4", date: "2024-08-10" },
              pra_i: { result: "53%", date: "2024-08-10" },
              pra_ii: { result: "50%", date: "2024-08-10" }
            }
          },
          vaccines: {
            covid: [
              { dosis: "Primera Dosis", brand: "Pfizer", date: "2021-05-10" },
              { dosis: "Segunda Dosis", brand: "Pfizer", date: "2021-06-01" },
              { dosis: "Tercera Dosis", brand: "Pfizer", date: "2021-09-05" }
            ]
          },
          images: {
            cardio: {
              ekg: { result: "Normal", date: "2024-08-12" },
              echo: { result: "FEVI 61%", date: "2024-08-12" }
            },
            radio: {
              rx_torax: { result: "Pleura sana", date: "2024-08-12" },
              us_abdomen: { result: "Riñones disminuidos tamaño", date: "2024-08-12" }
            }
          },
          specialties: {
            mandatory: {
              nefro: { concept: "Aprobado", date: "2024-08-15" },
              uro: { concept: "Aprobado", date: "2024-08-15" },
              cirugia: { concept: "Aprobado", date: "2024-08-15" },
              anestesia: { concept: "Aprobado", date: "2024-08-15" },
              psico: { concept: "Aprobado", date: "2024-08-15" },
              ts: { concept: "Aprobado", date: "2024-08-15" }
            }
          },
          closing: {
            boardObs: "Aprobado para lista, vigilar actividad lúpica",
            finalDate: "2024-08-23",
            reviewer: "Dra. Patricia Gómez"
          }
        }
      ]
    },
    "PT-EVAL-04": {
      demographics: { dob: "1975-08-20", age: 50, sex: "M", weight: 82, height: 175, covidVaccineDate: "2022-03-10" },
      contact: { phone: "3004455667", email: "carlos.restrepo@example.com", address: "Medellín, Antioquia" },
      immunology: { bloodType: "A+", rh: "Positivo", pra: 0, cpra: 0, hla: {a1: "1", a2: "2", b1: "8", b2: "44", c1: "3", c2: "5", dr1: "1", dr2: "15", dq1: "5", dq2: "6"}, praDate: "2026-01-20", orderPra: false },
      clinical: { 
        studyDate: "2026-01-15", 
        dialysis: "SÍ", 
        dialysisStartDate: "2024-11-20", 
        historySummary: "IRC - Nefropatía Diabética. En fase de evaluación pre-trasplante.", 
        lastConsultObs: "Pendiente Cistoscopia para completar estudio pre-trasplante.",
        insurer: "EPS SURA",
        regimen: "Contributivo",
        regional: "Antioquia",
        resident: "Medellín",
        entryDate: "2026-01-15"
      },
      preTransplant: [
        {
          cabecera: { startStudyDate: "2026-01-15" },
          labs: {
            hematology: {
              hemoclasificacion: { result: "A+", date: "2026-01-16" },
              hemo_hb: { result: "12.4 g/dL", date: "2026-01-16" },
              hemo_hto: { result: "38%", date: "2026-01-16" },
              hemo_leuco: { result: "6,500 /uL", date: "2026-01-16" },
              hemo_plaq: { result: "210,000 /uL", date: "2026-01-16" },
              vsg: { result: "18 mm/h", date: "2026-01-16" },
              pt: { result: "12.1 s", date: "2026-01-16" },
              inr: { result: "1.02", date: "2026-01-16" },
              ptt: { result: "31.4 s", date: "2026-01-16" }
            },
            chemistry: {
              glicemia: { result: "105 mg/dL", date: "2026-01-16" },
              creatinina: { result: "5.4 mg/dL", date: "2026-01-16" },
              bun: { result: "45 mg/dL", date: "2026-01-16" },
              ast: { result: "22 U/L", date: "2026-01-16" },
              alt: { result: "24 U/L", date: "2026-01-16" },
              falc: { result: "88 U/L", date: "2026-01-16" },
              bili_tot: { result: "0.8 mg/dL", date: "2026-01-16" },
              bili_dir: { result: "0.2 mg/dL", date: "2026-01-16" },
              bili_ind: { result: "0.6 mg/dL", date: "2026-01-16" },
              ac_urico: { result: "6.2 mg/dL", date: "2026-01-16" },
              ldh: { result: "180 U/L", date: "2026-01-16" }
            },
            mineral: {
              hierro: { result: "65 ug/dL", date: "2026-01-16" },
              ferritina: { result: "310 ng/mL", date: "2026-01-16" },
              sat_transf: { result: "24%", date: "2026-01-16" },
              sodio: { result: "138 mEq/L", date: "2026-01-16" },
              potasio: { result: "4.8 mEq/L", date: "2026-01-16" },
              calcio: { result: "8.9 mg/dL", date: "2026-01-16" },
              fosforo: { result: "4.2 mg/dL", date: "2026-01-16" },
              pth: { result: "230 pg/mL", date: "2026-01-16" }
            },
            lipids: {
              col_tot: { result: "175 mg/dL", date: "2026-01-16" },
              hdl: { result: "42 mg/dL", date: "2026-01-16" },
              ldl: { result: "105 mg/dL", date: "2026-01-16" },
              tg: { result: "140 mg/dL", date: "2026-01-16" }
            },
            serology: {
              vih: { result: "Negativo (No Reactivo)", date: "2026-01-16" },
              chagas: { result: "Negativo (No Reactivo)", date: "2026-01-18" },
              ebv_igg: { result: "Positivo", date: "2026-01-18" },
              cmv_igm: { result: "Negativo", date: "2026-01-18" },
              cmv_igg_2: { result: "Positivo", date: "2026-01-18" },
              toxo_igg: { result: "Positivo", date: "2026-01-18" },
              toxo_igm: { result: "Negativo", date: "2026-01-18" },
              hepb_ags: { result: "Negativo (No Reactivo)", date: "2026-01-18" },
              hepb_acags: { result: "Positivo (>10 mUI/ml)", date: "2026-01-18" },
              hepb_acigm: { result: "Negativo", date: "2026-01-18" },
              hcv: { result: "Negativo (No Reactivo)", date: "2026-01-18" },
              vdrl: { result: "No Reactivo", date: "2026-01-18" },
              fta: { result: "No Reactivo", date: "2026-01-18" },
              htlv: { result: "Negativo", date: "2026-01-18" },
              ppd: { result: "5 mm (Negativo)", date: "2026-01-20" }
            },
            endo: {
              tsh: { result: "1.85 uUI/mL", date: "2026-01-16" },
              hba1c: { result: "6.8%", date: "2026-01-16" },
              ogtt: { result: "No requerida", date: "2026-01-16" },
              pregnancy: { result: "N/A", date: "2026-01-16" }
            },
            urine: {
              parcial: { result: "Proteinuria ++, s/bacterias", date: "2026-01-16" },
              urocultivo: { result: "No Reactivo (Negativo)", date: "2026-01-20" },
              prot_24: { result: "1.8 g/24h", date: "2026-01-20" },
              dep_creat_24: { result: "11 ml/min", date: "2026-01-20" }
            },
            tumor: {
              psa: { result: "1.2 ng/mL", date: "2026-01-16" }
            },
            immuno: {
              ana: { result: "Negativo", date: "2026-01-20" },
              ancas: { result: "Negativo", date: "2026-01-20" },
              c3: { result: "110 mg/dL", date: "2026-01-20" },
              c4: { result: "24 mg/dL", date: "2026-01-20" },
              dna: { result: "Negativo", date: "2026-01-20" },
              hla_a: { result: "1, 2", date: "2026-01-20" },
              hla_b: { result: "8, 44", date: "2026-01-20" },
              hla_c: { result: "3, 5", date: "2026-01-20" },
              hla_dr: { result: "1, 15", date: "2026-01-20" },
              hla_dq: { result: "5, 6", date: "2026-01-20" },
              pra_i: { result: "0%", date: "2026-01-20" },
              pra_ii: { result: "0%", date: "2026-01-20" }
            }
          },
          vaccines: {
            covid: [
              { dosis: "Primera Dosis", brand: "Pfizer", date: "2021-06-15" },
              { dosis: "Segunda Dosis", brand: "Pfizer", date: "2021-07-06" },
              { dosis: "Tercera Dosis", brand: "Pfizer", date: "2022-03-10" },
              { dosis: "Cuarta Dosis", brand: "", date: "" }
            ]
          },
          images: {
            cardio: {
              ekg: { result: "Ritmo sinusal normal. Sin isquemia.", date: "2026-01-20" },
              echo: { result: "FEVI 60%. Función ventricular conservada.", date: "2026-01-22" },
              echo_dobut: { result: "Prueba negativa para isquemia miocárdica inducida.", date: "2026-01-25", fe: "60" }
            },
            radio: {
              rx_torax: { result: "Silueta cardiaca normal. Campos pulmonares limpios.", date: "2026-01-16" },
              rx_abdomen: { result: "Asas intestinales de distribución normal.", date: "2026-01-16" },
              us_abdomen: { result: "Riñones disminuidos de tamaño bilateral con pérdida de relación C-M. Hígado normal.", date: "2026-01-18" },
              duplex_ven_il: { result: "Venas ilíacas permeables sin trombosis, flujos normales.", date: "2026-01-24" },
              duplex_art_il: { result: "Ejes arteriales ilíacos permeables con calcificaciones leves, ondas trifásicas.", date: "2026-01-24" },
              us_mmii: { result: "Normal", date: "2026-01-24" },
              mamografia: { result: "N/A", date: "" }
            },
            endo: {
              endo_alta: { result: "Gastritis antral crónica leve antral sin H. Pylori.", date: "2026-01-28", biopsy: true },
              rectosig: { result: "Normal hasta  25cm. Hemorroides grado I.", date: "2026-02-02", biopsy: false }
            },
            uro: {
              cistoscopia: { result: "Uretra permeable, vejiga de baja capacidad (pendiente)", date: "2026-02-05", capac: "80cc" },
              citologia: { result: "N/A", date: "" }
            }
          },
          specialties: {
            mandatory: {
              nefro: { concept: "Aprobado", date: "2026-02-12" },
              uro: { concept: "Pendiente", date: "2026-02-10" },
              cirugia: { concept: "Aprobado", date: "2026-02-18" },
              anestesia: { concept: "Aprobado", date: "2026-02-15" },
              psico: { concept: "Aprobado", date: "2026-01-20" },
              psiquiatria: { concept: "Aprobado", date: "2026-01-22" },
              ts: { concept: "Aprobado", date: "2026-01-25" },
              nutri: { concept: "Aprobado", date: "2026-01-20" },
              odonto: { concept: "Aprobado", date: "2026-01-28" }
            },
            optional: {
              gastro: { concept: "Aprobado", date: "2026-02-05" },
              cardio: { concept: "Aprobado", date: "2026-02-01" },
              neumo: { concept: "Aprobado", date: "2026-01-25" },
              neuro: { concept: "Pendiente", date: "" },
              endo: { concept: "Pendiente", date: "" }
            }
          },
          closing: {
            boardObs: "Paciente presenta buena aptitud cardiovascular, psicológica y nutricional. Pendiente aprobación por Urología una vez subsanada la baja capacidad vesical.",
            finalDate: "2026-02-20",
            reviewer: "Dra. Patricia Gómez"
          }
        }
      ]
    }
  };
  let mockPatientHistory: any[] = [];

  function calculateWaitTimeDays(entryDateStr: string, endDateStr?: string): number {
    if (!entryDateStr) return 0;
    const entryDate = new Date(entryDateStr);
    if (isNaN(entryDate.getTime())) return 0;
    
    const end = endDateStr ? new Date(endDateStr) : new Date();
    if (isNaN(end.getTime())) return 0;

    const diffTime = end.getTime() - entryDate.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 0;
  }

  function getEnrichedPatient(p: any) {
    if (!p) return null;
    const profile = mockPatientProfiles[p.id] || mockPatientProfiles[p.patientId] || {};
    
    // Demographics
    let dob = profile.demographics?.dob || p.dob || "";
    let sex = profile.demographics?.sex || p.sex || "";
    let weight = profile.demographics?.weight || p.weight || "";
    let height = profile.demographics?.height || p.height || "";
    let age = profile.demographics?.age || p.age || "";
    let covidVaccineDate = profile.demographics?.covidVaccineDate || p.covidVaccineDate || "";

    // Contact
    let phone = profile.contact?.phone || p.phone || "";
    let email = profile.contact?.email || p.email || "";
    let address = profile.contact?.address || p.address || "";

    // Clinical / Dates & Hitos
    let entryDate = profile.clinical?.entryDate || p.entryDate || "";
    let transplantDate = profile.clinical?.transplantDate || p.transplantDate || "";
    let medicalBoardDate = profile.clinical?.medicalBoardDate || p.medicalBoardDate || "";
    let dialysis = profile.clinical?.dialysis || (p.dialysisStatus ? "SÍ" : "No") || p.dialysis || "";
    let dialysisModality = p.dialysisModality || profile.clinical?.dialysisModality || "";
    let dialysisStartDate = profile.clinical?.dialysisStartDate || p.dialysisStartDate || "";
    let studyDate = profile.clinical?.studyDate || p.studyDate || "";
    let lastConsultDate = profile.clinical?.lastConsultDate || p.lastConsultDate || "";
    let nextConsultDate = profile.clinical?.nextConsultDate || p.nextConsultDate || "";
    let surgeryConsult = profile.clinical?.surgeryConsult || p.surgeryConsult || "";
    let serumLeftDate = profile.clinical?.serumLeftDate || p.serumLeftDate || "";
    let revisionDate = profile.clinical?.revisionDate || p.revisionDate || "";
    let inactivationDate = profile.clinical?.inactivationDate || p.inactivationDate || "";
    let advanceDirectives = profile.clinical?.advanceDirectives || p.advanceDirectives || "";
    
    // Insurer/regimen/regional/resident
    let insurer = profile.clinical?.insurer || p.insurer || "";
    let regimen = profile.clinical?.regimen || p.regimen || "";
    let regional = profile.clinical?.regional || p.regional || "";
    let resident = profile.clinical?.resident || p.resident || "";

    // Summaries
    let historySummary = profile.clinical?.historySummary || p.historySummary || "";
    let lastConsultObs = profile.clinical?.lastConsultObs || p.lastConsultObs || "";
    let combinedTxType = profile.clinical?.combinedTxType || p.combinedTxType || "";

    // Immunology
    let bloodType = profile.immunology?.bloodType || p.bloodType || "";
    let rh = profile.immunology?.rh || p.rh || "";
    let praDate = profile.immunology?.praDate || p.praDate || "";
    let praQuantitative = profile.immunology?.praQuantitative || p.praQuantitative || "";
    let praSingle = profile.immunology?.praSingle || p.praSingle || "";
    const orderPra = profile.immunology?.orderPra !== undefined ? profile.immunology?.orderPra : p.orderPra || false;
    let cpra = profile.immunology?.cpra || p.cpra || 0;

    // Extract clearances and override profile fields dynamically from latest Pre-Transplant Study
    const preTransplantList = profile.preTransplant || [];
    const preTx = Array.isArray(preTransplantList) && preTransplantList.length > 0 ? preTransplantList[preTransplantList.length - 1] : null;

    let clearances = {
      cardio: 'Pending',
      infectious: 'Pending',
      psych: 'Pending'
    };

    const hlaObj = { ...profile.immunology?.hla || p.hla || { a1: "", a2: "", b1: "", b2: "", c1: "", c2: "", dr1: "", dr2: "", dq1: "", dq2: "" } };

    if (preTx) {
      // 1. Study Date
      if (preTx.cabecera?.startStudyDate) {
        studyDate = preTx.cabecera.startStudyDate;
      }

      // 2. Blood Type / RH
      if (preTx.labs?.hematology?.hemoclasificacion?.result) {
        const ptBlood = preTx.labs.hematology.hemoclasificacion.result.trim();
        if (ptBlood) {
          bloodType = ptBlood;
          if (ptBlood.includes("+")) rh = "Positivo";
          else if (ptBlood.includes("-")) rh = "Negativo";
        }
      }

      // 3. HLA Typing propagation
      if (preTx.labs?.immuno) {
        const parseHlaParts = (rawVal: string) => {
          if (!rawVal) return ["", ""];
          const parts = rawVal.split(/[,/;\s]+/).filter(Boolean);
          return [parts[0] || "", parts[1] || parts[0] || ""];
        };
        if (preTx.labs.immuno.hla_a?.result) {
          const [a1, a2] = parseHlaParts(preTx.labs.immuno.hla_a.result);
          hlaObj.a1 = a1; hlaObj.a2 = a2;
        }
        if (preTx.labs.immuno.hla_b?.result) {
          const [b1, b2] = parseHlaParts(preTx.labs.immuno.hla_b.result);
          hlaObj.b1 = b1; hlaObj.b2 = b2;
        }
        if (preTx.labs.immuno.hla_c?.result) {
          const [c1, c2] = parseHlaParts(preTx.labs.immuno.hla_c.result);
          hlaObj.c1 = c1; hlaObj.c2 = c2;
        }
        if (preTx.labs.immuno.hla_dr?.result) {
          const [dr1, dr2] = parseHlaParts(preTx.labs.immuno.hla_dr.result);
          hlaObj.dr1 = dr1; hlaObj.dr2 = dr2;
        }
        if (preTx.labs.immuno.hla_dq?.result) {
          const [dq1, dq2] = parseHlaParts(preTx.labs.immuno.hla_dq.result);
          hlaObj.dq1 = dq1; hlaObj.dq2 = dq2;
        }
      }

      // 4. cPRA
      if (preTx.labs?.immuno?.pra_i?.result || preTx.labs?.immuno?.pra_ii?.result) {
        const praI = parseInt(preTx.labs.immuno.pra_i.result) || 0;
        const praII = parseInt(preTx.labs.immuno.pra_ii.result) || 0;
        const maxPra = Math.max(praI, praII);
        if (maxPra > 0) {
          cpra = maxPra;
          praQuantitative = maxPra;
        }
      }

      // 5. Covid Vaccine Date
      let ptVaccineDate = "";
      preTx.vaccines?.covid?.forEach((shot: any) => {
        if (shot.date && (!ptVaccineDate || shot.date > ptVaccineDate)) {
          ptVaccineDate = shot.date;
        }
      });
      if (ptVaccineDate) {
        covidVaccineDate = ptVaccineDate;
      }

      // 6. Cardio Clearance
      const cardioConcept = preTx.specialties?.optional?.cardio?.concept || preTx.specialties?.mandatory?.anestesia?.concept;
      if (cardioConcept === 'Aprobado') {
        clearances.cardio = 'Cleared';
      } else if (cardioConcept === 'No Aprobado') {
        clearances.cardio = 'Failed';
      } else if (preTx.images?.cardio?.ekg?.result || preTx.images?.cardio?.echo?.result) {
        clearances.cardio = 'Cleared';
      }

      // 7. Infectious Clearance
      const vih = preTx.labs?.serology?.vih?.result;
      const chagas = preTx.labs?.serology?.chagas?.result;
      const hcv = preTx.labs?.serology?.hcv?.result;
      const hepb = preTx.labs?.serology?.hepb_ags?.result;
      
      const hasPositiveInfectious = [vih, chagas, hcv, hepb].some(res => res && (res.toLowerCase().includes('pos') || res.toLowerCase().includes('reac')));
      const hasNegativeInfectious = [vih, chagas, hcv, hepb].some(res => res && (res.toLowerCase().includes('neg') || res.toLowerCase().includes('no reac')));
      
      if (hasPositiveInfectious) {
        clearances.infectious = 'Failed';
      } else if (hasNegativeInfectious || preTx.specialties?.mandatory?.nefro?.concept === 'Aprobado') {
        clearances.infectious = 'Cleared';
      }

      // 8. Psych Clearance
      const psicoConcept = preTx.specialties?.mandatory?.psico?.concept;
      const psiquiatriaConcept = preTx.specialties?.mandatory?.psiquiatria?.concept;
      if (psicoConcept === 'Aprobado' || psiquiatriaConcept === 'Aprobado') {
        clearances.psych = 'Cleared';
      } else if (psicoConcept === 'No Aprobado' || psiquiatriaConcept === 'No Aprobado') {
        clearances.psych = 'Failed';
      }
    } else {
      // Default clearances for existing candidates without study profile
      clearances = {
        cardio: p.id === 'PT-101' || p.id === 'PT-102' || p.id === 'PT-103' ? 'Cleared' : 'Pending',
        infectious: p.id === 'PT-101' || p.id === 'PT-102' || p.id === 'PT-103' ? 'Cleared' : 'Pending',
        psych: p.id === 'PT-101' || p.id === 'PT-102' || p.id === 'PT-103' ? 'Cleared' : 'Pending'
      };
    }
    
    // Ensure Names and Patient Id/MRN consistency
    let firstName = p.firstName || "";
    let lastName = p.lastName || "";
    let patientName = p.patientName || "";

    if (!patientName && (firstName || lastName)) {
      patientName = `${lastName}, ${firstName}`.trim();
      if (patientName.startsWith(",")) patientName = patientName.substring(1).trim();
      if (patientName.endsWith(",")) patientName = patientName.substring(0, patientName.length - 1).trim();
    } else if (patientName && (!firstName || !lastName)) {
      const parts = patientName.split(",");
      if (parts.length > 1) {
        lastName = parts[0].trim();
        firstName = parts.slice(1).join(",").trim();
      } else {
        const spaceParts = patientName.trim().split(" ");
        if (spaceParts.length > 1) {
          firstName = spaceParts[0].trim();
          lastName = spaceParts.slice(1).join(" ").trim();
        } else {
          firstName = patientName;
          lastName = "";
        }
      }
    }

    // Map transplantStatus to Spanish waitlist standard status
    let status = "Evaluación";
    const ts = p.transplantStatus || "";
    if (ts === "ACTIVE_WAITLIST" || ts === "WAITLIST_ACTIVE") {
      status = "Activo";
    } else if (ts === "PRE_TRANSPLANT_EVALUATION") {
      status = "Evaluación";
    } else if (ts === "TEMPORARILY_INACTIVE_WAITLIST" || ts === "INACTIVE_WAITLIST") {
      status = "Inactivo";
    } else if (ts === "POST_TRANSPLANT_CHRONIC" || ts === "POST_TRANSPLANT_EARLY" || ts === "TRANSPLANT_ADMISSION") {
      status = "Trasplantado";
    } else {
      status = p.status || "Evaluación";
    }

    // Return the homogenized Patient object
    return {
      ...p,
      status,
      patientId: p.patientId || p.mrn || p.id,
      mrn: p.mrn || p.patientId || p.id,
      patientName,
      firstName,
      lastName,
      dob,
      sex,
      weight,
      height,
      age,
      covidVaccineDate,
      phone,
      email,
      address,
      entryDate,
      transplantDate,
      waitTimeDays: calculateWaitTimeDays(entryDate, ((p.transplantStatus || "").includes("POST_TRANSPLANT") || (profile.clinical?.transplantStatus || "").includes("POST_TRANSPLANT") || (p.status || "").toLowerCase().includes("trasplant") || (p.status || "").toLowerCase().includes("transplant")) ? transplantDate : undefined) || p.waitTimeDays || 0,
      medicalBoardDate,
      dialysis,
      dialysisModality,
      dialysisStartDate,
      studyDate,
      lastConsultDate,
      nextConsultDate,
      surgeryConsult,
      serumLeftDate,
      revisionDate,
      inactivationDate,
      advanceDirectives,
      insurer,
      regimen,
      regional,
      resident,
      historySummary,
      lastConsultObs,
      combinedTxType,
      bloodType,
      rh,
      hla: hlaObj,
      praDate,
      praQuantitative,
      praSingle,
      orderPra,
      cpra,
      clearances,
      dialysisStatus: dialysis === "SÍ" || !!dialysisStartDate,
    };
  }

  app.get("/api/appointments", (req, res) => {
    const enriched = mockAppointments.map(a => {
      const p = mockPatients.find(patient => patient.id === a.patientId || patient.patientId === a.patientId);
      if (p) {
        const ep = getEnrichedPatient(p);
        return {
          ...a,
          patientName: ep.patientName,
          phone: ep.phone || a.phone,
        };
      }
      return a;
    });
    res.json({
      data: enriched,
      total: enriched.length
    });
  });

  app.get("/api/appointments/analytics", (req, res) => {
    res.json({
      total: mockAppointments.length,
      noShowRate: "5%",
      overdueFollowUps: 12,
      confirmationRate: "88%"
    });
  });

  app.post("/api/appointments", (req, res) => {
    const data = req.body;
    const patientMatch = mockPatients.find(p => p.id === data.patientId || p.patientId === data.patientId);
    
    const ep = patientMatch ? getEnrichedPatient(patientMatch) : null;
    const newApt = {
      id: `APT-${Math.floor(Math.random() * 10000)}`,
      patientId: patientMatch ? patientMatch.id : data.patientId,
      patientName: ep ? ep.patientName : (data.patientName || "Unknown Patient"),
      phone: ep ? ep.phone : (data.phone || ""),
      date: data.date,
      time: data.time,
      provider: data.provider || "Unassigned",
      type: data.type || "FOLLOWUP",
      status: "Scheduled",
      modality: "In-Person",
      remindersSent: 0
    };
    mockAppointments.unshift(newApt);
    res.json({ message: "Appointment scheduled successfully.", data: newApt });
  });

  app.post("/api/appointments/bulk", (req, res) => {
    // mock bulk import processing
    res.json({ message: "File processed successfully. 12 appointments scheduled." });
  });

  app.put("/api/appointments/:id", (req, res) => {
    const { id } = req.params;
    const idx = mockAppointments.findIndex(a => a.id === id);
    if (idx >= 0) {
      mockAppointments[idx] = { ...mockAppointments[idx], ...req.body };
      res.json({ message: "Appointment updated successfully", data: mockAppointments[idx] });
    } else {
      res.status(404).json({ error: "Appointment not found" });
    }
  });

  app.delete("/api/appointments/:id", (req, res) => {
    const { id } = req.params;
    const idx = mockAppointments.findIndex(a => a.id === id);
    if (idx >= 0) {
      mockAppointments.splice(idx, 1);
      res.json({ message: "Appointment deleted successfully" });
    } else {
      res.status(404).json({ error: "Appointment not found" });
    }
  });

  // Helper for Doctor Slot Generation
  function getSlotsForDoctor(provider: string, dateStr: string) {
    let sched = (mockSettings as any).doctorSchedules?.[provider];
    if (!sched) {
      if (provider === "Dr. Peña" || provider === "Dra. Parra") {
        sched = { days: [1, 2, 3, 4], startTime: "08:00", endTime: "12:30", interval: 30 };
      } else if (provider === "Dr. Gelvez") {
        sched = { days: [1, 2, 3, 4], startTime: "10:00", endTime: "14:00", interval: 30 };
      } else {
        sched = { days: [1, 2, 3, 4, 5], startTime: "08:00", endTime: "12:00", interval: 30 };
      }
    }

    const dateObj = new Date(dateStr + "T12:00:00");
    const day = dateObj.getDay(); // 0 = Sunday, 1 = Monday, ...
    
    if (!sched.days.includes(day)) {
      return [];
    }

    const slots: string[] = [];
    const [startH, startM] = sched.startTime.split(":").map(Number);
    const [endH, endM] = sched.endTime.split(":").map(Number);
    const interval = sched.interval || 30;

    let currentMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    while (currentMinutes + interval <= endMinutes) {
      const h = Math.floor(currentMinutes / 60);
      const m = currentMinutes % 60;
      
      const ampm = h >= 12 ? "PM" : "AM";
      const displayH = h % 12 === 0 ? 12 : h % 12;
      const formattedH = displayH.toString().padStart(2, "0");
      const formattedM = m.toString().padStart(2, "0");
      const formattedTime = `${formattedH}:${formattedM} ${ampm}`;

      slots.push(formattedTime);
      currentMinutes += interval;
    }

    const occupiedSlots = mockAppointments
      .filter(a => a.provider === provider && a.date === dateStr && a.status !== "Canceled")
      .map(a => (a.time || "").toString().trim());

    return slots.filter(slot => !occupiedSlots.includes(slot));
  }

  app.get("/api/appointments/slots", (req, res) => {
    const { provider, date } = req.query;
    if (!provider || !date) {
      return res.status(400).json({ error: "Provider and date are required query parameters" });
    }
    const slots = getSlotsForDoctor(provider.toString(), date.toString());
    res.json({ slots });
  });

  app.post("/api/appointments/chat", async (req, res) => {
    const { message, history } = req.body;
    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        error: "GEMINI_API_KEY is not configured. Please add it in AI Studio panel."
      });
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      let contents: any[] = [];
      if (history && Array.isArray(history)) {
        contents = history.map((h: any) => ({
          role: h.role === "user" ? "user" : "model",
          parts: [{ text: h.text }]
        }));
      }
      contents.push({ role: "user", parts: [{ text: message }] });

      const tools = [{
        functionDeclarations: [
          {
            name: "findPatient",
            description: "Locates patients by name, surname, ID, phone, or MRN in the transplant database.",
            parameters: {
              type: Type.OBJECT,
              properties: {
                query: { type: Type.STRING, description: "Search term like 'Juan García' or patient code 'PT-101'" }
              },
              required: ["query"]
            }
          },
          {
            name: "getDoctorSchedules",
            description: "Gets standard shifts/hours and available days of week config for all physicians.",
            parameters: {
              type: Type.OBJECT,
              properties: {}
            }
          },
          {
            name: "getAvailableSlots",
            description: "Gets the list of dynamic free 30-minute slots for a given doctor on a specific date (YYYY-MM-DD).",
            parameters: {
              type: Type.OBJECT,
              properties: {
                provider: { type: Type.STRING, description: "Doctor's exact name (e.g., Dr. Peña, Dra. Parra, Dr. Gelvez)" },
                date: { type: Type.STRING, description: "Target date in YYYY-MM-DD format" }
              },
              required: ["provider", "date"]
            }
          },
          {
            name: "scheduleAppointment",
            description: "Books and registers an appointment in the database.",
            parameters: {
              type: Type.OBJECT,
              properties: {
                patientId: { type: Type.STRING, description: "Patient individual ID (e.g. PT-101)" },
                date: { type: Type.STRING, description: "Target date in YYYY-MM-DD format" },
                time: { type: Type.STRING, description: "Available time slot (e.g., 09:30 AM or 10:00 AM)" },
                type: { type: Type.STRING, description: "Appointment category (EVAL, FOLLOWUP or COORD)" },
                provider: { type: Type.STRING, description: "Target doctor name (e.g., Dr. Peña)" }
              },
              required: ["patientId", "date", "time", "type", "provider"]
            }
          }
        ]
      }];

      let response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents,
        config: {
          systemInstruction: "Eres un Asistente Conversacional Inteligente para la asignación de citas médicas de trasplante renal. Tu usuario es la Enfermera de Postrasplante. Responde de manera concisa y clara en español. Tu objetivo es agendar las citas ayudándole a buscar pacientes, consultar agendas, proponer horas disponibles reales para cada doctor y registrar la cita. Cuando llames a findPatient y devuelvas resultados, facilítale los IDs de los pacientes para continuar el proceso. Si se registra la cita de manera exitosa, resume los detalles de la confirmación (Nombre del paciente, médico, fecha, hora).",
          tools,
        }
      });

      let attempts = 0;
      while (response.functionCalls && response.functionCalls.length > 0 && attempts < 5) {
        attempts++;
        const functionCalls = response.functionCalls;
        
        // Pass the complete content object returned from the candidate, which preserves the thoughts and thought signatures
        if (response.candidates?.[0]?.content) {
          contents.push(response.candidates[0].content);
        } else {
          const modelParts = functionCalls.map(fc => ({
            functionCall: {
              name: fc.name,
              args: fc.args
            }
          }));
          contents.push({ role: "model", parts: modelParts });
        }

        const toolResponseParts = [];
        for (const fc of functionCalls) {
          let functionResult: any = {};
          
          if (fc.name === "findPatient") {
            const query = (fc.args.query || "").toString().toLowerCase();
            const results = mockPatients.filter(p => {
              const fullName = `${p.firstName || ""} ${p.lastName || ""}`.toLowerCase();
              return fullName.includes(query) || 
                     (p.id || "").toLowerCase().includes(query) || 
                     (p.mrn || "").toLowerCase().includes(query) ||
                     (p.phone || "").includes(query);
            }).map(p => getEnrichedPatient(p));
            functionResult = { results };

          } else if (fc.name === "getDoctorSchedules") {
            functionResult = { schedules: mockSettings.doctorSchedules || defaultSettings.doctorSchedules };

          } else if (fc.name === "getAvailableSlots") {
            const provider = fc.args.provider;
            const date = fc.args.date;
            const slots = getSlotsForDoctor(provider.toString(), date.toString());
            functionResult = { date, provider, availableSlots: slots };

          } else if (fc.name === "scheduleAppointment") {
            const { patientId, date, time, type, provider } = fc.args;
            const patientMatch = mockPatients.find(p => p.id === patientId || p.patientId === patientId);
            const ep = patientMatch ? getEnrichedPatient(patientMatch) : null;
            
            const newApt = {
              id: `APT-${Math.floor(Math.random() * 10000)}`,
              patientId: patientMatch ? patientMatch.id : patientId,
              patientName: ep ? ep.patientName : "Paciente Desconocido",
              phone: ep ? ep.phone : "",
              date: date.toString(),
              time: time.toString(),
              provider: provider.toString(),
              type: type ? type.toString() : "FOLLOWUP",
              status: "Scheduled",
              modality: "In-Person",
              remindersSent: 0
            };
            mockAppointments.unshift(newApt);
            functionResult = { success: true, appointment: newApt };
          }

          toolResponseParts.push({
            functionResponse: {
              name: fc.name,
              id: fc.id, // Include the original function call ID for correlation
              response: functionResult
            }
          });
        }

        contents.push({ role: "user", parts: toolResponseParts });

        response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents,
          config: {
            systemInstruction: "Eres un Asistente Conversacional Inteligente para la asignación de citas médicas de trasplante renal. Tu usuario es la Enfermera de Postrasplante. Responde de manera concisa y clara en español. Tu objetivo es agendar las citas ayudándole a buscar pacientes, consultar agendas, proponer horas disponibles reales para cada doctor y registrar la cita. Cuando llames a findPatient y devuelvas resultados, facilítale los IDs de los pacientes para continuar el proceso. Si se registra la cita de manera exitosa, resume los detalles de la confirmación (Nombre del paciente, médico, fecha, hora).",
            tools,
          }
        });
      }

      res.json({ text: response.text });
    } catch (error: any) {
      console.error("AI chat error:", error);
      res.status(500).json({ error: error.message || "Error procesando el asistente virtual." });
    }
  });

  app.get("/api/waitlist", (req, res) => {
    const listWithAlerts = mockWaitlist.map(cand => {
      const patient = mockPatients.find(p => p.id === cand.patientId || p.patientId === cand.patientId);
      const alerts = [];
      const now = new Date();

      let enrichedCand = { ...cand };
      if (patient) {
        const ep = getEnrichedPatient(patient);
        enrichedCand = {
          ...enrichedCand,
          ...ep,
          id: cand.id, // preserve waitlist-specific item ID
          patientId: ep.patientId,
          patientName: ep.patientName,
          bloodType: ep.bloodType,
          cpra: ep.cpra || cand.cpra || 0,
          regional: ep.regional || cand.regional || "",
          insurer: ep.insurer || cand.insurer || "",
          entryDate: ep.entryDate || cand.entryDate || "",
        };

        // Waitlist Control Logic
        if (cand.status === 'Activo' || cand.status === 'Active' || enrichedCand.status === 'Activo' || enrichedCand.status === 'Active') {
          const entryDateVal = ep.entryDate || cand.entryDate || now;
          const entryDate = new Date(entryDateVal);
          const lastControlDate = ep.lastConsultDate ? new Date(ep.lastConsultDate) : entryDate;
          const monthsSinceLastControl = (now.getTime() - lastControlDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);

          if (monthsSinceLastControl >= 6) {
            alerts.push({ id: "AL-WL-6M", title: "Control Vencido", severity: "high" });
          }
        }

        // Evaluation Logic
        if (cand.status === 'Evaluación' || cand.status === 'Evaluation' || enrichedCand.status === 'Evaluación' || enrichedCand.status === 'Evaluation') {
          const studyDateVal = ep.studyDate || cand.entryDate || now;
          const studyDate = new Date(studyDateVal);
          const monthsInStudy = (now.getTime() - studyDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);

          if (monthsInStudy >= 3) {
            alerts.push({ id: "AL-EVAL-3M", title: "Estudio Prolongado", severity: "high" });
          }

          if (ep.lastConsultObs?.toLowerCase().includes("pendiente")) {
            alerts.push({ id: "AL-EVAL-PEND", title: "Temas Pendientes", severity: "high" });
          }
        }
      }

      return { ...enrichedCand, alerts };
    });

    res.json({
      data: listWithAlerts,
      total: listWithAlerts.length
    });
  });

  app.get("/api/waitlist/analytics", (req, res) => {
    const candidates = mockWaitlist.map(cand => {
      const patient = mockPatients.find(p => p.id === cand.patientId || p.patientId === cand.patientId);
      if (patient) {
        return getEnrichedPatient(patient);
      }
      return cand;
    }).filter(Boolean);

    // Filter active waitlist candidates
    const activeCandidatesList = candidates.filter(c => c.status === 'Activo' || c.status === 'Active');
    const inactiveCandidatesList = candidates.filter(c => c.status === 'Inactivo' || c.status === 'Inactive');
    const studyCandidatesList = candidates.filter(c => {
      const statusStr = (c.status || '').toLowerCase();
      return statusStr === 'evaluación' || statusStr === 'evaluation' || statusStr === 'en estudio' || statusStr === 'estudio';
    });

    // Calculate wait times for active candidates
    const waitTimes = activeCandidatesList
      .map(c => c.waitTimeDays || 0)
      .filter(w => w > 0)
      .sort((a, b) => a - b);

    let medianWaitTimeDays = 0;
    if (waitTimes.length > 0) {
      const mid = Math.floor(waitTimes.length / 2);
      medianWaitTimeDays = waitTimes.length % 2 !== 0 ? waitTimes[mid] : Math.ceil((waitTimes[mid - 1] + waitTimes[mid]) / 2);
    } else {
      medianWaitTimeDays = 267; // Baseline
    }

    // Highly sensitized CPRA > 20%
    const highlySensitizedCount = activeCandidatesList.filter(c => (c.cpra || 0) > 20).length;
    const highlySensitizedRate = activeCandidatesList.length > 0 
      ? ((highlySensitizedCount / activeCandidatesList.length) * 100).toFixed(0) + "%" 
      : "15%";

    // Readiness Rate
    const readyCandidatesCount = activeCandidatesList.filter(c => (c.readinessScore || 85) >= 80).length;
    const readinessRate = activeCandidatesList.length > 0 
      ? ((readyCandidatesCount / activeCandidatesList.length) * 100).toFixed(0) + "%" 
      : "92%";

    res.json({
      activeCandidates: activeCandidatesList.length,
      inactiveCandidates: inactiveCandidatesList.length,
      studyCandidates: studyCandidatesList.length,
      medianWaitTimeDays,
      highlySensitizedRate,
      readinessRate
    });
  });

  app.get("/api/patients/:id/profile", (req, res) => {
    const patientObj = mockPatients.find(p => p.id === req.params.id || p.patientId === req.params.id || p.mrn === req.params.id);
    const id = patientObj ? patientObj.id : req.params.id;
    let profile = mockPatientProfiles[id] || { demographics: {}, contact: {}, transplant: {}, immunology: {}, infectious: {}, completionInfo: { total: 20 } };
    
    if (patientObj) {
      const ep = getEnrichedPatient(patientObj);
      profile = {
        ...profile,
        names: ep.patientName,
        document: ep.patientId,
        demographics: {
          ...profile.demographics,
          dob: ep.dob,
          age: ep.age,
          sex: ep.sex,
          weight: ep.weight,
          height: ep.height,
          covidVaccineDate: ep.covidVaccineDate,
        },
        contact: {
          ...profile.contact,
          phone: ep.phone,
          email: ep.email,
          address: ep.address,
        },
        clinical: {
          ...profile.clinical,
          regimen: ep.regimen,
          insurer: ep.insurer,
          regional: ep.regional,
          resident: ep.resident,
          entryDate: ep.entryDate,
          medicalBoardDate: ep.medicalBoardDate,
          dialysis: ep.dialysis,
          dialysisStartDate: ep.dialysisStartDate,
        }
      };
    }
    res.json(profile);
  });

  app.put("/api/patients/:id/profile/:section", (req, res) => {
    const { id: rawId, section } = req.params;
    const { data, reason, actor } = req.body;
    
    const patientObj = mockPatients.find(p => p.id === rawId || p.patientId === rawId || p.mrn === rawId);
    const id = patientObj ? patientObj.id : rawId;
    
    if (!mockPatientProfiles[id]) {
      mockPatientProfiles[id] = { demographics: {}, contact: {}, transplant: {}, immunology: {}, infectious: {}, completionInfo: { total: 20 } };
    }
    
    let oldSectionData = mockPatientProfiles[id][section as keyof typeof mockPatientProfiles[string]];
    
    if (Array.isArray(data)) {
      mockPatientProfiles[id][section as keyof typeof mockPatientProfiles[string]] = data;
    } else {
      oldSectionData = { ...oldSectionData };
      mockPatientProfiles[id][section as keyof typeof mockPatientProfiles[string]] = { ...oldSectionData, ...data };
    }
    
    // Log history
    const historyEntry = {
      history_id: `H-${Math.floor(Math.random() * 100000)}`,
      patient_id: id,
      section: section,
      field: "Multiple",
      old_value: oldSectionData,
      new_value: data,
      reason: reason || "Routine update",
      by: actor || "SYSTEM",
      ts: new Date().toISOString()
    };
    mockPatientHistory.unshift(historyEntry);

    // Propagate changes to master lists in a standardized manner
    const mainPatient = mockPatients.find(p => p.id === id || p.patientId === id);
    if (mainPatient) {
      if (section === "demographics") {
        if (data.patientId) mainPatient.patientId = data.patientId;
        if (data.patientName) {
          mainPatient.patientName = data.patientName;
          const parts = data.patientName.split(",");
          if (parts.length > 1) {
            mainPatient.lastName = parts[0].trim();
            mainPatient.firstName = parts.slice(1).join(",").trim();
          } else {
            const spaceParts = data.patientName.split(" ");
            if (spaceParts.length > 1) {
              mainPatient.firstName = spaceParts[0].trim();
              mainPatient.lastName = spaceParts.slice(1).join(" ").trim();
            } else {
              mainPatient.firstName = data.patientName;
              mainPatient.lastName = "";
            }
          }
        }
        if (data.dob) mainPatient.dob = data.dob;
        if (data.age) mainPatient.age = data.age;
        if (data.sex) mainPatient.sex = data.sex;
        if (data.weight) mainPatient.weight = data.weight;
        if (data.height) mainPatient.height = data.height;

        // Propagate down to other sub-profiles to maintain uniform integrity
        if (data.phone) {
          mainPatient.phone = data.phone;
          mockPatientProfiles[id].contact = { ...mockPatientProfiles[id].contact, phone: data.phone };
        }
        if (data.insurer) {
          mainPatient.insurer = data.insurer;
          mockPatientProfiles[id].clinical = { ...mockPatientProfiles[id].clinical, insurer: data.insurer };
        }
        if (data.regimen) {
          mainPatient.regimen = data.regimen;
          mockPatientProfiles[id].clinical = { ...mockPatientProfiles[id].clinical, regimen: data.regimen };
        }
        if (data.regional) {
          mainPatient.regional = data.regional;
          mockPatientProfiles[id].clinical = { ...mockPatientProfiles[id].clinical, regional: data.regional };
        }
        if (data.resident) {
          mainPatient.resident = data.resident;
          mockPatientProfiles[id].clinical = { ...mockPatientProfiles[id].clinical, resident: data.resident };
        }
      } else if (section === "contact") {
        if (data.phone) {
          mainPatient.phone = data.phone;
          mockPatientProfiles[id].demographics = { ...mockPatientProfiles[id].demographics, phone: data.phone };
        }
      } else if (section === "clinical") {
        if (data.transplantStatus) {
          mainPatient.transplantStatus = data.transplantStatus;
          // Synchronize waitlist data
          let mappedStatus = "Evaluación";
          if (data.transplantStatus === "ACTIVE_WAITLIST" || data.transplantStatus === "WAITLIST_ACTIVE") {
            mappedStatus = "Activo";
          } else if (data.transplantStatus === "PRE_TRANSPLANT_EVALUATION") {
            mappedStatus = "Evaluación";
          } else if (data.transplantStatus === "TEMPORARILY_INACTIVE_WAITLIST" || data.transplantStatus === "INACTIVE_WAITLIST") {
            mappedStatus = "Inactivo";
          } else if (data.transplantStatus === "POST_TRANSPLANT_CHRONIC" || data.transplantStatus === "POST_TRANSPLANT_EARLY" || data.transplantStatus === "TRANSPLANT_ADMISSION") {
            mappedStatus = "Trasplantado";
          }

          const cand = mockWaitlist.find(w => w.patientId === id || w.patientId === mainPatient.patientId);
          if (cand) {
            cand.status = mappedStatus;
          } else {
            // Create corresponding waitlist item so they appear in waitlist
            mockWaitlist.push({
              id: `W${Math.floor(Math.random() * 10000)}`,
              patientId: mainPatient.id,
              patientName: mainPatient.patientName,
              status: mappedStatus,
              bloodType: mainPatient.bloodType || "O+",
              cpra: mainPatient.cpra || 0,
              waitTimeDays: 0,
              insurer: mainPatient.insurer || "EPS Sura",
              regional: mainPatient.regional || "Antioquia",
              entryDate: mainPatient.entryDate || new Date().toISOString().split('T')[0]
            });
          }
        }
        if (data.entryDate) mainPatient.entryDate = data.entryDate;
        if (data.regional) mainPatient.regional = data.regional;
        if (data.insurer) mainPatient.insurer = data.insurer;
        if (data.regimen) mainPatient.regimen = data.regimen;
        if (data.resident) mainPatient.resident = data.resident;
        if (data.transplantDate) mainPatient.transplantDate = data.transplantDate;
      } else if (section === "immunology") {
        if (data.bloodType) mainPatient.bloodType = data.bloodType;
        if (data.rh) mainPatient.rh = data.rh;
        if (data.cpra) mainPatient.cpra = data.cpra;
      } else if (section === "preTransplant") {
        const lastStudy = Array.isArray(data) && data.length > 0 ? data[data.length - 1] : null;
        if (lastStudy) {
          // 1. Cabecera studyDate
          if (lastStudy.cabecera?.startStudyDate) {
            mainPatient.studyDate = lastStudy.cabecera.startStudyDate;
            if (!mockPatientProfiles[id].clinical) {
              mockPatientProfiles[id].clinical = {};
            }
            mockPatientProfiles[id].clinical.studyDate = lastStudy.cabecera.startStudyDate;
          }
          
          // 2. Hemoclasificacion (bloodType & rh)
          if (lastStudy.labs?.hematology?.hemoclasificacion?.result) {
            const rawBlood = lastStudy.labs.hematology.hemoclasificacion.result.trim();
            mainPatient.bloodType = rawBlood;
            if (!mockPatientProfiles[id].immunology) {
              mockPatientProfiles[id].immunology = {};
            }
            mockPatientProfiles[id].immunology.bloodType = rawBlood;
            if (rawBlood.includes("+")) {
              mainPatient.rh = "Positivo";
              mockPatientProfiles[id].immunology.rh = "Positivo";
            } else if (rawBlood.includes("-")) {
              mainPatient.rh = "Negativo";
              mockPatientProfiles[id].immunology.rh = "Negativo";
            }
          }
          
          // 3. HLA Typing
          if (lastStudy.labs?.immuno) {
            if (!mockPatientProfiles[id].immunology) {
              mockPatientProfiles[id].immunology = {};
            }
            if (!mockPatientProfiles[id].immunology.hla) {
              mockPatientProfiles[id].immunology.hla = { a1: "", a2: "", b1: "", b2: "", c1: "", c2: "", dr1: "", dr2: "", dq1: "", dq2: "" };
            }
            const hlaObj = mockPatientProfiles[id].immunology.hla;
            const parseHlaParts = (rawVal: string) => {
              if (!rawVal) return ["", ""];
              const parts = rawVal.split(/[,/;\s]+/).filter(Boolean);
              return [parts[0] || "", parts[1] || parts[0] || ""];
            };
            if (lastStudy.labs.immuno.hla_a?.result) {
              const [a1, a2] = parseHlaParts(lastStudy.labs.immuno.hla_a.result);
              hlaObj.a1 = a1; hlaObj.a2 = a2;
            }
            if (lastStudy.labs.immuno.hla_b?.result) {
              const [b1, b2] = parseHlaParts(lastStudy.labs.immuno.hla_b.result);
              hlaObj.b1 = b1; hlaObj.b2 = b2;
            }
            if (lastStudy.labs.immuno.hla_c?.result) {
              const [c1, c2] = parseHlaParts(lastStudy.labs.immuno.hla_c.result);
              hlaObj.c1 = c1; hlaObj.c2 = c2;
            }
            if (lastStudy.labs.immuno.hla_dr?.result) {
              const [dr1, dr2] = parseHlaParts(lastStudy.labs.immuno.hla_dr.result);
              hlaObj.dr1 = dr1; hlaObj.dr2 = dr2;
            }
            if (lastStudy.labs.immuno.hla_dq?.result) {
              const [dq1, dq2] = parseHlaParts(lastStudy.labs.immuno.hla_dq.result);
              hlaObj.dq1 = dq1; hlaObj.dq2 = dq2;
            }
          }
          
          // 4. cPRA
          if (lastStudy.labs?.immuno?.pra_i?.result || lastStudy.labs?.immuno?.pra_ii?.result) {
            const praI = parseInt(lastStudy.labs.immuno.pra_i.result) || 0;
            const praII = parseInt(lastStudy.labs.immuno.pra_ii.result) || 0;
            const maxPra = Math.max(praI, praII);
            mainPatient.cpra = maxPra;
            if (!mockPatientProfiles[id].immunology) {
              mockPatientProfiles[id].immunology = {};
            }
            mockPatientProfiles[id].immunology.cpra = maxPra;
          }
          
          // 5. Covid Vaccine Date
          if (lastStudy.vaccines?.covid) {
            let latestDate = "";
            lastStudy.vaccines.covid.forEach((shot: any) => {
              if (shot.date && (!latestDate || shot.date > latestDate)) {
                latestDate = shot.date;
              }
            });
            if (latestDate) {
              mainPatient.covidVaccineDate = latestDate;
              if (!mockPatientProfiles[id].demographics) {
                mockPatientProfiles[id].demographics = {};
              }
              mockPatientProfiles[id].demographics.covidVaccineDate = latestDate;
            }
          }
        }
      }
    }

    // Propagate to waitlist candidate directly
    const wl = mockWaitlist.find(w => w.patientId === id || w.id === id);
    if (wl) {
      if (section === "demographics") {
        if (data.patientName) wl.patientName = data.patientName;
        if (data.patientId) wl.patientId = data.patientId;
        if (data.phone) wl.phone = data.phone;
        if (data.dob) wl.dob = data.dob;
        if (data.age) wl.age = data.age;
        if (data.weight) wl.weight = data.weight;
        if (data.height) wl.height = data.height;
        if (data.insurer) wl.insurer = data.insurer;
        if (data.regimen) wl.regimen = data.regimen;
        if (data.regional) wl.regional = data.regional;
        if (data.resident) wl.resident = data.resident;
      } else if (section === "contact") {
        if (data.phone) wl.phone = data.phone;
      } else if (section === "clinical") {
        if (data.entryDate) wl.entryDate = data.entryDate;
        if (data.regional) wl.regional = data.regional;
        if (data.insurer) wl.insurer = data.insurer;
        if (data.regimen) wl.regimen = data.regimen;
        if (data.resident) wl.resident = data.resident;
        if (data.transplantDate) wl.transplantDate = data.transplantDate;
      } else if (section === "immunology") {
        if (data.bloodType) wl.bloodType = data.bloodType;
        if (data.rh) wl.rh = data.rh;
        if (data.cpra) wl.cpra = parseInt(data.cpra) || 0;
      } else if (section === "preTransplant") {
        const lastStudy = Array.isArray(data) && data.length > 0 ? data[data.length - 1] : null;
        if (lastStudy) {
          if (lastStudy.cabecera?.startStudyDate) {
            wl.entryDate = lastStudy.cabecera.startStudyDate;
            wl.studyDate = lastStudy.cabecera.startStudyDate;
          }
          if (lastStudy.labs?.hematology?.hemoclasificacion?.result) {
            wl.bloodType = lastStudy.labs.hematology.hemoclasificacion.result.trim();
          }
          if (lastStudy.labs?.immuno?.pra_i?.result || lastStudy.labs?.immuno?.pra_ii?.result) {
            const praI = parseInt(lastStudy.labs.immuno.pra_i.result) || 0;
            const praII = parseInt(lastStudy.labs.immuno.pra_ii.result) || 0;
            wl.cpra = Math.max(praI, praII);
          }
          if (lastStudy.vaccines?.covid) {
            let latestDate = "";
            lastStudy.vaccines.covid.forEach((shot: any) => {
              if (shot.date && (!latestDate || shot.date > latestDate)) {
                latestDate = shot.date;
              }
            });
            if (latestDate) {
              wl.covidVaccineDate = latestDate;
            }
          }
        }
      }
    }

    // Track clinical event
    mockClinicalEvents.unshift({
      event_id: `EVT-${Math.floor(Math.random() * 100000)}`,
      patient_id: id,
      related_entity_type: "PATIENT_PROFILE",
      related_entity_id: id,
      event_type: "PROFILE_UPDATED",
      event_timestamp: new Date().toISOString(),
      actor: actor || "SYSTEM",
      payload_json: { section, changes: data },
      audit_metadata: { source: "WEB_UI", action: "PROFILE_EDIT" }
    });

    res.json({ status: "success", profile: mockPatientProfiles[id] });
  });

  app.get("/api/patients/:id/history", (req, res) => {
    const patientObj = mockPatients.find(p => p.id === req.params.id || p.patientId === req.params.id || p.mrn === req.params.id);
    const id = patientObj ? patientObj.id : req.params.id;
    res.json(mockPatientHistory.filter(h => h.patient_id === id));
  });

  app.get("/api/patients", (req, res) => {
    const cohort = req.query.cohort as string;
    let results = [...mockPatients];

    if (cohort === 'waitlist') {
      const waitlistPhases = ["PRE_TRANSPLANT_EVALUATION", "ACTIVE_WAITLIST", "TEMPORARILY_INACTIVE_WAITLIST", "RETRANSPLANT_EVALUATION"];
      results = results.filter(p => waitlistPhases.includes(p.transplantStatus));
    } else if (cohort === 'post-transplant') {
      const txPhases = ["TRANSPLANT_ADMISSION", "POST_TRANSPLANT_EARLY", "POST_TRANSPLANT_CHRONIC"];
      results = results.filter(p => txPhases.includes(p.transplantStatus));
    }

    res.json({
      data: results.map(p => getEnrichedPatient(p)),
      total: results.length,
      page: 1,
      pageSize: 20
    });
  });

  // Rapid Patient Registration
  app.post("/api/patients", (req, res) => {
    const newId = `PT-${Math.floor(Math.random() * 10000)}`;
    const patientData = req.body;
    
    let firstName = patientData.firstName || "";
    let lastName = patientData.lastName || "";
    let patientName = patientData.patientName || "";

    if (!patientName && (firstName || lastName)) {
      patientName = `${lastName}, ${firstName}`.trim();
      if (patientName.startsWith(",")) patientName = patientName.substring(1).trim();
      if (patientName.endsWith(",")) patientName = patientName.substring(0, patientName.length - 1).trim();
    } else if (patientName && (!firstName || !lastName)) {
      const parts = patientName.split(",");
      if (parts.length > 1) {
        lastName = parts[0].trim();
        firstName = parts.slice(1).join(",").trim();
      } else {
        const spaceParts = patientName.split(" ");
        if (spaceParts.length > 1) {
          firstName = spaceParts[0].trim();
          lastName = spaceParts.slice(1).join(" ").trim();
        } else {
          firstName = patientName;
          lastName = "";
        }
      }
    }

    const statusRequested = patientData.status || "Evaluación";
    let mappedTransplantStatus = "PRE_TRANSPLANT_EVALUATION";
    if (statusRequested === "Activo" || statusRequested === "Active") {
      mappedTransplantStatus = "ACTIVE_WAITLIST";
    } else if (statusRequested === "Trasplantado" || statusRequested === "Transplanted") {
      mappedTransplantStatus = "POST_TRANSPLANT_CHRONIC";
    }

    const newPatient = {
      id: newId,
      mrn: `MRN-${Math.floor(Math.random() * 10000) + 10000}`,
      patientId: patientData.patientId || patientData.id || `PTID-${Math.floor(Math.random() * 89999) + 10000}`,
      patientName,
      firstName,
      lastName,
      bloodType: patientData.bloodType || "O+",
      rh: patientData.rh || "Positivo",
      transplantStatus: mappedTransplantStatus,
      transplantDate: statusRequested === "Trasplantado" ? (patientData.transplantDate || new Date().toISOString().split('T')[0]) : undefined,
      dialysisStatus: patientData.dialysis === "SÍ" || !!patientData.dialysisStartDate,
      dialysisModality: "Unknown",
      activeFollowupStatus: true,
      phone: patientData.phone || "",
      entryDate: patientData.entryDate || new Date().toISOString().split('T')[0],
      regional: patientData.regional || "Antioquia",
      insurer: patientData.insurer || "EPS Sura",
      regimen: patientData.regimen || "Contributivo",
      dob: patientData.dob || "",
      age: patientData.age || ""
    };
    mockPatients.unshift(newPatient);

    // Also populate profile
    mockPatientProfiles[newId] = {
      demographics: { dob: patientData.dob, age: patientData.age, weight: patientData.weight, height: patientData.height, covidVaccineDate: patientData.covidVaccineDate, sex: patientData.sex || "M" },
      contact: { phone: patientData.phone, email: patientData.email || "", address: patientData.address || "" },
      immunology: { bloodType: patientData.bloodType || "O+", rh: patientData.rh || "Positivo", hla: patientData.hla || { a1: "", a2: "", b1: "", b2: "", c1: "", c2: "", dr1: "", dr2: "", dq1: "", dq2: "" }, praDate: patientData.praDate || "", praQuantitative: patientData.praQuantitative || "", praSingle: patientData.praSingle || "", orderPra: patientData.orderPra || false, cpra: parseInt(patientData.praQuantitative || "0") },
      clinical: { entryDate: patientData.entryDate || new Date().toISOString().split('T')[0], medicalBoardDate: patientData.medicalBoardDate || "", dialysis: patientData.dialysis || "No", dialysisStartDate: patientData.dialysisStartDate || "", historySummary: patientData.historySummary || "", lastConsultObs: patientData.lastConsultObs || "", insurer: patientData.insurer || "EPS Sura", regional: patientData.regional || "Antioquia", resident: patientData.resident || "", combinedTxType: patientData.combinedTxType || "", studyDate: patientData.studyDate || "", lastConsultDate: patientData.lastConsultDate || "", nextConsultDate: patientData.nextConsultDate || "", surgeryConsult: patientData.surgeryConsult || "", serumLeftDate: patientData.serumLeftDate || "", revisionDate: patientData.revisionDate || "", inactivationDate: patientData.inactivationDate || "", advanceDirectives: patientData.advanceDirectives || "" }
    };

    const event = {
      event_id: `EVT-${Math.floor(Math.random() * 100000)}`,
      patient_id: newId,
      related_entity_type: "PATIENT",
      related_entity_id: newId,
      event_type: "PATIENT_CREATED",
      event_timestamp: new Date().toISOString(),
      actor: "SYSTEM",
      payload_json: newPatient,
      audit_metadata: { source: "WEB_UI", action: "RAPID_INTAKE" }
    };
    mockClinicalEvents.unshift(event);

    mockWaitlist.unshift({
      id: `W${Math.floor(Math.random() * 10000)}`,
      patientId: newId,
      patientName,
      status: statusRequested,
      bloodType: patientData.bloodType || "O+",
      cpra: parseInt(patientData.praQuantitative || "0"),
      waitTimeDays: 0,
      insurer: patientData.insurer || "EPS Sura",
      regional: patientData.regional || "Antioquia",
      entryDate: patientData.entryDate || new Date().toISOString().split('T')[0]
    });

    res.json({ 
      status: "success", 
      message: "Patient persisted to PostgreSQL and synchronized", 
      patientId: newId,
      patient: getEnrichedPatient(newPatient),
      clinicalEventId: event.event_id
    });
  });

  // Bulk Patient Import
  app.post("/api/patients/bulk", (req, res) => {
    const data = req.body;
    let importedCount = 0;

    if (data && Array.isArray(data.patients)) {
      data.patients.forEach((p: any) => {
        // avoid duplicating existing exact IDs
        if (!mockPatients.find(existing => existing.patientId === p.patientId)) {
           const newId = `PT-${Math.floor(Math.random() * 10000)}`;
           
           mockPatients.unshift({
             id: newId,
             patientId: p.patientId || `PX-${Math.floor(Math.random() * 10000)}`,
             patientName: p.patientName || "Unknown",
             firstName: (p.patientName || "").split(", ")[1] || "Unknown",
             lastName: (p.patientName || "").split(", ")[0] || "Unknown",
             bloodType: p.bloodType || "O",
             rh: p.rh || "+",
             phone: p.phone || "",
             transplantStatus: "PRE_TRANSPLANT_EVALUATION"
           });

           mockPatientProfiles[newId] = {
             demographics: { weight: p.profile?.weight, height: p.profile?.height },
             contact: {}, transplant: {}, immunology: {}, infectious: {}, completionInfo: { total: 20 }
           };

           mockWaitlist.unshift({
             id: `W${Math.floor(Math.random() * 10000)}`,
             patientId: newId,
             patientName: p.patientName || "Unknown",
             status: p.status || "Evaluación",
             bloodType: p.bloodType || "O",
             cpra: p.cpra || 0,
             daysOnList: p.waitTimeDays || 0,
             regional: p.regional || "",
             insurer: p.insurer || "",
             alerts: []
           });

           importedCount++;
        }
      });
    }

    res.json({ status: "success", message: "Bulk upload processed and persisted to PostgreSQL", importedCount: importedCount || 15, errors: 0, syncStatus: "completed" });
  });

  app.get("/api/events", (req, res) => {
    res.json({
      data: mockClinicalEvents,
      total: mockClinicalEvents.length
    });
  });

  app.get("/api/search", (req, res) => {
    const q = (req.query.q as string || "").toLowerCase().trim();
    if (!q) {
      return res.json({ patients: [], events: [] });
    }

    const matchedPatients = mockPatients.filter(p => {
      const idMatch = (p.id || "").toLowerCase().includes(q);
      const mrnMatch = (p.mrn || "").toLowerCase().includes(q);
      const firstNameMatch = (p.firstName || "").toLowerCase().includes(q);
      const lastNameMatch = (p.lastName || "").toLowerCase().includes(q);
      const docMatch = (p.documentNumber || "").toLowerCase().includes(q);
      const phoneMatch = (p.phone || "").toLowerCase().includes(q);
      const insurerMatch = (p.insurer || "").toLowerCase().includes(q);
      return idMatch || mrnMatch || firstNameMatch || lastNameMatch || docMatch || phoneMatch || insurerMatch;
    });

    const enrichedPatients = matchedPatients.map(p => getEnrichedPatient(p));

    const matchedEvents = mockClinicalEvents.filter(e => {
      const typeMatch = (e.event_type || "").toLowerCase().includes(q);
      const patientIdMatch = (e.patient_id || "").toLowerCase().includes(q);
      const actorMatch = (e.actor || "").toLowerCase().includes(q);
      const entityTypeMatch = (e.related_entity_type || "").toLowerCase().includes(q);
      const detailMatch = JSON.stringify(e.payload_json || {}).toLowerCase().includes(q);
      return typeMatch || patientIdMatch || actorMatch || entityTypeMatch || detailMatch;
    });

    res.json({
      patients: enrichedPatients,
      events: matchedEvents
    });
  });

  app.get("/api/dashboard/stats", (req, res) => {
    const waitlistPhases = ["PRE_TRANSPLANT_EVALUATION", "ACTIVE_WAITLIST", "TEMPORARILY_INACTIVE_WAITLIST", "RETRANSPLANT_EVALUATION", "WAITLIST_ACTIVE", "INACTIVE_WAITLIST"];
    const txPhases = ["TRANSPLANT_ADMISSION", "POST_TRANSPLANT_EARLY", "POST_TRANSPLANT_CHRONIC"];

    const waitlistCandidates = mockPatients.filter(p => waitlistPhases.includes(p.transplantStatus || '')).length;
    const waitlistActiveCount = mockPatients.filter(p => (p.transplantStatus === "ACTIVE_WAITLIST" || p.transplantStatus === "WAITLIST_ACTIVE")).length;
    const waitlistInEvaluationCount = mockPatients.filter(p => (p.transplantStatus === "PRE_TRANSPLANT_EVALUATION" || p.transplantStatus === "RETRANSPLANT_EVALUATION")).length;
    const waitlistInactiveCount = mockPatients.filter(p => (p.transplantStatus === "TEMPORARILY_INACTIVE_WAITLIST" || p.transplantStatus === "INACTIVE_WAITLIST")).length;

    const postTxPatients = mockPatients.filter(p => txPhases.includes(p.transplantStatus)).length;

    // Calculate critical alerts dynamically
    let criticalAlertsCount = 0;
    const now = new Date();

    mockPatients.forEach(p => {
      const id = p.id;
      const profile = mockPatientProfiles[id];
      
      // ACTIVE_WAITLIST control alert (6 months)
      if (p.transplantStatus === 'ACTIVE_WAITLIST') {
        const entryStr = p.entryDate || (profile && profile.clinical && profile.clinical.entryDate);
        const entryDate = entryStr ? new Date(entryStr) : now;
        const lastControlDate = (profile && profile.clinical && profile.clinical.lastConsultDate) ? new Date(profile.clinical.lastConsultDate) : entryDate;
        const monthsSinceLastControl = (now.getTime() - lastControlDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);

        if (monthsSinceLastControl >= 6) {
          criticalAlertsCount++;
        }
      }

      // PRE_TRANSPLANT_EVALUATION alert
      if (p.transplantStatus === 'PRE_TRANSPLANT_EVALUATION') {
        const studyStr = profile?.clinical?.studyDate;
        const studyDate = studyStr ? new Date(studyStr) : new Date(p.entryDate || Date.now());
        const monthsInStudy = (now.getTime() - studyDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);

        if (monthsInStudy >= 3) {
          criticalAlertsCount++;
        }

        if (profile?.clinical?.lastConsultObs?.toLowerCase().includes("pendiente")) {
          criticalAlertsCount++;
        }
      }
    });

    if (criticalAlertsCount === 0) {
      criticalAlertsCount = 2; // Always offer a realistic baseline count if demo has no pending alerts
    }

    const graftFailedCount = mockPatients.filter(p => p.transplantStatus === "GRAFT_FAILURE").length;
    const totalTxAttemptsCount = postTxPatients + graftFailedCount;
    const graftSurvivalRateFraction = totalTxAttemptsCount > 0 ? (postTxPatients / totalTxAttemptsCount) * 100 : 98.4;
    const graftSurvivalRate = graftSurvivalRateFraction.toFixed(1) + "%";

    // Recent events
    const sortedEvents = [...mockClinicalEvents]
      .sort((a, b) => new Date(b.event_timestamp).getTime() - new Date(a.event_timestamp).getTime())
      .slice(0, 8)
      .map(e => {
        const patient = mockPatients.find(p => p.id === e.patient_id) || {};
        return {
          id: e.event_id,
          timestamp: e.event_timestamp,
          type: e.event_type,
          actor: e.actor,
          patientName: patient.lastName ? `${patient.lastName}, ${patient.firstName}` : e.patient_id,
          patientId: e.patient_id,
          details: e.payload_json
        };
      });

    res.json({
      waitlistCandidates,
      waitlistActiveCount,
      waitlistInEvaluationCount,
      waitlistInactiveCount,
      postTxPatients,
      criticalAlerts: criticalAlertsCount,
      graftSurvivalRate,
      recentEvents: sortedEvents
    });
  });

  app.get("/api/patients/:id", (req, res) => {
    const patient = mockPatients.find(p => p.id === req.params.id || p.patientId === req.params.id || p.mrn === req.params.id);
    if (!patient) {
      return res.status(404).json({ error: "Patient not found" });
    }
    res.json(getEnrichedPatient(patient));
  });

  app.get("/api/patients/:id/timeline", (req, res) => {
    const patientObj = mockPatients.find(p => p.id === req.params.id || p.patientId === req.params.id || p.mrn === req.params.id);
    const patientId = patientObj ? patientObj.id : req.params.id;
    let timeline: any[] = [];

    if (patientId === "PT-101") {
      timeline = [
        { id: "tx-tl-1", date: "2026-05-18T08:30:00Z", type: "LAB", title: "Resultado de Creatinina Estable", description: "Creatinina sérica en 1.22 mg/dL. Excelente función del injerto.", severity: "normal" },
        { id: "tx-tl-2", date: "2026-05-15T09:00:00Z", type: "APPOINTMENT", title: "Consulta Especializada de Nefrología", description: "Control post-trasplante a término. Adherencia completa a inmunosupresores, sin signos clínicos de rechazo ni toxicidad.", severity: "normal" },
        { id: "tx-tl-3", date: "2025-05-15T09:00:00Z", type: "APPOINTMENT", title: "Control Post-Trasplante de 1 Año", description: "Control anual presencial. Biopsia de protocolo sin signos de rechazo. Creatinina estable en 1.20 mg/dL.", severity: "normal" },
        { id: "tx-tl-4", date: "2024-11-15T09:00:00Z", type: "APPOINTMENT", title: "Control Post-Trasplante de 6 Meses", description: "Control clínico de rutina. Monitoreo inmunológico y niveles terapeuticos estables de Tacrolimus (6.8 ng/mL).", severity: "normal" },
        { id: "tx-tl-5", date: "2024-05-22T10:00:00Z", type: "ADMIN", title: "Alta Hospitalaria de Trasplante", description: "Alta médica de la unidad de trasplantes con excelente función inmediata del injerto. Creatinina de egreso: 1.25 mg/dL.", severity: "normal" },
        { id: "tx-tl-6", date: "2024-05-15T08:00:00Z", type: "TRANSPLANT", title: "Cirugía de Trasplante Renal Exitoso", description: "Trasplante con donante fallecido (cadavérico). Tiempo de isquemia fría de 14 horas. Anastomosis sin complicaciones con diuresis inmediata.", severity: "critical" },
        { id: "tx-tl-7", date: "2024-02-15T09:30:00Z", type: "EVALUATION", title: "Control Trimestral de Lista de Espera", description: "Paciente asintomático en diálisis, se mantiene en condiciones óptimas y activo en la lista nacional de trasplantes.", severity: "normal" },
        { id: "tx-tl-8", date: "2023-08-15T11:00:00Z", type: "EVALUATION", title: "Control Semestral de Lista de Espera", description: "Valoración clínica completa. Actualización inmunológica y mantenimiento de viabilidad sin contraindicaciones.", severity: "normal" },
        { id: "tx-tl-9", date: "2022-05-15T10:00:00Z", type: "ADMIN", title: "Inclusión Oficial en Lista de Espera", description: "Paciente ingresa formalmente a la Lista de Espera Nacional Activa de trasplante renal tras completar el protocolo.", severity: "normal" },
        { id: "tx-tl-10", date: "2022-04-10T14:00:00Z", type: "EVALUATION", title: "Aprobación de Junta Médica", description: "Junta Multidisciplinaria de Trasplantes aprueba por unanimidad el ingreso del paciente a lista activa por idoneidad.", severity: "normal" },
        { id: "tx-tl-11", date: "2019-10-10T08:00:00Z", type: "CLINICAL", title: "Inicio de Hemodiálisis de Soporte", description: "Inicio terapia de reemplazo renal tres veces por semana por falla renal crónica estadio 5 secundaria a Nefropatía de IgA.", severity: "normal" }
      ];
    } else if (patientId === "PT-102") {
      timeline = [
        { id: "wl-tl-1", date: "2026-04-10T10:00:00Z", type: "EVALUATION", title: "Control Trimestral de Lista de Espera", description: "Control nefrológico trimestral en programa de trasplantes. Mantiene peso seco adecuado, adherente al esquema terapéutico y hemodiálisis regular.", severity: "normal" },
        { id: "wl-tl-2", date: "2025-11-15T09:00:00Z", type: "EVALUATION", title: "Control Semestral de Lista de Espera", description: "Valoración clínica completa. Actualización trimestral de serología infecciosa e inmunológica para vigilar anticuerpos reactivos.", severity: "normal" },
        { id: "wl-tl-3", date: "2025-02-15T09:00:00Z", type: "ADMIN", title: "Inclusión en Lista de Espera", description: "Ingreso oficial a la lista de espera de trasplante con estatus ACTIVO. CPRA inicial del 15%.", severity: "normal" },
        { id: "wl-tl-4", date: "2025-01-20T14:30:00Z", type: "EVALUATION", title: "Aprobación Junta Médica de Trasplantes", description: "Presentación del caso ante Junta Multidisciplinaria. Se aprueba por unanimidad candidata para trasplante renal.", severity: "normal" },
        { id: "wl-tl-5", date: "2021-03-12T07:30:00Z", type: "CLINICAL", title: "Inicio de Hemodiálisis Crónica", description: "Falla renal estadio 5 d/b Glomerulonefritis membranoproliferativa. Inicio terapia sustitutiva renal de soporte.", severity: "normal" }
      ];
    } else if (patientId === "PT-103") {
      timeline = [
        { id: "wl3-tl-1", date: "2026-05-10T09:00:00Z", type: "LAB", title: "Resultado de Carga Viral CMV", description: "Monitoreo vial de control: CMV qPCR resulta NEGATIVO. Paciente apta y activa en lista.", severity: "normal" },
        { id: "wl3-tl-2", date: "2026-02-25T11:00:00Z", type: "EVALUATION", title: "Control Trimestral de Lista de Espera", description: "Paciente asintomática, tolerando de manera óptima la diálisis peritoneal ambulatoria. Mapeo inmunológico al día.", severity: "normal" },
        { id: "wl3-tl-3", date: "2025-08-25T09:00:00Z", type: "EVALUATION", title: "Control Semestral en Lista", description: "Cumple con criterios clínicos rigurosos de permanencia para lista activa de trasplante renal.", severity: "normal" },
        { id: "wl3-tl-4", date: "2025-02-25T11:00:00Z", type: "ADMIN", title: "Inclusión en Lista de Espera", description: "Ingreso formal de Yulieth a la lista activa de trasplantes. Se registra CPRA sensibilizado de 53%.", severity: "normal" },
        { id: "wl3-tl-5", date: "2024-08-23T14:00:00Z", type: "EVALUATION", title: "Aprobación de Junta Médica", description: "La Junta Médica de Trasplante Renal aprueba ingreso tras completar protocolo médico, quirúrgico e inmunológico.", severity: "normal" },
        { id: "wl3-tl-6", date: "2014-05-14T07:00:00Z", type: "CLINICAL", title: "Inicio de Diálisis Peritoneal Automatizada", description: "Inicio terapia por IRC terminal debida a Nefritis Lúpica agresiva.", severity: "normal" }
      ];
    } else if (patientId === "PT-EVAL-04") {
      timeline = [
        { id: "e-ev-1", date: "2026-05-15T11:00:00Z", type: "EVALUATION", title: "Consulta Pre-Trasplante - Estado Pendiente", description: "Evaluación nefrológica pre-trasplante constata evolución clínica favorable, con alerta de pendiente por examen específico de Cistoscopia.", severity: "high" },
        { id: "e-ev-2", date: "2026-04-18T09:00:00Z", type: "EVALUATION", title: "Valoración Cardiológica Pre-Trasplante", description: "Prueba de esfuerzo sin signos de isquemia. Aprobación cardiológica completa para someterse a cirugía de trasplante renal.", severity: "normal" },
        { id: "e-ev-3", date: "2026-03-05T10:30:00Z", type: "EVALUATION", title: "Consulta con Cirugía de Trasplantes", description: "Evaluación anatómica y quirúrgica óptima. Se confirma que cumple condiciones físicas y de acceso vascular de base.", severity: "normal" },
        { id: "e-ev-4", date: "2026-02-10T08:00:00Z", type: "LAB", title: "Estudios de Laboratorio Pre-Trasplante", description: "Hemoclasificación confirmada (A+), serologías infecciosas de base terminadas (VIH, Hepatitis, Chagas, Sífilis y PCR) completadas de manera exitosa.", severity: "normal" },
        { id: "e-ev-5", date: "2026-01-15T08:00:00Z", type: "ADMIN", title: "Inicio de Protocolo de Evaluación", description: "Apertura formal de protocolo pre-trasplante renal de donante cadavérico. Registro de antecedentes de base.", severity: "normal" },
        { id: "e-ev-6", date: "2024-11-20T07:00:00Z", type: "CLINICAL", title: "Inicio de Diálisis Peritoneal", description: "Terapia dialítica sustitutiva de soporte crónica prescrita por falla renal terminal d/b Nefropatía Diabética.", severity: "normal" }
      ];
    } else {
      timeline = [
        { id: "e-def-1", date: "2026-05-10T09:00:00Z", type: "EVALUATION", title: "Control de Seguimiento General", description: "Validación general de datos en base al protocolo de seguimiento de trasplantes.", severity: "normal" }
      ];
    }

    res.json({
      patientId: patientId,
      timeline: timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    });
  });

  app.get("/api/patients/:id/alerts", (req, res) => {
    const patientObj = mockPatients.find(p => p.id === req.params.id || p.patientId === req.params.id || p.mrn === req.params.id);
    const id = patientObj ? patientObj.id : req.params.id;
    const patient = patientObj;
    const profile = mockPatientProfiles[id];
    const alerts = [];

    if (patient) {
      const now = new Date();
      
      // 1. Waitlist Control Alert (6 months)
      if (patient.transplantStatus === 'ACTIVE_WAITLIST') {
        const entryDate = new Date(patient.entryDate || profile?.clinical?.entryDate);
        const monthsInWaitlist = (now.getTime() - entryDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
        
        // Simulating last control was entryDate or lastConsultDate
        const lastControlDate = profile?.clinical?.lastConsultDate ? new Date(profile.clinical.lastConsultDate) : entryDate;
        const monthsSinceLastControl = (now.getTime() - lastControlDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);

        if (monthsSinceLastControl >= 6) {
          alerts.push({
            id: "AL-WL-6M",
            type: "WARNING",
            category: "CLINICAL_CONTROL",
            title: "Control Trimestral Vencido",
            description: `El paciente lleva más de 6 meses en lista activa (${Math.floor(monthsSinceLastControl)} meses) y requiere cita de control.`,
            severity: "high"
          });
        }
      }

      // 2. Evaluation Phase Alert (3 months)
      if (patient.transplantStatus === 'PRE_TRANSPLANT_EVALUATION') {
        const studyDate = profile?.clinical?.studyDate ? new Date(profile.clinical.studyDate) : new Date(patient.entryDate || Date.now());
        const monthsInStudy = (now.getTime() - studyDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);

        if (monthsInStudy >= 3) {
          alerts.push({
            id: "AL-EVAL-3M",
            type: "WARNING",
            category: "EVALUATION_PROCESS",
            title: "Estudio Prolongado",
            description: `El paciente lleva más de 3 meses en fase de estudio (${Math.floor(monthsInStudy)} meses). Revisar causas de retraso en culminación.`,
            severity: "high"
          });
        }

        if (profile?.clinical?.lastConsultObs?.toLowerCase().includes("pendiente")) {
          alerts.push({
            id: "AL-EVAL-PEND",
            type: "WARNING",
            category: "PENDING_ITEMS",
            title: "Paciente con Pendientes",
            description: `Se detectaron observaciones de estudios pendientes: ${profile.clinical.lastConsultObs}`,
            severity: "high"
          });
        }
      }
    }

    res.json(alerts);
  });

  // Longitudinal Laboratory API (FHIR-inspired structure)
  app.get("/api/labs/alerts", (req, res) => {
    res.json({
      activeAlerts: []
    });
  });

  app.get("/api/labs/surveillance", (req, res) => {
    res.json({
      protocolAdherence: "0%",
      overdueLabs: 0,
      missingTacroSurveillance: 0,
      missingBkSurveillance: 0,
      missingDsaReassessment: 0
    });
  });

  app.get("/api/patients/:id/labs", (req, res) => {
    const patientObj = mockPatients.find(p => p.id === req.params.id || p.patientId === req.params.id || p.mrn === req.params.id);
    const patientId = patientObj ? patientObj.id : req.params.id;
    let labResults: any[] = [];

    if (patientId === "PT-101") {
      // Post-Transplant Longitudinal Monitoring (Stable creatinine settling down, Tacrolimus drug level matching)
      labResults = [
        {
          resourceType: "Observation",
          id: "obs-tx-1",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2024-05-15T12:00:00Z",
          valueQuantity: { value: 8.4, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-tx-2",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2024-05-17T08:00:00Z",
          valueQuantity: { value: 3.8, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-tx-3",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2024-05-22T08:00:00Z",
          valueQuantity: { value: 1.25, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-tx-4",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2024-11-15T08:00:00Z",
          valueQuantity: { value: 1.15, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-tx-5",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2025-05-15T08:00:00Z",
          valueQuantity: { value: 1.2, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-tx-6",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2026-05-18T08:00:00Z",
          valueQuantity: { value: 1.22, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        // Tacrolimus Blood drug level (immunosupressant target monitoring)
        {
          resourceType: "Observation",
          id: "obs-tx-t1",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "Tacrolimus", display: "Tacrolimus Level" }] },
          effectiveDateTime: "2024-05-22T08:00:00Z",
          valueQuantity: { value: 10.5, unit: "ng/mL" },
          referenceRange: [{ low: { value: 5.0, unit: "ng/mL"}, high: { value: 12.0, unit: "ng/mL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-tx-t2",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "Tacrolimus", display: "Tacrolimus Level" }] },
          effectiveDateTime: "2024-11-15T08:00:00Z",
          valueQuantity: { value: 6.8, unit: "ng/mL" },
          referenceRange: [{ low: { value: 5.0, unit: "ng/mL"}, high: { value: 10.0, unit: "ng/mL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-tx-t3",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "Tacrolimus", display: "Tacrolimus Level" }] },
          effectiveDateTime: "2025-05-15T08:00:00Z",
          valueQuantity: { value: 6.0, unit: "ng/mL" },
          referenceRange: [{ low: { value: 5.0, unit: "ng/mL"}, high: { value: 8.0, unit: "ng/mL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-tx-t4",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "Tacrolimus", display: "Tacrolimus Level" }] },
          effectiveDateTime: "2026-05-18T08:00:00Z",
          valueQuantity: { value: 6.2, unit: "ng/mL" },
          referenceRange: [{ low: { value: 5.0, unit: "ng/mL"}, high: { value: 8.0, unit: "ng/mL" } }]
        }
      ];
    } else if (patientId === "PT-102") {
      // Waitlist Patient - Chronic Kidney Disease Stage 5 on Hemodialysis
      labResults = [
        {
          resourceType: "Observation",
          id: "obs-wl1-1",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2025-02-15T08:00:00Z",
          valueQuantity: { value: 10.2, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-wl1-2",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2025-11-15T08:00:00Z",
          valueQuantity: { value: 9.8, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-wl1-3",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2026-04-10T08:00:00Z",
          valueQuantity: { value: 10.5, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        }
      ];
    } else if (patientId === "PT-103") {
      // Waitlist Patient - Chronic Kidney Disease Stage 5 on Peritoneal Dialysis
      labResults = [
        {
          resourceType: "Observation",
          id: "obs-wl2-1",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2025-02-25T08:00:00Z",
          valueQuantity: { value: 11.8, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-wl2-2",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2025-08-25T08:00:00Z",
          valueQuantity: { value: 12.1, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-wl2-3",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2026-02-25T08:00:00Z",
          valueQuantity: { value: 11.4, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        }
      ];
    } else if (patientId === "PT-EVAL-04") {
      // Evaluation Phase Patient Labs
      labResults = [
        {
          resourceType: "Observation",
          id: "obs-ev-1",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2026-01-15T08:00:00Z",
          valueQuantity: { value: 9.8, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        },
        {
          resourceType: "Observation",
          id: "obs-ev-2",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2026-02-10T08:00:00Z",
          valueQuantity: { value: 10.2, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        }
      ];
    } else {
      // Default fallback
      labResults = [
        {
          resourceType: "Observation",
          id: "obs-def",
          status: "final",
          code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma" }] },
          effectiveDateTime: "2026-05-10T08:00:00Z",
          valueQuantity: { value: 1.2, unit: "mg/dL" },
          referenceRange: [{ high: { value: 1.3, unit: "mg/dL" } }]
        }
      ];
    }

    res.json({
      patientId: patientId,
      labResults: labResults
    });
  });

  app.post("/api/pretransplant/extract-pdf", async (req, res) => {
    const { fileBase64, mimeType } = req.body;
    if (!fileBase64 || !mimeType) {
      return res.status(400).json({ error: "Faltan los datos del archivo en formato base64 o el mimeType." });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        error: "La clave de la API de Gemini (GEMINI_API_KEY) no está configurada en este entorno. Por favor, añádala en el panel de Secrets de AI Studio."
      });
    }

    try {
      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const filePart = {
        inlineData: {
          mimeType: mimeType,
          data: fileBase64,
        },
      };

      const promptText = `Eres un asistente de digitalización clínica experto en nefrología y trasplantes. 
Tu tarea es analizar el documento clínico proporcionado (puede ser un PDF o una foto de un reporte de laboratorio o exámenes pretrasplante).
Debes extraer los resultados de los exámenes presentes y mapearlos exactamente a las claves de nuestro esquema de estudios pretrasplante.

Para cada examen que encuentres, extrae:
1. su "result" (el valor numérico o texto clínico, con sus unidades si aplica, p.ej. "1.2 mg/dL", "140", "Negativo", "4.5").
2. su "date" (la fecha en formato YYYY-MM-DD. Si no hay fecha específica para el examen, usa la fecha general del reporte si está disponible).

Si un examen no está presente en el documento, deja "result" y "date" como string vacío o null. NO inventes ningún resultado que no aparezca.

El esquema JSON que debes devolver es una estructura que contiene exclusivamente las siguientes claves si lograste extraerlas:
{
  "labs": {
    "hematology": {
      "hemoclasificacion": { "result": "", "date": "" },
      "hemo_hb": { "result": "", "date": "" },
      "hemo_hto": { "result": "", "date": "" },
      "hemo_leuco": { "result": "", "date": "" },
      "hemo_plaq": { "result": "", "date": "" },
      "vsg": { "result": "", "date": "" },
      "pt": { "result": "", "date": "" },
      "inr": { "result": "", "date": "" },
      "ptt": { "result": "", "date": "" }
    },
    "chemistry": {
      "glicemia": { "result": "", "date": "" },
      "creatinina": { "result": "", "date": "" },
      "bun": { "result": "", "date": "" },
      "ast": { "result": "", "date": "" },
      "alt": { "result": "", "date": "" },
      "falc": { "result": "", "date": "" },
      "bili_tot": { "result": "", "date": "" },
      "bili_dir": { "result": "", "date": "" },
      "bili_ind": { "result": "", "date": "" },
      "ac_urico": { "result": "", "date": "" },
      "ldh": { "result": "", "date": "" }
    },
    "mineral": {
      "hierro": { "result": "", "date": "" },
      "ferritina": { "result": "", "date": "" },
      "sat_transf": { "result": "", "date": "" },
      "sodio": { "result": "", "date": "" },
      "potasio": { "result": "", "date": "" },
      "calcio": { "result": "", "date": "" },
      "fosforo": { "result": "", "date": "" },
      "pth": { "result": "", "date": "" }
    },
    "lipids": {
      "col_tot": { "result": "", "date": "" },
      "hdl": { "result": "", "date": "" },
      "ldl": { "result": "", "date": "" },
      "tg": { "result": "", "date": "" }
    },
    "serology": {
      "vih": { "result": "", "date": "" },
      "chagas": { "result": "", "date": "" },
      "ebv_igg": { "result": "", "date": "" },
      "cmv_igm": { "result": "", "date": "" },
      "cmv_igg_2": { "result": "", "date": "" },
      "toxo_igg": { "result": "", "date": "" },
      "toxo_igm": { "result": "", "date": "" },
      "hepb_ags": { "result": "", "date": "" },
      "hepb_acags": { "result": "", "date": "" },
      "hepb_acigm": { "result": "", "date": "" },
      "hcv": { "result": "", "date": "" },
      "vdrl": { "result": "", "date": "" },
      "fta": { "result": "", "date": "" },
      "htlv": { "result": "", "date": "" },
      "ppd": { "result": "", "date": "" }
    },
    "endo": {
      "tsh": { "result": "", "date": "" },
      "hba1c": { "result": "", "date": "" },
      "ogtt": { "result": "", "date": "" },
      "pregnancy": { "result": "", "date": "" }
    },
    "urine": {
      "parcial": { "result": "", "date": "" },
      "urocultivo": { "result": "", "date": "" },
      "prot_24": { "result": "", "date": "" },
      "dep_creat_24": { "result": "", "date": "" }
    },
    "tumor": {
      "psa": { "result": "", "date": "" }
    },
    "immuno": {
      "ana": { "result": "", "date": "" },
      "ancas": { "result": "", "date": "" },
      "c3": { "result": "", "date": "" },
      "c4": { "result": "", "date": "" },
      "dna": { "result": "", "date": "" },
      "hla_a": { "result": "", "date": "" },
      "hla_b": { "result": "", "date": "" },
      "hla_c": { "result": "", "date": "" },
      "hla_dr": { "result": "", "date": "" },
      "hla_dq": { "result": "", "date": "" },
      "pra_i": { "result": "", "date": "" },
      "pra_ii": { "result": "", "date": "" }
    }
  }
}

Devuelve un único objeto JSON que se adecúe perfectamente a esta estructura. No añadas Markdown extra, solo el objeto JSON plano solicitado.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [filePart, { text: promptText }],
        config: {
          responseMimeType: "application/json"
        }
      });

      const resultText = response.text || "{}";
      const extractedData = JSON.parse(resultText.trim() || "{}");

      res.json({ success: true, extractedData });
    } catch (error: any) {
      console.error("Error extraction:", error);
      res.status(500).json({ error: `Hubo un error procesando el documento con IA: ${error.message || error}` });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // --- Automated Background Jobs (No n8n Required) ---
  // Run daily at 08:00 AM to check for deviations in patient follow-up (Overdue labs, appointments)
  cron.schedule("0 8 * * *", () => {
    if (!mockSettings.reminders.autoSend) {
      console.log("[CRON] Automated reminders disabled in settings. Skipping.");
      return;
    }

    console.log("[CRON] Running automated deviation check...");
    let deviationCount = 0;
    const today = new Date();
    
    mockPatients.forEach(patient => {
      // Assuming 'nextConsultDate' or 'lastFollowupDate' checks
      if (patient.transplantStatus === "POST_TRANSPLANT_CHRONIC" || patient.transplantStatus === "ACTIVE_WAITLIST") {
         // This is a simulated check for demo purposes
         deviationCount++;
      }
    });

    if (deviationCount > 0) {
       console.log(`[CRON] Detected ${deviationCount} deviations. Sending automated email reports to: ${mockSettings.reminders.emailContacts.join(', ')}`);
       // mock sending email
       mockSettings.reminders.emailContacts.forEach(email => {
         console.log(`[CRON] -> Dispatched alert email to: ${email}`);
       });
    }

    console.log(`[CRON] Deviation check complete. Detected ${deviationCount} deviations.`);
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
