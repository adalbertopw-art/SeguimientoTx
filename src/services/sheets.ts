import { getAccessToken } from './auth';

export interface SpreadsheetData {
  range: string;
  majorDimension: string;
  values: string[][];
}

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
