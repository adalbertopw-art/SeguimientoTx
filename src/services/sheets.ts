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

/**
 * Exports lists of patient records to Google Sheets as a backup.
 */
export async function exportPatientsToSpreadsheet(spreadsheetId: string, patients: any[]): Promise<void> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('No authentication token available. Please sign in with Google first.');
  }

  // Headers matching standard clinical fields
  const headers = [
    'DOCUMENTO ID',
    'NOMBRES Y APELLIDOS',
    'HISTORIA CLINICA',
    'ESTADO TRASPLANTE',
    'GRUPO SANGUINEO RH',
    'TELEFONO Y CONTACTOS',
    'CORREO ELECTRONICO',
    'DIRECCION',
    'REGIMEN',
    'ENTIDAD ASEGURADORA (EPS)',
    'REGIONAL',
    'FECHA NACIMIENTO (DOB)',
    'EDAD',
    'PESO (KG)',
    'TALLA (CM)'
  ];

  const rows = patients.map(p => {
    const bloodTypeCombined = p.bloodType ? `${p.bloodType}${p.rh || ''}` : '---';
    const fullName = p.patientName || `${p.lastName || ''}, ${p.firstName || ''}`.trim() || '---';
    return [
      p.patientId || p.id || '---',
      fullName,
      p.mrn || '---',
      p.transplantStatus || '---',
      bloodTypeCombined,
      p.phone || (p.phones && p.phones.join(', ')) || '---',
      p.correo || '---',
      p.direccion || '---',
      p.regimen || '---',
      p.insurer || '---',
      p.regional || '---',
      p.dob || '---',
      p.age ? String(p.age) : '---',
      p.weight ? String(p.weight) : '---',
      p.height ? String(p.height) : '---'
    ];
  });

  const values = [headers, ...rows];

  // Try writing to specific tabs or fallback to default
  const rangesToTry = [
    "'Respaldo Pacientes'!A1:O3000",
    "Respaldo_Pacientes!A1:O3000",
    "Sheet1!A1:O3000",
    "Hoja1!A1:O3000",
    "A1:O3000" // Default range (first tab)
  ];

  let success = false;
  let lastErrorMsg = '';

  for (const range of rangesToTry) {
    try {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          range,
          majorDimension: 'ROWS',
          values
        })
      });

      if (response.ok) {
        success = true;
        break;
      } else {
        const errJson = await response.json().catch(() => ({}));
        lastErrorMsg = errJson?.error?.message || `HTTP ${response.status}`;
      }
    } catch (err: any) {
      lastErrorMsg = err.message || String(err);
    }
  }

  if (!success) {
    throw new Error(`Error al respaldar en Google Sheets: ${lastErrorMsg}`);
  }
}
