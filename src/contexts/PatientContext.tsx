import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { Patient } from "@/types";
import { db } from "@/lib/firebase";
import { collection, orderBy, query, onSnapshot } from "firebase/firestore";
import { useAuth } from "./AuthContext";

interface PatientContextType {
  patients: Patient[];
  loading: boolean;
  refreshPatients: () => void;
}

const PatientContext = createContext<PatientContextType>({ patients: [], loading: true, refreshPatients: () => {} });

export const PatientProvider = ({ children }: { children: ReactNode }) => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [apiPatientsState, setApiPatientsState] = useState<Patient[]>([]);
  const [firestorePatientsState, setFirestorePatientsState] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshCount, setRefreshCount] = useState(0);
  const { user } = useAuth();

  // Helper for enrichment
  const getEnriched = (pt: Patient, apts: any[]) => {
    const pIds = [pt.id, pt.mrn, pt.patientId].filter(v => !!v).map(id => String(id).toLowerCase());
    
    const ptApts = apts.filter(a => {
      const aPtId = String(a.patientId || "").toLowerCase();
      return pIds.includes(aPtId);
    }).filter(a => a.status !== "Canceled" && a.status !== "Cancelled");

    const now = new Date();

    const aptsWithDates = ptApts.map(a => {
      try {
        const d = new Date(a.date + (a.time ? " " + a.time : ""));
        return { ...a, dateObj: isNaN(d.getTime()) ? new Date(a.date) : d };
      } catch (e) {
        return { ...a, dateObj: new Date(0) };
      }
    }).sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());

    const past = aptsWithDates.filter(a => a.dateObj < now && a.status !== 'No-Show');
    const future = aptsWithDates.filter(a => a.dateObj >= now && (a.status === 'Scheduled' || a.status === 'Confirmed'));

    return {
      ...pt,
      lastConsultDate: past.length > 0 ? past[past.length - 1].date : (pt.lastConsultDate || null),
      nextConsultDate: future.length > 0 ? future[0].date : (pt.nextConsultDate || null),
      nextConsultId: future.length > 0 ? future[0].id : null
    };
  };

  // 1. Combine logic
  useEffect(() => {
    const combined = [...apiPatientsState];
    
    firestorePatientsState.forEach((fp: Patient) => {
      const existingIdx = combined.findIndex(p => 
        (fp.id && p.id === fp.id) || 
        (fp.patientId && p.patientId === fp.patientId) || 
        (fp.mrn && p.mrn === fp.mrn)
      );

      if (existingIdx === -1) {
        combined.push(fp);
      } else {
        const existing = combined[existingIdx];
        combined[existingIdx] = {
          ...existing,
          ...fp,
          id: existing.id || fp.id
        };
      }
    });

    const enriched = combined.map(p => getEnriched(p, appointments));
    setPatients(enriched);
  }, [apiPatientsState, firestorePatientsState, appointments]);

  // 2. API Fetcher
  useEffect(() => {
    if (!user) return;
    
    const loadData = async () => {
      setLoading(true);
      try {
        const resp = await fetch("/api/patients");
        if (resp.ok) {
          const json = await resp.json();
          setApiPatientsState(json.data || []);
        }
      } catch (e) {
        console.error("API Fetch Error:", e);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [user, refreshCount]);

  // 3. Real-time Listeners
  useEffect(() => {
    if (!user) {
      setPatients([]);
      setAppointments([]);
      setApiPatientsState([]);
      setFirestorePatientsState([]);
      return;
    }

    const qPatients = query(collection(db, "patients"), orderBy("lastName", "asc"));
    const unsubPatients = onSnapshot(qPatients, (snapshot) => {
      const docs: Patient[] = [];
      snapshot.forEach((doc) => {
        docs.push({ id: doc.id, ...doc.data() } as Patient);
      });
      setFirestorePatientsState(docs);
    });

    const qApts = query(collection(db, "appointments"));
    const unsubApts = onSnapshot(qApts, (snapshot) => {
      const docs: any[] = [];
      snapshot.forEach((doc) => {
        docs.push({ id: doc.id, ...doc.data() });
      });
      setAppointments(docs);
    });

    return () => {
      unsubPatients();
      unsubApts();
    };
  }, [user]);

  const refreshPatients = () => {
    setRefreshCount(prev => prev + 1);
  };

  return (
    <PatientContext.Provider value={{ patients, loading, refreshPatients }}>
      {children}
    </PatientContext.Provider>
  );
};

export const usePatients = () => useContext(PatientContext);
