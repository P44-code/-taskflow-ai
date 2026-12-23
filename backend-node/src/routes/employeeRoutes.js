import express from 'express';
import Employee from '../models/Employee.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// Get all employees sorted by least active tasks first
router.get('/', protect, async (_req, res) => {
  try {
    const employees = await Employee.find().sort({ activeTasks: 1 });
    res.json(employees);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add a new employee
router.post('/', protect, async (req, res) => {
  try {
    const { name, product } = req.body;
    if (!name || !product) {
      return res.status(400).json({ error: 'Name and product are required' });
    }
    const employee = await Employee.create({ name, product, activeTasks: 0 });
    res.status(201).json(employee);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Modify a team member (name, product, or activeTasks)
router.put('/:id', protect, async (req, res) => {
  try {
    const { name, product, activeTasks } = req.body;
    const updated = await Employee.findByIdAndUpdate(
      req.params.id,
      { name, product, activeTasks },
      { new: true, runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a team member
router.delete('/:id', protect, async (req, res) => {
  try {
    const deleted = await Employee.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json({ message: 'Employee removed successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
