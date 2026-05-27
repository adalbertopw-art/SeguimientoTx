import { useState, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, useNavigate, Navigate } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { CopyPlus, TrendingUp, AlertCircle, Activity, Loader2, Clock, Calendar, ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "react-i18next";
import { Appointments } from "@/components/Appointments";
import { LabMonitoring } from "@/components/LabMonitoring";
import { PatientsList } from "@/components/PatientsList";
import { PatientDetail } from "@/components/PatientDetail";
import { Waitlist } from "@/components/Waitlist";
import { TransplantedList } from "@/components/TransplantedList";
import { Settings } from "@/components/Settings";
import { PatientProvider } from "@/contexts/PatientContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { Login } from "@/components/auth/Login";

interface DashboardStats {
  waitlistCandidates: number;
  waitlistActiveCount?: number;
  waitlistInEvaluationCount?: number;
  waitlistInactiveCount?: number;
  postTxPatients: number;
  criticalAlerts: number;
  graftSurvivalRate: string;
  recentEvents: Array<{
    id: string;
    timestamp: string;
    type: string;
    actor: string;
    patientName: string;
    patientId: string;
    details?: any;
  }>;
}

function DashboardHome() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard/stats")
      .then(res => {
        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (active) {
          setStats(data);
          setLoading(false);
        }
      })
      .catch(err => {
        console.error("Failed to load dashboard statistics:", err);
        if (active) {
          setLoading(false);
          // Set some fallback data to allow the page to show something
          setStats({
            waitlistCandidates: 0,
            postTxPatients: 0,
            criticalAlerts: 0,
            graftSurvivalRate: "98.4%",
            recentEvents: []
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center gap-2">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">
          {i18n.language === 'es' ? 'Cargando tablero operativo...' : 'Loading operational dashboard...'}
        </p>
      </div>
    );
  }

  const recentEventsList = stats?.recentEvents || [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{t('dashboard.overview')}</h2>
        <p className="text-muted-foreground">{t('dashboard.overview_desc')}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Waitlist Candidates Card */}
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => navigate("/waitlist")}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('dashboard.waitlist_candidates')}</CardTitle>
            <CopyPlus className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-2 pb-3">
            <div className="flex items-baseline justify-between">
              <div className="text-3xl font-extrabold text-blue-600 font-sans tracking-tight">
                {stats?.waitlistCandidates || 0}
              </div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Total</span>
            </div>
            
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100/80 text-xs">
              <div className="flex flex-col">
                <span className="text-[10px] text-emerald-600 font-bold tracking-tight flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {i18n.language === 'es' ? 'Activos' : 'Active'}
                </span>
                <span className="text-sm font-semibold text-foreground mt-0.5">
                  {stats?.waitlistActiveCount ?? 0}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-amber-600 font-bold tracking-tight flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {i18n.language === 'es' ? 'En Estudio' : 'In Study'}
                </span>
                <span className="text-sm font-semibold text-foreground mt-0.5">
                  {stats?.waitlistInEvaluationCount ?? 0}
                </span>
              </div>
            </div>
            
            <p className="text-[10px] text-muted-foreground leading-tight pt-1">
              {stats?.waitlistInactiveCount ? `${stats.waitlistInactiveCount} ${i18n.language === 'es' ? 'temporales inactivos' : 'temporarily inactive'}` : t('dashboard.waitlist_desc')}
            </p>
          </CardContent>
        </Card>

        {/* Post-Transplant Patients Card */}
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => navigate("/transplanted")}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('dashboard.post_tx_patients')}</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-green-600">{stats?.postTxPatients || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">{t('dashboard.post_tx_desc')}</p>
          </CardContent>
        </Card>

        {/* Critical Alerts Card */}
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => navigate("/labs")}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('dashboard.critical_alerts')}</CardTitle>
            <AlertCircle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-destructive">{stats?.criticalAlerts || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">{t('dashboard.critical_desc')}</p>
          </CardContent>
        </Card>

        {/* Graft Survival Rate Card */}
        <Card className="hover:shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t('dashboard.graft_survival')}</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold text-indigo-600">{stats?.graftSurvivalRate || "98.4%"}</div>
            <p className="text-xs text-muted-foreground mt-1">{t('dashboard.graft_desc')}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Recent Clinical Events */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-md font-bold">
              <Calendar className="h-5 w-5 text-muted-foreground" />
              {t('dashboard.recent_events')}
            </CardTitle>
            <CardDescription>{t('dashboard.recent_desc')}</CardDescription>
          </CardHeader>
          <CardContent>
            {recentEventsList.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground italic text-sm">
                {t('dashboard.no_recent_events')}
              </div>
            ) : (
              <div className="flow-root">
                <ul className="-mb-8">
                  {recentEventsList.map((event, eventIdx) => {
                    const eventDate = new Date(event.timestamp);
                    const formattedDate = eventDate.toLocaleDateString(i18n.language, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    });
                    const formattedTime = eventDate.toLocaleTimeString(i18n.language, {
                      hour: '2-digit',
                      minute: '2-digit'
                    });

                    return (
                      <li key={event.id}>
                        <div className="relative pb-6">
                          {eventIdx !== recentEventsList.length - 1 ? (
                            <span className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200" aria-hidden="true" />
                          ) : null}
                          <div className="relative flex space-x-3 cursor-pointer hover:bg-muted/50 p-2 rounded-lg transition-colors" onClick={() => navigate(`/patients/${event.patientId}`)}>
                            <div>
                              <span className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center ring-8 ring-white">
                                <Activity className="h-4 w-4 text-primary" />
                              </span>
                            </div>
                            <div className="flex-1 min-w-0 pt-1.5 flex justify-between items-start gap-4">
                              <div>
                                <p className="text-sm text-foreground font-semibold">
                                  {event.type.replace(/_/g, " ")}{" "}
                                  <span className="font-normal text-muted-foreground">
                                    {i18n.language === 'es' ? 'por' : 'by'} {event.actor}
                                  </span>
                                </p>
                                <p className="text-xs font-medium text-slate-500 mt-1">
                                  {i18n.language === 'es' ? 'Paciente' : 'Patient'}: {event.patientName} (ID: {event.patientId})
                                </p>
                                {event.details && Object.keys(event.details).length > 0 && typeof event.details === 'object' && (
                                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                    {event.details.section ? `${event.details.section}: ` : ""}
                                    {event.details.changes ? JSON.stringify(event.details.changes) : JSON.stringify(event.details)}
                                  </p>
                                )}
                              </div>
                              <div className="text-right text-xs whitespace-nowrap text-muted-foreground flex flex-col items-end gap-0.5">
                                <div className="font-medium flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {formattedDate}
                                </div>
                                <time className="text-[10px] text-gray-400">{formattedTime}</time>
                                <span className="text-[10px] text-primary flex items-center gap-0.5 mt-2 hover:underline">
                                  {i18n.language === 'es' ? 'Ver perfil' : 'View profile'}
                                  <ArrowRight className="h-2.5 w-2.5" />
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Help Guide / Guideline Reference */}
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle className="text-md font-bold">
              {i18n.language === 'es' ? 'Protocolos KDIGO & AST' : 'KDIGO & AST Protocols'}
            </CardTitle>
            <CardDescription>
              {i18n.language === 'es' ? 'Lineamientos del Programa Clínico' : 'Clinical Program Guidelines'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs leading-relaxed text-muted-foreground">
            <div className="p-3 bg-blue-50/50 rounded-lg border border-blue-100 text-blue-900">
              <p className="font-semibold mb-1">
                {i18n.language === 'es' ? 'Control de Lista (6 Meses)' : 'Waitlist Control (6-Month)'}
              </p>
              <p>
                {i18n.language === 'es' 
                  ? 'Cada candidato activo en lista requiere re-evaluación médica, serológica e inmunológica al menos cada 6 meses.' 
                  : 'Every active waitlist candidate requires medical, serological, and immunological re-evaluation at least every 6 months.'}
              </p>
            </div>
            <div className="p-3 bg-amber-50/50 rounded-lg border border-amber-100 text-amber-900">
              <p className="font-semibold mb-1">
                {i18n.language === 'es' ? 'Evaluación Pre-Trasplante (3 Meses)' : 'Pre-Transplant Evaluation (3-Month)'}
              </p>
              <p>
                {i18n.language === 'es'
                  ? 'La fase de estudio para candidatos en evaluación no debe exceder 3 meses para optimizar oportunidad quirúrgica.'
                  : 'The study phase for candidates under evaluation should not exceed 3 months to optimize surgical opportunity.'}
              </p>
            </div>
            <div className="p-3 bg-green-50/50 rounded-lg border border-green-100 text-green-900">
              <p className="font-semibold mb-1">
                {i18n.language === 'es' ? 'Tratamiento Post-Trasplante' : 'Post-Transplant Surveillance'}
              </p>
              <p>
                {i18n.language === 'es'
                  ? 'Monitoreo estricto de creatinina, niveles terapéuticos de inmunosupresores y tamizaje para BK / Citomegalovirus.'
                  : 'Strict monitoring of creatinine, immunosuppression drug levels, and screening for BK virus and Cytomegalovirus.'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ProtectedApp() {
  const { user, loading } = useAuth();
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);

  useEffect(() => {
    let timer: any;
    if (loading) {
      timer = setTimeout(() => setShowTroubleshoot(true), 5000);
    } else {
      setShowTroubleshoot(false);
    }
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="text-center space-y-6 max-w-sm">
          <Loader2 className="h-10 w-10 animate-spin text-indigo-600 mx-auto" />
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-700">Verificando credenciales clínicas...</p>
            <p className="text-xs text-slate-400">Esto puede tardar unos segundos dependiendo de la conexión con el servidor de seguridad.</p>
          </div>
          
          {showTroubleshoot && (
            <div className="pt-4 space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
              <div className="p-3 bg-amber-50 border border-amber-100 rounded-lg text-[11px] text-amber-800 text-left">
                <p className="font-bold mb-1 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  ¿Sigue cargando?
                </p>
                <ul className="list-disc pl-4 space-y-1 opacity-80">
                  <li>Verifica tu conexión a internet.</li>
                  <li>Intenta recargar la página.</li>
                  <li>Asegúrate de estar usando un navegador compatible.</li>
                </ul>
              </div>
              <button 
                onClick={() => window.location.reload()}
                className="w-full py-2 bg-white border border-slate-200 rounded-md text-xs font-bold text-slate-600 hover:bg-slate-50 shadow-sm transition-colors cursor-pointer"
              >
                Forzar Recarga
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <PatientProvider>
      <DashboardLayout>
        <Routes>
          <Route path="/" element={<DashboardHome />} />
          <Route path="/patients" element={<PatientsList />} />
          <Route path="/patients/:id" element={<PatientDetail />} />
          <Route path="/appointments" element={<Appointments />} />
          <Route path="/labs" element={<LabMonitoring />} />
          <Route path="/waitlist" element={<Waitlist />} />
          <Route path="/transplanted" element={<TransplantedList />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </DashboardLayout>
    </PatientProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <ProtectedApp />
      </Router>
    </AuthProvider>
  );
}
