import nodemailer from 'nodemailer';
import { getDbPool } from '../database';
import { appLogger } from '../infra/logger';

interface EmailConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: {
    user: string;
    pass: string;
  };
}

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  fromName?: string;
  companyId?: string;
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType: string;
    cid?: string;
  }>;
}

class EmailService {
  private transportersByKey = new Map<string, nodemailer.Transporter>();
  private configCacheByKey = new Map<string, any>();

  private readonly GLOBAL_KEY = 'global';

  private normalizeConfig(raw: any): any | null {
    if (!raw) return null;
    let config = raw;
    if (typeof raw === 'string') {
      try {
        config = JSON.parse(raw);
      } catch {
        return null;
      }
    }

    if (!config.host || !config.port || !config.user || !config.pass) {
      return null;
    }

    const port = parseInt(String(config.port), 10);
    if (!Number.isFinite(port) || port <= 0) return null;

    return {
      host: config.host,
      port,
      // secure: true apenas para porta 465 (SSL), porta 587 usa TLS via STARTTLS
      secure: port === 465,
      // Força IPv4. Neste servidor, conexões IPv6 para smtp.gmail.com estão dando timeout
      // (dns.lookup retorna IPv6 primeiro), o que causa ETIMEDOUT no Nodemailer.
      family: 4,
      // Timeouts mais explícitos para evitar travamentos longos.
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 20_000,
      auth: {
        user: config.user,
        pass: config.pass,
      },
      // Habilita TLS para porta 587
      ...(port === 587 && {
        requireTLS: true,
        tls: {
          rejectUnauthorized: false,
        },
      }),
      fromName: config.fromName || 'Studio Time',
    };
  }

  private async loadGlobalConfig(): Promise<any | null> {
    const pool = getDbPool();
    const result = await pool.query<{ value: any }>("SELECT value FROM global_config WHERE key = 'smtp_settings'");

    if (result.rows.length === 0 || !result.rows[0].value) {
      appLogger.warn('[EMAIL] Configuração SMTP global não encontrada no banco.');
      return null;
    }

    const normalized = this.normalizeConfig(result.rows[0].value);
    if (!normalized) {
      appLogger.warn('[EMAIL] Configuração SMTP global inválida/incompleta.');
    }
    return normalized;
  }

  private async loadCompanyConfig(companyId: string): Promise<any | null> {
    const pool = getDbPool();
    const result = await pool.query<{ config_value: any }>(
      "SELECT config_value FROM company_settings WHERE company_id = $1 AND setting_key = 'smtp_settings' LIMIT 1",
      [companyId]
    );

    if (result.rows.length === 0 || !result.rows[0].config_value) {
      return null;
    }

    const normalized = this.normalizeConfig(result.rows[0].config_value);
    if (!normalized) {
      appLogger.warn('[EMAIL] Configuração SMTP da empresa inválida/incompleta. Usando fallback global.', { companyId });
    }
    return normalized;
  }

  private async getConfigForKey(key: string, companyId?: string): Promise<any | null> {
    if (this.configCacheByKey.has(key)) {
      return this.configCacheByKey.get(key);
    }

    try {
      const cfg = key === this.GLOBAL_KEY ? await this.loadGlobalConfig() : await this.loadCompanyConfig(companyId || key);
      this.configCacheByKey.set(key, cfg);
      return cfg;
    } catch (error) {
      appLogger.error('[EMAIL] Erro ao buscar configuração SMTP:', error);
      this.configCacheByKey.set(key, null);
      return null;
    }
  }

  private async getTransporterForKey(key: string, companyId?: string) {
    const config = await this.getConfigForKey(key, companyId);
    if (!config) return null;

    if (!this.transportersByKey.has(key)) {
      this.transportersByKey.set(key, nodemailer.createTransport(config));
    }
    return this.transportersByKey.get(key) || null;
  }

  private async sendWithKey(key: string, params: SendEmailParams, companyId?: string): Promise<boolean> {
    const transporter = await this.getTransporterForKey(key, companyId);
    if (!transporter) {
      appLogger.log('[EMAIL] Simulando envio (SMTP não configurado):', params.to);
      return false;
    }

    const cfg = await this.getConfigForKey(key, companyId);

    const info = await transporter.sendMail({
      from: `"${params.fromName || cfg?.fromName || 'Studio Time'}" <${cfg?.auth?.user}>`,
      to: params.to,
      subject: params.subject,
      html: params.html,
      attachments: params.attachments,
    });

    appLogger.log('[EMAIL] Enviado com sucesso:', info.messageId, { key });
    return true;
  }

  clearConfigCache() {
    this.configCacheByKey.clear();
    this.transportersByKey.clear();
  }

  clearCompanyConfigCache(companyId: string) {
    const key = String(companyId || '').trim();
    if (!key) return;
    this.configCacheByKey.delete(key);
    this.transportersByKey.delete(key);
  }

  async sendEmail(params: SendEmailParams): Promise<boolean> {
    const companyId = String(params.companyId || '').trim();
    try {
      // Prioridade: SMTP da empresa. Se não existir, cai direto no global.
      if (companyId) {
        const companyCfg = await this.getConfigForKey(companyId, companyId);
        if (companyCfg) {
          try {
            return await this.sendWithKey(companyId, params, companyId);
          } catch (err) {
            // Se o SMTP da empresa cair, tenta fallback global.
            appLogger.warn('[EMAIL] Falha ao enviar via SMTP da empresa. Tentando fallback global.', {
              companyId,
              to: params.to,
              error: (err as any)?.message || err,
            });
            // limpa cache da empresa para forçar re-fetch futuramente
            this.clearCompanyConfigCache(companyId);
          }
        }
      }

      return await this.sendWithKey(this.GLOBAL_KEY, params);
    } catch (error) {
      appLogger.error('[EMAIL] Erro ao enviar:', error);
      return false;
    }
  }

  async sendTicketEmail(params: {
    to: string;
    participantName: string;
    eventTitle: string;
    eventDate: string;
    eventTime: string;
    eventLocation?: string;
    ticketCode: string;
    qrCodeBuffer: Buffer;
    companyName?: string;
    companyId?: string;
  }): Promise<boolean> {
    const senderName = params.companyName || 'Studio Time';
    
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #4F46E5; color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
          .ticket { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border: 2px dashed #4F46E5; }
          .qr-code { text-align: center; margin: 20px 0; }
          .code { font-size: 24px; font-weight: bold; color: #4F46E5; text-align: center; letter-spacing: 2px; }
          .info { margin: 10px 0; }
          .label { font-weight: bold; color: #666; }
          .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎟️ Seu Ingresso</h1>
            <p>${params.eventTitle}</p>
          </div>
          <div class="content">
            <p>Olá <strong>${params.participantName}</strong>,</p>
            <p>Sua inscrição foi confirmada com sucesso! Segue abaixo o seu ingresso:</p>
            
            <div class="ticket">
              <div class="qr-code">
                <img src="cid:qrcode" alt="QR Code" style="max-width: 200px;">
              </div>
              <div class="code">${params.ticketCode}</div>
              
              <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #ddd;">
                <div class="info">
                  <span class="label">📅 Data:</span> ${params.eventDate}
                </div>
                <div class="info">
                  <span class="label">🕐 Horário:</span> ${params.eventTime}
                </div>
                ${params.eventLocation ? `
                <div class="info">
                  <span class="label">📍 Local:</span> ${params.eventLocation}
                </div>
                ` : ''}
              </div>
            </div>

            <p><strong>Instruções importantes:</strong></p>
            <ul>
              <li>Apresente este QR Code ou o código numérico na entrada</li>
              <li>Você pode imprimir este email ou mostrar na tela do celular</li>
              <li>Chegue com 15 minutos de antecedência</li>
              <li>Cada ingresso é válido para uma única entrada</li>
            </ul>

            <div class="footer">
              <p>Enviado por ${senderName}</p>
              <p>Este é um email automático. Por favor, não responda.</p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: params.to,
      subject: `🎟️ Seu ingresso - ${params.eventTitle}`,
      html,
      fromName: senderName,
      companyId: params.companyId,
      attachments: [
        {
          filename: 'qrcode.png',
          content: params.qrCodeBuffer,
          contentType: 'image/png',
          cid: 'qrcode',
        },
      ],
    });
  }
}

export default new EmailService();
