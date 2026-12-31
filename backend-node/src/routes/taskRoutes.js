import express from 'express';
import Employee from '../models/Employee.js';
import Task from '../models/Task.js';
import crypto from 'crypto';

import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// 1. Fetch employees from MongoDB & ask Java microservice for the best match
router.post('/suggest', protect, async (req, res) => {
  try {
    const { title, product } = req.body;
    if (!title || !product) {
      return res.status(400).json({ error: 'Title and product are required' });
    }

    const employees = await Employee.find();
    const payload = {
      title,
      product,
      employees: employees.map((e) => ({
        id: e._id.toString(),
        name: e.name,
        product: e.product,
        activeTasks: e.activeTasks
      }))
    };

    // Generate W3C Trace Context header: 00-<traceId>-<parentSpanId>-01
    const traceId = crypto.randomBytes(16).toString('hex');
    const parentSpanId = crypto.randomBytes(8).toString('hex');
    const traceparent = `00-${traceId}-${parentSpanId}-01`;

    console.log(`[Node Trace] Propagating traceparent=${traceparent}`);

    const javaRes = await fetch(`${process.env.JAVA_SERVICE_URL}/api/suggest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'traceparent': traceparent
      },
      body: JSON.stringify(payload)
    });

    if (!javaRes.ok) {
      throw new Error(`Java service returned ${javaRes.status}`);
    }

    const suggestion = await javaRes.json();
    res.setHeader('X-Trace-Id', traceId);
    res.json({ ...suggestion, traceId });
  } catch (err) {
    res.status(502).json({ error: `Failed to reach Java AI service: ${err.message}` });
  }
});


// 2. Assign a task & increment employee's activeTasks
router.post('/', protect, async (req, res) => {
  try {
    const { title, product, employeeId } = req.body;
    if (!title || !product || !employeeId) {
      return res.status(400).json({ error: 'Title, product, and employeeId are required' });
    }

    const task = await Task.create({ title, product, assignedTo: employeeId });
    await Employee.findByIdAndUpdate(employeeId, { $inc: { activeTasks: 1 } });

    const populated = await task.populate('assignedTo', 'name product activeTasks');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. List all tasks
router.get('/', protect, async (_req, res) => {
  try {
    const tasks = await Task.find().populate('assignedTo', 'name product').sort({ createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Mark task completed & decrement employee's activeTasks
router.patch('/:id/complete', protect, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    if (task.status !== 'Completed') {
      task.status = 'Completed';
      await task.save();
      await Employee.findByIdAndUpdate(task.assignedTo, { $inc: { activeTasks: -1 } });
    }

    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
