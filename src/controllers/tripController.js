// src/controllers/tripController.js
import mongoose from 'mongoose';
import Trip from '../models/Trip.js';

const isValidDate = (d) => d instanceof Date && !Number.isNaN(d.getTime());

/**
 * Create a trip (admin)
 */
export const createTrip = async (req, res) => {
  try {
    // require authenticated user id (schema requires addedBy)
    if (!req.userId) return res.status(401).json({ message: 'Unauthorized' });

    const {
      from, to, departureAt, arrivalAt, pricePerSeat, totalSeats, bookedSeats
    } = req.body;

    if (!from || !to || !departureAt || !arrivalAt || pricePerSeat == null || totalSeats == null) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const dep = new Date(departureAt);
    const arr = new Date(arrivalAt);
    if (!isValidDate(dep) || !isValidDate(arr)) {
      return res.status(400).json({ message: 'Invalid departureAt or arrivalAt' });
    }
    if (arr <= dep) {
      return res.status(400).json({ message: 'arrivalAt must be after departureAt' });
    }

    const price = Number(pricePerSeat);
    const seats = parseInt(totalSeats, 10);
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'Invalid pricePerSeat' });
    if (!Number.isInteger(seats) || seats < 1) return res.status(400).json({ message: 'Invalid totalSeats' });

    if (typeof bookedSeats !== 'undefined') {
      if (!Array.isArray(bookedSeats)) return res.status(400).json({ message: 'bookedSeats must be an array' });
      if (bookedSeats.length > seats) return res.status(400).json({ message: 'bookedSeats exceed totalSeats' });
    }

    const trip = await Trip.create({
      from: from.trim(),
      to: to.trim(),
      departureAt: dep,
      arrivalAt: arr,
      pricePerSeat: price,
      totalSeats: seats,
      // include bookedSeats only if provided in body and schema supports it
      ...(Array.isArray(bookedSeats) ? { bookedSeats } : {}),
      addedBy: req.userId,
    });

    return res.status(201).json({ trip });
  } catch (err) {
    console.error('createTrip error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

/**
 * List trips (filters + pagination)
 */
export const getTrips = async (req, res) => {
  try {
    const { from, to, date, page = 1, limit = 20, sort } = req.query;
    const q = {};

    if (from) q.from = from.trim();
    if (to) q.to = to.trim();

    if (date) {
      const start = new Date(date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(date);
      end.setHours(23, 59, 59, 999);
      q.departureAt = { $gte: start, $lte: end };
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * lim;

    let mongoSort = { departureAt: 1 };
    if (sort) {
      const [key, dir] = sort.split(':');
      mongoSort = { [key]: dir === 'desc' ? -1 : 1 };
    }

    const [trips, total] = await Promise.all([
      Trip.find(q).sort(mongoSort).skip(skip).limit(lim).lean({ virtuals: true }),
      Trip.countDocuments(q)
    ]);

    return res.json({
      trips,
      meta: {
        total,
        page: pageNum,
        limit: lim,
        pages: Math.ceil(total / lim)
      }
    });
  } catch (err) {
    console.error('getTrips error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Get single trip by id
 */
export const getTrip = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'Invalid id' });

    const trip = await Trip.findById(id).populate('addedBy', 'name email').lean({ virtuals: true });
    if (!trip) return res.status(404).json({ message: 'Trip not found' });

    // compute availableSeats defensively:
    const bookedCount = Array.isArray(trip.bookedSeats) ? trip.bookedSeats.length : 0;
    trip.availableSeats = trip.totalSeats - bookedCount;

    return res.json({ trip });
  } catch (err) {
    console.error('getTrip error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Update trip (admin)
 */
export const updateTrip = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = { ...req.body };

    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'Invalid id' });

    // disallow changing addedBy
    if (updates.addedBy) delete updates.addedBy;

    if (updates.from) updates.from = updates.from.trim();
    if (updates.to) updates.to = updates.to.trim();

    if (updates.departureAt) updates.departureAt = new Date(updates.departureAt);
    if (updates.arrivalAt) updates.arrivalAt = new Date(updates.arrivalAt);

    const current = await Trip.findById(id);
    if (!current) return res.status(404).json({ message: 'Trip not found' });

    const newTotalSeats = (typeof updates.totalSeats !== 'undefined') ? parseInt(updates.totalSeats, 10) : current.totalSeats;

    if (updates.bookedSeats) {
      if (!Array.isArray(updates.bookedSeats)) return res.status(400).json({ message: 'bookedSeats must be an array' });
      if (updates.bookedSeats.length > newTotalSeats) return res.status(400).json({ message: 'bookedSeats cannot exceed totalSeats' });
    }

    // compute duration when both dates known
    const departure = updates.departureAt || current.departureAt;
    const arrival = updates.arrivalAt || current.arrivalAt;
    if (departure && arrival && isValidDate(new Date(departure)) && isValidDate(new Date(arrival))) {
      updates.totalDuration = Math.round((new Date(arrival) - new Date(departure)) / (1000 * 60));
    }

    const updated = await Trip.findByIdAndUpdate(id, updates, { new: true, runValidators: true }).lean({ virtuals: true });
    return res.json({ trip: updated });
  } catch (err) {
    console.error('updateTrip error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Delete trip (admin)
 */
export const deleteTrip = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'Invalid id' });

    const trip = await Trip.findByIdAndDelete(id);
    if (!trip) return res.status(404).json({ message: 'Trip not found' });

    return res.json({ message: 'Trip deleted' });
  } catch (err) {
    console.error('deleteTrip error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};
