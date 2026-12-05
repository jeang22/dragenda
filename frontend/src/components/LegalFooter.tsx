import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { companyInfoAPI } from '@/agenda/api/companyApi';
import { LEGAL } from '@/config/legal';

type Info = { nome?: string; cnpj?: string; endereco?: string; cidade?: string; estado?: string; telefone?: string; email?: string };

/** Rodapé do site público: dados do estabelecimento + links legais. */
export function LegalFooter({ companyId }: { companyId?: string }) {
  const [info, setInfo] = useState<Info | null>(null);

  useEffect(() => {
    if (!companyId) return;
    let alive = true;
    companyInfoAPI
      .getPublic(companyId)
      .then((d: Info) => alive && setInfo(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [companyId]);

  const local = [info?.endereco, [info?.cidade, info?.estado].filter(Boolean).join('/')].filter(Boolean).join(' · ');

  return (
    <footer className="border-t border-slate-200 bg-white px-6 py-8 pb-28 text-center text-xs text-slate-500 lg:pb-8">
      {info?.nome ? <p className="font-semibold text-slate-700">{info.nome}</p> : null}
      {info?.cnpj ? <p>CNPJ {info.cnpj}</p> : null}
      {local ? <p>{local}</p> : null}
      {info?.telefone || info?.email ? <p>{[info?.telefone, info?.email].filter(Boolean).join(' · ')}</p> : null}
      <nav aria-label="Documentos legais" className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1">
        <Link to={LEGAL.paths.privacidade} className="underline hover:text-slate-800">Política de Privacidade</Link>
        <Link to={LEGAL.paths.termos} className="underline hover:text-slate-800">Termos de Serviço</Link>
        <Link to={LEGAL.paths.reembolso} className="underline hover:text-slate-800">Reembolso</Link>
      </nav>
    </footer>
  );
}
