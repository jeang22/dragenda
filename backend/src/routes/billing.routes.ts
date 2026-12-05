
import { Router } from 'express';
import { authenticateToken } from '../middlewares/auth';
import { registerMpRoutes } from './billing.routes.routes.mp';
import { registerApplycouponRoutes } from './billing.routes.routes.applycoupon';
import { registerCheckoutRoutes } from './billing.routes.routes.checkout';
import { registerCheckoutcardRoutes } from './billing.routes.routes.checkoutcard';
import { registerSubscribecardRoutes } from './billing.routes.routes.subscribecard';
export { billingActivateCompanyFromApprovedPayment } from './billing.routes.billingActivateCompanyFromApprovedPayment';

const router = Router();

router.use(authenticateToken);
registerMpRoutes(router);
registerApplycouponRoutes(router);
registerCheckoutRoutes(router);
registerCheckoutcardRoutes(router);
registerSubscribecardRoutes(router);

export default router;
