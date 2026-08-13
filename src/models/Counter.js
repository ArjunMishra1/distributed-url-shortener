const mongoose = require('mongoose');

// A single document that holds the next available integer ID.
// findOneAndUpdate with $inc is atomic in MongoDB, so concurrent requests
// never get the same counter value — this is what avoids collisions
// without needing a distributed lock.
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true }, // e.g. 'urlCounter'
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.model('Counter', counterSchema);

async function getNextSequence(name) {
  const counter = await Counter.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return counter.seq;
}

module.exports = { Counter, getNextSequence };