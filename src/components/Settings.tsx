import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Save, Plus, Trash2, UserPlus, Mail, Edit, Check, X, FileSpreadsheet } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { getSpreadsheetId, setSpreadsheetId } from "@/services/sheets";

export function Settings() {
  const [sheetId, setSheetIdState] = useState(getSpreadsheetId());
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleSaveSheetId = () => {
    setSpreadsheetId(sheetId);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };
  const formatRole = (role: string) => {
    switch (role) {
      case "ADMIN": return "Administrador";
      case "DOCTOR": return "Nefrólogo";
      case "NURSE": return "Enfermería General";
      case "NURSE_PRE": return "Enfermera Pre-Trasplante";
      case "NURSE_POST": return "Enfermera Post-Trasplante";
      default: return role;
    }
  };

  const [config, setConfig] = useState<any>({
    reminders: {
      emailContacts: [],
      autoSend: false
    },
    nephrologists: ["Dr. Peña", "Dra. Parra", "Dr. Gelvez"],
    users: []
  });
  
  const [loading, setLoading] = useState(true);
  
  // Modals / forms state
  const [newEmail, setNewEmail] = useState("");
  const [newDoc, setNewDoc] = useState("");
  
  const [newUser, setNewUser] = useState({ name: "", email: "", role: "ADMIN" });
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: "", email: "", role: "ADMIN" });

  useEffect(() => {
    fetch("/api/settings")
      .then(res => res.json())
      .then(data => {
        setConfig(data);
        setLoading(false);
      });
  }, []);

  const saveConfig = async (newConfig: any) => {
    setConfig(newConfig);
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newConfig)
    });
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

  const removeDoc = (doc: string) => {
    saveConfig({
      ...config,
      nephrologists: config.nephrologists.filter((d: string) => d !== doc)
    });
  };
  
  const addUser = () => {
    if (newUser.name && newUser.email) {
      saveConfig({
        ...config,
        users: [...(config.users || []), { ...newUser, id: Date.now().toString() }]
      });
      setNewUser({ name: "", email: "", role: "ADMIN" });
    }
  };
  
  const removeUser = (id: string) => {
    saveConfig({
      ...config,
      users: (config.users || []).filter((u: any) => u.id !== id)
    });
    if (editingUserId === id) {
      setEditingUserId(null);
    }
  };

  const startEditUser = (user: any) => {
    setEditingUserId(user.id);
    setEditForm({ name: user.name, email: user.email, role: user.role });
  };

  const saveUserEdit = (id: string) => {
    if (editForm.name && editForm.email) {
      saveConfig({
        ...config,
        users: (config.users || []).map((u: any) => u.id === id ? { ...u, ...editForm } : u)
      });
      setEditingUserId(null);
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
          <TabsTrigger value="doctors">Nefrólogos y Personal</TabsTrigger>
          <TabsTrigger value="users">Gestión de Usuarios</TabsTrigger>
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
                    {config.nephrologists.map((doc: string) => (
                      <TableRow key={doc}>
                        <TableCell className="font-medium">{doc}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => removeDoc(doc)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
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

        <TabsContent value="users" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Gestión de Accesos a la Plataforma</CardTitle>
              <CardDescription>
                Crea usuarios para que los profesionales puedan registrar y editar la información clínica.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              
              <div className="grid gap-4 md:grid-cols-4 p-4 border rounded-md bg-muted/20">
                <div className="space-y-2">
                  <Label>Nombre Completo</Label>
                  <Input value={newUser.name} onChange={e => setNewUser({...newUser, name: e.target.value})} placeholder="Ej. Ana Pérez" />
                </div>
                <div className="space-y-2">
                  <Label>Correo / Usuario</Label>
                  <Input value={newUser.email} onChange={e => setNewUser({...newUser, email: e.target.value})} placeholder="ana@hospital.com" />
                </div>
                <div className="space-y-2">
                  <Label>Rol</Label>
                  <Select value={newUser.role} onValueChange={v => setNewUser({...newUser, role: v})}>
                    <SelectTrigger><SelectValue/></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ADMIN">Administrador</SelectItem>
                      <SelectItem value="DOCTOR">Nefrólogo</SelectItem>
                      <SelectItem value="NURSE">Enfermería General</SelectItem>
                      <SelectItem value="NURSE_PRE">Enfermera Pre-Trasplante</SelectItem>
                      <SelectItem value="NURSE_POST">Enfermera Post-Trasplante</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button onClick={addUser} className="w-full"><UserPlus className="h-4 w-4 mr-2" /> Crear Usuario</Button>
                </div>
              </div>

              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nombre</TableHead>
                      <TableHead>Correo / Usuario</TableHead>
                      <TableHead>Rol</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(config.users || []).map((user: any) => (
                      <TableRow key={user.id}>
                        {editingUserId === user.id ? (
                          <>
                            <TableCell>
                              <Input 
                                value={editForm.name} 
                                onChange={e => setEditForm({...editForm, name: e.target.value})} 
                                className="h-8 py-1"
                              />
                            </TableCell>
                            <TableCell>
                              <Input 
                                value={editForm.email} 
                                onChange={e => setEditForm({...editForm, email: e.target.value})} 
                                className="h-8 py-1"
                              />
                            </TableCell>
                            <TableCell>
                              <Select 
                                value={editForm.role} 
                                onValueChange={v => setEditForm({...editForm, role: v})}
                              >
                                <SelectTrigger className="h-8 py-0"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="ADMIN">Administrador</SelectItem>
                                  <SelectItem value="DOCTOR">Nefrólogo</SelectItem>
                                  <SelectItem value="NURSE">Enfermería General</SelectItem>
                                  <SelectItem value="NURSE_PRE">Enfermera Pre-Trasplante</SelectItem>
                                  <SelectItem value="NURSE_POST">Enfermera Post-Trasplante</SelectItem>
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell className="text-right space-x-1 whitespace-nowrap">
                              <Button size="sm" variant="outline" className="h-8 w-8 p-0 text-emerald-600 hover:text-emerald-700" onClick={() => saveUserEdit(user.id)}>
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => setEditingUserId(null)}>
                                <X className="h-4 w-4 text-slate-500" />
                              </Button>
                            </TableCell>
                          </>
                        ) : (
                          <>
                            <TableCell className="font-bold">{user.name}</TableCell>
                            <TableCell className="font-mono text-xs text-slate-600">{user.email}</TableCell>
                            <TableCell className="font-medium text-slate-700">{formatRole(user.role)}</TableCell>
                            <TableCell className="text-right space-x-1 whitespace-nowrap">
                              <Button variant="ghost" size="sm" onClick={() => startEditUser(user)}>
                                <Edit className="h-4 w-4 text-slate-500 hover:text-primary" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => removeUser(user.id)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    ))}
                    {(config.users || []).length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground py-4">No hay usuarios registrados aparte del sistema base.</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>

            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
