import { useState, useEffect, FormEvent } from "react";
import { Plus, Calendar as CalendarIcon, Clock, CheckCircle2, AlertCircle, Video, UserMinus, BarChart3, ListFilter, MapPin, Upload, FileSpreadsheet, Loader2, MessageSquare, Sliders, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, dateFnsLocalizer, Views } from 'react-big-calendar';
import { format } from 'date-fns/format';
import { parse } from 'date-fns/parse';
import { startOfWeek } from 'date-fns/startOfWeek';
import { getDay } from 'date-fns/getDay';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { initAuth, googleSignIn, getAccessToken } from '../lib/googleAuth';
import { usePatients } from "@/contexts/PatientContext";

import { PatientCombobox } from "./PatientCombobox";

const locales = {
  'es': {} 
};
import { es } from 'date-fns/locale/es';
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { locale: es }),
  getDay,
  locales: {
    'es': es
  }
});

export function Appointments() {
  const { t, i18n } = useTranslation();
  const { patients } = usePatients();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>({});
  const [loading, setLoading] = useState(true);

  // Registration state
  const [quickSchOpen, setQuickSchOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [editAptOpen, setEditAptOpen] = useState(false);
  const [editingApt, setEditingApt] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [isCalendarConnected, setIsCalendarConnected] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [doctors, setDoctors] = useState<string[]>(["Dr. Peña", "Dra. Parra", "Dr. Gelvez"]);
  const [quickProvider, setQuickProvider] = useState<string>("");
  const [quickType, setQuickType] = useState<string>("FOLLOWUP");

  // Chat client states
  const [chatMessages, setChatMessages] = useState<any[]>([
    { role: 'model', text: '¡Hola, Enfermera Sandra! Soy el Asistente de Citas de Trasplante. Te puedo ayudar a buscar un paciente, ver los días disponibles de un doctor o registrar una nueva cita de manera directa. ¿Con qué paciente o doctor deseas comenzar?' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [recognition, setRecognition] = useState<any>(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  // Initialize Speech Recognition
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.lang = "es-CO";
      rec.interimResults = false;

      rec.onstart = () => {
        setIsListening(true);
      };

      rec.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setChatInput(prev => {
          const prefix = prev ? prev + " " : "";
          return prefix + transcript;
        });
      };

      rec.onerror = (e: any) => {
        console.error("Speech recognition error:", e);
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      setRecognition(rec);
    }
  }, []);

  const toggleListening = () => {
    if (!recognition) {
      setChatMessages(prev => [...prev, { role: 'model', text: 'El reconocimiento de voz no está soportado en este navegador. Te recomendamos usar Google Chrome.' }]);
      return;
    }
    if (isListening) {
      recognition.stop();
    } else {
      try {
        recognition.start();
      } catch (e) {
        console.error(e);
      }
    }
  };

  const speakText = (text: string) => {
    if (!ttsEnabled) return;
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const cleanText = text.replace(/[*#_`~\-:*()]/g, " ").slice(0, 320);
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = "es-CO";
      window.speechSynthesis.speak(utterance);
    }
  };

  // Doctor schedules config states
  const [docSchedules, setDocSchedules] = useState<Record<string, any>>({});
  const [activeConfigDoc, setActiveConfigDoc] = useState('Dr. Peña');

  const isNephrologist = (p: string) => {
    return doctors.some(d => d.trim().toLowerCase() === (p || "").trim().toLowerCase());
  };

  useEffect(() => {
    fetch('/api/settings').then(res => res.json()).then(data => {
      if (data.nephrologists) {
        setDoctors(data.nephrologists);
        if (data.nephrologists.length > 0) {
          setQuickProvider(data.nephrologists[0]);
          setActiveConfigDoc(data.nephrologists[0]);
        }
      }
      if (data.doctorSchedules) {
        setDocSchedules(data.doctorSchedules);
      }
    }).catch(e => console.error("Error loading settings:", e));
  }, []);

  useEffect(() => {
    if (quickSchOpen) {
      setQuickProvider(doctors[0] || "");
      setQuickType("FOLLOWUP");
    }
  }, [quickSchOpen, doctors]);

  const fetchAppointments = () => {
    setLoading(true);
    Promise.all([
      fetch('/api/appointments').then(res => res.json()),
      fetch('/api/appointments/analytics').then(res => res.json())
    ]).then(([aptData, statsData]) => {
      setAppointments(aptData.data);
      setAnalytics(statsData);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  };

  useEffect(() => {
    fetchAppointments();
    
    // Auth Init
    initAuth(
      (_user, _token) => setIsCalendarConnected(true),
      () => setIsCalendarConnected(false)
    );
  }, []);

  const handleConnectCalendar = async () => {
    try {
      const res = await googleSignIn();
      if (res?.accessToken) {
        setIsCalendarConnected(true);
        setSuccessMsg("Calendario de Google conectado exitosamente.");
        setTimeout(() => setSuccessMsg(""), 3000);
      }
    } catch (e) {
      console.error(e);
      alert("No se pudo conectar el calendario.");
    }
  };

  const handleQuickSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const formData = new FormData(e.target as HTMLFormElement);
      const res = await fetch("/api/appointments", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: formData.get("patient_id"),
          date: formData.get("apt_date"),
          time: formData.get("apt_time"),
          type: quickType,
          provider: quickProvider || (doctors[0] || "Dr. Peña")
        })
      });
      const data = await res.json();
      setSuccessMsg(data.message);
      
      setTimeout(() => {
        setIsSubmitting(false);
        setQuickSchOpen(false);
        setSelectedPatientId("");
        fetchAppointments();
        setTimeout(() => setSuccessMsg(""), 3000);
      }, 500);
    } catch (err) {
      console.error(err);
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/appointments/${editingApt.id}`, { 
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingApt)
      });
      const data = await res.json();
      setSuccessMsg(data.message);

      // Simulate sending n8n webhook
      if (editingApt.status === "Canceled" || editingApt.status === "Scheduled" || editingApt.status === "Confirmed") {
         console.log(`[n8n Webhook Triggered] Appointment ${editingApt.status} for ${editingApt.patientId}`);
      }
      
      setTimeout(() => {
        setIsSubmitting(false);
        setEditAptOpen(false);
        setEditingApt(null);
        fetchAppointments();
        setTimeout(() => setSuccessMsg(""), 3000);
      }, 500);
    } catch (err) {
      console.error(err);
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("¿Está seguro de eliminar esta cita?")) return;
    try {
      const res = await fetch(`/api/appointments/${id}`, { method: "DELETE" });
      const data = await res.json();
      setSuccessMsg(data.message);
      
      // Simulate n8n cancellation trigger
      console.log(`[n8n Webhook Triggered] Appointment Cancelled for ID ${id}`);

      fetchAppointments();
      setTimeout(() => setSuccessMsg(""), 3000);
      setEditAptOpen(false);
    } catch (err) {
      console.error(err);
    }
  };

  const handleBulkUpload = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/appointments/bulk", { method: "POST" });
      const data = await res.json();
      setSuccessMsg(data.message);
      
      setTimeout(() => {
        setIsSubmitting(false);
        setBulkUploadOpen(false);
        fetchAppointments();
        setTimeout(() => setSuccessMsg(""), 3000);
      }, 800);
    } catch (err) {
      console.error(err);
      setIsSubmitting(false);
    }
  };

  const handleSendChatMessage = async () => {
    if (!chatInput.trim() || chatLoading) return;
    const userText = chatInput;
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', text: userText }]);
    setChatLoading(true);

    try {
      const res = await fetch("/api/appointments/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText,
          history: chatMessages
        })
      });
      const data = await res.json();
      if (res.ok) {
        const reply = data.text || 'Sin respuesta del asistente.';
        setChatMessages(prev => [...prev, { role: 'model', text: reply }]);
        speakText(reply);
        fetchAppointments();
      } else {
        setChatMessages(prev => [...prev, { role: 'model', text: `Error: ${data.error || 'No se pudo procesar.'}` }]);
      }
    } catch (err) {
      console.error(err);
      setChatMessages(prev => [...prev, { role: 'model', text: 'Error de red al conectar con el asistente.' }]);
    } finally {
      setChatLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Confirmed':
        return <Badge variant="outline" className="text-green-600 bg-green-50 border-green-200"><CheckCircle2 className="h-3 w-3 mr-1" /> {status}</Badge>;
      case 'Unconfirmed':
      case 'Scheduled':
        return <Badge variant="outline" className="text-amber-600 bg-amber-50 border-amber-200"><Clock className="h-3 w-3 mr-1" /> {status}</Badge>;
      case 'No-Show':
        return <Badge variant="destructive"><UserMinus className="h-3 w-3 mr-1" /> {status}</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getModalityIcon = (modality: string) => {
    if (modality === 'Telemedicine') {
      return <Video className="h-4 w-4 text-blue-500" />;
    }
    return <MapPin className="h-4 w-4 text-muted-foreground" />;
  };

  return (
    <div className="space-y-6">
      {successMsg && (
        <div className="bg-green-100 border border-green-200 text-green-800 px-4 py-3 rounded-md flex justify-between items-center text-sm font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            {successMsg}
          </div>
        </div>
      )}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t('appointments.title')}</h2>
          <p className="text-muted-foreground">{t('appointments.desc')}</p>
        </div>
        <div className="flex items-center gap-2">
          {isCalendarConnected ? (
             <Button variant="outline" className="flex items-center gap-2 border-green-500 text-green-600 bg-green-50">
               <CheckCircle2 className="h-4 w-4" />
               n8n / Calendar Activo
             </Button>
          ) : (
            <Button variant="secondary" className="flex items-center gap-2" onClick={handleConnectCalendar}>
               <CalendarIcon className="h-4 w-4 text-blue-500" />
               Vincular Calendar / n8n
            </Button>
          )}

          <Dialog open={bulkUploadOpen} onOpenChange={setBulkUploadOpen}>
            <DialogTrigger
              render={
                <Button variant="outline" className="flex items-center gap-2">
                  <Upload className="h-4 w-4" />
                  {t('appointments.bulk_import')}
                </Button>
              }
            />
            <DialogContent className="sm:max-w-[425px]">
              <form onSubmit={handleBulkUpload}>
                <DialogHeader>
                  <DialogTitle>{t('appointments.bulk_title')}</DialogTitle>
                  <DialogDescription>
                    {t('appointments.bulk_desc')}
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-muted-foreground/25 rounded-lg p-10 bg-muted/50">
                    <FileSpreadsheet className="h-10 w-10 text-muted-foreground mb-4" />
                    <p className="text-sm font-medium text-center">{t('appointments.drag_drop')}</p>
                    <p className="text-xs text-muted-foreground text-center mt-1">{t('appointments.click_browse')}</p>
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

          <Dialog open={quickSchOpen} onOpenChange={setQuickSchOpen}>
            <DialogTrigger
              render={
                <Button className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  {t('appointments.quick_schedule')}
                </Button>
              }
            />
            <DialogContent className="sm:max-w-[425px]">
              <form onSubmit={handleQuickSchedule}>
                <DialogHeader>
                  <DialogTitle>{t('appointments.rapid_sch_title')}</DialogTitle>
                  <DialogDescription>
                    {t('appointments.rapid_sch_desc')}
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="patient_id">{t('appointments.patient_id_label')}</Label>
                    <input type="hidden" name="patient_id" value={selectedPatientId} required />
                    <PatientCombobox 
                      patients={patients} 
                      value={selectedPatientId} 
                      onChange={setSelectedPatientId} 
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="apt_date">{t('common.date')}</Label>
                      <Input name="apt_date" id="apt_date" type="date" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="apt_time">{t('common.time')}</Label>
                      <Input name="apt_time" id="apt_time" type="time" required />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="apt_type">{t('appointments.apt_type_label')}</Label>
                    <Select value={quickType} onValueChange={setQuickType}>
                      <SelectTrigger>
                        <SelectValue placeholder={t('common.select')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EVAL">{t('appointments.eval')}</SelectItem>
                        <SelectItem value="FOLLOWUP">{t('appointments.followup')}</SelectItem>
                        <SelectItem value="COORD">{t('appointments.coord')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="provider">{t('appointments.provider')}</Label>
                    <Select value={quickProvider} onValueChange={setQuickProvider}>
                      <SelectTrigger>
                        <SelectValue placeholder={t('common.select')} />
                      </SelectTrigger>
                      <SelectContent>
                        {doctors.map(doc => (
                          <SelectItem key={doc} value={doc}>{doc}</SelectItem>
                        ))}
                        <SelectItem value="Nursing Staff">Enfermería</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t('common.saving')}</> : t('appointments.schedule_btn')}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Tabs defaultValue="dashboard" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="dashboard" className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4" />
            {t('appointments.dashboard')}
          </TabsTrigger>
          <TabsTrigger value="list" className="flex items-center gap-2">
            <ListFilter className="h-4 w-4" />
            {t('appointments.list')}
          </TabsTrigger>
          <TabsTrigger value="calendar" className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4" />
            {t('appointments.calendar')}
          </TabsTrigger>
          <TabsTrigger value="assistant" className="flex items-center gap-2 text-indigo-700 bg-indigo-50/50">
            <MessageSquare className="h-4 w-4 text-indigo-500" />
            Asistente Virtual Tx
          </TabsTrigger>
          <TabsTrigger value="settings" className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-slate-500" />
            Franjas de Atención
          </TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{t('appointments.total_scheduled')}</CardTitle>
                <CalendarIcon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{analytics.total || 0}</div>
                <p className="text-xs text-muted-foreground">{t('appointments.next_30_days')}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{t('appointments.confirmation_rate')}</CardTitle>
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{analytics.confirmationRate || '0%'}</div>
                <p className="text-xs text-muted-foreground">{t('appointments.reminders_on')}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{t('appointments.no_show_rate')}</CardTitle>
                <UserMinus className="h-4 w-4 text-destructive" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{analytics.noShowRate || '0%'}</div>
                <p className="text-xs text-muted-foreground">{t('appointments.nursing_intervention')}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{t('appointments.overdue')}</CardTitle>
                <AlertCircle className="h-4 w-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{analytics.overdueFollowUps || 0}</div>
                <p className="text-xs text-muted-foreground">{t('appointments.kdigo_deviation')}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t('appointments.workflow_events')}</CardTitle>
              <CardDescription>{t('appointments.operational_agenda')}</CardDescription>
            </CardHeader>
            <CardContent>
               <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('appointments.date')}</TableHead>
                    <TableHead>{t('appointments.patient')}</TableHead>
                    <TableHead>{t('appointments.provider')}</TableHead>
                    <TableHead>{t('appointments.type')}</TableHead>
                    <TableHead>{t('appointments.status')}</TableHead>
                    <TableHead className="text-right">{t('appointments.actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {appointments.slice(0, 5).map((apt) => (
                    <TableRow key={apt.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <CalendarIcon className="h-3 w-3 text-muted-foreground" />
                          <span>{apt.date}</span>
                          <span className="text-muted-foreground ml-1">{apt.time}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">
                          <Link to={`/patients/${apt.patientId}`} className="hover:underline text-primary">
                            {apt.patientName}
                          </Link>
                        </div>
                        <div className="text-xs text-muted-foreground">{apt.patientId}</div>
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="font-semibold text-slate-800">{apt.provider}</span>
                          {isNephrologist(apt.provider) ? (
                            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] py-0 px-1.5 font-bold flex items-center gap-0.5 whitespace-nowrap">
                              <span className="h-1 w-1 rounded-full bg-blue-500 animate-pulse" />
                              {i18n.language === 'es' ? 'Nefrólogo Tx' : 'Tx Nephrologist'}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] py-0 px-1.5 font-normal whitespace-nowrap">
                              {i18n.language === 'es' ? 'Soporte Clínico' : 'Clinical Support'}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 text-sm">
                          {getModalityIcon(apt.modality)}
                          {apt.type}
                        </div>
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(apt.status)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => { setEditingApt(apt); setEditAptOpen(true); }}>
                           <Clock className="w-3 h-3 mr-1" />
                           {t('appointments.manage')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {loading && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">{t('common.loading')}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="list" className="space-y-4">
          <Card>
            <CardHeader className="sr-only">
              <CardTitle>All Appointments</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('appointments.date')}</TableHead>
                    <TableHead>{t('appointments.patient')}</TableHead>
                    <TableHead>{t('appointments.provider')}</TableHead>
                    <TableHead>{t('appointments.type')}</TableHead>
                    <TableHead>{t('appointments.status')}</TableHead>
                    <TableHead className="text-right">{t('appointments.actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {appointments.map((apt) => (
                    <TableRow key={apt.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <CalendarIcon className="h-3 w-3 text-muted-foreground" />
                          <span>{apt.date}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <Clock className="h-3 w-3 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">{apt.time}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">
                          <Link to={`/patients/${apt.patientId}`} className="hover:underline text-primary">
                            {apt.patientName}
                          </Link>
                        </div>
                        <div className="text-xs text-muted-foreground">{apt.patientId}</div>
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="font-semibold text-slate-800">{apt.provider}</span>
                          {isNephrologist(apt.provider) ? (
                            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] py-0 px-1.5 font-bold flex items-center gap-0.5 whitespace-nowrap">
                              <span className="h-1 w-1 rounded-full bg-blue-500 animate-pulse" />
                              {i18n.language === 'es' ? 'Nefrólogo Tx' : 'Tx Nephrologist'}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] py-0 px-1.5 font-normal whitespace-nowrap">
                              {i18n.language === 'es' ? 'Soporte Clínico' : 'Clinical Support'}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 text-sm">
                          {getModalityIcon(apt.modality)}
                          {apt.type}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {apt.remindersSent > 0 ? `${apt.remindersSent} ${t('appointments.reminders_sent')}` : t('appointments.no_reminders')}
                        </div>
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(apt.status)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => { setEditingApt(apt); setEditAptOpen(true); }}>{t('appointments.manage')}</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {loading && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Loading...</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="calendar" className="p-4 h-[600px] border rounded-md bg-white mt-4">
          <Calendar
            localizer={localizer}
            events={appointments.map(apt => {
              const start = new Date(`${apt.date}T${apt.time}`);
              const end = new Date(start.getTime() + 60 * 60 * 1000); // 1 hour
              return {
                title: `${apt.patientName} - ${apt.type}`,
                start,
                end,
                allDay: false,
                resource: apt
              };
            })}
            startAccessor="start"
            endAccessor="end"
            style={{ height: '100%' }}
            messages={{
              next: "Siguiente",
              previous: "Anterior",
              today: "Hoy",
              month: "Mes",
              week: "Semana",
              day: "Día"
            }}
            onSelectEvent={(event) => {
              setEditingApt(event.resource);
              setEditAptOpen(true);
            }}
          />
        </TabsContent>

        <TabsContent value="assistant" className="space-y-4">
          <div className="grid md:grid-cols-3 gap-4">
            {/* Chat Interface */}
            <Card className="md:col-span-2 border-slate-200 flex flex-col h-[520px]">
              <CardHeader className="border-b py-3 bg-indigo-50/30">
                <div className="flex justify-between items-center bg-transparent">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center border border-indigo-200">
                      <MessageSquare className="h-4 w-4 text-indigo-600" />
                    </div>
                    <div>
                      <CardTitle className="text-sm font-semibold text-slate-800">Citas con Agente Conversacional</CardTitle>
                      <CardDescription className="text-xs">Rol: Sandra Tobón / Postrasplante</CardDescription>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const nextTTS = !ttsEnabled;
                        setTtsEnabled(nextTTS);
                        if (nextTTS) {
                          speakText("Lectura por voz activada.");
                        } else {
                          window.speechSynthesis.cancel();
                        }
                      }}
                      title={ttsEnabled ? "Desactivar lectura de respuestas" : "Activar lectura de respuestas"}
                      className={`h-8 px-2.5 flex items-center gap-1.5 transition-all text-xs border rounded-md ${
                        ttsEnabled 
                          ? "text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100/80" 
                          : "text-slate-500 bg-slate-100/80 border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      {ttsEnabled ? (
                        <>
                          <Volume2 className="h-3.5 w-3.5 text-emerald-600 animate-pulse" />
                          <span className="font-semibold">Voz ON</span>
                        </>
                      ) : (
                        <>
                          <VolumeX className="h-3.5 w-3.5 text-slate-500" />
                          <span className="font-semibold">Voz OFF</span>
                        </>
                      )}
                    </Button>
                    <Badge variant="outline" className="text-indigo-600 bg-indigo-50 border-indigo-200 font-bold animate-pulse">Agente Activo</Badge>
                  </div>
                </div>
              </CardHeader>
              
              <CardContent className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`p-3 rounded-lg max-w-[85%] text-sm leading-relaxed ${
                        msg.role === "user"
                          ? "bg-indigo-600 text-white font-medium shadow-sm rounded-br-none"
                          : "bg-white text-slate-800 border border-slate-200 rounded-bl-none shadow-xs"
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="p-3 rounded-lg bg-white border text-slate-400 text-xs flex items-center gap-2 shadow-xs">
                      <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
                      Procesando instrucciones clínicas del chatbot...
                    </div>
                  </div>
                )}
              </CardContent>

              <div className="p-3 border-t bg-slate-50 flex gap-2 items-center">
                <Button
                  type="button"
                  variant={isListening ? "destructive" : "secondary"}
                  size="icon"
                  className={`h-10 w-10 shrink-0 border relative transition-all ${
                    isListening 
                      ? "animate-pulse bg-rose-600 text-white hover:bg-rose-700 border-rose-300" 
                      : "bg-indigo-50 hover:bg-indigo-100 hover:text-indigo-700 text-indigo-600 border-indigo-200"
                  }`}
                  onClick={toggleListening}
                  title={isListening ? "Detener dictado por voz" : "Dictar instrucción médica con el micrófono"}
                >
                  {isListening ? (
                    <Mic className="h-5 w-5 text-white" />
                  ) : (
                    <Mic className="h-5 w-5" />
                  )}
                  {isListening && (
                    <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-rose-500 border-2 border-white animate-ping" />
                  )}
                </Button>

                <Input
                  placeholder={
                    isListening 
                      ? "🎙️ Escuchando... Habla ahora con claridad..." 
                      : "Escribe o presiona el micrófono para dictar..."
                  }
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      handleSendChatMessage();
                    }
                  }}
                  className={`flex-1 bg-white text-sm transition-all h-10 ${
                    isListening 
                      ? "border-rose-400 focus-visible:ring-rose-500 bg-red-50/20 text-rose-900 font-medium placeholder-rose-400" 
                      : ""
                  }`}
                />
                <Button
                  onClick={handleSendChatMessage}
                  variant="default"
                  className="bg-indigo-600 hover:bg-indigo-700 font-semibold text-white h-10 px-4"
                  disabled={chatLoading}
                >
                  Enviar
                </Button>
              </div>
            </Card>

            {/* Guidance & Quick actions */}
            <Card className="border-slate-200 pb-4 h-[520px] flex flex-col justify-between">
              <div>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4 text-indigo-500" />
                    ¿Cómo funciona el Agente?
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-xs text-slate-600 leading-relaxed">
                  <p>
                    Este asistente utiliza un modelo de inteligencia artificial de Gemini conectado de forma directa a la base de datos clínica para facilitar la asignación de consultas.
                  </p>
                  <div className="p-3 bg-amber-50 rounded border border-amber-100 text-amber-950 font-medium font-sans">
                    🎯 El sistema asume el rol de la <strong>Enfermera Sandra Tobón / Postrasplante</strong> para programar los controles de nefrología clínica.
                  </div>
                  <div className="space-y-1.5 mt-4">
                    <span className="font-semibold text-slate-700 block text-[11px]">Sugerencias de uso rápido:</span>
                    <ul className="list-disc pl-4 space-y-2">
                      <li>
                        <button
                          onClick={() => setChatInput("Busca al paciente Garcia")}
                          className="text-indigo-600 hover:underline text-left text-[11px]"
                        >
                          "Busca al paciente Garcia"
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => setChatInput("Muéstrame los horarios de los médicos")}
                          className="text-indigo-600 hover:underline text-left text-[11px]"
                        >
                          "Muéstrame los horarios de los médicos"
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => setChatInput("¿Qué espacios libres hay para Dra. Parra el lunes 2026-05-25?")}
                          className="text-indigo-600 hover:underline text-left text-[11px]"
                        >
                          "¿Qué espacios libres hay para Dra. Parra el lunes 2026-05-25?"
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => setChatInput("Asigna cita a PT-101 con Dr. Peña para lunes 2026-05-25 a las 09:00 AM")}
                          className="text-indigo-600 hover:underline text-left text-[11px]"
                        >
                          "Asigna a PT-101 con Dr. Peña para 2026-05-25 a 09:00 AM"
                        </button>
                      </li>
                    </ul>
                  </div>
                </CardContent>
              </div>
              <div className="px-6 pb-2">
                <div className="text-[10px] text-slate-400 font-mono text-center">
                  Longitudinal Clinical Agent Model v2
                </div>
              </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="settings" className="space-y-4">
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Sliders className="h-5 w-5 text-indigo-500" />
                Configuración de Franja de Atención por Médico
              </CardTitle>
              <CardDescription>
                Establece los días de la semana, las horas de inicio y fin, y el intervalo de cada sesión de consulta para cada médico del servicio de trasplante.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex gap-2 border-b pb-4">
                {doctors.map(doc => (
                  <Button
                    key={doc}
                    type="button"
                    variant={activeConfigDoc === doc ? "default" : "outline"}
                    onClick={() => setActiveConfigDoc(doc)}
                    className="text-xs"
                  >
                    {doc}
                  </Button>
                ))}
              </div>

              {activeConfigDoc && docSchedules[activeConfigDoc] && (
                <div className="space-y-4 p-4 rounded-lg bg-slate-50/50 border border-slate-100 max-w-xl">
                  <h4 className="font-semibold text-sm text-slate-700">Agenda Semanal del {activeConfigDoc}</h4>
                  
                  <div className="space-y-2">
                    <Label className="text-xs text-slate-500">Días de Atención</Label>
                    <div className="flex gap-2 flex-wrap">
                      {[
                        { label: "Lun", val: 1 },
                        { label: "Mar", val: 2 },
                        { label: "Mié", val: 3 },
                        { label: "Jue", val: 4 },
                        { label: "Vie", val: 5 },
                        { label: "Sáb", val: 6 }
                      ].map(day => {
                        const isSelected = docSchedules[activeConfigDoc]?.days?.includes(day.val);
                        return (
                          <Button
                            key={day.val}
                            type="button"
                            variant={isSelected ? "secondary" : "ghost"}
                            className={`h-8 w-11 text-xs border ${
                              isSelected ? "bg-indigo-100 text-indigo-700 border-indigo-200 font-semibold" : "border-slate-200 text-slate-500"
                            }`}
                            onClick={() => {
                              const currentDays = [...(docSchedules[activeConfigDoc]?.days || [])];
                              const newDays = currentDays.includes(day.val)
                                ? currentDays.filter(d => d !== day.val)
                                : [...currentDays, day.val].sort();
                              setDocSchedules({
                                ...docSchedules,
                                [activeConfigDoc]: {
                                  ...docSchedules[activeConfigDoc],
                                  days: newDays
                                }
                              });
                            }}
                          >
                            {day.label}
                          </Button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-xs text-slate-500">Hora de Inicio</Label>
                      <Input
                        type="time"
                        value={docSchedules[activeConfigDoc]?.startTime || "08:00"}
                        onChange={e => {
                          setDocSchedules({
                            ...docSchedules,
                            [activeConfigDoc]: {
                              ...docSchedules[activeConfigDoc],
                              startTime: e.target.value
                            }
                          });
                        }}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs text-slate-500">Hora de Fin</Label>
                      <Input
                        type="time"
                        value={docSchedules[activeConfigDoc]?.endTime || "13:00"}
                        onChange={e => {
                          setDocSchedules({
                            ...docSchedules,
                            [activeConfigDoc]: {
                              ...docSchedules[activeConfigDoc],
                              endTime: e.target.value
                            }
                          });
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-xs text-slate-500">Intervalo de Atención</Label>
                      <Select
                        value={(docSchedules[activeConfigDoc]?.interval || 30).toString()}
                        onValueChange={val => {
                          setDocSchedules({
                            ...docSchedules,
                            [activeConfigDoc]: {
                              ...docSchedules[activeConfigDoc],
                              interval: parseInt(val, 10)
                            }
                          });
                        }}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="15">Cada 15 minutos</SelectItem>
                          <SelectItem value="20">Cada 20 minutos</SelectItem>
                          <SelectItem value="30">Cada 30 minutos</SelectItem>
                          <SelectItem value="45">Cada 45 minutos</SelectItem>
                          <SelectItem value="60">Cada 60 minutos</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <div className="flex items-end justify-end">
                      <Button
                        type="button"
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 font-semibold"
                        onClick={async () => {
                          setIsSubmitting(true);
                          try {
                            const settingsRes = await fetch("/api/settings");
                            const currentSettings = await settingsRes.json();
                            
                            const updatedSettings = {
                              ...currentSettings,
                              doctorSchedules: docSchedules
                            };

                            const saveRes = await fetch("/api/settings", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify(updatedSettings)
                            });
                            
                            if (saveRes.ok) {
                              setSuccessMsg("¡Franjas de atención del médico configuradas con éxito!");
                              setTimeout(() => setSuccessMsg(""), 4000);
                            }
                          } catch (err) {
                            console.error("Error updating settings", err);
                          } finally {
                            setIsSubmitting(false);
                          }
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Guardar Franja
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={editAptOpen} onOpenChange={setEditAptOpen}>
        <DialogContent className="sm:max-w-[425px]">
          {editingApt && (
            <form onSubmit={handleEditSubmit}>
              <DialogHeader>
                <DialogTitle>Gestionar Cita de {editingApt.patientName}</DialogTitle>
                <DialogDescription>
                  Modificar, reasignar o cancelar la cita. Se actualizará en Calendar y se notificará vía n8n.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Fecha</Label>
                    <Input type="date" value={editingApt.date} onChange={e => setEditingApt({...editingApt, date: e.target.value})} />
                  </div>
                  <div className="space-y-2">
                    <Label>Hora</Label>
                    <Input type="time" value={editingApt.time} onChange={e => setEditingApt({...editingApt, time: e.target.value})} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Médico / Recurso</Label>
                  <Select value={editingApt.provider} onValueChange={v => setEditingApt({...editingApt, provider: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {doctors.map(doc => (
                        <SelectItem key={doc} value={doc}>{doc}</SelectItem>
                      ))}
                      <SelectItem value="Nursing Staff">Enfermería</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Tipo de Cita</Label>
                  <Select value={editingApt.type} onValueChange={v => setEditingApt({...editingApt, type: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EVAL">Evaluación (EVAL)</SelectItem>
                      <SelectItem value="FOLLOWUP">Seguimiento (FOLLOWUP)</SelectItem>
                      <SelectItem value="COORD">Coordinación (COORD)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Estado de la Cita</Label>
                  <Select value={editingApt.status} onValueChange={v => setEditingApt({...editingApt, status: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Scheduled">Programada (Scheduled)</SelectItem>
                      <SelectItem value="Confirmed">Confirmada (Confirmed)</SelectItem>
                      <SelectItem value="Unconfirmed">Sin Confirmar (Unconfirmed)</SelectItem>
                      <SelectItem value="No-Show">No Asistió (No-Show)</SelectItem>
                      <SelectItem value="Canceled">Cancelada (Canceled)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                 <div className="space-y-2">
                    <div className="text-xs text-muted-foreground p-3 bg-muted rounded-md border mt-2">
                       <span className="font-bold flex items-center gap-1 mb-1"><CalendarIcon className="w-3 h-3"/> Integración Google Calendar / n8n</span>
                       Al guardar los cambios, esta información actualizará el evento en Google Calendar y ejecutará el webhook de n8n para enviar recordatorios por WhatsApp o Email correspondientes.
                    </div>
                </div>
              </div>
              <DialogFooter className="flex justify-between items-center sm:justify-between">
                <Button type="button" variant="destructive" onClick={() => handleDelete(editingApt.id)}>
                  Eliminar Cita
                </Button>
                <div className="space-x-2">
                  <Button type="button" variant="outline" onClick={() => setEditAptOpen(false)}>Cancelar</Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Guardando...</> : "Guardar Cambios"}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
