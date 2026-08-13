require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const { connectRedis } = require('./config/redis');
const rateLimiter = require('./middleware/rateLimiter');
const urlRoutes = require('./routes/url');

const app = express();
app.use(cors());
app.use(express.json());

// Rate limit only the write endpoint — redirects (GET /:shortCode) stay
// unlimited since that's meant to be hit by anyone clicking the link.
app.use('/api/shorten', rateLimiter({ windowMs: 60_000, maxRequests: 10 }));

app.use('/', urlRoutes);

app.get('/health', (req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();
  await connectRedis();
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

start();