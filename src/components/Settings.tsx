import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Save, Plus, Trash2, UserPlus, Mail } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export function Settings() {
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
                      <SelectItem value="NURSE">Enfermería</SelectItem>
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
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>{user.role}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => removeUser(user.id)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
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
