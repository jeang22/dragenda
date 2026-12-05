import { apiCall } from '@/utils/api';

export async function getWhatsAppAdminNotifyPhone() {
  return apiCall<{ success: true; phone: string }>({ endpoint: '/whatsapp/admin-notify', method: 'GET', retry: true });
}

export async function setWhatsAppAdminNotifyPhone(phone: string) {
  return apiCall<{ success: true; phone: string }>({ endpoint: '/whatsapp/admin-notify', method: 'PUT', data: { phone }, retry: true });
}
