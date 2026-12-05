import apiClient from '@/services/apiClient';

/** Dados institucionais e visuais da empresa (nome, logo, contatos, cores do painel). */
export const companyInfoAPI = {
  // Público (totem / site)
  getPublic: async (companyId: string) => {
    const response = await apiClient.get(`/api/public/company-info/${encodeURIComponent(companyId)}`);
    return response.data?.data;
  },

  // Painel
  get: async () => {
    const response = await apiClient.get('/api/company/info');
    return response.data?.data;
  },

  upsert: async (data: any) => {
    const response = await apiClient.put('/api/company/info', data);
    return response.data?.data;
  },
};

export const mediaUploadAPI = {
  uploadCompanyMedia: async (companyId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post(`/api/upload/${encodeURIComponent(companyId)}/media`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
};

export const totemConfigAPI = {
  // Atualiza a configuração do totem (boas-vindas, idle, fluxo, etc.)
  async updateConfig(totemId: string, configData: any) {
    const response = await apiClient.put(`/api/totems/${totemId}/config`, configData);
    return response.data;
  },

  async getTotem(totemId: string) {
    const response = await apiClient.get(`/api/totems/${totemId}`);
    return response.data;
  },

  // Desvincula o totem do dispositivo atual (company_admin/master_admin)
  async unbindDevice(totemId: string) {
    const response = await apiClient.post(`/api/totems/${totemId}/device/unbind`);
    return response.data;
  },

  // Envia mídia do totem (logo, fundo, etc.)
  async uploadMedia(companyId: string, totemId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('totemId', totemId);
    const response = await apiClient.post(`/api/upload/${encodeURIComponent(companyId)}/totem-media`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
};
