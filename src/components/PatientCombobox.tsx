import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Patient } from "@/types";

interface PatientComboboxProps {
  patients: Patient[];
  value: string;
  onChange: (value: string) => void;
}

export function PatientCombobox({ patients, value, onChange }: PatientComboboxProps) {
  const [open, setOpen] = React.useState(false);

  // We want searching to work on name or mrn (document)
  // Shadcn command filters by value by default, so we can set value of item to something matching.
  
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between"
          >
            {value
              ? (() => {
                  const p = patients.find((p) => p.id === value);
                  return p ? (p.patientName || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Desconocido') : "Buscar y seleccionar paciente...";
                })()
              : "Buscar y seleccionar paciente..."}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        }
      />
      <PopoverContent className="w-[400px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar por nombre o documento..." />
          <CommandList>
            <CommandEmpty>No se encontraron pacientes.</CommandEmpty>
            <CommandGroup>
              {patients.map((patient) => {
                const displayName = patient.patientName || `${patient.firstName || ''} ${patient.lastName || ''}`.trim() || 'Desconocido';
                const searchStr = `${displayName} ${patient.mrn || patient.patientId || ''}`.toLowerCase();
                return (
                <CommandItem
                  key={patient.id}
                  value={searchStr}
                  onSelect={(currentValue) => {
                    onChange(patient.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === patient.id ? "opacity-100" : "opacity-0"
                    )}
                  />
                  {displayName} ({patient.mrn || patient.patientId})
                </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
