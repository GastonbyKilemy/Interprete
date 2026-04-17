import React from "react";
import { Link, useLocation } from "wouter";
import { Boxes, LayoutDashboard, History, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();

  const navItems = [
    { href: "/", label: "Análisis", icon: LayoutDashboard },
    { href: "/history", label: "Historial", icon: History },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-border bg-card flex-shrink-0 flex flex-col">
        <div className="p-6 flex items-center gap-3">
          <div className="bg-primary p-1.5 rounded-md text-primary-foreground">
            <Boxes className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">ArquiPro AI</span>
        </div>

        <nav className="flex-1 px-4 pb-4 md:py-4 flex md:flex-col gap-2 overflow-x-auto hide-scrollbar">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href}>
              <span
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer whitespace-nowrap",
                  location === item.href
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </span>
            </Link>
          ))}
        </nav>

        <div className="p-4 mt-auto hidden md:block">
          <div className="flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-muted cursor-not-allowed">
            <Settings className="h-4 w-4" />
            Configuración
          </div>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="flex-1 overflow-auto bg-background">
        {children}
      </main>
    </div>
  );
}
