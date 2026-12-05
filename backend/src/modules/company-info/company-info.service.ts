import { prisma } from '../../infra/prisma';
import { UpsertCompanyInfoDTO } from './company-info.dto';

const PUBLIC_FIELDS = {
  // Branding usado por totens e site público
  nome: true,
  logo: true,
  titulo: true,
  descricao: true,
  cnpj: true,
  endereco: true,
  cidade: true,
  estado: true,
  telefone: true,
  email: true,
  site: true,
  redesSociais: true,
  fotos: true,
} as const;

export class CompanyInfoService {
  async getPublic(companyId: string) {
    const row = await prisma.companyInfo.findUnique({ where: { companyId }, select: PUBLIC_FIELDS });
    if (row) return row;

    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true } });
    if (!company) return null;

    // Empresa recém-criada: ainda não há registro, mas queremos exibir o nome.
    return {
      nome: company.name,
      logo: null,
      titulo: company.name,
      descricao: '',
      endereco: '',
      telefone: '',
      email: '',
      site: '',
      redesSociais: {},
      fotos: [],
    };
  }

  async get(companyId: string) {
    const row = await prisma.companyInfo.findUnique({ where: { companyId } });
    if (row) return row;

    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true } });
    if (!company) return null;

    // Painel: payload mínimo para preencher o campo "nome" com o nome real da empresa.
    return { nome: company.name, titulo: company.name, descricao: '' };
  }

  async upsert(companyId: string, data: UpsertCompanyInfoDTO) {
    const payload = {
      ...data,
      titulo: data.titulo ?? data.nome,
      descricao: data.descricao ?? '',
    };

    return prisma.companyInfo.upsert({
      where: { companyId },
      create: { ...payload, companyId, redesSociais: payload.redesSociais as any },
      update: { ...payload, redesSociais: payload.redesSociais as any },
    });
  }
}
