import express from 'express';
import { registerMediaRoutes } from './upload.routes.routes.media';
import { registerAgendaserviceimageRoutes } from './upload.routes.routes.agendaserviceimage';

const router = express.Router();
registerMediaRoutes(router);
registerAgendaserviceimageRoutes(router);

export default router;
