import { Router } from 'express';
import { z } from 'zod';
import axios from 'axios';

import { prisma } from '../../infra/prisma';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { isAgendaSegment } from '../../utils/segment';
import {
  FINANCIAL_ANALYST_AGENT_PROMPT,
  FINANCIAL_COACH_AGENT_PROMPT,
  FINANCIAL_TRANSACTION_INTERPRETER_PROMPT,
} from './financeAgents.prompts';

const router = Router();

router.use(authenticateToken);

function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return String(companyId);
}

async function ensureFinanceCompany(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, segment: true, active: true },
  });
  if (!company || !company.active) {
    const err = new Error('Empresa inválida.');
    (err as any).statusCode = 403;
    throw err;
  }

  // VIA Finance (segmento financeiro) também usa estas rotas.
  if (!isAgendaSegment(company.segment)) {
    const err = new Error('Segmento inválido.');
    (err as any).statusCode = 403;
    throw err;
  }
}

function canWrite(role: string) {
  return [
    'admin',
    'company_admin',
    'company_operator',
    'clinic_admin',
    'super_admin',
    'superadmin',
    'master_admin',
    'franchise_admin',
    'company_manager',
  ].includes(String(role || ''));
}

type OpenAIChatResponse = {
  choices?: Array<{ message?: { content?: string } }>;
};

async function generateReplyWithOpenAI(params: { system: string; message: string }) {
  const apiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    const err = new Error('OPENAI_API_KEY não configurada no backend.');
    (err as any).statusCode = 501;
    throw err;
  }

  const model = String(process.env.OPENAI_MODEL || 'gpt-4o-mini').trim() || 'gpt-4o-mini';
  const url = 'https://api.openai.com/v1/chat/completions';

  const response = await axios.post<OpenAIChatResponse>(
    url,
    {
      model,
      temperature: 0.2,
      max_tokens: 450,
      messages: [
        { role: 'system', content: params.system },
        { role: 'user', content: params.message },
      ],
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 25000,
    }
  );

  const content = response.data?.choices?.[0]?.message?.content;
  return String(content || '').trim();
}

function tryParseJsonObject(raw: string): any {
  const text = String(raw || '').trim();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    // tenta extrair um objeto JSON do meio do texto
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      const candidate = text.slice(start, end + 1);
      try {
        return JSON.parse(candidate);
      } catch {
        return null;
      }
    }
    return null;
  }
}

const transactionInterpreterResponseSchema = z
  .object({
    intent: z.enum(['REGISTER_TRANSACTION', 'UNKNOWN']),
    transaction: z
      .object({
        type: z.enum(['expense', 'income']),
        amount: z.number().finite().positive(),
        currency: z.string().trim().min(1).default('BRL'),
        category: z.enum([
          'FOOD',
          'TRANSPORT',
          'HOUSING',
          'UTILITIES',
          'HEALTH',
          'EDUCATION',
          'ENTERTAINMENT',
          'SHOPPING',
          'SUBSCRIPTIONS',
          'DEBT',
          'INVESTMENT',
          'SALARY',
          'BUSINESS',
          'OTHER',
        ]),
        description: z.string().trim().min(1),
        confidence: z.number().min(0).max(1),
      })
      .optional(),
    message: z.string().trim().min(1),
  })
  .strict();

// GET /api/agenda/finance/ai/prompts
router.get('/finance/ai/prompts', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureFinanceCompany(companyId);

    return res.json({
      success: true,
      prompts: {
        interpreter: FINANCIAL_TRANSACTION_INTERPRETER_PROMPT,
        analyst: FINANCIAL_ANALYST_AGENT_PROMPT,
        coach: FINANCIAL_COACH_AGENT_PROMPT,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/agenda/finance/ai/interpreter/test
router.post('/finance/ai/interpreter/test', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureFinanceCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = z
      .object({
        message: z.string().trim().min(1).max(500),
      })
      .parse(req.body ?? {});

    const reply = await generateReplyWithOpenAI({
      system: FINANCIAL_TRANSACTION_INTERPRETER_PROMPT,
      message: payload.message,
    });

    const parsed = tryParseJsonObject(reply);
    if (!parsed) return res.status(502).json({ success: false, message: 'IA não retornou JSON válido.', reply });

    const validated = transactionInterpreterResponseSchema.safeParse(parsed);
    if (!validated.success) {
      return res.status(502).json({
        success: false,
        message: 'JSON retornado não bate com o schema esperado.',
        issues: validated.error.issues,
        parsed,
        reply,
      });
    }

    return res.json({ success: true, data: validated.data });
  } catch (err) {
    next(err);
  }
});

export default router;
