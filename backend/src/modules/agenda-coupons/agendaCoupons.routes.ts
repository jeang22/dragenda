import { Router } from 'express';
import { authenticateToken } from '../../middlewares/auth';
import { registerCouponafterreviewRoutes } from './agendaCoupons.routes.routes.couponafterreview';
import { registerCouponsRoutes } from './agendaCoupons.routes.routes.coupons';

const router = Router();

router.use(authenticateToken);
registerCouponafterreviewRoutes(router);
registerCouponsRoutes(router);

export default router;
