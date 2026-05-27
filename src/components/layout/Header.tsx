import { useState, useEffect, useRef } from "react";
import { Search, Bell, User, Activity, Clock, Loader2, ArrowRight, Globe, LogOut } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export function Header() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user, logout, role } = useAuth();
  
  const [searchTerm, setSearchTerm] = useState("");
  const [results, setResults] = useState<{ patients: any[]; events: any[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  
  const dropdownRef = useRef<HTMLDivElement>(null);

  const toggleLanguage = () => {
    i18n.changeLanguage(i18n.language === 'en' ? 'es' : 'en');
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    if (!searchTerm.trim()) {
      setResults(null);
      return;
    }

    const delayDebounceFn = setTimeout(() => {
      setLoading(true);
      setIsOpen(true);
      fetch(`/api/search?q=${encodeURIComponent(searchTerm)}`)
        .then(res => res.json())
        .then(data => {
          setResults(data);
          setLoading(false);
        })
        .catch(err => {
          console.error("Search error:", err);
          setLoading(false);
        });
    }, 250);

    return () => clearTimeout(delayDebounceFn);
  }, [searchTerm]);

  const handlePatientClick = (patientId: string) => {
    setIsOpen(false);
    setSearchTerm("");
    navigate(`/patients/${patientId}`);
  };

  const getStatusColor = (status: string) => {
    if (!status) return "bg-gray-100 text-gray-800 border-gray-200";
    if (status.includes("POST_TRANSPLANT") || status === "Transplanted" || status === "Trasplantado") return "bg-green-100 text-green-800 border-green-200";
    if (status.includes("WAITLIST") || status === "Waitlist" || status === "Lista de Espera") return "bg-blue-100 text-blue-800 border-blue-200";
    if (status.includes("EVALUATION") || status === "Evaluation" || status === "Evaluación") return "bg-amber-100 text-amber-800 border-amber-200";
    if (status === "GRAFT_FAILURE" || status === "DECEASED" || status === "FALLA_INJERTO") return "bg-red-100 text-red-800 border-red-200";
    return "bg-gray-100 text-gray-800 border-gray-200";
  };

  return (
    <header className="flex h-14 items-center gap-4 border-b bg-background px-6 relative z-50">
      <div className="flex flex-1 items-center gap-4">
        <div ref={dropdownRef} className="relative max-w-md w-full">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            placeholder={t('header.search')}
            className="w-full bg-background pl-8 focus-visible:ring-1"
          />

          {loading && (
            <div className="absolute right-3 top-2.5">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          )}

          {isOpen && searchTerm.trim() && results && (
            <div className="absolute left-0 right-0 mt-2 max-h-96 overflow-y-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-md ring-1 ring-foreground/10 animate-in fade-in-0 zoom-in-95 duration-100">
              {/* Patients Section */}
              <div className="mb-3">
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                  <User className="h-3.5 w-3.5" />
                  {i18n.language === 'es' ? 'Pacientes Coincidentes' : 'Matching Patients'}
                </div>
                {results.patients.length === 0 ? (
                  <div className="px-2 py-2 text-xs text-muted-foreground italic">
                    {i18n.language === 'es' ? 'Sin pacientes encontrados' : 'No patients found'}
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {results.patients.map((p) => {
                      const name = p.patientName || `${p.lastName}, ${p.firstName}`;
                      return (
                        <button
                          key={p.id || p.patientId}
                          onClick={() => handlePatientClick(p.id || p.patientId)}
                          className="w-full text-left flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/70 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-foreground truncate">{name}</div>
                            <div className="text-xs text-muted-foreground flex gap-1 items-center mt-0.5">
                              <span>ID: {p.id || p.patientId}</span>
                              <span>•</span>
                              <span>H.C. {p.mrn}</span>
                            </div>
                          </div>
                          <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${getStatusColor(p.transplantStatus)}`}>
                            {String(t(`patients.status_values.${p.transplantStatus}`, p.transplantStatus))}
                          </Badge>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Events Section */}
              <div>
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1 border-t pt-2.5">
                  <Activity className="h-3.5 w-3.5" />
                  {i18n.language === 'es' ? 'Eventos Clínicos' : 'Clinical Events'}
                </div>
                {results.events.length === 0 ? (
                  <div className="px-2 py-2 text-xs text-muted-foreground italic">
                    {i18n.language === 'es' ? 'Sin eventos encontrados' : 'No events found'}
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {results.events.map((e) => {
                      const formattedDate = new Date(e.event_timestamp).toLocaleDateString(i18n.language, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      });
                      return (
                        <button
                          key={e.event_id}
                          onClick={() => handlePatientClick(e.patient_id)}
                          className="w-full text-left flex flex-col gap-1 rounded-md px-2 py-1.5 text-sm hover:bg-muted/70 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-semibold text-foreground text-xs">{e.event_type.replace(/_/g, " ")}</span>
                            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formattedDate}
                            </span>
                          </div>
                          {e.payload_json && Object.keys(e.payload_json).length > 0 && (
                            <div className="text-[11px] text-muted-foreground truncate max-w-sm">
                              {JSON.stringify(e.payload_json)}
                            </div>
                          )}
                          <div className="text-[10px] text-blue-600 font-medium flex items-center gap-0.5 mt-0.5">
                            {i18n.language === 'es' ? 'Ver paciente' : 'View patient'} {e.patient_id}
                            <ArrowRight className="h-3 w-3" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-4">
        <Button onClick={toggleLanguage} variant="ghost" size="sm" className="gap-1 text-sm font-medium">
          <Globe className="h-4 w-4" />
          {i18n.language === 'es' ? 'EN' : 'ES'}
        </Button>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-4 w-4" />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-destructive"></span>
          <span className="sr-only">{t('header.notifications')}</span>
        </Button>
        
        <div className="flex items-center gap-3 border-l pl-4 ml-2">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-foreground leading-none">{user?.displayName || 'Usuario'}</p>
            <p className="text-[10px] text-muted-foreground mt-1 uppercase tracking-tighter font-semibold">
              {role === 'DOCTOR' ? 'Médico Especialista' : role === 'NURSE' ? 'Enfermera Postrasplante' : 'Administrador'}
            </p>
          </div>
          
          <div className="relative group">
            <div className="h-9 w-9 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center text-sm font-bold text-indigo-700 overflow-hidden shadow-sm">
              {user?.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || ''} className="h-full w-full object-cover" />
              ) : (
                (user?.displayName || 'U').charAt(0).toUpperCase()
              )}
            </div>
            <button 
              onClick={logout}
              className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-white border shadow-sm flex items-center justify-center hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors text-muted-foreground"
              title={i18n.language === 'es' ? 'Cerrar Sesión' : 'Logout'}
            >
              <LogOut className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
