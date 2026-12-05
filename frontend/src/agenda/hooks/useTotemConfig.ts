import { useState } from 'react';
import { toast } from 'sonner';
import apiClient from '@/services/apiClient';
import { appLogger } from '@/utils/logger';

interface TotemConfig {
  version: string;
  exportDate: string;
  totemConfig: {
    name: string;
    slug: string;
    description?: string;
    location?: string;
    deviceId?: string;
    // Configuração completa do totem
    config?: {
      id?: string;
      totemId?: string;
      primaryColor?: string;
      secondaryColor?: string;
      backgroundColor?: string;
      fontFamily?: string;
      logo?: string;
      backgroundImage?: string;
      backgroundVideo?: string;
      idleTimeout?: number;
      showClock?: boolean;
      showWeather?: boolean;
      settings?: any;
    };
    // Páginas completas com todas as configurações
    pages?: any[];
    // Configurações adicionais
    settings?: any;
    flow?: any;
    theme?: any;
    idleScreen?: any;
    homeScreen?: any;
    mainMenu?: any;
  };
}

export function useTotemConfig() {
  const [isImporting, setIsImporting] = useState(false);

  const exportConfig = async (totem: any) => {
    try {
      // Buscar dados completos do totem incluindo config e páginas
      let fullTotem = totem;
      
      // Se o totem não tem config ou pages, buscar do servidor
      if (!totem.config || !totem.pages) {
        try {
          const response = await apiClient.get(`/api/totems/${totem.id}`);
          fullTotem = response.data?.data ?? response.data;
        } catch (error) {
          appLogger.warn('Não foi possível buscar dados completos do totem, usando dados disponíveis');
        }
      }

      // Buscar páginas completas se necessário
      let pages = fullTotem.pages || [];
      if (!pages.length || !pages[0]?.config) {
        try {
          const pagesResponse = await apiClient.get(`/api/totems/${totem.id}/pages`);
          pages = pagesResponse.data?.data ?? pagesResponse.data;
        } catch (error) {
          appLogger.warn('Não foi possível buscar páginas do totem');
        }
      }

      const config: TotemConfig = {
        version: '1.0.0',
        exportDate: new Date().toISOString(),
        totemConfig: {
          name: fullTotem.name,
          slug: fullTotem.slug,
          description: fullTotem.description,
          location: fullTotem.location,
          deviceId: fullTotem.deviceId,
          // Incluir configuração completa do totem
          config: fullTotem.config ? {
            primaryColor: fullTotem.config.primaryColor,
            secondaryColor: fullTotem.config.secondaryColor,
            backgroundColor: fullTotem.config.backgroundColor,
            fontFamily: fullTotem.config.fontFamily,
            logo: fullTotem.config.logo,
            backgroundImage: fullTotem.config.backgroundImage,
            backgroundVideo: fullTotem.config.backgroundVideo,
            idleTimeout: fullTotem.config.idleTimeout,
            showClock: fullTotem.config.showClock,
            showWeather: fullTotem.config.showWeather,
            settings: fullTotem.config.settings,
          } : undefined,
          // Incluir páginas completas com todas as configurações
          pages: pages,
          // Configurações adicionais (se existirem)
          settings: fullTotem.settings || {},
          flow: fullTotem.flow || {},
          theme: fullTotem.theme || {},
          idleScreen: fullTotem.idleScreen || {},
          homeScreen: fullTotem.homeScreen || {},
          mainMenu: fullTotem.mainMenu || {},
        }
      };

      const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `totem-config-${fullTotem.slug}-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(`Configuração exportada com sucesso! ${pages.length} páginas incluídas.`);
      return true;
    } catch (error) {
      appLogger.error('Erro ao exportar configuração:', error);
      toast.error('Erro ao exportar configuração');
      return false;
    }
  };

  const importConfig = async (
    file: File,
    onSuccess?: (config: TotemConfig) => void
  ): Promise<TotemConfig | null> => {
    setIsImporting(true);

    return new Promise((resolve) => {
      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const content = e.target?.result as string;
          const config = JSON.parse(content) as TotemConfig;

          // Validar estrutura básica
          if (!config.totemConfig || !config.version) {
            throw new Error('Arquivo de configuração inválido');
          }

          // Validar campos obrigatórios
          if (!config.totemConfig.name || !config.totemConfig.slug) {
            throw new Error('Configuração incompleta: faltam campos obrigatórios');
          }

          toast.success('Configuração importada com sucesso!');
          
          if (onSuccess) {
            onSuccess(config);
          }
          
          setIsImporting(false);
          resolve(config);
        } catch (error) {
          appLogger.error('Erro ao importar configuração:', error);
          toast.error('Erro ao ler arquivo de configuração. Verifique se o formato está correto.');
          setIsImporting(false);
          resolve(null);
        }
      };

      reader.onerror = () => {
        toast.error('Erro ao ler o arquivo');
        setIsImporting(false);
        resolve(null);
      };

      reader.readAsText(file);
    });
  };

  const applyConfigToTotem = async (
    totemId: string,
    config: TotemConfig
  ) => {
    try {
      let successCount = 0;
      let totalOperations = 0;

      // 1. Atualizar configuração visual do totem
      if (config.totemConfig.config) {
        totalOperations++;
        try {
          const configPayload: any = {
            settings: config.totemConfig.config.settings || config.totemConfig.settings || {},
          };

          // Adicionar todos os campos de configuração visual
          if (config.totemConfig.config.primaryColor) {
            configPayload.primaryColor = config.totemConfig.config.primaryColor;
          }
          if (config.totemConfig.config.secondaryColor) {
            configPayload.secondaryColor = config.totemConfig.config.secondaryColor;
          }
          if (config.totemConfig.config.backgroundColor) {
            configPayload.backgroundColor = config.totemConfig.config.backgroundColor;
          }
          if (config.totemConfig.config.fontFamily) {
            configPayload.fontFamily = config.totemConfig.config.fontFamily;
          }
          if (config.totemConfig.config.logo) {
            configPayload.logo = config.totemConfig.config.logo;
          }
          if (config.totemConfig.config.backgroundImage) {
            configPayload.backgroundImage = config.totemConfig.config.backgroundImage;
          }
          if (config.totemConfig.config.backgroundVideo) {
            configPayload.backgroundVideo = config.totemConfig.config.backgroundVideo;
          }
          if (config.totemConfig.config.idleTimeout !== undefined) {
            configPayload.idleTimeout = config.totemConfig.config.idleTimeout;
          }
          if (config.totemConfig.config.showClock !== undefined) {
            configPayload.showClock = config.totemConfig.config.showClock;
          }
          if (config.totemConfig.config.showWeather !== undefined) {
            configPayload.showWeather = config.totemConfig.config.showWeather;
          }

          // Adicionar configurações adicionais
          if (config.totemConfig.flow) {
            configPayload.flow = config.totemConfig.flow;
          }
          if (config.totemConfig.idleScreen) {
            configPayload.idleScreen = config.totemConfig.idleScreen;
          }
          if (config.totemConfig.homeScreen) {
            configPayload.homeScreen = config.totemConfig.homeScreen;
          }
          if (config.totemConfig.mainMenu) {
            configPayload.mainMenu = config.totemConfig.mainMenu;
          }

          await apiClient.put(`/api/totems/${totemId}/config`, configPayload);
          successCount++;
          appLogger.log('✅ Configuração visual aplicada com sucesso');
        } catch (error) {
          appLogger.error('❌ Erro ao aplicar configuração visual:', error);
        }
      }

      // 2. Atualizar/criar páginas
      if (config.totemConfig.pages && config.totemConfig.pages.length > 0) {
        appLogger.log(`📄 Importando ${config.totemConfig.pages.length} páginas...`);
        
        for (const page of config.totemConfig.pages) {
          totalOperations++;
          try {
            // Remover campos que não devem ser enviados na criação/atualização
            const pageData = {
              type: page.type,
              title: page.title,
              icon: page.icon,
              order: page.order,
              active: page.active ?? true,
              config: page.config || {},
            };

            // Tentar atualizar se a página já existe, senão criar
            try {
              if (page.id) {
                await apiClient.put(`/api/totems/${totemId}/pages/${page.id}`, pageData);
              } else {
                await apiClient.post(`/api/totems/${totemId}/pages`, pageData);
              }
              successCount++;
              appLogger.log(`✅ Página "${page.title}" importada`);
            } catch (updateError: any) {
              // Se erro 404, tentar criar
              if (updateError?.response?.status === 404) {
                await apiClient.post(`/api/totems/${totemId}/pages`, pageData);
                successCount++;
                appLogger.log(`✅ Página "${page.title}" criada`);
              } else {
                throw updateError;
              }
            }
          } catch (error) {
            appLogger.error(`❌ Erro ao importar página "${page.title}":`, error);
          }
        }
      }

      if (successCount > 0) {
        toast.success(
          `Configuração aplicada! ${successCount}/${totalOperations} operações realizadas com sucesso.`,
          { duration: 5000 }
        );
        return true;
      } else {
        toast.warning('Nenhuma configuração foi aplicada. Verifique o console para mais detalhes.');
        return false;
      }
    } catch (error: any) {
      appLogger.error('Erro ao aplicar configurações:', error);
      toast.error('Erro ao aplicar configurações ao totem. Verifique o console para mais detalhes.');
      return false;
    }
  };

  return {
    exportConfig,
    importConfig,
    applyConfigToTotem,
    isImporting,
  };
}
