import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useListAnalyses, useGetAnalysis, getGetAnalysisQueryKey } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { AnalysisResults } from "@/components/analysis-results";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowLeft, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function History() {
  const [location, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const idParam = searchParams.get("id");

  const [selectedId, setSelectedId] = useState<string | null>(idParam);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSelectedId(params.get("id"));
  }, [location]);

  const { data: analyses, isLoading: isLoadingList } = useListAnalyses();

  const { data: fullAnalysis, isLoading: isLoadingDetail } = useGetAnalysis(selectedId || "", {
    query: {
      enabled: !!selectedId,
      queryKey: getGetAnalysisQueryKey(selectedId || ""),
    }
  });

  const handleRowClick = (id: string) => {
    setLocation(`/history?id=${id}`);
  };

  const handleBack = () => {
    setLocation(`/history`);
  };

  return (
    <Layout>
      <div className="p-6 xl:p-8 max-w-6xl mx-auto">
        {selectedId ? (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <Button
              variant="ghost"
              size="sm"
              className="mb-6 -ml-2 text-muted-foreground hover:text-foreground"
              onClick={handleBack}
              data-testid="button-back"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver al historial
            </Button>

            {isLoadingDetail ? (
              <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="h-8 w-8 text-primary animate-spin mb-4" />
                <p className="text-muted-foreground">Cargando detalles del análisis...</p>
              </div>
            ) : fullAnalysis ? (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 text-primary rounded-md">
                    <FileText className="h-6 w-6" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold tracking-tight">{fullAnalysis.filename}</h1>
                    <p className="text-sm text-muted-foreground">
                      Analizado el {format(new Date(fullAnalysis.analyzed_at), "PPP 'a las' p", { locale: es })}
                    </p>
                  </div>
                </div>

                <div className="mt-8">
                  <AnalysisResults data={fullAnalysis.result} />
                </div>
              </div>
            ) : (
              <div className="text-center py-20 text-muted-foreground">
                Error al cargar los detalles del análisis.
              </div>
            )}
          </div>
        ) : (
          <div className="animate-in fade-in slide-in-from-left-4 duration-300">
            <div className="mb-8">
              <h1 className="text-2xl font-bold tracking-tight mb-1">Historial de análisis</h1>
              <p className="text-muted-foreground text-sm">Revisa los planos anteriores y los datos extraídos.</p>
            </div>

            <div className="border border-border rounded-md bg-card overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead>Archivo</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead className="text-right">Área total</TableHead>
                    <TableHead className="text-right">Habitaciones</TableHead>
                    <TableHead className="text-right">Muros</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoadingList ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-32 text-center">
                        <Loader2 className="h-6 w-6 text-primary animate-spin mx-auto mb-2" />
                        <span className="text-muted-foreground text-sm">Cargando historial...</span>
                      </TableCell>
                    </TableRow>
                  ) : !analyses || analyses.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                        No se encontraron análisis anteriores.
                      </TableCell>
                    </TableRow>
                  ) : (
                    analyses.map((item) => (
                      <TableRow
                        key={item.id}
                        className="cursor-pointer hover:bg-muted/50 transition-colors group"
                        onClick={() => handleRowClick(item.id)}
                        data-testid={`row-analysis-${item.id}`}
                      >
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                            {item.filename}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {format(new Date(item.analyzed_at), "d MMM, yyyy", { locale: es })}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {item.total_area_m2.toFixed(1)} <span className="text-xs font-sans text-muted-foreground">m²</span>
                        </TableCell>
                        <TableCell className="text-right font-mono">{item.room_count}</TableCell>
                        <TableCell className="text-right font-mono">{item.wall_count}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
