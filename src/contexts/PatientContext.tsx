import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { Patient } from "@/types";

interface PatientContextType {
  patients: Patient[];
  loading: boolean;
  refreshPatients: () => void;
}

const PatientContext = createContext<PatientContextType>({ patients: [], loading: true, refreshPatients: () => {} });

export const PatientProvider = ({ children }: { children: ReactNode }) => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPatients = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/patients");
      const data = await res.json();
      setPatients(data.data || []);
    } catch (err) {
      console.error("Failed to fetch patients", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  return (
    <PatientContext.Provider value={{ patients, loading, refreshPatients: fetchPatients }}>
      {children}
    </PatientContext.Provider>
  );
};

export const usePatients = () => useContext(PatientContext);
