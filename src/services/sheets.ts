import { getAccessToken } from './auth';

export interface SpreadsheetData {
  range: string;
  majorDimension: string;
  values: string[][];
}

export const getSpreadsheetId = (): string => {
  return localStorage.getItem('CLINICAL_PORTAL_SPREADSHEET_ID') || '1IqdrWFbugOtMlFjdG4VVgJLHZwIEyxKR';
};

export const setSpreadsheetId = (id: string) => {
  localStorage.setItem('CLINICAL_PORTAL_SPREADSHEET_ID', id);
};

export async function fetchSpreadsheetData(spreadsheetId: string, range: string = 'A1:Z100'): Promise<SpreadsheetData> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('No authentication token available. Please sign in.');
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`;
  
  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });

  if (!response.ok) {
    let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    try {
      const errorBody = await response.json();
      console.error('Google Sheets API error details:', errorBody);
      if (errorBody.error && errorBody.error.message) {
        errorMessage = errorBody.error.message;
      }
    } catch (e) {
      // Could not parse error body
    }
    
    // Check if the file is a Microsoft Office file (e.g. .xlsx) which Google Sheets REST API does not support reading directly
    if (errorMessage.toLowerCase().includes('must not be an office file') || errorMessage.toLowerCase().includes('not supported for this document')) {
      throw new Error(`El archivo seleccionado es un documento de Office (.xlsx) o no está en formato de Google Sheets nativo.\n\nPara solucionarlo:\n1. Abre este archivo (.xlsx) en tu navegador usando Google Drive.\n2. En el menú superior, haz clic en 'Archivo' > 'Guardar como documento de Google Sábanas / Hojas de cálculo de Google'.\n3. Copia el nuevo ID de la barra de direcciones del nuevo documento generado y actualízalo en la Configuración.`);
    }
    
    throw new Error(`Failed to fetch spreadsheet data: ${errorMessage}`);
  }

  return response.json();
}

/**
 * Parses the raw spreadsheet values into a list of objects using the first row as headers.
 */
export function parseSheetToObjects(data: SpreadsheetData): any[] {
  if (!data.values || data.values.length < 2) return [];

  const headers = data.values[0];
  const rows = data.values.slice(1);

  return rows.map(row => {
    const obj: any = {};
    headers.forEach((header, index) => {
      obj[header] = row[index] || null;
    });
    return obj;
  });
}
