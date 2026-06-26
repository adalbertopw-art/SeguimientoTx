import { useState, useEffect, FormEvent } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search, Filter, Upload, FileSpreadsheet, Loader2, FileDown, Sparkles, Trash2, FileText, Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { db } from "@/lib/firebase";
import { collection, addDoc, serverTimestamp, writeBatch, doc, getDoc, setDoc } from "firebase/firestore";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { initAuth, googleSignIn } from "@/services/auth";
import { fetchSpreadsheetData, parseSheetToObjects, getSpreadsheetId } from "@/services/sheets";
import { CSVImporter } from "@/components/CSVImporter";
import { usePatients } from "@/contexts/PatientContext";
import { Patient } from "@/types";

export function PatientsList() {
  const { t } = useTranslation();
  const { patients: globalPatients, loading: globalLoading, refreshPatients } = usePatients();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const [cohort, setCohort] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  
  // Sheets integration state
  const [needsAuth, setNeedsAuth] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const SPREADSHEET_ID = getSpreadsheetId();

  const [quickRegOpen, setQuickRegOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [newPatientStatus, setNewPatientStatus] = useState("Evaluación");
  const [newPatientTransplantDate, setNewPatientTransplantDate] = useState("");
  const [regPhones, setRegPhones] = useState<string[]>([""]);
  const [calculatedAge, setCalculatedAge] = useState<number | string>("");

  // Section 1: Demográficos & Información Personal
  const [docType, setDocType] = useState("CC");
  const [sex, setSex] = useState("M");
  const [birthCountry, setBirthCountry] = useState("Colombia");
  const [maritalStatus, setMaritalStatus] = useState("Soltero");
  const [bloodType, setBloodType] = useState("O+");
  const [vitalStatus, setVitalStatus] = useState("Vivo");

  // Section 2: Contacto
  const [phonePrefixCelular, setPhonePrefixCelular] = useState("+57");
  const [phonePrefixFijo, setPhonePrefixFijo] = useState("+57");
  const [residenceCountry, setResidenceCountry] = useState("Colombia");
  const [residenceState, setResidenceState] = useState("Antioquia");
  const [residenceCity, setResidenceCity] = useState("Medellín");
  const [assignedClinic, setAssignedClinic] = useState("Sede Central");
  const [residenceZone, setResidenceZone] = useState("Urbana");
  const [habeasDataConsent, setHabeasDataConsent] = useState(true);

  // Section 3: Seguridad Social & Afiliación
  const [affiliateType, setAffiliateType] = useState("Cotizante");
  const [ssgAffiliationType, setSsgAffiliationType] = useState("Régimen Contributivo");
  const [educationLevel, setEducationLevel] = useState("Universitario");
  const [ethnicGroup, setEthnicGroup] = useState("Sin pertenencia étnica");
  const [populationGroup, setPopulationGroup] = useState("General");
  const [disabilityType, setDisabilityType] = useState("Sin discapacidad");
  const [eps, setEps] = useState("EPS Sura");
  const [prepaidMedicine, setPrepaidMedicine] = useState("Ninguno");
  const [careProgram, setCareProgram] = useState("Ninguno");
  const [epsAffiliationDate, setEpsAffiliationDate] = useState("");
  const [notesText, setNotesText] = useState("");
  const [isListening, setIsListening] = useState(false);

  // Section 4 & 5: Acudiente & Responsable
  const [guardianRelationship, setGuardianRelationship] = useState("");
  const [responsibleRelationship, setResponsibleRelationship] = useState("");
  const [phonePrefixAcudiente, setPhonePrefixAcudiente] = useState("+57");
  const [phonePrefixResponsable, setPhonePrefixResponsable] = useState("+57");
  const [dialysis, setDialysis] = useState("Activo");

  useEffect(() => {
    if (newPatientStatus === "Trasplantado") {
      setDialysis("No aplica");
    } else {
      setDialysis((prev) => (prev === "No aplica" ? "Activo" : prev));
    }
  }, [newPatientStatus]);

  // States for speech-controlled & autocompleted fields
  const [primerNombre, setPrimerNombre] = useState("");
  const [segundoNombre, setSegundoNombre] = useState("");
  const [primerApellido, setPrimerApellido] = useState("");
  const [segundoApellido, setSegundoApellido] = useState("");
  const [patientId, setPatientId] = useState("");
  const [phoneCelular, setPhoneCelular] = useState("");
  const [phoneFijo, setPhoneFijo] = useState("");
  const [address, setAddress] = useState("");
  const [alternativeAddress, setAlternativeAddress] = useState("");
  const [email, setEmail] = useState("");
  const [occupation, setOccupation] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [responsibleName, setResponsibleName] = useState("");
  const [responsiblePhone, setResponsiblePhone] = useState("");
  const [activeSpeechField, setActiveSpeechField] = useState<string | null>(null);

  const startDictation = () => {
    dictateField("generalNotes", setNotesText);
  };

  const dictateField = (fieldName: string, setter: (val: string | ((prev: string) => string)) => void) => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("La API de dictado no está soportada en este navegador. Por favor use Google Chrome o Microsoft Edge.");
      return;
    }

    if (activeSpeechField === fieldName) {
      setActiveSpeechField(null);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "es-CO";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setActiveSpeechField(fieldName);
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      if (fieldName === "generalNotes") {
        setter((prev: any) => prev ? prev + "\n" + transcript : transcript);
      } else {
        const cleaned = transcript.trim().replace(/^\w/, (c: string) => c.toUpperCase());
        setter(cleaned);
      }
    };

    recognition.onerror = (e: any) => {
      console.error(e);
      setIsListening(false);
      setActiveSpeechField(null);
    };

    recognition.onend = () => {
      setIsListening(false);
      setActiveSpeechField(null);
    };

    recognition.start();
  };

  const calculateAgeFromDob = (dobString: string) => {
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

  const fetchPatients = () => {
    // Rely on globalPatients and apply filtering locally
    let filtered = globalPatients || [];
    if (cohort === 'eval') {
      filtered = filtered.filter(p => p.transplantStatus === "PRE_TRANSPLANT_EVALUATION");
    } else if (cohort === 'active-waitlist') {
      filtered = filtered.filter(p => p.transplantStatus === "WAITLIST_ACTIVE" || p.transplantStatus === "ACTIVE_WAITLIST");
    } else if (cohort === 'post-transplant') {
      const txPhases = ["TRANSPLANT_ADMISSION", "POST_TRANSPLANT_EARLY", "POST_TRANSPLANT_CHRONIC"];
      filtered = filtered.filter(p => txPhases.includes(p.transplantStatus || ''));
    }
    
    if (searchQuery.trim().length > 0) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(p => 
        (p.patientName && p.patientName.toLowerCase().includes(query)) ||
        (p.mrn && p.mrn.toLowerCase().includes(query)) ||
        (p.id && String(p.id).toLowerCase().includes(query)) ||
        (p.patientId && p.patientId.toLowerCase().includes(query))
      );
    }
    
    setPatients(filtered as unknown as Patient[]);
  };

  useEffect(() => {
    // Check initial auth state
    initAuth(
      () => setNeedsAuth(false),
      () => setNeedsAuth(true)
    );
    fetchPatients();
  }, [cohort, globalPatients, searchQuery]);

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

      const data = await fetchSpreadsheetData(SPREADSHEET_ID, 'A1:Z200');
      const objects = parseSheetToObjects(data);
      
      if (objects.length === 0) {
        alert(t('common.no_records_sheet'));
        return;
      }

      // Map spreadsheet objects to patient model using clinical headers
      const importedPatients = objects.filter(obj => obj['NOMBRES Y APELLIDOS']).map((obj, idx) => ({
        patientId: obj['DOCUMENTO'] || obj['Documento'] || `IMP-${idx}-${Date.now()}`,
        patientName: obj['NOMBRES Y APELLIDOS'] || 'Paciente Importado',
        mrn: obj['DOCUMENTO'] || obj['Documento'] || `IMP-${idx}`,
        firstName: (obj['NOMBRES Y APELLIDOS'] || 'Paciente').split(' ')[0],
        lastName: (obj['NOMBRES Y APELLIDOS'] || 'Importado').split(' ').slice(1).join(' ') || 'Importado',
        transplantStatus: obj['FECHA DE INACTIVACION'] ? 'INACTIVE_WAITLIST' : (obj['FECHA DE INGRESO A LA LISTA'] ? 'WAITLIST_ACTIVE' : 'PRE_TRANSPLANT_EVALUATION'),
        dialysisStatus: !!obj['FECHA DE INICIO DE DIALISIS'],
        bloodType: obj['RH'] || 'O+',
        phone: obj['TELEFONO'] || 'N/A',
        activeFollowupStatus: !obj['FECHA DE INACTIVACION'],
        insurer: obj['ASEGURADOR'],
        regional: obj['REGIONAL'],
        profile: {
          weight: obj['PESO'],
          height: obj['TALLA']
        }
      }));

      const batch = writeBatch(db);
      importedPatients.forEach(p => {
        const pRef = doc(collection(db, "patients"));
        batch.set(pRef, {
          ...p,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      });
      
      await batch.commit();

      refreshPatients();
      alert(`${t('waitlist.import_success')}: ${importedPatients.length} pacientes sincronizados en servidor.`);
    } catch (error: any) {
      console.error('Import error:', error);
      if (error.message?.includes('401')) setNeedsAuth(true);
      alert(`${t('waitlist.import_error')}: ${error.message}`);
    } finally {
      setIsImporting(false);
    }
  };

  const getStatusColor = (status: string) => {
    if (!status) return "bg-gray-100 text-gray-800 border-gray-200";
    if (status.includes("POST_TRANSPLANT") || status === "Transplanted" || status === "Trasplantado") return "bg-green-100 text-green-800 border-green-200";
    if (status.includes("WAITLIST") || status === "Waitlist" || status === "Lista de Espera") return "bg-blue-100 text-blue-800 border-blue-200";
    if (status.includes("EVALUATION") || status === "Evaluation" || status === "Evaluación") return "bg-amber-100 text-amber-800 border-amber-200";
    if (status === "GRAFT_FAILURE" || status === "DECEASED" || status === "FALLA_INJERTO") return "bg-red-100 text-red-800 border-red-200";
    return "bg-gray-100 text-gray-800 border-gray-200";
  };

  const handleQuickRegister = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const formData = new FormData(e.target as HTMLFormElement);
      const primerNombre = formData.get("primerNombre") as string || "";
      const segundoNombre = formData.get("segundoNombre") as string || "";
      const primerApellido = formData.get("primerApellido") as string || "";
      const segundoApellido = formData.get("segundoApellido") as string || "";

      // Compose unified names for list views
      const firstName = `${primerNombre}${segundoNombre ? " " + segundoNombre : ""}`.trim();
      const lastName = `${primerApellido}${segundoApellido ? " " + segundoApellido : ""}`.trim();
      
      const dob = formData.get("dob") as string;
      const dialysis = formData.get("dialysis") as string || "Activo";
      const docNum = formData.get("patientId") as string;
      
      const phoneCelular = formData.get("phoneCelular") as string || "";
      const phoneFijo = formData.get("phoneFijo") as string || "";
      const address = formData.get("address") as string || "";
      const alternativeAddress = formData.get("alternativeAddress") as string || "";
      const email = formData.get("email") as string || "";
      
      const guardianName = formData.get("guardianName") as string || "";
      const guardianPhone = formData.get("guardianPhone") as string || "";
      const responsibleName = formData.get("responsibleName") as string || "";
      const responsiblePhone = formData.get("responsiblePhone") as string || "";
      const occupation = formData.get("occupation") as string || "";

      const phones = [phoneCelular, phoneFijo].filter(Boolean);
      const primaryPhone = phoneCelular || phoneFijo || "";

      const status = newPatientStatus === "Trasplantado" ? "POST_TRANSPLANT_EARLY" : (newPatientStatus === "Activo" ? "ACTIVE_WAITLIST" : "PRE_TRANSPLANT_EVALUATION");
      
      // Clinical Rule: Post-transplant = N/A. Evaluation/Waitlist = Activo or Nefroproteccion.
      let effectiveDialysis = dialysis;
      if (newPatientStatus === "Trasplantado") {
        effectiveDialysis = "No aplica";
      }

      const resp = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          phone: primaryPhone,
          phones,
          dob,
          id: docNum,
          patientId: docNum,
          status: newPatientStatus,
          transplantStatus: status,
          transplantDate: newPatientStatus === "Trasplantado" ? newPatientTransplantDate : null,
          dialysis: effectiveDialysis,
          dialysisStatus: effectiveDialysis === "Activo",
          age: calculatedAge,
          
          primerNombre,
          segundoNombre,
          primerApellido,
          segundoApellido,
          docType,
          birthCountry,
          sex,
          maritalStatus,
          bloodType,
          vitalStatus,
          phoneCelular,
          phoneFijo,
          address,
          alternativeAddress,
          residenceCountry,
          residenceState,
          residenceCity,
          assignedClinic,
          residenceZone,
          email,
          habeasDataConsent,

          affiliateType,
          ssgAffiliationType,
          educationLevel,
          ethnicGroup,
          populationGroup,
          disabilityType,
          occupation,
          eps,
          epsAffiliationDate,
          prepaidMedicine,
          careProgram,
          generalNotes: notesText,

          guardianName,
          guardianPhone: guardianPhone ? `${phonePrefixAcudiente} ${guardianPhone}` : "",
          guardianRelationship,

          responsibleName,
          responsiblePhone: responsiblePhone ? `${phonePrefixResponsable} ${responsiblePhone}` : "",
          responsibleRelationship
        })
      });

      if (!resp.ok) {
        if (resp.status === 409) {
          throw new Error("Ya existe un paciente registrado con ese documento.");
        }
        throw new Error("Failed to register patient");
      }      
      setSuccessMsg("Paciente creado y registrado con éxito con datos demográficos completos.");
      
      setTimeout(() => {
        setIsSubmitting(false);
        setQuickRegOpen(false);
        refreshPatients();
        // Reset states
        setNewPatientStatus("Evaluación");
        setDialysis("Activo");
        setNewPatientTransplantDate("");
        setNotesText("");
        setPrimerNombre("");
        setSegundoNombre("");
        setPrimerApellido("");
        setSegundoApellido("");
        setPatientId("");
        setPhoneCelular("");
        setPhoneFijo("");
        setAddress("");
        setAlternativeAddress("");
        setEmail("");
        setOccupation("");
        setGuardianName("");
        setGuardianPhone("");
        setResponsibleName("");
        setResponsiblePhone("");
        setTimeout(() => setSuccessMsg(""), 4000);
      }, 500);
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Error al registrar el paciente.");
      setIsSubmitting(false);
    }
  };

  const handleBulkUpload = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      // Simulate bulk update for demonstration or just alert
      alert("Simulación de carga masiva finalizada. Use la importación de Sheets o CSV para datos reales.");
      setBulkUploadOpen(false);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {successMsg && (
        <div className="bg-green-100 border border-green-200 text-green-800 px-4 py-3 rounded-md flex justify-between items-center text-sm font-medium">
          <div className="flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-check-circle-2 text-green-600"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>
            {successMsg}
          </div>
        </div>
      )}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t('patients.title')}</h2>
          <p className="text-muted-foreground">{t('patients.desc')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button 
             variant="outline" 
             className="flex items-center gap-2 text-xs"
             onClick={() => setCsvOpen(true)}
          >
             <FileSpreadsheet className="h-4 w-4" />
             {t('evaluation.import_csv')}
          </Button>
          <Button
            variant="outline"
            className="flex items-center gap-2 text-xs"
            onClick={() => {
              const headers = ["ID", "Documento", "Nombre", "Estado", "Tipo Diálisis", "Última Consulta", "Próxima Cita", "Tipo Sangre", "Teléfono"];
              const rows = patients.map(p => [
                p.id,
                p.patientId,
                `"${p.lastName}, ${p.firstName}"`,
                p.transplantStatus,
                p.dialysis,
                p.lastConsultDate,
                p.nextConsultDate,
                p.bloodType,
                p.phone
              ]);
              const csvContent = [headers, ...rows].map(row => row.join(",")).join("\n");
              const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.setAttribute("href", url);
              link.setAttribute("download", `pacientes_${new Date().toISOString().split('T')[0]}.csv`);
              link.click();
            }}
          >
            <FileDown className="h-4 w-4" />
            CSV
          </Button>
          <Button 
            variant={needsAuth ? "default" : "outline"} 
            className="flex items-center gap-2 text-xs"
            onClick={handleSheetsImport}
            disabled={isImporting}
          >
            {isImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
            {needsAuth ? t('waitlist.sign_in_required') : t('waitlist.import_sheets')}
          </Button>
          <Dialog open={bulkUploadOpen} onOpenChange={setBulkUploadOpen}>
            <DialogTrigger
              render={
                <Button variant="outline" className="flex items-center gap-2 text-xs">
                  <Upload className="h-4 w-4" />
                  {t('patients.bulk_import')}
                </Button>
              }
            />
            <DialogContent className="sm:max-w-[425px]">
              <form onSubmit={handleBulkUpload}>
                <DialogHeader>
                  <DialogTitle>{t('patients.bulk_title')}</DialogTitle>
                  <DialogDescription>
                    {t('patients.bulk_desc')}
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-muted-foreground/25 rounded-lg p-10 bg-muted/50">
                    <FileSpreadsheet className="h-10 w-10 text-muted-foreground mb-4" />
                    <p className="text-sm font-medium text-center">{t('patients.drag_drop')}</p>
                    <p className="text-xs text-muted-foreground text-center mt-1">{t('patients.click_browse')}</p>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t('common.uploading')}</> : t('appointments.upload_process')}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={quickRegOpen} onOpenChange={setQuickRegOpen}>
            <DialogTrigger
              render={
                <Button className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  {t('patients.quick_register')}
                </Button>
              }
            />
            <DialogContent className="lg:max-w-[1000px] md:max-w-[900px] sm:max-w-[850px] max-h-[94vh] flex flex-col overflow-hidden shadow-2xl duration-200">
              <form onSubmit={handleQuickRegister} className="flex flex-col flex-1 overflow-hidden">
                <DialogHeader className="p-6 pb-2 border-b">
                  <DialogTitle className="text-xl font-bold uppercase tracking-wide text-slate-800">Crear Paciente</DialogTitle>
                  <DialogDescription>
                    Ingrese todos los datos demográficos, de contacto y afiliación del paciente. Los campos marcados con <span className="text-red-500 font-bold">*</span> son requeridos.
                  </DialogDescription>
                </DialogHeader>
                
                <div className="flex-1 overflow-y-auto p-6 space-y-8 bg-slate-50/10">
                  {/* Transplant Phase / Module Selection */}
                  <div className="space-y-3 bg-indigo-50/40 p-4 rounded-lg border border-indigo-100">
                    <Label className="text-indigo-950 font-bold flex items-center gap-1.5 text-xs uppercase tracking-wider">
                      <Sparkles className="h-3.5 w-3.5 text-indigo-500 animate-pulse" />
                      Estado o Cohorte Clínico Inicial <span className="text-red-500">*</span>
                    </Label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <label className={`flex items-start gap-3 p-3 bg-white border rounded-lg cursor-pointer transition-all duration-200 hover:border-indigo-400 ${newPatientStatus === "Evaluación" ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm" : "border-slate-200"}`}>
                        <div className="relative flex items-center justify-center mt-1">
                          <input 
                            type="radio" 
                            name="newPatientStatus" 
                            value="Evaluación" 
                            checked={newPatientStatus === "Evaluación"}
                            onChange={() => setNewPatientStatus("Evaluación")}
                            className="sr-only"
                          />
                          <div className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center transition-colors ${newPatientStatus === "Evaluación" ? "border-indigo-600 bg-white" : "border-slate-300"}`}>
                            {newPatientStatus === "Evaluación" && <div className="h-2 w-2 rounded-full bg-indigo-600 animate-scale-in" />}
                          </div>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-semibold text-xs text-slate-800">Evaluación</span>
                          <span className="text-[10px] text-muted-foreground mt-0.5">Estudio Pretrasplante / Candidato</span>
                        </div>
                      </label>

                      <label className={`flex items-start gap-3 p-3 bg-white border rounded-lg cursor-pointer transition-all duration-200 hover:border-indigo-400 ${newPatientStatus === "Activo" ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm" : "border-slate-200"}`}>
                        <div className="relative flex items-center justify-center mt-1">
                          <input 
                            type="radio" 
                            name="newPatientStatus" 
                            value="Activo" 
                            checked={newPatientStatus === "Activo"}
                            onChange={() => setNewPatientStatus("Activo")}
                            className="sr-only"
                          />
                          <div className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center transition-colors ${newPatientStatus === "Activo" ? "border-indigo-600 bg-white" : "border-slate-300"}`}>
                            {newPatientStatus === "Activo" && <div className="h-2 w-2 rounded-full bg-indigo-600 animate-scale-in" />}
                          </div>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-semibold text-xs text-slate-800">Activo</span>
                          <span className="text-[10px] text-muted-foreground mt-0.5">Lista de Espera Nacional</span>
                        </div>
                      </label>

                      <label className={`flex items-start gap-3 p-3 bg-white border rounded-lg cursor-pointer transition-all duration-200 hover:border-indigo-400 ${newPatientStatus === "Trasplantado" ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm" : "border-slate-200"}`}>
                        <div className="relative flex items-center justify-center mt-1">
                          <input 
                            type="radio" 
                            name="newPatientStatus" 
                            value="Trasplantado" 
                            checked={newPatientStatus === "Trasplantado"}
                            onChange={() => setNewPatientStatus("Trasplantado")}
                            className="sr-only"
                          />
                          <div className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center transition-colors ${newPatientStatus === "Trasplantado" ? "border-indigo-600 bg-white" : "border-slate-300"}`}>
                            {newPatientStatus === "Trasplantado" && <div className="h-2 w-2 rounded-full bg-indigo-600 animate-scale-in" />}
                          </div>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-semibold text-xs text-slate-800">Trasplantado</span>
                          <span className="text-[10px] text-muted-foreground mt-0.5">Seguimiento Post-Trasplante</span>
                        </div>
                      </label>
                    </div>
                    {newPatientStatus === "Trasplantado" && (
                      <div className="space-y-1.5 bg-emerald-50/20 p-3 rounded border border-emerald-100 mt-2 animate-in fade-in duration-200">
                        <Label className="text-emerald-950 font-bold text-xs uppercase tracking-wider">Fecha de Trasplante <span className="text-red-500">*</span></Label>
                        <Input 
                          type="date" 
                          className="bg-white h-10 border-emerald-200" 
                          value={newPatientTransplantDate} 
                          onChange={e => setNewPatientTransplantDate(e.target.value)} 
                          required={newPatientStatus === "Trasplantado"}
                        />
                      </div>
                    )}
                  </div>

                  {/* SECTION 1: INFORMACIÓN PERSONAL */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b pb-1">Información personal</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="primerNombre" className="text-xs font-semibold text-slate-700">Primer nombre <span className="text-red-500">*</span></Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'primerNombre' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('primerNombre', setPrimerNombre)}
                            title="Dictar primer nombre"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="primerNombre" 
                          id="primerNombre" 
                          value={primerNombre}
                          onChange={e => setPrimerNombre(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Primer nombre" 
                          required 
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="segundoNombre" className="text-xs font-semibold text-slate-700">Segundo nombre (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'segundoNombre' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('segundoNombre', setSegundoNombre)}
                            title="Dictar segundo nombre"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="segundoNombre" 
                          id="segundoNombre" 
                          value={segundoNombre}
                          onChange={e => setSegundoNombre(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Segundo nombre" 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="primerApellido" className="text-xs font-semibold text-slate-700">Primer apellido <span className="text-red-500">*</span></Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'primerApellido' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('primerApellido', setPrimerApellido)}
                            title="Dictar primer apellido"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="primerApellido" 
                          id="primerApellido" 
                          value={primerApellido}
                          onChange={e => setPrimerApellido(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Primer apellido" 
                          required 
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="segundoApellido" className="text-xs font-semibold text-slate-700">Segundo apellido (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'segundoApellido' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('segundoApellido', setSegundoApellido)}
                            title="Dictar segundo apellido"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="segundoApellido" 
                          id="segundoApellido" 
                          value={segundoApellido}
                          onChange={e => setSegundoApellido(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Segundo apellido" 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Tipo de doc <span className="text-red-500">*</span></Label>
                        <Select value={docType} onValueChange={setDocType}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="CC">Cédula de Ciudadanía (CC)</SelectItem>
                            <SelectItem value="TI">Tarjeta de Identidad (TI)</SelectItem>
                            <SelectItem value="CE">Cédula de Extranjería (CE)</SelectItem>
                            <SelectItem value="PA">Pasaporte (PA)</SelectItem>
                            <SelectItem value="RC">Registro Civil (RC)</SelectItem>
                            <SelectItem value="PEP">Permiso Especial (PEP)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="patientId" className="text-xs font-semibold text-slate-700">Número de identificación <span className="text-red-500">*</span></Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'patientId' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('patientId', setPatientId)}
                            title="Dictar número de identificación"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="patientId" 
                          id="patientId" 
                          value={patientId}
                          onChange={e => setPatientId(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Número de identificación" 
                          required 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="dob" className="text-xs font-semibold text-slate-700">Fecha de nacimiento <span className="text-red-500">*</span></Label>
                        <Input 
                          name="dob" 
                          id="dob" 
                          type="date" 
                          className="h-10 bg-white" 
                          required 
                          onChange={(e) => {
                            const age = calculateAgeFromDob(e.target.value);
                            setCalculatedAge(age);
                          }}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Género <span className="text-red-500">*</span></Label>
                        <Select value={sex} onValueChange={setSex}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="M">Masculino</SelectItem>
                            <SelectItem value="F">Femenino</SelectItem>
                            <SelectItem value="Otro">Otro / Intersexual</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">País de nacimiento <span className="text-red-500">*</span></Label>
                        <Select value={birthCountry} onValueChange={setBirthCountry}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Colombia">Colombia</SelectItem>
                            <SelectItem value="Venezuela">Venezuela</SelectItem>
                            <SelectItem value="Ecuador">Ecuador</SelectItem>
                            <SelectItem value="España">España</SelectItem>
                            <SelectItem value="Estados Unidos">Estados Unidos</SelectItem>
                            <SelectItem value="Otro">Otro país</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Estado civil (Opcional)</Label>
                        <Select value={maritalStatus} onValueChange={setMaritalStatus}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Soltero">Soltero/a</SelectItem>
                            <SelectItem value="Casado">Casado/a</SelectItem>
                            <SelectItem value="Divorciado">Divorciado/a</SelectItem>
                            <SelectItem value="Viudo">Viudo/a</SelectItem>
                            <SelectItem value="UnionLibre">Unión Libre</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Tipo de sangre (Opcional)</Label>
                        <Select value={bloodType} onValueChange={setBloodType}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="O+">O Positivo (O+)</SelectItem>
                            <SelectItem value="O-">O Negativo (O-)</SelectItem>
                            <SelectItem value="A+">A Positivo (A+)</SelectItem>
                            <SelectItem value="A-">A Negativo (A-)</SelectItem>
                            <SelectItem value="B+">B Positivo (B+)</SelectItem>
                            <SelectItem value="B-">B Negativo (B-)</SelectItem>
                            <SelectItem value="AB+">AB Positivo (AB+)</SelectItem>
                            <SelectItem value="AB-">AB Negativo (AB-)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>


                  </div>

                  {/* SECTION 2: INFORMACIÓN DE CONTACTO */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b pb-1">Información de contacto</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="phoneCelular" className="text-xs font-semibold text-slate-700">Número de celular (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'phoneCelular' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('phoneCelular', setPhoneCelular)}
                            title="Dictar celular"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <div className="flex gap-1.5">
                          <Select value={phonePrefixCelular} onValueChange={setPhonePrefixCelular}>
                            <SelectTrigger className="w-[110px] h-10 bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="+57">🇨🇴 (+57)</SelectItem>
                              <SelectItem value="+58">🇻🇪 (+58)</SelectItem>
                              <SelectItem value="+1">🇺🇸 (+1)</SelectItem>
                              <SelectItem value="+34">🇪🇸 (+34)</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input 
                            name="phoneCelular" 
                            id="phoneCelular" 
                            value={phoneCelular}
                            onChange={e => setPhoneCelular(e.target.value)}
                            className="h-10 bg-white flex-1" 
                            placeholder="Número de celular" 
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="phoneFijo" className="text-xs font-semibold text-slate-700">Número de teléfono fijo (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'phoneFijo' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('phoneFijo', setPhoneFijo)}
                            title="Dictar teléfono fijo"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <div className="flex gap-1.5">
                          <Select value={phonePrefixFijo} onValueChange={setPhonePrefixFijo}>
                            <SelectTrigger className="w-[110px] h-10 bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="+57">🇨🇴 (+57)</SelectItem>
                              <SelectItem value="+1">🇺🇸 (+1)</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input 
                            name="phoneFijo" 
                            id="phoneFijo" 
                            value={phoneFijo}
                            onChange={e => setPhoneFijo(e.target.value)}
                            className="h-10 bg-white flex-1" 
                            placeholder="Número de teléfono fijo" 
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="address" className="text-xs font-semibold text-slate-700">Dirección de residencia (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'address' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('address', setAddress)}
                            title="Dictar dirección"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="address" 
                          id="address" 
                          value={address}
                          onChange={e => setAddress(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Dirección principal" 
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="alternativeAddress" className="text-xs font-semibold text-slate-700">Dirección secundaria de residencia (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'alternativeAddress' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('alternativeAddress', setAlternativeAddress)}
                            title="Dictar dirección alterna"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="alternativeAddress" 
                          id="alternativeAddress" 
                          value={alternativeAddress}
                          onChange={e => setAlternativeAddress(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Dirección alterna" 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">País de residencia <span className="text-red-500">*</span></Label>
                        <Select value={residenceCountry} onValueChange={setResidenceCountry}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Colombia">Colombia</SelectItem>
                            <SelectItem value="Venezuela">Venezuela</SelectItem>
                            <SelectItem value="Ecuador">Ecuador</SelectItem>
                            <SelectItem value="Otro">Otro país</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="residenceState" className="text-xs font-semibold text-slate-700">Departamento de residencia <span className="text-red-500">*</span></Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'residenceState' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('residenceState', setResidenceState)}
                            title="Dictar departamento"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="residenceState" 
                          id="residenceState" 
                          value={residenceState} 
                          onChange={e => setResidenceState(e.target.value)}
                          className="h-10 bg-white" 
                          required 
                          placeholder="Ej: Antioquia" 
                        />
                        <div className="flex flex-wrap gap-1 mt-1">
                          {["Antioquia", "Cundinamarca", "Valle del Cauca", "Atlántico", "Santander"].map((dept) => (
                            <Badge
                              key={dept}
                              variant="outline"
                              className="text-[9.5px] bg-slate-50 border-slate-200 text-slate-600 cursor-pointer hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200 transition-all font-medium py-0.5 px-1.5"
                              onClick={() => setResidenceState(dept)}
                            >
                              {dept}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="residenceCity" className="text-xs font-semibold text-slate-700">Ciudad de residencia <span className="text-red-500">*</span></Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'residenceCity' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('residenceCity', setResidenceCity)}
                            title="Dictar ciudad"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="residenceCity" 
                          id="residenceCity" 
                          value={residenceCity} 
                          onChange={e => setResidenceCity(e.target.value)}
                          className="h-10 bg-white" 
                          required 
                          placeholder="Ej: Medellín" 
                        />
                        <div className="flex flex-wrap gap-1 mt-1">
                          {["Medellín", "Bogotá", "Cali", "Barranquilla", "Bucaramanga"].map((city) => (
                            <Badge
                              key={city}
                              variant="outline"
                              className="text-[9.5px] bg-slate-50 border-slate-200 text-slate-600 cursor-pointer hover:bg-slate-50 hover:text-indigo-600 hover:border-indigo-200 transition-all font-medium py-0.5 px-1.5"
                              onClick={() => setResidenceCity(city)}
                            >
                              {city}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Zona de residencia <span className="text-red-500">*</span></Label>
                        <Select value={residenceZone} onValueChange={setResidenceZone}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue placeholder="Seleccione zona..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Urbana">Urbana</SelectItem>
                            <SelectItem value="Rural">Rural</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="email" className="text-xs font-semibold text-slate-700">Correo electrónico (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'email' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('email', setEmail)}
                            title="Dictar correo electrónico"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          type="email" 
                          name="email" 
                          id="email" 
                          value={email}
                          onChange={e => setEmail(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="hello@example.com" 
                        />
                      </div>
                    </div>

                    <div className="flex items-start gap-2 pt-2">
                      <input 
                        type="checkbox" 
                        id="habeasDataConsent" 
                        name="habeasDataConsent" 
                        checked={habeasDataConsent} 
                        onChange={(e) => setHabeasDataConsent(e.target.checked)}
                        className="mt-1 h-4 w-4 rounded border-slate-350 text-indigo-600 focus:ring-indigo-500"
                      />
                      <label htmlFor="habeasDataConsent" className="text-xs leading-relaxed text-slate-600 font-medium cursor-pointer">
                        El paciente autoriza recibir comunicaciones y tratamiento de datos personales conforme a la política vigente (<span className="font-bold underline text-indigo-700">Habeas Data - Ley 1581</span>).
                      </label>
                    </div>
                  </div>

                  {/* SECTION 3: SEGURIDAD SOCIAL Y AFILIACIÓN */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b pb-1">Seguridad social y afiliación</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Tipo de afiliado <span className="text-red-500">*</span></Label>
                        <Select value={affiliateType} onValueChange={setAffiliateType}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Cotizante">Cotizante</SelectItem>
                            <SelectItem value="Beneficiario">Beneficiario</SelectItem>
                            <SelectItem value="Adicional">Adicional</SelectItem>
                            <SelectItem value="Cabeza de Familia">Cabeza de Familia</SelectItem>
                            <SelectItem value="No aplica">No aplica</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Tipo de afiliación SSG <span className="text-red-500">*</span></Label>
                        <Select value={ssgAffiliationType} onValueChange={setSsgAffiliationType}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Régimen Contributivo">Régimen Contributivo</SelectItem>
                            <SelectItem value="Régimen Subsidiado">Régimen Subsidiado</SelectItem>
                            <SelectItem value="Régimen Especial">Régimen Especial</SelectItem>
                            <SelectItem value="Régimen de Excepción">Régimen de Excepción</SelectItem>
                            <SelectItem value="Particular">Particular / Prepago</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Nivel de educación (Opcional)</Label>
                        <Select value={educationLevel} onValueChange={setEducationLevel}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Ninguno">Ninguno</SelectItem>
                            <SelectItem value="Primaria">Primaria completa/incompleta</SelectItem>
                            <SelectItem value="Secundaria">Secundaria / Bachillerato</SelectItem>
                            <SelectItem value="Técnico/Tecnólogo">Educación Técnica / Tecnológica</SelectItem>
                            <SelectItem value="Universitario">Universitario</SelectItem>
                            <SelectItem value="Posgrado">Posgrado / Maestría / Doctorado</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Grupo étnico <span className="text-red-500">*</span></Label>
                        <Select value={ethnicGroup} onValueChange={setEthnicGroup}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Sin pertenencia étnica">Sin pertenencia étnica</SelectItem>
                            <SelectItem value="Indígena">Indígena</SelectItem>
                            <SelectItem value="Afrocolombiano">Afrocolombiano / Mulato / Afrodescendiente</SelectItem>
                            <SelectItem value="Raizal de San Andrés">Raizal del Archipiélago</SelectItem>
                            <SelectItem value="Palenquero">Palenquero de San Basilio</SelectItem>
                            <SelectItem value="Rom / Gitano">Rom / Gitano</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Grupo poblacional <span className="text-red-500">*</span></Label>
                        <Select value={populationGroup} onValueChange={setPopulationGroup}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="General">Población General / Ninguno</SelectItem>
                            <SelectItem value="Víctima del Conflicto">Víctima del Conflicto Armado</SelectItem>
                            <SelectItem value="Desplazado">Desplazado forzoso</SelectItem>
                            <SelectItem value="Adulto Mayor">Adulto Mayor</SelectItem>
                            <SelectItem value="Población Infantil - ICBF">Población Infantil a cargo del ICBF</SelectItem>
                            <SelectItem value="Madre Cabeza de Hogar">Madre Cabeza de Hogar</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Tipo de discapacidad <span className="text-red-500">*</span></Label>
                        <Select value={disabilityType} onValueChange={setDisabilityType}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Sin discapacidad">Sin discapacidad</SelectItem>
                            <SelectItem value="Física">Discapacidad Física Motor</SelectItem>
                            <SelectItem value="Visual">Discapacidad Visual</SelectItem>
                            <SelectItem value="Auditiva">Discapacidad Auditiva</SelectItem>
                            <SelectItem value="Mental / Cognitiva">Discapacidad Mental / Cognitiva</SelectItem>
                            <SelectItem value="Múltiple">Discapacidad Múltiple</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="occupation" className="text-xs font-semibold text-slate-700">Ocupación (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'occupation' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('occupation', setOccupation)}
                            title="Dictar ocupación"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="occupation" 
                          id="occupation" 
                          value={occupation}
                          onChange={e => setOccupation(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Ej: Empleado, Pensionado, Independiente" 
                        />
                        <div className="flex flex-wrap gap-1 mt-1">
                          {["Pensionado/a", "Independiente", "Empleado/a", "Hogar", "Estudiante", "Sin ocupación"].map((occ) => (
                            <Badge
                              key={occ}
                              variant="outline"
                              className="text-[9.5px] bg-slate-50 border-slate-200 text-slate-600 cursor-pointer hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200 transition-all font-medium py-0.5 px-1.5"
                              onClick={() => setOccupation(occ)}
                            >
                              {occ}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Entidad Administradora de Salud (EPS) <span className="text-red-500">*</span></Label>
                        <Select value={eps} onValueChange={setEps}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="EPS Sura">EPS Sura</SelectItem>
                            <SelectItem value="Nueva EPS">Nueva EPS</SelectItem>
                            <SelectItem value="Sanitas">EPS Sanitas</SelectItem>
                            <SelectItem value="Compensar">Compensar EPS</SelectItem>
                            <SelectItem value="Salud Total">Salud Total EPS</SelectItem>
                            <SelectItem value="Coosalud">Coosalud EPS</SelectItem>
                            <SelectItem value="Savia Salud">Savia Salud EPS</SelectItem>
                            <SelectItem value="Aliansalud">Aliansalud EPS</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="epsAffiliationDate" className="text-xs font-semibold text-slate-700">Fecha afiliación a EPS <span className="text-red-500">*</span></Label>
                        <Input 
                          type="date" 
                          name="epsAffiliationDate" 
                          id="epsAffiliationDate" 
                          className="h-10 bg-white" 
                          value={epsAffiliationDate} 
                          onChange={(e) => setEpsAffiliationDate(e.target.value)}
                          required 
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Medicina Prepagada (Opcional)</Label>
                        <Select value={prepaidMedicine} onValueChange={setPrepaidMedicine}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Ninguno">Ninguno / No aplica</SelectItem>
                            <SelectItem value="Sura MP">Sura Medicina Prepagada</SelectItem>
                            <SelectItem value="Coomeva MP">Coomeva Medicina Prepagada</SelectItem>
                            <SelectItem value="Colmédica">Colmédica MP</SelectItem>
                            <SelectItem value="Medisanitas">Medisanitas</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">Programa de atención (Opcional)</Label>
                        <Select value={careProgram} onValueChange={setCareProgram}>
                          <SelectTrigger className="h-10 bg-white">
                            <SelectValue placeholder="Seleccione..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Ninguno">Ninguno</SelectItem>
                            <SelectItem value="Nefroprotección">Programa Nefroprotección</SelectItem>
                            <SelectItem value="Estudio Pretrasplante">Programa Pre-Trasplante</SelectItem>
                            <SelectItem value="Post-Trasplante">Programa Control Post-Trasplante</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2">
                      <Label htmlFor="generalNotes" className="text-xs font-semibold text-slate-700">Notas generales (Opcional)</Label>
                      <textarea 
                        id="generalNotes" 
                        name="generalNotes"
                        className="w-full min-h-[120px] max-h-[220px] p-3 rounded-md border border-input bg-white text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" 
                        placeholder="Escribe las notas generales, observaciones iniciales o indicaciones del paciente..." 
                        value={notesText}
                        onChange={(e) => setNotesText(e.target.value)}
                        maxLength={3000}
                      />
                      <div className="text-[10px] text-right text-slate-400">
                        {notesText.length} / 3000 caracteres
                      </div>
                      
                      {/* Interaction Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-slate-100 rounded-md border border-slate-200 mt-1">
                        <div className="flex gap-1.5">
                          <Button 
                            type="button" 
                            variant="outline" 
                            size="xs" 
                            className="text-[11px] h-7 bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                            onClick={() => {
                              const templates = [
                                "Ingreso a evaluación pretrasplante renal. Hemodinámicamente estable, etiología de ERC secundaria a nefropatía diabética tipo 2.",
                                "Paciente activo en lista de espera nacional. Protocolo de vacunas de hepatitis B y neumococo al día.",
                                "Trasplantado renal reciente. Control de niveles de tacrolimus sérico estables. Injerto funcionante.",
                                "Revisión mensual de nefroprotección. Diuresis conservada, filtrado glomerular estable."
                              ];
                              const choice = templates[Math.floor(Math.random() * templates.length)];
                              setNotesText(p => p ? p + "\n" + choice : choice);
                            }}
                          >
                            <FileText className="h-3 w-3 mr-1 text-indigo-500" />
                            Textos predeterminados
                          </Button>
                          <Button 
                            type="button" 
                            variant="outline" 
                            size="xs" 
                            className="text-[11px] h-7 bg-white text-red-650 border-slate-200 hover:bg-red-50"
                            onClick={() => setNotesText("")}
                          >
                            Borrar
                          </Button>
                        </div>

                        <Button 
                          type="button" 
                          variant={isListening ? "destructive" : "outline"} 
                          size="xs" 
                          className={`text-[11px] h-7 font-semibold ${isListening ? "animate-pulse" : "bg-white text-slate-700 border-slate-200"}`}
                          onClick={startDictation}
                        >
                          {isListening ? (
                            <>
                              <Mic className="h-3.5 w-3.5 mr-1 text-white animate-spin" />
                              Escuchando... deténgase
                            </>
                          ) : (
                            <>
                              <Mic className="h-3.5 w-3.5 mr-1 text-teal-600" />
                              Iniciar dictado
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* SECTION 4: ACUDIENTE */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b pb-1">Acudiente</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="guardianName" className="text-xs font-semibold text-slate-700">Nombre del acudiente (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'guardianName' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('guardianName', setGuardianName)}
                            title="Dictar nombre del acudiente"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="guardianName" 
                          id="guardianName" 
                          value={guardianName}
                          onChange={e => setGuardianName(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Nombre completo" 
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="guardianPhone" className="text-xs font-semibold text-slate-700">Número del acudiente (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'guardianPhone' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('guardianPhone', setGuardianPhone)}
                            title="Dictar teléfono del acudiente"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <div className="flex gap-1.5">
                          <Select value={phonePrefixAcudiente} onValueChange={setPhonePrefixAcudiente}>
                            <SelectTrigger className="w-[100px] h-10 bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="+57">🇨🇴 (+57)</SelectItem>
                              <SelectItem value="+58">🇻🇪 (+58)</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input 
                            name="guardianPhone" 
                            id="guardianPhone" 
                            value={guardianPhone}
                            onChange={e => setGuardianPhone(e.target.value)}
                            className="h-10 bg-white flex-1" 
                            placeholder="Celular" 
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-slate-700">Parentesco del acudiente (Opcional)</Label>
                      <Select value={guardianRelationship} onValueChange={setGuardianRelationship}>
                        <SelectTrigger className="h-10 bg-white">
                          <SelectValue placeholder="Seleccione parentesco..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Padre/Madre">Padre / Madre</SelectItem>
                          <SelectItem value="Hijo/a">Hijo / Hija</SelectItem>
                          <SelectItem value="Cónyuge">Cónyuge / Pareja</SelectItem>
                          <SelectItem value="Hermano/a">Hermano / Hermana</SelectItem>
                          <SelectItem value="Tío/a">Tío / Tía</SelectItem>
                          <SelectItem value="Otro">Otro familiar / Tutor legal</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* SECTION 5: RESPONSABLE */}
                  <div className="space-y-4 pt-1">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b pb-1">Responsable</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="responsibleName" className="text-xs font-semibold text-slate-700">Nombre del responsable (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'responsibleName' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('responsibleName', setResponsibleName)}
                            title="Dictar nombre del responsable"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input 
                          name="responsibleName" 
                          id="responsibleName" 
                          value={responsibleName}
                          onChange={e => setResponsibleName(e.target.value)}
                          className="h-10 bg-white" 
                          placeholder="Nombre completo" 
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="responsiblePhone" className="text-xs font-semibold text-slate-700">Número del responsable (Opcional)</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={`h-6 w-6 rounded-full transition-all ${activeSpeechField === 'responsiblePhone' ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'}`}
                            onClick={() => dictateField('responsiblePhone', setResponsiblePhone)}
                            title="Dictar teléfono del responsable"
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <div className="flex gap-1.5">
                          <Select value={phonePrefixResponsable} onValueChange={setPhonePrefixResponsable}>
                            <SelectTrigger className="w-[100px] h-10 bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="+57">🇨🇴 (+57)</SelectItem>
                              <SelectItem value="+58">🇻🇪 (+58)</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input 
                            name="responsiblePhone" 
                            id="responsiblePhone" 
                            value={responsiblePhone}
                            onChange={e => setResponsiblePhone(e.target.value)}
                            className="h-10 bg-white flex-1" 
                            placeholder="Celular" 
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-slate-700">Parentesco del responsable (Opcional)</Label>
                      <Select value={responsibleRelationship} onValueChange={setResponsibleRelationship}>
                        <SelectTrigger className="h-10 bg-white">
                          <SelectValue placeholder="Seleccione parentesco..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Mismo paciente">Mismo paciente / Autocuidado</SelectItem>
                          <SelectItem value="Padre/Madre">Padre / Madre</SelectItem>
                          <SelectItem value="Hijo/a">Hijo / Hija</SelectItem>
                          <SelectItem value="Cónyuge">Cónyuge / Pareja</SelectItem>
                          <SelectItem value="Hermano/a">Hermano / Hermana</SelectItem>
                          <SelectItem value="Otro">Otro</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Dialysis Clinical Rule selector (kept for compatibility) */}
                  <div className="space-y-2 bg-slate-100 p-4 rounded-lg border border-slate-200 mt-4">
                    <Label className="text-xs font-bold uppercase tracking-wider">Tratamiento de Reemplazo Renal (Diálisis)</Label>
                    <Select name="dialysis" value={dialysis} onValueChange={setDialysis} disabled={newPatientStatus === "Trasplantado"}>
                      <SelectTrigger className="bg-white h-10 border-slate-300">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {newPatientStatus === "Trasplantado" ? (
                          <SelectItem value="No aplica">No aplica (Post-Trasplante)</SelectItem>
                        ) : (
                          <>
                            <SelectItem value="Activo">En Terapia de Diálisis Activa</SelectItem>
                            <SelectItem value="Nefroprotección">Nefroprotección (Tratamiento Conservador)</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <DialogFooter className="p-6 border-t bg-muted/20">
                  <Button type="button" variant="outline" onClick={() => setQuickRegOpen(false)}>Cancelar</Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...</> : "Guardar Registro Completo"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div className="flex flex-wrap items-center gap-4 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder={t('patients.search_placeholder') || "Buscar por documento o nombre..."}
                  className="pl-8"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <Tabs value={cohort} onValueChange={setCohort} className="flex-1 w-full lg:min-w-[500px]">
                <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 h-auto p-1 gap-1">
                  <TabsTrigger value="all" className="text-xs text-balance h-auto py-1.5">{t('patients.all_patients')}</TabsTrigger>
                  <TabsTrigger value="eval" className="text-xs text-balance h-auto py-1.5">{t('waitlist.evaluation')}</TabsTrigger>
                  <TabsTrigger value="active-waitlist" className="text-xs text-balance h-auto py-1.5">{t('appointments.active_waitlist_filter')}</TabsTrigger>
                  <TabsTrigger value="post-transplant" className="text-xs text-balance h-auto py-1.5">{t('patients.status_values.POST_TRANSPLANT')}</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <Button variant="outline" className="flex items-center gap-2 whitespace-nowrap">
              <Filter className="h-4 w-4" />
              {t('common.filters')}
            </Button>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="w-[12%] text-xs font-semibold text-muted-foreground tracking-wide">{t('patients.document')}</TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground tracking-wide">{t('patients.name')}</TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground tracking-wide">{t('patients.status')}</TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground tracking-wide">{t('patients.dialysis')}</TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground tracking-wide">{t('patients.last_consult_date')}</TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground tracking-wide">{t('patients.next_consult_date')}</TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground tracking-wide">{t('patients.blood_type')}</TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground tracking-wide">{t('patients.contact')}</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-muted-foreground tracking-wide">{t('common.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
        {patients.map((patient) => (
                  <TableRow key={patient.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground max-w-[120px] truncate" title={patient.patientId || patient.id}>
                      {patient.patientId || patient.id}
                    </TableCell>
                    <TableCell className="font-medium text-sm">
                      <Link to={`/patients/${patient.id}`} className="hover:underline text-primary">
                        {patient.lastName}, {patient.firstName}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={getStatusColor(patient.transplantStatus)}>
                        {t(`patients.status_values.${patient.transplantStatus}`, patient.transplantStatus)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {patient.dialysis === "Activo" ? (
                        <Badge variant="secondary" className="bg-amber-100 text-amber-800 border-amber-200">{t('appointments.dialysis_active')}</Badge>
                      ) : patient.dialysis === "Nefroprotección" ? (
                        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">{t('appointments.dialysis_nephroprotection')}</Badge>
                      ) : (
                        <span className="text-muted-foreground text-sm">
                          {patient.dialysis === "No aplica" ? t('appointments.dialysis_na') : (patient.dialysis || t('common.none'))}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {patient.lastConsultDate || "—"}
                      {patient.lastConsultTime && <span className="block text-[10px] opacity-70">{patient.lastConsultTime}</span>}
                      {patient.lastConsultDoctor && <span className="block text-[10px] font-semibold text-slate-700 bg-slate-100 rounded px-1 py-0.5 mt-0.5 w-max">Con: {patient.lastConsultDoctor}</span>}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-indigo-700 whitespace-nowrap">
                      {patient.nextConsultDate || "—"}
                      {patient.nextConsultTime && <span className="block text-[10px] opacity-70">{patient.nextConsultTime}</span>}
                      {patient.nextConsultDoctor && <span className="block text-[10px] font-semibold text-indigo-800 bg-indigo-50 rounded px-1 py-0.5 mt-0.5 w-max">Con: {patient.nextConsultDoctor}</span>}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono bg-muted px-2 py-1 rounded text-xs">
                        {patient.bloodType}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      <div className="flex flex-col gap-1">
                        <span className="truncate max-w-[120px]">{patient.phone}</span>
                        {(patient.phones && patient.phones.length > 1) && (
                          <span className="text-[10px] text-primary">+{patient.phones.length - 1} más</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" nativeButton={false} render={<Link to={`/patients/${patient.id}`} />}>
                        {t('patients.profile')}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {globalLoading && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      {t('common.loading')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      
      <CSVImporter 
        open={csvOpen} 
        onOpenChange={setCsvOpen} 
        onImport={(data) => {
          // Mapping from CSV format to Patient interface
          const mappedPatients: Patient[] = data.map(d => ({
            id: d.id || `CSV-${Math.floor(Math.random() * 10000)}`,
            patientId: d.patientId || d.id || `PTID-${Math.floor(Math.random() * 89999) + 10000}`,
            patientName: d.patientName || 'Imported Patient',
            mrn: d.patientId || d.id || `MRN-${Math.floor(Math.random() * 10000)}`,
            firstName: d.firstName || d.patientName?.split(', ')[1] || d.patientName?.split(' ')[0] || 'Unknown',
            lastName: d.lastName || d.patientName?.split(', ')[0] || d.patientName?.split(' ').slice(1).join(' ') || 'Imported',
            transplantStatus: d.status === 'Activo' ? 'ACTIVE_WAITLIST' : 'PRE_TRANSPLANT_EVALUATION',
            bloodType: d.bloodType || 'O+',
            dialysisStatus: !!d.dialysisStart,
            phone: 'N/A'
          }));
          setPatients(prev => [...mappedPatients, ...prev]);
          alert(`${t('waitlist.import_success')}: ${data.length} pacientes importados.`);
        }}
      />
    </div>
  );
}
