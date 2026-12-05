import { prisma } from '../../infra/prisma';
import { normalizeTotemSettingsGoogleReview } from '../../utils/googleReview';
import { invalidateTotemBootstrapCache } from '../totems/bootstrapCache';
import { getTotem } from './devices.service.updateTotem';

/**
 * Atualiza a configuração visual de um totem
 */
export async function updateTotemConfig(id: string, companyId: string, configData: any) {
  await getTotem(id, companyId);
  
  // Preservar settings existentes e mesclar com novos
  const existingConfig = await prisma.totemConfig.findUnique({
    where: { totemId: id },
  });
  
  const existingSettings = existingConfig?.settings as any || {};
  const newSettings = configData.settings || {};
  
  const mergedSettings = {
    ...existingSettings,
    ...newSettings,
  };

  const normalizedSettings = normalizeTotemSettingsGoogleReview(mergedSettings);

  const config = await prisma.totemConfig.upsert({
    where: { totemId: id },
    create: {
      totemId: id,
      primaryColor: configData.primaryColor,
      secondaryColor: configData.secondaryColor,
      backgroundColor: configData.backgroundColor,
      fontFamily: configData.fontFamily,
      logo: configData.logo,
      backgroundImage: configData.backgroundImage,
      backgroundVideo: configData.backgroundVideo,
      idleTimeout: configData.idleTimeout,
      showClock: configData.showClock,
      showWeather: configData.showWeather,
      settings: normalizedSettings,
    },
    update: {
      ...(configData.primaryColor !== undefined && { primaryColor: configData.primaryColor }),
      ...(configData.secondaryColor !== undefined && { secondaryColor: configData.secondaryColor }),
      ...(configData.backgroundColor !== undefined && { backgroundColor: configData.backgroundColor }),
      ...(configData.fontFamily !== undefined && { fontFamily: configData.fontFamily }),
      ...(configData.logo !== undefined && { logo: configData.logo }),
      ...(configData.backgroundImage !== undefined && { backgroundImage: configData.backgroundImage }),
      ...(configData.backgroundVideo !== undefined && { backgroundVideo: configData.backgroundVideo }),
      ...(configData.idleTimeout !== undefined && { idleTimeout: configData.idleTimeout }),
      ...(configData.showClock !== undefined && { showClock: configData.showClock }),
      ...(configData.showWeather !== undefined && { showWeather: configData.showWeather }),
      settings: normalizedSettings,
    },
  });

  await invalidateTotemBootstrapCache(id, companyId);

  return config;
}
