

export const AGENDA_WHATSAPP_TEMPLATES_SETTING_KEY = 'agenda_whatsapp_templates';
export const DEFAULT_AGENDA_WHATSAPP_TEMPLATES = {
  couponAfterReview:
    'Olá, {{nome}}! 😄\n\nMuito obrigado por avaliar nosso atendimento 💙\n\nComo forma de agradecimento, aqui está seu presente:\n\n🎁 Cupom: {{cupom}}\n✨ {{desconto}} de desconto na sua próxima visita\n\nEsperamos você em breve para mais uma experiência incrível! ✂️🔥',
  bookingConfirmation:
    '🎉 Agendamento Confirmado!\n\nPerfeito, {{nome}} 👋\n\nSeu horário foi reservado com sucesso:\n\n📌 Serviço: {{servico}}\n📅 Data: {{data}}\n⏰ Horário: {{hora}}\n\nSe surgir algum imprevisto, você pode reagendar ou cancelar respondendo aqui mesmo.\n\nTe esperamos! 💙',
  bookingConfirmationBatch:
    '✨ Agendamento Confirmado ✨\n\n' +
    'Perfeito, {{nome}} 👋\n\n' +
    'Seus horários foram reservados com sucesso:\n\n' +
    '{{itens}}\n\n' +
    'Se surgir qualquer imprevisto, você pode reagendar ou cancelar respondendo aqui.',
  bookingReminder:
    'Olá, {{nome}}! 😊\n\nEstamos passando para lembrar do seu horário:\n\n📅 {{data}} às {{hora}}\n💈 {{servico}}\n\nEstamos te esperando! ✂️✨\n\nCaso não possa comparecer, por favor responda com NÃO para que possamos liberar o horário para outro cliente. 🙏\n\nAté breve! 💙',
  reviewLink:
    'Oi, {{nome}}! 😊\n\nSua opinião é muito importante para a gente 💙\nEla nos ajuda a melhorar cada vez mais.\n\nPode avaliar nosso atendimento? Leva menos de 1 minuto 👇\n\n👉 {{link_avaliacao}}\n\nAgradecemos de coração por escolher a gente! 🙌✨',
  initialMessage:
    'Olá, {{nome}}! 👋 Seja bem-vindo(a) à {{empresa}} 💈\n\nPara agilizar seu atendimento, você pode agendar seu horário online pelo link abaixo 👇\n\n📅 {{link_agendamento}}\n\nSe preferir, é só responder essa mensagem que te ajudamos 😉',
  initialMessageBot:
    'Olá! 😊\n{{saudacao}}!\n\nSeja bem-vindo(a) à {{empresa}}\n\nPara agendar seu atendimento de forma rápida e prática, é só acessar o link abaixo:\n👉 {{link_agendamento}}\n\nSe precisar de ajuda, estou aqui para você!',
  initialMessageAgent:
    'Olá! 😊\n{{saudacao}}!\n\nSeja bem-vindo(a) à {{empresa}}\n\nPara agendar seu atendimento de forma rápida e prática, acesse o link abaixo:\n👉 {{link_agendamento}}\n\nSe preferir agendar diretamente por aqui, digite "serviço" que eu te envio a lista com valores — ou me diga já o nome do serviço que você quer. 😉\n\nEstou à disposição!',

  botFollowUp15m:
    'Oi! Conseguiu agendar pelo link? 😊\n\n' +
    'Se preferir, posso te ajudar por aqui.\n\n' +
    'Me diga, por favor:\n' +
    '1) Qual serviço você quer\n' +
    '2) Qual dia e horário você prefere\n\n' +
    '📅 {{link_agendamento}}',

  waitlistOffer:
    '🎯 Vaga disponível – {{empresa}}\n\n' +
    'Boa notícia, {{nome}}! 👋\n\n' +
    'Uma vaga foi liberada:\n\n' +
    '📌 Serviço: {{servico}}\n' +
    '📅 Dia: {{data}}\n' +
    '⏰ Hora: {{hora}}\n' +
    '💈 Profissional: {{profissional}}\n\n' +
    '⏳ Você tem {{ttl_minutos}} minutos para confirmar.\n\n' +
    'Responda:\n' +
    '✅ SIM – Quero essa vaga\n' +
    '❌ NÃO – Pode oferecer para outra pessoa\n\n' +
    '⚠️ Após esse prazo, a vaga será automaticamente liberada.',

  waitlistOfferNoReply:
    'Olá, {{nome}} 👋\n\n' +
    'Como não recebemos sua confirmação dentro de {{ttl_minutos}} minutos, a vaga foi liberada para outro cliente.\n\n' +
    'Mas fique tranquilo 😊\n' +
    'Assim que surgir uma nova oportunidade, avisaremos você imediatamente. ✅',

  inactiveNoBooking:
    'Olá, {{nome}}! 👋\n\n' +
    'Seu último {{servico}} já faz {{dias}} dias... tá na hora de se cuidar de novo 😄✂️\n\n' +
    'Garanta seu horário antes que a agenda encha:\n' +
    '👉 {{link_agendamento}}',

  waitlistAutoReturnOffer:
    'Oi, {{nome}}! 👋\n\n' +
    'Abriu um horário na {{empresa}} e lembramos de você:\n\n' +
    '📌 {{servico}}\n' +
    '📅 {{data}} às {{hora}}\n\n' +
    'Quer esse horário? Responda SIM em até {{ttl_minutos}} minutos.\n' +
    'Se não puder, é só responder NÃO. 😉',
};
export const LEGACY_DEFAULT_BOOKING_CONFIRMATION_TEMPLATE =
  'Perfeito, {{nome}} 😊\n\nSeu agendamento está confirmado ✅\n\n📅 {{data}}\n⏰ {{hora}}\n💈 {{servico}}\n\nQualquer imprevisto é só me avisar por aqui.\nTe esperamos!';
export const LEGACY_DEFAULT_INITIAL_MESSAGE_TEMPLATE =
  'Olá, {{nome}}! 👋 Seja bem-vindo(a) à {{empresa}} 💈\n\nPara agilizar seu atendimento, você pode agendar seu horário online pelo link abaixo 👇\n\n📅 {{link_agendamento}}\n\nSe preferir, é só responder essa mensagem que te ajudamos 😉';
export const LEGACY_DEFAULT_INITIAL_MESSAGE_AGENT_TEMPLATE =
  'Olá! 😊\n{{saudacao}}!\n\nSeja bem-vinda à {{empresa}} ✨\n\nPara agendar seu atendimento de forma rápida e prática, acesse o link abaixo:\n👉 {{link_agendamento}}\n\nSe preferir agendar diretamente por aqui, é só me informar qual serviço você deseja que eu organizo tudo para você 😉\n\nEstou à disposição!';
// Legacy defaults (used to auto-upgrade companies that never customized templates)
export const LEGACY_DEFAULT_COUPON_AFTER_REVIEW_TEMPLATE =
  'Olá, {{nome}}! 😄\n\nAgradecemos por avaliar nosso atendimento. 🎁\n\nComo forma de agradecimento, aqui está seu cupom {{cupom}}, com {{desconto}} de desconto na sua próxima visita.\n\nEsperamos você em breve! ✂️🔥';
export const LEGACY_DEFAULT_REVIEW_LINK_TEMPLATE =
  'Oi, {{nome}}! 😊\n\nSua opinião é muito importante pra gente 💙\n\nPode avaliar nosso atendimento no link abaixo? Leva menos de 1 minuto 👇\n\n👉 {{link_avaliacao}}\n\nObrigado por escolher a gente!';
export const LEGACY_DEFAULT_BOOKING_REMINDER_TEMPLATE =
  'Olá, {{nome}}! 😊\n\nPassando para lembrar do seu agendamento:\n\n📅 {{data}} às {{hora}}\n💈 {{servico}}\n\nEstamos te esperando! Caso precise reagendar, é só responder essa mensagem. ⭐';
export const LEGACY_DEFAULT_WAITLIST_OFFER_TEMPLATE =
  '🎯 Vaga liberada - {{empresa}}\n' +
  'Serviço: {{servico}}\n' +
  'Dia: {{data}}\n' +
  'Hora: {{hora}}\n' +
  'Profissional: {{profissional}}\n\n' +
  'Você tem {{ttl_minutos}} minutos para responder, senão essa vaga será ofertada para outra pessoa.\n' +
  'Responda SIM para garantir a vaga.\n' +
  'Responda NÃO para ignorar.';
export const LEGACY_DEFAULT_WAITLIST_OFFER_NO_REPLY_TEMPLATE =
  'Como não recebemos sua resposta em {{ttl_minutos}} minutos, precisamos ofertar essa vaga para outra pessoa.\n' +
  'Se aparecer outra vaga, eu te aviso. ✅';
export const DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY = {
  couponAfterReview: true,
  reviewLink: true,
  bookingConfirmation: true,
  bookingReminder: true,
  inactiveNoBooking: true,
  waitlistAutoReturnOffer: false,
} as const;
export function asStringOrDefault(value: unknown, defaultValue: string) {
  if (typeof value !== 'string') return defaultValue;
  const trimmed = value.trim();
  return trimmed.length ? value : defaultValue;
}
