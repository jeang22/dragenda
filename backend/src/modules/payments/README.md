# Módulo de Pagamentos - ViaUniversal

Sistema modular de pagamentos em TypeScript com suporte a 12 gateways e arquitetura multi-segmento.

## 🚀 Quick Start

### Criar Pagamento PIX

```typescript
POST /api/payments
Content-Type: application/json

{
  "companyId": "company-uuid",
  "segment": "church",
  "type": "pix",
  "amount": 50.00,
  "transactionId": "DONATION-001",
  "description": "Doação",
  "customer": {
    "name": "João Silva",
    "email": "joao@example.com",
    "document": "12345678900"
  },
  "items": [
    {
      "title": "Doação",
      "quantity": 1,
      "unit_price": 50.00
    }
  ]
}
```

### Resposta

```json
{
  "success": true,
  "data": {
    "provider": "mercado_pago_split",
    "paymentId": "123456789",
    "status": "pending",
    "qrCode": "00020126...",
    "qrCodeBase64": "data:image/png;base64,...",
    "pixCopyPaste": "00020126...",
    "pixExpiresAt": "2024-01-15T12:30:00Z"
  }
}
```

## 📦 Gateways Suportados

| Gateway | PIX | Cartão | Split | Status |
|---------|-----|--------|-------|--------|
| Mercado Pago Split | ✅ | ✅ | ✅ | Prod |
| Mercado Pago | ✅ | ✅ | ❌ | Prod |
| Stone | ✅ | ✅ | ❌ | Prod |
| Cielo | ✅ | ✅ | ❌ | Prod |
| Rede | ❌ | ✅ | ❌ | Prod |
| GetNet | ✅ | ✅ | ❌ | Prod |
| SumUp | ❌ | ✅ | ❌ | Prod |
| Ton | ✅ | ✅ | ❌ | Prod |
| PagSeguro | ✅ | ✅ | ❌ | Prod |
| InfinityPay | ✅ | ✅ | ❌ | Prod |
| Stripe | ✅ | ✅ | ❌ | Prod |
| Manual PIX | ✅ | ❌ | ❌ | Prod |

## 🏗️ Arquitetura

```
payments/
├── payments.service.ts      # Lógica de negócio
├── payments.controller.ts   # Endpoints REST
├── payments.routes.ts       # Rotas Express
└── providers/               # Implementações de gateways
    ├── index.ts
    ├── mercadoPagoSplit.provider.ts
    ├── mercadoPago.provider.ts
    └── ... (10 mais)
```

## 🔧 Configuração

### 1. Configurar Gateway na Empresa

```typescript
// Atualizar Company.config_json
{
  "payment_gateways": {
    "mercado_pago_split": {
      "enabled": true,
      "priority": 1,
      "credentials": {
        "access_token": "APP_USR-xxx",
        "refresh_token": "xxx",
        "application_fee_percent": 0.05
      }
    },
    "stone": {
      "enabled": true,
      "priority": 2,
      "credentials": {
        "api_key": "sk_xxx",
        "affiliation_key": "xxx"
      }
    }
  }
}
```

### 2. Instalar Dependências

```bash
npm install axios stripe qrcode uuid
npm install -D @types/qrcode @types/uuid
```

### 3. Adicionar Routes no App

```typescript
// src/index.ts
import paymentRoutes from './modules/payments/payments.routes';

app.use('/api/payments', paymentRoutes);
```

## 📡 Endpoints

### Criar Pagamento
```
POST /api/payments
```

### Consultar Status
```
GET /api/payments/:id?companyId=xxx
```

### Detalhes da Transação
```
GET /api/payments/transaction/:transactionId?companyId=xxx
```

### Listar Providers
```
GET /api/payments/providers/list?companyId=xxx
```

### Validar Credenciais
```
POST /api/payments/providers/validate
Body: { "provider": "stone", "credentials": {...} }
```

### Webhook
```
POST /api/webhooks/:provider/:companyId
```

## 🔄 Fluxo de Pagamento

1. Cliente envia request para `/api/payments`
2. Service carrega config da empresa do banco
3. Service seleciona provider por prioridade
4. Provider cria pagamento no gateway
5. Service salva transação no banco
6. Retorna dados do pagamento (QR Code, link, etc.)
7. Gateway envia webhook quando status muda
8. Webhook atualiza transação no banco
9. Aplicação notifica cliente

## 🎯 Segmentos Suportados

```typescript
type PaymentSegment = 
  | 'church'      // Igreja
  | 'store'       // Loja
  | 'event'       // Evento
  | 'service'     // Serviço
  | 'restaurant'  // Restaurante
  | 'other';      // Outros
```

## 💾 Banco de Dados

### Tabela: Company
```sql
Company {
  id: uuid
  name: string
  config_json: {
    payment_gateways: {...}
  }
}
```

### Tabela: PaymentTransaction
```sql
PaymentTransaction {
  id: uuid
  company_id: uuid
  external_id: string
  provider: string
  payment_id: string
  amount: decimal
  status: string
  gateway_response: json
  created_at: timestamp
}
```

## 🔐 Segurança

### Webhooks
- Validação de assinatura (quando disponível)
- Whitelist de IPs (recomendado)
- Rate limiting

### Credenciais
- Nunca expor em logs
- Criptografar em `config_json`
- Rotacionar tokens periodicamente

## 🐛 Debugging

### Habilitar Logs Detalhados

```typescript
// Cada provider loga com prefixo
[MP Split] Renovando token...
[Stone] Erro ao criar pagamento: Invalid credentials
[Cielo] Pagamento criado: 123456
```

### Status Padronizados

```typescript
type PaymentStatus =
  | 'pending'      // Aguardando
  | 'processing'   // Processando
  | 'approved'     // Aprovado
  | 'rejected'     // Rejeitado
  | 'cancelled'    // Cancelado
  | 'refunded'     // Reembolsado
  | 'error';       // Erro
```

## 🧪 Testes

### Testar Provider

```typescript
import { getProvider } from './providers';

const provider = getProvider('mercado_pago_split');
const isValid = await provider.validateCredentials({
  access_token: 'TEST-xxx'
});
```

### Testar Criação de Pagamento

```bash
curl -X POST http://localhost:3000/api/payments \
  -H "Content-Type: application/json" \
  -d '{
    "companyId": "uuid",
    "segment": "store",
    "type": "pix",
    "amount": 10.00,
    "transactionId": "TEST-001",
    "customer": {"name": "Test", "email": "test@test.com"},
    "items": [{"title": "Test", "quantity": 1, "unit_price": 10}]
  }'
```

## 📊 Exemplos Práticos

### Igreja - Doação via PIX

```json
{
  "segment": "church",
  "type": "pix",
  "amount": 100.00,
  "description": "Doação - Culto Domingo",
  "items": [
    {"title": "Dízimo", "quantity": 1, "unit_price": 80.00},
    {"title": "Oferta", "quantity": 1, "unit_price": 20.00}
  ]
}
```

### Loja - Venda com Cartão

```json
{
  "segment": "store",
  "type": "credit_card",
  "amount": 250.00,
  "installments": 3,
  "cardToken": "card_token_xxx",
  "description": "Compra #1234",
  "items": [
    {"title": "Produto A", "quantity": 2, "unit_price": 100.00},
    {"title": "Produto B", "quantity": 1, "unit_price": 50.00}
  ]
}
```

### Evento - Ingresso

```json
{
  "segment": "event",
  "type": "pix",
  "amount": 50.00,
  "description": "Ingresso - Show Banda X",
  "metadata": {
    "event_id": "evt-123",
    "sector": "VIP",
    "seat": "A15"
  },
  "items": [
    {"title": "Ingresso VIP", "quantity": 1, "unit_price": 50.00}
  ]
}
```

## 🔄 Fallback Automático

Se um gateway falhar, o sistema tenta o próximo por prioridade:

```
1. Mercado Pago Split (priority: 1)
   ❌ Falha
   
2. Stone (priority: 2)
   ✅ Sucesso
```

## 📞 Suporte

### Problemas Comuns

1. **"Access token inválido"**
   - Verificar se token não expirou
   - Tentar endpoint `/providers/validate`

2. **"Gateway não configurado"**
   - Verificar `Company.config_json`
   - Confirmar `enabled: true`

3. **"Webhook não recebido"**
   - Verificar URL configurada no gateway
   - Testar com ngrok em desenvolvimento

### Links Úteis

- [Documentação Completa](./PAYMENT_SYSTEM_DOCS.md)
- [Guia de Commit](./COMMIT_GUIDE_PAYMENTS.md)

---

**Versão:** 2.0.0  
**Última Atualização:** 2024  
**Licença:** Proprietário
