import mongoose from 'mongoose';

const employeeSchema = new mongoose.Schema({
  name: { type: String, required: true },
  product: { type: String, required: true },
  activeTasks: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model('Employee', employeeSchema);
