import { Router } from 'express';
import { authenticateToken } from '../../middlewares/auth';
import { registerBookingsRoutes } from './agendaAttendance.routes.routes.bookings';
import { registerBookings2Routes } from './agendaAttendance.routes.routes.bookings2';
import { registerBookings3Routes } from './agendaAttendance.routes.routes.bookings3';
import { registerBookings4Routes } from './agendaAttendance.routes.routes.bookings4';
import { registerAttendancesRoutes } from './agendaAttendance.routes.routes.attendances';
import { registerAttendances2Routes } from './agendaAttendance.routes.routes.attendances2';

const router = Router();

router.use(authenticateToken);
registerBookingsRoutes(router);
registerBookings2Routes(router);
registerBookings3Routes(router);
registerBookings4Routes(router);
registerAttendancesRoutes(router);
registerAttendances2Routes(router);

export default router;
