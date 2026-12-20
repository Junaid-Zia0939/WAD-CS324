require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });

const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/student');
const employerRoutes = require('./routes/employer');
const internshipRoutes = require('./routes/internships');
const adminRoutes = require('./routes/admin');
const aiRoutes = require('./routes/ai');
const cronRoutes = require('./routes/cron');

const app = express();
const publicRoot = __dirname;

app.use(express.json({ limit: '3mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));

app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/employer', employerRoutes);
app.use('/api/internships', internshipRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/cron', cronRoutes);

// The existing A1–A3 pages remain the public frontend during the migration.
app.use(express.static(publicRoot));

app.get('/api/health', (request, response) => {
  response.json({ status: 'ok', service: 'InternshipSeekers API' });
});

app.get('/api', (request, response) => {
  response.json({
    name: 'InternshipSeekers API',
    status: 'foundation',
    message: 'API routes will be added in the next implementation steps.'
  });
});

// Express 5 catches rejected async route handlers; this handler keeps errors
// returned to clients predictable without exposing stack traces in production.
app.use((error, request, response, next) => {
  console.error(error);
  if (response.headersSent) return next(error);
  response.status(error.status || 500).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : error.message
  });
});

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`InternshipSeekers is running at http://localhost:${port}`);
  });
}

module.exports = app;
