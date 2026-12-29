import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import { connectDB } from './db/connectDB.js';
import { seedDatabase } from './config/seed.js';
import authRoutes from './routes/authRoutes.js';
import employeeRoutes from './routes/employeeRoutes.js';
import taskRoutes from './routes/taskRoutes.js';


dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;

app.get('/', (req, res) => {
  res.json({ status: 'TaskFlow Node Backend Running' });
});



app.use('/api/auth', authRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/tasks', taskRoutes);


connectDB().then(async () => {
  console.log('Running seedDatabase...');
  await seedDatabase();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
});

