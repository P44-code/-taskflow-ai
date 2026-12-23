import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Employee from '../models/Employee.js';

export async function seedDatabase() {
  const userCount = await User.countDocuments();
  if (userCount === 0) {
    const passwordHash = await bcrypt.hash('admin123', 10);
    await User.create({
      name: 'Engineering Manager',
      email: 'manager@taskflow.ai',
      passwordHash
    });
    console.log('Seeded manager login: manager@taskflow.ai / admin123');
  }

  const empCount = await Employee.countDocuments();
  if (empCount === 0) {
    await Employee.insertMany([
      { name: 'Aarav Sharma', product: 'OpenTelemetry', activeTasks: 3 },
      { name: 'Priya Patel', product: 'OpenTelemetry', activeTasks: 1 },
      { name: 'Rohan Das', product: 'Billing', activeTasks: 0 },
      { name: 'Ananya Nair', product: 'Core API', activeTasks: 2 }
    ]);
    console.log('Seeded 4 initial employees');
  }
}
