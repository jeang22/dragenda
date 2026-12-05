import React from 'react';
import { Dialog } from '@/shared/ui/Dialog';
import { T } from '@/agenda/profile/terms';

export function AgendaPageBloqueioDeHorario({ blockFormOpen, setBlockFormOpen, blockSaving, saveBlock, blockDate, setBlockDate, blockStart, setBlockStart, blockEnd, setBlockEnd, blockProfessional, setBlockProfessional, professionals, blockReason, setBlockReason }: { blockFormOpen: boolean; setBlockFormOpen: React.Dispatch<React.SetStateAction<boolean>>; blockSaving: boolean; saveBlock: () => Promise<void>; blockDate: string; setBlockDate: React.Dispatch<React.SetStateAction<string>>; blockStart: string; setBlockStart: React.Dispatch<React.SetStateAction<string>>; blockEnd: string; setBlockEnd: React.Dispatch<React.SetStateAction<string>>; blockProfessional: string; setBlockProfessional: React.Dispatch<React.SetStateAction<string>>; professionals: import("@/agenda/services/agendaProfessionals.service").AgendaProfessional[]; blockReason: string; setBlockReason: React.Dispatch<React.SetStateAction<string>> }) {
  return (
<Dialog
          open={blockFormOpen}
          onClose={() => setBlockFormOpen(false)}
          busy={blockSaving}
          size="md"
          title="Bloquear horário"
          description="O período fica indisponível para agendamentos, inclusive no site."
          footer={
            <>
              <button type="button" onClick={() => setBlockFormOpen(false)} disabled={blockSaving} className="ui-btn ui-btn-secondary">Cancelar</button>
              <button type="button" disabled={blockSaving} onClick={() => void saveBlock()} className="ui-btn ui-btn-primary">
                {blockSaving ? 'Salvando…' : 'Bloquear'}
              </button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            <div className="col-span-2">
              <label className="ui-label" htmlFor="block-date">Data</label>
              <input id="block-date" type="date" value={blockDate} onChange={(e) => setBlockDate(e.target.value)} className="ui-field" />
            </div>
            <div>
              <label className="ui-label" htmlFor="block-start">Início</label>
              <input id="block-start" type="time" value={blockStart} onChange={(e) => setBlockStart(e.target.value)} className="ui-field tabular" />
            </div>
            <div>
              <label className="ui-label" htmlFor="block-end">Fim</label>
              <input id="block-end" type="time" value={blockEnd} onChange={(e) => setBlockEnd(e.target.value)} className="ui-field tabular" />
            </div>
            <div className="col-span-2">
              <label className="ui-label" htmlFor="block-pro">{T.professional}</label>
              <select id="block-pro" value={blockProfessional} onChange={(e) => setBlockProfessional(e.target.value)} className="ui-field">
                <option value="">Toda a equipe</option>
                {professionals.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="ui-label" htmlFor="block-reason">Motivo <span className="font-normal text-slate-500">(opcional)</span></label>
              <input id="block-reason" value={blockReason} onChange={(e) => setBlockReason(e.target.value)} className="ui-field" placeholder="Almoço, reunião, feriado…" />
            </div>
          </div>
        </Dialog>
  );
}
