export type DatasetType = 'rs_session' | 'village_shg' | 'order_demo' | 'custom';

export interface ParsedDatasetRow {
  rowIndex: number;
  stateName: string;
  districtName: string;
  blockName: string;
  villageName: string;
  shgName: string;
  shgCount: number;
  memberCount: number;
  raw: Record<string, string>;
}

export interface ParsedDatasetResult {
  datasetType: DatasetType;
  columns: string[];
  rows: ParsedDatasetRow[];
  totalShgs: number;
  totalMembers: number;
}

export function parseCsvMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const normalized = csvText.replace(/^\uFEFF/, '');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell !== '' || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function toInt(val: string | undefined): number {
  if (!val) return 0;
  const cleaned = val.replace(/,/g, '').trim();
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function findField(record: Record<string, string>, patterns: RegExp[]): string {
  for (const re of patterns) {
    for (const [key, value] of Object.entries(record)) {
      if (re.test(key.trim().toLowerCase()) && value.trim() !== '') {
        return value.trim();
      }
    }
  }
  return '';
}

function detectDatasetType(fileName: string, columns: string[]): DatasetType {
  const f = fileName.toLowerCase();
  const cols = columns.join(' ').toLowerCase();
  if (
    f.includes('rs_session') ||
    f.includes('253') ||
    cols.includes('day-nrlm') ||
    (cols.includes('state') && !cols.includes('village'))
  ) {
    return 'rs_session';
  }
  if (f.includes('village') || cols.includes('village') || cols.includes('gram panchayat')) {
    return 'village_shg';
  }
  if (f.includes('order') || f.includes('demo') || f.includes('worked')) {
    return 'order_demo';
  }
  return 'custom';
}

function normalizeJsonRecords(jsonData: unknown): Array<Record<string, string>> {
  if (!jsonData || typeof jsonData !== 'object') return [];

  // Special handling for sample_order_demo.json structure
  const maybeDemo = jsonData as {
    order?: { id?: string; product?: string; total_quantity?: number; status?: string };
    group?: {
      name?: string;
      language?: string;
      members?: Array<{
        id: string;
        name: string;
        assigned_qty: number;
        completed_qty: number;
        accepted_qty: number;
        rework_qty: number;
        earnings: number;
      }>;
    };
  };
  if (maybeDemo.group && Array.isArray(maybeDemo.group.members)) {
    const groupName = maybeDemo.group.name || 'Sample SHG';
    const orderId = maybeDemo.order?.id || 'ORD-2026-0012';
    const product = maybeDemo.order?.product || 'Cotton Bags';
    return maybeDemo.group.members.map((m) => ({
      'Order ID': orderId,
      Product: product,
      'SHG Name': groupName,
      'Member ID': m.id,
      'Member Name': m.name,
      'Assigned Qty': String(m.assigned_qty),
      'Completed Qty': String(m.completed_qty),
      'Accepted Qty': String(m.accepted_qty),
      'Rework Qty': String(m.rework_qty),
      'Earnings (INR)': String(m.earnings),
    }));
  }

  // Special handling for worked_example.json structure
  const maybeWorked = jsonData as {
    pricing?: {
      order_quantity?: number;
      material_per_piece?: number;
      labour_per_piece?: number;
      overhead_per_piece?: number;
      cost_per_piece?: number;
      unit_price?: number;
      total_price?: number;
      breakdown?: Record<string, number>;
    };
    allocation_example?: {
      total_pieces?: number;
      weights?: Record<string, number>;
      final_shares?: Record<string, number>;
    };
  };
  if (maybeWorked.pricing || maybeWorked.allocation_example) {
    const out: Array<Record<string, string>> = [];
    if (maybeWorked.pricing) {
      out.push({
        Scenario: 'Proposal Pricing Example',
        Quantity: String(maybeWorked.pricing.order_quantity ?? 500),
        'Cost/Piece (INR)': String(maybeWorked.pricing.cost_per_piece ?? 198),
        'Unit Price (INR)': String(maybeWorked.pricing.unit_price ?? 238),
        'Total Price (INR)': String(maybeWorked.pricing.total_price ?? 119000),
        'Material / Labour / Overhead': `${maybeWorked.pricing.breakdown?.material ?? 60000} / ${maybeWorked.pricing.breakdown?.labour ?? 30000} / ${maybeWorked.pricing.breakdown?.overhead ?? 9000}`,
        Notes: '20% target margin reconciled',
      });
    }
    if (maybeWorked.allocation_example?.final_shares) {
      for (const [memberKey, share] of Object.entries(maybeWorked.allocation_example.final_shares)) {
        out.push({
          Scenario: `Allocation Example (Member ${memberKey})`,
          Quantity: String(maybeWorked.allocation_example.total_pieces ?? 100),
          'Cost/Piece (INR)': '-',
          'Unit Price (INR)': '-',
          'Total Price (INR)': '-',
          'Material / Labour / Overhead': `Weight ${maybeWorked.allocation_example.weights?.[memberKey] ?? 1.0}`,
          Notes: `Final Share: ${share} pieces (largest-remainder rounding)`,
        });
      }
    }
    if (out.length > 0) return out;
  }

  const rawArray = Array.isArray(jsonData)
    ? jsonData
    : Array.isArray((jsonData as { rows?: unknown[] }).rows)
      ? (jsonData as { rows: unknown[] }).rows
      : Array.isArray((jsonData as { members?: unknown[] }).members)
        ? (jsonData as { members: unknown[] }).members
        : [jsonData];

  const normalizedObjects: Array<Record<string, string>> = [];
  for (const item of rawArray) {
    if (item && typeof item === 'object') {
      const obj: Record<string, string> = {};
      for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
        if (k === '_note') continue;
        obj[k.slice(0, 100)] = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? '');
      }
      if (Object.keys(obj).length > 0) {
        normalizedObjects.push(obj);
      }
    }
  }
  return normalizedObjects;
}

export function parseShgDataset(params: {
  sourceFileName: string;
  csvText?: string;
  jsonData?: unknown;
}): ParsedDatasetResult {
  const { sourceFileName, csvText, jsonData } = params;
  let records: Array<Record<string, string>> = [];
  let columns: string[] = [];

  if (typeof csvText === 'string' && csvText.trim().length > 0) {
    const matrix = parseCsvMatrix(csvText);
    if (matrix.length < 2) {
      throw new Error('CSV file must include a header row and at least one data row.');
    }
    columns = matrix[0].map((c, idx) => (c || `Column_${idx + 1}`).slice(0, 100)).slice(0, 40);
    records = matrix.slice(1).map((cells) => {
      const rec: Record<string, string> = {};
      columns.forEach((col, idx) => {
        rec[col] = cells[idx] ?? '';
      });
      return rec;
    });
  } else if (jsonData !== undefined && jsonData !== null) {
    records = normalizeJsonRecords(jsonData);
    const colSet = new Set<string>();
    for (const r of records) {
      for (const k of Object.keys(r)) colSet.add(k);
    }
    columns = Array.from(colSet).slice(0, 40);
  } else {
    throw new Error('Provide CSV text or JSON data to import.');
  }

  if (columns.length === 0 || records.length === 0) {
    throw new Error('No readable rows found in the uploaded dataset.');
  }

  const datasetType = detectDatasetType(sourceFileName, columns);
  let totalShgs = 0;
  let totalMembers = 0;

  const rows: ParsedDatasetRow[] = records.map((raw, idx) => {
    const stateName = findField(raw, [/state/, /ut/, /region/]);
    const districtName = findField(raw, [/district/, /zilla/]);
    const blockName = findField(raw, [/block/, /mandal/, /taluk/]);
    const villageName = findField(raw, [/village/, /gram/, /panchayat/]);
    const shgName = findField(raw, [/shg\s*name/, /group\s*name/, /name\s*of\s*shg/, /member\s*name/, /scenario/]);

    let shgCount = 0;
    let memberCount = 0;

    if (datasetType === 'rs_session') {
      const nrlm2019 = findField(raw, [/2019-20.*day-nrlm/, /day-nrlm/]);
      const nulm2019 = findField(raw, [/2019-20.*day-nulm/, /day-nulm/]);
      shgCount = toInt(nrlm2019) + toInt(nulm2019);

      const isAggregateSummaryRow =
        /sub\s*total|all\s*india\s*total|grand\s*total/i.test(stateName) ||
        /sub\s*total|all\s*india\s*total|grand\s*total/i.test(raw['Sl. No.'] || '');
      if (!isAggregateSummaryRow) {
        totalShgs += shgCount;
      }
    } else if (raw['Scenario']) {
      // Worked pricing / allocation benchmark rows (not physical SHG entities)
      shgCount = 0;
      memberCount = 0;
    } else {
      const shgCountVal = findField(raw, [
        /shg.*count/,
        /no\.?\s*of\s*shg/,
        /total\s*shg/,
        /number\s*of\s*shg/,
        /^shgs?$/,
      ]);
      const memberCountVal = findField(raw, [
        /member.*count/,
        /no\.?\s*of\s*member/,
        /total\s*member/,
        /number\s*of\s*member/,
        /women.*enrolled/,
        /participants/,
        /^members?$/,
      ]);

      shgCount = shgCountVal ? toInt(shgCountVal) : shgName ? 1 : 0;
      memberCount = memberCountVal ? toInt(memberCountVal) : raw['Member ID'] ? 1 : 0;

      if (datasetType === 'order_demo' && raw['Member ID']) {
        totalShgs = 1; // 1 SHG group across member rows
      } else {
        totalShgs += shgCount;
      }
      totalMembers += memberCount;
    }

    return {
      rowIndex: idx,
      stateName: stateName.slice(0, 120),
      districtName: districtName.slice(0, 120),
      blockName: blockName.slice(0, 120),
      villageName: villageName.slice(0, 160),
      shgName: shgName.slice(0, 180),
      shgCount,
      memberCount,
      raw,
    };
  });

  return {
    datasetType,
    columns,
    rows,
    totalShgs,
    totalMembers,
  };
}
