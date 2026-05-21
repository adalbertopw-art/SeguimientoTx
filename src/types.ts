export interface Patient {
  id: string;
  patientId: string; // MRN or National ID
  patientName: string;
  firstName?: string;
  lastName?: string;
  mrn?: string;
  dob?: string;
  age?: string | number;
  sex?: string;
  bloodType?: string;
  rh?: string;
  weight?: string | number;
  height?: string | number;
  phone?: string;
  email?: string;
  address?: string;
  regimen?: string;
  insurer?: string;
  regional?: string;
  resident?: string;
  transplantStatus?: string;
  transplantDate?: string;
  status?: string; // Activo, Inactivo, Evaluación
  retransplant?: boolean;
  activeFollowupStatus?: boolean;
  alerts?: any[];
  inactiveReason?: string;
  [key: string]: any; // fallback
  
  // Immunology
  hla?: {
    a1?: string;
    a2?: string;
    b1?: string;
    b2?: string;
    c1?: string;
    c2?: string;
    dr1?: string;
    dr2?: string;
    dq1?: string;
    dq2?: string;
  };
  praDate?: string;
  praQuantitative?: string;
  praSingle?: string;
  orderPra?: boolean;
  serumLeftDate?: string;
  cpra?: number;

  // Clinical Dates & Hitos
  entryDate?: string; // Entry to waitlist
  medicalBoardDate?: string;
  dialysis?: string; // Sí / No
  dialysisModality?: string;
  dialysisStartDate?: string;
  studyDate?: string;
  lastConsultDate?: string;
  nextConsultDate?: string;
  surgeryConsult?: string;
  revisionDate?: string;
  inactivationDate?: string;
  inactivationReason?: string;
  covidVaccineDate?: string;
  advanceDirectives?: string; // Voluntades anticipadas
  
  // Summaries
  historySummary?: string;
  lastConsultObs?: string;
  combinedTxType?: string;
  
  // Operational Clearances
  clearances?: {
    cardio?: 'Cleared' | 'Pending' | 'Rejected' | 'N/A' | string;
    infectious?: 'Cleared' | 'Pending' | 'Rejected' | 'N/A' | string;
    psych?: 'Cleared' | 'Pending' | 'Rejected' | 'N/A' | string;
  };
  readinessScore?: number;
  waitTimeDays?: number;
}

export interface ClinicalEvent {
  event_id: string;
  patient_id: string;
  related_entity_type: string;
  related_entity_id: string;
  event_type: string;
  event_timestamp: string;
  actor: string;
  payload_json: any;
  audit_metadata: any;
}

export interface PatientTimelineEvent {
  id: string;
  date: string;
  type: 'TRANSPLANT' | 'EVALUATION' | 'LAB' | 'APPOINTMENT' | 'ADMIN' | string;
  title: string;
  description: string;
  severity?: 'normal' | 'high' | 'critical' | string;
}

