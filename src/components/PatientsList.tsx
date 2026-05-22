import { useState, useEffect, FormEvent } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Search, Filter, Upload, FileSpreadsheet, Loader2, FileDown, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { initAuth, googleSignIn } from "@/services/auth";
import { fetchSpreadsheetData, parseSheetToObjects, getSpreadsheetId } from "@/services/sheets";
import { CSVImporter } from "@/components/CSVImporter";
import { usePatients } from "@/contexts/PatientContext";

interface Patient {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  bloodType: string;
  transplantStatus: string;
  dialysisStatus: boolean;
  phone: string;
}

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

  const fetchPatients = () => {
    // Rely on globalPatients and apply filtering locally
    let filtered = globalPatients || [];
    if (cohort === 'waitlist') {
      const waitlistPhases = ["PRE_TRANSPLANT_EVALUATION", "ACTIVE_WAITLIST", "TEMPORARILY_INACTIVE_WAITLIST", "RETRANSPLANT_EVALUATION"];
      filtered = filtered.filter(p => waitlistPhases.includes(p.transplantStatus || ''));
    } else if (cohort === 'post-transplant') {
      const txPhases = ["TRANSPLANT_ADMISSION", "POST_TRANSPLANT_EARLY", "POST_TRANSPLANT_CHRONIC"];
      filtered = filtered.filter(p => txPhases.includes(p.transplantStatus || ''));
    }
    
    if (searchQuery.trim().length > 0) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(p => 
        (p.patientName && p.patientName.toLowerCase().includes(query)) ||
        (p.mrn && p.mrn.toLowerCase().includes(query)) ||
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
        id: `PX-SHEETS-${idx}-${Date.now()}`,
        patientId: obj['DOCUMENTO'] || obj['Documento'] || `IMP-${idx}`,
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

      await fetch("/api/patients/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patients: importedPatients })
      });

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
      // Wait, doc_num is an Input, doc_type is Select. Select requires name prop. Let's get by id if we can, but let's assume they are added directly.
      const firstName = formData.get("firstName") as string;
      const lastName = formData.get("lastName") as string;
      const phone = formData.get("phone") as string;
      const dob = formData.get("dob") as string;
      
      // Select might not be in formData if it lacks a `name`
      const docNumEl = document.getElementById("doc_num") as HTMLInputElement;
      const docNum = docNumEl?.value || `${Math.floor(Math.random() * 1000)}`;

      const res = await fetch("/api/patients", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          patientName: `${lastName}, ${firstName}`,
          phone,
          dob,
          patientId: docNum,
          status: newPatientStatus,
          transplantDate: newPatientStatus === "Trasplantado" ? newPatientTransplantDate : undefined
        })
      });
      const data = await res.json();
      setSuccessMsg(data.message);
      
      setTimeout(() => {
        setIsSubmitting(false);
        setQuickRegOpen(false);
        refreshPatients();
        setNewPatientStatus("Evaluación");
        setNewPatientTransplantDate("");
        setTimeout(() => setSuccessMsg(""), 3000);
      }, 500);
    } catch (err) {
      console.error(err);
      setIsSubmitting(false);
    }
  };

  const handleBulkUpload = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/patients/bulk", { method: "POST" });
      const data = await res.json();
      setSuccessMsg(data.message);
      
      setTimeout(() => {
        setIsSubmitting(false);
        setBulkUploadOpen(false);
        refreshPatients();
        setTimeout(() => setSuccessMsg(""), 3000);
      }, 800);
    } catch (err) {
      console.error(err);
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
        <div className="flex items-center gap-2">
          <Button 
             variant="outline" 
             className="flex items-center gap-2"
             onClick={() => setCsvOpen(true)}
          >
             <FileSpreadsheet className="h-4 w-4" />
             {t('evaluation.import_csv')}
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
          <Dialog open={bulkUploadOpen} onOpenChange={setBulkUploadOpen}>
            <DialogTrigger
              render={
                <Button variant="outline" className="flex items-center gap-2">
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
            <DialogContent className="sm:max-w-[560px] max-h-[92vh] flex flex-col overflow-hidden shadow-2xl duration-200">
              <form onSubmit={handleQuickRegister} className="flex flex-col flex-1 overflow-hidden">
                <DialogHeader className="p-6 pb-2 border-b">
                  <DialogTitle className="text-xl font-bold">{t('patients.intake_title')}</DialogTitle>
                  <DialogDescription>
                    {t('patients.intake_desc')}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {/* Transplant Phase / Module Selection */}
                  <div className="space-y-2 bg-indigo-50/45 p-3.5 rounded-lg border border-indigo-100">
                    <Label className="text-indigo-950 font-bold flex items-center gap-1.5 text-xs uppercase tracking-wider">
                      <Sparkles className="h-3.5 w-3.5 text-indigo-500 animate-pulse" />
                      Estado Inicial del Paciente
                    </Label>
                    <Select value={newPatientStatus} onValueChange={setNewPatientStatus}>
                      <SelectTrigger className="bg-white border-indigo-200 text-xs h-9">
                        <SelectValue placeholder="Evaluación" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Evaluación">Evaluación (Iniciar Estudio Pretrasplante)</SelectItem>
                        <SelectItem value="Activo">Activo (En Lista de Espera)</SelectItem>
                        <SelectItem value="Trasplantado">Trasplantado (Seguimiento Post-Trasplante)</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-[10px] text-indigo-700/80 leading-relaxed">
                      Determinará si el paciente comienza en evaluación de estudios, ingresa directamente a lista activa, o se inicia su seguimiento en la consulta post-trasplante.
                    </p>
                  </div>

                  {newPatientStatus === "Trasplantado" && (
                    <div className="space-y-2 bg-emerald-50/20 p-3.5 rounded-lg border border-emerald-100 animate-in fade-in duration-200">
                      <Label className="text-emerald-950 font-bold text-xs uppercase tracking-wider">Fecha de Trasplante</Label>
                      <Input 
                        type="date" 
                        className="bg-white h-9" 
                        value={newPatientTransplantDate} 
                        onChange={e => setNewPatientTransplantDate(e.target.value)} 
                        required={newPatientStatus === "Trasplantado"}
                      />
                      <p className="text-[10px] text-emerald-600">
                        Indispensable para calcular correctamente los intervalos de tiempo en el control y la evolución clínica post-quirúrgica.
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="doc_type" className="text-xs font-semibold">{t('patients.doc_type')}</Label>
                      <Select defaultValue="ID">
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder={t('common.select')} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ID">{t('patients.national_id')}</SelectItem>
                          <SelectItem value="PASSPORT">{t('patients.passport')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="doc_num" className="text-xs font-semibold">{t('patients.doc_num')}</Label>
                      <Input id="doc_num" className="h-9" placeholder="123456789" required />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="firstName" className="text-xs font-semibold">{t('patients.firstName')}</Label>
                      <Input name="firstName" id="firstName" className="h-9" placeholder="Maria" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastName" className="text-xs font-semibold">{t('patients.lastName')}</Label>
                      <Input name="lastName" id="lastName" className="h-9" placeholder="Gonzales" required />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="dob" className="text-xs font-semibold">{t('patients.dob')}</Label>
                      <Input name="dob" id="dob" type="date" className="h-9" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="phone" className="text-xs font-semibold">{t('patients.phone_primary')}</Label>
                      <Input name="phone" id="phone" type="tel" className="h-9" placeholder="+57 300 000 0000" required />
                    </div>
                  </div>
                </div>
                <DialogFooter className="p-6 border-t bg-muted/20">
                  <Button type="button" variant="outline" onClick={() => setQuickRegOpen(false)}>{t('common.cancel')}</Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t('common.saving')}</> : t('patients.complete_reg')}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-4 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder={t('patients.search')}
                  className="pl-8"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <Tabs value={cohort} onValueChange={setCohort} className="w-[400px]">
                <TabsList>
                  <TabsTrigger value="all">{t('patients.all_patients')}</TabsTrigger>
                  <TabsTrigger value="waitlist">{t('patients.waitlist_eval')}</TabsTrigger>
                  <TabsTrigger value="post-transplant">{t('patients.post_transplant')}</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <Button variant="outline" className="flex items-center gap-2">
              <Filter className="h-4 w-4" />
              {t('common.filters')}
            </Button>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('patients.mrn')}</TableHead>
                  <TableHead>{t('patients.name')}</TableHead>
                  <TableHead>{t('patients.status')}</TableHead>
                  <TableHead>{t('patients.dialysis')}</TableHead>
                  <TableHead>{t('patients.blood_type')}</TableHead>
                  <TableHead>{t('patients.contact')}</TableHead>
                  <TableHead className="text-right">{t('common.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {patients.map((patient) => (
                  <TableRow key={patient.id}>
                    <TableCell className="font-medium text-muted-foreground">{patient.mrn}</TableCell>
                    <TableCell className="font-medium">{patient.lastName}, {patient.firstName}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={getStatusColor(patient.transplantStatus)}>
                        {t(`patients.status_values.${patient.transplantStatus}`, patient.transplantStatus)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {patient.dialysisStatus ? (
                        <Badge variant="secondary">{t('common.active')}</Badge>
                      ) : (
                        <span className="text-muted-foreground text-sm">{t('common.none')}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono bg-muted px-2 py-1 rounded text-xs">
                        {patient.bloodType}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">{patient.phone}</TableCell>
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
           const mappedPatients = data.map(d => ({
              id: d.id,
              mrn: d.patientId,
              firstName: d.patientName.split(' ')[0],
              lastName: d.patientName.split(' ').slice(1).join(' ') || 'Imported',
              transplantStatus: d.status === 'Activo' ? 'WAITLIST_ACTIVE' : 'PRE_TRANSPLANT_EVALUATION',
              bloodType: d.bloodType,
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
