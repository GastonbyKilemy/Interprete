import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListAnalyses,
  useGetPlanStats,
  getListAnalysesQueryKey,
  getGetPlanStatsQueryKey
} from "@workspace/api-client-react";
import { PlanAnalysisResult } from "@workspace/api-client-react/src/generated/api.schemas";
import { Layout } from "@/components/layout";
import { UploadZone } from "@/components/upload-zone";
import { AnalysisResults } from "@/components/analysis-results";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Link } from "wouter";
import { ChevronRight, Database, Maximize, Calendar } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function Home() {
  const [currentResult, setCurrentResult] = useState<PlanAnalysisResult | null>(null);
  const [currentImageUrl, setCurrentImageUrl] = useState<string>("");
  const queryClient = useQueryClient();

  const { data: stats } = useGetPlanStats();
  const { data: recentAnalyses } = useListAnalyses();

  const handleAnalysisComplete = (result: PlanAnalysisResult, imageUrl: string) => {
    setCurrentResult(result);
    setCurrentImageUrl(imageUrl);
    queryClient.invalidateQueries({ queryKey: getListAnalysesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetPlanStatsQueryKey() });
  };

  return (
    <Layout>
      <div className="h-full flex flex-col xl:flex-row">
        {/* Área principal */}
        <div className="flex-1 p-6 xl:p-8 overflow-auto">
          <div className="max-w-4xl mx-auto space-y-8">
            <div>
              <h1 className="text-2xl font-bold tracking-tight mb-1">Nuevo análisis</h1>
              <p className="text-muted-foreground text-sm">Sube un plano arquitectónico para extraer dimensiones de habitaciones y segmentos de muros.</p>
            </div>

            <UploadZone onAnalysisComplete={handleAnalysisComplete} />

            {currentResult ? (
              <div className="mt-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex items-center gap-3 mb-6">
                  <div className="h-8 w-1 bg-primary rounded-full"></div>
                  <h2 className="text-xl font-bold">Resultados del análisis</h2>
                </div>
                <AnalysisResults data={currentResult} imageUrl={currentImageUrl} />
              </div>
            ) : (
              <div className="mt-12 text-center p-12 border border-dashed border-border rounded-lg bg-card/50">
                <Database className="h-10 w-10 text-muted-foreground mx-auto mb-4 opacity-50" />
                <h3 className="text-lg font-medium mb-2">Sin análisis activo</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  Sube un archivo arriba para comenzar. La IA procesará el plano y generará tablas de datos con habitaciones y muros.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Panel lateral derecho */}
        <div className="w-full xl:w-80 border-t xl:border-t-0 xl:border-l border-border bg-muted/10 p-6 flex flex-col gap-6 overflow-auto">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">Estadísticas</h3>
            <div className="grid grid-cols-2 gap-3">
              <Card className="bg-card shadow-none">
                <CardContent className="p-3">
                  <div className="text-xs text-muted-foreground mb-1">Planos totales</div>
                  <div className="text-xl font-mono font-bold">{stats?.total_analyses || 0}</div>
                </CardContent>
              </Card>
              <Card className="bg-card shadow-none">
                <CardContent className="p-3">
                  <div className="text-xs text-muted-foreground mb-1">Área promedio</div>
                  <div className="text-xl font-mono font-bold">
                    {stats?.avg_area_m2 ? Math.round(stats.avg_area_m2) : 0} <span className="text-xs font-sans text-muted-foreground">m²</span>
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-card shadow-none col-span-2">
                <CardContent className="p-3 flex justify-between items-center">
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Elementos detectados</div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-mono font-bold">{stats?.total_rooms_detected || 0}</span>
                      <span className="text-xs text-muted-foreground">habitaciones</span>
                      <span className="text-muted-foreground px-1">•</span>
                      <span className="text-lg font-mono font-bold">{stats?.total_walls_detected || 0}</span>
                      <span className="text-xs text-muted-foreground">muros</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          <Separator />

          <div className="flex-1">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Análisis recientes</h3>
              <Link href="/history">
                <span className="text-xs text-primary hover:underline cursor-pointer">Ver todos</span>
              </Link>
            </div>

            <div className="space-y-3">
              {recentAnalyses && recentAnalyses.length > 0 ? (
                recentAnalyses.slice(0, 5).map((item) => (
                  <Link key={item.id} href={`/history?id=${item.id}`}>
                    <Card className="bg-card shadow-none cursor-pointer hover:border-primary transition-colors hover:bg-muted/30">
                      <CardContent className="p-3 flex items-center justify-between">
                        <div className="truncate pr-4">
                          <div className="text-sm font-medium truncate mb-1" title={item.filename}>{item.filename}</div>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {format(new Date(item.analyzed_at), "d MMM", { locale: es })}
                            </span>
                            <span className="flex items-center gap-1">
                              <Maximize className="h-3 w-3" />
                              {Math.round(item.total_area_m2)}m²
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                      </CardContent>
                    </Card>
                  </Link>
                ))
              ) : (
                <div className="text-sm text-muted-foreground italic text-center py-6">
                  No se encontraron análisis recientes.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
