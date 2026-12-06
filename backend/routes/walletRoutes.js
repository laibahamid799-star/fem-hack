import express from 'express';
import { authorizeRoles, verifyToken } from '../middleware/auth.js';
import { ROLES } from '../config/constants.js';
import {
  getReceipt,
  getWallet,
  payBooking,
  topUpWallet,
} from '../controllers/walletController.js';

const router = express.Router();

// All wallet & receipt endpoints require valid JWT
router.use(verifyToken);

router.get('/', authorizeRoles(ROLES.CUSTOMER), getWallet);
router.post('/topup', authorizeRoles(ROLES.CUSTOMER), topUpWallet);
router.post('/pay/:bookingId', authorizeRoles(ROLES.CUSTOMER), payBooking);
router.get('/receipt/:bookingId', getReceipt);

export default router;
