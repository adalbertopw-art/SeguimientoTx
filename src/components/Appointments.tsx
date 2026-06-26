import { useState, useEffect, FormEvent } from "react";
import { Plus, Calendar as CalendarIcon, Clock, CheckCircle2, AlertCircle, Video, UserMinus, BarChart3, ListFilter, MapPin, Upload, FileSpreadsheet, Loader2, MessageSquare, Sliders, Mic, MicOff, Volume2, VolumeX, Trash2, X, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, dateFnsLocalizer, Views } from 'react-big-calendar';
import withDragAndDrop from 'react-big-calendar/lib/addons/dragAndDrop';
import 'react-big-calendar/lib/addons/dragAndDrop/styles.css';
import { format } from 'date-fns/format';
import { parse } from 'date-fns/parse';
import { startOfWeek } from 'date-fns/startOfWeek';
import { getDay } from 'date-fns/getDay';
import { endOfWeek } from 'date-fns/endOfWeek';
import { startOfMonth } from 'date-fns/startOfMonth';
import { endOfMonth } from 'date-fns/endOfMonth';
import { startOfDay } from 'date-fns/startOfDay';
import { endOfDay } from 'date-fns/endOfDay';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { initAuth, googleSignIn, getAccessToken } from '../lib/googleAuth';
import { usePatients } from "@/contexts/PatientContext";

import { PatientCombobox } from "./PatientCombobox";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { FileDown } from "lucide-react";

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

import { db } from "@/lib/firebase";
import { collection, query, onSnapshot, addDoc, updateDoc, doc, deleteDoc, serverTimestamp, getDocs, where, limit } from "firebase/firestore";

import { useAuth } from "@/contexts/AuthContext";

const DnDCalendar = withDragAndDrop(Calendar);

export function Appointments() {
  const { t, i18n } = useTranslation();
  const { patients } = usePatients();
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();

  // Registration state
  const [quickSchOpen, setQuickSchOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [editAptOpen, setEditAptOpen] = useState(false);
  const [editingApt, setEditingApt] = useState<any>(null);
  const [editingPatientProfile, setEditingPatientProfile] = useState<any>(null);
  const [appointmentToDelete, setAppointmentToDelete] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activePopover, setActivePopover] = useState<string | null>(null);
  const [conflictAlert, setConflictAlert] = useState<any>(null);

  useEffect(() => {
    const patientIdParam = searchParams.get("patientId");
    const action = searchParams.get("action");
    if (action === "schedule" && patientIdParam && patients.length > 0) {
      const p = patients.find(
        (pat) =>
          String(pat.id).toLowerCase() === String(patientIdParam).toLowerCase() ||
          String(pat.patientId).toLowerCase() === String(patientIdParam).toLowerCase()
      );
      if (p) {
        setSelectedPatientId(p.id);
        setQuickSchOpen(true);
        const newParams = new URLSearchParams(searchParams);
        newParams.delete("action");
        newParams.delete("patientId");
        setSearchParams(newParams, { replace: true });
      }
    }
  }, [searchParams, patients]);

  useEffect(() => {
    const editAptId = searchParams.get("editAptId");
    if (editAptId && appointments.length > 0) {
      const apt = appointments.find((a) => a.id === editAptId);
      if (apt) {
        setEditingApt(apt);
        setEditAptOpen(true);
        const newParams = new URLSearchParams(searchParams);
        newParams.delete("editAptId");
        setSearchParams(newParams, { replace: true });
      }
    }
  }, [searchParams, appointments]);

  useEffect(() => {
    if (editingApt && editAptOpen) {
      const fetchProfile = async () => {
        try {
          // Robust patient lookup to handle mismatched IDs (e.g. mock IDs in Firebase vs real IDs in profiles)
          const searchId = String(editingApt.patientId || "").toLowerCase();
          const aptName = String(editingApt.patientName || "").toLowerCase().trim();
          
          const patient = patients.find(p => {
            const pId = String(p.id || "").toLowerCase();
            const pMrn = String(p.mrn || "").toLowerCase();
            const pPatId = String(p.patientId || "").toLowerCase();
            const pName = `${p.lastName || ""}, ${p.firstName || ""}`.toLowerCase().trim();
            const pNameAlt = `${p.lastName || ""},${p.firstName || ""}`.toLowerCase().trim();
            
            return pId === searchId || pMrn === searchId || pPatId === searchId || 
                   pName === aptName || pNameAlt === aptName;
          });

          const targetId = patient?.id || editingApt.patientId;
          const resp = await fetch(`/api/patients/${targetId}/profile`);
          if (resp.ok) {
            const data = await resp.json();
            setEditingPatientProfile(data);
          }
        } catch (e) {
          console.error("Error fetching patient profile for modal:", e);
        }
      };
      fetchProfile();
    } else if (!editAptOpen) {
      setEditingPatientProfile(null);
    }
  }, [editingApt, editAptOpen, patients]);
  const [successMsg, setSuccessMsg] = useState("");
  const [isCalendarConnected, setIsCalendarConnected] = useState(false);
  const [docSchedules, setDocSchedules] = useState<Record<string, any>>({});
  const [activeConfigDoc, setActiveConfigDoc] = useState('Dr. Peña');
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [doctors, setDoctors] = useState<string[]>(["Dr. Peña", "Dra. Parra", "Dr. Gelvez"]);
  const [quickProvider, setQuickProvider] = useState<string>("");
  const [quickType, setQuickType] = useState<string>("FOLLOWUP");

  const isSelectedTransplanted = (() => {
    if (!selectedPatientId) return false;
    const p = patients.find(x => x.id === selectedPatientId || x.patientId === selectedPatientId);
    if (!p) return false;
    const status = p.transplantStatus || "";
    return status.includes("POST_TRANSPLANT") || status.includes("Trasplantado") || status.includes("Transplanted") || status.includes("Post-Trasplante");
  })();

  useEffect(() => {
    if (!isSelectedTransplanted && quickType === "FOLLOWUP") {
      setQuickType("EVAL");
    }
  }, [isSelectedTransplanted, quickType]);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [quickTimeSlot, setQuickTimeSlot] = useState<string>("");
  const [dayError, setDayError] = useState<string>("");
  const [patientStatusFilter, setPatientStatusFilter] = useState<string>("ALL");
  const [calProviderFilter, setCalProviderFilter] = useState<string>("ALL");
  const [calTypeFilter, setCalTypeFilter] = useState<string>("ALL");
  const [listDateFilter, setListDateFilter] = useState<string>("");
  const [listTypeFilter, setListTypeFilter] = useState<string>("ALL");
  const [listStatusFilter, setListStatusFilter] = useState<string>("ALL");
  const [view, setView] = useState<any>(Views.MONTH);
  const [visualMode, setVisualMode] = useState<string>("semana_basica");
  const [date, setDate] = useState(new Date());
  const [slotHeight, setSlotHeight] = useState(60);

  const handleSlotResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.pageY;
    const startHeight = slotHeight;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.pageY - startY;
      // Sensitivity factor 1.2x and clamping between 30px and 250px
      setSlotHeight(Math.max(30, Math.min(250, startHeight + (delta))));
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const getDocColor = (docName: string) => {
    if (docName === doctors[0]) return '#3b82f6'; // Blue
    if (docName === doctors[1]) return '#8b5cf6'; // Violet
    if (docName === doctors[2]) return '#ec4899'; // Pink
    return '#64748b'; // Slate
  };

  const parseAptDate = (dateStr: string, timeStr: string) => {
    try {
      if (!dateStr || !timeStr) return null;
      if (/^\d{2}:\d{2}$/.test(timeStr)) {
        return new Date(`${dateStr}T${timeStr}`);
      }
      if (timeStr.toLowerCase().includes('am') || timeStr.toLowerCase().includes('pm')) {
         return parse(`${dateStr} ${timeStr}`, "yyyy-MM-dd hh:mm a", new Date());
      }
      const d = new Date(`${dateStr}T${timeStr}`);
      return isNaN(d.getTime()) ? null : d;
    } catch (e) {
      return null;
    }
  };

  const handleSelectSlot = ({ start, action }: any) => {
    // Only handle selecting slots in time-based views
    if (view === Views.MONTH && action === 'click') return;
    
    const dateStr = format(start, "yyyy-MM-dd");
    const timeStr = format(start, "HH:mm");
    
    setSelectedDate(dateStr);
    setQuickTimeSlot(timeStr);
    
    if (calProviderFilter !== "ALL") {
      setQuickProvider(calProviderFilter);
    } else {
      setQuickProvider("");
    }
    
    setQuickSchOpen(true);
  };

  const onEventDrop = async ({ event, start, end }: any) => {
    const originalStart = parseAptDate(event.resource.date, event.resource.time);
    const now = new Date();
    
    if (originalStart && originalStart < now) {
      alert(i18n.language === 'es' 
        ? "Las citas pasadas no se pueden mover. Quedan asociadas al histórico del paciente." 
        : "Past appointments cannot be moved. They are kept in the patient's history.");
      return;
    }

    const updatedDate = format(start, "yyyy-MM-dd");
    const updatedTime = format(start, "HH:mm");
    
    // Check for conflict
    const conflict = appointments.find(apt => 
      apt.id !== event.resource.id &&
      apt.date === updatedDate &&
      apt.time === updatedTime &&
      apt.provider === event.resource.provider &&
      apt.status !== 'Canceled' && apt.status !== 'Cancelled'
    );

    if (conflict) {
      if (!window.confirm(`Conflicto Detectado: El ${event.resource.provider} ya tiene una cita con ${conflict.patientName} a esta hora. ¿Desea continuar de todos modos?`)) {
        return;
      }
    }

    const updatedApt = {
      ...event.resource,
      date: updatedDate,
      time: updatedTime
    };
    
    try {
      const aptRef = doc(db, "appointments", event.resource.id);
      await updateDoc(aptRef, {
        date: updatedApt.date,
        time: updatedApt.time,
        updatedAt: serverTimestamp()
      });
      // State will update via onSnapshot
    } catch (error) {
      console.error("Error updating appointment date:", error);
      alert("Error al mover la cita.");
    }
  };

  const updateAptStatus = async (aptId: string, newStatus: string) => {
    try {
      const aptRef = doc(db, "appointments", aptId);
      await updateDoc(aptRef, {
        status: newStatus,
        updatedAt: serverTimestamp()
      });
      setActivePopover(null);
    } catch (error) {
      console.error("Error updating status:", error);
    }
  };

  const handleAttendedAndScheduleNext = async (apt: any) => {
    try {
      await updateAptStatus(apt.id || apt.resource?.id, 'Attended');
      
      const aptPatId = apt.patientId || apt.resource?.patientId;
      const aptType = apt.type || apt.resource?.type;
      const aptProvider = apt.provider || apt.resource?.provider;
      
      // Determine the actual patient object robustly
      const p = patients.find(x => {
        const sid = String(aptPatId).toLowerCase();
        return String(x.id).toLowerCase() === sid || 
               String(x.mrn).toLowerCase() === sid || 
               String(x.patientId).toLowerCase() === sid;
      });
      
      if (p) {
        setSelectedPatientId(p.id);
      } else {
        setSelectedPatientId(aptPatId);
      }
      
      setPatientStatusFilter("ALL");

      if (aptProvider) {
        setQuickProvider(aptProvider);
      }

      let nextType = aptType || "FOLLOWUP";
      if (p) {
        const pStatus = p.transplantStatus || "";
        const isTx = pStatus.includes("POST_TRANSPLANT") || pStatus.includes("Trasplantado") || pStatus.includes("Transplanted") || pStatus.includes("Post-Trasplante");
        if (!isTx && nextType === "FOLLOWUP") {
           nextType = "EVAL";
        }
      }
      setQuickType(nextType);
      
      setSelectedDate("");
      setQuickTimeSlot("");
      setQuickSchOpen(true);
    } catch (error) {
      console.error("Error setting up next appointment:", error);
    }
  };

  const calendarEvents = appointments
    .filter(apt => (calProviderFilter === "ALL" || apt.provider === calProviderFilter) && apt.status !== "Canceled" && apt.status !== "Cancelled")
    .filter(apt => calTypeFilter === "ALL" || (apt.type && apt.type.includes(calTypeFilter)))
    .map(apt => {
      const start = parseAptDate(apt.date, apt.time);
      if (!start) return null;
      
      const searchId = String(apt.patientId || "").toLowerCase();
      const aptName = String(apt.patientName || "").toLowerCase().trim();
      
      const patient = patients.find(p => {
        const pId = String(p.id || "").toLowerCase();
        const pMrn = String(p.mrn || "").toLowerCase();
        const pPatId = String(p.patientId || "").toLowerCase();
        const pName = `${p.lastName || ""}, ${p.firstName || ""}`.toLowerCase().trim();
        const pNameAlt = `${p.lastName || ""},${p.firstName || ""}`.toLowerCase().trim();
        
        return pId === searchId || pMrn === searchId || pPatId === searchId || 
               pName === aptName || pNameAlt === aptName;
      });
      
      const docNumber = patient?.mrn || patient?.patientId || apt.patientId;
      
      // Use doctor's interval for duration, fallback to 30 mins
      const doctorInterval = docSchedules[apt.provider]?.interval || 30;
      const end = new Date(start.getTime() + (Number(doctorInterval)) * 60 * 1000);
      
      return {
        id: apt.id,
        title: apt.patientName, // Only patient name for clarity in small slots
        start,
        end,
        resource: {
          ...apt,
          patientId: patient?.id || apt.patientId,
          displayId: docNumber
        }
      };
    }).filter(e => e !== null);

  const getDayName = (day: number) => {
    const names = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
    return names[day];
  };

  const formatWeekRange = (d: Date) => {
    const sunday = new Date(d);
    sunday.setDate(d.getDate() - d.getDay());
    const saturday = new Date(sunday);
    saturday.setDate(sunday.getDate() + 6);

    const months = [
      "enero", "febrero", "marzo", "abril", "mayo", "junio",
      "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
    ];

    const startDay = sunday.getDate();
    const startMonth = months[sunday.getMonth()];
    const startYear = sunday.getFullYear();

    const endDay = saturday.getDate();
    const endMonth = months[saturday.getMonth()];
    const endYear = saturday.getFullYear();

    if (startYear !== endYear) {
      return `${startDay} de ${startMonth} de ${startYear} - ${endDay} de ${endMonth} de ${endYear}`;
    } else if (startMonth !== endMonth) {
      return `${startDay} de ${startMonth} - ${endDay} de ${endMonth} de ${startYear}`;
    } else {
      return `${startDay} - ${endDay} de ${startMonth} de ${startYear}`;
    }
  };

  const formatMonthTitle = (d: Date) => {
    const months = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];
    return `${months[d.getMonth()]} de ${d.getFullYear()}`;
  };

  const formatDayTitle = (d: Date) => {
    const days = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    const months = [
      "enero", "febrero", "marzo", "abril", "mayo", "junio",
      "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
    ];
    return `${days[d.getDay()]} ${d.getDate()} de ${months[d.getMonth()]} de ${d.getFullYear()}`;
  };

  const formatTime12h = (dateObj: Date) => {
    let hours = dateObj.getHours();
    const minutes = dateObj.getMinutes();
    const ampm = hours >= 12 ? 'pm' : 'am';
    hours = hours % 12;
    hours = hours ? hours : 12; 
    const minStr = minutes < 10 ? '0' + minutes : minutes;
    return `${hours}:${minStr} ${ampm}`;
  };

  const handlePrev = () => {
    const d = new Date(date);
    if (visualMode === "semana_basica" || view === Views.WEEK || view === Views.WORK_WEEK) {
      d.setDate(d.getDate() - 7);
    } else if (view === Views.MONTH) {
      d.setMonth(d.getMonth() - 1);
    } else if (view === Views.DAY) {
      d.setDate(d.getDate() - 1);
    } else {
      d.setDate(d.getDate() - 7);
    }
    setDate(d);
  };

  const handleNext = () => {
    const d = new Date(date);
    if (visualMode === "semana_basica" || view === Views.WEEK || view === Views.WORK_WEEK) {
      d.setDate(d.getDate() + 7);
    } else if (view === Views.MONTH) {
      d.setMonth(d.getMonth() + 1);
    } else if (view === Views.DAY) {
      d.setDate(d.getDate() + 1);
    } else {
      d.setDate(d.getDate() + 7);
    }
    setDate(d);
  };

  const handleVisualModeChange = (val: string) => {
    setVisualMode(val);
    if (val === "calendario_mes") {
      setView(Views.MONTH);
    } else if (val === "calendario_semana") {
      setView(Views.WORK_WEEK);
    } else if (val === "calendario_dia") {
      setView(Views.DAY);
    } else if (val === "calendario_agenda") {
      setView(Views.AGENDA);
    }
  };

  // Chat client states
  const [chatMessages, setChatMessages] = useState<any[]>([
    { role: 'model', text: '¡Hola, Enfermera Sandra! Soy el Asistente de Citas de Trasplante. Te puedo ayudar a buscar un paciente, ver los días disponibles de un doctor o registrar una nueva cita de manera directa. ¿Con qué paciente o doctor deseas comenzar?' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [recognition, setRecognition] = useState<any>(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [sendingWaId, setSendingWaId] = useState<string | null>(null);

  const sendWhatsAppReminder = async (appointment: any) => {
    const patient = patients.find(p => p.id === appointment.patientId);
    const phone = patient?.phone || patient?.contact?.phone;
    
    if (!phone) {
      alert("El paciente no tiene un número de teléfono registrado.");
      return;
    }

    setSendingWaId(appointment.id);
    try {
      const res = await fetch("/api/notifications/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          variables: {
            "1": appointment.patientName,
            "2": appointment.date,
            "3": appointment.time
          }
        })
      });
      const data = await res.json();
      if (data.success) {
        alert(`✓ Recordatorio enviado a ${appointment.patientName} (${phone})`);
      } else if (data.message === "DISABLED") {
         alert("La integración de WhatsApp no está configurada o está desactivada en Ajustes.");
      } else {
        alert("Error al enviar el mensaje de WhatsApp.");
      }
    } catch (err) {
      console.error("WhatsApp error:", err);
      alert("Falla técnica al intentar conectar con el servicio de WhatsApp.");
    } finally {
      setSendingWaId(null);
    }
  };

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

  const isNephrologist = (p: string) => {
    return doctors.some(d => d.trim().toLowerCase() === (p || "").trim().toLowerCase());
  };

  useEffect(() => {
    // We still load settings from API as they are global config, but eventually these could move to Firestore too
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
    
    // Auth Init
    initAuth(
      (_user, _token) => setIsCalendarConnected(true),
      () => setIsCalendarConnected(false)
    );
  }, []);

  const calculateAvailableSlots = (date: string, provider: string) => {
    if (!date || !provider) {
      setAvailableSlots([]);
      return;
    }

    const schedule = docSchedules[provider];
    if (!schedule) {
      setAvailableSlots([]);
      return;
    }

    const dayOfWeek = new Date(date).getUTCDay();
    if (!schedule.days?.includes(dayOfWeek)) {
      setAvailableSlots([]);
      setDayError(`El doctor no atiende los días ${getDayName(dayOfWeek)}.`);
      return;
    }

    setDayError("");

    const startTime = schedule.startTime || "08:00";
    const endTime = schedule.endTime || "12:00";
    const interval = Number(schedule.interval || 30);

    const slots: string[] = [];
    let current = new Date(`${date}T${startTime}`);
    const end = new Date(`${date}T${endTime}`);

    while (current < end) {
      const timeStr = format(current, 'HH:mm');
      const timeStr12 = format(current, 'hh:mm a');
      
      // Check if this slot is already taken
      const isTaken = appointments.some(apt => 
        apt.date === date && 
        apt.provider === provider && 
        (apt.time === timeStr || apt.time === timeStr12) &&
        apt.status !== 'Canceled' && apt.status !== 'Cancelled'
      );

      if (!isTaken) {
        slots.push(timeStr);
      }
      
      current = new Date(current.getTime() + interval * 60000);
    }

    setAvailableSlots(slots);
    if (slots.length > 0 && !slots.includes(quickTimeSlot)) {
      setQuickTimeSlot("");
    }
  };

  useEffect(() => {
    calculateAvailableSlots(selectedDate, quickProvider);
    
    // Check for conflict if a custom time is entered or selected
    if (selectedDate && quickProvider && quickTimeSlot) {
      const conflict = appointments.find(apt => 
        apt.date === selectedDate &&
        apt.provider === quickProvider &&
        apt.time === quickTimeSlot &&
        apt.status !== 'Canceled' && apt.status !== 'Cancelled'
      );
      setConflictAlert(conflict);
    } else {
      setConflictAlert(null);
    }
  }, [selectedDate, quickProvider, quickTimeSlot, appointments, docSchedules]);

  // Handle conflict detection for editing
  useEffect(() => {
    if (editAptOpen && editingApt) {
      const conflict = appointments.find(apt => 
        apt.id !== editingApt.id &&
        apt.date === editingApt.date &&
        apt.provider === editingApt.provider &&
        apt.time === editingApt.time &&
        apt.status !== 'Canceled' && apt.status !== 'Cancelled'
      );
      setConflictAlert(conflict);
    }
  }, [editingApt?.date, editingApt?.time, editingApt?.provider, editAptOpen, appointments]);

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

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const q = query(collection(db, "appointments"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const aptData: any[] = [];
      snapshot.forEach((doc) => {
        aptData.push({ id: doc.id, ...doc.data() });
      });
      
      // Sort by date and time
      const sorted = aptData.sort((a, b) => {
        const dateA = parseAptDate(a.date, a.time) || new Date(0);
        const dateB = parseAptDate(b.date, b.time) || new Date(0);
        return dateB.getTime() - dateA.getTime();
      });

      setAppointments(sorted);
      calculateAnalytics(sorted);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching appointments from Firestore:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const calculateAnalytics = (apts: any[]) => {
    const total = apts.length;
    const confirmed = apts.filter(a => a.status === 'Confirmed').length;
    const noShows = apts.filter(a => a.status === 'No-Show').length;
    
    setAnalytics({
      total,
      confirmationRate: total > 0 ? `${Math.round((confirmed / total) * 100)}%` : '0%',
      noShowRate: total > 0 ? `${Math.round((noShows / total) * 100)}%` : '0%',
      overdueFollowUps: apts.filter(a => a.status === 'Scheduled' && new Date(a.date) < new Date()).length
    });
  };

  const handleDeleteAppointment = async (id: string) => {
    const apt = appointments.find(a => a.id === id);
    if (apt) {
      setAppointmentToDelete(apt);
    }
  };

  const confirmDelete = async () => {
    if (!appointmentToDelete) return;
    const { id, patientName, date, time, type } = appointmentToDelete;
    
    setIsSubmitting(true);
    try {
      // 1. Try server-side delete first (includes audit logging)
      console.log("Attempting server-side delete for appointment:", id);
      const res = await fetch(`/api/appointments/${id}`, { 
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      });
      
      let data: any = {};
      try {
        data = await res.json();
      } catch (e) {
        console.warn("Server response not JSON:", e);
      }

      if (res.ok) {
        console.log("Server-side delete successful");
        setSuccessMsg(i18n.language === 'es' ? "Cita eliminada y registrada exitosamente." : "Appointment deleted and logged successfully.");
        setAppointments(prev => prev.filter(apt => apt.id !== id));
        setTimeout(() => setSuccessMsg(""), 4000);
      } else {
        console.warn("Server-side delete failed:", data.error || res.statusText);
        // Fallback to direct Firestore delete if API failed (e.g. mock ID vs firestore ID mismatch)
        console.log("Falling back to direct Firestore delete");
        await deleteDoc(doc(db, "appointments", id));
        setSuccessMsg(i18n.language === 'es' ? "Cita eliminada (Directo Firestore)." : "Appointment deleted (Direct Firestore).");
        setAppointments(prev => prev.filter(apt => apt.id !== id));
        setTimeout(() => setSuccessMsg(""), 4000);
      }
    } catch (err: any) {
      console.error("Delete operation failed:", err);
      // Final attempt: Direct delete
      try {
        await deleteDoc(doc(db, "appointments", id));
        setSuccessMsg(i18n.language === 'es' ? "Cita eliminada tras error de red." : "Appointment deleted after network error.");
        setAppointments(prev => prev.filter(apt => apt.id !== id));
        setTimeout(() => setSuccessMsg(""), 4000);
      } catch (fErr) {
        console.error("Critical delete failure:", fErr);
        alert(i18n.language === 'es' 
          ? "No se pudo eliminar la cita. Por favor verifica tu conexión o permisos." 
          : "Could not delete appointment. Please check your connection or permissions.");
      }
    } finally {
      setIsSubmitting(false);
      setAppointmentToDelete(null);
    }
  };

  const handleQuickSchedule = async (e: FormEvent) => {
    e.preventDefault();
    
    if (quickType === "FOLLOWUP" && !isSelectedTransplanted) {
      alert(i18n.language === 'es' ? "Solo los pacientes marcados como trasplantados pueden tener citas de seguimiento post-transplante." : "Only transplanted patients can be scheduled for post-transplant follow-ups.");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData(e.target as HTMLFormElement);
      const patientId = formData.get("patient_id") as string;
      const patient = patients.find(p => p.id === patientId);

      const schedule = docSchedules[quickProvider || (doctors[0] || "Dr. Peña")];
      const duration = Number(schedule?.interval || 30);

      await addDoc(collection(db, "appointments"), {
        patientId,
        patientName: patient ? `${patient.lastName}, ${patient.firstName}` : "Paciente Desconocido",
        date: formData.get("apt_date"),
        time: formData.get("apt_time"),
        type: quickType,
        provider: quickProvider || (doctors[0] || "Dr. Peña"),
        duration, // Explicitness for n8n/Google integration
        status: "Scheduled",
        modality: "In-Person",
        remindersSent: 0,
        createdAt: serverTimestamp()
      });

      setSuccessMsg(t('appointments.schedule_success'));
      
      setTimeout(() => {
        setIsSubmitting(false);
        setQuickSchOpen(false);
        setSelectedPatientId("");
        setTimeout(() => setSuccessMsg(""), 3000);
      }, 500);
    } catch (err) {
      console.error("Error scheduling appointment in Firestore:", err);
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const aptRef = doc(db, "appointments", editingApt.id);
      await updateDoc(aptRef, {
        ...editingApt,
        updatedAt: serverTimestamp()
      });

      setSuccessMsg(t('appointments.update_success'));

      setTimeout(() => {
        setIsSubmitting(false);
        setEditAptOpen(false);
        setEditingApt(null);
        setTimeout(() => setSuccessMsg(""), 3000);
      }, 500);
    } catch (err) {
      console.error("Error updating appointment in Firestore:", err);
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(i18n.language === 'es' ? "¿Está seguro de eliminar esta cita? Esta acción dejará un registro de auditoría." : "Are you sure you want to delete this appointment? This action will leave an audit record.")) return;
    
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/appointments/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setSuccessMsg(i18n.language === 'es' ? "Cita eliminada exitosamente." : "Appointment deleted successfully.");
        setAppointments(prev => prev.filter(apt => apt.id !== id));
        setTimeout(() => setSuccessMsg(""), 3000);
        setEditAptOpen(false);
      } else {
        // Fallback
        await deleteDoc(doc(db, "appointments", id));
        setSuccessMsg(i18n.language === 'es' ? "Cita eliminada (Directo)." : "Appointment deleted (Direct).");
        setAppointments(prev => prev.filter(apt => apt.id !== id));
        setTimeout(() => setSuccessMsg(""), 3000);
        setEditAptOpen(false);
      }
    } catch (err) {
      console.error("Delete error:", err);
      try {
        await deleteDoc(doc(db, "appointments", id));
        setAppointments(prev => prev.filter(apt => apt.id !== id));
        setEditAptOpen(false);
      } catch (fErr) {
        console.error("Final delete attempt failed:", fErr);
      }
    } finally {
      setIsSubmitting(false);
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
        // onSnapshot handles real-time updates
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
        // onSnapshot handles real-time updates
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

  const calculateAge = (dob?: string) => {
    if (!dob) return "N/A";
    try {
      const birthDate = new Date(dob);
      if (isNaN(birthDate.getTime())) return "N/A";
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
      return age;
    } catch {
      return "N/A";
    }
  };

  const handleExportAgenda = () => {
    try {
      const doc = new jsPDF('l', 'mm', 'a4');
      
      // Header
      doc.setFontSize(20);
      doc.setTextColor(41, 128, 185);
      doc.text("AGENDA DE CITAS - TRANSPLANTCARE OS", 14, 20);
      
      doc.setFontSize(10);
      doc.setTextColor(100);
      doc.text(`Médico: ${calProviderFilter === 'ALL' ? 'Todos los Especialistas' : calProviderFilter}`, 14, 30);
      
      let periodLabel = "";
      let start, end;
      
      if (view === Views.MONTH) {
        start = startOfMonth(date);
        end = endOfMonth(date);
        periodLabel = `Mes: ${format(date, 'MMMM yyyy', { locale: es })}`;
      } else if (view === Views.WEEK || view === Views.WORK_WEEK) {
        start = startOfWeek(date, { locale: es });
        end = endOfWeek(date, { locale: es });
        periodLabel = `Semana: ${format(start, 'dd MMM')} - ${format(end, 'dd MMM yyyy')}`;
      } else {
        start = startOfDay(date);
        end = endOfDay(date);
        periodLabel = `Día: ${format(date, 'PPPP', { locale: es })}`;
      }

      doc.text(`Periodo: ${periodLabel}`, 14, 36);
      doc.text(`Generado el: ${new Date().toLocaleString()}`, 14, 42);

      // Columns
      const columns = [
        { header: 'Fecha/Hora', dataKey: 'dateTime' },
        { header: 'Paciente', dataKey: 'patientName' },
        { header: 'Edad', dataKey: 'age' },
        { header: 'Documento', dataKey: 'id' },
        { header: 'Teléfono', dataKey: 'phone' },
        { header: 'Correo', dataKey: 'correo' },
        { header: 'Tipo Consulta', dataKey: 'type' }
      ];

      const filteredEvents = calendarEvents.filter((event: any) => {
        const d = event.start;
        return d >= start && d <= end;
      });

      // Grouping logic
      const providers = calProviderFilter === 'ALL' 
        ? Array.from(new Set(filteredEvents.map((e: any) => e.resource.provider || "Sin Asignar")))
        : [calProviderFilter];

      let lastY = 50;

      providers.forEach((providerName, index) => {
        const providerEvents = filteredEvents
          .filter((e: any) => (e.resource.provider || "Sin Asignar") === providerName)
          .sort((a: any, b: any) => a.start.getTime() - b.start.getTime());

        if (providerEvents.length === 0 && calProviderFilter !== 'ALL') return;
        if (providerEvents.length === 0 && calProviderFilter === 'ALL') return;

        // Add Provider Header if 'ALL'
        if (calProviderFilter === 'ALL') {
          if (index > 0) lastY += 10;
          doc.setFontSize(12);
          doc.setTextColor(44, 62, 80);
          doc.setFont('helvetica', 'bold');
          doc.text(`Especialista: ${providerName}`, 14, lastY);
          lastY += 5;
        }

        const tableData = providerEvents.map((event: any) => {
          const apt = event.resource;
          // More robust lookup
          const patient = patients.find(p => 
            (p.id && String(p.id) === String(apt.patientId)) || 
            (p.patientId && String(p.patientId) === String(apt.patientId)) || 
            (p.mrn && String(p.mrn) === String(apt.patientId)) ||
            (p.document_number && String(p.document_number) === String(apt.patientId))
          ) || patients.find(p => {
             const pName = `${p.lastName || ""}, ${p.firstName || ""}`.toLowerCase().trim();
             const pNameAlt = `${p.firstName || ""} ${p.lastName || ""}`.toLowerCase().trim();
             const aptName = (apt.patientName || "").toLowerCase().trim();
             return aptName && (aptName === pName || aptName === pNameAlt);
          });
          
          return {
            dateTime: `${apt.date} ${apt.time}`,
            patientName: apt.patientName,
            id: patient?.demographics?.document_number || patient?.document_number || patient?.mrn || patient?.patientId || apt.displayId || apt.patientId || "N/A",
            phone: patient?.contact?.phone || patient?.phone || "Sin teléfono",
            correo: patient?.contact?.correo || patient?.correo || patient?.contact?.email || patient?.email || "Sin correo",
            age: calculateAge(patient?.dob || patient?.demographics?.dob),
            type: t(`appointments.${apt.type.toLowerCase()}`, apt.type)
          };
        });

        autoTable(doc, {
          head: [columns.map(c => c.header)],
          body: tableData.map(row => columns.map(c => (row as any)[c.dataKey])),
          startY: calProviderFilter === 'ALL' ? lastY : 50,
          theme: 'grid',
          headStyles: { fillColor: [41, 128, 185], textColor: 255, fontStyle: 'bold' },
          styles: { fontSize: 8, cellPadding: 2 },
          alternateRowStyles: { fillColor: [245, 247, 249] },
          didDrawPage: (data) => {
            lastY = data.cursor?.y || lastY;
          }
        });

        lastY = (doc as any).lastAutoTable.finalY + 10;
      });

      doc.save(`agenda_${calProviderFilter.replace(/\s+/g, '_')}_${format(date, 'yyyy-MM-dd')}.pdf`);
    } catch (err) {
      console.error("PDF Export Error:", err);
      alert("Error al generar el PDF de la agenda.");
    }
  };

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    const label = t(`appointments.${s === 'no-show' ? 'no_show_label' : s}`, status);

    switch (status) {
      case 'Confirmed':
        return <Badge variant="outline" className="text-green-600 bg-green-50 border-green-200"><CheckCircle2 className="h-3 w-3 mr-1" /> {label}</Badge>;
      case 'Unconfirmed':
      case 'Scheduled':
        return <Badge variant="outline" className="text-amber-600 bg-amber-50 border-amber-200"><Clock className="h-3 w-3 mr-1" /> {label}</Badge>;
      case 'No-Show':
        return <Badge variant="destructive"><UserMinus className="h-3 w-3 mr-1" /> {label}</Badge>;
      case 'Attended':
      case 'Asistió':
        return <Badge variant="outline" className="text-indigo-600 bg-indigo-50 border-indigo-200"><CheckCircle2 className="h-3 w-3 mr-1" /> {i18n.language === 'es' ? 'Asistió' : 'Attended'}</Badge>;
      default:
        return <Badge variant="secondary">{label}</Badge>;
    }
  };

  const getModalityIcon = (modality: string) => {
    if (modality === 'Telemedicine') {
      return <Video className="h-4 w-4 text-blue-500" />;
    }
    return <MapPin className="h-4 w-4 text-muted-foreground" />;
  };

  const pastUnconfirmedAppointments = appointments.filter(apt => {
    if (apt.status !== 'Scheduled' && apt.status !== 'Confirmed') return false; 
    const aptDate = parseAptDate(apt.date, apt.time);
    if (!aptDate) return false;
    return aptDate.getTime() < new Date().getTime(); 
  });

  return (
    <div className="space-y-6">
      <style dangerouslySetInnerHTML={{ __html: `
        /* Dynamic Slot Height and visual improvements for overlapping */
        .rbc-timeslot-group {
          min-height: ${slotHeight}px !important;
          border-bottom: 1px solid rgba(0,0,0,0.05) !important;
        }
        
        .rbc-time-content {
          border-top: 1px solid #e2e8f0;
        }

        .rbc-time-view .rbc-event {
          box-shadow: 0 2px 4px rgba(0,0,0,0.15);
          border: 1px solid rgba(255,255,255,0.2) !important;
        }

        /* Contain events within their day columns */
        .rbc-time-slot, .rbc-day-slot {
          position: relative;
          overflow-x: hidden !important;
        }

        /* Ensure events container respects parent width */
        .rbc-events-container {
          width: 100% !important;
          height: 100%;
          position: relative;
        }

        /* Improved readability for overlapping events */
        .rbc-day-slot .rbc-event {
          transition: transform 0.1s ease;
        }
        
        .rbc-day-slot .rbc-event:hover {
          z-index: 50 !important;
          transform: scale(1.02);
        }
      `}} />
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

          <Button 
            variant="outline"
            className="flex items-center gap-2 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
            onClick={handleExportAgenda}
          >
            <FileDown className="h-4 w-4" />
            PDF
          </Button>
          <Button 
            variant="outline"
            className="flex items-center gap-2 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
            onClick={() => {
              const headers = ["Fecha/Hora", "Paciente", "Edad", "Documento", "Teléfono", "Correo", "Tipo Consulta"];
              const csvRows = calendarEvents.map((event: any) => {
                const apt = event.resource;
                const patient = patients.find(p => String(p.id) === String(apt.patientId));
                return [
                   `${apt.date} ${apt.time}`,
                   apt.patientName,
                   calculateAge(patient?.dob),
                   patient?.document_number || apt.patientId,
                   patient?.phone || "Sin teléfono",
                   patient?.contact?.email || patient?.email || "Sin correo",
                   t(`appointments.${apt.type.toLowerCase()}`, apt.type)
                ].map(val => `"${String(val).replace(/"/g, '""')}"`);
              });
              const csvContent = [headers.join(','), ...csvRows.map(row => row.join(','))].join('\n');
              const blob = new Blob([csvContent], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = `agenda_${format(date, 'yyyy-MM-dd')}.csv`;
              link.click();
            }}
          >
            <FileSpreadsheet className="h-4 w-4" />
            CSV
          </Button>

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
                <Button 
                  className="flex items-center gap-2" 
                  onClick={() => {
                    const today = new Date().toISOString().split('T')[0];
                    setSelectedDate(today);
                    setQuickProvider(doctors[0] || "");
                    setQuickType("FOLLOWUP");
                    setQuickTimeSlot("");
                    setQuickSchOpen(true);
                  }}
                >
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
                  <div className="space-y-1">
                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">{t('appointments.filter_by_status')}</Label>
                    <Select value={patientStatusFilter} onValueChange={setPatientStatusFilter}>
                      <SelectTrigger className="h-8 text-xs bg-slate-50">
                        <SelectValue placeholder={t('appointments.all_statuses')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">{t('appointments.all_statuses')}</SelectItem>
                        <SelectItem value="STUDY">{t('appointments.in_study')}</SelectItem>
                        <SelectItem value="ACTIVE">{t('appointments.active_waitlist_filter')}</SelectItem>
                        <SelectItem value="TRANSPLANTED">{t('appointments.transplanted_filter')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="patient_id">{t('appointments.patient_id_label')}</Label>
                    <input type="hidden" name="patient_id" value={selectedPatientId} required />
                    <PatientCombobox 
                      patients={patients.filter(p => {
                        if (patientStatusFilter === "ALL") return true;
                        const status = p.transplantStatus || "";
                        if (patientStatusFilter === "STUDY") return status.includes("EVALUATION") || status === "Evaluación";
                        if (patientStatusFilter === "ACTIVE") return status.includes("ACTIVE") || status.includes("WAITLIST");
                        if (patientStatusFilter === "TRANSPLANTED") return status.includes("POST_TRANSPLANT") || status.includes("Trasplantado");
                        return true;
                      })} 
                      value={selectedPatientId} 
                      onChange={setSelectedPatientId} 
                    />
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
                  
                  <div className="space-y-2">
                    <Label htmlFor="apt_type">{t('appointments.apt_type_label')}</Label>
                    <Select value={quickType} onValueChange={setQuickType}>
                      <SelectTrigger>
                        <SelectValue placeholder={t('common.select')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EVAL">{t('appointments.eval')}</SelectItem>
                        <SelectItem value="FOLLOWUP" disabled={!isSelectedTransplanted}>
                          {t('appointments.followup')} {!isSelectedTransplanted && i18n.language === 'es' ? "(Solo Trasplantados)" : (!isSelectedTransplanted ? "(Transplanted Only)" : "")}
                        </SelectItem>
                        <SelectItem value="COORD">{t('appointments.coord')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  {quickProvider && docSchedules[quickProvider] && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-slate-700">Franja de Atención:</span>
                        <Badge variant="outline" className="bg-white text-[10px]">
                          {docSchedules[quickProvider].startTime} - {docSchedules[quickProvider].endTime}
                        </Badge>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-slate-700">Días:</span>
                        <div className="flex gap-1">
                          {docSchedules[quickProvider].days?.map((d: number) => (
                            <Badge key={d} variant="secondary" className="px-1 py-0 text-[9px]">
                              {getDayName(d)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-slate-700">Cupos Disponibles:</span>
                        <span className={availableSlots.length > 0 ? "text-green-600 font-bold" : "text-red-600 font-bold"}>
                          {availableSlots.length}
                        </span>
                      </div>
                      {dayError && (
                        <div className="text-[10px] text-red-500 font-medium mt-1 flex items-center gap-1">
                          <AlertCircle className="h-3 w-3" />
                          {dayError}
                        </div>
                      )}

                      {conflictAlert && (
                        <div className="p-2 bg-amber-50 border border-amber-200 rounded-md mt-2 text-left">
                          <div className="flex items-center gap-2 text-amber-800 text-[11px] font-bold">
                            <AlertCircle className="h-3.5 w-3.5" />
                            ¡Alerta de Conflicto!
                          </div>
                          <p className="text-[10px] text-amber-700 mt-0.5">
                            {quickProvider} ya tiene una cita asignada a {quickTimeSlot} con <strong>{conflictAlert.patientName}</strong>.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="apt_date">{t('common.date')}</Label>
                        <Input 
                          name="apt_date" 
                          id="apt_date" 
                          type="date" 
                          required 
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="apt_time_select">{t('common.time')}</Label>
                        {availableSlots.length > 0 ? (
                          <Select value={quickTimeSlot} onValueChange={setQuickTimeSlot}>
                            <SelectTrigger id="apt_time_select">
                              <SelectValue placeholder="Seleccionar hora" />
                            </SelectTrigger>
                            <SelectContent>
                              {availableSlots.map(slot => (
                                <SelectItem key={slot} value={slot}>{slot}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input 
                            id="apt_time_input" 
                            type="time" 
                            required 
                            value={quickTimeSlot} 
                            onChange={e => setQuickTimeSlot(e.target.value)} 
                          />
                        )}
                        <input type="hidden" name="apt_time" value={quickTimeSlot} />
                      </div>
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

      <Tabs defaultValue="list" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="list" className="flex items-center gap-2">
            <ListFilter className="h-4 w-4" />
            {t('appointments.dashboard_list', 'Panel de Control y Lista')}
          </TabsTrigger>
          <TabsTrigger value="calendar" className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4" />
            {t('appointments.calendar')}
          </TabsTrigger>
          <TabsTrigger value="assistant" className="flex items-center gap-2 text-indigo-700 bg-indigo-50/50">
            <MessageSquare className="h-4 w-4 text-indigo-500" />
            {t('appointments.virtual_assistant', 'Asistente Virtual Tx')}
          </TabsTrigger>
          <TabsTrigger value="settings" className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-slate-500" />
            {t('appointments.availability_settings', 'Franjas de Atención')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="space-y-4">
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

          {pastUnconfirmedAppointments.length > 0 && (
            <Card className="mb-6 border-amber-200 bg-amber-50/50">
              <CardHeader>
                <CardTitle className="text-amber-800 flex items-center gap-2">
                  <AlertCircle className="h-5 w-5" /> 
                  {i18n.language === 'es' ? 'Citas Pasadas Pendientes de Confirmación' : 'Past Appointments Pending Confirmation'}
                </CardTitle>
                <CardDescription className="text-amber-700">
                  {i18n.language === 'es' ? 'Las siguientes citas ya pasaron. Por favor confirmá si el paciente asistió para actualizar el registro.' : 'The following appointments have passed. Please confirm attendance to update the record.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {pastUnconfirmedAppointments.map(apt => (
                    <div key={apt.id} className="flex flex-col sm:flex-row items-center justify-between p-3 bg-white rounded-md border shadow-sm gap-4">
                       <div className="flex-1">
                          <div className="font-semibold text-sm">
                            <Link to={`/patients/${apt.patientId}`} className="hover:underline text-primary">
                              {apt.patientName}
                            </Link>
                          </div>
                          <div className="text-xs text-muted-foreground flex gap-3 mt-1">
                             <span className="flex items-center"><CalendarIcon className="h-3 w-3 inline mr-1" />{apt.date} {apt.time}</span>
                             <span className="flex items-center"><UserMinus className="h-3 w-3 inline mr-1" />{apt.provider}</span>
                          </div>
                       </div>
                       <div className="flex gap-2">
                          <Button size="sm" variant="outline" className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200" onClick={() => updateAptStatus(apt.id, 'No-Show')}>
                             {i18n.language === 'es' ? 'No Asistió' : 'No Show'}
                          </Button>
                          <Button size="sm" variant="outline" className="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 border-indigo-200" onClick={() => handleAttendedAndScheduleNext(apt)}>
                             <CheckCircle2 className="h-4 w-4 mr-1" /> {i18n.language === 'es' ? 'Asistió / Prog. Sig' : 'Attended / Next'}
                          </Button>
                       </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
          <div className="flex flex-wrap justify-start items-end gap-3 mb-4 mt-4 px-2">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">{i18n.language === 'es' ? 'Médico' : 'Provider'}</Label>
              <Select value={calProviderFilter} onValueChange={setCalProviderFilter}>
                <SelectTrigger className="w-[180px] bg-white h-9 border-slate-200">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{i18n.language === 'es' ? 'Todos' : 'All'}</SelectItem>
                  {doctors.map(doc => (
                    <SelectItem key={doc} value={doc}>{doc}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">{i18n.language === 'es' ? 'Tipo' : 'Type'}</Label>
              <Select value={listTypeFilter} onValueChange={setListTypeFilter}>
                <SelectTrigger className="w-[140px] bg-white h-9 border-slate-200">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{i18n.language === 'es' ? 'Todos' : 'All'}</SelectItem>
                  <SelectItem value="Evaluation">{i18n.language === 'es' ? 'Evaluación' : 'Evaluation'}</SelectItem>
                  <SelectItem value="Follow-up">{i18n.language === 'es' ? 'Seguimiento' : 'Follow-up'}</SelectItem>
                  <SelectItem value="Procedure">{i18n.language === 'es' ? 'Procedimiento' : 'Procedure'}</SelectItem>
                  <SelectItem value="Emergency">{i18n.language === 'es' ? 'Emergencia' : 'Emergency'}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">{i18n.language === 'es' ? 'Estado' : 'Status'}</Label>
              <Select value={listStatusFilter} onValueChange={setListStatusFilter}>
                <SelectTrigger className="w-[140px] bg-white h-9 border-slate-200">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{i18n.language === 'es' ? 'Todos' : 'All'}</SelectItem>
                  <SelectItem value="Scheduled">{i18n.language === 'es' ? 'Programada' : 'Scheduled'}</SelectItem>
                  <SelectItem value="Confirmed">{i18n.language === 'es' ? 'Confirmada' : 'Confirmed'}</SelectItem>
                  <SelectItem value="Attended">{i18n.language === 'es' ? 'Asistió' : 'Attended'}</SelectItem>
                  <SelectItem value="No-Show">{i18n.language === 'es' ? 'No Asistió' : 'No-Show'}</SelectItem>
                  <SelectItem value="Cancelled">{i18n.language === 'es' ? 'Cancelada' : 'Cancelled'}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">{i18n.language === 'es' ? 'Fecha' : 'Date'}</Label>
              <div className="flex items-center gap-1">
                <Input 
                  type="date" 
                  value={listDateFilter}
                  onChange={(e) => setListDateFilter(e.target.value)}
                  className="w-[140px] bg-white h-9 border-slate-200 text-sm"
                />
                {listDateFilter && (
                  <Button variant="ghost" size="icon" onClick={() => setListDateFilter("")} className="h-9 w-9 text-muted-foreground hover:bg-slate-100">
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>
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
                  {appointments
                    .filter(apt => {
                      if (calProviderFilter !== "ALL" && apt.provider !== calProviderFilter) return false;
                      if (listTypeFilter !== "ALL" && !apt.type.includes(listTypeFilter)) return false;
                      if (listStatusFilter !== "ALL" && apt.status !== listStatusFilter) return false;
                      if (listDateFilter && apt.date !== listDateFilter) return false;
                      return true;
                    })
                    .map((apt) => (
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
                        <div className="text-xs text-muted-foreground">
                          {(() => {
                            const p = patients.find(curr => curr.id === apt.patientId || curr.patientId === apt.patientId);
                            return p?.mrn || apt.patientId;
                          })()}
                        </div>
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
                          {String(t(`appointments.${apt.type.toLowerCase()}`, apt.type))}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {apt.remindersSent > 0 ? `${apt.remindersSent} ${t('appointments.reminders_sent')}` : t('appointments.no_reminders')}
                        </div>
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(apt.status)}
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button
                          variant="ghost" 
                          size="sm" 
                          className="h-8 p-1 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                          onClick={() => handleAttendedAndScheduleNext(apt)}
                          title={i18n.language === 'es' ? "Asistió y Agendar Sig." : "Attended & Schedule Next"}
                        >
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          <span className="hidden sm:inline text-xs">{i18n.language === 'es' ? 'Asistió / Prog' : 'Attended / Next'}</span>
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                          onClick={() => sendWhatsAppReminder(apt)}
                          disabled={sendingWaId === apt.id}
                        >
                           {sendingWaId === apt.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <MessageSquare className="w-3 h-3" />}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => { setEditingApt(apt); setEditAptOpen(true); }}>{t('appointments.manage')}</Button>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                          onClick={() => handleDeleteAppointment(apt.id)}
                          title={i18n.language === 'es' ? "Eliminar Cita" : "Delete Appointment"}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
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

        <TabsContent value="calendar" className="p-0 border rounded-md bg-white mt-4 overflow-hidden shadow-sm">
          <div className="flex flex-col md:flex-row h-[700px]">
            {/* Calendar Sidebar Filter */}
            <div className="w-full md:w-64 border-r bg-slate-50 p-4 space-y-6">
              <div>
                <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3 block">
                  Filtrar por Especialista
                </Label>
                <div className="space-y-2">
                  <Button 
                    variant={calProviderFilter === "ALL" ? "default" : "outline"} 
                    size="sm" 
                    className="w-full justify-start h-8 text-xs font-medium"
                    onClick={() => setCalProviderFilter("ALL")}
                  >
                    Todos los Doctores
                  </Button>
                  {doctors.map(doc => (
                    <Button 
                      key={doc}
                      variant={calProviderFilter === doc ? "default" : "outline"} 
                      size="sm" 
                      className="w-full justify-start h-8 text-xs font-medium"
                      style={{ 
                        borderLeftColor: getDocColor(doc), 
                        borderLeftWidth: calProviderFilter !== doc ? '4px' : '1px' 
                      }}
                      onClick={() => setCalProviderFilter(doc)}
                    >
                      {doc}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t space-y-3">
                <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
                  Filtrar por Tipo
                </Label>
                <div className="space-y-2">
                  <Button 
                    variant={calTypeFilter === "ALL" ? "default" : "outline"} 
                    size="sm" 
                    className="w-full justify-start h-8 text-xs font-medium"
                    onClick={() => setCalTypeFilter("ALL")}
                  >
                    Todos los tipos
                  </Button>
                  <Button 
                    variant={calTypeFilter === "FOLLOWUP" ? "default" : "outline"} 
                    size="sm" 
                    className="w-full justify-start h-8 text-xs font-medium"
                    onClick={() => setCalTypeFilter("FOLLOWUP")}
                  >
                    Seguimiento Post-Tx
                  </Button>
                  <Button 
                    variant={calTypeFilter === "EVAL" ? "default" : "outline"} 
                    size="sm" 
                    className="w-full justify-start h-8 text-xs font-medium"
                    onClick={() => setCalTypeFilter("EVAL")}
                  >
                    Evaluación Pre-Tx
                  </Button>
                  <Button 
                    variant={calTypeFilter === "WAITLIST" ? "default" : "outline"} 
                    size="sm" 
                    className="w-full justify-start h-8 text-xs font-medium"
                    onClick={() => setCalTypeFilter("WAITLIST")}
                  >
                    Control de Lista
                  </Button>
                </div>
              </div>

              <div className="pt-4 border-t space-y-3">
                <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
                  Leyenda de Estados
                </Label>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-[10px] text-slate-600">
                    <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
                    <span>Confirmada</span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-600">
                    <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                    <span>Programada</span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-600">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    <span>Inasistencia</span>
                  </div>
                </div>
              </div>

              <Card className="bg-white border-slate-200">
                <CardContent className="p-3">
                  <div className="text-[11px] text-slate-500 mb-1">Citas en pantalla</div>
                  <div className="text-xl font-bold text-slate-900">{calendarEvents.length}</div>
                </CardContent>
              </Card>
            </div>

            {/* Main Calendar Area */}
            <div className="flex-1 p-4 bg-white relative overflow-hidden flex flex-col min-h-[700px]">
              {/* Navigation and View Select Toolbar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-4 border-b border-slate-100 mb-4 bg-transparent select-none">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border-slate-200 hover:bg-slate-50 transition-colors"
                    onClick={() => setDate(new Date())}
                  >
                    Hoy
                  </Button>
                  <div className="flex items-center border border-slate-200 rounded-md bg-white">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-slate-600 hover:text-slate-800 hover:bg-slate-50 border-r border-slate-100 rounded-r-none"
                      onClick={handlePrev}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-slate-600 hover:text-slate-800 hover:bg-slate-50 rounded-l-none"
                      onClick={handleNext}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="text-sm font-bold text-slate-700 font-sans tracking-tight">
                  {visualMode === "semana_basica" || view === Views.WEEK || view === Views.WORK_WEEK
                    ? formatWeekRange(date)
                    : view === Views.MONTH
                    ? formatMonthTitle(date)
                    : formatDayTitle(date)
                  }
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-medium whitespace-nowrap">Visualización:</span>
                  <Select value={visualMode} onValueChange={handleVisualModeChange}>
                    <SelectTrigger className="w-[185px] h-9 bg-white text-xs border-slate-250 text-slate-700 font-semibold focus:ring-0">
                      <SelectValue placeholder="Visualización" />
                    </SelectTrigger>
                    <SelectContent className="text-xs">
                      <SelectItem value="semana_basica">Semana básica</SelectItem>
                      <SelectItem value="calendario_mes">Calendario (Mes)</SelectItem>
                      <SelectItem value="calendario_semana">Calendario (Semana)</SelectItem>
                      <SelectItem value="calendario_dia">Calendario (Día)</SelectItem>
                      <SelectItem value="calendario_agenda">Calendario (Agenda)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {visualMode === "semana_basica" ? (
                /* Custom 7-day Basic Week View Grid */
                <div className="grid grid-cols-1 md:grid-cols-7 gap-3 mt-1 h-full flex-1 min-h-[580px]">
                  {(() => {
                    const sundayOfCurrentWeek = new Date(date);
                    sundayOfCurrentWeek.setDate(date.getDate() - date.getDay());
                    sundayOfCurrentWeek.setHours(0, 0, 0, 0);

                    return Array.from({ length: 7 }, (_, i) => {
                      const dayDate = new Date(sundayOfCurrentWeek);
                      dayDate.setDate(sundayOfCurrentWeek.getDate() + i);
                      const isToday = new Date().toDateString() === dayDate.toDateString();

                      // Get events for this specific day
                      const dayEvents = calendarEvents.filter(evt => {
                        if (!evt || !evt.start) return false;
                        const eDate = new Date(evt.start);
                        return eDate.getFullYear() === dayDate.getFullYear() &&
                               eDate.getMonth() === dayDate.getMonth() &&
                               eDate.getDate() === dayDate.getDate();
                      });

                      // Sort ascending by start time
                      const sortedDayEvents = [...dayEvents].sort((a, b) => a.start.getTime() - b.start.getTime());

                      return (
                        <div 
                          key={i} 
                          className={`flex flex-col rounded-xl border p-2.5 bg-slate-50/40 h-full min-h-[420px] transition-all ${isToday ? 'border-indigo-200 bg-indigo-50/10 shadow-[0_4px_12px_rgba(99,102,241,0.03)]' : 'border-slate-100'}`}
                        >
                          {/* Column Header */}
                          <div className="text-center pb-2.5 border-b border-dashed border-slate-200 mb-3 flex flex-col items-center select-none">
                            <span className={`text-[10px] font-bold tracking-wider uppercase ${isToday ? 'text-primary' : 'text-slate-400'}`}>
                              {getDayName(dayDate.getDay())}
                            </span>
                            <span className={`mt-1 text-base font-extrabold font-sans h-7 w-7 rounded-full flex items-center justify-center transition-all ${isToday ? 'bg-primary text-white shadow-sm font-black' : 'text-slate-700'}`}>
                              {dayDate.getDate()}
                            </span>
                          </div>

                          {/* Appointments List for Day */}
                          <div className="space-y-2 flex-1 overflow-y-auto pr-0.5 max-h-[480px]">
                            {sortedDayEvents.length > 0 ? (
                              sortedDayEvents.map((evt: any) => {
                                const status = evt.resource.status;
                                const isConfirmed = status === 'Confirmed';
                                const isNoShow = status === 'No-Show' || status === 'No-show';
                                const isCancelled = status === 'Cancelled';
                                const doctorColor = getDocColor(evt.resource.provider);
                                const isOpen = activePopover === evt.resource.id;

                                return (
                                  <Popover 
                                    key={evt.id} 
                                    open={isOpen} 
                                    onOpenChange={(open) => setActivePopover(open ? evt.resource.id : null)}
                                  >
                                    <PopoverTrigger>
                                      <div
                                        className={`w-full text-left rounded-lg bg-white border border-slate-150 p-2 hover:shadow-md hover:border-indigo-200 transition-all duration-200 cursor-pointer block relative ${isCancelled ? 'opacity-60 bg-slate-50' : 'shadow-[0_1px_3px_rgba(0,0,0,0.02)]'}`}
                                        style={{
                                          borderLeft: `4px solid ${doctorColor}`
                                        }}
                                      >
                                        {/* Header: Time & status indicator */}
                                        <div className="flex items-center justify-between gap-1 mb-1">
                                          <span className="text-[9.5px] font-medium text-slate-500 font-mono tracking-tight shrink-0">
                                            {formatTime12h(evt.start)} - {formatTime12h(evt.end)}
                                          </span>
                                          {/* Status circle indicators */}
                                          <div className="flex items-center gap-1 shrink-0">
                                            <div 
                                              className={`h-2 w-2 rounded-full ${isConfirmed ? 'bg-green-500' : isNoShow ? 'bg-red-500' : isCancelled ? 'bg-slate-400' : 'bg-blue-400'}`} 
                                              title={status}
                                            />
                                            {isConfirmed ? (
                                              <span className="text-[9px] text-green-600 font-bold" title="Confirmado">✓</span>
                                            ) : isNoShow ? (
                                              <span className="text-[9px] text-red-600 font-bold" title="Inasistencia">✗</span>
                                            ) : null}
                                          </div>
                                        </div>

                                        {/* Patient Name */}
                                        <div className="font-bold text-[10px] text-slate-800 leading-snug tracking-tight truncate uppercase">
                                          {evt.resource.patientName}
                                        </div>

                                        {/* Doctor and consultation type */}
                                        <div className="text-[8.5px] text-slate-400 font-medium truncate mt-1 flex items-center justify-between">
                                          <span className="font-semibold text-slate-500">Dr(a). {evt.resource.provider?.split(' ').pop()}</span>
                                          <span className="bg-slate-100 text-slate-500 px-1 rounded-sm uppercase tracking-wider text-[7.5px] font-bold scale-90 origin-right">
                                            {String(t(`appointments.${evt.resource.type.toLowerCase()}`, evt.resource.type))}
                                          </span>
                                        </div>
                                      </div>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-56 p-2.5" align="start">
                                      <div className="space-y-2">
                                        <div className="pb-2 border-b">
                                          <p className="text-xs font-bold leading-tight uppercase text-slate-800">{evt.resource.patientName}</p>
                                          {evt.resource.displayId && (
                                            <p className="text-[10px] text-primary/80 font-semibold mt-0.5">
                                              Documento: {evt.resource.displayId}
                                            </p>
                                          )}
                                          <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                                            {evt.resource.date} | {evt.resource.time}
                                          </p>
                                          <p className="text-[9px] text-slate-400 font-medium mt-0.5">
                                            Especialista: {evt.resource.provider}
                                          </p>
                                        </div>
                                        <div className="grid grid-cols-1 gap-1">
                                          <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="h-7 justify-start text-[11px] text-green-600 hover:text-green-700 hover:bg-green-50"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              updateAptStatus(evt.id, 'Confirmed');
                                              setActivePopover(null);
                                            }}
                                          >
                                            <CheckCircle2 className="h-3 w-3 mr-2" /> Confirmar Asistencia
                                          </Button>
                                          <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="h-7 justify-start text-[11px] text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleAttendedAndScheduleNext(evt.resource);
                                              setActivePopover(null);
                                            }}
                                          >
                                            <CalendarIcon className="h-3 w-3 mr-2" /> Asistió y Agendar Sig.
                                          </Button>
                                          <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="h-7 justify-start text-[11px] text-red-600 hover:text-red-700 hover:bg-red-50"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              updateAptStatus(evt.id, 'No-Show');
                                              setActivePopover(null);
                                            }}
                                          >
                                            <UserMinus className="h-3 w-3 mr-2" /> Marcar Inasistencia
                                          </Button>
                                          <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="h-7 justify-start text-[11px]"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setEditingApt(evt.resource);
                                              setEditAptOpen(true);
                                              setActivePopover(null);
                                            }}
                                          >
                                            <Plus className="h-3 w-3 mr-2 rotate-45" /> Reprogramar / Editar
                                          </Button>
                                          <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="h-7 justify-start text-[11px] text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              sendWhatsAppReminder(evt.resource);
                                              setActivePopover(null);
                                            }}
                                          >
                                            <MessageSquare className="h-3 w-3 mr-2" /> Enviar Recordatorio
                                          </Button>
                                        </div>
                                      </div>
                                    </PopoverContent>
                                  </Popover>
                                );
                              })
                            ) : (
                              <div className="h-28 rounded-lg border border-dashed border-slate-150 flex flex-col items-center justify-center text-center p-2 text-slate-350 bg-white/50">
                                <span className="text-[9px] font-medium">Sin citas</span>
                              </div>
                            )}
                          </div>

                          {/* Quick Add Appointment Button */}
                          <button 
                            type="button"
                            onClick={() => {
                              setSelectedDate(format(dayDate, "yyyy-MM-dd"));
                              setQuickTimeSlot("");
                              if (calProviderFilter !== "ALL") {
                                setQuickProvider(calProviderFilter);
                              } else {
                                setQuickProvider("");
                              }
                              setQuickSchOpen(true);
                            }}
                            className="mt-2.5 w-full py-1.5 border border-dashed border-slate-200 hover:border-indigo-300 rounded-lg text-slate-400 hover:text-indigo-600 font-medium text-[9px] flex items-center justify-center gap-1 transition-all bg-white hover:bg-slate-50/50 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" /> Agendar cita
                          </button>
                        </div>
                      );
                    });
                  })()}
                </div>
              ) : (
                <DnDCalendar
                  localizer={localizer}
                  events={calendarEvents}
                  startAccessor={(e: any) => e.start}
                  endAccessor={(e: any) => e.end}
                  draggableAccessor={(e: any) => e.start >= new Date()}
                  selectable
                  onSelectSlot={handleSelectSlot}
                  view={view}
                  onView={(v) => {
                    setView(v);
                  }}
                  date={date}
                  onNavigate={(d) => setDate(d)}
                  min={new Date(0, 0, 0, 7, 0, 0)}
                  max={new Date(0, 0, 0, 19, 0, 0)}
                  step={30}
                  timeslots={2}
                  onEventDrop={onEventDrop}
                  resizable={false}
                  toolbar={false}
                  components={{
                    timeGutterHeader: () => (
                      <div className="relative h-full flex flex-col items-center justify-center p-1 font-bold text-[10px] uppercase text-slate-400 bg-slate-50 border-r border-b">
                        <span>{t('common.time', 'Hora')}</span>
                        <div 
                          className="absolute bottom-[-3px] left-0 right-0 h-[6px] cursor-ns-resize bg-blue-500/10 hover:bg-blue-500 z-[100] transition-colors"
                          onMouseDown={handleSlotResize}
                          title="Arrastra el borde inferior para ajustar altura de filas"
                        />
                      </div>
                    ),
                    event: ({ event }: any) => {
                      const status = event.resource.status;
                      const isConfirmed = status === 'Confirmed';
                      const isNoShow = status === 'No-Show' || status === 'No-show';
                      const isOpen = activePopover === event.resource.id;
                      
                      return (
                        <Popover open={isOpen} onOpenChange={(open) => setActivePopover(open ? event.resource.id : null)}>
                          <PopoverTrigger>
                            <div className="flex items-start gap-1.5 h-full overflow-hidden px-1 py-0.5 cursor-pointer w-full text-left" title={`${event.resource.patientName}${event.resource.displayId ? ` (Documento: ${event.resource.displayId})` : ''}`}>
                              <div className={`mt-1 h-2 w-2 rounded-full shrink-0 ${isConfirmed ? 'bg-green-400' : isNoShow ? 'bg-white border border-red-200' : 'bg-white/40'}`} />
                              <div className="flex flex-col min-w-0 leading-tight">
                                <span className="font-bold truncate text-[11px] md:text-[12px] block text-white tracking-tight">
                                  {event.resource.patientName}
                                </span>
                                <span className="opacity-90 text-[9px] truncate block uppercase font-medium tracking-tighter">
                                  {event.resource.time} | {String(t(`appointments.${event.resource.type.toLowerCase()}`, event.resource.type))}
                                </span>
                              </div>
                            </div>
                          </PopoverTrigger>
                          <PopoverContent className="w-52 p-2" align="start">
                            <div className="space-y-2">
                              <div className="pb-2 border-b">
                                <p className="text-xs font-bold truncate">{event.resource.patientName}</p>
                                {event.resource.displayId && <p className="text-[10px] text-primary/80 font-medium tracking-tight">Documento: {event.resource.displayId}</p>}
                                <p className="text-[10px] text-muted-foreground">{event.resource.date} | {event.resource.time}</p>
                              </div>
                              <div className="grid grid-cols-1 gap-1">
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="h-7 justify-start text-[11px] text-green-600 hover:text-green-700 hover:bg-green-50"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateAptStatus(event.resource.id, 'Confirmed');
                                  }}
                                >
                                  <CheckCircle2 className="h-3 w-3 mr-2" /> Confirmar Asistencia
                                </Button>
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="h-7 justify-start text-[11px] text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAttendedAndScheduleNext(event.resource);
                                  }}
                                >
                                  <CalendarIcon className="h-3 w-3 mr-2" /> Asistió y Agendar Sig.
                                </Button>
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="h-7 justify-start text-[11px] text-red-600 hover:text-red-700 hover:bg-red-50"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateAptStatus(event.resource.id, 'No-Show');
                                  }}
                                >
                                  <UserMinus className="h-3 w-3 mr-2" /> Marcar Inasistencia
                                </Button>
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="h-7 justify-start text-[11px]"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingApt(event.resource);
                                    setEditAptOpen(true);
                                    setActivePopover(null);
                                  }}
                                >
                                  <Plus className="h-3 w-3 mr-2 rotate-45" /> Reprogramar / Editar
                                </Button>
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="h-7 justify-start text-[11px] text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    sendWhatsAppReminder(event.resource);
                                    setActivePopover(null);
                                  }}
                                >
                                  <MessageSquare className="h-3 w-3 mr-2" /> Enviar Recordatorio
                                </Button>
                              </div>
                            </div>
                          </PopoverContent>
                        </Popover>
                      );
                    }
                  }}
                  views={[Views.MONTH, Views.WORK_WEEK, Views.DAY, Views.AGENDA]}
                  defaultView={Views.MONTH}
                  style={{ height: '100%', minHeight: '600px' }}
                  culture="es"
                  messages={{
                    next: "Sig.",
                    previous: "Ant.",
                    today: "Hoy",
                    month: "Mes",
                    week: "Semana (Lab.)",
                    work_week: "Semana",
                    day: "Día",
                    agenda: "Agenda",
                    date: "Fecha",
                    time: "Hora",
                    event: "Evento"
                  }}
                  onSelectEvent={() => {}}
                  eventPropGetter={(event: any) => {
                    const status = event.resource.status;
                    const provider = event.resource.provider;
                    
                    let backgroundColor = getDocColor(provider);
                    let opacity = 1;
                    let border = '1px solid rgba(255,255,255,0.1)';

                    if (status === 'Confirmed') {
                      border = '1px solid rgba(255,255,255,0.5)';
                    } else if (status === 'No-Show' || status === 'No-show') {
                      backgroundColor = '#ef4444';
                    } else if (status === 'Cancelled') {
                      backgroundColor = '#94a3b8';
                      opacity = 0.6;
                    }
                    
                    return {
                      style: {
                        backgroundColor,
                        opacity,
                        border,
                        borderRadius: '4px',
                        fontSize: '11px',
                        color: 'white',
                        fontWeight: 500,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
                        margin: '1px 0'
                      }
                    };
                  }}
                  tooltipAccessor={(event: any) => {
                    const s = event.resource.status.toLowerCase();
                    const statusLabel = t(`appointments.${s === 'no-show' ? 'no_show_label' : s}`, event.resource.status);
                    const idLabel = event.resource.displayId ? ` (ID: ${event.resource.displayId})` : '';
                    return `${event.resource.patientName}${idLabel} - Dr(a). ${event.resource.provider} (${statusLabel})`;
                  }}
                />
              )}
            </div>
          </div>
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
                          onClick={() => setChatInput("Asigna cita a 1010101010 con Dr. Peña para lunes 2026-05-25 a las 09:00 AM")}
                          className="text-indigo-600 hover:underline text-left text-[11px]"
                        >
                          "Asigna a 1010101010 con Dr. Peña para 2026-05-25 a 09:00 AM"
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

              {/* Patient Basic Info Card */}
              <div className="mt-2 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2 mb-2">
                  <div className="h-2 w-2 rounded-full bg-indigo-500"></div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Datos Básicos del Paciente</h4>
                </div>
                {(() => {
                  const profile = editingPatientProfile;
                  const searchId = String(editingApt.patientId || "").toLowerCase();
                  const aptName = String(editingApt.patientName || "").toLowerCase().trim();

                  const patient = patients.find(p => {
                    const pId = String(p.id || "").toLowerCase();
                    const pMrn = String(p.mrn || "").toLowerCase();
                    const pPatId = String(p.patientId || "").toLowerCase();
                    const pName = `${p.lastName || ""}, ${p.firstName || ""}`.toLowerCase().trim();
                    const pNameAlt = `${p.lastName || ""},${p.firstName || ""}`.toLowerCase().trim();
                    
                    return pId === searchId || pMrn === searchId || pPatId === searchId || 
                           pName === aptName || pNameAlt === aptName;
                  });
                  
                  // Prioritize profile data, fallback to global patient data, then appointment data
                  const firstName = profile?.demographics?.firstName || profile?.firstName || patient?.firstName || "";
                  const lastName = profile?.demographics?.lastName || profile?.lastName || patient?.lastName || "";
                  const fullName = (firstName || lastName) 
                    ? `${lastName}${lastName && firstName ? ', ' : ''}${firstName}` 
                    : (profile?.patientName || patient?.name || editingApt.patientName);
                  
                  const docId = profile?.mrn || profile?.demographics?.mrn || patient?.mrn || patient?.patientId || editingApt.patientId || 'N/A';
                  const phone = profile?.contact?.phone || patient?.phone || 'Sin teléfono';
                  const correo = profile?.contact?.correo || profile?.contact?.email || patient?.correo || patient?.email || 'Sin correo';
                  
                  return (
                    <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                      <div>
                        <span className="text-muted-foreground block">Nombre Completo:</span>
                        <span className="font-semibold">{fullName}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Documento:</span>
                        <span className="font-semibold font-mono">{String(docId)}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Contacto:</span>
                        <span className="font-semibold">{phone}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Correo:</span>
                        <span className="font-semibold truncate block max-w-[150px]" title={correo}>{correo}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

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
                <div className="space-y-2 text-xs">
                  <Label>Estado de la Cita</Label>
                  <Select value={editingApt.status} onValueChange={v => setEditingApt({...editingApt, status: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Scheduled">Programada (Scheduled)</SelectItem>
                      <SelectItem value="Confirmed">Confirmada (Confirmed)</SelectItem>
                      <SelectItem value="Unconfirmed">Sin Confirmar (Unconfirmed)</SelectItem>
                      <SelectItem value="Attended">Asistió (Attended)</SelectItem>
                      <SelectItem value="No-Show">No Asistió (No-Show)</SelectItem>
                      <SelectItem value="Canceled">Cancelada (Canceled)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {conflictAlert && (
                  <div className="p-2 bg-amber-50 border border-amber-200 rounded-md">
                    <div className="flex items-center gap-2 text-amber-800 text-[11px] font-bold">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Conflicto de Horario
                    </div>
                    <p className="text-[10px] text-amber-700 mt-0.5">
                      Esta franja ya está ocupada por {conflictAlert.patientName} con el mismo especialista.
                    </p>
                  </div>
                )}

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
      <Dialog 
        open={!!appointmentToDelete} 
        onOpenChange={(open) => !open && setAppointmentToDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-red-600 flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              {i18n.language === 'es' ? "Confirmar Eliminación" : "Confirm Deletion"}
            </DialogTitle>
            <DialogDescription className="pt-2">
              {i18n.language === 'es' 
                ? `¿Está realmente seguro de eliminar la cita de ${appointmentToDelete?.patientName}? Esta acción es irreversible pero dejará una huella de auditoría en los eventos del paciente.`
                : `Are you sure you want to delete the appointment for ${appointmentToDelete?.patientName}? This action is irreversible but will leave an audit trail in the clinical events.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setAppointmentToDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={isSubmitting}>
              {isSubmitting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {i18n.language === 'es' ? "Eliminando..." : "Deleting..."}</>
              ) : (
                i18n.language === 'es' ? "Eliminar Cita y Registrar" : "Delete and Log Event"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
