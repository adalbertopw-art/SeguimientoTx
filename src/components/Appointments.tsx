import { useState, useEffect, FormEvent } from "react";
import { Plus, Calendar as CalendarIcon, Clock, CheckCircle2, AlertCircle, Video, UserMinus, BarChart3, ListFilter, MapPin, Upload, FileSpreadsheet, Loader2 } from "lucide-react";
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
  const { t } = useTranslation();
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

  useEffect(() => {
    fetch('/api/settings').then(res => res.json()).then(data => {
      if (data.nephrologists) setDoctors(data.nephrologists);
    }).catch(e => console.error("Error loading settings:", e));
  }, []);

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
          type: formData.get("apt_type"),
          provider: formData.get("provider")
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
                    <Select name="apt_type" defaultValue="FOLLOWUP">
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
                    <Select name="provider" defaultValue={doctors[0] || "DR_VARGAS"}>
                      <SelectTrigger>
                        <SelectValue placeholder={t('common.select')} />
                      </SelectTrigger>
                      <SelectContent>
                        {doctors.map(doc => (
                          <SelectItem key={doc} value={doc}>{doc}</SelectItem>
                        ))}
                        <SelectItem value="NURSING">Enfermería</SelectItem>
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
                      <TableCell className="text-sm">{apt.provider}</TableCell>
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
                      <TableCell className="text-sm">{apt.provider}</TableCell>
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
