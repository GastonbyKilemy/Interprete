import React, { useState, useRef, useCallback, useEffect } from "react";
import { PlanAnalysisResult } from "@workspace/api-client-react/src/generated/api.schemas";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Ruler, Maximize, Grid3X3, ImageIcon, Eye, EyeOff, Info,
  Home, Shield, Divide, MoveHorizontal, Layers, ZoomIn, ZoomOut, RotateCcw,
  Move, DoorOpen, AppWindow
} from "lucide-react";
import { Button } from "@/components/ui/button";

/* ─── Paletas ─────────────────────────────────────────────────────────────── */
const WALL_PALETTE = [
  "#f87171","#fb923c","#fbbf24","#a3e635","#34d399","#22d3ee","#60a5fa","#818cf8","#c084fc","#f472b6",
  "#ff6b6b","#ffa94d","#ffe066","#69db7c","#38d9a9","#4dabf7","#748ffc","#9775fa","#f783ac","#a9e34b",
  "#ff8787","#ffc078","#ffec99","#b2f2bb","#96f2d7","#74c0fc","#91a7ff","#b197fc","#faa2c1","#c0eb75",
];
const DOOR_COLOR   = "#fbbf24"; // amber
const WINDOW_COLOR = "#38bdf8"; // sky

/* ─── Constantes de zoom ──────────────────────────────────────────────────── */
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 8;

/* ─── Helpers ─────────────────────────────────────────────────────────────── */
function wallLabel(i: number): string {
  if (i < 26) return String.fromCharCode(65 + i);
  return String.fromCharCode(65 + Math.floor(i / 26) - 1) + String.fromCharCode(65 + i % 26);
}

function areaDescription(m2: number): string {
  if (m2 < 30)  return "estudio pequeño";
  if (m2 < 60)  return "departamento chico";
  if (m2 < 90)  return "departamento mediano";
  if (m2 < 150) return "casa pequeña";
  if (m2 < 300) return "casa grande";
  return "inmueble amplio o comercial";
}

function wallThicknessDescription(cm: number): string {
  if (cm < 10) return "tabique ligero";
  if (cm < 20) return "muro estándar";
  return "muro de carga grueso";
}

/** Describe un ancho de apertura en lenguaje simple */
function openingWidthDescription(m: number): string {
  const cm = Math.round(m * 100);
  if (cm < 70)  return "paso estrecho";
  if (cm < 90)  return "puerta estándar";
  if (cm < 120) return "paso amplio";
  return "abertura grande";
}

/* ─── SVG helpers: arco de puerta ────────────────────────────────────────── */
function doorArcPath(cx: number, cy: number, r: number): string {
  // Quarter-circle arc (0° → 90°), standard door swing symbol
  const x1 = cx + r;
  const y1 = cy;
  const x2 = cx;
  const y2 = cy + r;
  return [
    `M ${cx} ${cy}`,
    `L ${x1} ${y1}`,
    `A ${r} ${r} 0 0 1 ${x2} ${y2}`,
    "Z",
  ].join(" ");
}

/* ─── Props ───────────────────────────────────────────────────────────────── */
interface AnalysisResultsProps {
  data: PlanAnalysisResult;
  imageUrl?: string;
}

interface WallTooltip  { kind: "wall";    index: number; x: number; y: number }
interface OpenTooltip  { kind: "opening"; index: number; x: number; y: number }
type ActiveTooltip = WallTooltip | OpenTooltip | null;

/* ══════════════════════════════════════════════════════════════════════════ */
export function AnalysisResults({ data, imageUrl }: AnalysisResultsProps) {
  const openings = data.openings ?? [];
  const doors    = openings.filter(o => o.type === "door");
  const windows  = openings.filter(o => o.type === "window");

  /* visibility toggles */
  const [showRooms,    setShowRooms]    = useState(true);
  const [showWalls,    setShowWalls]    = useState(true);
  const [showOpenings, setShowOpenings] = useState(true);
  const [guideOpen,    setGuideOpen]    = useState(true);

  /* tooltip */
  const [tooltip, setTooltip] = useState<ActiveTooltip>(null);

  /* zoom / pan */
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const dragStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const outerRef  = useRef<HTMLDivElement>(null);

  /* derived */
  const sw       = Math.max(1.5, (data.image_size?.width ?? 800) / 400);
  const fontSize = Math.max(7,   (data.image_size?.width ?? 800) / 90);
  const hitWidth = Math.max(12,  (data.image_size?.width ?? 800) / 60);
  const exteriorWalls = data.walls.filter(w => w.type === "exterior");
  const interiorWalls = data.walls.filter(w => w.type === "interior");

  /* ── Zoom ── */
  const applyZoom = useCallback((newZoom: number, originX?: number, originY?: number) => {
    setZoom(prev => {
      const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, newZoom));
      if (originX !== undefined && originY !== undefined && outerRef.current) {
        const rect = outerRef.current.getBoundingClientRect();
        const ox = originX - rect.left;
        const oy = originY - rect.top;
        setPanX(px => ox - (ox - px) * (clamped / prev));
        setPanY(py => oy - (oy - py) * (clamped / prev));
      }
      return clamped;
    });
  }, []);

  const resetView = useCallback(() => { setZoom(1); setPanX(0); setPanY(0); setTooltip(null); }, []);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom(prev => {
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev * delta));
      if (outerRef.current) {
        const rect = outerRef.current.getBoundingClientRect();
        setPanX(px => (e.clientX - rect.left) - ((e.clientX - rect.left) - px) * (next / prev));
        setPanY(py => (e.clientY - rect.top)  - ((e.clientY - rect.top)  - py) * (next / prev));
      }
      return next;
    });
    setTooltip(null);
  }, []);

  /* ── Pan ── */
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    dragStart.current = { x: e.clientX, y: e.clientY, panX, panY };
    setIsPanning(false);
  }, [panX, panY]);

  const handleMouseMoveOuter = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      setIsPanning(true);
      setTooltip(null);
      setPanX(dragStart.current.panX + dx);
      setPanY(dragStart.current.panY + dy);
    }
  }, []);

  const handleMouseUpOuter = useCallback(() => { dragStart.current = null; setIsPanning(false); }, []);

  useEffect(() => {
    const onUp = () => { dragStart.current = null; setIsPanning(false); };
    window.addEventListener("mouseup", onUp);
    return () => window.removeEventListener("mouseup", onUp);
  }, []);

  /* ── Tooltip utilities ── */
  const clientToContainer = useCallback((e: React.MouseEvent<SVGElement>): { x: number; y: number } | null => {
    if (!outerRef.current) return null;
    const rect = outerRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }, []);

  /* Wall tooltip */
  const handleWallEnter = useCallback((i: number, e: React.MouseEvent<SVGLineElement>) => {
    if (isPanning || dragStart.current) return;
    const pos = clientToContainer(e); if (!pos) return;
    setTooltip({ kind: "wall", index: i, ...pos });
  }, [isPanning, clientToContainer]);

  const handleWallMove = useCallback((e: React.MouseEvent<SVGLineElement>) => {
    if (isPanning || dragStart.current) return;
    const pos = clientToContainer(e); if (!pos) return;
    setTooltip(prev => prev?.kind === "wall" ? { ...prev, ...pos } : prev);
  }, [isPanning, clientToContainer]);

  /* Opening tooltip */
  const handleOpeningEnter = useCallback((i: number, e: React.MouseEvent<SVGCircleElement | SVGRectElement>) => {
    if (isPanning || dragStart.current) return;
    const pos = clientToContainer(e as unknown as React.MouseEvent<SVGElement>); if (!pos) return;
    setTooltip({ kind: "opening", index: i, ...pos });
  }, [isPanning, clientToContainer]);

  const handleOpeningMove = useCallback((e: React.MouseEvent<SVGCircleElement | SVGRectElement>) => {
    if (isPanning || dragStart.current) return;
    const pos = clientToContainer(e as unknown as React.MouseEvent<SVGElement>); if (!pos) return;
    setTooltip(prev => prev?.kind === "opening" ? { ...prev, ...pos } : prev);
  }, [isPanning, clientToContainer]);

  const clearTooltip = useCallback(() => setTooltip(null), []);

  /* Shorthand for rendering the tooltip card */
  const renderTooltip = () => {
    if (!tooltip || isPanning) return null;
    const containerW = outerRef.current?.clientWidth  ?? 800;
    const containerH = outerRef.current?.clientHeight ?? 560;
    const tipW = 230, tipH = 175, off = 18;
    let tx = tooltip.x + off;
    let ty = tooltip.y + off;
    if (tx + tipW > containerW - 8) tx = tooltip.x - tipW - off;
    if (ty + tipH > containerH - 8) ty = tooltip.y - tipH - off;
    if (tx < 8) tx = 8; if (ty < 8) ty = 8;

    let color = "#ffffff";
    let header = "";
    let rows: { label: string; value: string; valueColor?: string }[] = [];
    let footer = "";

    if (tooltip.kind === "wall") {
      const wall = data.walls[tooltip.index];
      if (!wall) return null;
      color = WALL_PALETTE[tooltip.index % WALL_PALETTE.length];
      header = wall.type === "exterior" ? "Pared exterior" : "División interna";
      rows = [
        { label: "Longitud",  value: `${wall.length_m.toFixed(2)} m`,       valueColor: color },
        { label: "Espesor",   value: `${wall.thickness_cm.toFixed(1)} cm` },
        { label: "De",        value: `(${wall.start.x.toFixed(0)}, ${wall.start.y.toFixed(0)})` },
        { label: "Hasta",     value: `(${wall.end.x.toFixed(0)}, ${wall.end.y.toFixed(0)})` },
      ];
      footer = `${wallThicknessDescription(wall.thickness_cm)} · ${wall.type === "exterior" ? "estructura principal" : "tabique interior"}`;
    } else {
      const op = openings[tooltip.index];
      if (!op) return null;
      color  = op.type === "door" ? DOOR_COLOR : WINDOW_COLOR;
      header = op.type === "door" ? "Puerta detectada" : "Ventana detectada";
      rows = [
        { label: "Ancho",    value: `${op.width_m.toFixed(2)} m`, valueColor: color },
        { label: "Centro",   value: `(${op.center.x}, ${op.center.y})` },
        { label: "Apertura", value: openingWidthDescription(op.width_m) },
      ];
      footer = op.label;
    }

    return (
      <div
        className="absolute z-20 rounded-lg border shadow-2xl text-xs pointer-events-none"
        style={{ left: tx, top: ty, width: tipW, background: "rgba(10,14,23,0.97)", borderColor: color, borderWidth: 1.5 }}
      >
        <div className="px-3 py-2 border-b flex items-center gap-2" style={{ borderColor: `${color}40` }}>
          {tooltip.kind === "wall" ? (
            <span className="inline-flex items-center justify-center rounded-full font-bold font-mono shrink-0"
              style={{ width: 20, height: 20, fontSize: 10, border: `1.5px solid ${color}`, color, background: "rgba(10,14,23,0.95)" }}>
              {wallLabel(tooltip.index)}
            </span>
          ) : (
            <span className="inline-flex items-center justify-center shrink-0" style={{ color }}>
              {openings[tooltip.index]?.type === "door" ? <DoorOpen className="h-4 w-4" /> : <AppWindow className="h-4 w-4" />}
            </span>
          )}
          <span className="font-semibold text-foreground">{header}</span>
        </div>
        <div className="px-3 py-2 space-y-1.5">
          {rows.map((r, ri) => (
            <div key={ri} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{r.label}</span>
              <span className="font-mono font-bold truncate" style={{ color: r.valueColor ?? "inherit" }}>{r.value}</span>
            </div>
          ))}
          {footer && (
            <div className="pt-1 border-t text-muted-foreground" style={{ borderColor: `${color}30` }}>{footer}</div>
          )}
        </div>
      </div>
    );
  };

  /* ══════════════════════════════════════════════════════════════════════════ */
  return (
    <div className="space-y-5">

      {/* ── Tarjetas de resumen ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="bg-card col-span-1 lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Superficie</CardTitle>
            <Maximize className="h-3.5 w-3.5 text-primary" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono">{data.total_area_m2.toFixed(1)}<span className="text-xs font-sans font-normal text-muted-foreground ml-1">m²</span></div>
            <p className="text-[10px] text-muted-foreground mt-0.5">{areaDescription(data.total_area_m2)}</p>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Espacios</CardTitle>
            <Grid3X3 className="h-3.5 w-3.5 text-primary" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono">{data.rooms.length}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">Cuartos detectados</p>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">P. externas</CardTitle>
            <Shield className="h-3.5 w-3.5 text-primary" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono">{data.exterior_wall_count}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">Contorno exterior</p>
          </CardContent>
        </Card>
        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Divisiones</CardTitle>
            <Divide className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono">{data.interior_wall_count}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">Tabiques internos</p>
          </CardContent>
        </Card>
        <Card className="bg-card border-amber-500/20">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Puertas</CardTitle>
            <DoorOpen className="h-3.5 w-3.5 text-amber-400" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono text-amber-400">{data.door_count}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">Aberturas de paso</p>
          </CardContent>
        </Card>
        <Card className="bg-card border-sky-500/20">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Ventanas</CardTitle>
            <AppWindow className="h-3.5 w-3.5 text-sky-400" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono text-sky-400">{data.window_count}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">Aberturas de luz</p>
          </CardContent>
        </Card>
      </div>

      {/* ── Guía de lectura ─────────────────────────────────────────────────── */}
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader className="px-4 py-3 cursor-pointer flex flex-row items-center justify-between" onClick={() => setGuideOpen(!guideOpen)}>
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" />
            <CardTitle className="text-sm font-semibold text-primary">Cómo leer este plano</CardTitle>
          </div>
          <span className="text-xs text-muted-foreground">{guideOpen ? "Ocultar" : "Mostrar"}</span>
        </CardHeader>
        {guideOpen && (
          <CardContent className="px-4 pb-4 pt-0">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 mb-3">
              <div className="flex gap-2 p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20 col-span-1">
                <div className="w-7 h-7 rounded-md bg-blue-500/20 border border-blue-400/50 shrink-0 mt-0.5" />
                <div><p className="text-[11px] font-semibold text-blue-300 mb-0.5">Zona azul</p><p className="text-[10px] text-muted-foreground">Cuarto con su m².</p></div>
              </div>
              <div className="flex gap-2 p-2.5 rounded-lg bg-muted/30 border border-border">
                <div className="flex items-center w-7 h-7 shrink-0"><div className="w-full h-1 bg-gradient-to-r from-red-400 to-orange-400 rounded" /></div>
                <div><p className="text-[11px] font-semibold text-foreground mb-0.5">Línea gruesa</p><p className="text-[10px] text-muted-foreground">Pared exterior.</p></div>
              </div>
              <div className="flex gap-2 p-2.5 rounded-lg bg-muted/30 border border-border">
                <div className="flex items-center w-7 h-7 shrink-0"><div className="w-full h-0.5 bg-gradient-to-r from-green-400 to-cyan-400 rounded opacity-70" /></div>
                <div><p className="text-[11px] font-semibold text-foreground mb-0.5">Línea fina</p><p className="text-[10px] text-muted-foreground">División interna.</p></div>
              </div>
              <div className="flex gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <DoorOpen className="h-5 w-5 text-amber-400 shrink-0 mt-1" />
                <div><p className="text-[11px] font-semibold text-amber-300 mb-0.5">Arco amarillo</p><p className="text-[10px] text-muted-foreground">Puerta y su giro.</p></div>
              </div>
              <div className="flex gap-2 p-2.5 rounded-lg bg-sky-500/10 border border-sky-500/20">
                <AppWindow className="h-5 w-5 text-sky-400 shrink-0 mt-1" />
                <div><p className="text-[11px] font-semibold text-sky-300 mb-0.5">Rect. azul claro</p><p className="text-[10px] text-muted-foreground">Ventana en muro.</p></div>
              </div>
              <div className="flex gap-2 p-2.5 rounded-lg bg-muted/20 border border-border">
                <Move className="h-5 w-5 text-muted-foreground shrink-0 mt-1" />
                <div><p className="text-[11px] font-semibold text-foreground mb-0.5">Rueda / arrastre</p><p className="text-[10px] text-muted-foreground">Zoom y paneo.</p></div>
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-muted/20 border border-border text-[10px] text-muted-foreground">
              <span className="font-semibold text-foreground">Medidas: </span>m² = superficie del cuarto · m = longitud de pared o apertura · cm = espesor de pared.
            </div>
          </CardContent>
        )}
      </Card>

      {/* ── Plano interactivo ───────────────────────────────────────────────── */}
      {imageUrl && (
        <Card className="overflow-hidden">
          <CardHeader className="px-4 py-3 flex flex-row items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="text-base">Plano interactivo</CardTitle>
              <CardDescription>Rueda del mouse para zoom · Arrastra para mover · Hover sobre paredes, puertas y ventanas</CardDescription>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-1 bg-muted/40 rounded-md px-1 py-0.5 border border-border">
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => applyZoom(zoom - 0.25)}><ZoomOut className="h-3.5 w-3.5" /></Button>
                <span className="text-xs font-mono text-muted-foreground min-w-[3ch] text-center select-none">{Math.round(zoom * 100)}%</span>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => applyZoom(zoom + 0.25)}><ZoomIn className="h-3.5 w-3.5" /></Button>
              </div>
              <Button variant="outline" size="sm" onClick={resetView} className="text-xs h-7 px-2 gap-1"><RotateCcw className="h-3 w-3" />Restablecer</Button>
              <div className="w-px h-5 bg-border" />
              <Button variant="outline" size="sm" onClick={() => setShowRooms(!showRooms)} className="text-xs h-7 px-2 gap-1">{showRooms ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}Zonas</Button>
              <Button variant="outline" size="sm" onClick={() => setShowWalls(!showWalls)} className="text-xs h-7 px-2 gap-1">{showWalls ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}Paredes</Button>
              <Button variant="outline" size="sm" onClick={() => setShowOpenings(!showOpenings)} className="text-xs h-7 px-2 gap-1" style={showOpenings ? {} : { opacity: 0.5 }}>
                {showOpenings ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                <span className="text-amber-400">P</span>/<span className="text-sky-400">V</span>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {/* Viewport externo */}
            <div
              ref={outerRef}
              className="relative w-full bg-muted/30 select-none"
              style={{ height: 560, overflow: "hidden", cursor: isPanning ? "grabbing" : "grab" }}
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMoveOuter}
              onMouseUp={handleMouseUpOuter}
              onMouseLeave={() => { handleMouseUpOuter(); setTooltip(null); }}
            >
              {/* Contenedor transformado */}
              <div style={{
                position: "absolute", top: 0, left: 0,
                transformOrigin: "0 0",
                transform: `translate(${panX}px,${panY}px) scale(${zoom})`,
                willChange: "transform", lineHeight: 0,
              }}>
                <img src={imageUrl} alt="Plano analizado" draggable={false}
                  style={{ display: "block", width: "100%", maxWidth: "none", height: "auto", pointerEvents: "none" }} />

                <svg
                  style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", overflow: "visible" }}
                  viewBox={`0 0 ${data.image_size.width} ${data.image_size.height}`}
                  preserveAspectRatio="xMidYMid meet"
                >
                  {/* Habitaciones */}
                  {showRooms && data.rooms.map((room, i) => {
                    if (!room.points?.length) return null;
                    const cx = room.points.reduce((s, p) => s + p.x, 0) / room.points.length;
                    const cy = room.points.reduce((s, p) => s + p.y, 0) / room.points.length;
                    const fs = Math.max(8, data.image_size.width / 80);
                    return (
                      <g key={`room-${i}`} style={{ pointerEvents: "none" }}>
                        <polygon points={room.points.map(p => `${p.x},${p.y}`).join(" ")}
                          fill="rgba(59,130,246,0.13)" stroke="rgba(59,130,246,0.6)" strokeWidth={sw * 0.8} />
                        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle"
                          fontSize={fs} fill="rgba(147,197,253,0.95)" fontWeight="600" fontFamily="monospace">
                          {room.area_m2.toFixed(1)}m²
                        </text>
                      </g>
                    );
                  })}

                  {/* Paredes visuales */}
                  {showWalls && data.walls.map((wall, i) => {
                    const isHovered = tooltip?.kind === "wall" && tooltip.index === i;
                    if (isHovered) return null;
                    const color = WALL_PALETTE[i % WALL_PALETTE.length];
                    const sW = wall.type === "exterior" ? sw * 1.4 : sw;
                    return (
                      <line key={`wall-vis-${i}`}
                        x1={wall.start.x} y1={wall.start.y} x2={wall.end.x} y2={wall.end.y}
                        stroke={color} strokeWidth={sW} strokeLinecap="round"
                        opacity={wall.type === "exterior" ? 0.8 : 0.65}
                        style={{ pointerEvents: "none" }} />
                    );
                  })}

                  {/* Pared hovered */}
                  {showWalls && tooltip?.kind === "wall" && (() => {
                    const wall = data.walls[tooltip.index];
                    if (!wall) return null;
                    const color = WALL_PALETTE[tooltip.index % WALL_PALETTE.length];
                    const sW = wall.type === "exterior" ? sw * 1.4 : sw;
                    const mx = (wall.start.x + wall.end.x) / 2;
                    const my = (wall.start.y + wall.end.y) / 2;
                    const angleDeg = Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x) * (180 / Math.PI);
                    const fs2 = fontSize * 1.1;
                    return (
                      <g style={{ pointerEvents: "none" }}>
                        <line x1={wall.start.x} y1={wall.start.y} x2={wall.end.x} y2={wall.end.y}
                          stroke={color} strokeWidth={sW * 5} strokeLinecap="round" opacity={0.22} />
                        <line x1={wall.start.x} y1={wall.start.y} x2={wall.end.x} y2={wall.end.y}
                          stroke={color} strokeWidth={sW * 2} strokeLinecap="round" opacity={1} />
                        {[wall.start, wall.end].map((pt, pi) => (
                          <line key={pi}
                            x1={pt.x} y1={pt.y - sw * 3} x2={pt.x} y2={pt.y + sw * 3}
                            stroke={color} strokeWidth={sw} opacity={0.9}
                            transform={`rotate(${angleDeg},${pt.x},${pt.y})`} />
                        ))}
                        <g transform={`rotate(${angleDeg},${mx},${my})`}>
                          <rect x={mx - fs2 * 2.2} y={my - fs2 * 2.6 - fs2 * 0.7} width={fs2 * 4.4} height={fs2 * 1.5}
                            rx={fs2 * 0.25} fill="rgba(10,14,23,0.92)" />
                          <text x={mx} y={my - fs2 * 2.6} textAnchor="middle" dominantBaseline="middle"
                            fontSize={fs2} fill={color} fontWeight="800" fontFamily="monospace">
                            {wall.length_m.toFixed(2)} m
                          </text>
                        </g>
                      </g>
                    );
                  })()}

                  {/* Aperturas — puertas y ventanas */}
                  {showOpenings && openings.map((op, i) => {
                    const isHovered = tooltip?.kind === "opening" && tooltip.index === i;
                    if (op.type === "door") {
                      const r   = op.radius_px || Math.max(8, op.width_px / 2);
                      const cx  = op.center.x;
                      const cy  = op.center.y;
                      const col = isHovered ? DOOR_COLOR : `${DOOR_COLOR}cc`;
                      const glowW = sw * 3;
                      return (
                        <g key={`open-${i}`}>
                          {/* Visual */}
                          <path d={doorArcPath(cx, cy, r)} fill={`${DOOR_COLOR}22`}
                            stroke={col} strokeWidth={isHovered ? sw * 1.8 : sw * 1.2}
                            style={{ pointerEvents: "none" }}
                            filter={isHovered ? "url(#glow-door)" : undefined} />
                          {isHovered && (
                            <path d={doorArcPath(cx, cy, r)} fill="none"
                              stroke={DOOR_COLOR} strokeWidth={glowW} opacity={0.18}
                              style={{ pointerEvents: "none" }} />
                          )}
                          {/* Hit circle */}
                          <circle cx={cx} cy={cy} r={r * 1.1}
                            fill="transparent" stroke="transparent"
                            style={{ pointerEvents: "all", cursor: "crosshair" }}
                            onMouseEnter={(e) => handleOpeningEnter(i, e)}
                            onMouseMove={handleOpeningMove}
                            onMouseLeave={clearTooltip} />
                        </g>
                      );
                    } else {
                      // Window
                      const hw  = op.width_px / 2;
                      const ht  = Math.max(4, sw * 2);
                      const cx  = op.center.x;
                      const cy  = op.center.y;
                      const ang = op.angle_deg;
                      const col = isHovered ? WINDOW_COLOR : `${WINDOW_COLOR}bb`;
                      return (
                        <g key={`open-${i}`} transform={`rotate(${ang},${cx},${cy})`}>
                          {/* Visual */}
                          <rect x={cx - hw} y={cy - ht} width={hw * 2} height={ht * 2}
                            fill={`${WINDOW_COLOR}22`} stroke={col}
                            strokeWidth={isHovered ? sw * 1.6 : sw}
                            style={{ pointerEvents: "none" }} />
                          {/* Inner parallel lines (window symbol) */}
                          <line x1={cx - hw} y1={cy - ht * 0.3} x2={cx + hw} y2={cy - ht * 0.3}
                            stroke={col} strokeWidth={sw * 0.5} style={{ pointerEvents: "none" }} />
                          <line x1={cx - hw} y1={cy + ht * 0.3} x2={cx + hw} y2={cy + ht * 0.3}
                            stroke={col} strokeWidth={sw * 0.5} style={{ pointerEvents: "none" }} />
                          {/* Hit rect */}
                          <rect x={cx - hw * 1.2} y={cy - ht * 2.5} width={hw * 2.4} height={ht * 5}
                            fill="transparent"
                            style={{ pointerEvents: "all", cursor: "crosshair" }}
                            onMouseEnter={(e) => handleOpeningEnter(i, e)}
                            onMouseMove={handleOpeningMove}
                            onMouseLeave={clearTooltip} />
                        </g>
                      );
                    }
                  })}

                  {/* Hit areas de paredes (siempre al final para estar arriba) */}
                  {showWalls && !isPanning && data.walls.map((wall, i) => (
                    <line key={`wall-hit-${i}`}
                      x1={wall.start.x} y1={wall.start.y} x2={wall.end.x} y2={wall.end.y}
                      stroke="transparent" strokeWidth={hitWidth} strokeLinecap="round"
                      style={{ pointerEvents: "stroke", cursor: "crosshair" }}
                      onMouseEnter={(e) => handleWallEnter(i, e)}
                      onMouseMove={handleWallMove}
                      onMouseLeave={clearTooltip} />
                  ))}

                  {/* Filtro SVG para glow */}
                  <defs>
                    <filter id="glow-door" x="-50%" y="-50%" width="200%" height="200%">
                      <feGaussianBlur stdDeviation="3" result="blur" />
                      <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                    </filter>
                  </defs>
                </svg>
              </div>

              {/* Tooltip flotante */}
              {renderTooltip()}

              {/* Indicador de zoom */}
              {zoom !== 1 && (
                <div className="absolute bottom-3 right-3 z-10 text-xs font-mono bg-background/90 border border-border rounded px-2 py-1 pointer-events-none">
                  {Math.round(zoom * 100)}%
                </div>
              )}
              {zoom === 1 && panX === 0 && panY === 0 && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 text-[10px] text-muted-foreground bg-background/80 border border-border rounded px-2 py-1 pointer-events-none whitespace-nowrap">
                  Rueda del mouse para zoom · Arrastra para mover · Hover sobre cualquier elemento
                </div>
              )}
            </div>

            {/* Leyenda compacta */}
            <div className="border-t border-border grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border">
              {/* Paredes */}
              <div className="px-4 py-3">
                <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
                  <Shield className="h-3 w-3 text-primary" /> Paredes exteriores ({exteriorWalls.length})
                </p>
                <div className="grid grid-cols-3 gap-x-3 gap-y-1">
                  {data.walls.map((wall, i) => wall.type !== "exterior" ? null : (
                    <div key={i} className="flex items-center gap-1.5 text-[10px]">
                      <div className="w-3 h-1.5 rounded-sm shrink-0" style={{ background: WALL_PALETTE[i % WALL_PALETTE.length] }} />
                      <span className="text-muted-foreground font-mono">{wall.length_m.toFixed(2)}m</span>
                    </div>
                  ))}
                </div>
              </div>
              {/* Aperturas */}
              <div className="px-4 py-3">
                <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-2">
                  <DoorOpen className="h-3 w-3 text-amber-400" /> Aperturas detectadas ({openings.length})
                </p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  {doors.map((op, i) => (
                    <div key={`d${i}`} className="flex items-center gap-1.5 text-[10px]">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0 border" style={{ borderColor: DOOR_COLOR, background: `${DOOR_COLOR}33` }} />
                      <span className="text-muted-foreground font-mono">{op.width_m.toFixed(2)}m puerta</span>
                    </div>
                  ))}
                  {windows.map((op, i) => (
                    <div key={`w${i}`} className="flex items-center gap-1.5 text-[10px]">
                      <div className="w-3 h-1 shrink-0 rounded-sm border" style={{ borderColor: WINDOW_COLOR, background: `${WINDOW_COLOR}33` }} />
                      <span className="text-muted-foreground font-mono">{op.width_m.toFixed(2)}m ventana</span>
                    </div>
                  ))}
                  {openings.length === 0 && <span className="text-[10px] text-muted-foreground col-span-2">No se detectaron aperturas en este plano.</span>}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Tablas de datos ─────────────────────────────────────────────────── */}
      <Tabs defaultValue="rooms" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="rooms"><Home className="h-3.5 w-3.5 mr-1.5" />Cuartos ({data.rooms.length})</TabsTrigger>
          <TabsTrigger value="walls"><Layers className="h-3.5 w-3.5 mr-1.5" />Paredes ({data.walls.length})</TabsTrigger>
          <TabsTrigger value="openings">
            <DoorOpen className="h-3.5 w-3.5 mr-1 text-amber-400" />
            Aperturas ({openings.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rooms" className="mt-4">
          <Card>
            <CardHeader className="px-4 py-4">
              <CardTitle className="text-base flex items-center gap-2"><Home className="h-4 w-4 text-primary" />Cuartos y espacios detectados</CardTitle>
              <CardDescription>Área, perímetro y altura estimada de cada espacio.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      <TableHead>Espacio</TableHead>
                      <TableHead className="text-right">m²</TableHead>
                      <TableHead className="text-right">Perímetro (m)</TableHead>
                      <TableHead className="text-right">Altura (m)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.rooms.length === 0
                      ? <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground h-24">No se detectaron espacios.</TableCell></TableRow>
                      : data.rooms.map((room, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium">{room.name}</TableCell>
                          <TableCell className="text-right"><span className="font-mono">{room.area_m2.toFixed(2)}</span></TableCell>
                          <TableCell className="text-right"><span className="font-mono">{room.perimeter_m.toFixed(2)}</span></TableCell>
                          <TableCell className="text-right"><span className="font-mono">{room.height_m.toFixed(2)}</span></TableCell>
                        </TableRow>
                      ))
                    }
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="walls" className="mt-4 space-y-4">
          {[
            { label: "Paredes exteriores", walls: exteriorWalls, icon: <Shield className="h-4 w-4 text-primary" />, thick: true },
            { label: "Divisiones internas", walls: interiorWalls, icon: <Divide className="h-4 w-4 text-muted-foreground" />, thick: false },
          ].map(({ label, walls: wlist, icon, thick }) => (
            <Card key={label}>
              <CardHeader className="px-4 py-4">
                <CardTitle className="text-base flex items-center gap-2">{icon}{label}</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto max-h-[280px]">
                  <Table>
                    <TableHeader className="sticky top-0 bg-card z-10">
                      <TableRow className="bg-muted/50 hover:bg-muted/50">
                        <TableHead className="w-6">Color</TableHead>
                        <TableHead className="text-right">Longitud</TableHead>
                        <TableHead className="text-right">Espesor</TableHead>
                        <TableHead>Tipo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {wlist.length === 0
                        ? <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground h-16">Sin datos.</TableCell></TableRow>
                        : data.walls.map((wall, idx) => {
                          if ((thick && wall.type !== "exterior") || (!thick && wall.type !== "interior")) return null;
                          const color = WALL_PALETTE[idx % WALL_PALETTE.length];
                          return (
                            <TableRow key={idx}>
                              <TableCell><div className={`${thick ? "w-3 h-3" : "w-3 h-0.5"} rounded-sm`} style={{ background: color }} /></TableCell>
                              <TableCell className="text-right"><span className="font-mono font-medium">{wall.length_m.toFixed(2)}</span> <span className="text-xs text-muted-foreground">m</span></TableCell>
                              <TableCell className="text-right"><span className="font-mono">{wall.thickness_cm.toFixed(1)}</span> <span className="text-xs text-muted-foreground">cm</span></TableCell>
                              <TableCell className="text-xs text-muted-foreground">{wallThicknessDescription(wall.thickness_cm)}</TableCell>
                            </TableRow>
                          );
                        })
                      }
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="openings" className="mt-4 space-y-4">
          {[
            { label: "Puertas detectadas", filter: "door", color: DOOR_COLOR, icon: <DoorOpen className="h-4 w-4 text-amber-400" /> },
            { label: "Ventanas detectadas", filter: "window", color: WINDOW_COLOR, icon: <AppWindow className="h-4 w-4 text-sky-400" /> },
          ].map(({ label, filter, color, icon }) => {
            const list = openings.filter(o => o.type === filter);
            return (
              <Card key={filter} style={{ borderColor: `${color}20` }}>
                <CardHeader className="px-4 py-4">
                  <CardTitle className="text-base flex items-center gap-2">{icon}{label}</CardTitle>
                  <CardDescription>{filter === "door" ? "Aberturas de paso identificadas por arco de giro." : "Aberturas de iluminación y ventilación."}</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto max-h-[260px]">
                    <Table>
                      <TableHeader className="sticky top-0 bg-card z-10">
                        <TableRow className="bg-muted/50 hover:bg-muted/50">
                          <TableHead>#</TableHead>
                          <TableHead className="text-right">Ancho</TableHead>
                          <TableHead>Descripción</TableHead>
                          <TableHead className="text-right">Posición (px)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {list.length === 0
                          ? <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground h-16">No se detectaron {filter === "door" ? "puertas" : "ventanas"}.</TableCell></TableRow>
                          : openings.map((op, idx) => {
                            if (op.type !== filter) return null;
                            return (
                              <TableRow key={idx}>
                                <TableCell className="font-mono text-muted-foreground text-xs">{idx + 1}</TableCell>
                                <TableCell className="text-right"><span className="font-mono font-medium">{op.width_m.toFixed(2)}</span> <span className="text-xs text-muted-foreground">m</span></TableCell>
                                <TableCell className="text-xs text-muted-foreground">{openingWidthDescription(op.width_m)}</TableCell>
                                <TableCell className="text-right font-mono text-xs text-muted-foreground">({op.center.x}, {op.center.y})</TableCell>
                              </TableRow>
                            );
                          })
                        }
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>

      {/* Info técnica */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 text-xs text-muted-foreground p-3 bg-muted/20 rounded-lg border border-border">
        <div className="flex items-center gap-2"><Ruler className="h-3.5 w-3.5 text-primary" /><span>Escala: <span className="font-mono text-foreground">{data.scale_px_per_meter.toFixed(1)} px/m</span></span></div>
        <div className="hidden sm:block h-3 w-px bg-border" />
        <div className="flex items-center gap-2"><ImageIcon className="h-3.5 w-3.5 text-primary" /><span>Resolución: <span className="font-mono text-foreground">{data.image_size.width} × {data.image_size.height} px</span></span></div>
      </div>
    </div>
  );
}
