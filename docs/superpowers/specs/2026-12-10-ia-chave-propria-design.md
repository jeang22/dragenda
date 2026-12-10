# IA no bot com chave própria (Groq / Gemini) — design

**Data:** 2026-12-10 · **Status:** aprovado na conversa

## Por quê
O bot do WhatsApp só entende frases por regras (regex). Frases livres ("dá pra encaixar depois do trampo sexta?") escapam. Uma IA que só *lê* a mensagem resolve isso sem dar a ela poder de decidir horário/preço. O custo da IA fica com o cliente: cada empresa usa a própria chave.

## Objetivos
- Empresa escolhe em Configurações → IA: **Nenhuma / Groq / Gemini** e cola uma ou mais chaves próprias.
- **Router de chaves:** com várias chaves, distribui chamadas entre elas e pula chave com limite estourado (429) ou inválida (401/403) por um tempo.
- Botão **Testar chaves** (diz quais funcionam).
- Com IA ativa, a IA **extrai** intenção, serviço, data, hora, profissional e sim/não. O código continua decidindo tudo.
- IA falhou (todas as chaves fora, timeout, JSON ruim) → bot segue só com regras, sem o cliente perceber. Painel mostra aviso com o último erro.
- Chaves **criptografadas** no banco (AES-256-GCM).

## Não-objetivos
- IA escrevendo resposta livre para o cliente.
- Transcrição de áudio (fase futura).
- Chave global nossa como reserva: **removida** (antes havia fallback `superadmin`).
- Escolha de modelo pela empresa (modelos fixos por provedor; dá pra abrir depois).

## Anti-objetivos
- Mandar senha/nome em cadastro para a IA. Passos `name`, `password` e afins nunca chamam a IA.
- Bot mais lento que hoje de forma perceptível: timeout curto (6 s) e cai para regras.

## Abordagens consideradas
1. **IA reescreve a mensagem em texto canônico que as regras já entendem** (ex.: "agendar Corte masculino 12/12/2026 15:00", "sim", "cancelar"). *Escolhida:* um único caminho de decisão (as regras, agora testadas), integração num ponto só, e sem IA tudo funciona igual.
2. IA devolve campos e o código preenche o estado direto. Mais "correto", mas duplica a lógica de cada passo do funil (≈20 handlers).
3. IA conduz a conversa inteira (function calling). Mais natural, mas imprevisível, caro em tokens e reescreve o bot.

## Decisões
- Um cliente HTTP só (formato OpenAI chat completions) para os dois: Groq `https://api.groq.com/openai/v1/chat/completions`, Gemini `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`.
- Modelos: Groq `llama-3.1-8b-instant` → `llama-3.3-70b-versatile`; Gemini `gemini-3.8-flash`.
- Nova configuração `ai_settings` = `{ provider: 'none'|'groq'|'gemini', apiKeys: string[] }` (chaves cifradas). `groq_settings` e `groqChat.service.ts` (não usados por ninguém) saem.
- Chave de cifra: `SETTINGS_ENCRYPTION_KEY` no `.env`; sem ela, deriva de `JWT_SECRET` (aviso no log).
- Router em memória por empresa: rodízio (round-robin); 429 → pausa a chave 60 s (ou `retry-after`); 401/403 → pausa 1 h; erro de rede → tenta a próxima. Status em memória (some no restart; aceitável).
- IA só roda no agente (modo `agent`), fora dos passos de cadastro, e só quando há texto.

## Fica para o construtor
Texto exato do prompt, formato do aviso no painel, layout da aba IA seguindo o design system existente.
