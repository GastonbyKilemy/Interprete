import React, { useState, useRef } from "react";
import { Upload, FileText, Image as ImageIcon, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PlanAnalysisResult } from "@workspace/api-client-react/src/generated/api.schemas";
import { cn } from "@/lib/utils";

interface UploadZoneProps {
  onAnalysisComplete: (result: PlanAnalysisResult, imageUrl: string) => void;
}

export function UploadZone({ onAnalysisComplete }: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(e.target.files[0]);
    }
  };

  const handleFiles = async (file: File) => {
    const validTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!validTypes.includes(file.type)) {
      toast({
        title: "Tipo de archivo no válido",
        description: "Por favor sube una imagen (JPG, PNG) o un PDF.",
        variant: "destructive",
      });
      return;
    }

    // Create preview URL before uploading
    const previewUrl = file.type !== "application/pdf"
      ? URL.createObjectURL(file)
      : "";

    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/plans/analyze", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("El análisis falló");
      }

      const data = await response.json();
      const result: PlanAnalysisResult = data.result || data;

      onAnalysisComplete(result, previewUrl);

      toast({
        title: "Análisis completado",
        description: "El plano fue procesado correctamente.",
      });
    } catch (error) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      toast({
        title: "Error de análisis",
        description: "Hubo un error al procesar el plano. Por favor intenta nuevamente.",
        variant: "destructive",
      });
      console.error(error);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div
      className={cn(
        "relative flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-lg transition-colors overflow-hidden",
        isDragging
          ? "border-primary bg-primary/5"
          : "border-border bg-card hover:bg-muted/50 hover:border-muted-foreground/50",
        isUploading && "pointer-events-none opacity-80"
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => fileInputRef.current?.click()}
      data-testid="upload-zone"
    >
      <input
        type="file"
        className="hidden"
        ref={fileInputRef}
        onChange={handleFileInput}
        accept=".jpg,.jpeg,.png,.webp,.pdf"
        disabled={isUploading}
        data-testid="input-file"
      />

      {isUploading ? (
        <div className="flex flex-col items-center justify-center space-y-4">
          <Loader2 className="h-10 w-10 text-primary animate-spin" />
          <div className="space-y-1 text-center">
            <h3 className="text-lg font-medium">Analizando plano...</h3>
            <p className="text-sm text-muted-foreground">Detectando muros y calculando dimensiones de habitaciones.</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center space-y-4">
          <div className="p-4 rounded-full bg-muted">
            <Upload className="h-8 w-8 text-muted-foreground" />
          </div>
          <div className="space-y-1 text-center">
            <h3 className="text-lg font-medium">Subir plano</h3>
            <p className="text-sm text-muted-foreground">Arrastra y suelta una imagen o PDF, o haz clic para buscar</p>
          </div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <ImageIcon className="h-3 w-3" />
              <span>JPG, PNG</span>
            </div>
            <div className="flex items-center gap-1">
              <FileText className="h-3 w-3" />
              <span>PDF</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
