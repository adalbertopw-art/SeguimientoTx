import { NavLink, Link } from "react-router-dom";
import { CopyPlus, Activity, CalendarClock, Beaker, Users, Settings, ChevronLeft, ChevronRight, LayoutDashboard, UserCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

export function Sidebar({ isCollapsed, onToggle }: SidebarProps) {
  const { t } = useTranslation();

  const navItems = [
    { to: "/", icon: LayoutDashboard, label: t('sidebar.overview') },
    { to: "/waitlist", icon: Activity, label: t('sidebar.waitlist') },
    { to: "/transplanted", icon: UserCheck, label: t('sidebar.transplanted') },
    { to: "/patients", icon: Users, label: t('sidebar.patients') },
    { to: "/appointments", icon: CalendarClock, label: t('sidebar.appointments') },
    { to: "/labs", icon: Beaker, label: t('sidebar.labs') },
  ];

  return (
    <div className={cn(
      "flex h-full flex-col border-r bg-card text-card-foreground transition-all duration-300 ease-in-out relative",
      isCollapsed ? "w-[70px]" : "w-64"
    )}>
      <div className={cn(
        "flex h-14 items-center border-b px-4",
        isCollapsed ? "justify-center" : "justify-between"
      )}>
        <div className="flex items-center overflow-hidden">
          <CopyPlus className={cn("h-6 w-6 text-primary shrink-0", !isCollapsed && "mr-2")} />
          {!isCollapsed && <span className="font-semibold tracking-tight truncate">{t('app_name')}</span>}
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggle}
          className={cn(
            "text-muted-foreground hover:text-foreground",
            isCollapsed ? "hidden" : "h-8 w-8"
          )}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        {isCollapsed && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggle}
            className="h-8 w-8 absolute -right-4 top-3 bg-card border rounded-full shadow-sm z-50 md:flex hidden"
          >
            <ChevronRight className="h-3 w-3" />
          </Button>
        )}
      </div>

      <div className="flex-1 py-4 overflow-y-auto">
        <nav className="space-y-1 px-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => cn(
                "flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors duration-200",
                isActive 
                  ? "bg-primary text-primary-foreground shadow-sm" 
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                isCollapsed ? "justify-center px-2" : ""
              )}
              title={isCollapsed ? item.label : ""}
            >
              <item.icon className={cn("h-4 w-4 shrink-0", !isCollapsed && "mr-3")} />
              {!isCollapsed && <span>{item.label}</span>}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t p-2">
        <NavLink
          to="/settings"
          className={({ isActive }) => cn(
            "flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors duration-200",
            isActive 
              ? "bg-primary/10 text-primary" 
              : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            isCollapsed ? "justify-center px-2" : ""
          )}
          title={isCollapsed ? t('sidebar.settings') : ""}
        >
          <Settings className={cn("h-4 w-4 shrink-0", !isCollapsed && "mr-3")} />
          {!isCollapsed && <span>{t('sidebar.settings')}</span>}
        </NavLink>
      </div>
    </div>
  );
}
