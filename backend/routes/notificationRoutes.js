import express from 'express';
import store from '../data/store.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();

router.use(verifyToken);

router.get('/', async (req, res, next) => {
  try {
    const result = await store.listNotifications(req.user._id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', async (req, res, next) => {
  try {
    await store.markAllNotificationsRead(req.user._id);
    res.json({ message: 'All notifications marked as read.', unreadCount: 0 });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    const updated = await store.markNotificationRead(req.params.id, req.user._id);
    if (!updated) {
      return res.status(404).json({ message: 'Notification not found.' });
    }
    const { unreadCount } = await store.listNotifications(req.user._id);
    return res.json({ notification: updated, unreadCount });
  } catch (err) {
    return next(err);
  }
});

export default router;
