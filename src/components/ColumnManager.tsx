import React, { useState, useEffect } from "react";
import { Settings2, GripVertical, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";

export interface ColumnDef {
  id: string;
  label: string;
  sortKey?: string;
  disableSort?: boolean;
  visible?: boolean;
}

interface ColumnSettingsProps {
  defaultColumns: ColumnDef[];
  storageKey: string;
  onColumnsChange: (cols: ColumnDef[]) => void;
}

export function ColumnManager({ defaultColumns, storageKey, onColumnsChange }: ColumnSettingsProps) {
  const [columns, setColumns] = useState<ColumnDef[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Merge with defaults in case of new columns
        const merged = parsed.filter((c: any) => defaultColumns.find(d => d.id === c.id));
        
        // Find missing
        const missing = defaultColumns.filter(d => !merged.find((m: any) => m.id === d.id));
        
        const finalCols = [...merged, ...missing].map(c => ({
          ...defaultColumns.find(d => d.id === c.id),
          visible: c.visible !== false
        }));
        
        setColumns(finalCols);
        onColumnsChange(finalCols);
      } catch (e) {
        setColumns(defaultColumns.map(c => ({...c, visible: true})));
      }
    } else {
      const initial = defaultColumns.map(c => ({...c, visible: true}));
      setColumns(initial);
      onColumnsChange(initial);
    }
  }, [defaultColumns, storageKey]);

  const saveCols = (newCols: ColumnDef[]) => {
    setColumns(newCols);
    onColumnsChange(newCols);
    localStorage.setItem(storageKey, JSON.stringify(newCols.map(c => ({id: c.id, visible: c.visible}))));
  };

  const toggleVisible = (id: string) => {
    saveCols(columns.map(c => c.id === id ? { ...c, visible: !c.visible } : c));
  };

  // HTML5 Drag and Drop handlers
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);

  const onDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIdx(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIdx === null || draggedIdx === index) return;
    
    // Swap columns
    const newCols = [...columns];
    const draggedItem = newCols[draggedIdx];
    newCols.splice(draggedIdx, 1);
    newCols.splice(index, 0, draggedItem);
    
    setDraggedIdx(index);
    setColumns(newCols);
  };

  const onDragEnd = () => {
    if (draggedIdx !== null) {
      saveCols(columns);
      setDraggedIdx(null);
    }
  };

  if (!columns.length) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button variant="outline" size="sm" className="ml-auto flex items-center gap-2">
            <Settings2 className="h-4 w-4" />
            Columnas
          </Button>
        }
      />
      <PopoverContent align="end" className="w-[300px] p-2">
        <h4 className="font-semibold text-sm mb-2 px-2">Configurar Columnas</h4>
        <ScrollArea className="h-[400px]">
          <div className="space-y-1 pr-3">
            {columns.map((col, index) => (
              <div
                key={col.id}
                draggable
                onDragStart={(e) => onDragStart(e, index)}
                onDragOver={(e) => onDragOver(e, index)}
                onDragEnd={onDragEnd}
                className={`flex items-center gap-2 rounded-md border p-2 bg-background hover:bg-muted/50 cursor-grab active:cursor-grabbing transition-colors ${draggedIdx === index ? 'opacity-50' : ''}`}
              >
                <GripVertical className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm flex-1 truncate">{col.label}</span>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-6 w-6" 
                  onClick={() => toggleVisible(col.id)}
                >
                  {col.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
                </Button>
              </div>
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
