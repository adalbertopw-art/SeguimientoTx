import React from 'react';
import { Label } from "./ui/label";
import { Input } from "./ui/input";
import { useTranslation } from 'react-i18next';

export interface HLAData {
  a1: string; a2: string;
  b1: string; b2: string;
  c1: string; c2: string;
  dr1: string; dr2: string;
  dq1: string; dq2: string;
}

interface HLAInputProps {
  value: HLAData;
  onChange: (value: HLAData) => void;
  disabled?: boolean;
}

export const HLAInput: React.FC<HLAInputProps> = ({ value, onChange, disabled }) => {
  const { t } = useTranslation();

  const handleChange = (field: keyof HLAData, val: string) => {
    onChange({ ...value, [field]: val });
  };

  const rows = [
    { label: 'A', fields: ['a1', 'a2'] as const },
    { label: 'B', fields: ['b1', 'b2'] as const },
    { label: 'C', fields: ['c1', 'c2'] as const },
    { label: 'DR', fields: ['dr1', 'dr2'] as const },
    { label: 'DQ', fields: ['dq1', 'dq2'] as const },
  ];

  return (
    <div className="space-y-4 border rounded-lg p-4 bg-slate-50/50">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">Histocompatibilidad (HLA)</h4>
      </div>
      <div className="grid grid-cols-5 gap-4">
        {rows.map((row) => (
          <div key={row.label} className="space-y-2">
            <Label className="text-center block font-bold text-primary">{row.label}</Label>
            <div className="flex flex-col gap-2">
              {row.fields.map((f) => (
                <Input
                  key={f}
                  placeholder="--"
                  className="bg-white text-center font-mono"
                  value={value[f] || ""}
                  onChange={(e) => handleChange(f, e.target.value)}
                  disabled={disabled}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
