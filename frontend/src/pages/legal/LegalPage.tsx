import { Link } from 'react-router-dom';
import { PRODUCT } from '@/config/product';
import { LEGAL } from '@/config/legal';

type Doc = { title: string; sections: { h: string; p: string[] }[] };

const P = PRODUCT.name;

const DOCS: Record<'privacidade' | 'termos' | 'reembolso', Doc> = {
  privacidade: {
    title: 'Política de Privacidade',
    sections: [
      {
        h: '1. Quem somos',
        p: [
          `${P} é uma plataforma de agendamento operada por ${LEGAL.razaoSocial}, CNPJ ${LEGAL.cnpj}, ${LEGAL.endereco}.`,
          'Para os dados dos clientes finais que agendam serviços em um estabelecimento, o estabelecimento é o controlador e nós atuamos como operadores. Para os dados dos usuários do painel (donos e equipe), somos controladores.',
        ],
      },
      {
        h: '2. Quais dados coletamos',
        p: [
          'Coletamos apenas o necessário para prestar o serviço: nome, telefone/WhatsApp, e-mail, data e horário dos agendamentos, serviços escolhidos e, no painel, dados de acesso (e-mail e senha criptografada).',
          'Dados de pagamento por cartão são tratados diretamente pelo provedor de pagamento; não armazenamos número completo do cartão nem CVV.',
        ],
      },
      {
        h: '3. Para que usamos',
        p: [
          'Executar e confirmar agendamentos, enviar lembretes e avisos por WhatsApp ou e-mail, cobrar quando aplicável, garantir a segurança da conta e cumprir obrigações legais.',
          'Comunicações de marketing só são enviadas com consentimento, que pode ser retirado a qualquer momento.',
        ],
      },
      {
        h: '4. Base legal (LGPD, Lei 13.709/2018)',
        p: ['Execução de contrato, cumprimento de obrigação legal, legítimo interesse (segurança e prevenção a fraudes) e consentimento, quando for o caso.'],
      },
      {
        h: '5. Compartilhamento',
        p: [
          'Compartilhamos dados somente com o estabelecimento escolhido e com fornecedores necessários à operação (hospedagem, envio de mensagens, meios de pagamento). Não vendemos dados pessoais.',
        ],
      },
      {
        h: '6. Cookies e armazenamento local',
        p: [
          'Usamos apenas armazenamento essencial (sessão de login e preferências). Não utilizamos cookies de publicidade ou rastreamento de terceiros. Se isso mudar, pediremos seu consentimento antes.',
        ],
      },
      {
        h: '7. Seus direitos',
        p: [
          'Você pode solicitar confirmação de tratamento, acesso, correção, anonimização, portabilidade, eliminação dos dados e revogação de consentimento.',
          `Envie sua solicitação para ${LEGAL.emailDpo}. Respondemos em até 15 dias.`,
        ],
      },
      {
        h: '8. Retenção e segurança',
        p: ['Mantemos os dados enquanto a conta estiver ativa ou pelo prazo exigido em lei. Usamos conexão criptografada (HTTPS), controle de acesso e senhas com hash.'],
      },
      { h: '9. Alterações', p: [`Podemos atualizar esta política. A data da última versão está no topo da página.`] },
    ],
  },
  termos: {
    title: 'Termos de Serviço',
    sections: [
      { h: '1. Aceite', p: [`Ao criar uma conta ou usar o ${P}, você concorda com estes termos e com a Política de Privacidade.`] },
      {
        h: '2. O serviço',
        p: [`O ${P} oferece agenda online, cadastro de clientes, lembretes e site de reservas para estabelecimentos. Recursos variam conforme o plano contratado.`],
      },
      {
        h: '3. Conta e responsabilidades',
        p: [
          'Você é responsável pela veracidade dos dados informados, pela guarda da sua senha e pelo uso feito com a sua conta.',
          'O estabelecimento é responsável pelo conteúdo que publica, pelos preços, pela prestação dos serviços aos seus clientes e por ter base legal para tratar os dados dos clientes cadastrados.',
        ],
      },
      { h: '4. Uso proibido', p: ['É proibido usar a plataforma para fins ilícitos, enviar spam, tentar acessar dados de terceiros ou comprometer a segurança do sistema.'] },
      { h: '5. Planos e pagamento', p: ['Valores, ciclos e formas de pagamento são informados na contratação. Regras de cancelamento e reembolso estão na Política de Reembolso.'] },
      { h: '6. Disponibilidade', p: ['Trabalhamos para manter o serviço disponível, mas não garantimos funcionamento ininterrupto. Manutenções podem ocorrer.'] },
      { h: '7. Limitação de responsabilidade', p: ['Não nos responsabilizamos por danos indiretos, lucros cessantes ou por falhas de serviços de terceiros (operadoras, WhatsApp, meios de pagamento).'] },
      { h: '8. Propriedade intelectual', p: [`A marca, o software e o design do ${P} pertencem à operadora. Imagens e textos enviados pelo estabelecimento permanecem de sua titularidade, e ele declara ter direito de usá-los.`] },
      { h: '9. Foro', p: [`Fica eleito o foro de ${LEGAL.foro} para dirimir conflitos, ressalvado o foro do consumidor.`] },
    ],
  },
  reembolso: {
    title: 'Política de Reembolso e Cancelamento',
    sections: [
      {
        h: '1. Assinatura do sistema',
        p: [
          'Você pode cancelar a assinatura a qualquer momento pelo painel ou por contato direto. O acesso segue até o fim do período já pago.',
          'Em compras online, vale o direito de arrependimento de 7 dias corridos (art. 49 do Código de Defesa do Consumidor), com reembolso integral do valor pago.',
        ],
      },
      {
        h: '2. Após o prazo de arrependimento',
        p: ['Não há reembolso proporcional de períodos já utilizados, salvo falha comprovada do serviço atribuível à plataforma.'],
      },
      {
        h: '3. Serviços agendados com o estabelecimento',
        p: ['Cancelamentos, remarcações e devoluções de valores pagos por serviços ou pacotes seguem a política do próprio estabelecimento, que é o responsável pela venda.'],
      },
      { h: '4. Como solicitar', p: [`Envie o pedido para ${LEGAL.emailDpo} informando o e-mail da conta. Os reembolsos são feitos pelo mesmo meio de pagamento em até 10 dias úteis após a aprovação.`] },
    ],
  },
};

export function LegalPage({ doc }: { doc: keyof typeof DOCS }) {
  const d = DOCS[doc];
  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Link to="/" className="text-sm text-slate-500 underline hover:text-slate-900">
          ← Voltar
        </Link>
        <h1 className="mt-4 text-2xl font-bold sm:text-3xl">{d.title}</h1>
        <p className="mt-1 text-sm text-slate-500">Última atualização: {LEGAL.atualizadoEm}</p>
        {d.sections.map((s) => (
          <section key={s.h} className="mt-8">
            <h2 className="text-lg font-semibold">{s.h}</h2>
            {s.p.map((t) => (
              <p key={t} className="mt-2 leading-relaxed text-slate-700">
                {t}
              </p>
            ))}
          </section>
        ))}
        <nav aria-label="Documentos legais" className="mt-12 flex flex-wrap gap-4 border-t border-slate-200 pt-6 text-sm">
          {(['privacidade', 'termos', 'reembolso'] as const).map((k) => (
            <Link key={k} to={LEGAL.paths[k]} className="underline hover:text-slate-900">
              {DOCS[k].title}
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
}
