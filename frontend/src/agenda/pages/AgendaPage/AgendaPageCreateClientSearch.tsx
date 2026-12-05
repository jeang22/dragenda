import React from 'react';

export function AgendaPageCreateClientSearch({ createMode, createClientSearch, setCreateClientSearch, createExistingClientKey, setCreateExistingClientKey, normalizePhoneDigits, createClients, setCreateCustomerEmail, clientOptions, createNewClient, setCreateNewClient }: { createMode: "existing" | "new"; createClientSearch: string; setCreateClientSearch: React.Dispatch<React.SetStateAction<string>>; createExistingClientKey: string; setCreateExistingClientKey: React.Dispatch<React.SetStateAction<string>>; normalizePhoneDigits: (raw: string) => string; createClients: import("@/agenda/services/agendaClients.service").AgendaClient[]; setCreateCustomerEmail: React.Dispatch<React.SetStateAction<string>>; clientOptions: { phone: string; label: string; name: string; }[]; createNewClient: { name: string; phone: string; }; setCreateNewClient: React.Dispatch<React.SetStateAction<{ name: string; phone: string; }>> }) {
  return (
<>{createMode === 'existing' ? (
              <div className="col-span-2 md:col-span-12 space-y-2">
                <label className="ui-label !mb-0" htmlFor="create-client-search">Cliente</label>
                <input
                  id="create-client-search"
                  value={createClientSearch}
                  onChange={(e) => setCreateClientSearch(e.target.value)}
                  className="ui-field"
                  placeholder="Buscar por nome ou telefone"
                  type="search"
                />
                <select
                  aria-label="Selecionar cliente"
                  value={createExistingClientKey}
                  onChange={(e) => {
                    const value = e.target.value;
                    setCreateExistingClientKey(value);

                    const [kPhone] = String(value || '').split('||');
                    const phone = normalizePhoneDigits(kPhone || '');
                    const baseClient = createClients.find((c) => normalizePhoneDigits(c.phone) === phone) || null;
                    const email = String((baseClient as any)?.email || '').trim();
                    setCreateCustomerEmail((prev) => (String(prev || '').trim() ? prev : email));
                  }}
                  className="ui-field"
                >
                  <option value="">{clientOptions.length ? `Selecione (${clientOptions.length})` : 'Nenhum cliente encontrado'}</option>
                  {clientOptions.map((o) => (
                    <option key={`${o.phone}||${o.name || ''}`} value={`${o.phone}||${encodeURIComponent(String(o.name || ''))}`}>{o.label}</option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div className="col-span-2 md:col-span-7">
                  <label className="ui-label" htmlFor="create-new-name">Nome</label>
                  <input id="create-new-name" value={createNewClient.name} onChange={(e) => setCreateNewClient((p) => ({ ...p, name: e.target.value }))} className="ui-field" autoComplete="name" />
                </div>
                <div className="col-span-2 md:col-span-5">
                  <label className="ui-label" htmlFor="create-new-phone">Telefone</label>
                  <input id="create-new-phone" value={createNewClient.phone} onChange={(e) => setCreateNewClient((p) => ({ ...p, phone: e.target.value }))} className="ui-field tabular" placeholder="DDD + número" inputMode="tel" autoComplete="tel" />
                </div>
              </>
            )}</>
  );
}
