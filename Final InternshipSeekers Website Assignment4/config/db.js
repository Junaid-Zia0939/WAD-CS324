const mongoose = require('mongoose');

// Keep the connection promise between serverless invocations so simultaneous
// requests share one connection attempt instead of opening duplicate sockets.
let cachedConnection = null;
let cachedConnectionPromise = null;

async function connectDB() {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not configured. Add it to your local .env or deployment environment.');
  }

  if (!cachedConnectionPromise) {
    cachedConnectionPromise = mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000
    }).then((connection) => {
      cachedConnection = connection;
      return connection;
    }).catch((error) => {
      // Permit a later request to retry after a transient connection failure.
      cachedConnectionPromise = null;
      throw error;
    });
  }

  return cachedConnectionPromise;
}

module.exports = connectDB;
