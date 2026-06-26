import { useState, useEffect, useRef, FormEvent } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Edit, Activity, CalendarDays, FlaskConical, Stethoscope, AlertTriangle, Save, Loader2, History, Plus, Trash2, X, CheckCircle, Clock, Users, FileText, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { sendEmail } from "@/services/gmailService";
import { googleSignIn, getAccessToken } from "@/services/auth";
import { PreTransplantStudy } from "./PreTransplantStudy";

import { db } from "@/lib/firebase";
import { doc, getDoc, collection, getDocs, orderBy, query, updateDoc, serverTimestamp, addDoc } from "firebase/firestore";

import { Patient as PatientDetails, PatientTimelineEvent } from "@/types";
import { HLAInput } from "./HLAInput";

export function PatientDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { role } = useAuth();
  const [patient, setPatient] = useState<PatientDetails | null>(null);
  const [timeline, setTimeline] = useState<PatientTimelineEvent[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showFloatingPill, setShowFloatingPill] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Edit State
  const [editSection, setEditSection] = useState<string | null>(null);
  const [editData, setEditData] = useState<any>({});
  const [editReason, setEditReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isHistoryDialogOpen, setIsHistoryDialogOpen] = useState(false);
  const [newEventData, setNewEventData] = useState({
    title: "",
    description: "",
    date: new Date().toISOString().split('T')[0],
    type: "CLINICAL",
    severity: "normal" as "normal" | "warning" | "critical",
    isHistorical: false
  });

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

  const ALL_INSURER_VALUES = Object.values(INSURERS_BY_REGIMEN).flat();

  useEffect(() => {
    fetchData();
  }, [id]);

  useEffect(() => {
    if (loading || !sentinelRef.current) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowFloatingPill(!entry.isIntersecting);
      },
      { 
        threshold: 0,
        rootMargin: "-50px 0px 0px 0px"
      }
    );

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [loading, id]);

  const handleSendAlertEmail = async (alert: any) => {
    const confirmed = window.confirm(`¿Desea enviar una notificación por correo sobre la alerta "${alert.title}"?`);
    if (!confirmed) return;

    setIsSendingEmail(true);
    try {
      let token = await getAccessToken();
      if (!token) {
        const result = await googleSignIn();
        if (!result) {
          setIsSendingEmail(false);
          return;
        }
      }

      const body = `
        <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #c53030;">Alerta Clínica: ${alert.title}</h2>
          <p>Se ha generado una alerta para el paciente:</p>
          <div style="background-color: #f7fafc; padding: 15px; border-radius: 4px; margin: 20px 0;">
            <p><b>Paciente:</b> ${patient?.firstName} ${patient?.lastName}</p>
            <p><b>MRN:</b> ${patient?.mrn}</p>
            <p><b>Descripción:</b> ${alert.description}</p>
          </div>
          <p style="font-size: 12px; color: #718096;">Este es un mensaje automático generado por la plataforma de trasplantes.</p>
        </div>
      `;

      await sendEmail({
        to: "apena.dr@gmail.com",
        subject: `ALERTA TRASPLANTE: ${patient?.lastName} - ${alert.title}`,
        body
      });

      alert(t('common.email_sent'));
    } catch (error: any) {
      console.error(error);
      alert(`Error al enviar correo: ${error.message}`);
    } finally {
      setIsSendingEmail(false);
    }
  };

  const fetchData = async () => {
    if (!id) return;
    setLoading(true);
    try {
      // Use API which handles both Firestore and Mock fallback
      const resp = await fetch(`/api/patients/${id}/profile`);
      if (!resp.ok) {
        throw new Error("Patient not found");
      }
      const patientData = await resp.json();
      setPatient(patientData);
      setProfile(patientData);

      // Fetch timeline and history via API too
      const timelineResp = await fetch(`/api/patients/${id}/timeline`);
      if (timelineResp.ok) {
        const timelineData = await timelineResp.json();
        setTimeline(timelineData.timeline || []);
      }

      const historyResp = await fetch(`/api/patients/${id}/history`);
      if (historyResp.ok) {
        setHistory(await historyResp.json());
      }
      
      // Alerts can still be Firestore or API, but let's try Firestore first and handle error
      try {
        const alertsRef = collection(db, "patients", id, "alerts");
        const alertsSnap = await getDocs(alertsRef);
        const aData: any[] = [];
        alertsSnap.forEach(d => aData.push({ id: d.id, ...d.data() }));
        setAlerts(aData);
      } catch (alertErr) {
        console.warn("Could not fetch alerts from Firestore:", alertErr);
        setAlerts([]);
      }

    } catch (err) {
      console.error("Error fetching patient details:", err);
      setPatient(null);
    }
    setLoading(false);
  };

  if (loading) {
    return <div className="p-8 text-center text-muted-foreground"><Loader2 className="animate-spin h-6 w-6 mx-auto mb-2" /> {t('patients.loading_profile')}</div>;
  }

  if (!patient) {
    return (
      <div className="p-8 text-center space-y-4">
        <AlertTriangle className="h-12 w-12 text-destructive mx-auto" />
        <h2 className="text-xl font-bold">Paciente no encontrado</h2>
        <p className="text-muted-foreground">El registro solicitado no existe o no se encuentra disponible.</p>
        <Button nativeButton={false} render={<Link to="/patients" />}>
          Volver al Directorio
        </Button>
      </div>
    );
  }

  const getEventIcon = (type: string) => {
    switch (type) {
      case 'LAB': return <FlaskConical className="h-5 w-5 text-purple-500" />;
      case 'APPOINTMENT': return <CalendarDays className="h-5 w-5 text-blue-500" />;
      case 'TRANSPLANT': return <Activity className="h-5 w-5 text-green-500" />;
      case 'EVALUATION': return <Stethoscope className="h-5 w-5 text-amber-500" />;
      default: return <Activity className="h-5 w-5" />;
    }
  };

  const getSeverityStyle = (severity: string) => {
    switch (severity) {
      case 'critical': return "border-red-500 bg-red-50 text-red-900";
      case 'high': return "border-orange-500 bg-orange-50 text-orange-900";
      default: return "border-muted bg-card";
    }
  };

  const handleSaveSection = async (section: string) => {
    if (!editReason) {
      alert(t('common.provide_reason'));
      return;
    }
    if (!id || !patient) return;

    setIsSubmitting(true);
    try {
      const resp = await fetch(`/api/patients/${id}/profile/${section}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: editData,
          reason: editReason,
          actor: "Current User"
        })
      });

      if (!resp.ok) {
        throw new Error("Failed to update profile");
      }

      await fetchData();
      setEditSection(null);
      setEditData({});
      setEditReason("");
    } catch (e) {
      console.error("Error saving section:", e);
      alert("Error al guardar los cambios.");
    }
    setIsSubmitting(false);
  };

  const handleDeletePatient = async () => {
    if (!id) return;
    
    const confirmed = window.confirm("¿ESTÁ COMPLETAMENTE SEGURO DE ELIMINAR ESTE PACIENTE? Esta acción es irreversible y eliminará todo su historial clínico, alertas y citas.");
    
    if (!confirmed) return;

    setIsSubmitting(true);
    try {
      const resp = await fetch(`/api/patients/${id}`, {
        method: "DELETE"
      });

      if (!resp.ok) throw new Error("Failed to delete patient");

      alert("Paciente eliminado correctamente.");
      navigate("/patients");
    } catch (err) {
      console.error(err);
      alert("Error al eliminar el paciente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddHistoricalEvent = async () => {
    if (!id) return;
    if (!newEventData.title || !newEventData.date) {
      alert("Por favor complete título y fecha.");
      return;
    }

    setIsSubmitting(true);
    try {
      const resp = await fetch(`/api/patients/${id}/history`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newEventData)
      });

      if (!resp.ok) {
        const errorData = await resp.json();
        if (errorData.error === "VALIDATION_ERROR") {
          const confirmHistorical = window.confirm(`${errorData.message}`);
          if (confirmHistorical) {
            // Retry with historical flag
            const retryResp = await fetch(`/api/patients/${id}/history`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...newEventData, isHistorical: true })
            });
            if (retryResp.ok) {
               setIsHistoryDialogOpen(false);
               setNewEventData({
                 title: "",
                 description: "",
                 date: new Date().toISOString().split('T')[0],
                 type: "CLINICAL",
                 severity: "normal",
                 isHistorical: false
               });
               fetchData();
               return;
            }
          }
        }
        throw new Error(errorData.message || "Failed to add event");
      }

      setIsHistoryDialogOpen(false);
      setNewEventData({
        title: "",
        description: "",
        date: new Date().toISOString().split('T')[0],
        type: "CLINICAL",
        severity: "normal",
        isHistorical: false
      });
      fetchData();
    } catch (err: any) {
      console.error(err);
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEdit = (section: string, data: any) => {
    setEditSection(section);
    setEditData({ ...data });
    setEditReason("");
  };

  return (
    <div className="space-y-6 relative">
      <div ref={sentinelRef} className="absolute top-0 left-0 w-full h-px pointer-events-none" aria-hidden="true" />
      {/* Floating Info Pill */}
      {showFloatingPill && patient && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[100] animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-white/95 backdrop-blur-md border border-primary/20 shadow-2xl rounded-full px-5 py-2.5 flex items-center gap-4 max-w-[95vw]">
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-bold text-primary truncate leading-tight">
                {patient.lastName}, {patient.firstName}
              </span>
              <span className="text-[10px] text-muted-foreground font-mono leading-tight">
                DOC: {patient.patientId || patient.id}
              </span>
            </div>
            
            <div className="h-8 w-px bg-border/60" />
            
            <div className="hidden md:flex flex-col min-w-0">
              <span className="text-[9px] uppercase font-bold text-muted-foreground leading-tight">
                Asegurador
              </span>
              <span className="text-[11px] font-medium truncate leading-tight max-w-[120px]">
                {patient.insurer || "---"}
              </span>
            </div>

            <Badge 
              variant={patient.transplantStatus?.includes("POST_TRANSPLANT") ? "default" : "secondary"} 
              className={cn(
                "text-[10px] h-7 px-3 whitespace-nowrap font-bold uppercase tracking-wider shadow-sm",
                patient.transplantStatus?.includes("POST_TRANSPLANT") ? "bg-emerald-600 hover:bg-emerald-700" : 
                (patient.transplantStatus === "ACTIVE_WAITLIST" || patient.transplantStatus === "WAITLIST_ACTIVE") ? "bg-blue-600 hover:bg-blue-700 text-white" : 
                (patient.transplantStatus === "TEMPORARILY_INACTIVE_WAITLIST" || patient.transplantStatus === "INACTIVE_WAITLIST" || patient.transplantStatus === "WAITLIST_INACTIVE") ? "bg-slate-500 hover:bg-slate-600 text-white" :
                "bg-amber-500 hover:bg-amber-600 text-white"
              )}
            >
              {patient.transplantStatus?.includes("POST_TRANSPLANT") ? "TRASPLANTADO" : 
               (patient.transplantStatus === "ACTIVE_WAITLIST" || patient.transplantStatus === "WAITLIST_ACTIVE") ? "EN LISTA ACTIVO" :
               (patient.transplantStatus === "TEMPORARILY_INACTIVE_WAITLIST" || patient.transplantStatus === "INACTIVE_WAITLIST" || patient.transplantStatus === "WAITLIST_INACTIVE") ? "EN LISTA INACTIVO" :
               "EN EVALUACIÓN"}
            </Badge>
          </div>
        </div>
      )}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" nativeButton={false} render={<Link to="/patients" />}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h2 className="text-2xl font-bold tracking-tight">{patient.lastName}, {patient.firstName}</h2>
          <p className="text-muted-foreground">{t('patients.document')}: {patient.patientId || patient.id}</p>
        </div>
        <Badge variant={patient.transplantStatus?.includes("POST_TRANSPLANT") ? "default" : "secondary"} className="text-sm px-3 py-1">
          {t(`patients.status_values.${patient.transplantStatus}`, (patient.transplantStatus || "").replace(/_/g, " "))}
        </Badge>
        {role === "SUPER_ADMIN" && (
          <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 gap-2 h-9 border border-destructive/20" onClick={handleDeletePatient} disabled={isSubmitting}>
             {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
             ELIMINAR PACIENTE
          </Button>
        )}
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <div className="border-b mb-6 pb-1 overflow-x-auto">
          <TabsList variant="line" className="bg-transparent">
            <TabsTrigger value="overview">{t('patients.overview_timeline')}</TabsTrigger>
            <TabsTrigger value="profile">{t('patients.full_profile')}</TabsTrigger>
            <TabsTrigger value="evaluation">{t('patients.evaluation_checklist')}</TabsTrigger>
            <TabsTrigger value="history">{t('patients.edit_history')}</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="space-y-6">
          {alerts.length > 0 && (
            <div className="grid gap-4">
              {alerts.map((alert) => (
                <Card key={alert.id} className="border-red-200 bg-red-50 border-l-4 border-l-red-600">
                  <CardContent className="py-3 flex items-start gap-4">
                    <AlertTriangle className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-red-900 text-sm">{alert.title}</h4>
                        <div className="flex gap-2 items-center">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-7 text-red-700 hover:bg-red-100"
                            onClick={() => handleSendAlertEmail(alert)}
                            disabled={isSendingEmail}
                          >
                            {isSendingEmail ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Mail className="h-3 w-3 mr-1" />}
                            Notificar
                          </Button>
                          <Badge variant="outline" className="bg-red-100 text-red-700 border-red-200 text-[10px] uppercase">{alert.severity}</Badge>
                        </div>
                      </div>
                      <p className="text-sm text-red-800 mt-1">{alert.description}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <div className="grid gap-6 md:grid-cols-3">
            {/* Context Sidebar */}
            <div className="space-y-6">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-center">
                    <CardTitle className="text-lg">{t('patients.demographics')}</CardTitle>
                    <Button variant="ghost" size="icon" onClick={() => startEdit("demographics", { patientName: patient.patientName, patientId: profile?.document || patient.patientId || patient.id, dob: profile?.demographics?.dob || profile?.dob || patient.dob, age: profile?.demographics?.age || profile?.age, regimen: profile?.clinical?.regimen || profile?.regimen || patient.regimen, phone: profile?.contact?.phone || profile?.phone || patient.phone, phones: patient.phones || [profile?.contact?.phone || patient.phone || ""], email: profile?.contact?.email || profile?.email || patient.email, address: profile?.contact?.address || profile?.address || patient.address, weight: profile?.demographics?.weight || profile?.weight, height: profile?.demographics?.height || profile?.height, insurer: profile?.clinical?.insurer || profile?.insurer || patient.insurer, regional: profile?.clinical?.regional || profile?.regional || patient.regional, resident: profile?.clinical?.resident || profile?.resident, sex: profile?.demographics?.sex || patient.sex })}><Edit className="h-4 w-4" /></Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="text-muted-foreground">{t('patients.document')}</div>
                    <div className="font-bold text-primary">{patient.patientId || patient.id}</div>
                    <div className="text-muted-foreground">{t('patients.dob')}</div>
                    <div className="font-medium">{profile?.demographics?.dob || patient.dob}</div>
                    <div className="text-muted-foreground">{t('patients.sex')}</div>
                    <div className="font-medium">{profile?.demographics?.sex || patient.sex}</div>
                    <div className="text-muted-foreground">{t('patients.phones') || "Teléfonos"}</div>
                    <div className="font-medium text-xs flex flex-col gap-0.5">
                      {patient.phones && patient.phones.length > 0 ? (
                        patient.phones.map((p, i) => <span key={i}>{p}</span>)
                      ) : (
                        <span>{profile?.contact?.phone || patient.phone || "---"}</span>
                      )}
                    </div>
                    <div className="text-muted-foreground">Última Consulta</div>
                    <div className="font-medium text-xs text-muted-foreground">
                      {patient.lastConsultDate || "---"}
                      {patient.lastConsultTime && <span className="ml-1 opacity-70">({patient.lastConsultTime})</span>}
                      {patient.lastConsultDoctor && <span className="block text-[10px] font-semibold text-slate-800 bg-slate-100 rounded px-1 py-0.5 mt-0.5 w-max">Con: {patient.lastConsultDoctor}</span>}
                    </div>
                    <div className="text-muted-foreground">Próxima Consulta</div>
                    <div className="font-medium text-indigo-700">
                      {patient.nextConsultDate || "---"}
                      {patient.nextConsultTime && <span className="ml-1 text-[10px] font-normal opacity-80">({patient.nextConsultTime})</span>}
                      {patient.nextConsultDoctor && <span className="block text-[10px] font-semibold text-indigo-800 bg-indigo-50 rounded px-1 py-0.5 mt-0.5 w-max">Con: {patient.nextConsultDoctor}</span>}
                    </div>
                    <div className="text-muted-foreground">{t('patients.active_followup')}</div>
                    <div className="font-medium">{patient.activeFollowupStatus ? t('common.yes') : t('common.no')}</div>
                  </div>
                </CardContent>
              </Card>

              {/* Logical Segregation: Show Waitlist Info for Candidates, Graft Info for TX */}
              {patient.transplantStatus?.includes("POST_TRANSPLANT") ? (
                <Card className="border-l-4 border-l-blue-500">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-md flex items-center gap-2">
                       <Activity className="h-4 w-4" />
                       Datos Injerto Renal
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                       <div className="text-muted-foreground">Fecha Trasplante</div>
                       <div className="font-bold">{patient.transplantDate || "---"}</div>
                       <div className="text-muted-foreground">Creatinina Actual</div>
                       <div className="font-bold text-blue-600">1.2 mg/dL</div>
                       <div className="text-muted-foreground">Graft Status</div>
                       <div className="font-bold text-green-600">Functioning</div>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-l-4 border-l-amber-500">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-md flex items-center gap-2">
                       <AlertTriangle className="h-4 w-4" />
                       Estatus Lista Espera
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                       <div className="text-muted-foreground">{t('waitlist.cpra')}</div>
                       <div className="font-bold text-red-600">{patient.cpra ? `${patient.cpra}%` : "---"}</div>
                       <div className="text-muted-foreground">{t('waitlist.wait_time')}</div>
                       <div className="font-bold">
                         {patient.transplantStatus === "PRE_TRANSPLANT_EVALUATION" ? (
                           <span className="text-blue-600 animate-pulse">En Estudio</span>
                         ) : (
                           `${patient.waitTimeDays || 0} Días`
                         )}
                       </div>
                       <div className="text-muted-foreground">Listo Trasplante</div>
                       <div className="font-bold text-green-600">{patient.readinessScore ? `${patient.readinessScore}%` : "---"}</div>
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-center">
                    <CardTitle className="text-lg">{t('patients.immunology')}</CardTitle>
                    <Button variant="ghost" size="icon" onClick={() => startEdit("immunology", { bloodType: profile?.immunology?.bloodType || profile?.bloodType || patient.bloodType, rh: profile?.immunology?.rh || profile?.rh || patient.rh, pra: profile?.immunology?.pra || profile?.pra, cpra: profile?.immunology?.cpra || profile?.cpra, hla: profile?.immunology?.hla || profile?.hla, serumLeftDate: profile?.immunology?.serumLeftDate || profile?.serumLeftDate || profile?.clinical?.serumLeftDate })}><Edit className="h-4 w-4" /></Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="text-muted-foreground">{t('patients.blood_type')}</div>
                    <div className="font-medium">{profile?.immunology?.bloodType || patient.bloodType}</div>
                    <div className="text-muted-foreground">{t('patients.pra')}</div>
                    <div className="font-medium">{profile?.immunology?.pra}%</div>
                    <div className="text-muted-foreground">cPRA</div>
                    <div className="font-medium">{profile?.immunology?.cpra}%</div>
                    <div className="text-muted-foreground">{t('patients.hla')}</div>
                    <div className="font-medium col-span-2 font-mono text-xs">
                      {profile?.immunology?.hla && typeof profile.immunology.hla === 'object' ? (
                        <>
                          A:{profile.immunology.hla.a1},{profile.immunology.hla.a2} | 
                          B:{profile.immunology.hla.b1},{profile.immunology.hla.b2} | 
                          DR:{profile.immunology.hla.dr1},{profile.immunology.hla.dr2}
                        </>
                      ) : (profile?.immunology?.hla || "---")}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Timeline visualization */}
            <div className="md:col-span-2">
              <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle>{t('patients.timeline')}</CardTitle>
                    <CardDescription>{t('patients.longitudinal_desc')}</CardDescription>
                  </div>
                  <Dialog open={isHistoryDialogOpen} onOpenChange={setIsHistoryDialogOpen}>
                    <DialogTrigger 
                      render={
                        <Button size="sm" className="gap-2">
                          <Plus className="h-4 w-4" />
                          EVENTO
                        </Button>
                      }
                    />
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Registrar Nuevo Evento Clínico</DialogTitle>
                        <DialogDescription>
                          Añada hitos relevantes a la Línea de Vida Clínica del paciente.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <Label>Título del Hito</Label>
                          <Input 
                            placeholder="Ej: Inicio Diálisis, Infección, Evaluación Junta..." 
                            value={newEventData.title}
                            onChange={(e) => setNewEventData({...newEventData, title: e.target.value})}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>Fecha del Evento</Label>
                            <Input 
                              type="date" 
                              value={newEventData.date}
                              onChange={(e) => setNewEventData({...newEventData, date: e.target.value})}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Tipo de Evento</Label>
                            <Select 
                              value={newEventData.type} 
                              onValueChange={(v) => setNewEventData({...newEventData, type: v})}
                            >
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="CLINICAL">Clínico General</SelectItem>
                                <SelectItem value="DIALYSIS">Diálisis</SelectItem>
                                <SelectItem value="TRANSPLANT">Trasplante</SelectItem>
                                <SelectItem value="HOSPITALIZATION">Hospitalización</SelectItem>
                                <SelectItem value="VACCINATION">Vacunación</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label>Severidad / Relevancia</Label>
                          <Select 
                            value={newEventData.severity} 
                            onValueChange={(v: any) => setNewEventData({...newEventData, severity: v})}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="normal">Normal / Informativo</SelectItem>
                              <SelectItem value="warning">Importante / Advertencia</SelectItem>
                              <SelectItem value="critical">Crítico / Alerta</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex items-center space-x-2 py-2 px-3 bg-blue-50/50 rounded-lg border border-blue-100/50">
                           <input 
                             type="checkbox" 
                             id="isHistorical"
                             className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                             checked={newEventData.isHistorical}
                             onChange={(e) => setNewEventData({...newEventData, isHistorical: e.target.checked})}
                           />
                           <Label htmlFor="isHistorical" className="text-xs font-semibold text-blue-800 cursor-pointer">
                             REGISTRAR COMO ANTECEDENTE HISTÓRICO (Previo al ingreso al programa)
                           </Label>
                        </div>
                        <div className="space-y-2">
                          <Label>Descripción / Notas</Label>
                          <Textarea 
                            placeholder="Detalles adicionales del seguimiento..." 
                            value={newEventData.description}
                            onChange={(e) => setNewEventData({...newEventData, description: e.target.value})}
                          />
                        </div>
                      </div>
                      <DialogFooter>
                        <Button variant="outline" onClick={() => setIsHistoryDialogOpen(false)}>Cancelar</Button>
                        <Button onClick={handleAddHistoricalEvent} disabled={isSubmitting}>
                          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                          Guardar en Línea de Vida
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </CardHeader>
                <CardContent>
                  <div className="space-y-8 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-border before:to-transparent">
                    {timeline.map((event, index) => (
                      <div key={event.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                        <div className="flex items-center justify-center w-10 h-10 rounded-full border-4 border-background bg-muted text-muted-foreground shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 shadow-sm z-10">
                          {getEventIcon(event.type)}
                        </div>
                        <div className={`w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] p-4 rounded-xl border-l-4 shadow-sm ${getSeverityStyle(event.severity)}`}>
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-2">
                              <h4 className="font-bold text-sm tracking-tight">{event.title}</h4>
                              {event.isHistorical && (
                                <Badge variant="outline" className="text-[9px] h-4 px-1 bg-blue-50 text-blue-700 border-blue-200">
                                  HISTÓRICO
                                </Badge>
                              )}
                            </div>
                            <time className="text-xs text-muted-foreground font-mono">{new Date(event.date).toLocaleDateString()}</time>
                          </div>
                          <p className="text-sm opacity-90">{event.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="profile">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardHeader className="pb-3 border-b mb-3">
                <div className="flex justify-between items-center">
                  <CardTitle>{t('patients.demographics')}</CardTitle>
                </div>
              </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <div className="text-muted-foreground">{t('patients.names')}</div>
                      <div className="font-medium">{profile?.names || patient.lastName + ", " + patient.firstName}</div>
                      <div className="text-muted-foreground">{t('patients.document')}</div>
                      <div className="font-medium font-mono">{profile?.document || patient.patientId || patient.id}</div>
                      <div className="text-muted-foreground">{t('patients.dob')}</div>
                      <div className="font-medium">{profile?.demographics?.dob || profile?.dob || patient.dob}</div>
                      <div className="text-muted-foreground">{t('patients.age')}</div>
                      <div className="font-medium">{profile?.demographics?.age || profile?.age}</div>
                      <div className="text-muted-foreground">{t('patients.phones') || "Teléfonos"}</div>
                      <div className="font-medium flex flex-col items-start gap-1">
                        {patient.phones && patient.phones.length > 0 ? (
                           patient.phones.map((p, i) => <span key={i} className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{p}</span>)
                        ) : (
                           <span className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{profile?.contact?.phone || profile?.phone || patient.phone || "---"}</span>
                        )}
                      </div>
                      <div className="text-muted-foreground">{t('patients.correo') || "Correo"}</div>
                      <div className="font-medium">{profile?.contact?.correo || profile?.correo || patient.correo || "---"}</div>
                      <div className="text-muted-foreground">{t('patients.direccion') || "Dirección"}</div>
                      <div className="font-medium">{profile?.contact?.direccion || profile?.direccion || patient.direccion || "---"}</div>
                      <div className="text-muted-foreground">{t('patients.insurer')}</div>
                      <div className="font-medium">{profile?.demographics?.insurer || profile?.clinical?.insurer || profile?.insurer || patient.insurer}</div>
                      <div className="text-muted-foreground">{t('patients.regimen')}</div>
                      <div className="font-medium">{profile?.demographics?.regimen || profile?.clinical?.regimen || profile?.regimen || patient.regimen}</div>
                      <div className="text-muted-foreground">{t('patients.regional')}</div>
                      <div className="font-medium">{profile?.demographics?.regional || profile?.clinical?.regional || profile?.regional || patient.regional}</div>
                      <div className="text-muted-foreground">{t('patients.resident')}</div>
                      <div className="font-medium">{profile?.demographics?.resident || profile?.clinical?.resident || profile?.resident}</div>
                      <div className="text-muted-foreground">{t('patients.weight')}</div>
                      <div className="font-medium">{profile?.demographics?.weight || profile?.weight} kg</div>
                      <div className="text-muted-foreground">{t('patients.height')}</div>
                      <div className="font-medium">{profile?.demographics?.height || profile?.height} cm</div>
                    </div>
                <Button variant="outline" className="w-full mt-2" size="sm" onClick={() => startEdit("demographics", { patientName: patient.patientName, patientId: profile?.document || patient.patientId || patient.id, dob: profile?.demographics?.dob || profile?.dob || patient.dob, age: profile?.demographics?.age || profile?.age, regimen: profile?.clinical?.regimen || profile?.regimen || patient.regimen, phone: profile?.contact?.phone || profile?.phone || patient.phone, phones: patient.phones || [profile?.contact?.phone || patient.phone || ""], email: profile?.contact?.email || profile?.email || patient.email, address: profile?.contact?.address || profile?.address || patient.address, weight: profile?.demographics?.weight || profile?.weight, height: profile?.demographics?.height || profile?.height, insurer: profile?.clinical?.insurer || profile?.insurer || patient.insurer, regional: profile?.clinical?.regional || profile?.regional || patient.regional, resident: profile?.clinical?.resident || profile?.resident, sex: profile?.demographics?.sex || patient.sex })}><Edit className="h-4 w-4 mr-2" /> {t('common.edit')}</Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b mb-3">
                <div className="flex justify-between items-center">
                  <CardTitle>{t('patients.immunology')}</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div className="text-muted-foreground">{t('patients.blood_type')}</div>
                  <div className="font-medium font-bold text-red-600">{profile?.immunology?.bloodType || profile?.bloodType || patient.bloodType} {profile?.immunology?.rh || profile?.rh || patient.rh}</div>
                  <div className="text-muted-foreground">HLA A</div>
                  <div className="font-medium font-mono">{profile?.immunology?.hla?.a1 || profile?.hla?.a1}, {profile?.immunology?.hla?.a2 || profile?.hla?.a2}</div>
                  <div className="text-muted-foreground">HLA B</div>
                  <div className="font-medium font-mono">{profile?.immunology?.hla?.b1 || profile?.hla?.b1}, {profile?.immunology?.hla?.b2 || profile?.hla?.b2}</div>
                  <div className="text-muted-foreground">HLA C</div>
                  <div className="font-medium font-mono">{profile?.immunology?.hla?.c1 || profile?.hla?.c1}, {profile?.immunology?.hla?.c2 || profile?.hla?.c2}</div>
                  <div className="text-muted-foreground">HLA DR</div>
                  <div className="font-medium font-mono">{profile?.immunology?.hla?.dr1 || profile?.hla?.dr1}, {profile?.immunology?.hla?.dr2 || profile?.hla?.dr2}</div>
                  <div className="text-muted-foreground">HLA DQ</div>
                  <div className="font-medium font-mono">{profile?.immunology?.hla?.dq1 || profile?.hla?.dq1}, {profile?.immunology?.hla?.dq2 || profile?.hla?.dq2}</div>
                  <div className="text-muted-foreground">{t('patients.pra_date')}</div>
                  <div className="font-medium">{profile?.immunology?.praDate || profile?.praDate}</div>
                  <div className="text-muted-foreground">{t('patients.pra_quantitative')}</div>
                  <div className="font-medium">{profile?.immunology?.praQuantitative || profile?.praQuantitative}%</div>
                  <div className="text-muted-foreground">{t('patients.pra_single')}</div>
                  <div className="font-medium">{profile?.immunology?.praSingle || profile?.praSingle}</div>
                  <div className="text-muted-foreground">{t('patients.order_pra')}</div>
                  <div className="font-medium">{(profile?.immunology?.orderPra || profile?.orderPra) ? "Sí" : "No"}</div>
                  <div className="text-muted-foreground">{t('patients.serum_left_date')}</div>
                  <div className="font-medium">{profile?.immunology?.serumLeftDate || profile?.serumLeftDate || profile?.clinical?.serumLeftDate || "---"}</div>
                </div>
                <Button variant="outline" className="w-full mt-2" size="sm" onClick={() => startEdit("immunology", { bloodType: profile?.immunology?.bloodType || profile?.bloodType || patient.bloodType, rh: profile?.immunology?.rh || profile?.rh || patient.rh, pra: profile?.immunology?.pra || profile?.pra, cpra: profile?.immunology?.cpra || profile?.cpra, hla: profile?.immunology?.hla || profile?.hla, serumLeftDate: profile?.immunology?.serumLeftDate || profile?.serumLeftDate || profile?.clinical?.serumLeftDate })}><Edit className="h-4 w-4 mr-2" /> {t('common.edit')}</Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b mb-3">
                <div className="flex justify-between items-center">
                  <CardTitle>{t('patients.clinical_context')}</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-[12px]">
                  <div className="text-muted-foreground">{t('patients.retransplant')}</div>
                  <div className="font-medium">{profile?.clinical?.retransplant || profile?.retransplant ? "Sí" : "No"}</div>
                  
                  {patient.transplantStatus?.includes("POST_TRANSPLANT") ? (
                    <>
                      <div className="text-muted-foreground">Fecha Trasplante</div>
                      <div className="font-medium font-bold text-primary">{profile?.clinical?.transplantDate || patient.transplantDate || profile?.transplant?.transplantDate || profile?.transplantDate}</div>
                      <div className="text-muted-foreground">Donor Type</div>
                      <div className="font-medium">{profile?.clinical?.donorType || profile?.transplant?.donorType || profile?.donorType || "DECEASED"}</div>
                    </>
                  ) : (
                    <>
                      <div className="text-muted-foreground">{t('patients.entry_date')}</div>
                      <div className="font-medium">
                        {patient.transplantStatus === "PRE_TRANSPLANT_EVALUATION" ? (
                          <span className="text-blue-600 font-medium italic">En Estudio</span>
                        ) : (
                          profile?.clinical?.entryDate || profile?.entryDate || patient.entryDate || "---"
                        )}
                      </div>
                    </>
                  )}

                  <div className="text-muted-foreground">{t('patients.combined_tx_type')}</div>
                  <div className="font-medium">{profile?.clinical?.combinedTxType || profile?.combinedTxType}</div>
                  <div className="text-muted-foreground">{t('patients.medical_board_date')}</div>
                  <div className="font-medium">{profile?.clinical?.medicalBoardDate || profile?.medicalBoardDate}</div>
                  <div className="text-muted-foreground">{t('patients.dialysis')}</div>
                  <div className="font-medium">{profile?.clinical?.dialysis || profile?.dialysis}</div>
                  <div className="text-muted-foreground">{t('patients.dialysis_start_date')}</div>
                  <div className="font-medium">{profile?.clinical?.dialysisStartDate || profile?.dialysisStartDate}</div>
                  <div className="text-muted-foreground">{t('patients.revision_date')}</div>
                  <div className="font-medium">{profile?.clinical?.revisionDate || profile?.revisionDate || "---"}</div>
                  <div className="text-muted-foreground">{t('patients.last_consult_date')}</div>
                  <div className="font-medium">
                    {profile?.clinical?.lastConsultDate || profile?.lastConsultDate || patient.lastConsultDate}
                    {patient.lastConsultTime && <span className="ml-1 text-xs font-normal text-muted-foreground">({patient.lastConsultTime})</span>}
                  </div>
                  <div className="text-muted-foreground">{t('patients.next_consult_date')}</div>
                  <div className="font-medium">
                    {profile?.clinical?.nextConsultDate || profile?.nextConsultDate || patient.nextConsultDate || "---"}
                    {patient.nextConsultTime && <span className="ml-1 text-xs font-normal text-muted-foreground">({patient.nextConsultTime})</span>}
                  </div>
                  <div className="text-muted-foreground">{t('patients.surgery_consult')}</div>
                  <div className="font-medium">{profile?.clinical?.surgeryConsult || profile?.surgeryConsult}</div>
                  <div className="text-muted-foreground">{t('patients.advance_directives')}</div>
                  <div className="font-medium">{profile?.clinical?.advanceDirectives || profile?.advanceDirectives || "---"}</div>
                  <div className="text-muted-foreground text-blue-600 font-bold">{t('patients.covid_vaccine_date')}</div>
                  <div className="font-medium text-blue-800">{profile?.demographics?.covidVaccineDate || profile?.covidVaccineDate || "---"}</div>
                  <div className="text-muted-foreground">{t('patients.study_date')}</div>
                  <div className="font-medium">{profile?.clinical?.studyDate || profile?.studyDate}</div>
                  <div className="text-muted-foreground">{t('patients.serum_left_date')}</div>
                  <div className="font-medium">{profile?.clinical?.serumLeftDate || profile?.serumLeftDate || profile?.serum_left_date}</div>
                  <div className="text-muted-foreground">{t('patients.revision_date')}</div>
                  <div className="font-medium">{profile?.clinical?.revisionDate || profile?.revisionDate || profile?.revision_date}</div>
                  <div className="text-muted-foreground">{t('patients.inactivation_date')}</div>
                  <div className="font-medium">{profile?.clinical?.inactivationDate || profile?.inactivationDate || profile?.inactivation_date || "---"}</div>
                </div>
                <Button variant="outline" className="w-full mt-2" size="sm" onClick={() => startEdit("clinical", { transplantStatus: patient.transplantStatus, entryDate: profile?.clinical?.entryDate || profile?.entryDate || patient.entryDate, medicalBoardDate: profile?.clinical?.medicalBoardDate || profile?.medicalBoardDate, dialysisStartDate: profile?.clinical?.dialysisStartDate || profile?.dialysisStartDate, dialysis: profile?.clinical?.dialysis || profile?.dialysis, lastConsultObs: profile?.clinical?.lastConsultObs || profile?.lastConsultObs, historySummary: profile?.clinical?.historySummary || profile?.historySummary, retransplant: profile?.clinical?.retransplant || profile?.retransplant, combinedTxType: profile?.clinical?.combinedTxType || profile?.combinedTxType, revisionDate: profile?.clinical?.revisionDate || profile?.revisionDate, lastConsultDate: profile?.clinical?.lastConsultDate || profile?.lastConsultDate, nextConsultDate: profile?.clinical?.nextConsultDate || profile?.nextConsultDate, surgeryConsult: profile?.clinical?.surgeryConsult || profile?.surgeryConsult, advanceDirectives: profile?.clinical?.advanceDirectives || profile?.advanceDirectives, covidVaccineDate: profile?.demographics?.covidVaccineDate || profile?.covidVaccineDate || profile?.clinical?.covidVaccineDate, studyDate: profile?.clinical?.studyDate || profile?.studyDate, serumLeftDate: profile?.clinical?.serumLeftDate || profile?.serumLeftDate, inactivationDate: profile?.clinical?.inactivationDate || profile?.inactivationDate, transplantDate: profile?.transplant?.transplantDate || profile?.transplantDate || patient.transplantDate, donorType: profile?.transplant?.donorType || profile?.donorType })}><Edit className="h-4 w-4 mr-2" /> {t('common.edit')}</Button>
              </CardContent>
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader className="pb-2">
                <CardTitle className="text-md uppercase text-primary font-bold">{t('patients.last_consult_obs')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="p-4 rounded-md bg-muted/30 italic text-sm">
                  {profile?.clinical?.lastConsultObs || profile?.lastConsultObs || "No hay observaciones registradas."}
                </div>
                <div className="mt-4 grid md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="font-bold text-xs uppercase mb-2">{t('patients.history_summary')}</h4>
                    <p className="text-xs text-muted-foreground">{profile?.clinical?.historySummary || profile?.historySummary || "---"}</p>
                  </div>
                  <div>
                    <h4 className="font-bold text-xs uppercase mb-2">{t('patients.advance_directives')}</h4>
                    <p className="text-xs text-muted-foreground">{profile?.clinical?.advanceDirectives || profile?.advanceDirectives || "---"}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="evaluation">
          <PreTransplantStudy 
            patientId={patient.id} 
            patientName={`${patient.firstName} ${patient.lastName}`}
            initialData={profile?.preTransplant} 
            onSave={fetchData} 
          />
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>{t('patients.audit_history_title')}</CardTitle>
              <CardDescription>{t('patients.audit_history_desc')}</CardDescription>
            </CardHeader>
            <CardContent>
              {history.length > 0 ? (
                <div className="space-y-4">
                  {history.map((h, i) => (
                    <div key={i} className="flex gap-4 p-4 border rounded-lg bg-muted/20">
                      <div className="flex-shrink-0 text-muted-foreground">
                        <History className="h-5 w-5" />
                      </div>
                      <div className="flex-1 space-y-1">
                        <div className="flex justify-between items-start">
                          <p className="text-sm font-medium">{t('patients.update_section')} <span className="capitalize">{h.section}</span></p>
                          <span className="text-xs text-muted-foreground font-mono">{new Date(h.ts).toLocaleString()}</span>
                        </div>
                        <div className="text-sm border p-2 rounded bg-background mt-2">
                          <div className="flex justify-between gap-4">
                            <div className="flex-1">
                              <span className="text-xs text-muted-foreground block mb-1">{t('patients.old_values')}</span>
                              <pre className="text-xs bg-red-50 text-red-900 p-1 rounded overflow-x-auto">{JSON.stringify(h.old_value, null, 2)}</pre>
                            </div>
                            <div className="flex-1">
                              <span className="text-xs text-muted-foreground block mb-1">{t('patients.new_values')}</span>
                              <pre className="text-xs bg-green-50 text-green-900 p-1 rounded overflow-x-auto">{JSON.stringify(h.new_value, null, 2)}</pre>
                            </div>
                          </div>
                        </div>
                        <div className="text-xs text-muted-foreground mt-2 flex justify-between">
                          <span>{t('patients.mod_reason')}: <span className="font-medium text-foreground">{h.reason}</span></span>
                          <span>Por: {h.by}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-8">{t('patients.no_history')}</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Dialog Modal covering any section */}
      <Dialog open={!!editSection} onOpenChange={(open) => !open && setEditSection(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="capitalize">{t('patients.edit_modal_title')} {editSection}</DialogTitle>
            <DialogDescription>
              {t('patients.audit_retain_desc')}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4 max-h-[60vh] overflow-y-auto pr-2">
            {editSection === "demographics" && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.names')}</Label>
                    <Input value={editData.patientName || ""} onChange={e => setEditData({ ...editData, patientName: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.document')}</Label>
                    <Input value={editData.patientId || ""} onChange={e => setEditData({ ...editData, patientId: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.dob')}</Label>
                    <Input 
                      type="date" 
                      value={editData.dob || ""} 
                      onChange={e => {
                        const newDob = e.target.value;
                        const age = calculateAgeFromDob(newDob);
                        setEditData({ ...editData, dob: newDob, age });
                      }} 
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.age')}</Label>
                    <Input 
                      type="number" 
                      value={editData.age || ""} 
                      readOnly 
                      className="bg-slate-50 font-bold" 
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.regimen')}</Label>
                    <Select 
                      value={ALL_REGIMEN_VALUES.includes(editData.regimen) ? editData.regimen : (editData.regimen ? "Otro" : "")} 
                      onValueChange={(val) => {
                        if (val === "Otro") {
                          setEditData({ ...editData, regimen: "" }); 
                        } else {
                          setEditData({ ...editData, regimen: val });
                        }
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Seleccione régimen..." />
                      </SelectTrigger>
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
                    {(!ALL_REGIMEN_VALUES.includes(editData.regimen) || (editData.regimen === "" && !ALL_REGIMEN_VALUES.includes(editData.regimen))) && (
                      <Input 
                        className="mt-2" 
                        placeholder="Especifique el régimen..." 
                        value={editData.regimen || ""} 
                        onChange={e => setEditData({ ...editData, regimen: e.target.value })} 
                      />
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.insurer')}</Label>
                    {INSURERS_BY_REGIMEN[editData.regimen] ? (
                      <div className="space-y-2">
                        <Select 
                          value={INSURERS_BY_REGIMEN[editData.regimen].includes(editData.insurer) ? editData.insurer : (editData.insurer ? "Otro" : "")} 
                          onValueChange={(val) => {
                            if (val === "Otro") {
                              setEditData({ ...editData, insurer: "" });
                            } else {
                              setEditData({ ...editData, insurer: val });
                            }
                          }}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Seleccione asegurador..." />
                          </SelectTrigger>
                          <SelectContent>
                            {INSURERS_BY_REGIMEN[editData.regimen].map(eps => (
                              <SelectItem key={eps} value={eps}>{eps}</SelectItem>
                            ))}
                            <SelectSeparator />
                            <SelectItem value="Otro">Otro (Especificar...)</SelectItem>
                          </SelectContent>
                        </Select>
                        {(!INSURERS_BY_REGIMEN[editData.regimen].includes(editData.insurer) || editData.insurer === "") && (
                          <Input 
                            placeholder="Nombre del Asegurador..." 
                            value={editData.insurer || ""} 
                            onChange={e => setEditData({ ...editData, insurer: e.target.value })} 
                          />
                        )}
                      </div>
                    ) : (
                      <Input value={editData.insurer || ""} onChange={e => setEditData({ ...editData, insurer: e.target.value })} />
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.correo') || "Correo"}</Label>
                    <Input value={editData.correo || editData.email || ""} onChange={e => setEditData({ ...editData, correo: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.direccion') || "Dirección"}</Label>
                    <Input value={editData.direccion || editData.address || ""} onChange={e => setEditData({ ...editData, direccion: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.weight')} (kg)</Label>
                    <Input type="number" value={editData.weight || ""} onChange={e => setEditData({ ...editData, weight: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.height')} (cm)</Label>
                    <Input type="number" value={editData.height || ""} onChange={e => setEditData({ ...editData, height: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">{t('patients.phones') || "Teléfonos"}</Label>
                      <Button 
                        type="button" 
                        variant="ghost" 
                        size="sm" 
                        className="h-6 w-6 p-0 text-primary"
                        onClick={() => {
                          const currentPhones = editData.phones || [editData.phone || ""];
                          setEditData({ ...editData, phones: [...currentPhones, ""] });
                        }}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {(editData.phones || [editData.phone || ""]).map((phoneValue: string, idx: number) => (
                        <div key={idx} className="flex gap-2">
                          <Input 
                            value={phoneValue} 
                            onChange={e => {
                              const newPhones = [...(editData.phones || [editData.phone || ""])];
                              newPhones[idx] = e.target.value;
                              setEditData({ 
                                ...editData, 
                                phones: newPhones,
                                phone: idx === 0 ? e.target.value : editData.phone 
                              });
                            }} 
                            className="h-8 text-xs"
                          />
                          {idx > 0 && (
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="h-8 w-8 p-0 text-destructive"
                              onClick={() => {
                                const newPhones = (editData.phones || []).filter((_: any, i: number) => i !== idx);
                                setEditData({ ...editData, phones: newPhones });
                              }}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.sex')}</Label>
                    <Select value={editData.sex || ""} onValueChange={v => setEditData({...editData, sex: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="M">Masculino</SelectItem>
                        <SelectItem value="F">Femenino</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.regional')}</Label>
                    <Input value={editData.regional || ""} onChange={e => setEditData({ ...editData, regional: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.resident')}</Label>
                    <Input value={editData.resident || ""} onChange={e => setEditData({ ...editData, resident: e.target.value })} />
                  </div>
                </div>
              </>
            )}

            {editSection === "immunology" && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.blood_type')}</Label>
                    <Select value={editData.bloodType || ""} onValueChange={v => setEditData({...editData, bloodType: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="O">O</SelectItem>
                        <SelectItem value="A">A</SelectItem>
                        <SelectItem value="B">B</SelectItem>
                        <SelectItem value="AB">AB</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>RH</Label>
                    <Select value={editData.rh || ""} onValueChange={v => setEditData({...editData, rh: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="+">+</SelectItem>
                        <SelectItem value="-">-</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.pra')}</Label>
                    <Input type="number" value={editData.pra || ""} onChange={e => setEditData({ ...editData, pra: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>cPRA</Label>
                    <Input type="number" value={editData.cpra || ""} onChange={e => setEditData({ ...editData, cpra: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-4 col-span-2 mt-2">
                  <HLAInput 
                    value={editData.hla || { a1: "", a2: "", b1: "", b2: "", c1: "", c2: "", dr1: "", dr2: "", dq1: "", dq2: "" }} 
                    onChange={(hla) => setEditData({ ...editData, hla })} 
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1 col-span-2">
                    <Label>{t('patients.serum_left_date')}</Label>
                    <Input type="date" value={editData.serumLeftDate || ""} onChange={e => setEditData({...editData, serumLeftDate: e.target.value})} />
                  </div>
                </div>
              </>
            )}

            {editSection === "clinical" && (
              <>
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="space-y-2 col-span-2">
                    <Label>Fase de Trasplante (Estado)</Label>
                    <Select 
                      value={editData.transplantStatus || "PRE_TRANSPLANT_EVALUATION"} 
                      onValueChange={v => {
                        const updates: any = { transplantStatus: v };
                        if (v.startsWith("POST_TRANSPLANT")) {
                          updates.dialysis = "No aplica";
                          updates.dialysisStatus = false;
                          updates.dialysisStartDate = "";
                        } else if (!editData.dialysis || editData.dialysis === "No aplica") {
                          updates.dialysis = "Activo";
                        }
                        setEditData({...editData, ...updates});
                      }}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PRE_TRANSPLANT_EVALUATION">Pre-Trasplante (Evaluación)</SelectItem>
                        <SelectItem value="ACTIVE_WAITLIST">Lista de Espera Activa (Candidato Activo)</SelectItem>
                        <SelectItem value="TEMPORARILY_INACTIVE_WAITLIST">Lista de Espera Inactiva (Temporal)</SelectItem>
                        <SelectItem value="POST_TRANSPLANT_CHRONIC">Trasplantado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.retransplant')}</Label>
                    <Select value={editData.retransplant ? "SÍ" : "NO"} onValueChange={v => setEditData({...editData, retransplant: v === "SÍ"})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SÍ">Sí</SelectItem>
                        <SelectItem value="NO">No</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.combined_tx_type')}</Label>
                    <Select value={editData.combinedTxType || "No"} onValueChange={v => setEditData({ ...editData, combinedTxType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="No">No</SelectItem>
                        <SelectItem value="Riñón/Páncreas">Riñón/Páncreas</SelectItem>
                        <SelectItem value="Riñón/Corazón">Riñón/Corazón</SelectItem>
                        <SelectItem value="Riñón/Hígado">Riñón/Hígado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {patient.transplantStatus?.includes("POST_TRANSPLANT") && (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Fecha Trasplante</Label>
                      <Input type="date" value={editData.transplantDate || ""} onChange={e => setEditData({ ...editData, transplantDate: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label>Donor Type</Label>
                      <Select value={editData.donorType || "DECEASED"} onValueChange={v => setEditData({...editData, donorType: v})}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="DECEASED">Cadáver</SelectItem>
                          <SelectItem value="LIVING">Vivo</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.entry_date')}</Label>
                    <Input type="date" value={editData.entryDate || ""} onChange={e => setEditData({ ...editData, entryDate: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.medical_board_date')}</Label>
                    <Input type="date" value={editData.medicalBoardDate || ""} onChange={e => setEditData({ ...editData, medicalBoardDate: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.dialysis')}</Label>
                    <Select 
                      value={editData.dialysis || (editData.transplantStatus?.startsWith("POST_TRANSPLANT") ? "No aplica" : "Activo")} 
                      onValueChange={v => {
                        const updates: any = { dialysis: v, dialysisStatus: v === "Activo" };
                        if (v === "Nefroprotección" || v === "No aplica") {
                          updates.dialysisStartDate = "";
                        }
                        setEditData({...editData, ...updates});
                      }}
                      disabled={editData.transplantStatus?.startsWith("POST_TRANSPLANT")}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {editData.transplantStatus?.startsWith("POST_TRANSPLANT") ? (
                          <SelectItem value="No aplica">{t('appointments.dialysis_na')}</SelectItem>
                        ) : (
                          <>
                            <SelectItem value="Activo">{t('appointments.dialysis_active', 'Activo')}</SelectItem>
                            <SelectItem value="Nefroprotección">{t('appointments.dialysis_nephroprotection', 'Nefroprotección')}</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.dialysis_start_date')}</Label>
                    <Input 
                      type="date" 
                      value={editData.dialysisStartDate || ""} 
                      onChange={e => setEditData({ ...editData, dialysisStartDate: e.target.value })} 
                      disabled={editData.dialysis === "Nefroprotección" || editData.dialysis === "No aplica" || editData.transplantStatus?.startsWith("POST_TRANSPLANT")}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.revision_date')}</Label>
                    <Input type="date" value={editData.revisionDate || ""} onChange={e => setEditData({ ...editData, revisionDate: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.last_consult_date')}</Label>
                    <Input type="date" value={editData.lastConsultDate || ""} onChange={e => setEditData({ ...editData, lastConsultDate: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.next_consult_date')}</Label>
                    <Input type="date" value={editData.nextConsultDate || ""} onChange={e => setEditData({ ...editData, nextConsultDate: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.surgery_consult')}</Label>
                    <Input value={editData.surgeryConsult || ""} onChange={e => setEditData({ ...editData, surgeryConsult: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.study_date')}</Label>
                    <Input type="date" value={editData.studyDate || ""} onChange={e => setEditData({ ...editData, studyDate: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.covid_vaccine_date')}</Label>
                    <Input type="date" value={editData.covidVaccineDate || ""} onChange={e => setEditData({ ...editData, covidVaccineDate: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.serum_left_date')}</Label>
                    <Input type="date" value={editData.serumLeftDate || ""} onChange={e => setEditData({ ...editData, serumLeftDate: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.inactivation_date')}</Label>
                    <Input type="date" value={editData.inactivationDate || ""} onChange={e => setEditData({ ...editData, inactivationDate: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-2">
                   <Label>{t('patients.last_consult_obs')}</Label>
                   <Textarea value={editData.lastConsultObs || ""} onChange={e => setEditData({...editData, lastConsultObs: e.target.value})} />
                </div>
                <div className="space-y-2">
                   <Label>{t('patients.history_summary')}</Label>
                   <Textarea value={editData.historySummary || ""} onChange={e => setEditData({...editData, historySummary: e.target.value})} />
                </div>
                <div className="space-y-2">
                   <Label>{t('patients.advance_directives')}</Label>
                   <Textarea value={editData.advanceDirectives || ""} onChange={e => setEditData({...editData, advanceDirectives: e.target.value})} />
                </div>
              </>
            )}

            <div className="space-y-2 pt-4 border-t mt-2">
              <Label htmlFor="reason">{t('patients.mod_reason')}</Label>
              <Textarea id="reason" placeholder={t('patients.reason_placeholder')} value={editReason} onChange={e => setEditReason(e.target.value)} required />
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditSection(null)}>{t('common.cancel')}</Button>
            <Button onClick={() => handleSaveSection(editSection!)} disabled={isSubmitting || !editReason}>
              {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t('common.saving')}</> : <><Save className="mr-2 h-4 w-4" /> {t('common.save_audit')}</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
