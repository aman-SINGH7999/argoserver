// src/models/Trip.js
import mongoose from 'mongoose';

const tripSchema = new mongoose.Schema({
  from: {
    type: String,
    required: true,
    trim: true,
  },
  to: {
    type: String,
    required: true,
    trim: true,
  },

  departureAt: {
    type: Date,
    required: true,
  },

  arrivalAt: {
    type: Date,
    required: true,
  },

  totalDuration: {
    type: Number, // in minutes
  },

  pricePerSeat: {
    type: Number,
    required: true,
    min: 0,
  },

  totalSeats: {
    type: Number,
    required: true,
    min: 1,
  },

  addedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },

}, {
  timestamps: true,
});

// Agar arrivalAt diya gaya ho to duration auto-calc ho jaye
tripSchema.pre('save', function (next) {
  if (this.arrivalAt && this.departureAt) {
    const diffMs = this.arrivalAt - this.departureAt;
    this.totalDuration = Math.round(diffMs / (1000 * 60)); // in minutes
  }
  next();
});

const Trip = mongoose.model('Trip', tripSchema);
export default Trip;
