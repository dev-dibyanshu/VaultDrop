const express = require('express');
const session = require('express-session');
const multer = require('multer');
const path = require('path');
const { config, validateConfig, checkDiskSpace } = require('./config');
const { requireAuth, login, logout, checkAuth } = require('./auth');
const { 
  listFiles, 
  createFolder, 
  initUpload, 
  uploadChunk, 
  cancelUpload,
  downloadFile 
} = require('./uploads');

// Validate configuration before starting
validateConfig();

const app = express();

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Session configuration
app.use(session({
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production' // HTTPS only in production
  }
}));

// Multer for handling multipart uploads (chunks)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: (config.chunkSizeMB + 5) * 1024 * 1024, // Add 5MB overhead for multipart
    fieldSize: (config.chunkSizeMB + 5) * 1024 * 1024
  }
});

// Serve static files
app.use(express.static('public'));

// Auth routes
app.post('/api/login', login);
app.post('/api/logout', requireAuth, logout);
app.get('/api/auth/check', checkAuth);

// File management routes (all require auth)
app.get('/api/files', requireAuth, listFiles);
app.post('/api/folder', requireAuth, createFolder);
app.post('/api/upload/init', requireAuth, initUpload);
app.post('/api/upload/:uploadId/chunk', requireAuth, upload.single('chunk'), uploadChunk);
app.delete('/api/upload/:uploadId', requireAuth, cancelUpload);
app.get('/api/download', requireAuth, downloadFile);

// Health check
app.get('/api/health', (req, res) => {
  const freeGB = checkDiskSpace();
  res.json({ 
    status: 'ok',
    diskSpaceGB: freeGB ? freeGB.toFixed(2) : 'unknown'
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(config.port, config.host, () => {
  console.log('\n🚀 File Upload Server Started');
  console.log(`   URL: http://${config.host}:${config.port}`);
  console.log(`   Storage: ${config.storagePath}`);
  console.log(`   Max file size: ${config.maxFileSizeGB} GB`);
  console.log(`   Chunk size: ${config.chunkSizeMB} MB`);
  
  const freeGB = checkDiskSpace();
  if (freeGB) {
    console.log(`   Free space: ${freeGB.toFixed(2)} GB`);
  }
  
  console.log('\n   Access via Tailscale IP on port', config.port);
  console.log('   Press Ctrl+C to stop\n');
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('\n⏹  Shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('\n⏹  Shutting down gracefully...');
  process.exit(0);
});
