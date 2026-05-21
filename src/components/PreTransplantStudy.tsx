import React, { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Save, Loader2, Edit, X, Plus, UploadCloud, FileText, Sparkles, Check, CheckCircle2, AlertCircle, RefreshCw, Brain } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const preTransplantTemplate = {
  cabecera: { startStudyDate: "" },
  labs: {
    hematology: { hemoclasificacion: {result: "", date: ""}, hemo_hb: {result: "", date: ""}, hemo_hto: {result: "", date: ""}, hemo_leuco: {result: "", date: ""}, hemo_plaq: {result: "", date: ""}, vsg: {result: "", date: ""}, pt: {result: "", date: ""}, inr: {result: "", date: ""}, ptt: {result: "", date: ""} },
    chemistry: { glicemia: {result: "", date: ""}, creatinina: {result: "", date: ""}, bun: {result: "", date: ""}, ast: {result: "", date: ""}, alt: {result: "", date: ""}, falc: {result: "", date: ""}, bili_tot: {result: "", date: ""}, bili_dir: {result: "", date: ""}, bili_ind: {result: "", date: ""}, ac_urico: {result: "", date: ""}, ldh: {result: "", date: ""} },
    mineral: { hierro: {result: "", date: ""}, ferritina: {result: "", date: ""}, sat_transf: {result: "", date: ""}, sodio: {result: "", date: ""}, potasio: {result: "", date: ""}, calcio: {result: "", date: ""}, fosforo: {result: "", date: ""}, pth: {result: "", date: ""} },
    lipids: { col_tot: {result: "", date: ""}, hdl: {result: "", date: ""}, ldl: {result: "", date: ""}, tg: {result: "", date: ""} },
    serology: { vih: {result: "", date: ""}, chagas: {result: "", date: ""}, ebv_igg: {result: "", date: ""}, cmv_igm: {result: "", date: ""}, cmv_igg_2: {result: "", date: ""}, toxo_igg: {result: "", date: ""}, toxo_igm: {result: "", date: ""}, hepb_ags: {result: "", date: ""}, hepb_acags: {result: "", date: ""}, hepb_acigm: {result: "", date: ""}, hcv: {result: "", date: ""}, vdrl: {result: "", date: ""}, fta: {result: "", date: ""}, htlv: {result: "", date: ""}, ppd: {result: "", date: ""} },
    endo: { tsh: {result: "", date: ""}, hba1c: {result: "", date: ""}, ogtt: {result: "", date: ""}, pregnancy: {result: "", date: ""} },
    urine: { parcial: {result: "", date: ""}, urocultivo: {result: "", date: ""}, prot_24: {result: "", date: ""}, dep_creat_24: {result: "", date: ""} },
    tumor: { psa: {result: "", date: ""} },
    immuno: { ana: {result: "", date: ""}, ancas: {result: "", date: ""}, c3: {result: "", date: ""}, c4: {result: "", date: ""}, dna: {result: "", date: ""}, hla_a: {result: "", date: ""}, hla_b: {result: "", date: ""}, hla_c: {result: "", date: ""}, hla_dr: {result: "", date: ""}, hla_dq: {result: "", date: ""}, pra_i: {result: "", date: ""}, pra_ii: {result: "", date: ""} }
  },
  vaccines: {
    covid: [
      { dosis: "Primera Dosis", brand: "", date: "" },
      { dosis: "Segunda Dosis", brand: "", date: "" },
      { dosis: "Tercera Dosis", brand: "", date: "" },
      { dosis: "Cuarta Dosis", brand: "", date: "" }
    ]
  },
  images: {
    cardio: { ekg: {result: "", date: ""}, echo: {result: "", date: ""}, echo_dobut: {result: "", date: "", fe: ""} },
    radio: { rx_torax: {result: "", date: ""}, rx_abdomen: {result: "", date: ""}, us_abdomen: {result: "", date: ""}, duplex_ven_il: {result: "", date: ""}, duplex_art_il: {result: "", date: ""}, us_mmii: {result: "", date: ""}, mamografia: {result: "", date: ""} },
    endo: { endo_alta: {result: "", date: "", biopsy: false}, rectosig: {result: "", date: "", biopsy: false} },
    uro: { cistoscopia: {result: "", date: "", capac: ""}, citologia: {result: "", date: ""} }
  },
  specialties: {
    mandatory: {
      nefro: {concept: "", date: ""}, uro: {concept: "", date: ""}, cirugia: {concept: "", date: ""}, anestesia: {concept: "", date: ""},
      psico: {concept: "", date: ""}, psiquiatria: {concept: "", date: ""}, ts: {concept: "", date: ""}, nutri: {concept: "", date: ""}, odonto: {concept: "", date: ""}
    },
    optional: {
      gastro: {concept: "", date: ""}, cardio: {concept: "", date: ""}, neumo: {concept: "", date: ""}, neuro: {concept: "", date: ""}, endo: {concept: "", date: ""}
    }
  },
  closing: {
    boardObs: "",
    finalDate: "",
    reviewer: ""
  }
};

const PreTxContext = React.createContext<any>(null);

const ResultDateRow = ({ path, label, extra }: { path: string[], label: string, extra?: React.ReactNode }) => {
  const { data, isEditing, updateNestedState } = React.useContext(PreTxContext);
  const valObj = path.reduce((obj: any, key: string) => obj && obj[key], data) || { result: "", date: "" };
  
  return (
    <div className="grid grid-cols-[1fr_2fr_1fr_auto] gap-2 items-center text-sm mb-2 border-b border-muted pb-2">
      <span className="font-medium">{label}</span>
      {isEditing ? (
        <Input 
          className="h-8 text-xs" 
          value={valObj.result || ""} 
          onChange={(e) => updateNestedState([...path, 'result'], e.target.value)}
          placeholder="Resultado..."
        />
      ) : (
        <span className="text-xs">{valObj.result || "—"}</span>
      )}
      {isEditing ? (
        <Input 
          type="date" 
          className="h-8 text-xs" 
          value={valObj.date || ""} 
          onChange={(e) => updateNestedState([...path, 'date'], e.target.value)}
        />
      ) : (
        <span className="text-xs text-muted-foreground">{valObj.date || "—"}</span>
      )}
      {extra && (
         <div className="w-24">
           {extra}
         </div>
      )}
    </div>
  );
};

const SpecialtyRow = ({ path, label }: { path: string[], label: string }) => {
  const { data, isEditing, updateNestedState } = React.useContext(PreTxContext);
  const valObj = path.reduce((obj: any, key: string) => obj && obj[key], data) || { concept: "", date: "" };
  
  return (
    <div className="grid grid-cols-[1fr_2fr_1fr] gap-2 items-center text-sm mb-2 border-b border-muted pb-2">
      <span className="font-medium">{label}</span>
      {isEditing ? (
        <Select value={valObj.concept} onValueChange={(v) => updateNestedState([...path, 'concept'], v)}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Concepto" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Pendiente">Pendiente</SelectItem>
            <SelectItem value="Aprobado">Aprobado</SelectItem>
            <SelectItem value="No Aprobado">No Aprobado</SelectItem>
          </SelectContent>
        </Select>
      ) : (
        <span className={`text-xs font-semibold ${valObj.concept === 'Aprobado' ? 'text-green-600' : valObj.concept === 'No Aprobado' ? 'text-red-600' : 'text-amber-600'}`}>{valObj.concept || "—"}</span>
      )}
      {isEditing ? (
        <Input type="date" className="h-8 text-xs" value={valObj.date || ""} onChange={(e) => updateNestedState([...path, 'date'], e.target.value)} />
      ) : (
        <span className="text-xs text-muted-foreground">{valObj.date || "—"}</span>
      )}
    </div>
  );
};

const labLabels: Record<string, string> = {
  hemoclasificacion: "Hemoclasificación",
  hemo_hb: "Hemoglobina (Hb)",
  hemo_hto: "Hematocrito (Hto)",
  hemo_leuco: "Leucocitos",
  hemo_plaq: "Plaquetas",
  vsg: "VSG",
  pt: "Tiempo de Protrombina (PT)",
  inr: "INR",
  ptt: "Tiempo Parcial de Tromboplastina (PTT)",
  glicemia: "Glicemia",
  creatinina: "Creatinina",
  bun: "BUN",
  ast: "AST (SGOT)",
  alt: "ALT (SGPT)",
  falc: "Fosfatasa Alcalina",
  bili_tot: "Bilirrubina Total",
  bili_dir: "Bilirrubina Directa",
  bili_ind: "Bilirrubina Indirecta",
  ac_urico: "Ácido Úrico",
  ldh: "LDH",
  hierro: "Hierro Sérico",
  ferritina: "Ferritina",
  sat_transf: "Saturación de Transferrina",
  sodio: "Sodio",
  potasio: "Potasio",
  calcio: "Calcio",
  fosforo: "Fósforo",
  pth: "PTH",
  col_tot: "Colesterol Total",
  hdl: "Colesterol HDL",
  ldl: "Colesterol LDL",
  tg: "Triglicéridos",
  vih: "VIH (Serología)",
  chagas: "Chagas",
  ebv_igg: "Epstein-Barr IgG",
  cmv_igm: "Citomegalovirus IgM",
  cmv_igg_2: "Citomegalovirus IgG",
  toxo_igg: "Toxoplasma IgG",
  toxo_igm: "Toxoplasma IgM",
  hepb_ags: "Hepatitis B Ag Superficie",
  hepb_acags: "Hepatitis B Ac Anti-S",
  hepb_acigm: "Hepatitis B Ac Core IgM",
  hcv: "Hepatitis C (HCV)",
  vdrl: "VDRL/Sífilis",
  fta: "FTA-ABS",
  htlv: "HTLV I/II",
  ppd: "PPD",
  tsh: "TSH",
  hba1c: "Hemoglobina Glicosilada (HbA1c)",
  ogtt: "Curva Glicemia (OGTT)",
  pregnancy: "Prueba de Embarazo (beta-HCG)",
  parcial: "Parcial de Orina",
  urocultivo: "Urocultivo",
  prot_24: "Proteínas en 24 Horas",
  dep_creat_24: "Depuración de Creatinina 24h",
  psa: "Antígeno Prostático (PSA)",
  ana: "ANA",
  ancas: "ANCAs",
  c3: "C3 (Complemento)",
  c4: "C4 (Complemento)",
  dna: "Anti-DNA",
  hla_a: "HLA Clase I Tipo A",
  hla_b: "HLA Clase I Tipo B",
  hla_c: "HLA Clase I Tipo C",
  hla_dr: "HLA Clase II Tipo DR",
  hla_dq: "HLA Clase II Tipo DQ",
  pra_i: "PRA Clase I",
  pra_ii: "PRA Clase II"
};

export function PreTransplantStudy({ patientId, initialData, onSave }: { patientId: string, initialData: any, onSave: () => void }) {
  const parsedData = Array.isArray(initialData) ? initialData.length > 0 ? initialData : [preTransplantTemplate] : (initialData ? [initialData] : [preTransplantTemplate]);
  const [studies, setStudies] = useState<any[]>(parsedData);
  const [selectedIndex, setSelectedIndex] = useState(parsedData.length - 1);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editReason, setEditReason] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  // States for AI extraction
  const [isAiExtractOpen, setIsAiExtractOpen] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [fileName, setFileName] = useState("");
  const [fileBase64, setFileBase64] = useState("");
  const [mimeType, setMimeType] = useState("");
  const [extractedResult, setExtractedResult] = useState<any>(null);
  const [extractionError, setExtractionError] = useState("");
  const [selectedExamsToIntegrate, setSelectedExamsToIntegrate] = useState<Record<string, boolean>>({});

  // Sync state if initialData changes externally
  useEffect(() => {
    if (initialData) {
      const arr = Array.isArray(initialData) ? initialData.length > 0 ? initialData : [preTransplantTemplate] : [initialData];
      setStudies(arr);
      setSelectedIndex(arr.length - 1);
    }
  }, [initialData]);

  const data = studies[selectedIndex] || preTransplantTemplate;

  const updateNestedState = (path: string[], value: any) => {
    const newStudies = JSON.parse(JSON.stringify(studies));
    let current = newStudies[selectedIndex];
    if (!current) {
      current = {};
      newStudies[selectedIndex] = current;
    }
    for (let i = 0; i < path.length - 1; i++) {
      if (current[path[i]] === undefined) current[path[i]] = {};
      current = current[path[i]];
    }
    current[path[path.length - 1]] = value;
    setStudies(newStudies);
  };

  const handleSave = async () => {
    if (!editReason) return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/patients/${patientId}/profile/preTransplant`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: studies, reason: editReason, actor: "Current User" })
      });
      if (res.ok) {
        setIsEditing(false);
        setEditReason("");
        setIsDialogOpen(false);
        onSave();
      }
    } catch (e) {
      console.error(e);
    }
    setIsSaving(false);
  };

  const handleAddControl = () => {
    const newStudy = JSON.parse(JSON.stringify(preTransplantTemplate));
    newStudy.cabecera = { startStudyDate: new Date().toISOString().split('T')[0] };
    setStudies([...studies, newStudy]);
    setSelectedIndex(studies.length);
    setIsEditing(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExtractionError("");
    setFileName(file.name);
    setMimeType(file.type);

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64Str = result.split(',')[1];
      setFileBase64(base64Str);
    };
    reader.onerror = () => {
      setExtractionError("No se pudo leer el archivo localmente.");
    };
    reader.readAsDataURL(file);
  };

  const handleAiExtract = async () => {
    if (!fileBase64) {
      setExtractionError("Por favor, selecciona un documento válido primero.");
      return;
    }

    setIsExtracting(true);
    setExtractionError("");
    setExtractedResult(null);

    try {
      const res = await fetch("/api/pretransplant/extract-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileBase64, mimeType })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Error del servidor (${res.status})`);
      }

      const resData = await res.json();
      if (resData.success && resData.extractedData) {
        setExtractedResult(resData.extractedData);
        
        // Auto-select all parameters that were extracted successfully
        const initialSelections: Record<string, boolean> = {};
        const extractedLabs = resData.extractedData.labs || {};
        
        Object.keys(extractedLabs).forEach((sectionKey) => {
          const section = extractedLabs[sectionKey];
          Object.keys(section).forEach((paramKey) => {
             const dataVal = section[paramKey];
             if (dataVal && (dataVal.result || dataVal.date)) {
               initialSelections[`${sectionKey}.${paramKey}`] = true;
             }
          });
        });
        
        setSelectedExamsToIntegrate(initialSelections);
      } else {
        throw new Error("No se pudo extraer información estructurada del documento.");
      }
    } catch (err: any) {
      console.error(err);
      setExtractionError(err.message || "Error desconocido al procesar con IA.");
    } finally {
      setIsExtracting(false);
    }
  };

  const handleIntegrate = () => {
    if (!extractedResult || !extractedResult.labs) return;

    const newStudies = JSON.parse(JSON.stringify(studies));
    const currentStudy = newStudies[selectedIndex];
    if (!currentStudy.labs) {
      currentStudy.labs = {};
    }

    let itemsIntegratedCount = 0;
    const extractedLabs = extractedResult.labs;

    Object.keys(extractedLabs).forEach((sectionKey) => {
      if (!currentStudy.labs[sectionKey]) {
        currentStudy.labs[sectionKey] = {};
      }
      const section = extractedLabs[sectionKey];
      Object.keys(section).forEach((paramKey) => {
        const isSelected = selectedExamsToIntegrate[`${sectionKey}.${paramKey}`];
        if (isSelected) {
          currentStudy.labs[sectionKey][paramKey] = section[paramKey];
          itemsIntegratedCount++;
        }
      });
    });

    setStudies(newStudies);
    setIsEditing(true); // Ensure they enter editing mode
    setIsAiExtractOpen(false); // Close dialog
    
    // Reset states
    setFileName("");
    setFileBase64("");
    setMimeType("");
    setExtractedResult(null);
    setExtractionError("");
    setSelectedExamsToIntegrate({});
  };

  const clearAiState = () => {
    setFileName("");
    setFileBase64("");
    setMimeType("");
    setExtractedResult(null);
    setExtractionError("");
    setSelectedExamsToIntegrate({});
  };

  return (
    <PreTxContext.Provider value={{ data, isEditing, updateNestedState }}>
      <div className="space-y-4">
        <div className="flex justify-between items-center bg-muted/30 p-2 rounded-md">
        <h3 className="font-bold text-lg text-primary">Estudios y Exámenes Pretrasplante</h3>
        <div className="flex items-center gap-2">
          {/* AI Import Dialog */}
          <Dialog open={isAiExtractOpen} onOpenChange={(open) => {
            setIsAiExtractOpen(open);
            if (!open) clearAiState();
          }}>
            <DialogTrigger render={
              <Button size="sm" className="bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-medium shadow-sm flex items-center gap-1.5 cursor-pointer">
                <Sparkles className="h-4 w-4 text-yellow-300 animate-pulse" />
                <span>Cargar desde PDF (IA)</span>
              </Button>
            } />
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-primary font-bold">
                  <Brain className="h-5 w-5 text-indigo-500 animate-pulse" />
                  <span>Digitalización Inteligente de Resultados (AI OCR)</span>
                </DialogTitle>
                <div className="text-xs text-muted-foreground mt-1">
                  Carga un reporte de laboratorio en formato PDF o una foto/imagen clara para extraer los resultados automáticamente.
                </div>
              </DialogHeader>

              <div className="py-2 space-y-4">
                {/* Error Box */}
                {extractionError && (
                  <div className="p-3 bg-red-50 text-red-800 rounded-md border border-red-200 text-xs flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 mt-0.5 text-red-600 shrink-0" />
                    <div>
                      <span className="font-semibold block mb-0.5">Atención</span>
                      {extractionError}
                    </div>
                  </div>
                )}

                {/* Main Content Area */}
                {!extractedResult ? (
                  <div className="space-y-4">
                    {/* Drag and Drop Zone */}
                    <div className="border-2 border-dashed border-indigo-200 rounded-lg p-8 bg-indigo-50/10 text-center hover:bg-indigo-50/30 transition-all">
                      <input 
                        type="file" 
                        id="ai-pdf-file" 
                        className="hidden" 
                        accept="application/pdf,image/png,image/jpeg"
                        onChange={handleFileChange}
                      />
                      <label htmlFor="ai-pdf-file" className="cursor-pointer flex flex-col items-center">
                        <UploadCloud className="h-12 w-12 text-indigo-400 mb-3" />
                        <span className="text-sm font-semibold text-gray-700">Arrastra tu archivo aquí o haz clic para buscar</span>
                        <span className="text-xs text-muted-foreground mt-1">Soporta PDF, PNG, JPG (máx. 10MB)</span>
                      </label>
                    </div>

                    {fileName && (
                      <div className="flex items-center justify-between p-3 bg-muted rounded-md border border-slate-200">
                        <div className="flex items-center gap-2">
                          <FileText className="h-5 w-5 text-indigo-500" />
                          <div className="text-left">
                            <div className="text-xs font-semibold text-slate-800 truncate max-w-sm">{fileName}</div>
                            <div className="text-[10px] text-muted-foreground uppercase">{mimeType}</div>
                          </div>
                        </div>
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={clearAiState}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    )}

                    {/* Submit Button */}
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" onClick={() => setIsAiExtractOpen(false)}>Cancelar</Button>
                      <Button 
                        onClick={handleAiExtract} 
                        disabled={!fileBase64 || isExtracting}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white"
                      >
                        {isExtracting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            Extrayendo Información...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-4 w-4 mr-2 text-yellow-300" />
                            Iniciar Extracción con IA
                          </>
                        )}
                      </Button>
                    </div>

                    {isExtracting && (
                      <div className="p-4 bg-muted/60 rounded-md space-y-2 border">
                        <div className="flex justify-between text-xs font-semibold text-indigo-600 animate-pulse">
                          <span>Analizando reporte clínico con Gemini IA...</span>
                          <span>Mapeando parámetros de nefrología</span>
                        </div>
                        <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                          <div className="bg-gradient-to-r from-indigo-500 to-violet-500 h-full w-[70%] animate-pulse rounded-full" />
                        </div>
                        <p className="text-[10px] text-muted-foreground text-center">
                          El procesador está clasificando hemogramas, bioquímica, perfil renal, viral e inmunología de trasplante. Este proceso toma unos segundos.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Comparison and Selection View */
                  <div className="space-y-4">
                    <div className="p-3 bg-emerald-50 text-emerald-800 rounded-md border border-emerald-200 text-xs flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-semibold block">¡Extracción Exitosa!</span>
                        Selecciona a continuación qué parámetros deseas integrar en el control actual. Los que ya tienen valores actuales se compararán para tu revisión.
                      </div>
                    </div>

                    <div className="border rounded-md overflow-hidden max-h-[40vh] overflow-y-auto">
                      <table className="min-w-full divide-y divide-muted text-xs text-left">
                        <thead className="bg-muted text-muted-foreground font-semibold">
                          <tr>
                            <th className="p-2 w-10">
                              <Checkbox 
                                checked={Object.values(selectedExamsToIntegrate).some(Boolean)}
                                onCheckedChange={(val) => {
                                  const updated: Record<string, boolean> = {};
                                  if (val) {
                                    // Select all extracted values
                                    const extractedLabs = extractedResult.labs || {};
                                    Object.keys(extractedLabs).forEach((sec) => {
                                      Object.keys(extractedLabs[sec]).forEach((param) => {
                                        const dv = extractedLabs[sec][param];
                                        if (dv && (dv.result || dv.date)) {
                                          updated[`${sec}.${param}`] = true;
                                        }
                                      });
                                    });
                                  }
                                  setSelectedExamsToIntegrate(updated);
                                }}
                              />
                            </th>
                            <th className="p-2">Variable / Examen</th>
                            <th className="p-2">Valor Extraído (PDF)</th>
                            <th className="p-2">Fecha Extraída</th>
                            <th className="p-2">Valor Actual en Formulario</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-muted text-xs">
                          {(() => {
                            const rows: React.ReactNode[] = [];
                            const extractedLabs = extractedResult.labs || {};
                            
                            Object.keys(extractedLabs).forEach((sec) => {
                              const section = extractedLabs[sec];
                              Object.keys(section).forEach((param) => {
                                const extVal = section[param];
                                if (!extVal || (!extVal.result && !extVal.date)) return;

                                const key = `${sec}.${param}`;
                                const isChecked = !!selectedExamsToIntegrate[key];
                                const label = labLabels[param] || param.toUpperCase();

                                // Find current value in form state
                                const currentInForm = data.labs?.[sec]?.[param] || { result: "", date: "" };

                                rows.push(
                                  <tr key={key} className={isChecked ? "bg-indigo-50/20" : ""}>
                                    <td className="p-2">
                                      <Checkbox 
                                        id={`ext-${key}`}
                                        checked={isChecked} 
                                        onCheckedChange={(val) => {
                                          setSelectedExamsToIntegrate(prev => ({
                                            ...prev,
                                            [key]: !!val
                                          }));
                                        }}
                                      />
                                    </td>
                                    <td className="p-2 font-semibold text-slate-700">{label}</td>
                                    <td className="p-2 text-indigo-600 font-mono font-bold bg-indigo-50/10">{extVal.result || "—"}</td>
                                    <td className="p-2 text-slate-600">{extVal.date || "—"}</td>
                                    <td className="p-2 text-slate-400 italic">{currentInForm.result ? `${currentInForm.result} (${currentInForm.date || "Sin fecha"})` : "Vacío"}</td>
                                  </tr>
                                );
                              });
                            });

                            return rows.length > 0 ? rows : (
                              <tr>
                                <td colSpan={5} className="p-4 text-center text-muted-foreground italic">
                                  No se detectaron exámenes mapeables en este documento. Prueba con otro archivo.
                                </td>
                              </tr>
                            );
                          })()}
                        </tbody>
                      </table>
                    </div>

                    {/* Form Controls */}
                    <div className="flex justify-between gap-2 border-t pt-3">
                      <Button variant="outline" size="sm" onClick={clearAiState} className="flex items-center gap-1.5 text-xs">
                        <RefreshCw className="h-3 w-3" />
                        <span>Analizar otro archivo</span>
                      </Button>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => setIsAiExtractOpen(false)}>Cancelar</Button>
                        <Button 
                          onClick={handleIntegrate}
                          size="sm"
                          className="bg-indigo-600 hover:bg-indigo-700 text-white"
                          disabled={!Object.values(selectedExamsToIntegrate).some(Boolean)}
                        >
                          Integrar {Object.values(selectedExamsToIntegrate).filter(Boolean).length} Valores Seleccionados
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>

          {!isEditing ? (
             <div className="flex items-center gap-2">
               <Button size="sm" variant="outline" onClick={handleAddControl}>
                 <Plus className="h-4 w-4 mr-2"/> Nuevo Control
               </Button>
               <Button size="sm" onClick={() => setIsEditing(true)}>
                 <Edit className="h-4 w-4 mr-2"/> Editar Actual
               </Button>
             </div>
          ) : (
             <div className="flex gap-2">
               <Button variant="outline" size="sm" onClick={() => setIsEditing(false)}>
                 <X className="h-4 w-4 mr-2"/> Cancelar
               </Button>
               <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                 <DialogTrigger render={
                   <Button size="sm">
                     <Save className="h-4 w-4 mr-2"/> Guardar
                   </Button>
                 } />
                 <DialogContent>
                   <DialogHeader>
                     <DialogTitle>Confirmar Cambios</DialogTitle>
                   </DialogHeader>
                   <div className="py-4">
                     <Label>Motivo de la modificación obligatoria (Auditoría):</Label>
                     <Input 
                       value={editReason} 
                       onChange={(e) => setEditReason(e.target.value)} 
                       placeholder="Ej. Actualización de laboratorios" 
                     />
                   </div>
                   <DialogFooter>
                     <Button onClick={handleSave} disabled={!editReason || isSaving}>
                       {isSaving ? <Loader2 className="h-4 w-4 animate-spin"/> : "Guardar Registro"}
                     </Button>
                   </DialogFooter>
                 </DialogContent>
               </Dialog>
             </div>
          )}
        </div>
      </div>

      <Tabs value={selectedIndex.toString()} onValueChange={(v) => {
        if (!isEditing) setSelectedIndex(parseInt(v));
      }} className="w-full">
        <TabsList className="mb-4">
          {studies.map((study, idx) => (
            <TabsTrigger key={idx} value={idx.toString()} disabled={isEditing && idx !== selectedIndex}>
              {idx === 0 ? "Estudio Inicial" : `Control ${idx}`} {study.cabecera?.startStudyDate ? `(${study.cabecera.startStudyDate})` : ""}
            </TabsTrigger>
          ))}
        </TabsList>

        <Accordion className="w-full border rounded-md px-4 bg-card" defaultValue={["item-1", "item-2"]}>
        
        {/* Cabecera */}
        <AccordionItem value="item-1">
          <AccordionTrigger className="font-semibold text-primary">1. Información del Estudio Inicial</AccordionTrigger>
          <AccordionContent className="pt-2 pb-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Fecha de Inicio de Estudio Pretrasplante</Label>
                {isEditing ? (
                  <Input type="date" value={data.cabecera?.startStudyDate || ""} onChange={(e) => updateNestedState(['cabecera', 'startStudyDate'], e.target.value)} />
                ) : (
                  <div className="text-sm font-medium p-2 bg-muted rounded-md">{data.cabecera?.startStudyDate || "No registrada"}</div>
                )}
              </div>
              <div className="pt-6 text-xs text-muted-foreground italic">
                * El resto de la información demográfica (Nombre, EPS, Etiología, Diálisis, etc.) se gestiona en la pestaña "Perfil Completo".
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Laboratorios */}
        <AccordionItem value="item-2">
          <AccordionTrigger className="font-semibold text-primary">2. Exámenes de Laboratorio</AccordionTrigger>
          <AccordionContent>
            <div className="space-y-6 pt-2 pb-4">
              
              <div>
                <h4 className="font-bold text-sm bg-muted p-1 mb-2">Hematología y Coagulación</h4>
                <ResultDateRow path={['labs','hematology','hemoclasificacion']} label="Hemoclasificación" />
                <ResultDateRow path={['labs','hematology','hemo_hb']} label="Hemoglobina" />
                <ResultDateRow path={['labs','hematology','hemo_hto']} label="Hematocrito" />
                <ResultDateRow path={['labs','hematology','hemo_leuco']} label="Leucocitos" />
                <ResultDateRow path={['labs','hematology','hemo_plaq']} label="Plaquetas" />
                <ResultDateRow path={['labs','hematology','vsg']} label="VSG" />
                <ResultDateRow path={['labs','hematology','pt']} label="PT" />
                <ResultDateRow path={['labs','hematology','inr']} label="INR" />
                <ResultDateRow path={['labs','hematology','ptt']} label="PTT" />
              </div>

              <div>
                <h4 className="font-bold text-sm bg-muted p-1 mb-2">Química Sanguínea</h4>
                <ResultDateRow path={['labs','chemistry','glicemia']} label="Glicemia" />
                <ResultDateRow path={['labs','chemistry','creatinina']} label="Creatinina" />
                <ResultDateRow path={['labs','chemistry','bun']} label="BUN" />
                <ResultDateRow path={['labs','chemistry','ast']} label="AST" />
                <ResultDateRow path={['labs','chemistry','alt']} label="ALT" />
                <ResultDateRow path={['labs','chemistry','falc']} label="Fosfatasa Alcalina" />
                <ResultDateRow path={['labs','chemistry','bili_tot']} label="Bilirrubina Total" />
                <ResultDateRow path={['labs','chemistry','bili_dir']} label="Bilirrubina Directa" />
                <ResultDateRow path={['labs','chemistry','bili_ind']} label="Bilirrubina Indirecta" />
                <ResultDateRow path={['labs','chemistry','ac_urico']} label="Ácido Úrico" />
                <ResultDateRow path={['labs','chemistry','ldh']} label="LDH" />
              </div>

              <div>
                <h4 className="font-bold text-sm bg-muted p-1 mb-2">Metabolismo Mineral</h4>
                <ResultDateRow path={['labs','mineral','hierro']} label="Hierro" />
                <ResultDateRow path={['labs','mineral','ferritina']} label="Ferritina" />
                <ResultDateRow path={['labs','mineral','sat_transf']} label="Saturación Tr" />
                <ResultDateRow path={['labs','mineral','sodio']} label="Sodio" />
                <ResultDateRow path={['labs','mineral','potasio']} label="Potasio" />
                <ResultDateRow path={['labs','mineral','calcio']} label="Calcio" />
                <ResultDateRow path={['labs','mineral','fosforo']} label="Fósforo" />
                <ResultDateRow path={['labs','mineral','pth']} label="PTH" />
              </div>

              <div>
                <h4 className="font-bold text-sm bg-muted p-1 mb-2">Lípidos</h4>
                <ResultDateRow path={['labs','lipids','col_tot']} label="Colesterol Total" />
                <ResultDateRow path={['labs','lipids','hdl']} label="HDL" />
                <ResultDateRow path={['labs','lipids','ldl']} label="LDL" />
                <ResultDateRow path={['labs','lipids','tg']} label="Triglicéridos" />
              </div>

              <div>
                <h4 className="font-bold text-sm bg-muted p-1 mb-2">Inmuno-Serología</h4>
                <ResultDateRow path={['labs','serology','vih']} label="VIH ELISA" />
                <ResultDateRow path={['labs','serology','chagas']} label="Chagas" />
                <ResultDateRow path={['labs','serology','ebv_igg']} label="Epstein Barr IGG" />
                <ResultDateRow path={['labs','serology','cmv_igm']} label="CMV IGM" />
                <ResultDateRow path={['labs','serology','cmv_igg_2']} label="CMV IGG" />
                <ResultDateRow path={['labs','serology','toxo_igg']} label="Toxoplasma IGG" />
                <ResultDateRow path={['labs','serology','toxo_igm']} label="Toxoplasma IGM" />
                <ResultDateRow path={['labs','serology','hepb_ags']} label="Hepatitis B AgS" />
                <ResultDateRow path={['labs','serology','hepb_acags']} label="Hepatitis B AcAgS" />
                <ResultDateRow path={['labs','serology','hepb_acigm']} label="Hepatitis B AcIgM" />
                <ResultDateRow path={['labs','serology','hcv']} label="Anti VHC" />
                <ResultDateRow path={['labs','serology','vdrl']} label="VDRL" />
                <ResultDateRow path={['labs','serology','fta']} label="FTA ABS" />
                <ResultDateRow path={['labs','serology','htlv']} label="HTLV I y II" />
                <ResultDateRow path={['labs','serology','ppd']} label="PPD (Mantoux)" />
              </div>

              <div>
                <h4 className="font-bold text-sm bg-muted p-1 mb-2">Endocrinología y Otros</h4>
                <ResultDateRow path={['labs','endo','tsh']} label="TSH" />
                <ResultDateRow path={['labs','endo','hba1c']} label="HbA1c" />
                <ResultDateRow path={['labs','endo','ogtt']} label="Curva Glucosa" />
                <ResultDateRow path={['labs','endo','pregnancy']} label="Prueba Embarazo" />
              </div>

              <div>
                <h4 className="font-bold text-sm bg-muted p-1 mb-2">Orina</h4>
                <ResultDateRow path={['labs','urine','parcial']} label="Parcial de Orina" />
                <ResultDateRow path={['labs','urine','urocultivo']} label="Urocultivo" />
                <ResultDateRow path={['labs','urine','prot_24']} label="Prot. Orina 24h" />
                <ResultDateRow path={['labs','urine','dep_creat_24']} label="Dep. Creat 24h" />
              </div>

              <div>
                <h4 className="font-bold text-sm bg-muted p-1 mb-2">Marcadores Tumorales</h4>
                <ResultDateRow path={['labs','tumor','psa']} label="PSA" />
              </div>

              <div>
                <h4 className="font-bold text-sm bg-muted p-1 mb-2">Inmunología Especializada</h4>
                <ResultDateRow path={['labs','immuno','ana']} label="ANA" />
                <ResultDateRow path={['labs','immuno','ancas']} label="ANCAS" />
                <ResultDateRow path={['labs','immuno','c3']} label="C3" />
                <ResultDateRow path={['labs','immuno','c4']} label="C4" />
                <ResultDateRow path={['labs','immuno','dna']} label="DNA Anticuerpos" />
                <ResultDateRow path={['labs','immuno','hla_a']} label="HLA A" />
                <ResultDateRow path={['labs','immuno','hla_b']} label="HLA B" />
                <ResultDateRow path={['labs','immuno','hla_c']} label="HLA C" />
                <ResultDateRow path={['labs','immuno','hla_dr']} label="HLA DR" />
                <ResultDateRow path={['labs','immuno','hla_dq']} label="HLA DQ" />
                <ResultDateRow path={['labs','immuno','pra_i']} label="PRA Clase I" />
                <ResultDateRow path={['labs','immuno','pra_ii']} label="PRA Clase II" />
              </div>

            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Vacunas COVID-19 */}
        <AccordionItem value="item-3">
          <AccordionTrigger className="font-semibold text-primary">3. Esquema de Vacunación COVID-19</AccordionTrigger>
          <AccordionContent>
            <div className="space-y-2 pt-2 pb-4">
              {(data.vaccines?.covid || preTransplantTemplate.vaccines.covid).map((shot: any, idx: number) => (
                <div key={idx} className="grid grid-cols-[1fr_2fr_1fr] gap-2 items-center text-sm mb-2 border-b border-muted pb-2">
                  <span className="font-medium">{shot.dosis}</span>
                  {isEditing ? (
                    <Input className="h-8 text-xs" placeholder="Marca" value={shot.brand || ""} onChange={(e) => updateNestedState(['vaccines','covid', idx.toString(), 'brand'], e.target.value)} />
                  ) : (
                    <span className="text-xs">{shot.brand || "—"}</span>
                  )}
                  {isEditing ? (
                    <Input type="date" className="h-8 text-xs" value={shot.date || ""} onChange={(e) => updateNestedState(['vaccines','covid', idx.toString(), 'date'], e.target.value)} />
                  ) : (
                    <span className="text-xs text-muted-foreground">{shot.date || "—"}</span>
                  )}
                </div>
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Pruebas Diagnósticas e Imágenes */}
        <AccordionItem value="item-4">
          <AccordionTrigger className="font-semibold text-primary">4. Pruebas Diagnósticas e Imágenes</AccordionTrigger>
          <AccordionContent>
             <div className="space-y-6 pt-2 pb-4">
               <div>
                  <h4 className="font-bold text-sm bg-muted p-1 mb-2">Cardiovasculares</h4>
                  <ResultDateRow path={['images','cardio','ekg']} label="Electrocardiograma" />
                  <ResultDateRow path={['images','cardio','echo']} label="Ecocardiograma" />
                  <ResultDateRow 
                    path={['images','cardio','echo_dobut']} 
                    label="Eco Estrés Dobutamina" 
                    extra={
                      isEditing ? 
                      <Input className="h-8 text-xs" placeholder="FE %" value={data.images?.cardio?.echo_dobut?.fe || ""} onChange={(e) => updateNestedState(['images','cardio','echo_dobut','fe'], e.target.value)} /> 
                      : <span className="text-xs font-medium">FE: {data.images?.cardio?.echo_dobut?.fe || "—"}</span>
                    } 
                  />
               </div>
               <div>
                  <h4 className="font-bold text-sm bg-muted p-1 mb-2">Radiología</h4>
                  <ResultDateRow path={['images','radio','rx_torax']} label="RX Tórax (AP/Lat)" />
                  <ResultDateRow path={['images','radio','rx_abdomen']} label="RX Abdomen" />
                  <ResultDateRow path={['images','radio','us_abdomen']} label="Eco Abdomen" />
                  <ResultDateRow path={['images','radio','duplex_ven_il']} label="Duplex Venas Ilíacas" />
                  <ResultDateRow path={['images','radio','duplex_art_il']} label="Duplex Arterias Ilíacas" />
                  <ResultDateRow path={['images','radio','us_mmii']} label="Eco MMII" />
                  <ResultDateRow path={['images','radio','mamografia']} label="Mamografía" />
               </div>
               <div>
                  <h4 className="font-bold text-sm bg-muted p-1 mb-2">Endoscopia</h4>
                  <ResultDateRow 
                    path={['images','endo','endo_alta']} 
                    label="Endoscopia Dig. Alta" 
                    extra={
                      <div className="flex items-center space-x-2">
                        <Checkbox id="bx1" disabled={!isEditing} checked={data.images?.endo?.endo_alta?.biopsy} onCheckedChange={(v) => updateNestedState(['images','endo','endo_alta','biopsy'], v)} />
                        <label htmlFor="bx1" className="text-xs leading-none">Biopsia</label>
                      </div>
                    }
                  />
                  <ResultDateRow 
                    path={['images','endo','rectosig']} 
                    label="Rectosigmoidoscopia" 
                    extra={
                      <div className="flex items-center space-x-2">
                        <Checkbox id="bx2" disabled={!isEditing} checked={data.images?.endo?.rectosig?.biopsy} onCheckedChange={(v) => updateNestedState(['images','endo','rectosig','biopsy'], v)} />
                        <label htmlFor="bx2" className="text-xs leading-none">Biopsia</label>
                      </div>
                    }
                  />
               </div>
               <div>
                  <h4 className="font-bold text-sm bg-muted p-1 mb-2">Urología</h4>
                  <ResultDateRow 
                    path={['images','uro','cistoscopia']} 
                    label="Cistoscopia" 
                    extra={
                      isEditing ? 
                      <Input className="h-8 text-xs w-28" placeholder="Capac. Vesical" value={data.images?.uro?.cistoscopia?.capac || ""} onChange={(e) => updateNestedState(['images','uro','cistoscopia','capac'], e.target.value)} /> 
                      : <span className="text-xs">Capac: {data.images?.uro?.cistoscopia?.capac || "—"}</span>
                    }
                  />
                  <ResultDateRow path={['images','uro','citologia']} label="Citología Vaginal" />
               </div>
             </div>
          </AccordionContent>
        </AccordionItem>

        {/* Valoraciones por Especialistas */}
        <AccordionItem value="item-5">
          <AccordionTrigger className="font-semibold text-primary">5. Valoraciones por Especialistas</AccordionTrigger>
          <AccordionContent>
             <div className="space-y-6 pt-2 pb-4">
               <div>
                 <h4 className="font-bold text-sm bg-muted p-1 mb-2">Obligatorias</h4>
                 <SpecialtyRow path={['specialties','mandatory','nefro']} label="Nefrología" />
                 <SpecialtyRow path={['specialties','mandatory','uro']} label="Urología" />
                 <SpecialtyRow path={['specialties','mandatory','cirugia']} label="Cirugía Trasplante" />
                 <SpecialtyRow path={['specialties','mandatory','anestesia']} label="Anestesia" />
                 <SpecialtyRow path={['specialties','mandatory','psico']} label="Psicología" />
                 <SpecialtyRow path={['specialties','mandatory','psiquiatria']} label="Psiquiatría" />
                 <SpecialtyRow path={['specialties','mandatory','ts']} label="Trabajo Social" />
                 <SpecialtyRow path={['specialties','mandatory','nutri']} label="Nutrición" />
                 <SpecialtyRow path={['specialties','mandatory','odonto']} label="Odontología" />
               </div>
               <div>
                 <h4 className="font-bold text-sm bg-muted p-1 mb-2">Opcionales (según criterio médico)</h4>
                 <SpecialtyRow path={['specialties','optional','gastro']} label="Gastroenterología" />
                 <SpecialtyRow path={['specialties','optional','cardio']} label="Cardiología" />
                 <SpecialtyRow path={['specialties','optional','neumo']} label="Neumología" />
                 <SpecialtyRow path={['specialties','optional','neuro']} label="Neurología" />
                 <SpecialtyRow path={['specialties','optional','endo']} label="Endocrinología" />
               </div>
             </div>
          </AccordionContent>
        </AccordionItem>

        {/* Cierre y Seguimiento */}
        <AccordionItem value="item-6">
          <AccordionTrigger className="font-semibold text-primary">6. Cierre y Seguimiento</AccordionTrigger>
          <AccordionContent>
            <div className="space-y-4 pt-2 pb-4">
               <div>
                 <Label>Observaciones de la Junta de Trasplantes / Novedades del Control</Label>
                 {isEditing ? (
                   <Textarea className="mt-1" rows={4} value={data.closing?.boardObs || ""} onChange={(e) => updateNestedState(['closing','boardObs'], e.target.value)} />
                 ) : (
                   <div className="text-sm p-3 bg-muted rounded-md min-h-[80px] whitespace-pre-wrap">{data.closing?.boardObs || "—"}</div>
                 )}
               </div>
               <div className="grid grid-cols-2 gap-4">
                 <div>
                   <Label>Fecha de Revisión</Label>
                   {isEditing ? (
                     <Input type="date" className="mt-1" value={data.closing?.finalDate || ""} onChange={(e) => updateNestedState(['closing','finalDate'], e.target.value)} />
                   ) : (
                     <div className="text-sm p-2 bg-muted rounded-md">{data.closing?.finalDate || "—"}</div>
                   )}
                 </div>
                 <div>
                   <Label>Responsable de la Revisión</Label>
                   {isEditing ? (
                     <Input className="mt-1" placeholder="Nombre completo" value={data.closing?.reviewer || ""} onChange={(e) => updateNestedState(['closing','reviewer'], e.target.value)} />
                   ) : (
                     <div className="text-sm p-2 bg-muted rounded-md">{data.closing?.reviewer || "—"}</div>
                   )}
                 </div>
               </div>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
      </Tabs>
    </div>
    </PreTxContext.Provider>
  );
}
