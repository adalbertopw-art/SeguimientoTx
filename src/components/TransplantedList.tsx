import { useState, useMemo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Search, Download, Loader2, Users, CalendarDays, ExternalLink, AlertTriangle, Filter, Settings2, UserPlus, Clock, HeartPulse, HeartCrack, Activity } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Patient } from "@/types";
import { usePatients } from "@/contexts/PatientContext";
import { ColumnManager, ColumnDef } from "./ColumnManager";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const DEFAULT_TRANSPLANTED_COLUMNS: ColumnDef[] = [
  { id: "patientName", label: "NOMBRES Y APELLIDOS", sortKey: "patientName" },
  { id: "patientId", label: "DOCUMENTO", sortKey: "patientId" },
  { id: "insurer", label: "ASEGURADORA (EPS)", sortKey: "insurer" },
  { id: "transplantDate", label: "FECHA DE TRASPLANTE", sortKey: "transplantDate" },
  { id: "lastConsultDate", label: "ÚLTIMA CONSULTA", sortKey: "lastConsultDate" },
  { id: "nextConsultDate", label: "PRÓXIMA CITA", sortKey: "nextConsultDate" },
  { id: "creatinina", label: "CREATININA", sortKey: "creatinina" },
  { id: "phone", label: "TELÉFONO", sortKey: "phone" },
];

export function TransplantedList() {
  const { t, i18n } = useTranslation();
  const { patients: globalPatients, loading, refreshPatients } = usePatients();
  const [searchTerm, setSearchTerm] = useState("");
  const [activeColumns, setActiveColumns] = useState<ColumnDef[]>([]);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>({
    key: "patientName",
    direction: "asc",
  });
  const [activeTab, setActiveTab] = useState("todos");

  const [newPatientOpen, setNewPatientOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newPatient, setNewPatient] = useState<Patient>({
    id: "",
    patientId: "",
    patientName: "",
    retransplant: false,
    transplantDate: "",
    transplantStatus: "POST_TRANSPLANT_EARLY",
    creatinina: "",
    insurer: "",
    phone: "",
    bloodType: "",
    rh: "",
  });

  const txPhases = ["TRANSPLANT_ADMISSION", "POST_TRANSPLANT_EARLY", "POST_TRANSPLANT_CHRONIC"];

  // Filter global patients for transplanted ones
  const transplantedPatients = useMemo(() => {
    return (globalPatients || []).filter((p: Patient) => 
      txPhases.includes(p.transplantStatus || "") || 
      p.status?.toLowerCase().includes("trasplantado") ||
      p.status?.toLowerCase().includes("transplanted")
    );
  }, [globalPatients]);

  const patientsWithoutCare = useMemo(() => {
    const now = new Date();
    const threeMonthsFromNow = new Date();
    threeMonthsFromNow.setMonth(now.getMonth() + 3);

    return transplantedPatients.filter((p) => {
      if (!p.nextConsultDate) return true;
      const consultDate = new Date(p.nextConsultDate);
      return isNaN(consultDate.getTime()) || consultDate > threeMonthsFromNow;
    });
  }, [transplantedPatients]);

  const handleSort = (key: string) => {
    let direction: "asc" | "desc" = "asc";
    if (sortConfig && sortConfig.key === key && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key, direction });
  };

  const sortedAndFilteredPatients = useMemo(() => {
    const searchLow = searchTerm.toLowerCase();
    const filtered = transplantedPatients.filter((p) => {
      const matchSearch = (p.patientName || "").toLowerCase().includes(searchLow) ||
        (p.patientId || "").toLowerCase().includes(searchLow) ||
        (p.insurer || "").toLowerCase().includes(searchLow);
      
      const statusStr = (p.transplantStatus || "").toUpperCase();
      let matchTab = true;
      
      if (activeTab === "temprano") {
        matchTab = statusStr === "POST_TRANSPLANT_EARLY";
      } else if (activeTab === "cronico") {
        matchTab = statusStr === "POST_TRANSPLANT_CHRONIC";
      } else if (activeTab === "retrasplante") {
        matchTab = !!p.retransplant;
      }
      
      return matchSearch && matchTab;
    });

    if (!sortConfig) return filtered;

    return [...filtered].sort((a: any, b: any) => {
      const { key, direction } = sortConfig;
      const valA = a[key] ?? "";
      const valB = b[key] ?? "";
      if (valA < valB) return direction === "asc" ? -1 : 1;
      if (valA > valB) return direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [transplantedPatients, searchTerm, sortConfig, activeTab]);

  const visibleColumns = useMemo(() => activeColumns.filter((c) => c.visible), [activeColumns]);

  const SortHeader = ({ label, sortKey, className }: { label: string; sortKey: string; className?: string }) => (
    <TableHead
      className={`cursor-pointer hover:bg-muted/50 transition-colors text-xs font-semibold text-muted-foreground tracking-wide ${className || ""}`}
      onClick={() => handleSort(sortKey)}
    >
      <div className="flex items-center gap-1">
        {label}
        {sortConfig?.key === sortKey && (
          <span className="text-xs text-primary font-bold">
            {sortConfig.direction === "asc" ? " ↑" : " ↓"}
          </span>
        )}
      </div>
    </TableHead>
  );

  const handleCreatePatient = async () => {
    setIsSubmitting(true);
    try {
      const savedPatient = {
        ...newPatient,
        patientName: newPatient.patientName || "Paciente Desconocido",
        status: "Trasplantado",
        transplantStatus: newPatient.transplantStatus || "POST_TRANSPLANT_EARLY"
      };
      
      await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(savedPatient)
      });
      refreshPatients();
      setNewPatientOpen(false);
      setNewPatient({
        id: "",
        patientId: "",
        patientName: "",
        retransplant: false,
        transplantDate: "",
        transplantStatus: "POST_TRANSPLANT_EARLY",
        creatinina: "",
        insurer: "",
        phone: "",
        bloodType: "",
        rh: "",
      });
    } catch (err) {
      console.error(err);
      alert("Error al guardar paciente");
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderTransplantedCell = (col: ColumnDef, p: Patient) => {
    const isOverdue = patientsWithoutCare.some((nop) => nop.id === p.id);
    switch (col.id) {
      case "patientName":
        return (
          <TableCell key={col.id} className="sticky left-0 bg-background z-10 border-r shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
            <div className="flex items-center gap-2">
              {p.retransplant && (
                <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-200">
                  RE-TX
                </Badge>
              )}
              <div className="font-medium text-emerald-700">
                <Link to={`/patients/${p.patientId}`} className="hover:underline">
                  {p.patientName}
                </Link>
              </div>
              {isOverdue && (
                <span title="Requiere cita dentro de los próximos 3 meses" className="shrink-0">
                  <AlertTriangle className="h-4 w-4 text-amber-500 animate-pulse" />
                </span>
              )}
            </div>
          </TableCell>
        );
      case "patientId":
        return <TableCell key={col.id} className="font-mono text-xs">{p.patientId}</TableCell>;
      case "insurer":
        return <TableCell key={col.id} className="text-xs">{p.insurer || "---"}</TableCell>;
      case "regimen":
        return <TableCell key={col.id} className="text-xs">{p.regimen || "---"}</TableCell>;
      case "transplantDate":
        return (
          <TableCell key={col.id} className="text-xs">
            <div className="flex items-center gap-1.5 font-mono">
              <CalendarDays className="h-3 w-3 text-muted-foreground" />
              {p.transplantDate || "---"}
            </div>
          </TableCell>
        );
      case "lastConsultDate":
        return (
          <TableCell key={col.id} className="text-xs font-mono">
            <div>{p.lastConsultDate || "---"}</div>
            {p.lastConsultDoctor && (
              <span className="block text-[9px] font-semibold text-slate-700 bg-slate-100 rounded px-1 py-0.5 mt-0.5 w-max">
                {p.lastConsultDoctor}
              </span>
            )}
          </TableCell>
        );
      case "nextConsultDate":
        return (
          <TableCell key={col.id} className="text-xs">
            {p.nextConsultDate ? (
              <div className="space-y-0.5">
                <Link
                  to={`/appointments?editAptId=${p.nextConsultId || ""}`}
                  className="flex items-center gap-1.5 font-mono text-emerald-700 hover:underline"
                  title="Modificar cita"
                >
                  <CalendarDays className="h-3 w-3 text-emerald-600" />
                  <span className="font-semibold">{new Date(p.nextConsultDate).toLocaleDateString()}</span>
                </Link>
                {p.nextConsultDoctor && (
                  <span className="block text-[9px] font-semibold text-indigo-800 bg-indigo-50 rounded px-1 py-0.5 w-max">
                    {p.nextConsultDoctor}
                  </span>
                )}
              </div>
            ) : (
              <Link
                to={`/appointments?action=schedule&patientId=${p.id}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 text-[10px] font-extrabold uppercase transition-colors"
                title="Agendar cita"
              >
                <AlertTriangle className="h-3 w-3 text-amber-600 animate-bounce" />
                Agendar
              </Link>
            )}
          </TableCell>
        );
      case "creatinina":
        return (
          <TableCell key={col.id}>
            {p.creatinina ? (
              <Badge variant="outline" className={`font-mono ${Number(p.creatinina) > 1.5 ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-100'}`}>
                {p.creatinina} mg/dL
              </Badge>
            ) : (
              "---"
            )}
          </TableCell>
        );
      case "phone":
        return <TableCell key={col.id} className="text-xs">{p.phone || "---"}</TableCell>;
      default:
        return <TableCell key={col.id} />;
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">{i18n.language === 'es' ? 'Cargando directorio de trasplantados...' : 'Loading transplanted directory...'}</p>
      </div>
    );
  }

  // Analytics Computation
  const stats = {
    total: transplantedPatients.length,
    early: transplantedPatients.filter(p => p.transplantStatus === "POST_TRANSPLANT_EARLY").length,
    chronic: transplantedPatients.filter(p => p.transplantStatus === "POST_TRANSPLANT_CHRONIC").length,
    reTx: transplantedPatients.filter(p => p.retransplant).length,
    abnormalCrea: transplantedPatients.filter(p => parseFloat(p.creatinina || "0") > 1.5).length,
    overdue: patientsWithoutCare.length
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{i18n.language === 'es' ? 'Población Trasplantada' : 'Transplanted Population'}</h2>
          <p className="text-muted-foreground">{i18n.language === 'es' ? 'Seguimiento longitudinal de pacientes post-trasplante.' : 'Longitudinal follow-up of post-transplant patients.'}</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={newPatientOpen} onOpenChange={setNewPatientOpen}>
            <DialogTrigger
              render={
                <Button
                  variant="default"
                  className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white"
                >
                  <UserPlus className="h-4 w-4" />
                  {i18n.language === 'es' ? 'Nuevo Trasplantado' : 'New Transplanted'}
                </Button>
              }
            />
            <DialogContent className="sm:max-w-4xl w-full flex flex-col overflow-hidden shadow-2xl p-0">
              <DialogHeader className="p-6 pb-2 border-b">
                <DialogTitle className="text-xl font-bold">{i18n.language === 'es' ? 'Nuevo Paciente Trasplantado' : 'New Transplanted Patient'}</DialogTitle>
                <DialogDescription>
                  {i18n.language === 'es' ? 'Ingrese los datos clínicos y operativos del paciente.' : 'Enter the clinical and operational data for the patient.'}
                </DialogDescription>
              </DialogHeader>
              <div className="p-6 overflow-y-auto max-h-[70vh]">
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h3 className="font-semibold border-b pb-2">{i18n.language === 'es' ? 'Datos Demográficos' : 'Demographics'}</h3>
                    <div className="space-y-2">
                      <Label>Documento / ID</Label>
                      <Input placeholder="Ej. 10203040" value={newPatient.patientId} onChange={e => setNewPatient({...newPatient, patientId: e.target.value})} />
                    </div>
                    <div className="space-y-2">
                      <Label>Nombre Completo</Label>
                      <Input placeholder="Nombres Apellidos" value={newPatient.patientName} onChange={e => setNewPatient({...newPatient, patientName: e.target.value})} />
                    </div>
                    <div className="space-y-2">
                      <Label>Teléfono</Label>
                      <Input placeholder="Ej. 3001234567" value={newPatient.phone} onChange={e => setNewPatient({...newPatient, phone: e.target.value})} />
                    </div>
                    <div className="space-y-2">
                      <Label>Aseguradora (EPS)</Label>
                      <Input placeholder="Nombre EPS" value={newPatient.insurer} onChange={e => setNewPatient({...newPatient, insurer: e.target.value})} />
                    </div>
                  </div>
                  <div className="space-y-4">
                    <h3 className="font-semibold border-b pb-2">{i18n.language === 'es' ? 'Datos del Trasplante' : 'Transplant Data'}</h3>
                    <div className="space-y-2">
                      <Label>Fecha del Trasplante</Label>
                      <Input type="date" value={newPatient.transplantDate} onChange={e => setNewPatient({...newPatient, transplantDate: e.target.value})} />
                    </div>
                    <div className="space-y-2">
                      <Label>Fase de Seguimiento</Label>
                      <Select value={newPatient.transplantStatus} onValueChange={v => setNewPatient({...newPatient, transplantStatus: v})}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="POST_TRANSPLANT_EARLY">Temprano (0-1 Año)</SelectItem>
                          <SelectItem value="POST_TRANSPLANT_CHRONIC">Crónico (&gt;1 Año)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Última Creatinina (mg/dL)</Label>
                      <Input type="number" step="0.1" placeholder="Ej. 1.2" value={newPatient.creatinina} onChange={e => setNewPatient({...newPatient, creatinina: e.target.value})} />
                    </div>
                    <div className="flex items-center gap-2 pt-4">
                      <input 
                        type="checkbox" 
                        id="retransplant" 
                        checked={newPatient.retransplant} 
                        onChange={(e) => setNewPatient({ ...newPatient, retransplant: e.target.checked })}
                      />
                      <Label htmlFor="retransplant">¿Es un Retrasplante?</Label>
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter className="p-6 border-t bg-muted/20">
                <Button variant="outline" onClick={() => setNewPatientOpen(false)}>{t('common.cancel')}</Button>
                <Button onClick={handleCreatePatient} className="min-w-[120px] font-bold">
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2"/> : null}
                  {t('common.save')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Card className="border-l-4 border-l-emerald-500">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{i18n.language === 'es' ? 'Total Trasplantados' : 'Total Transplanted'}</CardTitle>
            <Users className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{i18n.language === 'es' ? 'Post-Tx Temprano' : 'Early Post-Tx'}</CardTitle>
            <Activity className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.early}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{i18n.language === 'es' ? 'Post-Tx Crónico' : 'Chronic Post-Tx'}</CardTitle>
            <HeartPulse className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.chronic}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{i18n.language === 'es' ? 'Retrasplantes' : 'Re-Transplants'}</CardTitle>
            <Clock className="h-4 w-4 text-purple-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.reTx}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-red-500">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{i18n.language === 'es' ? 'Creatinina > 1.5' : 'Creatinine > 1.5'}</CardTitle>
            <HeartCrack className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-700">{stats.abnormalCrea}</div>
          </CardContent>
        </Card>
        <Card className={stats.overdue > 0 ? "border-l-4 border-l-amber-500" : ""}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{i18n.language === 'es' ? 'Sin Cita Programada' : 'Overdue Appts'}</CardTitle>
            <AlertTriangle className={`h-4 w-4 ${stats.overdue > 0 ? "text-amber-500" : "text-slate-400"}`} />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${stats.overdue > 0 ? "text-amber-700" : ""}`}>{stats.overdue}</div>
          </CardContent>
        </Card>
      </div>
      
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex items-center justify-between border-b pb-1">
          <TabsList variant="line">
            <TabsTrigger value="todos">{i18n.language === 'es' ? 'Todos' : 'All'}</TabsTrigger>
            <TabsTrigger value="temprano">{i18n.language === 'es' ? 'Tempranos' : 'Early'}</TabsTrigger>
            <TabsTrigger value="cronico">{i18n.language === 'es' ? 'Crónicos' : 'Chronic'}</TabsTrigger>
            <TabsTrigger value="retrasplante">{i18n.language === 'es' ? 'Retrasplantes' : 'Re-Transplants'}</TabsTrigger>
          </TabsList>
        </div>

        <Card>
          <CardHeader className="pb-3 border-b">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={i18n.language === 'es' ? "Buscar por nombre, documento o EPS..." : "Search by name, ID or Insurer..."}
                  className="pl-9 h-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2 justify-end">
                <ColumnManager
                  defaultColumns={DEFAULT_TRANSPLANTED_COLUMNS}
                  storageKey="transplanted_columns"
                  onColumnsChange={setActiveColumns}
                />
                <Button variant="outline" size="sm" className="flex items-center gap-2">
                  <Filter className="h-4 w-4" />
                  {i18n.language === 'es' ? 'Filtros' : 'Filter'}
                </Button>
                <div className="text-sm font-medium text-muted-foreground ml-2">
                  {sortedAndFilteredPatients.length} Registros
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="rounded-md overflow-x-auto">
              <Table className="whitespace-nowrap min-w-max">
                <TableHeader>
                  <TableRow>
                    {visibleColumns.map((col) => {
                      const isPatientName = col.id === "patientName";
                      const stickyClass = isPatientName
                        ? "sticky left-0 bg-background z-20 border-r shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]"
                        : "";
                      return col.disableSort ? (
                        <TableHead key={col.id} className={stickyClass}>
                          {col.label}
                        </TableHead>
                      ) : (
                        <SortHeader key={col.id} label={col.label} sortKey={col.sortKey || col.id} className={stickyClass} />
                      );
                    })}
                    <TableHead className="text-right sticky right-0 bg-background z-20 border-l">{t("waitlist.actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedAndFilteredPatients.length > 0 ? (
                    sortedAndFilteredPatients.map((p) => {
                      const isOverdue = patientsWithoutCare.some((nop) => nop.id === p.id);
                      return (
                        <TableRow key={p.id} className={isOverdue ? "bg-amber-50/40 hover:bg-amber-50/60" : ""}>
                          {visibleColumns.map((col) => renderTransplantedCell(col, p))}
                          <TableCell className="text-right sticky right-0 bg-background z-10 border-l">
                            <Button
                              variant="ghost"
                              size="sm"
                              nativeButton={false}
                              render={
                                <Link to={`/patients/${p.patientId}`} className="flex items-center">
                                  Gestionar
                                  <ExternalLink className="ml-2 h-3 w-3" />
                                </Link>
                              }
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={visibleColumns.length + 1} className="h-24 text-center text-muted-foreground">
                        {i18n.language === 'es' ? 'No se encontraron pacientes.' : 'No patients found.'}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </Tabs>
    </div>
  );
}
