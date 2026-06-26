import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Save, Plus, Trash2, UserPlus, Mail, Edit, Check, X, FileSpreadsheet, Loader2, ShieldCheck, MessageSquare } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { getSpreadsheetId, setSpreadsheetId, exportPatientsToSpreadsheet } from "@/services/sheets";
import { initAuth, googleSignIn, getAccessToken } from "@/services/auth";
import { db } from "@/lib/firebase";
import { collection, getDocs, doc, updateDoc, deleteDoc, query, orderBy, writeBatch, setDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { Cloud, Database, RefreshCw, AlertCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";

export function Settings() {
  const { role: currentUserRole } = useAuth();
  const isAdminUser = currentUserRole === "ADMIN" || currentUserRole === "SUPER_ADMIN";

  const [sheetId, setSheetIdState] = useState(getSpreadsheetId());
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleSaveSheetId = () => {
    setSpreadsheetId(sheetId);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const [needsAuth, setNeedsAuth] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupSuccess, setBackupSuccess] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupCount, setBackupCount] = useState<number>(0);

  useEffect(() => {
    const unsubscribe = initAuth(
      () => setNeedsAuth(false),
      () => setNeedsAuth(true)
    );
    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, []);

  const handlePatientsBackup = async () => {
    setIsBackingUp(true);
    setBackupError(null);
    setBackupSuccess(false);

    try {
      let currentToken = await getAccessToken();
      if (!currentToken || needsAuth) {
        const result = await googleSignIn();
        if (!result) {
          setIsBackingUp(false);
          return;
        }
        setNeedsAuth(false);
      }

      // Load all patients from Firestore safely
      const querySnapshot = await getDocs(collection(db, "patients"));
      const patientsListInstance = querySnapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));

      if (patientsListInstance.length === 0) {
        throw new Error("No hay pacientes registrados en el sistema para respaldar.");
      }

      await exportPatientsToSpreadsheet(sheetId, patientsListInstance);
      setBackupCount(patientsListInstance.length);
      setBackupSuccess(true);
    } catch (error: any) {
      console.error("Backup error:", error);
      if (error.message?.includes("401") || error.message?.includes("token")) {
        setNeedsAuth(true);
      }
      setBackupError(error.message || String(error));
    } finally {
      setIsBackingUp(false);
    }
  };
  const formatRole = (role: string) => {
    switch (role) {
      case "ADMIN": return "Administrador";
      case "NEPHROLOGIST": return "Nefrólogo";
      case "NURSE_PRE": return "Enfermera Pre-Trasplante";
      case "NURSE_POST": return "Enfermera Post-Trasplante";
      case "NURSE_AUX": return "Auxiliar de Enfermería";
      default: return role;
    }
  };

  const [config, setConfig] = useState<any>({
    reminders: {
      emailContacts: [],
      autoSend: false,
      whatsapp: {
        enabled: false,
        phoneNumberId: "",
        apiToken: "",
        templateName: "",
        autoSendReminders: false
      }
    },
    nephrologists: ["Dr. Peña", "Dra. Parra", "Dr. Gelvez"],
    users: []
  });
  
  const [loading, setLoading] = useState(true);
  const [firestoreUsers, setFirestoreUsers] = useState<any[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  
  // Modals / forms state
  const [newEmail, setNewEmail] = useState("");
  const [newDoc, setNewDoc] = useState("");
  const [editingDoc, setEditingDoc] = useState<string | null>(null);
  const [editDocName, setEditDocName] = useState("");
  
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ displayName: "", email: "", role: "NURSE_PRE" });

  const [preAuthorizedUsers, setPreAuthorizedUsers] = useState<any[]>([]);
  const [preAuthLoading, setPreAuthLoading] = useState(true);
  const [newPreAuth, setNewPreAuth] = useState({ email: "", role: "NURSE_PRE" });

  useEffect(() => {
    fetchSettings();
    if (isAdminUser) {
      fetchFirestoreUsers();
      fetchPreAuthorizedUsers();
    }
  }, [isAdminUser]);

  const fetchSettings = async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      setConfig(data);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching settings:", error);
      setLoading(false);
    }
  };

  const fetchPreAuthorizedUsers = async () => {
    setPreAuthLoading(true);
    try {
      const q = query(collection(db, "pre_authorized_users"));
      const querySnapshot = await getDocs(q);
      const preAuth: any[] = [];
      querySnapshot.forEach((doc) => {
        preAuth.push({ id: doc.id, ...doc.data() });
      });
      setPreAuthorizedUsers(preAuth);
    } catch (error) {
      console.error("Error fetching pre-authorized users:", error);
    } finally {
      setPreAuthLoading(false);
    }
  };

  const fetchFirestoreUsers = async () => {
    setUsersLoading(true);
    try {
      const q = query(collection(db, "users"), orderBy("createdAt", "desc"));
      const querySnapshot = await getDocs(q);
      const users: any[] = [];
      querySnapshot.forEach((doc) => {
        users.push({ id: doc.id, ...doc.data() });
      });
      setFirestoreUsers(users);
    } catch (error) {
      console.error("Error fetching users from firestore:", error);
    } finally {
      setUsersLoading(false);
    }
  };

  const saveConfig = async (newConfig: any) => {
    setConfig(newConfig);
    try {
      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newConfig)
      });
    } catch (error) {
      console.error("Error saving settings:", error);
    }
  };

  const addEmail = () => {
    if (newEmail && !config.reminders.emailContacts.includes(newEmail)) {
      saveConfig({
        ...config,
        reminders: {
          ...config.reminders,
          emailContacts: [...config.reminders.emailContacts, newEmail]
        }
      });
      setNewEmail("");
    }
  };

  const removeEmail = (email: string) => {
    saveConfig({
      ...config,
      reminders: {
        ...config.reminders,
        emailContacts: config.reminders.emailContacts.filter((e: string) => e !== email)
      }
    });
  };

  const addDoc = () => {
    if (newDoc && !config.nephrologists.includes(newDoc)) {
      saveConfig({
        ...config,
        nephrologists: [...config.nephrologists, newDoc]
      });
      setNewDoc("");
    }
  };

  const removeDoc = (docName: string) => {
    saveConfig({
      ...config,
      nephrologists: config.nephrologists.filter((d: string) => d !== docName)
    });
  };

  const startEditDoc = (docName: string) => {
    setEditingDoc(docName);
    setEditDocName(docName);
  };

  const cancelEditDoc = () => {
    setEditingDoc(null);
    setEditDocName("");
  };

  const saveEditDoc = () => {
    if (!editDocName || !editDocName.trim() || !editingDoc) return;
    const trimmedNewName = editDocName.trim();
    if (trimmedNewName === editingDoc) {
      cancelEditDoc();
      return;
    }
    
    if (config.nephrologists.includes(trimmedNewName)) {
      alert("Este nefrólogo ya existe.");
      return;
    }

    const updatedNephrologists = config.nephrologists.map((d: string) => d === editingDoc ? trimmedNewName : d);
    const updatedSchedules = { ...(config.doctorSchedules || {}) };
    if (updatedSchedules[editingDoc]) {
      updatedSchedules[trimmedNewName] = updatedSchedules[editingDoc];
      delete updatedSchedules[editingDoc];
    }

    saveConfig({
      ...config,
      nephrologists: updatedNephrologists,
      doctorSchedules: updatedSchedules
    });

    cancelEditDoc();
  };
  
  const removeFirestoreUser = async (id: string) => {
    if (!window.confirm("¿Estás seguro de que deseas eliminar el acceso de este usuario?")) return;
    try {
      await deleteDoc(doc(db, "users", id));
      setFirestoreUsers(prev => prev.filter(u => u.id !== id));
    } catch (error) {
      console.error("Error removing user:", error);
      alert("Error al eliminar el usuario. Es posible que no tengas permisos suficientes.");
    }
  };

  const addPreAuth = async () => {
    if (!newPreAuth.email || !newPreAuth.role) return;
    try {
      const emailLower = newPreAuth.email.toLowerCase();
      const docRef = doc(db, "pre_authorized_users", emailLower);
      await setDoc(docRef, {
        email: emailLower,
        role: newPreAuth.role,
        createdAt: new Date().toISOString()
      }, { merge: true });
      
      alert(`¡Correo ${emailLower} pre-autorizado con éxito con rol "${formatRole(newPreAuth.role)}"!`);
      fetchPreAuthorizedUsers();
      setNewPreAuth({ email: "", role: "NURSE_PRE" });
    } catch (error: any) {
      console.error("Error adding pre-authorization:", error);
      alert("Error al guardar la pre-autorización: " + (error.message || String(error)));
    }
  };

  const removePreAuth = async (email: string) => {
    if (!window.confirm("¿Eliminar autorización para " + email + "?")) return;
    try {
      await deleteDoc(doc(db, "pre_authorized_users", email.toLowerCase()));
      setPreAuthorizedUsers(prev => prev.filter(u => u.email !== email));
      alert(`¡Autorización para ${email} eliminada correctamente!`);
    } catch (error: any) {
      console.error("Error removing pre-authorization:", error);
      alert("Error al eliminar la pre-autorización: " + (error.message || String(error)));
    }
  };

  const startEditUser = (user: any) => {
    setEditingUserId(user.id);
    setEditForm({ 
      displayName: user.displayName || "", 
      email: user.email || "", 
      role: user.role || "NURSE_PRE" 
    });
  };

  const saveUserEdit = async (id: string) => {
    try {
      const userRef = doc(db, "users", id);
      await updateDoc(userRef, {
        role: editForm.role
      });
      
      setFirestoreUsers(prev => prev.map(u => u.id === id ? { ...u, role: editForm.role } : u));
      setEditingUserId(null);
    } catch (error) {
      console.error("Error updating user role:", error);
      alert("Error al actualizar el rol del usuario.");
    }
  };

  if (loading) return <div className="p-8 text-center">Cargando configuración...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Configuración de la Plataforma</h2>
        <p className="text-muted-foreground">Gestiona recordatorios, personal médico y accesos.</p>
      </div>

      <Tabs defaultValue="notifications" className="w-full">
        <TabsList>
          <TabsTrigger value="notifications">Recordatorios y Notificaciones</TabsTrigger>
          <TabsTrigger value="whatsapp">WhatsApp Cloud API</TabsTrigger>
          <TabsTrigger value="doctors">Nefrólogos y Personal</TabsTrigger>
          <TabsTrigger value="users">Gestión de Usuarios</TabsTrigger>
          <TabsTrigger value="system">Sistema</TabsTrigger>
        </TabsList>
        
        <TabsContent value="notifications" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Destinatarios de Recordatorios</CardTitle>
              <CardDescription>
                Correos electrónicos que recibirán las alertas automáticas de desviaciones, citas vencidas y laboratorios pendientes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-2">
                <Switch 
                  id="auto-send" 
                  checked={config.reminders.autoSend}
                  onCheckedChange={(c) => saveConfig({...config, reminders: {...config.reminders, autoSend: c}})}
                />
                <Label htmlFor="auto-send">Enviar correos diarios automáticos (Cron a las 08:00 AM)</Label>
              </div>
              
              <div className="flex space-x-2">
                <Input 
                  placeholder="ejemplo@hospital.com" 
                  value={newEmail} 
                  onChange={e => setNewEmail(e.target.value)}
                  type="email"
                />
                <Button onClick={addEmail}><Plus className="h-4 w-4 mr-2"/> Agregar Correo</Button>
              </div>
              
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Correo Electrónico</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {config.reminders.emailContacts.map((email: string) => (
                      <TableRow key={email}>
                        <TableCell className="font-medium flex items-center">
                          <Mail className="h-4 w-4 mr-2 text-muted-foreground" />
                          {email}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => removeEmail(email)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {config.reminders.emailContacts.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={2} className="text-center text-muted-foreground py-4">No hay correos configurados.</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                Configuración de Google Sheets (Importación)
              </CardTitle>
              <CardDescription>
                Define el ID del documento de Google Sheets utilizado para sincronizar e importar pacientes de la Lista de Espera y Candidatos.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="spreadsheet-id" className="font-semibold text-slate-800">ID de Google Sheet</Label>
                <div className="flex gap-2">
                  <Input 
                    id="spreadsheet-id"
                    value={sheetId}
                    onChange={(e) => setSheetIdState(e.target.value)}
                    placeholder="Ej. 1IqdrWFbugOtMlFjdG4VVgJLHZwIEyxKR"
                    className="font-mono text-xs max-w-xl"
                  />
                  <Button onClick={handleSaveSheetId} variant="default" className="bg-emerald-600 hover:bg-emerald-700 whitespace-nowrap">
                    <Save className="h-4 w-4 mr-2" /> Guardar ID
                  </Button>
                </div>
                {saveSuccess && (
                  <p className="text-xs text-emerald-600 font-semibold animate-pulse">✓ ¡ID de Google Sheet guardado exitosamente!</p>
                )}
              </div>

              <div className="border-t pt-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-slate-50 p-4 rounded-lg border">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <Cloud className="h-4.5 w-4.5 text-emerald-600 animate-pulse" />
                      Respaldo Activo de Pacientes
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5 max-w-xl leading-relaxed">
                      Escribe o actualiza los registros completos de los pacientes en la pestaña <code className="bg-emerald-50 border border-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-mono font-bold text-[10px]">'Respaldo Pacientes'</code> de tu documento de Sheets.
                    </p>
                  </div>
                  <div className="shrink-0">
                    {needsAuth ? (
                      <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 flex items-center gap-1.5 px-3 py-1 text-xs">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                        Requiere Conectar Google
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800 flex items-center gap-1.5 px-3 py-1 text-xs">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        OAuth Conectado
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Button 
                    onClick={handlePatientsBackup} 
                    disabled={isBackingUp || !sheetId}
                    variant="outline" 
                    className="border-emerald-600/30 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 h-9 text-xs font-semibold"
                  >
                    {isBackingUp ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> Creando respaldo de pacientes...
                      </>
                    ) : (
                      <>
                        <Database className="h-4 w-4 mr-2 text-emerald-600" /> Generar copia de respaldo en Google Sheets
                      </>
                    )}
                  </Button>
                </div>

                {backupSuccess && (
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-start gap-2.5 max-w-3xl">
                    <Check className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0 bg-white rounded-full border p-0.5" />
                    <div>
                      <p className="font-bold text-emerald-950">¡Respaldo de pacientes completado exitosamente!</p>
                      <p className="mt-1 leading-relaxed text-emerald-850">
                        Se han guardado <strong className="font-bold text-emerald-950">{backupCount}</strong> expedientes de pacientes en la pestaña <code className="bg-emerald-100/50 px-1 py-0.5 rounded font-mono font-bold text-[10px]">'Respaldo Pacientes'</code>. El respaldo preserva identificadores clínicos, HLA, tipo de sangre, fase actual, EPS, regional y toda la información operativa del portal.
                      </p>
                    </div>
                  </div>
                )}

                {backupError && (
                  <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-red-800 text-xs flex items-start gap-2.5 max-w-3xl">
                    <AlertCircle className="h-4.5 w-4.5 text-red-650 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-bold text-red-950">Error al realizar el respaldo</p>
                      <p className="mt-1 leading-relaxed text-red-800">{backupError}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800 space-y-2.5">
                <p className="font-bold text-amber-950 flex items-center gap-1.5">
                  ⚠️ Nota de compatibilidad sobre archivos de Excel (.xlsx):
                </p>
                <p className="leading-relaxed">
                  Si ves un error que dice <strong>"This operation is not supported for this document. The document must not be an Office file."</strong>, significa que el archivo cargado en Google Drive está en formato de Excel de Microsoft (.xlsx).
                </p>
                <p className="font-semibold text-amber-900 mt-2">Cómo resolverlo en 3 simples pasos:</p>
                <ol className="list-decimal pl-5 space-y-1 text-slate-700">
                  <li>Abre ese archivo (.xlsx) cargado en tu navegador usando Google Drive.</li>
                  <li>En el menú superior de Google Sheets, haz clic en <strong className="text-slate-900">Archivo</strong> &gt; <strong className="text-slate-900">Guardar como hoja de cálculo de Google</strong>.</li>
                  <li>Esto generará un nuevo archivo nativo de Google Sheets. Abre ese nuevo documento, copia su ID de la barra de direcciones (es la cadena larga de caracteres entre <code className="bg-amber-100 px-1 py-0.5 rounded text-amber-900 font-medium">/d/</code> y <code className="bg-amber-100 px-1 py-0.5 rounded text-amber-900 font-medium">/edit</code>) y colócalo aquí arriba.</li>
                </ol>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="whatsapp" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-emerald-500" />
                WhatsApp Cloud API
              </CardTitle>
              <CardDescription>
                Configura la integración oficial de Meta para enviar recordatorios automáticos de citas directamente al teléfono del paciente.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center space-x-2 pb-4 border-b">
                <Switch 
                  id="wa-enabled" 
                  checked={config.reminders?.whatsapp?.enabled}
                  onCheckedChange={(c) => saveConfig({...config, reminders: {...config.reminders, whatsapp: {...config.reminders.whatsapp, enabled: c}}})}
                />
                <Label htmlFor="wa-enabled" className="font-bold">Activar Integración WhatsApp</Label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <div className="space-y-2">
                  <Label>ID de Teléfono (v18.0+)</Label>
                  <Input 
                    value={config.reminders?.whatsapp?.phoneNumberId || ""} 
                    onChange={e => saveConfig({...config, reminders: {...config.reminders, whatsapp: {...config.reminders.whatsapp, phoneNumberId: e.target.value}}})}
                    placeholder="Ej: 1093847293847" 
                  />
                  <p className="text-[10px] text-muted-foreground">Obtenido desde el panel de desarrolladores de Meta.</p>
                </div>
                <div className="space-y-2">
                  <Label>System User Access Token</Label>
                  <Input 
                    type="password"
                    value={config.reminders?.whatsapp?.apiToken || ""} 
                    onChange={e => saveConfig({...config, reminders: {...config.reminders, whatsapp: {...config.reminders.whatsapp, apiToken: e.target.value}}})}
                    placeholder="EAAB..." 
                  />
                  <p className="text-[10px] text-muted-foreground">Token de sistema con permisos whatsapp_business_messaging.</p>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <Label>Nombre de la Plantilla (Template Name)</Label>
                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">Recomendado</Badge>
                  </div>
                  <div className="flex gap-2">
                    <Input 
                      value={config.reminders?.whatsapp?.templateName || ""} 
                      onChange={e => saveConfig({...config, reminders: {...config.reminders, whatsapp: {...config.reminders.whatsapp, templateName: e.target.value}}})}
                      placeholder="recordatorio_cita_v2" 
                    />
                    <Button variant="outline" className="shrink-0">
                      <MessageSquare className="h-4 w-4 mr-2" /> Probar
                    </Button>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-2 bg-slate-50 p-2 rounded border border-dashed">
                    <strong>Estructura variable sugerida:</strong><br />
                    Hola {'{{1}}'}, te recordamos tu cita el día {'{{2}}'} a las {'{{3}}'}. Por favor confirma tu asistencia.
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-4 border-t">
                <Switch 
                  id="wa-auto" 
                  checked={config.reminders?.whatsapp?.autoSendReminders}
                  onCheckedChange={(c) => saveConfig({...config, reminders: {...config.reminders, whatsapp: {...config.reminders.whatsapp, autoSendReminders: c}}})}
                />
                <Label htmlFor="wa-auto">Enviar recordatorios 24h antes de cada cita automáticamente</Label>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="doctors" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Nefrólogos Disponibles</CardTitle>
              <CardDescription>
                Lista de médicos especialistas para asignar citas de evaluación y seguimiento post-trasplante.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex space-x-2">
                <Input 
                  placeholder="Nombre del Doctor" 
                  value={newDoc} 
                  onChange={e => setNewDoc(e.target.value)}
                />
                <Button onClick={addDoc}><Plus className="h-4 w-4 mr-2"/> Agregar Médico</Button>
              </div>
              
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nombre del Profesional</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {config.nephrologists.map((docName: string) => (
                      <TableRow key={docName}>
                        <TableCell className="font-medium">
                          {editingDoc === docName ? (
                            <div className="flex items-center space-x-2 max-w-sm">
                              <Input
                                value={editDocName}
                                onChange={e => setEditDocName(e.target.value)}
                                className="h-8"
                              />
                              <Button variant="outline" size="sm" onClick={saveEditDoc} className="h-8 px-2 text-green-600 hover:text-green-700">
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button variant="outline" size="sm" onClick={cancelEditDoc} className="h-8 px-2 text-slate-500 hover:text-slate-600">
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : (
                            <span>{docName}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end space-x-1">
                            {editingDoc !== docName && (
                              <>
                                <Button variant="ghost" size="sm" onClick={() => startEditDoc(docName)}>
                                  <Edit className="h-4 w-4 text-slate-500 hover:text-slate-700" />
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => removeDoc(docName)}>
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                Gestión de Accesos a la Plataforma (RBAC)
              </CardTitle>
              <CardDescription>
                Administra los perfiles y permisos de los profesionales registrados. Los usuarios se crean automáticamente al iniciar sesión con Google por primera vez.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              
              {!isAdminUser ? (
                <div className="p-8 text-center bg-slate-50 border rounded-lg">
                  <p className="text-slate-500 italic">No tienes permisos de administrador para gestionar usuarios.</p>
                </div>
              ) : usersLoading ? (
                <div className="p-12 text-center">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-indigo-500 mb-2" />
                  <p className="text-sm text-slate-500 font-medium">Cargando base de usuarios...</p>
                </div>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Profesional</TableHead>
                        <TableHead>Correo Institucional</TableHead>
                        <TableHead>Rol Asignado</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {firestoreUsers.map((user: any) => (
                        <TableRow key={user.id}>
                          {editingUserId === user.id ? (
                            <>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <div className="h-6 w-6 rounded-full bg-slate-100 flex items-center justify-center text-[10px] overflow-hidden">
                                    {user.photoURL ? <img src={user.photoURL} alt="" /> : (user.displayName || '?').charAt(0)}
                                  </div>
                                  <span className="font-bold text-sm">{user.displayName}</span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <span className="font-mono text-xs text-slate-600">{user.email}</span>
                              </TableCell>
                              <TableCell>
                                <Select 
                                  value={editForm.role} 
                                  onValueChange={v => setEditForm({...editForm, role: v})}
                                >
                                  <SelectTrigger className="h-8 py-0"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="ADMIN">Administrador</SelectItem>
                                    <SelectItem value="NEPHROLOGIST">Nefrólogo</SelectItem>
                                    <SelectItem value="NURSE_PRE">Enfermera Pre-Trasplante</SelectItem>
                                    <SelectItem value="NURSE_POST">Enfermera Post-Trasplante</SelectItem>
                                    <SelectItem value="NURSE_AUX">Auxiliar de Enfermería</SelectItem>
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell className="text-right space-x-1 whitespace-nowrap">
                                <Button size="sm" variant="outline" className="h-8 w-8 p-0 text-emerald-600" onClick={() => saveUserEdit(user.id)}>
                                  <Check className="h-4 w-4" />
                                </Button>
                                <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => setEditingUserId(null)}>
                                  <X className="h-4 w-4 text-slate-500" />
                                </Button>
                              </TableCell>
                            </>
                          ) : (
                            <>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <div className="h-7 w-7 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-600 overflow-hidden shadow-xs">
                                    {user.photoURL ? <img src={user.photoURL} alt="" /> : (user.displayName || '?').charAt(0)}
                                  </div>
                                  <span className="font-bold text-slate-800">{user.displayName}</span>
                                </div>
                              </TableCell>
                              <TableCell className="font-mono text-xs text-slate-600">{user.email}</TableCell>
                              <TableCell>
                                <Badge variant="outline" className={`font-semibold shadow-xs ${
                                  user.role === 'ADMIN' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                  user.role === 'NEPHROLOGIST' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                  'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}>
                                  {formatRole(user.role)}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right space-x-1 whitespace-nowrap">
                                <Button variant="ghost" size="sm" onClick={() => startEditUser(user)} title="Editar Rol">
                                  <Edit className="h-4 w-4 text-slate-500 hover:text-indigo-600" />
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => removeFirestoreUser(user.id)} title="Eliminar Acceso">
                                  <Trash2 className="h-4 w-4 text-rose-500 hover:text-rose-700" />
                                </Button>
                              </TableCell>
                            </>
                          )}
                        </TableRow>
                      ))}
                      {firestoreUsers.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center text-muted-foreground py-12">
                            No hay usuarios registrados en el sistema de autenticación.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-indigo-700">
                <UserPlus className="h-5 w-5" />
                Pre-autorización de Correos (Invitaciones)
              </CardTitle>
              <CardDescription>
                Define qué correos electrónicos tienen permiso para ingresar y qué rol tendrán asignado al entrar por primera vez.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 md:grid-cols-3 p-4 border rounded-md bg-slate-50">
                <div className="space-y-2">
                  <Label>Correo Institucional</Label>
                  <Input 
                    value={newPreAuth.email} 
                    onChange={e => setNewPreAuth({...newPreAuth, email: e.target.value})} 
                    placeholder="ej. profesional@hospital.com" 
                  />
                </div>
                <div className="space-y-2">
                  <Label>Rol a Asignar</Label>
                  <Select value={newPreAuth.role} onValueChange={v => setNewPreAuth({...newPreAuth, role: v})}>
                    <SelectTrigger><SelectValue/></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NEPHROLOGIST">Nefrólogo</SelectItem>
                      <SelectItem value="NURSE_PRE">Enfermera Pre-Trasplante</SelectItem>
                      <SelectItem value="NURSE_POST">Enfermera Post-Trasplante</SelectItem>
                      <SelectItem value="NURSE_AUX">Auxiliar de Enfermería</SelectItem>
                      <SelectItem value="ADMIN">Administrador</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button onClick={addPreAuth} className="w-full bg-indigo-600 hover:bg-indigo-700">
                    <UserPlus className="h-4 w-4 mr-2" /> Autorizar Correo
                  </Button>
                </div>
              </div>

              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Correo Autorizado</TableHead>
                      <TableHead>Rol Pre-asignado</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preAuthorizedUsers.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-sm">{item.email}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-medium bg-slate-100 text-slate-700">
                            {formatRole(item.role)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => removePreAuth(item.email)}>
                            <Trash2 className="h-4 w-4 text-rose-500" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {preAuthorizedUsers.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
                          No hay correos pre-autorizados pendientes.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="system" className="space-y-4">
          <Card>
            <CardHeader className="bg-rose-50 border-b border-rose-100 rounded-t-xl">
              <CardTitle className="text-rose-700 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5" />
                Puesta en Producción
              </CardTitle>
              <CardDescription className="text-rose-600/80">
                Esta acción eliminará todos los pacientes y citas existentes en la base de datos y creará 4 pacientes de ejemplo (uno por estado) con sus respectivas citas para iniciar operaciones en blanco. Esta acción es <strong>irreversible</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <Button 
                variant="destructive" 
                onClick={async () => {
                  if (!window.confirm("¿ESTÁ COMPLETAMENTE SEGURO? Esta acción ELIMINARÁ todos los datos transaccionales de la base de datos y configurará ejemplos de producción. Escriba 'CONFIRMAR' para proceder.")) return;
                  const input = window.prompt("Escriba CONFIRMAR para aplicar el restablecimiento a producción");
                  if (input !== "CONFIRMAR") {
                     alert("Operación cancelada.");
                     return;
                  }
                  
                  try {
                    const batch = writeBatch(db);
                    
                    // 1. Delete all patients
                    const patientsSnap = await getDocs(collection(db, "patients"));
                    patientsSnap.forEach(snap => batch.delete(snap.ref));
                    
                    // 2. Delete all appointments
                    const aptsSnap = await getDocs(collection(db, "appointments"));
                    aptsSnap.forEach(snap => batch.delete(snap.ref));
                    
                    // 3. Create 4 Patients
                    const p1Ref = doc(collection(db, "patients"));
                    batch.set(p1Ref, { patientName: "Evaluación, Ejemplo", firstName: "Ejemplo", lastName: "Evaluación", mrn: "EVAL-001", patientId: "EVAL-001", transplantStatus: "Evaluación", dob: "1980-01-01", sex: "M", bloodType: "O+" });
                    
                    const p2Ref = doc(collection(db, "patients"));
                    batch.set(p2Ref, { patientName: "Espera Activo, Ejemplo", firstName: "Ejemplo", lastName: "Espera Activo", mrn: "ACT-001", patientId: "ACT-001", transplantStatus: "ACTIVE", dob: "1985-05-15", sex: "F", bloodType: "A+" });
                    
                    const p3Ref = doc(collection(db, "patients"));
                    batch.set(p3Ref, { patientName: "Espera Inactivo, Ejemplo", firstName: "Ejemplo", lastName: "Espera Inactivo", mrn: "INACT-001", patientId: "INACT-001", transplantStatus: "WAITLIST_INACTIVE", dob: "1970-10-20", sex: "M", bloodType: "B+" });
                    
                    const p4Ref = doc(collection(db, "patients"));
                    batch.set(p4Ref, { patientName: "Trasplantado, Ejemplo", firstName: "Ejemplo", lastName: "Trasplantado", mrn: "TX-001", patientId: "TX-001", transplantStatus: "POST_TRANSPLANT", dob: "1990-12-30", sex: "F", bloodType: "O-", transplantDate: "2024-01-15" });
                    
                    // 4. Create Appointments
                    const now = new Date();
                    const pastDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                    const futureDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
                    
                    const pad = (num: number) => num.toString().padStart(2, '0');
                    const pDateStr = `${pastDate.getFullYear()}-${pad(pastDate.getMonth() + 1)}-${pad(pastDate.getDate())}`;
                    const fDateStr = `${futureDate.getFullYear()}-${pad(futureDate.getMonth() + 1)}-${pad(futureDate.getDate())}`;
                    
                    const appendApt = (patientId: string, pName: string, date: string, time: string, status: string) => {
                      const aptRef = doc(collection(db, "appointments"));
                      batch.set(aptRef, { patientId, patientName: pName, date, time, provider: "Dr. Peña", type: "FOLLOWUP", status });
                    };
                    
                    appendApt(p1Ref.id, "Evaluación, Ejemplo", pDateStr, "09:00", "Attended");
                    appendApt(p1Ref.id, "Evaluación, Ejemplo", fDateStr, "09:00", "Scheduled");
                    
                    appendApt(p2Ref.id, "Espera Activo, Ejemplo", pDateStr, "09:30", "Attended");
                    appendApt(p2Ref.id, "Espera Activo, Ejemplo", fDateStr, "09:30", "Scheduled");
                    
                    appendApt(p3Ref.id, "Espera Inactivo, Ejemplo", pDateStr, "10:00", "Attended");
                    appendApt(p3Ref.id, "Espera Inactivo, Ejemplo", fDateStr, "10:00", "Scheduled");
                    
                    appendApt(p4Ref.id, "Trasplantado, Ejemplo", pDateStr, "10:30", "Attended");
                    appendApt(p4Ref.id, "Trasplantado, Ejemplo", fDateStr, "10:30", "Scheduled");

                    await batch.commit();
                    alert("Base de datos restablecida correctamente a Producción. Recargue la página para ver los cambios.");
                    window.location.reload();
                  } catch (e: any) {
                    console.error("Error resetting to production:", e);
                    alert("Error restableciendo datos: " + e.message);
                  }
                }}
              >
                <Trash2 className="h-4 w-4 mr-2" /> Ejecutar Reestablecimiento de Producción
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
