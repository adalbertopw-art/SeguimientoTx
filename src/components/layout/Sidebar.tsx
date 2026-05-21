import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CopyPlus, Activity, CalendarClock, Beaker, Users, Settings } from "lucide-react";
import { useTranslation } from "react-i18next";

export function Sidebar() {
  const { t } = useTranslation();

  return (
    <div className="flex h-full w-64 flex-col border-r bg-card text-card-foreground">
      <div className="flex h-14 items-center border-b px-4">
        <CopyPlus className="mr-2 h-6 w-6 text-primary" />
        <span className="font-semibold tracking-tight">{t('app_name')}</span>
      </div>
      <div className="flex-1 py-4">
        <nav className="space-y-1 px-2">
          <Link to="/" className="flex items-center rounded-md bg-secondary px-3 py-2 text-sm font-medium">
            <Activity className="mr-3 h-4 w-4" />
            {t('sidebar.overview')}
          </Link>
          <Link to="/patients" className="flex items-center rounded-md px-3 py-2 text-sm font-medium hover:bg-secondary/50">
            <Users className="mr-3 h-4 w-4 text-muted-foreground" />
            {t('sidebar.patients')}
          </Link>
          <Link to="/appointments" className="flex items-center rounded-md px-3 py-2 text-sm font-medium hover:bg-secondary/50">
            <CalendarClock className="mr-3 h-4 w-4 text-muted-foreground" />
            {t('sidebar.appointments')}
          </Link>
          <Link to="/waitlist" className="flex items-center rounded-md px-3 py-2 text-sm font-medium hover:bg-secondary/50">
            <Users className="mr-3 h-4 w-4 text-muted-foreground" />
            {t('sidebar.waitlist')}
          </Link>
          <Link to="/labs" className="flex items-center rounded-md px-3 py-2 text-sm font-medium hover:bg-secondary/50">
            <Beaker className="mr-3 h-4 w-4 text-muted-foreground" />
            {t('sidebar.labs')}
          </Link>
        </nav>
      </div>
      <div className="border-t p-4">
        <Link to="/settings" className="flex items-center cursor-pointer rounded-md p-2 hover:bg-secondary/50">
          <Settings className="mr-3 h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">{t('sidebar.settings')}</span>
        </Link>
      </div>
    </div>
  );
}
