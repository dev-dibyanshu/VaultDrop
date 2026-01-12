const fs = require('fs');
const path = require('path');
const { config, checkDiskSpace } = require('./config');

// Track active uploads
const activeUploads = new Map();

// Sanitize filename to prevent path traversal
function sanitizeFilename(filename) {
  return filename.replace(/[^a-zA-Z0-9._-]/g, '_');
}

// Sanitize path to prevent traversal attacks
function sanitizePath(userPath) {
  const normalized = path.normalize(userPath).replace(/^(\.\.(\/|\\|$))+/, '');
  return normalized;
}

// Get full storage path
function getStoragePath(relativePath = '') {
  const sanitized = sanitizePath(relativePath);
  return path.join(config.storagePath, sanitized);
}

// List files and folders
function listFiles(req, res) {
  try {
    const relativePath = req.query.path || '';
    const fullPath = getStoragePath(relativePath);

    // Security check
    if (!fullPath.startsWith(config.storagePath)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Path not found' });
    }

    const items = fs.readdirSync(fullPath).map(name => {
      const itemPath = path.join(fullPath, name);
      const stats = fs.statSync(itemPath);
      
      return {
        name,
        isDirectory: stats.isDirectory(),
        size: stats.size,
        modified: stats.mtime,
        path: path.join(relativePath, name)
      };
    });

    res.json({ items, currentPath: relativePath });
  } catch (err) {
    console.error('List files error:', err);
    res.status(500).json({ error: 'Failed to list files' });
  }
}

// Create folder
function createFolder(req, res) {
  try {
    const { folderPath, name } = req.body;
    
    if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
      return res.status(400).json({ error: 'Invalid folder name' });
    }

    const fullPath = getStoragePath(path.join(folderPath || '', name));

    // Security check
    if (!fullPath.startsWith(config.storagePath)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (fs.existsSync(fullPath)) {
      return res.status(409).json({ error: 'Folder already exists' });
    }

    fs.mkdirSync(fullPath, { recursive: true });
    console.log(`✓ Folder created: ${fullPath}`);
    
    res.json({ success: true });
  } catch (err) {
    console.error('Create folder error:', err);
    res.status(500).json({ error: 'Failed to create folder' });
  }
}

// Initialize chunked upload
function initUpload(req, res) {
  try {
    const { filename, totalSize, folderPath } = req.body;

    // Check concurrent uploads limit
    if (activeUploads.size >= config.maxConcurrentUploads) {
      return res.status(429).json({ error: 'Too many concurrent uploads' });
    }

    // Check file size
    const maxBytes = config.maxFileSizeGB * 1024 * 1024 * 1024;
    if (totalSize > maxBytes) {
      return res.status(413).json({ error: `File too large. Max: ${config.maxFileSizeGB}GB` });
    }

    // Check file extension
    if (config.allowedExtensions) {
      const ext = path.extname(filename).toLowerCase();
      if (!config.allowedExtensions.includes(ext)) {
        return res.status(400).json({ error: `File type not allowed: ${ext}` });
      }
    }

    // Check disk space
    const freeGB = checkDiskSpace();
    const requiredGB = totalSize / (1024 ** 3);
    if (freeGB && freeGB < requiredGB + 5) {
      return res.status(507).json({ error: 'Insufficient disk space' });
    }

    const sanitized = sanitizeFilename(filename);
    const targetPath = getStoragePath(path.join(folderPath || '', sanitized));

    // Security check
    if (!targetPath.startsWith(config.storagePath)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Check if file exists
    if (fs.existsSync(targetPath)) {
      return res.status(409).json({ error: 'File already exists' });
    }

    const uploadId = Date.now().toString(36) + Math.random().toString(36).substr(2);
    
    activeUploads.set(uploadId, {
      filename: sanitized,
      targetPath,
      totalSize,
      uploadedSize: 0,
      startTime: Date.now()
    });

    console.log(`→ Upload started: ${sanitized} (${(totalSize / 1024 / 1024).toFixed(2)} MB)`);

    res.json({ uploadId, filename: sanitized });
  } catch (err) {
    console.error('Init upload error:', err);
    res.status(500).json({ error: 'Failed to initialize upload' });
  }
}

// Handle chunk upload
function uploadChunk(req, res) {
  try {
    const { uploadId } = req.params;
    const upload = activeUploads.get(uploadId);

    if (!upload) {
      return res.status(404).json({ error: 'Upload not found' });
    }

    const chunk = req.file.buffer;
    
    // Append chunk to file
    fs.appendFileSync(upload.targetPath, chunk);
    upload.uploadedSize += chunk.length;

    const progress = (upload.uploadedSize / upload.totalSize) * 100;

    // Check if complete
    if (upload.uploadedSize >= upload.totalSize) {
      const duration = (Date.now() - upload.startTime) / 1000;
      console.log(`✓ Upload complete: ${upload.filename} (${duration.toFixed(1)}s)`);
      activeUploads.delete(uploadId);
      
      return res.json({ 
        complete: true, 
        progress: 100,
        uploadedSize: upload.uploadedSize 
      });
    }

    res.json({ 
      complete: false, 
      progress: progress.toFixed(2),
      uploadedSize: upload.uploadedSize 
    });
  } catch (err) {
    console.error('Upload chunk error:', err);
    
    // Clean up on error
    const upload = activeUploads.get(req.params.uploadId);
    if (upload && fs.existsSync(upload.targetPath)) {
      fs.unlinkSync(upload.targetPath);
    }
    activeUploads.delete(req.params.uploadId);
    
    res.status(500).json({ error: 'Upload failed' });
  }
}

// Cancel upload
function cancelUpload(req, res) {
  try {
    const { uploadId } = req.params;
    const upload = activeUploads.get(uploadId);

    if (!upload) {
      return res.status(404).json({ error: 'Upload not found' });
    }

    // Delete partial file
    if (fs.existsSync(upload.targetPath)) {
      fs.unlinkSync(upload.targetPath);
    }

    activeUploads.delete(uploadId);
    console.log(`✗ Upload cancelled: ${upload.filename}`);

    res.json({ success: true });
  } catch (err) {
    console.error('Cancel upload error:', err);
    res.status(500).json({ error: 'Failed to cancel upload' });
  }
}

// Download file
function downloadFile(req, res) {
  try {
    const filePath = req.query.path;
    if (!filePath) {
      return res.status(400).json({ error: 'File path required' });
    }

    const fullPath = getStoragePath(filePath);

    // Security check
    if (!fullPath.startsWith(config.storagePath)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    const stats = fs.statSync(fullPath);
    if (stats.isDirectory()) {
      return res.status(400).json({ error: 'Cannot download directory' });
    }

    console.log(`↓ Download: ${path.basename(fullPath)}`);
    res.download(fullPath);
  } catch (err) {
    console.error('Download error:', err);
    res.status(500).json({ error: 'Download failed' });
  }
}

module.exports = {
  listFiles,
  createFolder,
  initUpload,
  uploadChunk,
  cancelUpload,
  downloadFile
};
