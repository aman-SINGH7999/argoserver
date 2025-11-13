// src/routes/trip.js
import express from 'express';
import {
  createTrip,
  getTrips,
  getTrip,
  updateTrip,
  deleteTrip
} from '../controllers/tripController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { roleMiddleware } from '../middlewares/roleMiddleware.js';


const router = express.Router();

// Public routes
router.get('/', getTrips);
router.get('/:id', getTrip);

// Admin routes (require auth + admin role)
router.post('/', authMiddleware, roleMiddleware('admin'), createTrip);
router.put('/:id', authMiddleware, roleMiddleware('admin'), updateTrip);
router.delete('/:id', authMiddleware, roleMiddleware('admin'), deleteTrip);

export default router;
