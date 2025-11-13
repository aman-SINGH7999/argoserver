import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDB } from './db.js';
import authRoutes from './routes/auth.js';
import tripRoutes from './routes/trip.js';


dotenv.config();
const app = express();

app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000' 
}));

app.use(express.json());

connectDB();

app.use('/api/auth', authRoutes);
app.use('/api/trips', tripRoutes);
app.get('/', (req, res) => res.send('Server running'));


const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
