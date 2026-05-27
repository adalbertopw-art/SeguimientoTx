import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceArea } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, Activity, Beaker, Bell, CheckCircle2, AlertTriangle, FileText } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface Observation {
  resourceType: "Observation";
  id: string;
  status: string;
  code: { coding: { system: string; code: string; display: string }[] };
  effectiveDateTime: string;
  valueQuantity: { value: number; unit: string };
  referenceRange?: { low?: { value: number; unit: string }; high?: { value: number; unit: string } }[];
}

interface ProcessedData {
  date: string;
  value: number;
}

export function LabMonitoring() {
  const { t } = useTranslation();
  const [labs, setLabs] = useState<Observation[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [surveillance, setSurveillance] = useState<any>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // In a real application, ID would come from context or router params
    const patientId = "JD-8902";
    Promise.all([
      fetch(`/api/patients/${patientId}/labs`).then(res => res.json()),
      fetch('/api/labs/alerts').then(res => res.json()),
      fetch('/api/labs/surveillance').then(res => res.json())
    ]).then(([labsData, alertsData, survData]) => {
      setLabs(labsData.labResults);
      setAlerts(alertsData.activeAlerts);
      setSurveillance(survData);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  const creatinineData: ProcessedData[] = labs
    ?.filter(obs => obs.code.coding[0].code === "2160-0")
    ?.map(obs => ({
      date: new Date(obs.effectiveDateTime).toLocaleDateString(),
      value: obs.valueQuantity.value,
    })) || [];

  const tacroData: ProcessedData[] = labs
    ?.filter(obs => obs.code.coding[0].code === "Tacrolimus")
    ?.map(obs => ({
      date: new Date(obs.effectiveDateTime).toLocaleDateString(),
      value: obs.valueQuantity.value,
    })) || [];

  if (loading) {
    return <div className="p-8 flex items-center justify-center"><Activity className="animate-spin h-8 w-8 text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{t('labs.title')}</h2>
        <p className="text-muted-foreground">{t('labs.desc')}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
         <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('labs.critical_alerts')}</CardTitle>
            <Bell className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{alerts.filter(a => a.severity === 'HIGH').length}</div>
            <p className="text-xs text-muted-foreground">{t('labs.immediate_attention')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('labs.protocol_adherence')}</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
             <div className="text-2xl font-bold">{surveillance.protocolAdherence || '0%'}</div>
             <p className="text-xs text-muted-foreground">{t('labs.cohort_adherence')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('labs.overdue_surveillance')}</CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
             <div className="text-2xl font-bold">{surveillance.overdueLabs || 0}</div>
             <p className="text-xs text-muted-foreground">{t('labs.pending_orders')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('labs.missing_bk_dsa')}</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
             <div className="text-2xl font-bold">{(surveillance.missingBkSurveillance || 0) + (surveillance.missingDsaReassessment || 0)}</div>
             <p className="text-xs text-muted-foreground">{t('labs.inf_imm_context')}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="alerts" className="w-full">
        <div className="border-b mb-4 pb-1">
          <TabsList variant="line">
            <TabsTrigger value="alerts">{t('labs.active_alerts')}</TabsTrigger>
            <TabsTrigger value="trends">{t('labs.longitudinal_trends')}</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="alerts" className="pt-0">
          <Card>
            <CardHeader>
              <CardTitle>{t('labs.abnormal_lab_alerts')}</CardTitle>
              <CardDescription>{t('labs.clinical_review_desc')}</CardDescription>
            </CardHeader>
            <CardContent>
               <Table>
                <TableHeader>
                  <TableRow>
                     <TableHead>{t('labs.severity')}</TableHead>
                     <TableHead>{t('appointments.patient')}</TableHead>
                     <TableHead>{t('labs.test')}</TableHead>
                     <TableHead>{t('labs.value_reported')}</TableHead>
                     <TableHead>{t('labs.date_reported')}</TableHead>
                     <TableHead className="text-right">{t('common.actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {alerts.map((alert) => (
                    <TableRow key={alert.id}>
                      <TableCell>
                         <Badge variant={alert.severity === 'HIGH' ? 'destructive' : 'outline'} className={alert.severity === 'MEDIUM' ? 'bg-amber-100 text-amber-800 border-amber-200' : ''}>
                           <AlertTriangle className="h-3 w-3 mr-1" />
                           {alert.severity}
                         </Badge>
                      </TableCell>
                      <TableCell>
                         <div className="font-medium">
                           <Link to={`/patients/${alert.patientId}`} className="hover:underline text-primary">
                             {alert.patientName}
                           </Link>
                         </div>
                         <div className="text-xs text-muted-foreground">{alert.patientId}</div>
                      </TableCell>
                      <TableCell className="font-medium">{alert.test}</TableCell>
                      <TableCell className="text-destructive font-bold">{alert.value}</TableCell>
                      <TableCell>{new Date(alert.date).toLocaleString()}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm">{t('labs.acknowledge')}</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {alerts.length === 0 && (
                     <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          <CheckCircle2 className="h-8 w-8 mx-auto text-green-500 mb-2" />
                          {t('labs.no_active_alerts')}
                        </TableCell>
                     </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="trends" className="pt-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{t('labs.creatinine_trend')}</CardTitle>
                    <CardDescription>{t('labs.kdigo_monitoring')}</CardDescription>
                  </div>
                  <Beaker className="h-4 w-4 text-muted-foreground" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={creatinineData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis fontSize={12} tickLine={false} axisLine={false} domain={[0, 2.5]} />
                      <Tooltip 
                        contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                        labelStyle={{ fontWeight: 'bold', color: '#0f172a' }}
                      />
                      {/* Reference line for normal high */}
                      {/* @ts-ignore - Recharts types conflict */}
                      <ReferenceArea y1={1.3} y2={2.5} fill="#fee2e2" fillOpacity={0.3} stroke="none" />
                      <Line 
                        type="monotone" 
                        dataKey="value" 
                        stroke="#0f172a" 
                        strokeWidth={2}
                        dot={{ fill: '#0f172a', strokeWidth: 2, r: 4 }}
                        activeDot={{ r: 6 }}
                        name={t('labs.value')}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                
                {creatinineData.length > 0 && creatinineData[creatinineData.length - 1].value > 1.3 && (
                  <Alert variant="destructive" className="mt-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>{t('labs.abnormal_detected')}</AlertTitle>
                    <AlertDescription>
                      {t('labs.exceeds_limit')} ({creatinineData[creatinineData.length - 1].value} mg/dL)
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{t('labs.tacrolimus_trend')}</CardTitle>
                    <CardDescription>{t('labs.trough_levels')}</CardDescription>
                  </div>
                  <Beaker className="h-4 w-4 text-muted-foreground" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={tacroData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis fontSize={12} tickLine={false} axisLine={false} domain={[0, 15]} />
                      <Tooltip 
                        contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                        labelStyle={{ fontWeight: 'bold', color: '#0f172a' }}
                      />
                      {/* Target Range Area 5 - 10 */}
                      {/* @ts-ignore - Recharts types conflict */}
                      <ReferenceArea y1={5} y2={10} fill="#dcfce7" fillOpacity={0.4} stroke="none" />
                      <Line 
                        type="monotone" 
                        dataKey="value" 
                        stroke="#3b82f6" 
                        strokeWidth={2}
                        dot={{ fill: '#3b82f6', strokeWidth: 2, r: 4 }}
                        activeDot={{ r: 6 }}
                        name={t('labs.value')}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {tacroData.length > 0 && (tacroData[tacroData.length - 1].value < 5 || tacroData[tacroData.length - 1].value > 10) && (
                  <Alert variant="destructive" className="mt-4 bg-amber-50 text-amber-900 border-amber-200">
                    <AlertCircle className="h-4 w-4 text-amber-600" />
                    <AlertTitle className="text-amber-800">{t('labs.abnormal_detected')}</AlertTitle>
                    <AlertDescription className="text-amber-700">
                      {t('labs.outside_range')} ({tacroData[tacroData.length - 1].value} ng/mL)
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
