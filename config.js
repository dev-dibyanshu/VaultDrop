const fs = require('fs');
const path = require('path');

// Load environment variables
require('dotenv').config();

const config = {
  port: process.env.PORT || 8080,
  host: process.env.HOST || '0.0.0.0',
  storagePath: process.env.STORAGE_PATH,
  username: process.env.USERNAME,
  passwordHash: process.env.PASSWORD_HASH,
  sessionSecret: process.env.SESSION_SECRET,
  maxFileSizeGB: parseInt(process.env.MAX_FILE_SIZE_GB) || 50,
  maxConcurrentUploads: parseInt(process.env.MAX_CONCURRENT_UPLOADS) || 3,
  chunkSizeMB: parseInt(process.env.CHUNK_SIZE_MB) || 10,
  allowedExtensions: process.env.ALLOWED_EXTENSIONS 
    ? process.env.ALLOWED_EXTENSIONS.split(',').map(ext => ext.trim().toLowerCase())
    : null
};

// Validation
function validateConfig() {
  const errors = [];

  if (!config.storagePath) {
    errors.push('STORAGE_PATH is required in .env file');
  } else if (!fs.existsSync(config.storagePath)) {
    errors.push(`STORAGE_PATH does not exist: ${config.storagePath}`);
  } else if (!fs.statSync(config.storagePath).isDirectory()) {
    errors.push(`STORAGE_PATH is not a directory: ${config.storagePath}`);
  }

  if (!config.username) {
    errors.push('USERNAME is required in .env file');
  }

  if (!config.passwordHash) {
    errors.push('PASSWORD_HASH is required in .env file');
  }

  if (!config.sessionSecret || config.sessionSecret.length < 32) {
    errors.push('SESSION_SECRET must be at least 32 characters');
  }

  if (errors.length > 0) {
    console.error('\n❌ Configuration errors:');
    errors.forEach(err => console.error(`  - ${err}`));
    console.error('\nPlease check your .env file\n');
    process.exit(1);
  }
}

// Check disk space
function checkDiskSpace() {
  try {
    const stats = fs.statfsSync(config.storagePath);
    const freeGB = (stats.bavail * stats.bsize) / (1024 ** 3);
    
    if (freeGB < 10) {
      console.warn(`⚠️  Low disk space: ${freeGB.toFixed(2)} GB remaining`);
    }
    
    return freeGB;
  } catch (err) {
    console.error('Failed to check disk space:', err.message);
    return null;
  }
}

module.exports = { config, validateConfig, checkDiskSpace };
