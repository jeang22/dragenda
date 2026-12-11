import { Router } from 'express';
import { registerCatalogRoutes } from './publicAgenda.routes.catalog';
import { registerCustomerRoutes } from './publicAgenda.routes.customers';
import { registerBookingCreateRoutes } from './publicAgenda.routes.bookingCreate';
import { registerBookingQueryRoutes } from './publicAgenda.routes.bookingQuery';
import { registerBookingManageRoutes } from './publicAgenda.routes.bookingManage';
import { registerClubRoutes } from './publicAgenda.routes.club';
import { registerWaitlistRoutes } from './publicAgenda.routes.waitlist';
import { registerQuoteRoutes } from './publicAgenda.routes.quote';
import { registerPublicLoyaltyRoutes } from '../agenda-loyalty/loyalty.routes';
export { getCustomerFromRequest } from './publicAgenda.customer';
export { ensureAgendaCompany } from './publicAgenda.catalog';
export { validateBookable } from './publicAgenda.booking';

const router = Router();
registerCatalogRoutes(router);
registerCustomerRoutes(router);
registerBookingCreateRoutes(router);
registerBookingQueryRoutes(router);
registerBookingManageRoutes(router);
registerClubRoutes(router);
registerWaitlistRoutes(router);
registerQuoteRoutes(router);
registerPublicLoyaltyRoutes(router);

export default router;
