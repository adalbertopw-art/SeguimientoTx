import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Search, Filter, AlertCircle, Activity, UserCheck, UserX, Clock, ShieldAlert, FileDown, Loader2, FileSpreadsheet, Users, FileText, Mail, Sparkles, Brain, Download } from "lucide-react";
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { initAuth, googleSignIn, getAccessToken } from "@/services/auth";
import { sendEmail } from "@/services/gmailService";
import { fetchSpreadsheetData, parseSheetToObjects, getSpreadsheetId } from "@/services/sheets";
import { CSVImporter } from "@/components/CSVImporter";
import { HLAInput } from "./HLAInput";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";

import { Patient } from "@/types";
import { usePatients } from "@/contexts/PatientContext";

import { ColumnManager, ColumnDef } from "./ColumnManager";

const DEFAULT_ACTIVE_COLUMNS: ColumnDef[] = [
  { id: 'patientName', label: 'NOMBRES Y APELLIDOS COMPLETOS', sortKey: 'patientName' },
  { id: 'patientId', label: 'NÚMERO DE DOCUMENTO DE IDENTIDAD', sortKey: 'patientId' },
  { id: 'regimen', label: 'RÉGIMEN DE AFILIACIÓN', sortKey: 'regimen' },
  { id: 'insurer', label: 'ENTIDAD ASEGURADORA (EPS)', sortKey: 'insurer' },
  { id: 'phone', label: 'TELÉFONO DE CONTACTO', sortKey: 'phone' },
  { id: 'covidVaccineDate', label: 'FECHA ÚLTIMA VACUNA COVID-19', sortKey: 'covidVaccineDate' },
  { id: 'dob', label: 'FECHA DE NACIMIENTO', sortKey: 'dob' },
  { id: 'age', label: 'EDAD CRONOLÓGICA', sortKey: 'age' },
  { id: 'weight', label: 'PESO CORPORAL (KG)', sortKey: 'weight' },
  { id: 'height', label: 'TALLA / ESTATURA (CM)', sortKey: 'height' },
  { id: 'bloodType', label: 'GRUPO SANGUÍNEO Y FACTOR RH', sortKey: 'bloodType' },
  { id: 'hlaA', label: 'HLA CLASE I - LOCUS A (A1/A2)', disableSort: true },
  { id: 'hlaB', label: 'HLA CLASE I - LOCUS B (B1/B2)', disableSort: true },
  { id: 'hlaC', label: 'HLA CLASE I - LOCUS C (C1/C2)', disableSort: true },
  { id: 'hlaDR', label: 'HLA CLASE II - LOCUS DR (DR1/DR2)', disableSort: true },
  { id: 'hlaDQ', label: 'HLA CLASE II - LOCUS DQ (DQ1/DQ2)', disableSort: true },
  { id: 'praDate', label: 'FECHA DE PANEL DE ANTICUERPOS REACTIVOS (PRA)', sortKey: 'praDate' },
  { id: 'praQuantitative', label: 'PRA CUANTITATIVO (CPRA %)', sortKey: 'praQuantitative' },
  { id: 'praSingle', label: 'SINGLE ANTIGEN PRA (SAB)', sortKey: 'praSingle' },
  { id: 'orderPra', label: 'ORDEN DE SOLICITUD DE PRA GENERADA', sortKey: 'orderPra' },
  { id: 'medicalBoardDate', label: 'FECHA DE JUNTA MÉDICA DE TRASPLANTE', sortKey: 'medicalBoardDate' },
  { id: 'historySummary', label: 'RESUMEN DE HISTORIA CLÍNICA', disableSort: true },
  { id: 'regional', label: 'REGIONAL DE SALUD / SEDE', sortKey: 'regional' },
  { id: 'entryDate', label: 'FECHA DE INGRESO A LISTA DE ESPERA', sortKey: 'entryDate' },
  { id: 'resident', label: 'MÉDICO RESIDENTE / COORDINADOR', sortKey: 'resident' },
  { id: 'dialysis', label: 'MODALIDAD DE DIÁLISIS ACTUAL', sortKey: 'dialysis' },
  { id: 'studyDate', label: 'FECHA DE INICIO ESTUDIO PRE-TRASPLANTE', sortKey: 'studyDate' },
  { id: 'dialysisStartDate', label: 'FECHA DE INICIO DE TERAPIA DIALÍTICA', sortKey: 'dialysisStartDate' },
  { id: 'lastConsultDate', label: 'FECHA DE ÚLTIMA CONSULTA ESPECIALIZADA', sortKey: 'lastConsultDate' },
  { id: 'nextConsultDate', label: 'FECHA PROGRAMADA PRÓXIMA CONSULTA', sortKey: 'nextConsultDate' },
  { id: 'surgeryConsult', label: 'CONSULTA POR CIRUGÍA DE TRASPLANTE', sortKey: 'surgeryConsult' },
  { id: 'serumLeftDate', label: 'FECHA DE ENTREGA DE SUERO (LAB)', sortKey: 'serumLeftDate' },
  { id: 'revisionDate', label: 'FECHA DE REVISIÓN DE EXPEDIENTE', sortKey: 'revisionDate' },
  { id: 'inactivationDate', label: 'FECHA DE INACTIVACIÓN EN LISTA', sortKey: 'inactivationDate' },
  { id: 'advanceDirectives', label: 'VOLUNTADES ANTICIPADAS REGISTRADAS', sortKey: 'advanceDirectives' },
  { id: 'lastConsultObs', label: 'OBSERVACIONES DE LA ÚLTIMA EVALUACIÓN', disableSort: true }
];

const REGIMEN_MAIN_OPTIONS = [
  "Contributivo",
  "Subsidiado",
  "EPS Indígenas (EPSI)"
];

const REGIMEN_SPECIAL_OPTIONS = [
  "Policía Nacional",
  "Fuerzas Militares",
  "Magisterio – Fomag",
  "Ecopetrol",
  "Universidades"
];

const REGIMEN_ADDITIONAL_OPTIONS = [
  "Prepagada",
  "Póliza",
  "Particular",
  "Particular internacional"
];

const ALL_REGIMEN_VALUES = [
  ...REGIMEN_MAIN_OPTIONS,
  ...REGIMEN_SPECIAL_OPTIONS,
  ...REGIMEN_ADDITIONAL_OPTIONS
];

const INSURERS_BY_REGIMEN: Record<string, string[]> = {
  "Contributivo": [
    "Nueva EPS", "Salud Total", "Sura", "EPS Sanitas", "Famisanar", "Aliansalud", "Compensar", "Salud Mía", "SOS (Servicio Occidental de Salud)"
  ],
  "Subsidiado": [
    "Capital Salud", "Asmet Salud", "Emssanar", "Cajacopi Atlántico", "Capresoca", "Comfachocó", "Comfaoriente", "EPS Familiar de Colombia"
  ],
  "EPS Indígenas (EPSI)": [
    "Dusakawi", "Anas Wayuu", "Mallamas", "Pijaos Salud", "Asociación Indígena del Cauca (AIC)"
  ]
};

export function Waitlist() {
  const { t } = useTranslation();
  const { refreshPatients } = usePatients();
  const [activeColumns, setActiveColumns] = useState<ColumnDef[]>([]);
  const [candidates, setCandidates] = useState<Patient[]>([]);
  const [analytics, setAnalytics] = useState<any>({});
  const [loading, setLoading] = useState(true);

  const calculateAgeFromDob = (dobString: string): number | string => {
    if (!dobString) return "";
    try {
      const birthDate = new Date(dobString);
      if (isNaN(birthDate.getTime())) return "";
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
      return age;
    } catch (e) {
      return "";
    }
  };

  const [activeTab, setActiveTab] = useState("active");
  const [csvOpen, setCsvOpen] = useState(false);
  
  // Google Sheets state
  const [needsAuth, setNeedsAuth] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isSendingEmails, setIsSendingEmails] = useState(false);
  const SPREADSHEET_ID = getSpreadsheetId();

  // Custom email confirmation modals
  const [isConfirmingAlerts, setIsConfirmingAlerts] = useState(false);
  const [recipientsPreview, setRecipientsPreview] = useState<string[]>([]);
  const [sentSuccessDetails, setSentSuccessDetails] = useState<{
    recipients: string[];
    patientCount: number;
    patientNames: string[];
  } | null>(null);

  useEffect(() => {
    // Check initial auth state
    initAuth(
      () => setNeedsAuth(false),
      () => setNeedsAuth(true)
    );

    Promise.all([
      fetch('/api/waitlist').then(res => res.json()),
      fetch('/api/waitlist/analytics').then(res => res.json())
    ]).then(([listData, statsData]) => {
      setCandidates(listData.data || []);
      setAnalytics(statsData);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  const handleSheetsImport = async () => {
    setIsImporting(true);
    try {
      if (needsAuth) {
        const result = await googleSignIn();
        if (!result) {
          setIsImporting(false);
          return;
        }
        setNeedsAuth(false);
      }

      // Fetch more rows for the master list
      const data = await fetchSpreadsheetData(SPREADSHEET_ID, 'A1:Z200');
      const objects = parseSheetToObjects(data);
      
      console.log('Imported objects from master list:', objects);
      
      if (objects.length === 0) {
        alert(t('common.no_records_sheet'));
        return;
      }

      // Mapping logic for waitlist candidates based on the specific clinical headers provided
      const mappedNewCandidates = objects.filter(obj => obj['NOMBRES Y APELLIDOS'] && obj['DOCUMENTO']).map((obj, idx) => {
        const isInactive = !!obj['FECHA DE INACTIVACION'] || obj['Estado'] === 'Inactivo';
        const isTransplanted = obj['Estado'] === 'Trasplantado' || !!obj['FECHA DE TRASPLANTE'];
        
        return {
          id: `SHEETS-${idx}-${Date.now()}`,
          patientId: obj['DOCUMENTO'] || obj['Documento'] || `PX-IMP-${idx}`,
          patientName: obj['NOMBRES Y APELLIDOS'] || obj['Nombre'] || 'Paciente Importado',
          status: isTransplanted ? 'Trasplantado' : (isInactive ? 'Inactivo' : (obj['FECHA DE INGRESO A LA LISTA'] ? 'Activo' : 'Evaluación')),
          bloodType: obj['RH'] || 'O+',
          cpra: parseInt(obj['PRA CUANTITATIVO'] || obj['PRA'] || '0'),
          waitTimeDays: parseInt(obj['Días en Espera'] || obj['Días'] || '0'),
          readinessScore: 85, // Default for imported
          insurer: obj['ASEGURADOR'] || 'N/A',
          regional: obj['REGIONAL'] || 'N/A',
          entryDate: obj['FECHA DE INGRESO A LA LISTA'],
          dialysis: isTransplanted ? 'No aplica' : (obj['DIALISIS'] || obj['DialiSiS'] || 'Activo'),
          dialysisStart: isTransplanted ? null : obj['FECHA DE INICIO DE DIALISIS'],
          inactiveReason: obj['OBSERVACIONES DE LA ULTIMA CONSULTA']?.includes('Inactiv') ? obj['OBSERVACIONES DE LA ULTIMA CONSULTA'] : '',
          hla: {
            a1: obj['A'] || '',
            a2: obj['A_1'] || '',
            b1: obj['B'] || '',
            b2: obj['B_1'] || '',
            c1: obj['C'] || '',
            c2: obj['C_1'] || '',
            dr1: obj['DR'] || '',
            dr2: obj['DR_1'] || '',
            dq1: obj['DQ'] || '',
            dq2: obj['DQ_1'] || ''
          },
          clearances: {
            cardio: 'Cleared',
            infectious: 'Cleared',
            psych: 'Cleared'
          }
        };
      });

      await fetch("/api/patients/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patients: mappedNewCandidates })
      });

      refreshPatients();
      const updatedRes = await fetch('/api/waitlist');
      const updatedData = await updatedRes.json();
      setCandidates(updatedData.data);
      alert(`${t('waitlist.import_sheets')}: ${mappedNewCandidates.length} registros sincronizados.`);
    } catch (error: any) {
      console.error('Import error:', error);
      // If unauthorized, update UI to show Sign-in button
      if (error.message?.includes('401') || error.message?.includes('Authentication')) {
        setNeedsAuth(true);
      }
      alert(`${t('waitlist.import_error')}: ${error.message}`);
    } finally {
      setIsImporting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const rawStatus = status || "";
    const isTransplanted = rawStatus.includes("POST_TRANSPLANT") || rawStatus.includes("Trasplantado") || rawStatus.includes("Transplanted");
    const isActive = rawStatus === 'Active' || rawStatus === 'Activo' || rawStatus === 'WAITLIST_ACTIVE' || rawStatus === 'ACTIVE_WAITLIST';
    const isInactive = rawStatus === 'Inactive' || rawStatus === 'Inactivo' || rawStatus.includes("INACTIVE");
    const isEval = rawStatus === 'Evaluation' || rawStatus === 'Evaluación' || rawStatus.includes("EVALUATION");

    if (isTransplanted) return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">{t('patients.status_values.POST_TRANSPLANT')}</Badge>;
    if (isActive) return <Badge className="bg-green-100 text-green-800 border-green-200">{t('common.active')}</Badge>;
    if (isInactive) return <Badge variant="destructive">{t('common.inactive')}</Badge>;
    if (isEval) return <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-200">{t('waitlist.evaluation')}</Badge>;

    return <Badge variant="secondary">{t(`patients.status_values.${rawStatus}`, rawStatus)}</Badge>;
  };

  const getClearanceBadge = (status: string) => {
    if (status === 'Cleared') return <span className="w-2 h-2 rounded-full bg-green-500 inline-block mr-1"></span>;
    if (status === 'Pending') return <span className="w-2 h-2 rounded-full bg-amber-500 inline-block mr-1"></span>;
    return <span className="w-2 h-2 rounded-full bg-red-500 inline-block mr-1"></span>;
  };

  const onPreSendAlerts = async () => {
    const patientsWithAlerts = candidates.filter(c => c.alerts && c.alerts.length > 0);
    
    if (patientsWithAlerts.length === 0) {
      alert(t('common.no_alerts'));
      return;
    }

    // Load setting emails dynamically
    let configuredEmails = ["apena.dr@gmail.com"];
    try {
      const res = await fetch("/api/settings").then(r => r.json());
      if (res?.reminders?.emailContacts?.length > 0) {
        configuredEmails = Array.from(new Set([...configuredEmails, ...res.reminders.emailContacts]));
      }
    } catch (e) {
      console.warn("Could not load setting emails", e);
    }

    setRecipientsPreview(configuredEmails);
    setIsConfirmingAlerts(true);
  };

  const executeSendAlerts = async () => {
    const patientsWithAlerts = candidates.filter(c => c.alerts && c.alerts.length > 0);
    setIsConfirmingAlerts(false);
    setIsSendingEmails(true);
    
    try {
      if (needsAuth) {
        const result = await googleSignIn();
        if (!result) {
          setIsSendingEmails(false);
          return;
        }
        setNeedsAuth(false);
      }

      const alertDetails = patientsWithAlerts.map(p => 
        `<li style="margin-bottom: 8px;"><b>${p.patientName}</b> (${p.patientId}): <span style="color: #b91c1c;">${p.alerts.map((a: any) => a.title).join(', ')}</span></li>`
      ).join('');

      const body = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #334155; max-width: 600px; border: 1px solid #e2e8f0; padding: 24px; border-radius: 12px; background-color: #ffffff; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 20px;">
            <span style="font-size: 40px;">⚠️</span>
            <h2 style="color: #0f172a; margin: 10px 0 0 0; font-size: 20px; font-weight: 700;">Reporte de Alertas del Portal Clínico</h2>
          </div>
          <p style="font-size: 14px; line-height: 1.5; color: #475569;">Estimado equipo de coordinación y enfermería de trasplantes,</p>
          <p style="font-size: 14px; line-height: 1.5; color: #475569;">Se han detectado los siguientes <strong>${patientsWithAlerts.length}</strong> pacientes en lista de espera de trasplante renal con alertas u observaciones pendientes:</p>
          <ul style="line-height: 1.6; padding-left: 20px; font-size: 14px; margin: 20px 0;">
            ${alertDetails}
          </ul>
          <p style="font-size: 14px; line-height: 1.5; color: #475569; margin-top: 24px;">Por favor inicie sesión en la plataforma de trasplantes para realizar el seguimiento, verificar las órdenes médicas pendientes y agendar los controles correspondientes.</p>
          <div style="margin-top: 32px; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 16px; text-align: center; line-height: 1.4;">
            Este correo es confidencial y contiene información médica protegida por la ley 1581 (Habeas Data) y normativas de seguridad de la información. No reenviar.
          </div>
        </div>
      `;

      // Sending email to each of the recipients in parallel
      await Promise.all(recipientsPreview.map(async (email) => {
        try {
          await sendEmail({
            to: email,
            subject: `⚠️ Alertas Pendientes - ${patientsWithAlerts.length} Pacientes en Lista`,
            body
          });
          console.log(`Successfully dispatched alert to ${email}`);
        } catch (err) {
          console.error(`Error sending email to ${email}:`, err);
          throw err;
        }
      }));

      setSentSuccessDetails({
        recipients: recipientsPreview,
        patientCount: patientsWithAlerts.length,
        patientNames: patientsWithAlerts.map(p => p.patientName)
      });
    } catch (error: any) {
      console.error('Email error:', error);
      alert(`Error al enviar correos: ${error.message}`);
    } finally {
      setIsSendingEmails(false);
    }
  };

  const [searchTerm, setSearchTerm] = useState("");
  const [sortConfig, setSortConfig] = useState<{key: string, direction: 'asc' | 'desc'} | null>(null);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortedAndFilteredCandidates = [...candidates]
    .filter(c => {
      const searchStr = searchTerm.toLowerCase();
      return (
        (c.patientName || "").toLowerCase().includes(searchStr) ||
        (c.patientId || "").toLowerCase().includes(searchStr) ||
        (c.regional || "").toLowerCase().includes(searchStr)
      );
    })
    .sort((a, b) => {
      if (!sortConfig) return 0;
      const { key, direction } = sortConfig;
      if (a[key] < b[key]) return direction === 'asc' ? -1 : 1;
      if (a[key] > b[key]) return direction === 'asc' ? 1 : -1;
      return 0;
    });

  const [newPatientOpen, setNewPatientOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newPatient, setNewPatient] = useState<Patient>({
    id: "",
    patientId: "",
    patientName: "",
    retransplant: false,
    regimen: "",
    insurer: "",
    phone: "",
    covidVaccineDate: "",
    dob: "",
    age: "",
    weight: "",
    height: "",
    bloodType: "",
    rh: "",
    status: "Evaluación", // Default initial status
    hla: { a1: "", a2: "", b1: "", b2: "", c1: "", c2: "", dr1: "", dr2: "", dq1: "", dq2: "" },
    praDate: "",
    praQuantitative: "",
    praSingle: "",
    orderPra: false,
    combinedTxType: "",
    medicalBoardDate: "",
    historySummary: "",
    regional: "",
    entryDate: "",
    resident: "",
    dialysis: "No",
    studyDate: "",
    dialysisStartDate: "",
    lastConsultDate: "",
    nextConsultDate: "",
    surgeryConsult: "",
    serumLeftDate: "",
    revisionDate: "",
    inactivationDate: "",
    advanceDirectives: "",
    lastConsultObs: ""
  });

  const handleCreatePatient = async () => {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newPatient,
          patientName: newPatient.patientName || "Unknown"
        })
      });

      if (res.ok) {
        refreshPatients();
        fetch('/api/waitlist').then(r => r.json()).then(d => setCandidates(d.data || []));
        setNewPatientOpen(false);
        // Reset form
        setNewPatient({
          id: "",
          patientId: "",
          patientName: "",
          retransplant: false,
          regimen: "",
          insurer: "",
          phone: "",
          covidVaccineDate: "",
          dob: "",
          age: "",
          weight: "",
          height: "",
          bloodType: "",
          rh: "",
          status: "Evaluación",
          hla: { a1: "", a2: "", b1: "", b2: "", c1: "", c2: "", dr1: "", dr2: "", dq1: "", dq2: "" },
          praDate: "",
          praQuantitative: "",
          praSingle: "",
          orderPra: false,
          combinedTxType: "",
          medicalBoardDate: "",
          historySummary: "",
          regional: "",
          entryDate: "",
          resident: "",
          dialysis: "No",
          studyDate: "",
          dialysisStartDate: "",
          lastConsultDate: "",
          nextConsultDate: "",
          surgeryConsult: "",
          serumLeftDate: "",
          revisionDate: "",
          inactivationDate: "",
          advanceDirectives: "",
          lastConsultObs: ""
        });
      } else {
        alert(t('common.error_register'));
      }
    } catch (err) {
      console.error(err);
      alert(t('common.error_network'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const SortHeader = ({ label, sortKey, className }: { label: string, sortKey: string, className?: string }) => (
    <TableHead 
      className={`cursor-pointer hover:bg-muted/50 transition-colors text-xs font-semibold text-muted-foreground tracking-wide ${className || ''}`}
      onClick={() => handleSort(sortKey)}
    >
      <div className="flex items-center gap-1">
        {label}
        {sortConfig?.key === sortKey && (
          sortConfig.direction === 'asc' ? <Clock className="h-3 w-3" /> : <Clock className="h-3 w-3 rotate-180" />
        )}
      </div>
    </TableHead>
  );

  const visibleColumns = activeColumns.filter(c => c.visible);

  const renderActiveCell = (col: ColumnDef, cand: any) => {
    switch (col.id) {
      case 'patientName':
        return (
          <TableCell key={col.id} className="sticky left-0 bg-background z-10 border-r shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
            <div className="flex items-center gap-2">
              {cand.retransplant && <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-200">RE-TX</Badge>}
              <div className="font-medium">
                <Link to={`/patients/${cand.patientId}`} className="hover:underline text-primary">
                  {cand.patientName}
                </Link>
              </div>
              {(cand.alerts && cand.alerts.length > 0) && (
                <div className="flex gap-1">
                  {cand.alerts.map((alert: any) => (
                    <Badge key={alert.id} variant="destructive" className="h-5 px-1.5 text-[9px] animate-pulse">
                      <AlertCircle className="h-3 w-3 mr-0.5" />
                      {alert.title}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </TableCell>
        );
      case 'patientId': return <TableCell key={col.id} className="font-mono text-xs">{cand.patientId}</TableCell>;
      case 'insurer': return <TableCell key={col.id} className="text-xs">{cand.insurer || '---'}</TableCell>;
      case 'regimen': return <TableCell key={col.id} className="text-xs">{cand.regimen || '---'}</TableCell>;
      case 'phone': return <TableCell key={col.id} className="text-xs">{cand.phone || '---'}</TableCell>;
      case 'covidVaccineDate': return <TableCell key={col.id} className="text-xs">{cand.covidVaccineDate || '---'}</TableCell>;
      case 'dob': return <TableCell key={col.id} className="text-xs">{cand.dob || '---'}</TableCell>;
      case 'age': return <TableCell key={col.id} className="text-xs">{cand.age || '---'}</TableCell>;
      case 'weight': return <TableCell key={col.id} className="text-xs">{cand.weight || '---'}</TableCell>;
      case 'height': return <TableCell key={col.id} className="text-xs">{cand.height || '---'}</TableCell>;
      case 'bloodType': return <TableCell key={col.id}><Badge variant="outline" className="font-mono">{cand.bloodType} {cand.rh}</Badge></TableCell>;
      case 'hlaA': return <TableCell key={col.id} className="font-mono text-xs text-muted-foreground">{cand.hla?.a1 || '-'}/{cand.hla?.a2 || '-'}</TableCell>;
      case 'hlaB': return <TableCell key={col.id} className="font-mono text-xs text-muted-foreground">{cand.hla?.b1 || '-'}/{cand.hla?.b2 || '-'}</TableCell>;
      case 'hlaC': return <TableCell key={col.id} className="font-mono text-xs text-muted-foreground">{cand.hla?.c1 || '-'}/{cand.hla?.c2 || '-'}</TableCell>;
      case 'hlaDR': return <TableCell key={col.id} className="font-mono text-xs text-muted-foreground">{cand.hla?.dr1 || '-'}/{cand.hla?.dr2 || '-'}</TableCell>;
      case 'hlaDQ': return <TableCell key={col.id} className="font-mono text-xs text-muted-foreground">{cand.hla?.dq1 || '-'}/{cand.hla?.dq2 || '-'}</TableCell>;
      case 'praDate': return <TableCell key={col.id} className="text-xs">{cand.praDate || '---'}</TableCell>;
      case 'praQuantitative': return <TableCell key={col.id} className="text-xs">{cand.praQuantitative || '---'}</TableCell>;
      case 'praSingle': return <TableCell key={col.id} className="text-xs">{cand.praSingle || '---'}</TableCell>;
      case 'orderPra': return <TableCell key={col.id} className="text-xs">{cand.orderPra ? 'SI' : 'NO'}</TableCell>;
      case 'medicalBoardDate': return <TableCell key={col.id} className="text-xs">{cand.medicalBoardDate || '---'}</TableCell>;
      case 'historySummary': return <TableCell key={col.id} className="text-xs max-w-xs truncate" title={cand.historySummary}>{cand.historySummary || '---'}</TableCell>;
      case 'regional': return <TableCell key={col.id} className="text-xs">{cand.regional || '---'}</TableCell>;
      case 'entryDate': return (
        <TableCell key={col.id} className="text-xs">
          {cand.status === 'Evaluación' || cand.status === 'Evaluation' ? (
            <span className="text-blue-600 font-medium italic">{t('waitlist.evaluation')}</span>
          ) : (
            cand.entryDate || '---'
          )}
        </TableCell>
      );
      case 'resident': return <TableCell key={col.id} className="text-xs">{cand.resident || '---'}</TableCell>;
      case 'dialysis': return <TableCell key={col.id} className="text-xs">{cand.dialysis || '---'}</TableCell>;
      case 'studyDate': return <TableCell key={col.id} className="text-xs">{cand.studyDate || '---'}</TableCell>;
      case 'dialysisStartDate': return <TableCell key={col.id} className="text-xs">{cand.dialysisStartDate || '---'}</TableCell>;
      case 'lastConsultDate':
        return (
          <TableCell key={col.id} className="text-xs">
            <div>{cand.lastConsultDate || '---'}</div>
            {cand.lastConsultDoctor && (
              <span className="block text-[9px] font-semibold text-slate-700 bg-slate-100 rounded px-1 py-0.5 mt-0.5 w-max">
                {cand.lastConsultDoctor}
              </span>
            )}
          </TableCell>
        );
      case 'nextConsultDate':
        return (
          <TableCell key={col.id} className="text-xs">
            <div>{cand.nextConsultDate || '---'}</div>
            {cand.nextConsultDoctor && (
              <span className="block text-[9px] font-semibold text-indigo-800 bg-indigo-50 rounded px-1 py-0.5 mt-0.5 w-max">
                {cand.nextConsultDoctor}
              </span>
            )}
          </TableCell>
        );
      case 'surgeryConsult': return <TableCell key={col.id} className="text-xs">{cand.surgeryConsult || '---'}</TableCell>;
      case 'serumLeftDate': return <TableCell key={col.id} className="text-xs text-primary font-medium">{cand.serumLeftDate || '---'}</TableCell>;
      case 'revisionDate': return <TableCell key={col.id} className="text-xs">{cand.revisionDate || '---'}</TableCell>;
      case 'inactivationDate': return <TableCell key={col.id} className="text-xs">{cand.inactivationDate || '---'}</TableCell>;
      case 'advanceDirectives': return <TableCell key={col.id} className="text-xs">{cand.advanceDirectives || '---'}</TableCell>;
      case 'lastConsultObs': return <TableCell key={col.id} className="text-xs max-w-xs truncate" title={cand.lastConsultObs}>{cand.lastConsultObs || '---'}</TableCell>;
      default: return <TableCell key={col.id} />;
    }
  };

  const handleExportTxt = () => {
    const evalPatients = candidates.filter(c => c.status === 'Evaluación' || c.status === 'Evaluation');
    let content = "LISTA DE PACIENTES EN EVALUACIÓN PRE-TRASPLANTE\n";
    content += "Generado el: " + new Date().toLocaleString() + "\n\n";
    content += "PACIENTE | DOCUMENTO | REGIONAL | REGIMEN | TIPO SANGRE | cPRA | FECHA ESTUDIO\n";
    content += "--------------------------------------------------------------------------------\n";
    
    evalPatients.forEach(p => {
      content += `${p.patientName} | ${p.patientId} | ${p.regional || 'N/A'} | ${p.regimen || 'N/A'} | ${p.bloodType}${p.rh || ''} | ${p.cpra || 0}% | ${p.studyDate || 'N/A'}\n`;
    });

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lista_evaluacion_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    try {
      const doc = new jsPDF();
      const evalPatients = candidates.filter(c => c.status === 'Evaluación' || c.status === 'Evaluation');
      
      doc.setFontSize(16);
      doc.text("Lista de Pacientes en Evaluación Pre-Trasplante", 14, 15);
      doc.setFontSize(10);
      doc.text(`Fecha de generación: ${new Date().toLocaleString()}`, 14, 22);
      
      const tableData = evalPatients.map(p => [
        p.patientName,
        p.patientId,
        p.regional || 'N/A',
        p.bloodType + (p.rh || ''),
        (p.cpra || 0) + '%',
        p.studyDate || 'N/A'
      ]);
      
      autoTable(doc, {
        head: [['Paciente', 'Documento', 'Regional', 'Grupo', 'cPRA', 'Fecha Estudio']],
        body: tableData,
        startY: 30,
        styles: { fontSize: 8 },
        headStyles: { fillColor: [41, 128, 185], textColor: 255 },
      });
      
      doc.save(`lista_evaluacion_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (err) {
      console.error("PDF Export Error:", err);
      alert("Error al generar el PDF. Por favor, intente de nuevo.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t('waitlist.title')}</h2>
          <p className="text-muted-foreground">{t('waitlist.desc')}</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={newPatientOpen} onOpenChange={setNewPatientOpen}>
            <DialogTrigger
              render={
                <Button
                  variant="default"
                  className="flex items-center gap-2"
                >
                  <UserCheck className="h-4 w-4" />
                  {t('patients.new_patient')}
                </Button>
              }
            />
            <DialogContent className="sm:max-w-5xl w-full max-h-[92vh] flex flex-col p-0 overflow-hidden shadow-2xl duration-200">
              <DialogHeader className="p-6 pb-2 border-b">
                <DialogTitle className="text-xl font-bold">{t('patients.new_patient')}</DialogTitle>
                <DialogDescription>
                  Complete todos los campos clínicos requeridos para el ingreso a lista.
                </DialogDescription>
              </DialogHeader>
              
              <div className="flex-1 overflow-y-auto p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Column 1: Demographics & Contact */}
                  <div className="space-y-6">
                    <div className="flex items-center gap-2 pb-2 border-b">
                      <Users className="h-4 w-4 text-primary" />
                      <h3 className="font-semibold uppercase tracking-wider text-xs text-muted-foreground">{t('patients.demographics')}</h3>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2 col-span-2">
                        <div className="flex justify-between items-end">
                          <Label>{t('patients.names')}</Label>
                          {newPatient.dob && (
                             <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                               ADULTO: {calculateAgeFromDob(newPatient.dob)} AÑOS
                             </span>
                          )}
                        </div>
                        <Input placeholder="Ej. Garcia, Juan" value={newPatient.patientName} onChange={e => setNewPatient({...newPatient, patientName: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                         <Label>{t('patients.document')}</Label>
                         <Input value={newPatient.patientId} onChange={e => setNewPatient({...newPatient, patientId: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                         <Label>{t('patients.dob')}</Label>
                         <Input type="date" value={newPatient.dob} onChange={e => setNewPatient({...newPatient, dob: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                         <Label>{t('patients.regimen')}</Label>
                         <Select 
                           value={ALL_REGIMEN_VALUES.includes(newPatient.regimen) ? newPatient.regimen : (newPatient.regimen ? "Otro" : "")} 
                           onValueChange={v => {
                             if (v === "Otro") {
                               setNewPatient({...newPatient, regimen: ""});
                             } else {
                               setNewPatient({...newPatient, regimen: v});
                             }
                           }}
                         >
                            <SelectTrigger><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                            <SelectContent>
                             <SelectGroup>
                               {REGIMEN_MAIN_OPTIONS.map(opt => (
                                 <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                               ))}
                             </SelectGroup>
                             <SelectSeparator />
                             <SelectGroup>
                               <SelectLabel>Regímenes de Excepción o Especiales</SelectLabel>
                               {REGIMEN_SPECIAL_OPTIONS.map(opt => (
                                 <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                               ))}
                             </SelectGroup>
                             <SelectSeparator />
                             <SelectGroup>
                               {REGIMEN_ADDITIONAL_OPTIONS.map(opt => (
                                 <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                               ))}
                             </SelectGroup>
                             <SelectSeparator />
                             <SelectItem value="Otro">Otro (Especificar...)</SelectItem>
                            </SelectContent>
                         </Select>
                         {(!ALL_REGIMEN_VALUES.includes(newPatient.regimen) || (newPatient.regimen === "" && !ALL_REGIMEN_VALUES.includes(newPatient.regimen))) && (
                           <Input 
                             className="mt-2" 
                             placeholder="Especifique el régimen..." 
                             value={newPatient.regimen || ""} 
                             onChange={e => setNewPatient({ ...newPatient, regimen: e.target.value })} 
                           />
                         )}
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.insurer')}</Label>
                        {INSURERS_BY_REGIMEN[newPatient.regimen] ? (
                          <div className="space-y-2">
                            <Select 
                              value={INSURERS_BY_REGIMEN[newPatient.regimen].includes(newPatient.insurer) ? newPatient.insurer : (newPatient.insurer ? "Otro" : "")} 
                              onValueChange={(val) => {
                                if (val === "Otro") {
                                  setNewPatient({...newPatient, insurer: ""});
                                } else {
                                  setNewPatient({...newPatient, insurer: val});
                                }
                              }}
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Seleccione asegurador..." />
                              </SelectTrigger>
                              <SelectContent>
                                {INSURERS_BY_REGIMEN[newPatient.regimen].map(eps => (
                                  <SelectItem key={eps} value={eps}>{eps}</SelectItem>
                                ))}
                                <SelectSeparator />
                                <SelectItem value="Otro">Otro (Especificar...)</SelectItem>
                              </SelectContent>
                            </Select>
                            {(!INSURERS_BY_REGIMEN[newPatient.regimen].includes(newPatient.insurer) || newPatient.insurer === "") && (
                              <Input 
                                placeholder="Nombre del Asegurador..." 
                                value={newPatient.insurer || ""} 
                                onChange={e => setNewPatient({ ...newPatient, insurer: e.target.value })} 
                              />
                            )}
                          </div>
                        ) : (
                          <Input placeholder="Ej. EPS Sura" value={newPatient.insurer} onChange={e => setNewPatient({...newPatient, insurer: e.target.value})} />
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.phone')}</Label>
                        <Input value={newPatient.phone} onChange={e => setNewPatient({...newPatient, phone: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.covid_vaccine_date')}</Label>
                        <Input type="date" value={newPatient.covidVaccineDate} onChange={e => setNewPatient({...newPatient, covidVaccineDate: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.weight')} (kg)</Label>
                        <Input type="number" value={newPatient.weight} onChange={e => setNewPatient({...newPatient, weight: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.height')} (cm)</Label>
                        <Input type="number" value={newPatient.height} onChange={e => setNewPatient({...newPatient, height: e.target.value})} />
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 pt-2">
                      <Checkbox id="retransplant" checked={newPatient.retransplant} onCheckedChange={(checked) => setNewPatient({...newPatient, retransplant: !!checked})} />
                      <Label htmlFor="retransplant" className="cursor-pointer font-medium">{t('patients.retransplant')}</Label>
                    </div>

                    <div className="space-y-6 pt-4">
                      <div className="flex items-center gap-2 pb-2 border-b">
                        <Activity className="h-4 w-4 text-primary" />
                        <h3 className="font-semibold uppercase tracking-wider text-xs text-muted-foreground">{t('patients.immunology')}</h3>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>{t('patients.blood_type')}</Label>
                          <Input value={newPatient.bloodType} onChange={e => setNewPatient({...newPatient, bloodType: e.target.value})} />
                        </div>
                        <div className="space-y-2">
                          <Label>RH</Label>
                          <Input value={newPatient.rh} onChange={e => setNewPatient({...newPatient, rh: e.target.value})} />
                        </div>
                        <div className="space-y-2">
                          <Label>PRA Cuantitativo (cPRA %)</Label>
                          <Input value={newPatient.praQuantitative} onChange={e => setNewPatient({...newPatient, praQuantitative: e.target.value})} />
                        </div>
                        <div className="space-y-2">
                          <Label>PRA Single</Label>
                          <Input value={newPatient.praSingle} onChange={e => setNewPatient({...newPatient, praSingle: e.target.value})} />
                        </div>
                        <div className="space-y-2">
                          <Label>{t('patients.pra_date')}</Label>
                          <Input type="date" value={newPatient.praDate} onChange={e => setNewPatient({...newPatient, praDate: e.target.value})} />
                        </div>
                        <div className="flex items-center space-x-2 pt-6">
                          <Checkbox id="orderPra" checked={newPatient.orderPra} onCheckedChange={(checked) => setNewPatient({...newPatient, orderPra: !!checked})} />
                          <Label htmlFor="orderPra" className="cursor-pointer text-xs">{t('patients.order_pra')}</Label>
                        </div>
                      </div>

                      <div className="space-y-4">
                         <HLAInput 
                           value={(newPatient.hla || { a1: "", a2: "", b1: "", b2: "", c1: "", c2: "", dr1: "", dr2: "", dq1: "", dq2: "" }) as any} 
                           onChange={(hla) => setNewPatient({ ...newPatient, hla })} 
                         />

                            {[
                              { label: "HLA A", key1: "a1", key2: "a2" },
                              { label: "HLA B", key1: "b1", key2: "b2" },
                              { label: "HLA C", key1: "c1", key2: "c2" },
                              { label: "HLA DR", key1: "dr1", key2: "dr2" },
                              { label: "HLA DQ", key1: "dq1", key2: "dq2" }
                            ].map(pair => (
                              <div key={pair.label} className="grid grid-cols-3 items-center gap-4">
                                <Label className="text-[11px] font-semibold">{pair.label}</Label>
                                <Input className="h-8 text-xs" placeholder="1" value={(newPatient.hla as any)?.[pair.key1]} onChange={e => setNewPatient({...newPatient, hla: {...newPatient.hla!, [pair.key1]: e.target.value}})} />
                                <Input className="h-8 text-xs" placeholder="2" value={(newPatient.hla as any)?.[pair.key2]} onChange={e => setNewPatient({...newPatient, hla: {...newPatient.hla!, [pair.key2]: e.target.value}})} />
                              </div>
                            ))}
                      </div>
                    </div>
                  </div>

                  {/* Column 2: Clinical Context */}
                  <div className="space-y-6">
                    <div className="flex items-center gap-2 pb-2 border-b">
                      <FileText className="h-4 w-4 text-primary" />
                      <h3 className="font-semibold uppercase tracking-wider text-xs text-muted-foreground">{t('patients.clinical_context')}</h3>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2 col-span-2 bg-indigo-50/40 p-3 rounded-lg border border-indigo-100/80">
                        <Label className="text-indigo-950 font-bold flex items-center gap-1.5 text-xs uppercase tracking-wider">
                          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                          Estado Inicial del Paciente
                        </Label>
                        <Select 
                          value={newPatient.status} 
                          onValueChange={v => {
                            const updates: any = { status: v };
                            if (v === "Trasplantado") {
                              updates.dialysis = "No aplica";
                              updates.dialysisStatus = false;
                              updates.dialysisStartDate = "";
                            } else {
                              updates.dialysis = "Activo";
                            }
                            setNewPatient({...newPatient, ...updates});
                          }}
                        >
                          <SelectTrigger className="bg-white border-indigo-200 text-xs"><SelectValue placeholder="Evaluación" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Evaluación">Evaluación (Iniciar Estudio Pretrasplante)</SelectItem>
                            <SelectItem value="Activo">Activo (En Lista de Espera)</SelectItem>
                            <SelectItem value="Trasplantado">Trasplantado (Control Post-Trasplante)</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-[10px] text-muted-foreground">
                          Determina en qué módulo comenzará el paciente (evaluación de estudios, lista activa, o seguimiento post-trasplante).
                        </p>
                      </div>

                      {newPatient.status === "Trasplantado" && (
                        <div className="space-y-2 col-span-2 bg-emerald-50/20 p-3 rounded-lg border border-emerald-100 animate-in fade-in duration-200">
                          <Label className="text-emerald-950 font-semibold text-xs">Fecha de Trasplante</Label>
                          <Input type="date" className="bg-white h-9" value={newPatient.transplantDate || ""} onChange={e => setNewPatient({...newPatient, transplantDate: e.target.value})} />
                          <p className="text-[10px] text-emerald-600">
                            Requerido para el cálculo de seguimiento inmune y evolución post-quirúrgica.
                          </p>
                        </div>
                      )}

                      <div className="space-y-2 animate-in fade-in duration-200">
                        <Label>{t('patients.dialysis')}</Label>
                        <Select 
                          value={newPatient.dialysis} 
                          onValueChange={v => {
                            const updates: any = { dialysis: v, dialysisStatus: v === "Activo" };
                            if (v === "Nefroprotección" || v === "No aplica") {
                              updates.dialysisStartDate = "";
                            }
                            setNewPatient({...newPatient, ...updates});
                          }}
                          disabled={newPatient.status === "Trasplantado"}
                        >
                          <SelectTrigger className="bg-white"><SelectValue placeholder="Activo" /></SelectTrigger>
                          <SelectContent>
                            {newPatient.status === "Trasplantado" ? (
                              <SelectItem value="No aplica">{t('appointments.dialysis_na')}</SelectItem>
                            ) : (
                              <>
                                <SelectItem value="Activo">{t('appointments.dialysis_active')}</SelectItem>
                                <SelectItem value="Nefroprotección">{t('appointments.dialysis_nephroprotection')}</SelectItem>
                              </>
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                         <Label>{t('patients.dialysis_start_date')}</Label>
                         <Input 
                           type="date" 
                           value={newPatient.dialysisStartDate} 
                           onChange={e => setNewPatient({...newPatient, dialysisStartDate: e.target.value})} 
                           disabled={newPatient.dialysis === "Nefroprotección" || newPatient.dialysis === "No aplica" || newPatient.status === "Trasplantado"}
                         />
                      </div>
                      <div className="space-y-2">
                         <Label>{t('patients.entry_date')}</Label>
                         <Input type="date" value={newPatient.entryDate} onChange={e => setNewPatient({...newPatient, entryDate: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                         <Label>{t('patients.medical_board_date')}</Label>
                         <Input type="date" value={newPatient.medicalBoardDate} onChange={e => setNewPatient({...newPatient, medicalBoardDate: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.regional')}</Label>
                        <Input value={newPatient.regional} onChange={e => setNewPatient({...newPatient, regional: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.resident')}</Label>
                        <Input value={newPatient.resident} onChange={e => setNewPatient({...newPatient, resident: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.study_date')}</Label>
                        <Input type="date" value={newPatient.studyDate} onChange={e => setNewPatient({...newPatient, studyDate: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.last_consult_date')}</Label>
                        <Input type="date" value={newPatient.lastConsultDate} onChange={e => setNewPatient({...newPatient, lastConsultDate: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.next_consult_date')}</Label>
                        <Input type="date" value={newPatient.nextConsultDate} onChange={e => setNewPatient({...newPatient, nextConsultDate: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.surgery_consult')}</Label>
                        <Input value={newPatient.surgeryConsult} onChange={e => setNewPatient({...newPatient, surgeryConsult: e.target.value})} />
                      </div>
                      <div className="space-y-2 text-primary">
                        <Label className="text-primary font-bold">{t('patients.serum_left_date')}</Label>
                        <Input type="date" value={newPatient.serumLeftDate} onChange={e => setNewPatient({...newPatient, serumLeftDate: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <Label>{t('patients.revision_date')}</Label>
                        <Input type="date" value={newPatient.revisionDate} onChange={e => setNewPatient({...newPatient, revisionDate: e.target.value})} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-2">
                       <div className="space-y-2">
                          <Label>{t('patients.combined_tx_type')}</Label>
                          <Select value={newPatient.combinedTxType || "No"} onValueChange={v => setNewPatient({...newPatient, combinedTxType: v})}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="No">No</SelectItem>
                              <SelectItem value="Riñón/Páncreas">Riñón/Páncreas</SelectItem>
                              <SelectItem value="Riñón/Corazón">Riñón/Corazón</SelectItem>
                              <SelectItem value="Riñón/Hígado">Riñón/Hígado</SelectItem>
                            </SelectContent>
                          </Select>
                       </div>
                       <div className="space-y-2">
                          <Label>{t('patients.advance_directives')}</Label>
                          <Input placeholder="Ej. Sí, en documento adjunto" value={newPatient.advanceDirectives} onChange={e => setNewPatient({...newPatient, advanceDirectives: e.target.value})} />
                       </div>
                    </div>

                    <div className="space-y-2">
                       <Label>{t('patients.history_summary')}</Label>
                       <Textarea className="min-h-[80px] text-sm" placeholder="Resumen de patología de base..." value={newPatient.historySummary} onChange={e => setNewPatient({...newPatient, historySummary: e.target.value})} />
                    </div>

                    <div className="space-y-2">
                       <Label>{t('patients.last_consult_obs')}</Label>
                       <Textarea className="min-h-[80px] text-sm" placeholder="Notas de la última evaluación..." value={newPatient.lastConsultObs} onChange={e => setNewPatient({...newPatient, lastConsultObs: e.target.value})} />
                    </div>
                  </div>
                </div>
              </div>

              <DialogFooter className="p-6 border-t bg-muted/20">
                <Button variant="outline" onClick={() => setNewPatientOpen(false)}>{t('common.cancel')}</Button>
                <Button onClick={handleCreatePatient} className="min-w-[120px] font-bold">{t('common.save')}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Button 
            variant="outline"
            className="flex items-center gap-2"
            onClick={() => setCsvOpen(true)}
          >
             <FileSpreadsheet className="h-4 w-4" />
             {t('evaluation.import_csv')}
          </Button>
          <Button 
            variant="outline"
            className="flex items-center gap-2"
            onClick={onPreSendAlerts}
            disabled={isSendingEmails}
          >
            {isSendingEmails ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            {t('common.send_alerts')}
          </Button>
          <Button 
            variant={needsAuth ? "default" : "outline"}
            className="flex items-center gap-2"
            onClick={handleSheetsImport}
            disabled={isImporting}
          >
            {isImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
            {needsAuth ? t('waitlist.sign_in_required') : t('waitlist.import_sheets')}
          </Button>
        </div>
      </div>

      <CSVImporter 
        open={csvOpen} 
        onOpenChange={setCsvOpen}
        onImport={(data) => {
          setCandidates(prev => [...data, ...prev]);
          alert(`${t('waitlist.import_success')}: ${data.length} registros importados.`);
        }}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('waitlist.active_candidates')}</CardTitle>
            <UserCheck className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.activeCandidates || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('waitlist.study_candidates')}</CardTitle>
            <FileText className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.studyCandidates || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('waitlist.inactive_candidates')}</CardTitle>
            <UserX className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.inactiveCandidates || 0}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-blue-500 hover:shadow-md transition-all duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('waitlist.median_wait')}</CardTitle>
            <Clock className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-gray-900">{analytics.medianWaitTimeDays || 0} Días</div>
            <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
              Cálculo dinámico activo (Fecha de Ingreso)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('waitlist.readiness')}</CardTitle>
            <Activity className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.readinessRate || '0%'}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('waitlist.sensitized')}</CardTitle>
            <ShieldAlert className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.highlySensitizedRate || '0%'}</div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex items-center justify-between border-b pb-1">
          <TabsList variant="line">
            <TabsTrigger value="evaluation">En Estudio</TabsTrigger>
            <TabsTrigger value="active">{t('evaluation.active_list')}</TabsTrigger>
            <TabsTrigger value="inactive">{t('evaluation.inactive_list')}</TabsTrigger>
          </TabsList>
 
          <div className="flex items-center gap-2">
            {(activeTab === 'active' || activeTab === 'evaluation') && (
              <ColumnManager 
                defaultColumns={DEFAULT_ACTIVE_COLUMNS} 
                storageKey="waitlist_active_columns" 
                onColumnsChange={setActiveColumns} 
              />
            )}
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                type="search" 
                placeholder={t('waitlist.search')} 
                className="pl-8 h-9" 
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
            <Button variant="outline" size="sm" className="flex items-center gap-2">
              <Filter className="h-4 w-4" />
              {t('common.filters')}
            </Button>
          </div>
        </div>
 
        <TabsContent value="evaluation" className="space-y-4">
          <div className="flex justify-end gap-2 px-1">
            <Button variant="outline" size="sm" onClick={handleExportTxt} className="flex items-center gap-2">
              <Download className="h-3.5 w-3.5" />
              Exportar TXT
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportPdf} className="flex items-center gap-2 border-primary/20 hover:bg-primary/5">
              <FileDown className="h-3.5 w-3.5 text-primary" />
              Exportar PDF
            </Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <div className="rounded-md border overflow-x-auto">
                <Table className="whitespace-nowrap min-w-max">
                  <TableHeader>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      {visibleColumns.map((col) => {
                        const isPatientName = col.id === 'patientName';
                        const stickyClass = isPatientName ? 'sticky left-0 bg-background z-20 border-r shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]' : '';
                        return col.disableSort ? (
                          <TableHead key={col.id} className={`text-xs font-semibold text-muted-foreground tracking-wide ${stickyClass}`}>{col.label}</TableHead>
                        ) : (
                          <SortHeader key={col.id} label={col.label} sortKey={col.sortKey || col.id} className={stickyClass} />
                        );
                      })}
                      <TableHead className="text-right text-xs font-semibold text-muted-foreground tracking-wide sticky right-0 bg-background">{t('waitlist.actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedAndFilteredCandidates.filter(c => c.status === 'Evaluación' || c.status === 'Evaluation').map((cand) => (
                      <TableRow key={cand.id}>
                        {visibleColumns.map((col) => renderActiveCell(col, cand))}
                        <TableCell className="text-right sticky right-0 bg-background border-l">
                          <Button variant="ghost" size="sm" nativeButton={false} render={<Link to={`/patients/${cand.patientId}`} />}>
                            {t('waitlist.manage')}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="active" className="space-y-4">
          <Card>
            <CardContent className="p-0">
              <div className="rounded-md border overflow-x-auto">
                <Table className="whitespace-nowrap min-w-max">
                  <TableHeader>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      {visibleColumns.map((col) => {
                        const isPatientName = col.id === 'patientName';
                        const stickyClass = isPatientName ? 'sticky left-0 bg-background z-20 border-r shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]' : '';
                        return col.disableSort ? (
                          <TableHead key={col.id} className={`text-xs font-semibold text-muted-foreground tracking-wide ${stickyClass}`}>{col.label}</TableHead>
                        ) : (
                          <SortHeader key={col.id} label={col.label} sortKey={col.sortKey || col.id} className={stickyClass} />
                        );
                      })}
                      <TableHead className="text-right text-xs font-semibold text-muted-foreground tracking-wide sticky right-0 bg-background">{t('waitlist.actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedAndFilteredCandidates.filter(c => c.status === 'Activo' || c.status === 'Active').map((cand) => (
                      <TableRow key={cand.id}>
                        {visibleColumns.map((col) => renderActiveCell(col, cand))}
                        <TableCell className="text-right sticky right-0 bg-background border-l">
                          <Button variant="ghost" size="sm" nativeButton={false} render={<Link to={`/patients/${cand.patientId}`} />}>
                            {t('waitlist.manage')}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
 
        <TabsContent value="inactive" className="space-y-4">
          <Card>
            <CardContent className="p-0">
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      <SortHeader label={t('waitlist.patient')} sortKey="patientName" />
                      <TableHead className="text-xs font-semibold text-muted-foreground tracking-wide">{t('evaluation.inactive_reason')}</TableHead>
                      <SortHeader label={t('waitlist.blood_type')} sortKey="bloodType" />
                      <SortHeader label={t('evaluation.regional')} sortKey="regional" />
                      <TableHead className="text-right text-xs font-semibold text-muted-foreground tracking-wide">{t('waitlist.actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedAndFilteredCandidates.filter(c => c.status === 'Inactivo' || c.status === 'Inactive' || c.status === 'Inactivo de forma temporal').map((cand) => (
                      <TableRow key={cand.id}>
                        <TableCell>
                          <div className="font-medium">
                            <Link to={`/patients/${cand.patientId}`} className="hover:underline text-primary">
                              {cand.patientName}
                            </Link>
                          </div>
                          <div className="text-[10px] text-muted-foreground font-mono">{cand.patientId}</div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs text-destructive max-w-xs truncate" title={cand.inactiveReason}>
                            {cand.inactiveReason || 'No especificado'}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono text-xs">{cand.bloodType}</span>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs">{cand.regional}</div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="outline" size="sm" nativeButton={false} render={<Link to={`/patients/${cand.patientId}`} />}>
                            {t('evaluation.modify_status')}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Modal de Confirmación previo al envío */}
      <Dialog open={isConfirmingAlerts} onOpenChange={setIsConfirmingAlerts}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <AlertCircle className="h-5 w-5" />
              Confirmar Envío de Alertas por Correo
            </DialogTitle>
            <DialogDescription>
              Se ha estructurado un reporte clínico consolidado para notificar al equipo sobre pendientes críticos.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3.5 space-y-1">
              <p className="text-xs font-semibold text-amber-900">
                Pacientes que tienen alertas pendientes:
              </p>
              <div className="max-h-[140px] overflow-y-auto mt-2 pr-1 space-y-1.5 scrollbar-thin">
                {candidates
                  .filter(c => c.alerts && c.alerts.length > 0)
                  .map(c => (
                    <div key={c.id} className="text-xs flex items-start gap-1 text-slate-700 bg-white/60 px-2 py-1 rounded border border-amber-100/50">
                      <span className="font-bold text-slate-800 shrink-0">{c.patientName}</span>
                      <span className="text-muted-foreground mr-1">({c.patientId}):</span>
                      <span className="text-destructive font-semibold truncate flex-1">
                        {c.alerts.map((a: any) => a.title).join(", ")}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-700">Correos electrónicos de destino:</Label>
              <div className="flex flex-wrap gap-1.5 max-h-[80px] overflow-y-auto p-1.5 bg-slate-50 border rounded-md">
                {recipientsPreview.map((email, idx) => (
                  <Badge key={idx} variant="secondary" className="font-mono text-[10px] bg-white border border-slate-200 text-slate-700">
                    {email}
                  </Badge>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground leading-tight">
                * Estos destinatarios están configurados en el panel de <strong>Configuración &gt; Gestión de Usuarios / Nefrólogos</strong>.
              </p>
            </div>
          </div>

          <DialogFooter className="bg-slate-50 border-t p-4 -mx-6 -mb-6 rounded-b-lg">
            <Button variant="outline" size="sm" onClick={() => setIsConfirmingAlerts(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={executeSendAlerts} className="bg-primary hover:bg-primary/95 font-bold">
              <Mail className="h-4 w-4 mr-2" /> Confirmar y Enviar Reporte
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Éxito / Confirmación de Envío */}
      <Dialog open={sentSuccessDetails !== null} onOpenChange={(open) => !open && setSentSuccessDetails(null)}>
        <DialogContent className="sm:max-w-[500px] border-emerald-200 bg-white">
          <DialogHeader className="text-center sm:text-left">
            <div className="mx-auto sm:mx-0 h-10 w-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 mb-2">
              <UserCheck className="h-5 w-5" />
            </div>
            <DialogTitle className="text-emerald-800 text-lg flex items-center gap-1.5 justify-center sm:justify-start">
              📬 Correo Enviado Exitosamente
            </DialogTitle>
            <DialogDescription className="text-emerald-700/80">
              Se han enviado las notificaciones de alertas médicas a los destinatarios configurados de forma segura con la API de Gmail.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 border-t border-slate-100 mt-2">
            <div className="space-y-1.5 text-xs text-slate-700">
              <span className="font-bold text-slate-800">Correos Notificados:</span>
              <ul className="list-disc pl-5 mt-1 text-slate-600 font-mono space-y-0.5">
                {sentSuccessDetails?.recipients.map((email, i) => (
                  <li key={i}>{email}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-1 text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border">
              <div className="flex justify-between border-b pb-1 mb-1.5 font-bold text-slate-800">
                <span>Pacientes Reportados</span>
                <Badge variant="outline" className="bg-white text-primary text-[10px] scale-90">
                  {sentSuccessDetails?.patientCount} Registros
                </Badge>
              </div>
              <div className="max-h-[80px] overflow-y-auto space-y-1 pr-1 font-sans text-slate-600">
                {sentSuccessDetails?.patientNames.map((name, idx) => (
                  <div key={idx} className="flex items-center gap-1">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>{name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="bg-slate-50 border-t p-4 -mx-6 -mb-6 rounded-b-lg">
            <Button className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold" onClick={() => setSentSuccessDetails(null)}>
              Entendido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const getClearanceColor = (status: string) => {
  if (status === 'Cleared') return 'bg-green-500';
  if (status === 'Pending') return 'bg-amber-500';
  return 'bg-red-500';
};

