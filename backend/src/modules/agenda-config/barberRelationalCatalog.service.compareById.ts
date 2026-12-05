

export function addMismatch(
  out: any[],
  companyId: string,
  key: string,
  type: string,
  jsonValue: unknown,
  relationalValue: unknown,
  entityId?: string
) {
  out.push({
    companyId,
    key,
    type,
    entityId: entityId || null,
    jsonValue,
    relationalValue,
    mismatch: true,
  });
}
export function compareById(params: {
  out: any[];
  companyId: string;
  key: string;
  jsonRows: any[];
  relationalRows: any[];
  fields: Array<{ name: string; json: (row: any) => unknown; relational: (row: any) => unknown }>;
}) {
  const jsonEntries = params.jsonRows
    .map((row): [string, any] => [String(row?.id || '').trim(), row])
    .filter(([id]) => Boolean(id));
  const relationalEntries = params.relationalRows
    .map((row): [string, any] => [String(row?.id || '').trim(), row])
    .filter(([id]) => Boolean(id));
  const jsonById = new Map<string, any>(jsonEntries);
  const relationalById = new Map<string, any>(relationalEntries);
  const ids = new Set([...jsonById.keys(), ...relationalById.keys()]);
  for (const id of ids) {
    const json = jsonById.get(id);
    const relational = relationalById.get(id);
    if (!json || !relational) {
      addMismatch(params.out, params.companyId, params.key, json ? 'missing_relational' : 'missing_json', json ?? null, relational ?? null, id);
      continue;
    }
    for (const field of params.fields) {
      const jsonValue = field.json(json);
      const relationalValue = field.relational(relational);
      if (JSON.stringify(jsonValue) !== JSON.stringify(relationalValue)) {
        addMismatch(params.out, params.companyId, params.key, field.name, jsonValue, relationalValue, id);
      }
    }
  }
}
