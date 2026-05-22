import { useState, useEffect, FormEvent } from "react";
import { useParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Edit, Activity, CalendarDays, FlaskConical, Stethoscope, AlertTriangle, Save, Loader2, History, Plus, Trash2, X, CheckCircle, Clock, Users, FileText, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { sendEmail } from "@/services/gmailService";
import { googleSignIn, getAccessToken } from "@/services/auth";
import { PreTransplantStudy } from "./PreTransplantStudy";

import { Patient as PatientDetails, PatientTimelineEvent } from "@/types";

export function PatientDetail() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const [patient, setPatient] = useState<PatientDetails | null>(null);
  const [timeline, setTimeline] = useState<PatientTimelineEvent[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit State
  const [editSection, setEditSection] = useState<string | null>(null);
  const [editData, setEditData] = useState<any>({});
  const [editReason, setEditReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  useEffect(() => {
    fetchData();
  }, [id]);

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
    setLoading(true);
    try {
      const [patientRes, timelineRes, profileRes, historyRes, alertsRes] = await Promise.all([
        fetch(`/api/patients/${id}`),
        fetch(`/api/patients/${id}/timeline`),
        fetch(`/api/patients/${id}/profile`),
        fetch(`/api/patients/${id}/history`),
        fetch(`/api/patients/${id}/alerts`)
      ]);

      if (!patientRes.ok) {
        setPatient(null);
        setLoading(false);
        return;
      }

      setPatient(await patientRes.json());
      const tl = await timelineRes.json();
      setTimeline(tl.timeline);
      setProfile(await profileRes.json());
      setHistory(await historyRes.json());
      setAlerts(await alertsRes.json());
    } catch (err) {
      console.error(err);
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
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/patients/${id}/profile/${section}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: editData, reason: editReason, actor: "Current User" })
      });
      if (res.ok) {
        await fetchData();
        setEditSection(null);
        setEditData({});
        setEditReason("");
      }
    } catch (e) {
      console.error(e);
    }
    setIsSubmitting(false);
  };

  const startEdit = (section: string, data: any) => {
    setEditSection(section);
    setEditData({ ...data });
    setEditReason("");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" nativeButton={false} render={<Link to="/patients" />}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h2 className="text-2xl font-bold tracking-tight">{patient.lastName}, {patient.firstName}</h2>
          <p className="text-muted-foreground">{patient.mrn} • {patient.id}</p>
        </div>
        <Badge variant={patient.transplantStatus.includes("POST_TRANSPLANT") ? "default" : "secondary"} className="text-sm px-3 py-1">
          {t(`patients.status_values.${patient.transplantStatus}`, patient.transplantStatus.replace(/_/g, " "))}
        </Badge>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="overview">{t('patients.overview_timeline')}</TabsTrigger>
          <TabsTrigger value="profile">{t('patients.full_profile')}</TabsTrigger>
          <TabsTrigger value="evaluation">{t('patients.evaluation_checklist')}</TabsTrigger>
          <TabsTrigger value="history">{t('patients.edit_history')}</TabsTrigger>
        </TabsList>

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
                    <Button variant="ghost" size="icon" onClick={() => startEdit("demographics", { patientName: patient.patientName, patientId: profile?.document || patient.patientId || patient.id, dob: profile?.demographics?.dob || profile?.dob || patient.dob, age: profile?.demographics?.age || profile?.age, regimen: profile?.clinical?.regimen || profile?.regimen || patient.regimen, phone: profile?.contact?.phone || profile?.phone || patient.phone, weight: profile?.demographics?.weight || profile?.weight, height: profile?.demographics?.height || profile?.height, insurer: profile?.clinical?.insurer || profile?.insurer || patient.insurer, regional: profile?.clinical?.regional || profile?.regional || patient.regional, resident: profile?.clinical?.resident || profile?.resident, sex: profile?.demographics?.sex || patient.sex })}><Edit className="h-4 w-4" /></Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="text-muted-foreground">{t('patients.dob')}</div>
                    <div className="font-medium">{profile?.demographics?.dob || patient.dob}</div>
                    <div className="text-muted-foreground">{t('patients.sex')}</div>
                    <div className="font-medium">{profile?.demographics?.sex || patient.sex}</div>
                    <div className="text-muted-foreground">{t('patients.phone_primary')}</div>
                    <div className="font-medium">{profile?.contact?.phone || patient.phone}</div>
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
                       <div className="font-bold">{patient.waitTimeDays || 0} Días</div>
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
                <CardHeader>
                  <CardTitle>{t('patients.timeline')}</CardTitle>
                  <CardDescription>{t('patients.longitudinal_desc')}</CardDescription>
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
                            <h4 className="font-bold text-sm tracking-tight">{event.title}</h4>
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
                  <div className="text-muted-foreground">{t('patients.phone')}</div>
                  <div className="font-medium">{profile?.contact?.phone || profile?.phone || patient.phone}</div>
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
                <Button variant="outline" className="w-full mt-2" size="sm" onClick={() => startEdit("demographics", { patientName: patient.patientName, patientId: profile?.document || patient.patientId || patient.id, dob: profile?.demographics?.dob || profile?.dob || patient.dob, age: profile?.demographics?.age || profile?.age, regimen: profile?.clinical?.regimen || profile?.regimen || patient.regimen, phone: profile?.contact?.phone || profile?.phone || patient.phone, weight: profile?.demographics?.weight || profile?.weight, height: profile?.demographics?.height || profile?.height, insurer: profile?.clinical?.insurer || profile?.insurer || patient.insurer, regional: profile?.clinical?.regional || profile?.regional || patient.regional, resident: profile?.clinical?.resident || profile?.resident, sex: profile?.demographics?.sex || patient.sex })}><Edit className="h-4 w-4 mr-2" /> {t('common.edit')}</Button>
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
                      <div className="font-medium">{profile?.clinical?.entryDate || profile?.entryDate || patient.entryDate}</div>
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
                  <div className="font-medium">{profile?.clinical?.lastConsultDate || profile?.lastConsultDate}</div>
                  <div className="text-muted-foreground">{t('patients.next_consult_date')}</div>
                  <div className="font-medium">{profile?.clinical?.nextConsultDate || profile?.nextConsultDate || profile?.next_consult_date}</div>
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
                    <Input type="date" value={editData.dob || ""} onChange={e => setEditData({ ...editData, dob: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.age')}</Label>
                    <Input type="number" value={editData.age || ""} onChange={e => setEditData({ ...editData, age: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('patients.regimen')}</Label>
                    <Input value={editData.regimen || ""} onChange={e => setEditData({ ...editData, regimen: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.phone')}</Label>
                    <Input value={editData.phone || ""} onChange={e => setEditData({ ...editData, phone: e.target.value })} />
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
                    <Label>{t('patients.sex')}</Label>
                    <Select value={editData.sex || ""} onValueChange={v => setEditData({...editData, sex: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="M">Masculino</SelectItem>
                        <SelectItem value="F">Femenino</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.insurer')}</Label>
                    <Input value={editData.insurer || ""} onChange={e => setEditData({ ...editData, insurer: e.target.value })} />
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
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1"><Label>HLA A</Label>
                    <div className="flex gap-1">
                      <Input placeholder="1" value={editData.hla?.a1 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), a1: e.target.value}})} />
                      <Input placeholder="2" value={editData.hla?.a2 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), a2: e.target.value}})} />
                    </div>
                  </div>
                  <div className="space-y-1"><Label>HLA B</Label>
                    <div className="flex gap-1">
                      <Input placeholder="1" value={editData.hla?.b1 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), b1: e.target.value}})} />
                      <Input placeholder="2" value={editData.hla?.b2 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), b2: e.target.value}})} />
                    </div>
                  </div>
                  <div className="space-y-1"><Label>HLA C</Label>
                    <div className="flex gap-1">
                      <Input placeholder="1" value={editData.hla?.c1 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), c1: e.target.value}})} />
                      <Input placeholder="2" value={editData.hla?.c2 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), c2: e.target.value}})} />
                    </div>
                  </div>
                  <div className="space-y-1"><Label>HLA DR</Label>
                    <div className="flex gap-1">
                      <Input placeholder="1" value={editData.hla?.dr1 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), dr1: e.target.value}})} />
                      <Input placeholder="2" value={editData.hla?.dr2 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), dr2: e.target.value}})} />
                    </div>
                  </div>
                  <div className="space-y-1"><Label>HLA DQ</Label>
                    <div className="flex gap-1">
                      <Input placeholder="1" value={editData.hla?.dq1 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), dq1: e.target.value}})} />
                      <Input placeholder="2" value={editData.hla?.dq2 || ""} onChange={e => setEditData({...editData, hla: {...(editData.hla || {}), dq2: e.target.value}})} />
                    </div>
                  </div>
                  <div className="space-y-1">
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
                    <Select value={editData.transplantStatus || "PRE_TRANSPLANT_EVALUATION"} onValueChange={v => setEditData({...editData, transplantStatus: v})}>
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
                    <Select value={editData.dialysis || "No"} onValueChange={v => setEditData({...editData, dialysis: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SÍ">Sí</SelectItem>
                        <SelectItem value="NO">No</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t('patients.dialysis_start_date')}</Label>
                    <Input type="date" value={editData.dialysisStartDate || ""} onChange={e => setEditData({ ...editData, dialysisStartDate: e.target.value })} />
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
