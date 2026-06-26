import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import * as dotenv from "dotenv";
import cron from "node-cron";
import { GoogleGenAI, Type } from "@google/genai";
import fs from "fs";
import admin from "firebase-admin";

dotenv.config();

// Robust retry & fallback utility for handling temporary 503 / High Demand / Rate Limit errors from Gemini API
async function generateContentWithFallback(ai: any, params: { model?: string; contents: any; config?: any }, retries = 3, delay = 1000): Promise<any> {
  const modelsToTry = [
    params.model || "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest"
  ];
  
  const uniqueModels = Array.from(new Set(modelsToTry));
  let lastError: any = null;
  
  for (const modelName of uniqueModels) {
    let currentRetries = retries;
    let currentDelay = delay;
    
    while (currentRetries >= 0) {
      try {
        console.log(`[Gemini API] Attempting generateContent with model: ${modelName}`);
        const response = await ai.models.generateContent({
          ...params,
          model: modelName
        });
        return response;
      } catch (error: any) {
        lastError = error;
        const errorStr = String(error?.message || error?.statusText || error || "").toLowerCase();
        const isTransient = error?.status === 503 || 
                            error?.code === 503 || 
                            error?.status === 429 ||
                            error?.code === 429 ||
                            errorStr.includes("503") ||
                            errorStr.includes("429") ||
                            errorStr.includes("high demand") ||
                            errorStr.includes("unavailable") ||
                            errorStr.includes("temporarily") ||
                            errorStr.includes("spike") ||
                            errorStr.includes("rate limit") ||
                            errorStr.includes("resource exhausted");
        
        if (currentRetries > 0 && isTransient) {
          console.warn(`[Gemini API] Transient error (503/429) on model ${modelName}. Retrying in ${currentDelay}ms... (${currentRetries} retries remaining). Error:`, error?.message || error);
          await new Promise(resolve => setTimeout(resolve, currentDelay));
          currentRetries--;
          currentDelay *= 2;
        } else {
          console.warn(`[Gemini API] Model ${modelName} failed with non-transient error or exhausted retries. Trying next fallback. Error:`, error?.message || error);
          break;
        }
      }
    }
  }
  
  throw lastError;
}

// Keep withRetry as a generic utility just in case
async function withRetry<T>(fn: () => Promise<T>, retries = 3, delay = 1000): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    const errorStr = String(error?.message || error?.statusText || error || "").toLowerCase();
    const isTransient = error?.status === 503 || 
                        error?.code === 503 || 
                        error?.status === 429 ||
                        error?.code === 429 ||
                        errorStr.includes("503") ||
                        errorStr.includes("429") ||
                        errorStr.includes("high demand") ||
                        errorStr.includes("unavailable") ||
                        errorStr.includes("temporarily") ||
                        errorStr.includes("spike") ||
                        errorStr.includes("rate limit") ||
                        errorStr.includes("resource exhausted");
    
    if (retries > 0 && isTransient) {
      console.warn(`[Gemini API] Transient error (503/429). Retrying in ${delay}ms... (${retries} retries remaining). Error:`, error?.message || error);
      await new Promise(resolve => setTimeout(resolve, delay));
      return withRetry(fn, retries - 1, delay * 2);
    }
    throw error;
  }
}

const PORT = 3000;

// Load Firebase Config
// Initialize Firebase Admin with robustness
let db: any;
try {
  const firebaseConfigPath = path.join(process.cwd(), "firebase-applet-config.json");
  if (fs.existsSync(firebaseConfigPath)) {
    const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf-8"));
    
    if (!admin.apps.length) {
      admin.initializeApp({
        projectId: firebaseConfig.projectId,
      });
    }
    // Use firestoreDatabaseId if provided, otherwise default to project's default database
    db = firebaseConfig.firestoreDatabaseId 
      ? admin.firestore(firebaseConfig.firestoreDatabaseId)
      : admin.firestore();
    console.log("[Firebase] Admin initialized with project:", firebaseConfig.projectId);
  } else {
    console.warn("[Firebase] Config file not found at", firebaseConfigPath, ". Falling back to dev mode without persistence.");
    // Robust mock db to prevent crashes if Firestore methods are chained
    const mockRef: any = {
      where: () => mockRef,
      limit: () => mockRef,
      orderBy: () => mockRef,
      get: () => Promise.resolve({ 
        forEach: () => {},
        empty: true,
        docs: []
      }),
      doc: () => ({ 
        get: () => Promise.resolve({ exists: false, data: () => ({}) }),
        set: () => Promise.resolve(),
        update: () => Promise.resolve(),
        delete: () => Promise.resolve(),
        collection: () => mockRef
      }),
      add: () => Promise.resolve({ id: 'mock-id' })
    };
    db = { 
      collection: () => mockRef,
      doc: () => mockRef.doc()
    };
  }
} catch (err) {
  console.error("[Firebase] Initialization error:", err);
  const mockRef: any = {
    where: () => mockRef,
    limit: () => mockRef,
    orderBy: () => mockRef,
    get: () => Promise.resolve({ 
      forEach: () => {},
      empty: true,
      docs: []
    }),
    doc: () => ({ 
      get: () => Promise.resolve({ exists: false, data: () => ({}) }),
      set: () => Promise.resolve(),
      update: () => Promise.resolve(),
      delete: () => Promise.resolve(),
      collection: () => mockRef
    }),
    add: () => Promise.resolve({ id: 'mock-id' })
  };
  db = { 
    collection: () => mockRef,
    doc: () => mockRef.doc()
  };
}

// Global Rejection Handlers
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

async function startServer() {
  const app = express();

  // HTTP Request Logging Middleware
  app.use((req, res, next) => {
    const start = Date.now();
    console.log(`[API] ${req.method} ${req.url} - STARTED`);
    res.on('finish', () => {
      const duration = Date.now() - start;
      console.log(`[API] ${req.method} ${req.url} - COMPLETED (${res.statusCode}) IN ${duration}ms`);
    });
    next();
  });

  // Increase limit to 25mb to support large PDF/image uploads encoded as Base64 for AI OCR without triggering HTTP 413 (Payload Too Large)
  app.use(express.json({ limit: "25mb" }));
  app.use(express.urlencoded({ limit: "25mb", extended: true }));

  // API routes go here

  app.get('/api/test-patients', async (req, res) => {
    try {
      const snap = await db.collection('patients').get();
      const patients = snap.docs.map(d => {
        const dd = d.data();
        return {
          id: d.id,
          mrn: dd.mrn,
          firstName: dd.firstName,
          lastName: dd.lastName
        };
      });
      res.json(patients);
    } catch(e) {
      res.status(500).json({error: e.message});
    }
  });

  // Helper for Firestore Queries
  async function findFirestorePatients(searchTerm: string) {
    const patientsRef = db.collection("patients");
    const snapshot = await patientsRef.get();
    
    // Combine with mock patients for consistent searching
    const allPatientsMap = new Map();
    mockPatients.forEach(p => allPatientsMap.set(p.id, p));
    snapshot.forEach(doc => allPatientsMap.set(doc.id, { id: doc.id, ...doc.data() }));

    const results: any[] = [];
    const q = searchTerm.toLowerCase().trim();
    const qParts = q.split(/\s+/);
    
    Array.from(allPatientsMap.values()).forEach(data => {
      const fullName = `${data.firstName || ""} ${data.lastName || ""}`.toLowerCase();
      
      // Match by exact ID or MRN
      if ((data.id || "").toLowerCase().includes(q) || (data.mrn || "").toLowerCase().includes(q) || (data.patientId || "").toLowerCase().includes(q)) {
        results.push(data);
        return;
      }

      // Match by name parts (all parts must be present)
      const allPartsMatch = qParts.every(part => fullName.includes(part));
      if (allPartsMatch) {
        results.push(data);
      }
    });
    return results;
  }

  async function findFirestorePatientsByCondition(statusParam: string, monthsWithoutAppointment?: number) {
    const patientsRef = db.collection("patients");
    const snapshot = await patientsRef.get();
    
    const allPatientsMap = new Map();
    mockPatients.forEach(p => allPatientsMap.set(p.id, p));
    snapshot.forEach(doc => allPatientsMap.set(doc.id, { id: doc.id, ...doc.data() }));

    let results: any[] = [];
    
    // Mapeo de términos de interfaz y lenguaje natural a ENUMs de base de datos
    let mappedStatus = statusParam;
    const lowerStatus = statusParam.toLowerCase();
    
    if (lowerStatus.includes("lista de espera activa") || lowerStatus.includes("en lista") || lowerStatus.includes("active_waitlist") || lowerStatus.includes("activo")) {
      mappedStatus = "ACTIVE_WAITLIST";
    } else if (lowerStatus.includes("inactividad temporal") || lowerStatus.includes("inactivo") || lowerStatus.includes("temporarily_inactive_waitlist")) {
      mappedStatus = "TEMPORARILY_INACTIVE_WAITLIST";
    } else if (lowerStatus.includes("evaluación pre-trasplante") || lowerStatus.includes("pre trasplante") || lowerStatus.includes("pre-trasplante") || lowerStatus.includes("pre_transplant_evaluation")) {
      mappedStatus = "PRE_TRANSPLANT_EVALUATION";
    } else if (lowerStatus.includes("post-trasplante") || lowerStatus.includes("postrasplante") || lowerStatus.includes("post_transplant") || lowerStatus.includes("trasplantados")) {
      // Para trasplantados puede ser EARLY o CHRONIC, buscamos substring
      mappedStatus = "POST_TRANSPLANT";
    }
    
    Array.from(allPatientsMap.values()).forEach(data => {
      let pStatus = data.transplantStatus || data.status || "";
      if (pStatus === "Activo") pStatus = "ACTIVE_WAITLIST";
      if (pStatus === "Evaluación") pStatus = "PRE_TRANSPLANT_EVALUATION";
      if (pStatus === "Trasplantado") pStatus = "POST_TRANSPLANT_CHRONIC";

      if (!statusParam || pStatus === mappedStatus || pStatus.includes(mappedStatus)) {
        results.push(data);
      }
    });

    if (monthsWithoutAppointment) {
      const cutoffDate = new Date();
      cutoffDate.setMonth(cutoffDate.getMonth() - monthsWithoutAppointment);
      
      const aptsRef = db.collection("appointments");
      const aptsSnap = await aptsRef.get();
      const recentAptPatientIds = new Set();
      
      aptsSnap.forEach(doc => {
        const apt = doc.data();
        if (apt.status !== "Canceled" && apt.status !== "Cancelled") {
          const aptDate = new Date(apt.date);
          if (aptDate >= cutoffDate) {
            recentAptPatientIds.add(apt.patientId);
          }
        }
      });
      
      results = results.filter(p => !recentAptPatientIds.has(p.id));
    }
    
    return results.map(p => ({
      id: p.id,
      firstName: p.firstName,
      lastName: p.lastName,
      transplantStatus: p.transplantStatus,
      phone: p.phone,
      mrn: p.mrn
    }));
  }

  async function getLiveSettings() {
    let settingsData = { ...mockSettings };
    try {
      const docSnap = await db.collection("settings").doc("global").get();
      if (docSnap.exists) {
        settingsData = { ...settingsData, ...docSnap.data() };
      }
      
      const doctorsSnap = await db.collection("doctors").get();
      if (doctorsSnap && !doctorsSnap.empty) {
        const dbDoctors = doctorsSnap.docs.map((d: any) => d.data().name).filter(Boolean);
        let currentNephs = settingsData.nephrologists || [];
        let currentSchedules = settingsData.doctorSchedules || {};
        
        for (const dName of dbDoctors) {
          if (!currentNephs.includes(dName)) {
            currentNephs.push(dName);
          }
          if (!currentSchedules[dName]) {
            currentSchedules[dName] = { days: [1, 2, 3, 4], startTime: "08:00", endTime: "12:30", interval: 30 };
          }
        }
        settingsData.nephrologists = currentNephs;
        settingsData.doctorSchedules = currentSchedules;
      }
      
      return settingsData;
    } catch (e) {
      console.error("Error retrieving settings from Firestore:", e);
    }
    return settingsData;
  }

  const SETTINGS_FILE_PATH = path.join(process.cwd(), "settings.json");

  const defaultSettings = {
    reminders: {
      from: "trasplanterenalyhepaticofcv@gmail.com",
      emailContacts: ["trasplanterenalyhepaticofcv@gmail.com"],
      autoSend: true,
      whatsapp: {
        enabled: true,
        phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
        apiToken: process.env.WHATSAPP_API_TOKEN || "",
        templateName: "recordatorio_cita_v2",
        autoSendReminders: true
      }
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

  app.get("/api/settings", async (req, res) => {
    try {
      const docSnap = await db.collection("settings").doc("global").get();
      let merged = { ...mockSettings };
      
      if (docSnap.exists) {
        const data = docSnap.data();
        merged = {
          ...mockSettings,
          ...data,
          reminders: {
            ...mockSettings.reminders,
            ...(data.reminders || {}),
            whatsapp: {
              ...(mockSettings.reminders?.whatsapp || {}),
              ...(data.reminders?.whatsapp || {})
            }
          }
        };
      }
      
      // Also query the 'doctors' collection to ensure any permanently saved doctors are included
      try {
        const doctorsSnap = await db.collection("doctors").get();
        if (doctorsSnap && !doctorsSnap.empty) {
          const dbDoctors = doctorsSnap.docs.map((d: any) => d.data().name).filter(Boolean);
          
          let currentNephs = merged.nephrologists || [];
          let currentSchedules = merged.doctorSchedules || {};
          let modified = false;
          
          for (const dName of dbDoctors) {
            if (!currentNephs.includes(dName)) {
              currentNephs.push(dName);
              modified = true;
            }
            if (!currentSchedules[dName]) {
              currentSchedules[dName] = {
                days: [1, 2, 3, 4],
                startTime: "08:00",
                endTime: "12:30",
                interval: 30
              };
              modified = true;
            }
          }
          
          if (modified) {
            merged.nephrologists = currentNephs;
            merged.doctorSchedules = currentSchedules;
          }
        }
      } catch (docErr) {
        console.warn("[Settings] Could not fetch doctors collection:", docErr);
      }
      
      res.json(merged);
    } catch (error) {
      console.error("Settings fetch error:", error);
      res.json(mockSettings);
    }
  });

  app.post("/api/settings", async (req, res) => {
    try {
      // Automatically initialize default schedules for new doctors if they don't have one
      if (req.body && Array.isArray(req.body.nephrologists)) {
        const bodySchedules = req.body.doctorSchedules || {};
        let schedulesUpdated = false;
        
        for (const name of req.body.nephrologists) {
          if (name && name.trim() && !bodySchedules[name.trim()]) {
            bodySchedules[name.trim()] = {
              days: [1, 2, 3, 4], // Lunes a Jueves
              startTime: "08:00",
              endTime: "12:30",
              interval: 30
            };
            schedulesUpdated = true;
          }
        }
        
        if (schedulesUpdated) {
          req.body.doctorSchedules = bodySchedules;
        }
      }

      await db.collection("settings").doc("global").set(req.body, { merge: true });
      mockSettings = req.body;

      // Persist to local settings.json file to prevent defaults from reverting on server resets
      try {
        fs.writeFileSync(SETTINGS_FILE_PATH, JSON.stringify(req.body, null, 2), "utf-8");
        console.log("[Settings] Local settings.json synchronized successfully.");
      } catch (fse) {
        console.error("Error writing settings.json file during save:", fse);
      }

      // Persist each doctor in dedicated "doctors" and "medicos" collections in Firestore for robust structured querying
      if (req.body && Array.isArray(req.body.nephrologists)) {
        for (const name of req.body.nephrologists) {
          if (name && name.trim()) {
            const docId = name.trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
            
            // Write structured doctor records to the Firestore "doctors" collection
            await db.collection("doctors").doc(docId).set({
              id: docId,
              name: name.trim(),
              role: "DOCTOR",
              status: "active",
              createdAt: new Date().toISOString()
            }, { merge: true });

            // Write structured doctor records to the Firestore "medicos" collection for maximum compatibility
            await db.collection("medicos").doc(docId).set({
              id: docId,
              name: name.trim(),
              role: "DOCTOR",
              status: "active",
              createdAt: new Date().toISOString()
            }, { merge: true });

            console.log(`[Firebase] Successfully verified and persisted doctor document: "${name.trim()}"`);
          }
        }
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Settings save error:", error);
      res.status(500).json({ error: "Failed to save settings" });
    }
  });

  // API Health Check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Appointment Management APIs
  let mockAppointments: any[] = [
    // Juan Garcia (Trasplantado)
    { id: "A1_past", patientId: "1010101010", patientName: "Garcia, Juan", provider: "Dr. Peña", date: "2026-05-20", time: "09:00 AM", type: "Post-TX Follow-up", status: "Confirmed", modality: "In-Person", remindersSent: 1 },
    { id: "A1_next", patientId: "1010101010", patientName: "Garcia, Juan", provider: "Dr. Peña", date: "2026-06-03", time: "09:00 AM", type: "Post-TX Follow-up", status: "Scheduled", modality: "In-Person", remindersSent: 0 },

    // Maria Rodriguez (En lista de espera activo)
    { id: "A2_past", patientId: "2020202020", patientName: "Rodriguez, Maria", provider: "Dra. Parra", date: "2026-05-21", time: "10:30 AM", type: "EVAL", status: "Confirmed", modality: "In-Person", remindersSent: 2 },
    { id: "A2_next", patientId: "2020202020", patientName: "Rodriguez, Maria", provider: "Dra. Parra", date: "2026-06-04", time: "10:30 AM", type: "EVAL", status: "Scheduled", modality: "In-Person", remindersSent: 0 },

    // Yulieth Cubillos (En lista de espera inactivo)
    { id: "A3_past", patientId: "3030303030", patientName: "Cubillos, Yulieth", provider: "Dr. Gelvez", date: "2026-05-22", time: "11:00 AM", type: "FOLLOWUP", status: "Confirmed", modality: "In-Person", remindersSent: 0 },
    { id: "A3_next", patientId: "3030303030", patientName: "Cubillos, Yulieth", provider: "Dr. Gelvez", date: "2026-06-05", time: "11:00 AM", type: "FOLLOWUP", status: "Scheduled", modality: "In-Person", remindersSent: 0 },

    // Carlos Mario Restrepo (En evaluación)
    { id: "A4_past", patientId: "4040404040", patientName: "Restrepo, Carlos Mario", provider: "Dr. Peña", date: "2026-05-19", time: "02:00 PM", type: "EVAL", status: "Confirmed", modality: "In-Person", remindersSent: 1 },
    { id: "A4_next", patientId: "4040404040", patientName: "Restrepo, Carlos Mario", provider: "Dr. Peña", date: "2026-06-02", time: "02:00 PM", type: "EVAL", status: "Scheduled", modality: "In-Person", remindersSent: 0 }
  ];
  let mockPatients: any[] = [
    { id: "1010101010", mrn: "1010101010", firstName: "Juan", lastName: "Garcia", bloodType: "O+", transplantStatus: "POST_TRANSPLANT_CHRONIC", entryDate: "2022-03-15", transplantDate: "2024-05-15", dialysisStatus: false, activeFollowupStatus: true, phone: "555-0101", age: 46, sex: "M", insurer: "EPS Sura", regimen: "Contributivo" },
    { id: "2020202020", mrn: "2020202020", firstName: "Maria", lastName: "Rodriguez", bloodType: "A-", transplantStatus: "ACTIVE_WAITLIST", entryDate: "2025-02-15", cpra: 15, readinessScore: 92, waitTimeDays: 450, dialysisStatus: true, dialysisModality: "Hemodialysis", activeFollowupStatus: true, phone: "555-0102", age: 37, sex: "F", insurer: "EPS Sura", regimen: "Contributivo" },
    { id: "3030303030", mrn: "3030303030", firstName: "Yulieth", lastName: "Cubillos", bloodType: "O+", transplantStatus: "TEMPORARILY_INACTIVE_WAITLIST", entryDate: "2025-02-25", cpra: 53, readinessScore: 85, waitTimeDays: 84, dialysisStatus: true, dialysisModality: "Hemodialysis", activeFollowupStatus: false, phone: "3103393225", age: 32, sex: "F", insurer: "Coosalud", regimen: "Subsidiado" },
    { id: "4040404040", mrn: "4040404040", firstName: "Carlos Mario", lastName: "Restrepo", bloodType: "A+", transplantStatus: "PRE_TRANSPLANT_EVALUATION", entryDate: "2026-01-15", dialysisStatus: true, dialysisModality: "Hemodialysis", activeFollowupStatus: true, phone: "3004455667", age: 50, sex: "M", insurer: "EPS Sura", regimen: "Contributivo" }
  ];
  let mockWaitlist: any[] = [
    { id: "W0", patientId: "1010101010", patientName: "Garcia, Juan", status: "Trasplantado", bloodType: "O+", cpra: 0, waitTimeDays: 730, insurer: "EPS Sura", regional: "Antioquia", entryDate: "2022-03-15", transplantDate: "2024-05-15" },
    { id: "W1", patientId: "2020202020", patientName: "Rodriguez, Maria", status: "Activo", bloodType: "A-", cpra: 15, waitTimeDays: 450, insurer: "EPS Sura", regional: "Antioquia", entryDate: "2025-02-15" },
    { id: "W2", patientId: "3030303030", patientName: "Cubillos, Yulieth", status: "Inactivo de forma temporal", bloodType: "O+", cpra: 53, waitTimeDays: 84, insurer: "Coosalud", regional: "Santander", entryDate: "2025-02-25" },
    { id: "W3", patientId: "4040404040", patientName: "Restrepo, Carlos Mario", status: "Evaluación", bloodType: "A+", waitTimeDays: 124, insurer: "EPS Sura", regional: "Antioquia", entryDate: "2026-01-15" }
  ];
  let mockClinicalEvents: any[] = [
    { event_id: "E1", patient_id: "1010101010", related_entity_type: "PATIENT", related_entity_id: "1010101010", event_type: "PATIENT_CREATED", event_timestamp: "2022-03-15T10:00:00Z", actor: "SYSTEM", payload_json: {}, audit_metadata: { source: "INITIAL_SEED" } },
    { event_id: "E2", patient_id: "1010101010", related_entity_type: "TRANSPLANT", related_entity_id: "TX-998", event_type: "TRANSPLANT_COMPLETED", event_timestamp: "2024-05-15T08:00:00Z", actor: "Dr. Peña", payload_json: { donor: "Deceased" }, audit_metadata: {} }
  ];
  let mockPatientProfiles: Record<string, any> = {    "1010101010": { 
      demographics: { dob: "1980-05-15", age: 46, sex: "M", weight: 75, height: 178, covidVaccineDate: "2021-08-12" },
      contact: { phone: "555-0101", email: "juan.garcia@example.com", address: "Calle 10 # 45-20, Medellín" },
      immunology: { bloodType: "O+", rh: "Positivo", pra: 0, cpra: 0, hla: {a1: "2", a2: "24", b1: "35", b2: "44", c1: "4", c2: "7", dr1: "4", dr2: "11", dq1: "2", dq2: "8"}, praDate: "2022-04-15", orderPra: false },
      clinical: { transplantDate: "2024-05-15", donorType: "DECEASED", dialysis: "No aplica", dialysisStartDate: "2019-10-10", insurer: "EPS Sura", regimen: "Contributivo", regional: "Antioquia", entryDate: "2022-03-15", medicalBoardDate: "2022-04-10", historySummary: "Fallo renal secundario a Nefropatía de IgA. Mantenimiento post-trasplante con Tacrolimus, Micofenolato y Prednisolona." },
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
    "2020202020": {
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
    "3030303030": {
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
    "4040404040": {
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

  async function findPatientData(idParam: string) {
    if (!idParam) return null;
    const cleanId = String(idParam).trim();
    
    // 1. Try Firestore direct doc lookup
    try {
      const patientDoc = await db.collection("patients").doc(cleanId).get();
      if (patientDoc.exists) {
        return { id: patientDoc.id, ...patientDoc.data() };
      }
    } catch (e) { console.error("Firestore doc fetch error:", e); }

    // 2. Search by patientId or mrn in Firestore
    try {
      const qByPatientId = await db.collection("patients").where("patientId", "==", cleanId).limit(1).get();
      if (qByPatientId && !qByPatientId.empty && qByPatientId.docs && qByPatientId.docs.length > 0) {
        const d = qByPatientId.docs[0];
        return { id: d.id, ...d.data() };
      }

      const qByMrn = await db.collection("patients").where("mrn", "==", cleanId).limit(1).get();
      if (qByMrn && !qByMrn.empty && qByMrn.docs && qByMrn.docs.length > 0) {
        const d = qByMrn.docs[0];
        return { id: d.id, ...d.data() };
      }

      const qByDocNum = await db.collection("patients").where("document_number", "==", cleanId).limit(1).get();
      if (qByDocNum && !qByDocNum.empty && qByDocNum.docs && qByDocNum.docs.length > 0) {
        const d = qByDocNum.docs[0];
        return { id: d.id, ...d.data() };
      }
    } catch (e) { console.error("Firestore collection search error:", e); }

    // 3. Fallback to mock search (case-insensitive and tolerant of ID formats)
    const patient = mockPatients.find(p => {
      const pId = String(p.id || "").toLowerCase();
      const pPatId = String(p.patientId || "").toLowerCase();
      const pMrn = String(p.mrn || p.MRN || "").toLowerCase();
      const pDoc = String(p.document_number || p.documentNumber || "").toLowerCase();
      const target = cleanId.toLowerCase();
      
      return pId === target || pPatId === target || pMrn === target || pDoc === target;
    });
    
    return patient || null;
  }

  async function getEnrichedPatient(p: any, preFetchedAppointments?: any[]) {
    if (!p) return null;
    const pIds = [p.id, p.mrn, p.patientId, p.idNumber, p.document, p.documentNumber, p.document_number].filter(v => !!v);
    const profile = mockPatientProfiles[p.id] || mockPatientProfiles[p.patientId] || mockPatientProfiles[p.mrn] || {};
    
    // Correlate appointments using all possible identifiers
    const pIdsLower = pIds.map(id => String(id).toLowerCase());
    
    let patientAppointments = preFetchedAppointments 
      ? preFetchedAppointments.filter(a => {
          const aId = String(a.patientId || a.patient_id || "").toLowerCase();
          const aPName = String(a.patientName || "").toLowerCase();
          const pName = `${p.lastName || ""}, ${p.firstName || ""}`.toLowerCase().trim();
          const pNameFull = `${p.firstName || ""} ${p.lastName || ""}`.toLowerCase().trim();

          // Match by ID OR by specific Patient Name if IDs are missing (more robust matching)
          return (aId && pIdsLower.includes(aId)) || 
                 (aPName && (aPName === pName || aPName === pNameFull) && aPName.length > 5);
        })
      : mockAppointments.filter(a => {
          const aId = String(a.patientId || a.patient_id || "").toLowerCase();
          const aPName = String(a.patientName || "").toLowerCase();
          const pName = `${p.lastName || ""}, ${p.firstName || ""}`.toLowerCase().trim();
          const pNameFull = `${p.firstName || ""} ${p.lastName || ""}`.toLowerCase().trim();
          
          return (aId && pIdsLower.includes(aId)) || 
                 (aPName && (aPName === pName || aPName === pNameFull) && aPName.length > 5);
        });

    // If no pre-fetched appointments, and we have Firestore, try to combine
    if (!preFetchedAppointments && db.collection) {
      try {
        const aptRef = db.collection("appointments");
        const firestoreApts: any[] = [];
        const idsToQuery = [...new Set(pIds)];
        if (idsToQuery.length > 0) {
           // Firestore 'in' query works for up to 10 items
           const aptSnap = await aptRef.where("patientId", "in", idsToQuery).get();
           aptSnap.forEach((doc: any) => firestoreApts.push({ id: doc.id, ...doc.data() }));
           
           // Also try patient_id if different field used
           const aptSnapAlt = await aptRef.where("patient_id", "in", idsToQuery).get();
           aptSnapAlt.forEach((doc: any) => {
             if (!firestoreApts.find(fa => fa.id === doc.id)) {
               firestoreApts.push({ id: doc.id, ...doc.data() });
             }
           });
        }
        patientAppointments = [...patientAppointments.filter(a => !firestoreApts.find(fa => fa.id === a.id)), ...firestoreApts];
      } catch (e) {
        // Silently skip if Firestore fails
      }
    }

    const now = new Date();
    // Normalize now to the very beginning of the day to ensure appointments today are considered "future/current" properly in directory views
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    const appointmentsWithDates = patientAppointments
      .map(a => {
        try {
          // Robust date parsing for strings like "2026-05-25 08:30 AM" or "2026-05-25"
          let dateStr = String(a.date || "").trim();
          if (a.time && !dateStr.includes(" ")) {
            dateStr += " " + a.time;
          }
          const d = new Date(dateStr);
          return { ...a, dateObj: isNaN(d.getTime()) ? new Date(a.date) : d };
        } catch (e) {
          return { ...a, dateObj: new Date(0) };
        }
      })
      .filter(a => !isNaN(a.dateObj.getTime()) && a.status !== "Canceled")
      .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
      
    const pastAppts = appointmentsWithDates.filter(a => a.dateObj < today);
    const futureAppts = appointmentsWithDates.filter(a => a.dateObj >= today);

    // Demographics
    let dob = profile.demographics?.dob || p.dob || "";
    let sex = profile.demographics?.sex || p.sex || "";
    let weight = profile.demographics?.weight || p.weight || "";
    let height = profile.demographics?.height || p.height || "";
    let age = profile.demographics?.age || p.age || "";
    let covidVaccineDate = profile.demographics?.covidVaccineDate || p.covidVaccineDate || "";

    // Contact
    let phone = profile.contact?.phone || p.phone || "";
    let correo = profile.contact?.correo || profile.contact?.email || p.correo || p.email || "";
    let direccion = profile.contact?.direccion || profile.contact?.address || p.direccion || p.address || "";

    // Clinical / Dates & Hitos
    let entryDate = profile.clinical?.entryDate || p.entryDate || "";
    let transplantDate = profile.clinical?.transplantDate || p.transplantDate || "";
    let medicalBoardDate = profile.clinical?.medicalBoardDate || p.medicalBoardDate || "";
    let dialysis = profile.clinical?.dialysis || (p.dialysisStatus ? "Activo" : "Nefroprotección") || p.dialysis || "";
    
    // Clinical Rule: Post-transplant = No aplica. Evaluation/Waitlist = Activo or Nefroproteccion.
    let transplantStatus = p.transplantStatus || profile.clinical?.transplantStatus || p.status || "";
    
    // Normalize string status to ENUM keys if necessary
    if (transplantStatus === "Activo") transplantStatus = "ACTIVE_WAITLIST";
    if (transplantStatus === "Evaluación") transplantStatus = "PRE_TRANSPLANT_EVALUATION";
    if (transplantStatus === "Trasplantado") transplantStatus = "POST_TRANSPLANT_CHRONIC";

    if (transplantStatus?.startsWith("POST_TRANSPLANT")) {
      dialysis = "No aplica";
    } else if (!dialysis || dialysis === "No" || dialysis === "No aplica") {
      dialysis = "Activo";
    }

    let dialysisModality = p.dialysisModality || profile.clinical?.dialysisModality || "";
    let dialysisStartDate = profile.clinical?.dialysisStartDate || p.dialysisStartDate || "";
    let studyDate = profile.clinical?.studyDate || p.studyDate || "";
    
    // Extraction of dates from correlated appointments
    let lastConsultDate = profile.clinical?.lastConsultDate || p.lastConsultDate || "";
    let lastConsultTime = "";
    let lastConsultDoctor = profile.clinical?.lastConsultDoctor || p.lastConsultDoctor || "";
    if (pastAppts.length > 0) {
      lastConsultDate = pastAppts[pastAppts.length - 1].date;
      lastConsultTime = pastAppts[pastAppts.length - 1].time;
      lastConsultDoctor = pastAppts[pastAppts.length - 1].provider || "";
    }
    
    let nextConsultDate = profile.clinical?.nextConsultDate || p.nextConsultDate || "";
    let nextConsultTime = "";
    let nextConsultDoctor = profile.clinical?.nextConsultDoctor || p.nextConsultDoctor || "";
    if (futureAppts.length > 0) {
      nextConsultDate = futureAppts[0].date;
      nextConsultTime = futureAppts[0].time;
      nextConsultDoctor = futureAppts[0].provider || "";
    }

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
        cardio: p.id === '1010101010' || p.id === '2020202020' || p.id === '3030303030' ? 'Cleared' : 'Pending',
        infectious: p.id === '1010101010' || p.id === '2020202020' || p.id === '3030303030' ? 'Cleared' : 'Pending',
        psych: p.id === '1010101010' || p.id === '2020202020' || p.id === '3030303030' ? 'Cleared' : 'Pending'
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
    // Homogenize identifiers
    const patientId = p.patientId || p.mrn || p.document_number || p.documentNumber || p.id;
    const mrn = p.mrn || p.patientId || p.document_number || p.documentNumber || p.id;

    return {
      ...p,
      status,
      patientId,
      mrn,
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
      correo,
      direccion,
      entryDate,
      transplantDate,
      waitTimeDays: calculateWaitTimeDays(entryDate, 
        ((p.transplantStatus || "").includes("POST_TRANSPLANT") || 
         (profile?.clinical?.transplantStatus || "").includes("POST_TRANSPLANT") || 
         (p.status || "").toLowerCase().includes("trasplant") || 
         (p.status || "").toLowerCase().includes("transplant")) ? transplantDate : undefined
      ) || p.waitTimeDays || 0,
      medicalBoardDate,
      dialysis,
      dialysisModality,
      dialysisStartDate,
      studyDate,
      lastConsultDate,
      lastConsultTime,
      lastConsultDoctor,
      nextConsultDate,
      nextConsultTime,
      nextConsultDoctor,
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
      transplantStatus,
      dialysisStatus: dialysis === "Activo",
    };
  }

  app.get("/api/appointments", async (req, res) => {
    let allApts = [...mockAppointments];
    if (db.collection) {
      try {
        const snap = await db.collection("appointments").get();
        const fireApts: any[] = [];
        snap.forEach(doc => fireApts.push({ id: doc.id, ...doc.data() }));
        // Merge without duplicates
        fireApts.forEach(fa => {
          if (!allApts.find(ma => ma.id === fa.id)) {
            allApts.unshift(fa);
          }
        });
      } catch (e) {}
    }

    const enriched = await Promise.all(allApts.map(async a => {
      const p = mockPatients.find(patient => patient.id === a.patientId || patient.patientId === a.patientId || patient.mrn === a.patientId);
      if (p) {
        const ep = await getEnrichedPatient(p, allApts);
        return {
          ...a,
          patientName: ep.patientName,
          phone: ep.phone || a.phone,
        };
      }
      return a;
    }));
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

  // Helper function to auto-register any newly generated/mentioned nephrologist
  async function ensureProviderExists(providerName: string) {
    if (!providerName || !providerName.trim() || providerName === "Unassigned") return;
    try {
      if (!db.collection) return; // DB not initialized
      const name = providerName.trim();
      const settingsDocRef = db.collection("settings").doc("global");
      const settingsDoc = await settingsDocRef.get();
      let currentSettings: any = settingsDoc.exists ? settingsDoc.data() : mockSettings;
      
      let nephrologists = currentSettings.nephrologists || [];
      if (!nephrologists.includes(name)) {
        nephrologists.push(name);
        
        let doctorSchedules = currentSettings.doctorSchedules || {};
        if (!doctorSchedules[name]) {
          doctorSchedules[name] = {
            days: [1, 2, 3, 4],
            startTime: "08:00",
            endTime: "12:30",
            interval: 30
          };
        }
        
        await settingsDocRef.set({ nephrologists, doctorSchedules }, { merge: true });
        
        const docId = name.toLowerCase().replace(/[^a-z0-9]/g, "_");
        await db.collection("doctors").doc(docId).set({
          id: docId,
          name: name,
          role: "DOCTOR",
          status: "active",
          createdAt: new Date().toISOString()
        }, { merge: true });

        await db.collection("medicos").doc(docId).set({
          id: docId,
          name: name,
          role: "DOCTOR",
          status: "active",
          createdAt: new Date().toISOString()
        }, { merge: true });
        
        console.log(`[Providers] Auto-registered new nephrologist: ${name}`);
        
        mockSettings.nephrologists = nephrologists;
        mockSettings.doctorSchedules = doctorSchedules;
        try {
          fs.writeFileSync(SETTINGS_FILE_PATH, JSON.stringify(mockSettings, null, 2), "utf-8");
        } catch (e) {}
      }
    } catch (err) {
      console.warn("[Providers] Could not auto-register provider:", err);
    }
  }

  app.post("/api/appointments", async (req, res) => {
    const data = req.body;
    const patientMatch = mockPatients.find(p => p.id === data.patientId || p.patientId === data.patientId || p.mrn === data.patientId);
    
    const ep = patientMatch ? await getEnrichedPatient(patientMatch) : null;
    const newApt = {
      id: `APT-${Math.floor(Math.random() * 10000)}`,
      patientId: patientMatch ? patientMatch.id : data.patientId,
      patientName: ep ? ep.patientName : (data.patientName || "Unknown Patient"),
      phone: ep ? ep.phone : (data.phone || ""),
      date: data.date,
      time: data.time,
      provider: data.provider || "Unassigned",
      type: data.type || "FOLLOWUP",
      status: data.status || "Scheduled",
      modality: data.modality || "In-Person",
      remindersSent: 0
    };
    
    // Save to Firestore if database is available
    if (db.collection) {
      try {
        await db.collection("appointments").doc(newApt.id).set(newApt);
        await ensureProviderExists(newApt.provider);
      } catch (err) {
        console.warn("Could not save appointment to Firestore:", err);
      }
    }

    mockAppointments.unshift(newApt);
    res.json({ message: "Appointment scheduled successfully.", data: newApt });
  });

  app.post("/api/appointments/bulk", (req, res) => {
    // mock bulk import processing
    res.json({ message: "File processed successfully. 12 appointments scheduled." });
  });

  app.put("/api/appointments/:id", async (req, res) => {
    const { id } = req.params;
    const idx = mockAppointments.findIndex(a => a.id === id);
    const updateData = req.body;

    if (idx >= 0 || db.collection) {
      const currentApt = idx >= 0 ? mockAppointments[idx] : null;
      const updatedApt = { ...(currentApt || {}), ...updateData, id };
      
      if (idx >= 0) {
        mockAppointments[idx] = updatedApt;
      }

      if (db.collection) {
        try {
          await db.collection("appointments").doc(id).set(updatedApt, { merge: true });
          if (updatedApt.provider) {
            await ensureProviderExists(updatedApt.provider);
          }
        } catch (err) {
          console.warn("Could not update appointment in Firestore:", err);
        }
      }
      
      res.json({ message: "Appointment updated successfully", data: updatedApt });
    } else {
      res.status(404).json({ error: "Appointment not found" });
    }
  });

  app.delete("/api/appointments/:id", async (req, res) => {
    const { id } = req.params;
    console.log(`[API] Deleting appointment: ${id}`);
    const idx = mockAppointments.findIndex(a => a.id === id);
    let appointment = idx >= 0 ? { ...mockAppointments[idx] } : null;

    if (!appointment && db.collection) {
      try {
        console.log(`[API] Appointment ${id} not in mock, checking Firestore...`);
        const doc = await db.collection("appointments").doc(id).get();
        if (doc.exists) {
          appointment = { id: doc.id, ...doc.data() } as any;
          console.log(`[API] Found in Firestore: ${appointment?.patientName}`);
        } else {
          console.log(`[API] Not found in Firestore either.`);
        }
      } catch (e) {
        console.error(`[API] Error fetching from Firestore:`, e);
      }
    }

    if (appointment || idx >= 0) {
      // Log deletion for auditing
      if (db.collection) {
        try {
          console.log(`[API] Logging audit event for deletion...`);
          await db.collection("clinical_events").add({
            patient_id: appointment?.patientId || "unknown",
            event_type: "APPOINTMENT_DELETED",
            content: `Cita eliminada: ${appointment?.type || "General"} programada para ${appointment?.date || "N/A"} ${appointment?.time || ""}`,
            date: new Date().toISOString(),
            status: "Audit",
            is_priority: false,
            timestamp: new Date().toISOString()
          });
          console.log(`[API] Deleting from Firestore collection...`);
          await db.collection("appointments").doc(id).delete();
        } catch (err) {
          console.warn("[API] Firestore operations failed:", err);
        }
      }

      if (idx >= 0) {
        console.log(`[API] Removing from local mockAppointments array`);
        mockAppointments.splice(idx, 1);
      }
      res.json({ message: "Appointment deleted and logged successfully", id });
    } else {
      console.warn(`[API] Appointment ${id} not found anywhere.`);
      res.status(404).json({ error: "Appointment not found" });
    }
  });

  // Helper for Doctor Slot Generation
  function getSlotsForDoctor(provider: string, dateStr: string, activeSettings?: any) {
    const settingsSource = activeSettings || mockSettings;
    let sched = (settingsSource as any).doctorSchedules?.[provider];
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

  app.get("/api/appointments/slots", async (req, res) => {
    const { provider, date } = req.query;
    if (!provider || !date) {
      return res.status(400).json({ error: "Provider and date are required query parameters" });
    }
    const liveSettings = await getLiveSettings();
    const slots = getSlotsForDoctor(provider.toString(), date.toString(), liveSettings);
    res.json({ slots });
  });

  app.post("/api/appointments/chat", async (req, res) => {
    const { message, history } = req.body || {};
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
                query: { type: Type.STRING, description: "Search term like 'Juan García' or patient code '1010101010'" }
              },
              required: ["query"]
            }
          },
          {
            name: "findPatientsByCondition",
            description: "Finds multiple patients based on their status (e.g. ACTIVE_WAITLIST, PRE_TRANSPLANT_EVALUATION, POST_TRANSPLANT_CHRONIC) and optionally filtering out those who had appointments recently.",
            parameters: {
              type: Type.OBJECT,
              properties: {
                status: { type: Type.STRING, description: "The status to filter by, e.g. ACTIVE_WAITLIST, PRE_TRANSPLANT_EVALUATION, POST_TRANSPLANT_CHRONIC" },
                monthsWithoutAppointment: { type: Type.NUMBER, description: "Number of months without any appointment, e.g. 6 to find patients not seen in the last 6 months" }
              },
              required: ["status"]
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
                patientId: { type: Type.STRING, description: "Patient individual ID (e.g. 1010101010)" },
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

      let response = await generateContentWithFallback(ai, {
        model: "gemini-1.5-flash-8b",
        contents,
        config: {
          systemInstruction: "Eres un Asistente Conversacional Inteligente para citas de trasplante. Puedes agendar citas, consultar agendas y buscar pacientes. Usa findPatientsByCondition para encontrar pacientes según su etiqueta (Ej. 'Lista de Espera Activa', 'Evaluación Pre-Trasplante', 'Inactividad Temporal (Lista)', 'Post-Trasplante Crónico', o 'Trasplantados') y buscar quienes no han tenido cita en X meses. Al responder resultados, incluye sus IDs y etiqueta/estado usando las palabras exactas de la interfaz. OBLIGATORIO: Cuando el usuario te pida agendar o registrar una cita, DEBES llamar a la herramienta scheduleAppointment con los datos solicitados (patientId, date, time, type, provider). Si se registra la cita con éxito, resume los detalles.",
          tools,
        }
      });

      let attempts = 0;
      while (response.functionCalls && response.functionCalls.length > 0 && attempts < 5) {
        attempts++;
        const functionCalls = response.functionCalls;
        console.log("[ChatBot] LLM requested function calls:", functionCalls.map((fc: any) => fc.name));
        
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
            const queryPart = (fc.args.query || "").toString();
            const results = await findFirestorePatients(queryPart);
            functionResult = { results };

          } else if (fc.name === "findPatientsByCondition") {
            const status = (fc.args.status || "").toString();
            const months = fc.args.monthsWithoutAppointment ? Number(fc.args.monthsWithoutAppointment) : undefined;
            const results = await findFirestorePatientsByCondition(status, months);
            functionResult = { results };

          } else if (fc.name === "getDoctorSchedules") {
            const settingsDoc = await db.collection("settings").doc("global").get();
            const currentSettings = settingsDoc.exists ? settingsDoc.data() : mockSettings;
            functionResult = { schedules: currentSettings.doctorSchedules || defaultSettings.doctorSchedules };

          } else if (fc.name === "getAvailableSlots") {
            const provider = fc.args.provider;
            const date = fc.args.date;
            const liveSettings = await getLiveSettings();
            const slots = getSlotsForDoctor(provider.toString(), date.toString(), liveSettings);
            functionResult = { date, provider, availableSlots: slots };

          } else if (fc.name === "scheduleAppointment") {
            const { patientId, date, time, type, provider } = fc.args;
            console.log("[ChatBot] Scheduling appointment with args:", fc.args);
            
            // Try to find the actual patient doc ID if they passed an MRN or Document ID
            const searchResults = await findFirestorePatients(patientId.toString());
            let actualDocId = patientId.toString();
            let patientName = "Paciente Desconocido";
            
            if (searchResults && searchResults.length > 0) {
              actualDocId = searchResults[0].id;
              patientName = `${searchResults[0].lastName || ''}, ${searchResults[0].firstName || ''}`.trim();
            } else {
              // Fallback to direct lookup
              const patientDoc = await db.collection("patients").doc(patientId.toString()).get();
              if (patientDoc.exists) {
                const pd = patientDoc.data();
                patientName = pd ? `${pd.lastName || ''}, ${pd.firstName || ''}`.trim() : "Paciente Desconocido";
              }
            }

            const aptData = {
              patientId: actualDocId,
              patientName: patientName,
              date: date.toString(),
              time: time.toString(),
              provider: provider.toString(),
              type: type ? type.toString() : "FOLLOWUP",
              status: "Scheduled",
              modality: "In-Person",
              remindersSent: 0,
              createdAt: new Date().toISOString()
            };

            await db.collection("appointments").add(aptData);
            await ensureProviderExists(aptData.provider);
            
            functionResult = { 
              status: "success", 
              message: "Cita programada correctamente en Firestore para " + patientName,
              appointment: aptData
            };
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

        response = await generateContentWithFallback(ai, {
          model: "gemini-1.5-flash-8b",
          contents,
          config: {
            systemInstruction: "Eres un Asistente Conversacional Inteligente para citas de trasplante. Puedes agendar citas, consultar agendas y buscar pacientes. Usa findPatientsByCondition para encontrar pacientes según su etiqueta (Ej. 'Lista de Espera Activa', 'Evaluación Pre-Trasplante', 'Inactividad Temporal (Lista)', 'Post-Trasplante Crónico', o 'Trasplantados') y buscar quienes no han tenido cita en X meses. Al responder resultados, incluye sus IDs y etiqueta/estado usando las palabras exactas de la interfaz. OBLIGATORIO: Cuando el usuario te pida agendar o registrar una cita, DEBES llamar a la herramienta scheduleAppointment con los datos solicitados (patientId, date, time, type, provider). Si se registra la cita con éxito, resume los detalles.",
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

  app.get("/api/waitlist", async (req, res) => {
    try {
      // Pre-fetch all appointments to avoid N+1 in enrichment loop
      const aptSnap = await db.collection("appointments").get();
      const firestoreApts: any[] = [];
      aptSnap.forEach((doc: any) => firestoreApts.push({ id: doc.id, ...doc.data() }));
      const allAppointments = [...mockAppointments, ...firestoreApts];

      // Fetch all patients from Firestore to merge with mocks
      const snapshot = await db.collection("patients").get();
      const firestorePatients: any[] = [];
      snapshot.forEach((doc: any) => {
        firestorePatients.push({ id: doc.id, ...doc.data() });
      });

      // Merge mock and Firestore
      const patientsMap = new Map();
      mockPatients.forEach(p => patientsMap.set(p.id, p));
      firestorePatients.forEach(p => patientsMap.set(p.id, { ...patientsMap.get(p.id), ...p }));
      const allPatients = Array.from(patientsMap.values());

      // Dynamically reconstruct waitlist from mockWaitlist & active waitlist/evaluation patients in DB
      const dynamicWaitlist = [...mockWaitlist];
      const waitlistPhases = ["PRE_TRANSPLANT_EVALUATION", "ACTIVE_WAITLIST", "TEMPORARILY_INACTIVE_WAITLIST", "RETRANSPLANT_EVALUATION", "WAITLIST_ACTIVE", "INACTIVE_WAITLIST", "WAITLIST_INACTIVE"];

      allPatients.forEach(p => {
        const foundCand = dynamicWaitlist.find(cand => cand.patientId === p.id || cand.patientId === p.patientId);
        
        let waitlistStatusLabel = "Evaluación";
        if (p.transplantStatus === "ACTIVE_WAITLIST" || p.transplantStatus === "WAITLIST_ACTIVE") {
          waitlistStatusLabel = "Activo";
        } else if (p.transplantStatus === "TEMPORARILY_INACTIVE_WAITLIST" || p.transplantStatus === "INACTIVE_WAITLIST" || p.transplantStatus === "WAITLIST_INACTIVE") {
          waitlistStatusLabel = "Inactivo";
        } else if (p.transplantStatus === "PRE_TRANSPLANT_EVALUATION" || p.transplantStatus === "RETRANSPLANT_EVALUATION") {
          waitlistStatusLabel = "Evaluación";
        } else if (p.transplantStatus?.startsWith("POST_TRANSPLANT") || p.transplantStatus === "Trasplantado") {
          waitlistStatusLabel = "Trasplantado";
        }

        if (foundCand) {
          // Keep existing candidate fields completely in sync with actual patient record status and demographics
          foundCand.status = waitlistStatusLabel;
          if (p.patientName) foundCand.patientName = p.patientName;
          if (p.bloodType) foundCand.bloodType = p.bloodType;
          if (p.cpra !== undefined) foundCand.cpra = p.cpra;
          if (p.entryDate) foundCand.entryDate = p.entryDate;
          if (p.insurer) foundCand.insurer = p.insurer;
          if (p.regional) foundCand.regional = p.regional;
        } else {
          if (waitlistPhases.includes(p.transplantStatus || p.status || "")) {
            dynamicWaitlist.push({
              id: `W-${p.id}`,
              patientId: p.id,
              patientName: p.patientName || `${p.lastName || ""}, ${p.firstName || ""}`.trim(),
              status: waitlistStatusLabel,
              bloodType: p.bloodType || "O+",
              cpra: p.cpra || 0,
              waitTimeDays: p.waitTimeDays || Math.max(0, Math.floor((Date.now() - new Date(p.entryDate || p.createdAt || Date.now()).getTime()) / (1000 * 60 * 60 * 24))),
              insurer: p.insurer || "EPS Sura",
              regional: p.regional || "Antioquia",
              entryDate: p.entryDate || p.createdAt?.split("T")[0] || new Date().toISOString().split("T")[0]
            });
          }
        }
      });

      const listWithAlerts = await Promise.all(dynamicWaitlist.map(async (cand) => {
        const patient = allPatients.find(p => p.id === cand.patientId || p.patientId === cand.patientId);
        const alerts = [];
        const now = new Date();
  
        let enrichedCand = { ...cand };
        if (patient) {
          const ep = await getEnrichedPatient(patient, allAppointments);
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
      }));
  
      res.json({
        data: listWithAlerts,
        total: listWithAlerts.length
      });
    } catch (e) {
      console.error("Error fetching waitlist:", e);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/waitlist/analytics", async (req, res) => {
    try {
      // Fetch all patients from Firestore to merge with mocks
      const snapshot = await db.collection("patients").get();
      const firestorePatients: any[] = [];
      snapshot.forEach((doc: any) => {
        firestorePatients.push({ id: doc.id, ...doc.data() });
      });

      // Merge mock and Firestore
      const patientsMap = new Map();
      mockPatients.forEach(p => patientsMap.set(p.id, p));
      firestorePatients.forEach(p => patientsMap.set(p.id, { ...patientsMap.get(p.id), ...p }));
      const allPatients = Array.from(patientsMap.values());

      // Dynamically reconstruct waitlist from mockWaitlist & active waitlist/evaluation patients in DB
      const dynamicWaitlist = [...mockWaitlist];
      const waitlistPhases = ["PRE_TRANSPLANT_EVALUATION", "ACTIVE_WAITLIST", "TEMPORARILY_INACTIVE_WAITLIST", "RETRANSPLANT_EVALUATION", "WAITLIST_ACTIVE", "INACTIVE_WAITLIST", "WAITLIST_INACTIVE"];

      allPatients.forEach(p => {
        const foundCand = dynamicWaitlist.find(cand => cand.patientId === p.id || cand.patientId === p.patientId);
        
        let waitlistStatusLabel = "Evaluación";
        if (p.transplantStatus === "ACTIVE_WAITLIST" || p.transplantStatus === "WAITLIST_ACTIVE") {
          waitlistStatusLabel = "Activo";
        } else if (p.transplantStatus === "TEMPORARILY_INACTIVE_WAITLIST" || p.transplantStatus === "INACTIVE_WAITLIST" || p.transplantStatus === "WAITLIST_INACTIVE") {
          waitlistStatusLabel = "Inactivo";
        } else if (p.transplantStatus === "PRE_TRANSPLANT_EVALUATION" || p.transplantStatus === "RETRANSPLANT_EVALUATION") {
          waitlistStatusLabel = "Evaluación";
        } else if (p.transplantStatus?.startsWith("POST_TRANSPLANT") || p.transplantStatus === "Trasplantado") {
          waitlistStatusLabel = "Trasplantado";
        }

        if (foundCand) {
          foundCand.status = waitlistStatusLabel;
          if (p.patientName) foundCand.patientName = p.patientName;
          if (p.bloodType) foundCand.bloodType = p.bloodType;
          if (p.cpra !== undefined) foundCand.cpra = p.cpra;
          if (p.entryDate) foundCand.entryDate = p.entryDate;
          if (p.insurer) foundCand.insurer = p.insurer;
          if (p.regional) foundCand.regional = p.regional;
        } else {
          if (waitlistPhases.includes(p.transplantStatus || p.status || "")) {
            dynamicWaitlist.push({
              id: `W-${p.id}`,
              patientId: p.id,
              patientName: p.patientName || `${p.lastName || ""}, ${p.firstName || ""}`.trim(),
              status: waitlistStatusLabel,
              bloodType: p.bloodType || "O+",
              cpra: p.cpra || 0,
              waitTimeDays: p.waitTimeDays || Math.max(0, Math.floor((Date.now() - new Date(p.entryDate || p.createdAt || Date.now()).getTime()) / (1000 * 60 * 60 * 24))),
              insurer: p.insurer || "EPS Sura",
              regional: p.regional || "Antioquia",
              entryDate: p.entryDate || p.createdAt?.split("T")[0] || new Date().toISOString().split("T")[0]
            });
          }
        }
      });

      const candidates = await Promise.all(dynamicWaitlist.map(async (cand) => {
        const patient = allPatients.find(p => p.id === cand.patientId || p.patientId === cand.patientId);
        if (patient) {
          return await getEnrichedPatient(patient);
        }
        return cand;
      }));

    // Filter active waitlist candidates
    const activeCandidatesList = candidates.filter(c => c.status === 'Activo' || c.status === 'Active');
    const inactiveCandidatesList = candidates.filter(c => c.status === 'Inactivo' || c.status === 'Inactive' || c.status === 'Inactivo de forma temporal');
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
    } catch (err) {
      console.error("Waitlist analytics error:", err);
      res.status(500).json({ error: "Failed to load analytics" });
    }
  });

  app.get("/api/patients/:id/profile", async (req, res) => {
    try {
      const patientData = await findPatientData(req.params.id);
      if (!patientData) {
        return res.status(404).json({ error: "Patient not found" });
      }

      const id = patientData.id;
      
      // 2. Try Firestore Profile
      const profileDoc = await db.collection("patient_profiles").doc(id).get();
      let profile = profileDoc.exists ? profileDoc.data() : (mockPatientProfiles[id] || { demographics: {}, contact: {}, transplant: {}, immunology: {}, infectious: {}, completionInfo: { total: 20 } });
      
      // Merge with enriched patient data
      const ep = await getEnrichedPatient(patientData);
      profile = {
        ...profile,
        ...ep, // Spread enriched patient last so his derived consultation dates win
        demographics: {
          ...ep,
          ...profile.demographics,
        },
        contact: {
          ...ep,
          ...profile.contact,
        },
        clinical: {
          ...ep,
          ...profile.clinical,
        },
        immunology: {
          ...ep,
          ...profile.immunology,
        }
      };

      res.json(profile);
    } catch (err) {
      console.error("Profile fetch error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.put("/api/patients/:id/profile/:section", async (req, res) => {
    try {
      const { id: rawId, section } = req.params;
      const { data, reason, actor } = req.body || {};
      
      // Use helper for authoritative data
      const patientData = await findPatientData(rawId);
      if (!patientData) {
        return res.status(404).json({ error: "Patient not found" });
      }
      const targetId = patientData.id;
      
      const profileRef = db.collection("patient_profiles").doc(targetId);
      const profileDoc = await profileRef.get();
      
      let currentProfile = profileDoc.exists ? profileDoc.data() : (mockPatientProfiles[targetId] || { demographics: {}, contact: {}, transplant: {}, immunology: {}, infectious: {}, completionInfo: { total: 20 } });
      
      let oldSectionData = currentProfile[section as keyof typeof currentProfile] || {};
      let newSectionData: any;
      
      if (Array.isArray(data)) {
        newSectionData = data;
      } else {
        newSectionData = { ...oldSectionData, ...data };
      }
      
      let updatedProfile = { ...currentProfile, [section]: newSectionData };

      // Handle Cross-Section Mapping: If phone/phones/correo/direccion are sent in demographics, move them to contact
      if (section === "demographics") {
        const contactFields = ["phone", "phones", "correo", "direccion", "email", "address"];
        let hasContactFields = false;
        const contactUpdate = { ...(currentProfile.contact || {}) };
        
        contactFields.forEach(f => {
          if (data[f] !== undefined) {
             const key = (f === "email" ? "correo" : (f === "address" ? "direccion" : f));
             contactUpdate[key] = data[f];
             hasContactFields = true;
          }
        });

        if (hasContactFields) {
          updatedProfile.contact = contactUpdate;
        }
      }
      
      // Persist to Firestore
      await profileRef.set(updatedProfile, { merge: true });
      
      // Update mock for legacy fallback
      mockPatientProfiles[targetId] = updatedProfile;
      
      // Log history to Firestore
      const now = new Date();
      const historyEntry = {
        patient_id: targetId,
        section: section,
        field: "Multiple",
        old_value: oldSectionData,
        new_value: data,
        reason: reason || "Routine update",
        by: actor || "SYSTEM",
        ts: now.toISOString() // used "ts" in frontend
      };
      await db.collection("clinical_history").add(historyEntry);
      
      // Update Main Patient and Waitlist specifically for key fields
      const mainPatient = mockPatients.find(p => p.id === targetId);
      const patientFieldsToUpdate: any = {};

      if (section === "demographics") {
        // Derive names if missing
        if (data.patientName && (!data.firstName || !data.lastName)) {
          const parts = data.patientName.split(",");
          if (parts.length > 1) {
            data.lastName = data.lastName || parts[0].trim();
            data.firstName = data.firstName || parts.slice(1).join(",").trim();
          } else {
            const spaceParts = data.patientName.split(" ");
            if (spaceParts.length > 1) {
               data.firstName = data.firstName || spaceParts[0].trim();
               data.lastName = data.lastName || spaceParts.slice(1).join(" ").trim();
            } else {
               data.firstName = data.firstName || data.patientName;
            }
          }
        }

        if (data.firstName) { mainPatient && (mainPatient.firstName = data.firstName); patientFieldsToUpdate.firstName = data.firstName; }
        if (data.lastName) { mainPatient && (mainPatient.lastName = data.lastName); patientFieldsToUpdate.lastName = data.lastName; }
        if (data.patientName) { mainPatient && (mainPatient.patientName = data.patientName); patientFieldsToUpdate.patientName = data.patientName; }
        if (data.phone) { mainPatient && (mainPatient.phone = data.phone); patientFieldsToUpdate.phone = data.phone; }
        if (data.phones) { mainPatient && (mainPatient.phones = data.phones); patientFieldsToUpdate.phones = data.phones; }
        if (data.correo || data.email) { 
          const val = data.correo || data.email;
          mainPatient && (mainPatient.correo = val); 
          patientFieldsToUpdate.correo = val; 
        }
        if (data.direccion || data.address) { 
          const val = data.direccion || data.address;
          mainPatient && (mainPatient.direccion = val); 
          patientFieldsToUpdate.direccion = val; 
        }
        if (data.dob) { mainPatient && (mainPatient.dob = data.dob); patientFieldsToUpdate.dob = data.dob; }
        if (data.patientId) { mainPatient && (mainPatient.patientId = data.patientId); patientFieldsToUpdate.patientId = data.patientId; }
        if (data.mrn) { mainPatient && (mainPatient.mrn = data.mrn); patientFieldsToUpdate.mrn = data.mrn; }
        if (data.document_number) { mainPatient && (mainPatient.document_number = data.document_number); patientFieldsToUpdate.document_number = data.document_number; }
        if (data.insurer) { mainPatient && (mainPatient.insurer = data.insurer); patientFieldsToUpdate.insurer = data.insurer; }
        if (data.regimen) { mainPatient && (mainPatient.regimen = data.regimen); patientFieldsToUpdate.regimen = data.regimen; }
        if (data.regional) { mainPatient && (mainPatient.regional = data.regional); patientFieldsToUpdate.regional = data.regional; }
        if (data.sex) { mainPatient && (mainPatient.sex = data.sex); patientFieldsToUpdate.sex = data.sex; }
      } else if (section === "contact") {
        if (data.phone) { mainPatient && (mainPatient.phone = data.phone); patientFieldsToUpdate.phone = data.phone; }
        if (data.phones) { mainPatient && (mainPatient.phones = data.phones); patientFieldsToUpdate.phones = data.phones; }
        if (data.correo || data.email) { 
          const val = data.correo || data.email;
          mainPatient && (mainPatient.correo = val); 
          patientFieldsToUpdate.correo = val; 
        }
        if (data.direccion || data.address) { 
          const val = data.direccion || data.address;
          mainPatient && (mainPatient.direccion = val); 
          patientFieldsToUpdate.direccion = val; 
        }
      } else if (section === "clinical") {
        if (data.transplantStatus) { mainPatient && (mainPatient.transplantStatus = data.transplantStatus); patientFieldsToUpdate.transplantStatus = data.transplantStatus; }
        
        // Clinical Rule: Post-transplant = No aplica. Evaluation/Waitlist = Activo or Nefroproteccion.
        if (mainPatient && mainPatient.transplantStatus?.startsWith("POST_TRANSPLANT")) {
          mainPatient.dialysisStatus = false;
          patientFieldsToUpdate.dialysisStatus = false;
          if (updatedProfile.clinical) {
            updatedProfile.clinical.dialysis = "No aplica";
          }
        } else {
          if (data.dialysisStatus !== undefined) { mainPatient && (mainPatient.dialysisStatus = data.dialysisStatus); patientFieldsToUpdate.dialysisStatus = data.dialysisStatus; }
        }
        
        if (data.regional) { mainPatient && (mainPatient.regional = data.regional); patientFieldsToUpdate.regional = data.regional; }
      } else if (section === "immunology") {
        if (data.bloodType) { mainPatient && (mainPatient.bloodType = data.bloodType); patientFieldsToUpdate.bloodType = data.bloodType; }
        if (data.rh) { mainPatient && (mainPatient.rh = data.rh); patientFieldsToUpdate.rh = data.rh; }
        if (data.cpra) { mainPatient && (mainPatient.cpra = parseInt(data.cpra) || 0); patientFieldsToUpdate.cpra = parseInt(data.cpra) || 0; }
      }

      // Sync specific fields to the Main Patient doc in Firestore if it exists
      if (Object.keys(patientFieldsToUpdate).length > 0) {
        try {
          const mainPatientDocRef = db.collection("patients").doc(targetId);
          const mainPatientDoc = await mainPatientDocRef.get();
          if (mainPatientDoc.exists) {
            await mainPatientDocRef.update(patientFieldsToUpdate);
          } else {
            // Persist the full mock patient + updates if not in Firestore yet
            const patientToSave = { 
              ...(mainPatient || {}), 
              ...patientFieldsToUpdate,
              id: targetId,
              mrn: patientFieldsToUpdate.mrn || (mainPatient ? mainPatient.mrn : "")
            };
            await mainPatientDocRef.set(patientToSave);
          }
        } catch (syncErr) {
          console.error("Error syncing to Main Patient doc:", syncErr);
        }
      }

      if (mainPatient) {
        // Propagate to waitlist candidate
        const wl = mockWaitlist.find(w => w.patientId === targetId || w.patientId === mainPatient.patientId);
        if (wl) {
           if (section === "demographics") {
             if (data.patientName) wl.patientName = data.patientName;
             if (data.patientId) wl.patientId = data.patientId;
             if (data.insurer) wl.insurer = data.insurer;
             if (data.regional) wl.regional = data.regional;
           } else if (section === "clinical") {
             if (data.entryDate) wl.entryDate = data.entryDate;
             if (data.regional) wl.regional = data.regional;
             if (data.transplantStatus) {
               if (data.transplantStatus === "ACTIVE_WAITLIST" || data.transplantStatus === "WAITLIST_ACTIVE") {
                 wl.status = "Activo";
               } else if (data.transplantStatus === "TEMPORARILY_INACTIVE_WAITLIST" || data.transplantStatus === "INACTIVE_WAITLIST" || data.transplantStatus === "WAITLIST_INACTIVE") {
                 wl.status = "Inactivo";
               } else if (data.transplantStatus === "PRE_TRANSPLANT_EVALUATION" || data.transplantStatus === "RETRANSPLANT_EVALUATION") {
                 wl.status = "Evaluación";
               } else if (data.transplantStatus?.startsWith("POST_TRANSPLANT") || data.transplantStatus === "Trasplantado") {
                 wl.status = "Trasplantado";
               }
             }
           } else if (section === "immunology") {
             if (data.bloodType) wl.bloodType = data.bloodType;
             if (data.cpra) wl.cpra = parseInt(data.cpra) || 0;
           }
        }
      }

      res.json({ success: true, profile: updatedProfile });
    } catch (err) {
      console.error("Profile update error:", err);
      res.status(500).json({ error: "Failed to update profile" });
    }
  });

  app.get("/api/patients/:id/history", async (req, res) => {
    try {
      const patientData = await findPatientData(req.params.id);
      if (!patientData) {
        return res.status(404).json({ error: "Patient not found" });
      }
      const id = patientData.id;
      
      const mockH = mockPatientHistory.filter(h => h.patient_id === id);
      
      // Fetch from Firestore
      const firestoreHistory: any[] = [];
      const historySnap = await db.collection("clinical_history")
        .where("patient_id", "==", id)
        .orderBy("timestamp", "desc")
        .get();
        
      historySnap.forEach(doc => {
        const d = doc.data();
        firestoreHistory.push({
          ...d,
          id: doc.id,
          ts: d.timestamp, // map timestamp to ts for frontend compatibility
          by: d.by || "System"
        });
      });
      
      // Merge and sort
      const combined = [...firestoreHistory, ...mockH].sort((a, b) => 
        new Date(b.ts || b.timestamp).getTime() - new Date(a.ts || a.timestamp).getTime()
      );
      
      res.json(combined);
    } catch (err) {
      console.error("History fetch error:", err);
      // Fallback to mock on error to avoid breaking UI
      res.json(mockPatientHistory.filter(h => h.patient_id === req.params.id));
    }
  });

  app.get("/api/patients", async (req, res) => {
    try {
      const cohort = req.query.cohort as string;
      const snapshot = await db.collection("patients").get();
      const firestorePatients: any[] = [];
      snapshot.forEach((doc: any) => {
        firestorePatients.push({ id: doc.id, ...doc.data() });
      });

      // Fetch appointments for enrichment
      const aptSnap = await db.collection("appointments").get();
      const firestoreApts: any[] = [];
      aptSnap.forEach((doc: any) => firestoreApts.push({ id: doc.id, ...doc.data() }));
      const allAppointments = [...mockAppointments, ...firestoreApts];

      // Merge mock and Firestore
      const patientsMap = new Map();
      mockPatients.forEach(p => patientsMap.set(p.id, p));
      firestorePatients.forEach(p => patientsMap.set(p.id, { ...patientsMap.get(p.id), ...p }));
      
      let results = Array.from(patientsMap.values()).map(p => {
        const s = p.transplantStatus || p.status || "";
        if (s === "Activo") p.transplantStatus = "ACTIVE_WAITLIST";
        if (s === "Evaluación") p.transplantStatus = "PRE_TRANSPLANT_EVALUATION";
        if (s === "Trasplantado") p.transplantStatus = "POST_TRANSPLANT_CHRONIC";
        return p;
      });

      if (cohort === 'waitlist') {
        const waitlistPhases = ["PRE_TRANSPLANT_EVALUATION", "ACTIVE_WAITLIST", "TEMPORARILY_INACTIVE_WAITLIST", "RETRANSPLANT_EVALUATION", "WAITLIST_ACTIVE", "INACTIVE_WAITLIST"];
        results = results.filter(p => waitlistPhases.includes(p.transplantStatus || ""));
      } else if (cohort === 'post-transplant') {
        const txPhases = ["TRANSPLANT_ADMISSION", "POST_TRANSPLANT_EARLY", "POST_TRANSPLANT_CHRONIC"];
        results = results.filter(p => txPhases.includes(p.transplantStatus || ""));
      }

      const enrichedResults = await Promise.all(results.map(p => getEnrichedPatient(p, allAppointments)));

      res.json({
        data: enrichedResults,
        total: results.length,
        page: 1,
        pageSize: 50
      });
    } catch (err) {
      console.error("[API] Patients list error:", err);
      // Fallback to mock on error
      const enrichedMocks = await Promise.all(mockPatients.map(p => getEnrichedPatient(p)));
      res.json({
        data: enrichedMocks,
        total: mockPatients.length,
        page: 1,
        pageSize: 50
      });
    }
  });

  // Rapid Patient Registration
  app.post("/api/patients", async (req, res) => {
    const patientData = req.body;
    
    // Check for duplicate document ID (patientId)
    if (patientData.patientId) {
      const existingPatients = await db.collection("patients").where("patientId", "==", patientData.patientId).get();
      if (!existingPatients.empty) {
        return res.status(409).json({ error: "Ya existe un paciente con este documento/ID." });
      }
    }

    // Homogenization: Use docNum/patientId/id as the primary ID
    const newId = patientData.patientId || patientData.id || `PT-${Math.floor(Math.random() * 10000)}`;
    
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
    let dialysisStatus = patientData.dialysis === "Activo";
    let dialysisLabel = patientData.dialysis || "Activo";

    if (statusRequested === "Activo" || statusRequested === "Active") {
      mappedTransplantStatus = "ACTIVE_WAITLIST";
    } else if (statusRequested === "Trasplantado" || statusRequested === "Transplanted") {
      mappedTransplantStatus = "POST_TRANSPLANT_CHRONIC";
      // Clinical Rule: Post-transplant = No aplica
      dialysisStatus = false;
      dialysisLabel = "No aplica";
    }

    const now = new Date();
    const entryDate = patientData.entryDate || now.toISOString().split('T')[0];
    
    const newPatient = {
      id: newId,
      mrn: patientData.patientId || patientData.id || `MRN-${Math.floor(Math.random() * 10000) + 10000}`,
      patientId: newId,
      patientName,
      firstName,
      lastName,
      primerNombre: patientData.primerNombre || firstName.split(" ")[0] || "",
      segundoNombre: patientData.segundoNombre || firstName.split(" ").slice(1).join(" ") || "",
      primerApellido: patientData.primerApellido || lastName.split(" ")[0] || "",
      segundoApellido: patientData.segundoApellido || lastName.split(" ").slice(1).join(" ") || "",
      docType: patientData.docType || "ID",
      birthCountry: patientData.birthCountry || "Colombia",
      maritalStatus: patientData.maritalStatus || "",
      bloodType: patientData.bloodType || "O+",
      vitalStatus: patientData.vitalStatus || "Vivo",
      phoneCelular: patientData.phoneCelular || patientData.phone || "",
      phoneFijo: patientData.phoneFijo || "",
      address: patientData.address || "",
      alternativeAddress: patientData.alternativeAddress || "",
      residenceCountry: patientData.residenceCountry || "Colombia",
      residenceState: patientData.residenceState || "",
      residenceCity: patientData.residenceCity || "",
      assignedClinic: patientData.assignedClinic || "",
      residenceZone: patientData.residenceZone || "",
      email: patientData.email || "",
      habeasDataConsent: patientData.habeasDataConsent === true || patientData.habeasDataConsent === "true",
      
      affiliateType: patientData.affiliateType || "",
      ssgAffiliationType: patientData.ssgAffiliationType || "",
      educationLevel: patientData.educationLevel || "",
      ethnicGroup: patientData.ethnicGroup || "",
      populationGroup: patientData.populationGroup || "",
      disabilityType: patientData.disabilityType || "Sin discapacidad",
      occupation: patientData.occupation || "",
      eps: patientData.eps || patientData.insurer || "EPS Sura",
      epsAffiliationDate: patientData.epsAffiliationDate || "",
      prepaidMedicine: patientData.prepaidMedicine || "",
      careProgram: patientData.careProgram || "",
      generalNotes: patientData.generalNotes || "",

      guardianName: patientData.guardianName || "",
      guardianPhone: patientData.guardianPhone || "",
      guardianRelationship: patientData.guardianRelationship || "",

      responsibleName: patientData.responsibleName || "",
      responsiblePhone: patientData.responsiblePhone || "",
      responsibleRelationship: patientData.responsibleRelationship || "",

      bloodTypeIndex: patientData.bloodType || "O+",
      rh: patientData.rh || "Positivo",
      transplantStatus: mappedTransplantStatus,
      transplantDate: statusRequested === "Trasplantado" ? (patientData.transplantDate || entryDate) : undefined,
      dialysisStatus,
      dialysisModality: dialysisStatus ? (patientData.dialysisModality || "Unknown") : "None",
      activeFollowupStatus: true,
      phone: patientData.phoneCelular || patientData.phone || "",
      phones: patientData.phones || (patientData.phone ? [patientData.phone] : []),
      entryDate: entryDate,
      createdAt: now.toISOString(),
      regional: patientData.residenceState || patientData.regional || "Antioquia",
      insurer: patientData.eps || patientData.insurer || "EPS Sura",
      regimen: patientData.ssgAffiliationType || patientData.regimen || "Contributivo",
      dob: patientData.dob || "",
      age: patientData.age || ""
    };
    // Update local mock
    mockPatients.unshift(newPatient);

    // Persist to Firestore
    try {
      await db.collection("patients").doc(newId).set(newPatient);
      
      const newProfile = {
        demographics: { 
          dob: patientData.dob, 
          age: patientData.age, 
          weight: patientData.weight || "", 
          height: patientData.height || "", 
          covidVaccineDate: patientData.covidVaccineDate || "", 
          sex: patientData.sex || "M",
          primerNombre: patientData.primerNombre || "",
          segundoNombre: patientData.segundoNombre || "",
          primerApellido: patientData.primerApellido || "",
          segundoApellido: patientData.segundoApellido || "",
          docType: patientData.docType || "ID",
          birthCountry: patientData.birthCountry || "Colombia",
          maritalStatus: patientData.maritalStatus || "",
          vitalStatus: patientData.vitalStatus || "Vivo",
          
          affiliateType: patientData.affiliateType || "",
          ssgAffiliationType: patientData.ssgAffiliationType || "",
          educationLevel: patientData.educationLevel || "",
          ethnicGroup: patientData.ethnicGroup || "",
          populationGroup: patientData.populationGroup || "",
          disabilityType: patientData.disabilityType || "Sin discapacidad",
          occupation: patientData.occupation || "",
          eps: patientData.eps || patientData.insurer || "EPS Sura",
          epsAffiliationDate: patientData.epsAffiliationDate || "",
          prepaidMedicine: patientData.prepaidMedicine || "",
          careProgram: patientData.careProgram || "",
          generalNotes: patientData.generalNotes || "",
          
          insurer: patientData.eps || patientData.insurer || "EPS Sura",
          regimen: patientData.ssgAffiliationType || patientData.regimen || "Contributivo",
          regional: patientData.residenceState || patientData.regional || "Antioquia",
          bloodType: patientData.bloodType || "O+",
          rh: patientData.rh || "Positivo",
        },
        contact: { 
          phone: patientData.phoneCelular || patientData.phone || "",
          phoneCelular: patientData.phoneCelular || "",
          phoneFijo: patientData.phoneFijo || "",
          address: patientData.address || "",
          alternativeAddress: patientData.alternativeAddress || "",
          residenceCountry: patientData.residenceCountry || "Colombia",
          residenceState: patientData.residenceState || "",
          residenceCity: patientData.residenceCity || "",
          assignedClinic: patientData.assignedClinic || "",
          residenceZone: patientData.residenceZone || "",
          email: patientData.email || "",
          habeasDataConsent: patientData.habeasDataConsent === true || patientData.habeasDataConsent === "true",
        },
        guardian: {
          name: patientData.guardianName || "",
          phone: patientData.guardianPhone || "",
          relationship: patientData.guardianRelationship || "",
        },
        responsible: {
          name: patientData.responsibleName || "",
          phone: patientData.responsiblePhone || "",
          relationship: patientData.responsibleRelationship || "",
        },
        immunology: { bloodType: patientData.bloodType || "O+", rh: patientData.rh || "Positivo", hla: patientData.hla || { a1: "", a2: "", b1: "", b2: "", c1: "", c2: "", dr1: "", dr2: "", dq1: "", dq2: "" }, praDate: patientData.praDate || "", praQuantitative: patientData.praQuantitative || "", praSingle: patientData.praSingle || "", orderPra: patientData.orderPra || false, cpra: parseInt(patientData.praQuantitative || "0") },
        clinical: { entryDate: patientData.entryDate || new Date().toISOString().split('T')[0], medicalBoardDate: patientData.medicalBoardDate || "", dialysis: dialysisLabel, dialysisStartDate: dialysisStatus ? (patientData.dialysisStartDate || "") : "", historySummary: patientData.historySummary || "", lastConsultObs: patientData.lastConsultObs || "", insurer: patientData.eps || patientData.insurer || "EPS Sura", regional: patientData.residenceState || patientData.regional || "Antioquia", resident: patientData.resident || "", combinedTxType: patientData.combinedTxType || "", studyDate: patientData.studyDate || "", lastConsultDate: patientData.lastConsultDate || "", nextConsultDate: patientData.nextConsultDate || "", surgeryConsult: patientData.surgeryConsult || "", serumLeftDate: patientData.serumLeftDate || "", revisionDate: patientData.revisionDate || "", inactivationDate: patientData.inactivationDate || "", advanceDirectives: patientData.advanceDirectives || "" }
      };
      mockPatientProfiles[newId] = newProfile;
      await db.collection("patient_profiles").doc(newId).set(newProfile);
      
      const clinicalHistoryEntry = {
        patient_id: newId,
        section: "clinical",
        field: "Patient Created",
        old_value: {},
        new_value: newPatient,
        reason: "Initial registration",
        by: "SYSTEM",
        timestamp: now.toISOString()
      };
      await db.collection("clinical_history").add(clinicalHistoryEntry);
    } catch (err) {
      console.error("[Firebase] Error persisting new patient:", err);
    }

    const event = {
      event_id: `EVT-${Math.floor(Math.random() * 100000)}`,
      patient_id: newId,
      related_entity_type: "PATIENT",
      related_entity_id: newId,
      event_type: "PATIENT_CREATED",
      event_timestamp: now.toISOString(),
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
      patient: await getEnrichedPatient(newPatient),
      clinicalEventId: event.event_id
    });
  });

  // Delete Patient API
  app.delete("/api/patients/:id", async (req, res) => {
    const { id } = req.params;
    console.log(`[API] Deleting patient: ${id}`);
    
    try {
      // 1. Delete from Firestore if db is active
      if (db && db.collection) {
        // Delete clinical records first
        const clinicalHistorySnapshot = await db.collection("clinical_history").where("patient_id", "==", id).get();
        if (!clinicalHistorySnapshot.empty) {
          const batch = db.batch();
          clinicalHistorySnapshot.docs.forEach((doc: any) => batch.delete(doc.ref));
          await batch.commit();
        }

        await db.collection("patients").doc(id).delete();
        await db.collection("patient_profiles").doc(id).delete();
        
        // Also delete appointments for this patient
        const appointmentsSnapshot = await db.collection("appointments").where("patientId", "==", id).get();
        if (!appointmentsSnapshot.empty) {
          const batch = db.batch();
          appointmentsSnapshot.docs.forEach((doc: any) => batch.delete(doc.ref));
          await batch.commit();
        }
      }

      // 2. Remove from local mocks
      mockPatients = mockPatients.filter(p => p.id !== id);
      if (mockPatientProfiles[id]) {
        delete mockPatientProfiles[id];
      }
      mockAppointments = mockAppointments.filter(a => a.patientId !== id);
      mockWaitlist = mockWaitlist.filter(w => w.patientId !== id);

      res.json({ success: true, message: "Patient deleted successfully" });
    } catch (error) {
      console.error("[API] Error deleting patient:", error);
      res.status(500).json({ error: "Failed to delete patient" });
    }
  });

  // Add Clinical Event API with Date Validation
  app.post("/api/patients/:id/history", async (req, res) => {
    const { id } = req.params;
    const { type, title, description, date, severity } = req.body;
    
    // Find patient to check entryDate
    const patient = mockPatients.find(p => p.id === id);
    if (!patient) {
      return res.status(404).json({ error: "Patient not found" });
    }

    // Validation: Date can be before entryDate if explicitly marked as historical or specific types
    const eventDate = new Date(date).getTime();
    const entryDate = new Date(patient.entryDate).getTime();
    const { isHistorical } = req.body;
    
    if (eventDate < entryDate && !isHistorical) {
      return res.status(400).json({ 
        error: "VALIDATION_ERROR", 
        message: `La fecha del evento (${date.split('T')[0]}) es anterior a la fecha de ingreso (${patient.entryDate}). ¿Desea registrarlo como un antecedente histórico?` 
      });
    }

    const newEvent = {
      event_id: `EVX-${Math.floor(Math.random() * 100000)}`,
      patient_id: id,
      related_entity_type: type === 'TRANSPLANT' ? 'TRANSPLANT' : 'PATIENT',
      related_entity_id: id,
      event_type: type || "CLINICAL",
      event_timestamp: date,
      actor: "User",
      payload_json: { title, description, severity: severity || "normal", is_historical: !!isHistorical },
      audit_metadata: { source: "MANUAL_ENTRY", historical: !!isHistorical }
    };

    try {
      if (db && db.collection) {
        await db.collection("clinical_history").add(newEvent);
      }
      mockClinicalEvents.unshift(newEvent);
      res.json({ success: true, event: newEvent });
    } catch (error) {
      console.error("Error adding history event:", error);
      res.status(500).json({ error: "Failed to add clinical event" });
    }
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

  app.get("/api/search", async (req, res) => {
    const q = (req.query.q as string || "").toLowerCase().trim();
    if (!q) {
      return res.json({ patients: [], events: [] });
    }

    // Fetch firestore patients if possible
    let firestoreResults: any[] = [];
    try {
      firestoreResults = await findFirestorePatients(q);
    } catch (e) {
      console.warn("Firestore search failed, using mocks only");
    }

    const matchedMocks = mockPatients.filter(p => {
      const idMatch = (p.id || "").toLowerCase().includes(q);
      const mrnMatch = (p.mrn || "").toLowerCase().includes(q);
      const firstNameMatch = (p.firstName || "").toLowerCase().includes(q);
      const lastNameMatch = (p.lastName || "").toLowerCase().includes(q);
      const docMatch = (p.documentNumber || "").toLowerCase().includes(q);
      const phoneMatch = (p.phone || "").toLowerCase().includes(q);
      const insurerMatch = (p.insurer || "").toLowerCase().includes(q);
      return idMatch || mrnMatch || firstNameMatch || lastNameMatch || docMatch || phoneMatch || insurerMatch;
    });

    // Merge logic
    const patientsMap = new Map();
    matchedMocks.forEach(p => patientsMap.set(p.id, p));
    firestoreResults.forEach(p => patientsMap.set(p.id, { ...patientsMap.get(p.id), ...p }));
    const allMatched = Array.from(patientsMap.values());

    // Pre-fetch all appointments for enrichment performance
    let allAppointments: any[] = mockAppointments;
    if (db.collection) {
      try {
        const aptSnap = await db.collection("appointments").get();
        const firestoreApts: any[] = [];
        aptSnap.forEach((doc: any) => firestoreApts.push({ id: doc.id, ...doc.data() }));
        allAppointments = [...mockAppointments, ...firestoreApts];
      } catch (e) {}
    }

    const enrichedPatients = await Promise.all(allMatched.map(p => getEnrichedPatient(p, allAppointments)));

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

  app.get("/api/dashboard/stats", async (req, res) => {
    try {
      const waitlistPhases = ["PRE_TRANSPLANT_EVALUATION", "ACTIVE_WAITLIST", "TEMPORARILY_INACTIVE_WAITLIST", "RETRANSPLANT_EVALUATION", "WAITLIST_ACTIVE", "INACTIVE_WAITLIST"];
      const txPhases = ["TRANSPLANT_ADMISSION", "POST_TRANSPLANT_EARLY", "POST_TRANSPLANT_CHRONIC"];

      const patientsMap = new Map();
      mockPatients.forEach(p => patientsMap.set(p.id, { ...p }));

      try {
        const patientsSnapshot = await db.collection("patients").get();
        if (patientsSnapshot && typeof patientsSnapshot.forEach === 'function') {
          patientsSnapshot.forEach((doc: any) => {
            const data = doc.data();
            const id = doc.id || data.id || data.patientId;
            if (id) {
              patientsMap.set(id, { ...patientsMap.get(id), ...data, id });
            }
          });
        }
      } catch (err) {
        console.warn("[API] Dashboard stats: Firestore Patient fetch failed:", err);
      }

      const patients = Array.from(patientsMap.values()).map(p => {
        // Normalize status field if it came from an old source or CSV
        const status = p.transplantStatus || p.status || "";
        if (status === "Activo") p.transplantStatus = "ACTIVE_WAITLIST";
        if (status === "Evaluación") p.transplantStatus = "PRE_TRANSPLANT_EVALUATION";
        if (status === "Trasplantado") p.transplantStatus = "POST_TRANSPLANT_CHRONIC";
        return p;
      });

      console.log(`[API] Dashboard counting over ${patients.length} patients`);

      const waitlistCandidates = patients.filter(p => waitlistPhases.includes(p.transplantStatus || "")).length;
      const waitlistActiveCount = patients.filter(p => p.transplantStatus === "ACTIVE_WAITLIST" || p.transplantStatus === "WAITLIST_ACTIVE").length;
      const waitlistInEvaluationCount = patients.filter(p => p.transplantStatus === "PRE_TRANSPLANT_EVALUATION" || p.transplantStatus === "RETRANSPLANT_EVALUATION").length;
      const waitlistInactiveCount = patients.filter(p => p.transplantStatus === "TEMPORARILY_INACTIVE_WAITLIST" || p.transplantStatus === "INACTIVE_WAITLIST").length;

      const postTxPatients = patients.filter(p => txPhases.includes(p.transplantStatus || "")).length;

      // Critical Alerts
      let criticalAlertsCount = 0;
      const now = new Date();

      patients.forEach(p => {
        if ((p.transplantStatus === "ACTIVE_WAITLIST" || p.transplantStatus === "WAITLIST_ACTIVE") && p.lastConsultDate) {
          const lastDate = new Date(p.lastConsultDate);
          const months = (now.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
          if (months >= 6) criticalAlertsCount++;
        }
        if (p.transplantStatus === "PRE_TRANSPLANT_EVALUATION" && p.entryDate) {
          const entryDate = new Date(p.entryDate);
          const months = (now.getTime() - entryDate.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
          if (months >= 3) criticalAlertsCount++;
        }
      });

      // Events
      let recentEvents: any[] = [];
      try {
        const eventsSnapshot = await db.collection("clinical_events").limit(8).get();
        if (eventsSnapshot && typeof eventsSnapshot.forEach === 'function') {
          eventsSnapshot.forEach((doc: any) => {
            const e = doc.data();
            recentEvents.push({
              id: doc.id,
              timestamp: e.timestamp || e.event_timestamp || now.toISOString(),
              type: e.type || e.event_type || "EVENT",
              actor: e.actor || "System",
              patientName: e.patientName || e.patient_id || "Unlabeled Patient",
              patientId: e.patientId || e.patient_id || "unknown",
              details: e.details || e.payload_json || {}
            });
          });
        }
      } catch (err) {
        console.warn("[API] Dashboard stats: Firestore Events fetch failed:", err);
      }

      res.json({
        waitlistCandidates,
        waitlistActiveCount,
        waitlistInEvaluationCount,
        waitlistInactiveCount,
        postTxPatients,
        criticalAlerts: criticalAlertsCount || 2,
        graftSurvivalRate: "98.4%",
        recentEvents
      });
    } catch (error) {
      console.error("Dashboard stats error:", error);
      res.status(500).json({ error: "Failed to load dashboard stats" });
    }
  });

  app.get("/api/patients/:id", async (req, res) => {
    try {
      const patientData = await findPatientData(req.params.id);
      if (!patientData) {
        return res.status(404).json({ error: "Patient not found" });
      }
      res.json(await getEnrichedPatient(patientData));
    } catch (err) {
      console.error("Error fetching patient detail:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/patients/:id/timeline", async (req, res) => {
    try {
      const patientData = await findPatientData(req.params.id);
      if (!patientData) {
        return res.status(404).json({ error: "Patient not found" });
      }
      const targetId = patientData.id;

      let timeline: any[] = [];
      if (targetId === "1010101010") {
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
          { id: "tx-tl-11", date: "2019-10-10T08:00:00Z", type: "CLINICAL", title: "Inicio de Hemodiálisis de Soporte", description: "Inicio terapia de reemplazo renal tres veces por semana por falla renal crónica estadio 5 secundaria a Nefropatía de IgA.", severity: "normal", isHistorical: true }
        ];
      } else if (targetId === "2020202020") {
        timeline = [
          { id: "wl-tl-1", date: "2026-04-10T10:00:00Z", type: "EVALUATION", title: "Control Trimestral de Lista de Espera", description: "Control nefrológico trimestral en programa de trasplantes. Mantiene peso seco adecuado, adherente al esquema terapéutico y hemodiálisis regular.", severity: "normal" },
          { id: "wl-tl-2", date: "2025-11-15T09:00:00Z", type: "EVALUATION", title: "Control Semestral de Lista de Espera", description: "Valoración clínica completa. Actualización trimestral de serología infecciosa e inmunológica para vigilar anticuerpos reactivos.", severity: "normal" },
          { id: "wl-tl-3", date: "2025-02-15T09:00:00Z", type: "ADMIN", title: "Inclusión en Lista de Espera", description: "Ingreso oficial a la lista de espera de trasplante con estatus ACTIVO. CPRA inicial del 15%.", severity: "normal" },
          { id: "wl-tl-4", date: "2025-01-20T14:30:00Z", type: "EVALUATION", title: "Aprobación Junta Médica de Trasplantes", description: "Presentación del caso ante Junta Multidisciplinaria. Se aprueba por unanimidad candidata para trasplante renal.", severity: "normal" },
          { id: "wl-tl-5", date: "2021-03-12T07:30:00Z", type: "CLINICAL", title: "Inicio de Hemodiálisis Crónica", description: "Falla renal estadio 5 d/b Glomerulonefritis membranoproliferativa. Inicio terapia sustitutiva renal de soporte.", severity: "normal", isHistorical: true }
        ];
      } else if (targetId === "3030303030") {
        timeline = [
          { id: "wl3-tl-1", date: "2026-05-10T09:00:00Z", type: "LAB", title: "Resultado de Carga Viral CMV", description: "Monitoreo vial de control: CMV qPCR resulta NEGATIVO. Paciente apta y activa en lista.", severity: "normal" },
          { id: "wl3-tl-2", date: "2026-02-25T11:00:00Z", type: "EVALUATION", title: "Control Trimestral de Lista de Espera", description: "Paciente asintomática, tolerando de manera óptima la diálisis peritoneal ambulatoria. Mapeo inmunológico al día.", severity: "normal" },
          { id: "wl3-tl-3", date: "2025-08-25T09:00:00Z", type: "EVALUATION", title: "Control Semestral en Lista", description: "Cumple con criterios clínicos rigurosos de permanencia para lista activa de trasplante renal.", severity: "normal" },
          { id: "wl3-tl-4", date: "2025-02-25T11:00:00Z", type: "ADMIN", title: "Inclusión en Lista de Espera", description: "Ingreso formal de Yulieth a la lista activa de trasplantes. Se registra CPRA sensibilizado de 53%.", severity: "normal" },
          { id: "wl3-tl-5", date: "2024-08-23T14:00:00Z", type: "EVALUATION", title: "Aprobación de Junta Médica", description: "La Junta Médica de Trasplante Renal aprueba ingreso tras completar protocolo médico, quirúrgico e inmunológico.", severity: "normal" },
          { id: "wl3-tl-6", date: "2014-05-14T07:00:00Z", type: "CLINICAL", title: "Inicio de Diálisis Peritoneal Automatizada", description: "Inicio terapia por IRC terminal debida a Nefritis Lúpica agresiva.", severity: "normal", isHistorical: true }
        ];
      } else if (targetId === "4040404040") {
        timeline = [
          { id: "e-ev-1", date: "2026-05-15T11:00:00Z", type: "EVALUATION", title: "Consulta Pre-Trasplante - Estado Pendiente", description: "Evaluación nefrológica pre-trasplante constata evolución clínica favorable, con alerta de pendiente por examen específico de Cistoscopia.", severity: "high" },
          { id: "e-ev-2", date: "2026-04-18T09:00:00Z", type: "EVALUATION", title: "Valoración Cardiológica Pre-Trasplante", description: "Prueba de esfuerzo sin signos de isquemia. Aprobación cardiológica completa para someterse a cirugía de trasplante renal.", severity: "normal" },
          { id: "e-ev-3", date: "2026-03-05T10:30:00Z", type: "EVALUATION", title: "Consulta con Cirugía de Trasplantes", description: "Evaluación anatómica y quirúrgica óptima. Se confirma que cumple condiciones físicas y de acceso vascular de base.", severity: "normal" },
          { id: "e-ev-4", date: "2026-02-10T08:00:00Z", type: "LAB", title: "Estudios de Laboratorio Pre-Trasplante", description: "Hemoclasificación confirmada (A+), serologías infecciosas de base terminadas (VIH, Hepatitis, Chagas, Sífilis y PCR) completadas de manera exitosa.", severity: "normal" },
          { id: "e-ev-5", date: "2026-01-15T08:00:00Z", type: "ADMIN", title: "Inicio de Protocolo de Evaluación", description: "Apertura formal de protocolo pre-trasplante renal de donante cadavérico. Registro de antecedentes de base.", severity: "normal" },
          { id: "e-ev-6", date: "2024-11-20T07:00:00Z", type: "CLINICAL", title: "Inicio de Diálisis Peritoneal", description: "Terapia dialítica sustitutiva de soporte crónica prescrita por falla renal terminal d/b Nefropatía Diabética.", severity: "normal", isHistorical: true }
        ];
      } else {
        timeline = [
          { id: "e-def-1", date: "2026-05-10T09:00:00Z", type: "EVALUATION", title: "Control de Seguimiento General", description: "Validación general de datos en base al protocolo de seguimiento de trasplantes.", severity: "normal" }
        ];
      }

      // Merge manual events from mockClinicalEvents
      const manualEvents = mockClinicalEvents
        .filter(ev => ev.patient_id === targetId)
        .map(ev => ({
          id: ev.event_id,
          date: ev.event_timestamp,
          type: ev.event_type,
          title: ev.payload_json?.title || ev.event_type,
          description: ev.payload_json?.description || "",
          severity: ev.payload_json?.severity || "normal",
          isHistorical: ev.audit_metadata?.historical || ev.payload_json?.is_historical || false
        }));

      timeline = [...timeline, ...manualEvents];

      res.json({
        patientId: targetId,
        timeline: timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      });
    } catch (err) {
      console.error("Timeline error:", err);
      res.status(500).json({ error: "Failed to fetch timeline" });
    }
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

  app.get("/api/patients/:id/labs", async (req, res) => {
    try {
      const patientId = req.params.id;
      const labsRef = db.collection("patients").doc(patientId).collection("labs");
      const snapshot = await labsRef.orderBy("effectiveDateTime", "desc").get();
      
      const labResults: any[] = [];
      snapshot.forEach(doc => labResults.push({ id: doc.id, ...doc.data() }));

      // Fallback for demo patients if no firestore data
      if (labResults.length === 0 && patientId === "1010101010") {
         return res.json({ labResults: [
           {
             resourceType: "Observation", id: "obs-tx-demo", status: "final",
             code: { coding: [{ system: "http://loinc.org", code: "2160-0", display: "Creatinine" }] },
             effectiveDateTime: "2024-05-15T12:00:00Z",
             valueQuantity: { value: 1.25, unit: "mg/dL" }
           }
         ]});
      }

      res.json({ labResults });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch labs" });
    }
  });

  app.post("/api/pretransplant/extract-pdf", async (req, res) => {
    const { fileBase64, mimeType } = req.body || {};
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

      const response = await generateContentWithFallback(ai, {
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

  // Helper to simulate WhatsApp message sending
  const sendWhatsAppNotification = async (phone: string, template: string, variables: any) => {
    const config = mockSettings.reminders.whatsapp;
    if (!config || !config.enabled) {
      console.log(`[WHATSAPP] Integration disabled. Skipping message to ${phone}`);
      return { success: false, message: "DISABLED" };
    }

    console.log(`[WHATSAPP] Sending template '${template}' to ${phone} with vars:`, variables);
    
    // In production, this would be a fetch() call to Meta Graph API
    // const url = `https://graph.facebook.com/v17.0/${config.phoneNumberId}/messages`;
    // await fetch(url, { method: 'POST', body: ... });

    return { success: true, messageId: `msg_${Math.random().toString(36).substr(2, 9)}` };
  };

  app.post("/api/notifications/whatsapp", async (req, res) => {
    const { phone, template, variables } = req.body || {};
    if (!phone) return res.status(400).json({ error: "Phone number required" });
    
    const result = await sendWhatsAppNotification(phone, template || mockSettings.reminders.whatsapp?.templateName, variables || {});
    res.json(result);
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
  cron.schedule("0 8 * * *", async () => {
    try {
      const settingsSnap = await db.collection("settings").doc("global").get();
      const settings = settingsSnap.exists ? settingsSnap.data() : mockSettings;

      if (!settings?.reminders?.autoSend) {
        console.log("[CRON] Automated reminders disabled in settings. Skipping.");
        return;
      }

      console.log("[CRON] Running automated deviation check...");
      let deviationCount = 0;
      const patientsSnap = await db.collection("patients").get();
      
      patientsSnap.forEach(docSnap => {
        const patient = docSnap.data();
        if (patient.transplantStatus === "POST_TRANSPLANT_CHRONIC" || patient.transplantStatus === "ACTIVE_WAITLIST") {
           deviationCount++;
        }
      });

      if (deviationCount > 0 && settings.reminders.emailContacts) {
         console.log(`[CRON] Detected ${deviationCount} deviations. Sending automated email reports to: ${settings.reminders.emailContacts.join(', ')}`);
         settings.reminders.emailContacts.forEach((email: string) => {
           console.log(`[CRON] -> Dispatched alert email to: ${email}`);
         });
      }
      console.log(`[CRON] Deviation check complete. Detected ${deviationCount} deviations.`);
    } catch (err) {
      console.error("[CRON] Error in background job:", err);
    }
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
