import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LogIn, Activity, ShieldCheck, Database, LayoutDashboard, ExternalLink, AlertTriangle } from "lucide-react";

const isInIframe = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

export const Login: React.FC = () => {
  const { loginWithGoogle, loading } = useAuth();
  const [inIframe, setInIframe] = useState(false);

  useEffect(() => {
    setInIframe(isInIframe());
  }, []);

  const handleLogin = () => {
    if (inIframe) {
      window.open('https://seguimientotx.replit.app', '_blank');
      return;
    }
    loginWithGoogle();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center space-y-2">
          <div className="mx-auto h-16 w-16 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-200">
            <Activity className="h-10 w-10 text-white" />
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">SeguimientoTx</h1>
          <p className="text-slate-500 font-medium">Plataforma Longitudinal de Trasplante Renal</p>
        </div>

        {inIframe && (
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-800">
            <AlertTriangle className="h-5 w-5 mt-0.5 flex-shrink-0 text-amber-500" />
            <div>
              <p className="font-semibold">El login no funciona en la vista previa</p>
              <p className="mt-1 text-amber-700">Google no permite autenticación dentro de iframes. Abre la app directamente para iniciar sesión.</p>
            </div>
          </div>
        )}

        <Card className="border-slate-200 shadow-xl shadow-slate-200/50">
          <CardHeader className="space-y-1 pb-6">
            <CardTitle className="text-2xl font-bold text-center">Bienvenido al Sistema</CardTitle>
            <CardDescription className="text-center">
              Inicia sesión con tu cuenta institucional de Google para acceder al tablero clínico
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button 
              onClick={handleLogin} 
              disabled={loading}
              className="w-full h-12 bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold flex items-center justify-center gap-3 shadow-sm"
            >
              {inIframe ? (
                <>
                  <ExternalLink className="w-5 h-5" />
                  Abrir app para iniciar sesión
                </>
              ) : (
                <>
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                    <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  Continuar con Google
                </>
              )}
            </Button>

            <div className="relative py-4">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-slate-400 font-medium">Seguridad Empresarial</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 py-2 text-center">
              <div className="flex flex-col items-center gap-1.5">
                <ShieldCheck className="h-5 w-5 text-indigo-500" />
                <span className="text-[10px] font-bold text-slate-500">HIPAA Ready</span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <Database className="h-5 w-5 text-emerald-500" />
                <span className="text-[10px] font-bold text-slate-500">Audit Log</span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <LayoutDashboard className="h-5 w-5 text-amber-500" />
                <span className="text-[10px] font-bold text-slate-500">Clinical BI</span>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <p className="text-center text-xs text-slate-400 font-medium">
          Sistema de Monitoreo Longitudinal de Pacientes Trasplantados v2.0
          <br />
          Cumple con Ley 1581 (Colombia) y Estándares Internacionales KDIGO.
        </p>
      </div>
    </div>
  );
};
