import React, { useState, useRef } from "react";
import Papa from "papaparse";
import { useTranslation } from "react-i18next";
import { Upload, Check, AlertCircle, FileSpreadsheet, ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface CSVImporterProps {
  onImport: (data: any[]) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CSVImporter({ onImport, open, onOpenChange }: CSVImporterProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvData, setCsvData] = useState<any[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [step, setStep] = useState<"upload" | "map">("upload");
  const [mapping, setMapping] = useState<Record<string, string>>({});

  const requiredFields = [
    { key: "retransplant", label: t("patients.retransplant") },
    { key: "patientName", label: t("patients.names") },
    { key: "patientId", label: t("patients.document") },
    { key: "regimen", label: t("patients.regimen") },
    { key: "insurer", label: t("evaluation.insurer") },
    { key: "phone", label: t("patients.phone") },
    { key: "covidVaccineDate", label: t("patients.covid_vaccine_date") },
    { key: "dob", label: t("patients.dob") },
    { key: "age", label: t("patients.age") },
    { key: "weight", label: t("patients.weight") },
    { key: "height", label: t("patients.height") },
    { key: "bloodType", label: t("patients.blood_type") },
    { key: "rh", label: "RH" },
    { key: "hlaA1", label: "HLA A1" },
    { key: "hlaA2", label: "HLA A2" },
    { key: "hlaB1", label: "HLA B1" },
    { key: "hlaB2", label: "HLA B2" },
    { key: "hlaC1", label: "HLA C1" },
    { key: "hlaC2", label: "HLA C2" },
    { key: "hlaDR1", label: "HLA DR1" },
    { key: "hlaDR2", label: "HLA DR2" },
    { key: "hlaDQ1", label: "HLA DQ1" },
    { key: "hlaDQ2", label: "HLA DQ2" },
    { key: "praDate", label: t("patients.pra_date") },
    { key: "praQuantitative", label: t("patients.pra_quantitative") },
    { key: "praSingle", label: t("patients.pra_single") },
    { key: "combinedTxType", label: t("patients.combined_tx_type") },
    { key: "medicalBoardDate", label: t("patients.medical_board_date") },
    { key: "historySummary", label: t("patients.history_summary") },
    { key: "regional", label: t("patients.regional") },
    { key: "entryDate", label: t("patients.entry_date") },
    { key: "resident", label: t("patients.resident") },
    { key: "dialysis", label: t("patients.dialysis") },
    { key: "studyDate", label: t("patients.study_date") },
    { key: "dialysisStartDate", label: t("patients.dialysis_start_date") },
    { key: "lastConsultDate", label: t("patients.last_consult_date") },
    { key: "nextConsultDate", label: t("patients.next_consult_date") },
    { key: "surgeryConsult", label: t("patients.surgery_consult") },
    { key: "serumLeftDate", label: t("patients.serum_left_date") },
    { key: "revisionDate", label: t("patients.revision_date") },
    { key: "inactivationDate", label: t("patients.inactivation_date") },
    { key: "advanceDirectives", label: t("patients.advance_directives") },
    { key: "lastConsultObs", label: t("patients.last_consult_obs") },
  ];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.data && results.data.length > 0) {
          setCsvData(results.data);
          const cols = Object.keys(results.data[0]);
          setHeaders(cols);
          
          // Initial auto-mapping based on similarity
          const initialMapping: Record<string, string> = {};
          requiredFields.forEach(field => {
             const match = cols.find(h => 
                h.toLowerCase().includes(field.key.toLowerCase()) || 
                h.toLowerCase().includes(field.label.toLowerCase())
             );
             if (match) initialMapping[field.key] = match;
          });
          setMapping(initialMapping);
          setStep("map");
        }
      },
      error: (error) => {
        console.error("CSV Parse Error:", error);
        alert("Error parsing CSV: " + error.message);
      }
    });
  };

  const handleFinish = () => {
    const mappedData = csvData.map(row => {
      const entry: any = {};
      requiredFields.forEach(field => {
        const csvCol = mapping[field.key];
        entry[field.key] = csvCol ? row[csvCol] : "";
      });
      
      // Clinical structure adjustment
      return {
        id: `CSV-${Math.random().toString(36).substr(2, 9)}`,
        patientId: entry.patientId,
        patientName: entry.patientName,
        status: entry.entryDate ? "Activo" : "Evaluación",
        bloodType: entry.bloodType || "O+",
        cpra: parseInt(entry.praQuantitative || "0"),
        retransplant: entry.retransplant === "SÍ" || entry.retransplant === "YES",
        regimen: entry.regimen,
        phone: entry.phone,
        covidVaccineDate: entry.covidVaccineDate,
        dob: entry.dob,
        age: parseInt(entry.age || "0"),
        weight: entry.weight,
        height: entry.height,
        hla: {
          a1: entry.hlaA1,
          a2: entry.hlaA2,
          b1: entry.hlaB1,
          b2: entry.hlaB2,
          c1: entry.hlaC1,
          c2: entry.hlaC2,
          dr1: entry.hlaDR1,
          dr2: entry.hlaDR2,
          dq1: entry.hlaDQ1,
          dq2: entry.hlaDQ2
        },
        praDate: entry.praDate,
        praQuantitative: entry.praQuantitative,
        praSingle: entry.praSingle,
        combinedTxType: entry.combinedTxType,
        medicalBoardDate: entry.medicalBoardDate,
        historySummary: entry.historySummary,
        regional: entry.regional,
        entryDate: entry.entryDate,
        resident: entry.resident,
        dialysis: entry.dialysis,
        studyDate: entry.studyDate,
        dialysisStartDate: entry.dialysisStartDate,
        lastConsultDate: entry.lastConsultDate,
        nextConsultDate: entry.nextConsultDate,
        surgeryConsult: entry.surgeryConsult,
        serumLeftDate: entry.serumLeftDate,
        revisionDate: entry.revisionDate,
        inactivationDate: entry.inactivationDate,
        advanceDirectives: entry.advanceDirectives,
        lastConsultObs: entry.lastConsultObs,
        clearances: {
          cardio: "Cleared",
          infectious: "Cleared",
          psych: "Cleared"
        }
      };
    });

    onImport(mappedData);
    setStep("upload");
    setCsvData([]);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-green-600" />
            {t("evaluation.import_csv")}
          </DialogTitle>
          <DialogDescription>
            {t("evaluation.csv_instructions")}
          </DialogDescription>
        </DialogHeader>

        {step === "upload" ? (
          <div 
            className="border-2 border-dashed rounded-lg p-10 flex flex-col items-center justify-center gap-4 hover:bg-muted/50 cursor-pointer transition-colors"
            onClick={() => fileInputRef.current?.click()}
          >
            <div className="bg-primary/10 p-4 rounded-full">
              <Upload className="h-8 w-8 text-primary" />
            </div>
            <div className="text-center">
              <p className="font-medium text-lg">{t("evaluation.select_csv")}</p>
              <p className="text-sm text-muted-foreground">CSV (UTF-8) compatible files</p>
            </div>
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept=".csv" 
              onChange={handleFileUpload} 
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-md border max-h-[400px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-1/2">{t("evaluation.platform_field")}</TableHead>
                    <TableHead>{t("evaluation.csv_column")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requiredFields.map((field) => (
                    <TableRow key={field.key}>
                      <TableCell className="font-medium">
                        <Label>{field.label}</Label>
                      </TableCell>
                      <TableCell>
                        <Select 
                          value={mapping[field.key] || "none"} 
                          onValueChange={(val) => setMapping({...mapping, [field.key]: val})}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar columna..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">-- No mapear --</SelectItem>
                            {headers.map(h => (
                              <SelectItem key={h} value={h}>{h}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            
            <div className="bg-blue-50 border border-blue-100 p-3 rounded-md flex gap-3">
              <ArrowLeftRight className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-blue-900 uppercase tracking-wider">{t("evaluation.preview")}</p>
                <p className="text-xs text-blue-800 mt-1">
                  Ejemplo de mapeo: {csvData[0][mapping['patientName'] || headers[0]]} ({csvData[0][mapping['patientId'] || headers[1]]})
                </p>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => step === "map" ? setStep("upload") : onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          {step === "map" && (
            <Button onClick={handleFinish} className="gap-2">
              <Check className="h-4 w-4" />
              {t("waitlist.import_sheets")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
