import React, { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Save, Loader2, Edit, X, Plus, UploadCloud, FileText, Sparkles, Check, CheckCircle2, AlertCircle, RefreshCw, Brain, Download, FileDown } from "lucide-react";
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { HLAInput } from "./HLAInput";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const preTransplantTemplate = {
  cabecera: { startStudyDate: "", pdfUrl: "", pdfName: "" },
  labs: {
    hematology: { hemoclasificacion: {result: "", date: ""}, hemo_hb: {result: "", date: ""}, hemo_hto: {result: "", date: ""}, hemo_leuco: {result: "", date: ""}, hemo_plaq: {result: "", date: ""}, vsg: {result: "", date: ""}, pt: {result: "", date: ""}, inr: {result: "", date: ""}, ptt: {result: "", date: ""} },
    chemistry: { glicemia: {result: "", date: ""}, creatinina: {result: "", date: ""}, bun: {result: "", date: ""}, ast: {result: "", date: ""}, alt: {result: "", date: ""}, falc: {result: "", date: ""}, bili_tot: {result: "", date: ""}, bili_dir: {result: "", date: ""}, bili_ind: {result: "", date: ""}, ac_urico: {result: "", date: ""}, ldh: {result: "", date: ""} },
    mineral: { hierro: {result: "", date: ""}, ferritina: {result: "", date: ""}, sat_transf: {result: "", date: ""}, sodio: {result: "", date: ""}, potasio: {result: "", date: ""}, calcio: {result: "", date: ""}, fosforo: {result: "", date: ""}, pth: {result: "", date: ""} },
    lipids: { col_tot: {result: "", date: ""}, hdl: {result: "", date: ""}, ldl: {result: "", date: ""}, tg: {result: "", date: ""} },
    serology: { vih: {result: "", date: ""}, chagas: {result: "", date: ""}, ebv_igg: {result: "", date: ""}, cmv_igm: {result: "", date: ""}, cmv_igg_2: {result: "", date: ""}, toxo_igg: {result: "", date: ""}, toxo_igm: {result: "", date: ""}, hepb_ags: {result: "", date: ""}, hepb_acags: {result: "", date: ""}, hepb_acigm: {result: "", date: ""}, hcv: {result: "", date: ""}, vdrl: {result: "", date: ""}, fta: {result: "", date: ""}, htlv: {result: "", date: ""}, ppd: {result: "", date: ""}, igra: {result: "", date: ""} },
    endo: { tsh: {result: "", date: ""}, hba1c: {result: "", date: ""}, ogtt: {result: "", date: ""}, pregnancy: {result: "", date: ""} },
    urine: { parcial: {result: "", date: ""}, urocultivo: {result: "", date: ""}, prot_24: {result: "", date: ""}, dep_creat_24: {result: "", date: ""} },
    tumor: { psa: {result: "", date: ""} },
    immuno: { ana: {result: "", date: ""}, ancas: {result: "", date: ""}, c3: {result: "", date: ""}, c4: {result: "", date: ""}, dna: {result: "", date: ""}, hla_a: {result: "", date: ""}, hla_b: {result: "", date: ""}, hla_c: {result: "", date: ""}, hla_dr: {result: "", date: ""}, hla_dq: {result: "", date: ""}, pra_i: {result: "", date: ""}, pra_ii: {result: "", date: ""}, single_pra_i: {result: "", date: "", pdfName: ""}, single_pra_ii: {result: "", date: "", pdfName: ""} }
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

const getDefaultUnitForLabel = (label: string): string => {
  const lower = label.toLowerCase();
  if (lower.includes("hemoglobina") || lower.includes("hb")) return "g/dL";
  if (lower.includes("hematocrito") || lower.includes("hto")) return "%";
  if (lower.includes("leucocito")) return "10³/µL";
  if (lower.includes("plaqueta")) return "10³/µL";
  if (lower.includes("glicemia") || lower.includes("creatinina") || lower.includes("bun") || lower.includes("ácido úrico") || lower.includes("bili")) return "mg/dL";
  if (lower.includes("ast") || lower.includes("alt") || lower.includes("falc") || lower.includes("ldh")) return "U/L";
  if (lower.includes("hierro") || lower.includes("ferritina")) return "µg/dL";
  if (lower.includes("sodio") || lower.includes("potasio") || lower.includes("calcio") || lower.includes("fósforo")) return "mEq/L";
  if (lower.includes("pth")) return "pg/mL";
  if (lower.includes("colesterol") || lower.includes("hdl") || lower.includes("ldl") || lower.includes("triglicéridos")) return "mg/dL";
  if (lower.includes("pra") || lower.includes("clase i") || lower.includes("clase ii")) return "%";
  if (lower.includes("tsh")) return "µIU/mL";
  if (lower.includes("hba1c")) return "%";
  return "";
};

const ResultDateRow = ({ path, label, extra }: { path: string[], label: string, extra?: React.ReactNode }) => {
  const { data, isEditing, updateNestedState } = React.useContext(PreTxContext);
  const valObj = path.reduce((obj: any, key: string) => obj && obj[key], data) || { result: "", date: "" };
  
  const hasPDFSupport = valObj.hasOwnProperty('pdfName');
  const isLab = path[0] === 'labs';
  const suggestedUnit = getDefaultUnitForLabel(label);
  const currentUnit = valObj.unit !== undefined ? valObj.unit : (isLab ? suggestedUnit : "");

  return (
    <div className="grid grid-cols-[1.2fr_0.9fr_0.6fr_1fr_auto] gap-2 items-center text-sm mb-2 border-b border-muted pb-2 hover:bg-slate-50/50 transition-colors px-1">
      <div className="flex flex-col">
        <span className="font-medium text-slate-800">{label}</span>
        {hasPDFSupport && !isEditing && valObj.pdfName && (
          <div className="flex items-center gap-1 mt-0.5 text-[10px] text-indigo-600 font-medium cursor-pointer hover:underline" onClick={() => window.open('#', '_blank')}>
            <FileText className="h-3 w-3" />
            <span className="truncate max-w-[100px]">{valObj.pdfName}</span>
          </div>
        )}
      </div>

      {isLab ? (
        <>
          {/* Valor de Laboratorio */}
          {isEditing ? (
            <div className="flex flex-col gap-1">
              <Input 
                className="h-8 text-xs font-semibold" 
                value={valObj.result || ""} 
                onChange={(e) => updateNestedState([...path, 'result'], e.target.value)}
                placeholder="Valor..."
              />
              {hasPDFSupport && (
                <div className="flex items-center gap-1 font-normal">
                  <Input 
                    className="h-7 text-[10px] py-1" 
                    placeholder="Nombre PDF..." 
                    value={valObj.pdfName || ""} 
                    onChange={(e) => updateNestedState([...path, 'pdfName'], e.target.value)}
                  />
                  <Button variant="outline" size="icon" className="h-7 w-7 shrink-0" onClick={() => alert("Simulación: Adjuntar PDF al resultado")}>
                    <UploadCloud className="h-3 w-3" />
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <span className="text-xs font-semibold text-slate-900">{valObj.result || "—"}</span>
          )}

          {/* Unidad de Medida */}
          {isEditing ? (
            <Input 
              className="h-8 text-xs font-medium text-slate-600 bg-slate-50 border-dashed" 
              value={valObj.unit || ""} 
              onChange={(e) => updateNestedState([...path, 'unit'], e.target.value)}
              placeholder={suggestedUnit || "Unidad"}
            />
          ) : (
            <div>
              {currentUnit ? (
                <span className="text-[11px] font-semibold text-emerald-750 bg-emerald-50/80 px-2 py-0.5 rounded-full border border-emerald-100/60 font-mono tracking-wide">
                  {currentUnit}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground/30 font-light">-</span>
              )}
            </div>
          )}
        </>
      ) : (
        /* Para no-laboratorios (como imágenes o estudios), fusionamos columnas */
        <div className="col-span-2">
          {isEditing ? (
            <div className="flex flex-col gap-1">
              <Input 
                className="h-8 text-xs" 
                value={valObj.result || ""} 
                onChange={(e) => updateNestedState([...path, 'result'], e.target.value)}
                placeholder="Hallazgo / Resultado..."
              />
              {hasPDFSupport && (
                <div className="flex items-center gap-1">
                  <Input 
                    className="h-7 text-[10px] py-1" 
                    placeholder="Nombre PDF..." 
                    value={valObj.pdfName || ""} 
                    onChange={(e) => updateNestedState([...path, 'pdfName'], e.target.value)}
                  />
                  <Button variant="outline" size="icon" className="h-7 w-7 shrink-0" onClick={() => alert("Simulación: Adjuntar PDF al resultado")}>
                    <UploadCloud className="h-3 w-3" />
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <span className="text-xs text-slate-700">{valObj.result || "—"}</span>
          )}
        </div>
      )}

      {/* Fecha de Toma */}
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

      {/* Extra Column */}
      {extra && (
         <div className="w-24">
           {extra}
         </div>
      )}
    </div>
  );
};

const HLAStudyRow = () => {
  const { data, isEditing, updateNestedState } = React.useContext(PreTxContext);
  
  const hlaData = {
    a1: data.labs?.immuno?.hla_a?.result?.split(',')[0]?.trim() || "",
    a2: data.labs?.immuno?.hla_a?.result?.split(',')[1]?.trim() || "",
    b1: data.labs?.immuno?.hla_b?.result?.split(',')[0]?.trim() || "",
    b2: data.labs?.immuno?.hla_b?.result?.split(',')[1]?.trim() || "",
    c1: data.labs?.immuno?.hla_c?.result?.split(',')[0]?.trim() || "",
    c2: data.labs?.immuno?.hla_c?.result?.split(',')[1]?.trim() || "",
    dr1: data.labs?.immuno?.hla_dr?.result?.split(',')[0]?.trim() || "",
    dr2: data.labs?.immuno?.hla_dr?.result?.split(',')[1]?.trim() || "",
    dq1: data.labs?.immuno?.hla_dq?.result?.split(',')[0]?.trim() || "",
    dq2: data.labs?.immuno?.hla_dq?.result?.split(',')[1]?.trim() || "",
  };

  const handleHLAChange = (newHLA: any) => {
    updateNestedState(['labs', 'immuno', 'hla_a', 'result'], `${newHLA.a1}${newHLA.a2 ? ', ' + newHLA.a2 : ''}`);
    updateNestedState(['labs', 'immuno', 'hla_b', 'result'], `${newHLA.b1}${newHLA.b2 ? ', ' + newHLA.b2 : ''}`);
    updateNestedState(['labs', 'immuno', 'hla_c', 'result'], `${newHLA.c1}${newHLA.c2 ? ', ' + newHLA.c2 : ''}`);
    updateNestedState(['labs', 'immuno', 'hla_dr', 'result'], `${newHLA.dr1}${newHLA.dr2 ? ', ' + newHLA.dr2 : ''}`);
    updateNestedState(['labs', 'immuno', 'hla_dq', 'result'], `${newHLA.dq1}${newHLA.dq2 ? ', ' + newHLA.dq2 : ''}`);
  };

  const hlaDate = data.labs?.immuno?.hla_a?.date || "";

  const handleDateChange = (date: string) => {
    updateNestedState(['labs', 'immuno', 'hla_a', 'date'], date);
    updateNestedState(['labs', 'immuno', 'hla_b', 'date'], date);
    updateNestedState(['labs', 'immuno', 'hla_c', 'date'], date);
    updateNestedState(['labs', 'immuno', 'hla_dr', 'date'], date);
    updateNestedState(['labs', 'immuno', 'hla_dq', 'date'], date);
  };

  return (
    <div className="space-y-4 mb-6 border-b pb-6">
      <div className="flex items-center justify-between">
        <h5 className="text-sm font-bold text-slate-600">Tipificación HLA (Histocompatibilidad)</h5>
        <div className="flex items-center gap-2">
           <Label className="text-xs">Fecha Tipificación:</Label>
           {isEditing ? (
             <Input 
               type="date" 
               className="h-8 text-xs w-32" 
               value={hlaDate} 
               onChange={(e) => handleDateChange(e.target.value)}
             />
           ) : (
             <span className="text-xs font-medium">{hlaDate || "—"}</span>
           )}
        </div>
      </div>
      <HLAInput value={hlaData} onChange={handleHLAChange} disabled={!isEditing} />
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

const studyLabels: Record<string, string> = {
  hemoclasificacion: "Hemoclasificación, Grupo Sanguíneo y Factor Rh",
  hemo_hb: "Hemoglobina",
  hemo_hto: "Hematocrito",
  hemo_leuco: "Recuento Total de Leucocitos",
  hemo_plaq: "Recuento Total de Plaquetas",
  vsg: "Velocidad de Sedimentación Globular",
  pt: "Tiempo de Protrombina",
  inr: "Razón Normalizada Internacional",
  ptt: "Tiempo Parcial de Tromboplastina",
  glicemia: "Glicemia Basal en Ayunas",
  creatinina: "Creatinina Sérica",
  bun: "Nitrógeno Ureico en Sangre",
  ast: "Aspartato Aminotransferasa",
  alt: "Alanina Aminotransferasa",
  falc: "Fosfatasa Alcalina Total",
  bili_tot: "Bilirrubina Total",
  bili_dir: "Bilirrubina Directa",
  bili_ind: "Bilirrubina Indirecta",
  ac_urico: "Ácido Úrico en Suero",
  ldh: "Lactato Deshidrogenasa",
  hierro: "Hierro Sérico",
  ferritina: "Ferritina Sérica",
  sat_transf: "Saturación de Transferrina",
  sodio: "Sodio Sérico",
  potasio: "Potasio Sérico",
  calcio: "Calcio Sérico",
  fosforo: "Fósforo Sérico",
  pth: "Hormona Paratiroidea Intacta",
  col_tot: "Colesterol Total",
  hdl: "Colesterol de Alta Densidad",
  ldl: "Colesterol de Baja Densidad",
  tg: "Triglicéridos Totales",
  vih: "Virus de Inmunodeficiencia Humana",
  chagas: "Anticuerpos para Trypanosoma cruzi (Chagas)",
  ebv_igg: "Virus de Epstein-Barr IgG",
  cmv_igm: "Citomegalovirus IgM",
  cmv_igg_2: "Citomegalovirus IgG",
  toxo_igg: "Toxoplasma gondii IgG",
  toxo_igm: "Toxoplasma gondii IgM",
  hepb_ags: "Antígeno de Superficie de Hepatitis B",
  hepb_acags: "Anticuerpos contra el Antígeno de Superficie de Hepatitis B",
  hepb_acigm: "Anticuerpos contra el Antígeno Core de Hepatitis B IgM",
  hcv: "Virus de la Hepatitis C",
  vdrl: "Prueba No Treponémica para Sífilis",
  fta: "Prueba Treponémica Confirmatoria para Sífilis",
  htlv: "Virus Linfotrópico Humano Tipo I y II",
  ppd: "Prueba de Tuberculina",
  igra: "Prueba de Liberación de Interferón Gamma",
  tsh: "Hormona Estimulante de la Tiroides",
  hba1c: "Hemoglobina Glicosilada",
  ogtt: "Prueba de Tolerancia a la Glucosa Oral",
  pregnancy: "Prueba de Embarazo Subunidad Beta-HCG",
  parcial: "Citoquímico y Parcial de Orina",
  urocultivo: "Urocultivo con Identificación y Antibiograma",
  prot_24: "Proteína en Orina de Veinticuatro Horas",
  dep_creat_24: "Depuración de Creatinina en Orina de Veinticuatro Horas",
  psa: "Antígeno Prostático Específico Total",
  ana: "Anticuerpos Antinucleares",
  ancas: "Anticuerpos Anticitoplasma de Neutrófilos",
  c3: "Fracción C3 del Complemento",
  c4: "Fracción C4 del Complemento",
  dna: "Anticuerpos Anti-DNA de Doble Cadena",
  hla_a: "Tipificación HLA Clase I Locus A",
  hla_b: "Tipificación HLA Clase I Locus B",
  hla_c: "Tipificación HLA Clase I Locus C",
  hla_dr: "Tipificación HLA Clase II Locus DR",
  hla_dq: "Tipificación HLA Clase II Locus DQ",
  pra_i: "Panel de Anticuerpos Reactivos Clase I",
  pra_ii: "Panel de Anticuerpos Reactivos Clase II",
  single_pra_i: "Estudio de Identificación de Anticuerpos Single Antigen Clase I",
  single_pra_ii: "Estudio de Identificación de Anticuerpos Single Antigen Clase II",
  ekg: "Electrocardiograma en Reposo",
  echo: "Ecocardiograma Transtorácico",
  echo_dobut: "Ecocardiograma de Estrés con Farmacológico",
  rx_torax: "Radiografía de Tórax",
  rx_abdomen: "Radiografía de Abdomen",
  us_abdomen: "Ecografía de Abdomen Total",
  duplex_ven_il: "Ecografía Dúplex Venosa de Vasos Ilíacos",
  duplex_art_il: "Ecografía Dúplex Arterial de Vasos Ilíacos",
  us_mmii: "Ecografía Dúplex de Miembros Inferiores",
  mamografia: "Mamografía de Tamizaje",
  endo_alta: "Esofagogastroduodenoscopia con Biopsia",
  rectosig: "Rectosigmoidoscopia",
  cistoscopia: "Cistoscopia y Evaluación de Vía Urinaria",
  citologia: "Citología Cervicovaginal"
};

const sectionLabels: Record<string, string> = {
  hematology: "Hematología y Pruebas de Coagulación",
  chemistry: "Química Sanguínea y Perfil Metabólico",
  mineral: "Metabolismo Mineral y Óseo",
  lipids: "Perfil Lipídico Completo",
  serology: "Serología e Infectología (Tamizaje Viral)",
  endo: "Evaluación Endocrinológica y Metabólica",
  urine: "Uroanálisis y Función Renal en Orina",
  tumor: "Marcadores Tumorales de Tamizaje",
  immuno: "Inmunología de Trasplante y Tipificación HLA",
  cardio: "Evaluación y Diagnóstico Cardiológico",
  radio: "Radiología e Imágenes Diagnósticas",
  uro: "Evaluación de Vía Urinaria y Urología"
};

export function PreTransplantStudy({ patientId, patientName, initialData, onSave }: { patientId: string, patientName?: string, initialData: any, onSave: () => void }) {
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

  const handleExportTxt = () => {
    let content = `ESTUDIOS PRE-TRASPLANTE - ${patientName || patientId}\n`;
    content += `Documento: ${patientId}\n`;
    content += `Fecha de exportación: ${new Date().toLocaleString()}\n`;
    const study = studies[selectedIndex];
    content += `Control: ${selectedIndex === 0 ? 'Estudio Inicial' : 'Control ' + selectedIndex} (${study.cabecera?.startStudyDate || 'N/A'})\n`;
    if (study.cabecera?.pdfName) {
      content += `Documento Adjunto: ${study.cabecera.pdfName}\n`;
    }
    content += '\n';

    const sectionsToExport = [
      { key: 'labs', title: 'LABORATORIOS' },
      { key: 'images', title: 'PRUEBAS DIAGNÓSTICAS E IMÁGENES' }
    ];

    sectionsToExport.forEach(rootSec => {
      if (study[rootSec.key]) {
        content += `========== ${rootSec.title} ==========\n\n`;
        Object.keys(study[rootSec.key]).forEach(secKey => {
          let sectionTitle = sectionLabels[secKey] || secKey.toUpperCase();
          if (rootSec.key === 'images' && secKey === 'endo') sectionTitle = "Endoscopias";
          content += `--- ${sectionTitle} ---\n`;
          const section = study[rootSec.key][secKey];
          Object.keys(section).forEach(paramKey => {
            const val = section[paramKey];
            const label = studyLabels[paramKey] || paramKey;
            let line = `${label}: ${val.result || 'N/A'} (Fecha: ${val.date || 'N/A'})`;
            if (val.pdfName) line += ` [Doc: ${val.pdfName}]`;
            content += line + '\n';
          });
          content += '\n';
        });
      }
    });

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `estudio_pretransplante_${patientId}_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    try {
      const doc = new jsPDF();
      const study = studies[selectedIndex];
      
      doc.setFontSize(16);
      doc.text("Estudios Pre-Trasplante", 14, 15);
      doc.setFontSize(10);
      doc.text(`Paciente: ${patientName || 'N/A'}`, 14, 22);
      doc.text(`Documento: ${patientId}`, 14, 27);
      doc.text(`Control: ${selectedIndex === 0 ? 'Estudio Inicial' : 'Control ' + selectedIndex} (${study.cabecera?.startStudyDate || 'N/A'})`, 14, 32);
      if (study.cabecera?.pdfName) {
        doc.text(`Documento Adjunto: ${study.cabecera.pdfName}`, 14, 37);
        doc.text(`Fecha Exportación: ${new Date().toLocaleString()}`, 14, 42);
      } else {
        doc.text(`Fecha Exportación: ${new Date().toLocaleString()}`, 14, 37);
      }

      const tableData: any[] = [];
      const sectionsToExport = [
        { key: 'labs' },
        { key: 'images' }
      ];

      sectionsToExport.forEach(rootSec => {
        if (study[rootSec.key]) {
          Object.keys(study[rootSec.key]).forEach(secKey => {
            let sectionTitle = sectionLabels[secKey] || secKey.toUpperCase();
            if (rootSec.key === 'images' && secKey === 'endo') sectionTitle = "Endoscopias";
            const section = study[rootSec.key][secKey];
            Object.keys(section).forEach(paramKey => {
              const val = section[paramKey];
              if (val.result || val.date || val.pdfName) {
                const label = studyLabels[paramKey] || paramKey;
                let resultText = val.result || '---';
                if (val.pdfName) resultText += ` (Adjunto: ${val.pdfName})`;
                tableData.push([sectionTitle, label, resultText, val.date || '---']);
              }
            });
          });
        }
      });

      autoTable(doc, {
        head: [['Sección', 'Examen/Imagen', 'Resultado', 'Fecha']],
        body: tableData,
        startY: study.cabecera?.pdfName ? 50 : 45,
        styles: { fontSize: 8 },
        headStyles: { fillColor: [41, 128, 185], textColor: 255 },
      });

      doc.save(`estudio_pretransplante_${patientId}_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (err) {
      console.error("PDF Export Error:", err);
      alert("Error al generar el PDF.");
    }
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
          <Button variant="outline" size="sm" onClick={handleExportTxt} className="h-8 text-xs flex items-center gap-1">
            <Download className="h-3 w-3" />
            TXT
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportPdf} className="h-8 text-xs flex items-center gap-1">
            <FileDown className="h-3 w-3" />
            PDF
          </Button>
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
                                const label = studyLabels[param] || param.toUpperCase();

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
              <div>
                <Label>Documento PDF Asociado</Label>
                <div className="flex items-center gap-2 mt-1">
                  {isEditing ? (
                    <div className="flex items-center gap-2 w-full">
                      <Input 
                        placeholder="Nombre o descripción del documento..." 
                        className="h-9 text-xs"
                        value={data.cabecera?.pdfName || ""}
                        onChange={(e) => updateNestedState(['cabecera', 'pdfName'], e.target.value)}
                      />
                      <Button variant="outline" size="sm" className="h-9 text-xs shrink-0" onClick={() => alert("Simulación: En producción aquí se integra un gestor de archivos HL7/FHIR Binary.")}>
                        <UploadCloud className="h-3.5 w-3.5 mr-1" /> Adjuntar
                      </Button>
                    </div>
                  ) : (
                    data.cabecera?.pdfName ? (
                      <div className="flex items-center gap-2 p-2 bg-indigo-50 border border-indigo-100 rounded-md w-full">
                        <FileText className="h-4 w-4 text-indigo-600" />
                        <span className="text-xs font-medium text-indigo-900 truncate">{data.cabecera.pdfName}</span>
                        <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px] ml-auto" onClick={() => window.open('#', '_blank')}>Ver PDF</Button>
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground p-2 border border-dashed rounded-md w-full bg-slate-50/50 italic">Sin documentos adjuntos</div>
                    )
                  )}
                </div>
              </div>
              <div className="pt-2 text-xs text-muted-foreground italic col-span-2">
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
              
              {/* Encabezado de Columnas */}
              <div className="hidden md:grid grid-cols-[1.2fr_0.9fr_0.6fr_1fr_auto] gap-2 items-center text-[11px] font-bold text-slate-500 uppercase tracking-widest bg-slate-50/80 py-2.5 px-3 rounded-lg border border-slate-200/80 shadow-sm mb-4">
                <div className="text-slate-600 font-extrabold">Examen / Estudio clínico</div>
                <div className="text-slate-600 font-extrabold">Resultado / Valor</div>
                <div className="text-emerald-700 font-extrabold">U. Medida</div>
                <div className="text-slate-600 font-extrabold">Fecha de Toma</div>
                <div></div>
              </div>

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
                <ResultDateRow path={['labs','serology','igra']} label="Interferon Gamma (IGRA)" />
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
                
                <HLAStudyRow />

                <ResultDateRow path={['labs','immuno','pra_i']} label="PRA Clase I (%)" />
                <ResultDateRow path={['labs','immuno','pra_ii']} label="PRA Clase II (%)" />
                <ResultDateRow path={['labs','immuno','single_pra_i']} label="Single PRA Clase I" />
                <ResultDateRow path={['labs','immuno','single_pra_ii']} label="Single PRA Clase II" />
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
               
               {/* Encabezado de Columnas */}
               <div className="hidden md:grid grid-cols-[1.2fr_0.9fr_0.6fr_1fr_auto] gap-2 items-center text-[11px] font-bold text-slate-500 uppercase tracking-widest bg-slate-50/80 py-2.5 px-3 rounded-lg border border-slate-200/80 shadow-sm mb-4">
                 <div className="text-slate-600 font-extrabold">Estudio / Imagen diagnóstica</div>
                 <div className="text-slate-600 font-extrabold col-span-2">Resultado / Hallazgo</div>
                 <div className="text-slate-600 font-extrabold">Fecha de Toma</div>
                 <div></div>
               </div>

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
