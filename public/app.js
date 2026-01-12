// State
let currentPath = '';
let sortBy = 'name';
let sortAsc = true;
let activeUploads = new Map();

// Check auth on load
async function checkAuth() {
  try {
    const res = await fetch('/api/auth/check');
    const data = await res.json();
    
    if (!data.authenticated) {
      window.location.href = '/login.html';
      return false;
    }
    
    document.getElementById('username').textContent = data.username;
    return true;
  } catch (err) {
    window.location.href = '/login.html';
    return false;
  }
}

// Initialize
async function init() {
  const authenticated = await checkAuth();
  if (!authenticated) return;

  setupEventListeners();
  loadFiles();
}

// Event listeners
function setupEventListeners() {
  const uploadZone = document.getElementById('uploadZone');
  const fileInput = document.getElementById('fileInput');

  // Upload zone click
  uploadZone.addEventListener('click', () => fileInput.click());

  // File input change
  fileInput.addEventListener('change', (e) => {
    handleFiles(Array.from(e.target.files));
    fileInput.value = '';
  });

  // Drag and drop
  uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('drag-over');
  });

  uploadZone.addEventListener('dragleave', () => {
    uploadZone.classList.remove('drag-over');
  });

  uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('drag-over');
    handleFiles(Array.from(e.dataTransfer.files));
  });

  // Logout
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/login.html';
  });

  // New folder
  document.getElementById('newFolderBtn').addEventListener('click', createFolder);

  // Sort buttons
  document.querySelectorAll('.sort-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const newSort = btn.dataset.sort;
      if (sortBy === newSort) {
        sortAsc = !sortAsc;
      } else {
        sortBy = newSort;
        sortAsc = true;
      }
      loadFiles();
    });
  });
}

// Load files
async function loadFiles() {
  try {
    const res = await fetch(`/api/files?path=${encodeURIComponent(currentPath)}`);
    const data = await res.json();

    if (!res.ok) {
      alert(data.error);
      return;
    }

    renderBreadcrumb(data.currentPath);
    renderFiles(data.items);
  } catch (err) {
    alert('Failed to load files');
  }
}

// Render breadcrumb
function renderBreadcrumb(path) {
  const breadcrumb = document.getElementById('breadcrumb');
  const parts = path ? path.split('/').filter(p => p) : [];
  
  let html = '<a href="#" data-path="">Home</a>';
  let accumulated = '';
  
  parts.forEach(part => {
    accumulated += (accumulated ? '/' : '') + part;
    html += ` / <a href="#" data-path="${accumulated}">${part}</a>`;
  });
  
  breadcrumb.innerHTML = html;
  
  breadcrumb.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      currentPath = link.dataset.path;
      loadFiles();
    });
  });
}

// Render files
function renderFiles(items) {
  const fileList = document.getElementById('fileList');
  
  // Sort items
  items.sort((a, b) => {
    let aVal, bVal;
    
    if (sortBy === 'name') {
      aVal = a.name.toLowerCase();
      bVal = b.name.toLowerCase();
    } else if (sortBy === 'size') {
      aVal = a.size;
      bVal = b.size;
    } else if (sortBy === 'modified') {
      aVal = new Date(a.modified);
      bVal = new Date(b.modified);
    }
    
    if (aVal < bVal) return sortAsc ? -1 : 1;
    if (aVal > bVal) return sortAsc ? 1 : -1;
    return 0;
  });
  
  // Folders first
  items.sort((a, b) => {
    if (a.isDirectory && !b.isDirectory) return -1;
    if (!a.isDirectory && b.isDirectory) return 1;
    return 0;
  });
  
  if (items.length === 0) {
    fileList.innerHTML = '<div style="padding: 40px; text-align: center; color: #999;">No files yet</div>';
    return;
  }
  
  fileList.innerHTML = items.map(item => {
    const icon = item.isDirectory ? '📁' : '📄';
    const size = item.isDirectory ? '-' : formatSize(item.size);
    const date = new Date(item.modified).toLocaleDateString();
    
    return `
      <div class="file-item" data-path="${item.path}" data-is-dir="${item.isDirectory}">
        <div class="file-name">
          <span class="file-icon">${icon}</span>
          <span>${item.name}</span>
        </div>
        <div class="file-size">${size}</div>
        <div class="file-date">${date}</div>
        <div class="file-actions">
          ${!item.isDirectory ? '<button class="btn-small download-btn">Download</button>' : ''}
        </div>
      </div>
    `;
  }).join('');
  
  // Add click handlers
  fileList.querySelectorAll('.file-item').forEach(item => {
    const isDir = item.dataset.isDir === 'true';
    const path = item.dataset.path;
    
    if (isDir) {
      item.addEventListener('click', () => {
        currentPath = path;
        loadFiles();
      });
    }
    
    const downloadBtn = item.querySelector('.download-btn');
    if (downloadBtn) {
      downloadBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        downloadFile(path);
      });
    }
  });
}

// Format file size
function formatSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

// Create folder
async function createFolder() {
  const name = prompt('Folder name:');
  if (!name) return;
  
  try {
    const res = await fetch('/api/folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderPath: currentPath, name })
    });
    
    const data = await res.json();
    
    if (res.ok) {
      loadFiles();
    } else {
      alert(data.error);
    }
  } catch (err) {
    alert('Failed to create folder');
  }
}

// Handle file uploads
function handleFiles(files) {
  files.forEach(file => uploadFile(file));
}

// Upload single file
async function uploadFile(file) {
  const uploadId = Date.now().toString(36) + Math.random().toString(36).substr(2);
  
  // Create upload UI
  const uploadItem = createUploadItem(uploadId, file.name, file.size);
  document.getElementById('uploadQueue').appendChild(uploadItem);
  
  try {
    // Initialize upload
    const initRes = await fetch('/api/upload/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        totalSize: file.size,
        folderPath: currentPath
      })
    });
    
    const initData = await initRes.json();
    
    if (!initRes.ok) {
      throw new Error(initData.error);
    }
    
    const serverUploadId = initData.uploadId;
    
    // Upload in chunks
    const chunkSize = 10 * 1024 * 1024; // 10MB
    let offset = 0;
    
    while (offset < file.size) {
      const chunk = file.slice(offset, offset + chunkSize);
      const formData = new FormData();
      formData.append('chunk', chunk);
      
      const chunkRes = await fetch(`/api/upload/${serverUploadId}/chunk`, {
        method: 'POST',
        body: formData
      });
      
      const chunkData = await chunkRes.json();
      
      if (!chunkRes.ok) {
        throw new Error(chunkData.error);
      }
      
      offset += chunk.size;
      
      // Update progress
      updateUploadProgress(uploadId, chunkData.progress, chunkData.uploadedSize, file.size);
      
      if (chunkData.complete) {
        completeUpload(uploadId);
        loadFiles();
        break;
      }
    }
  } catch (err) {
    failUpload(uploadId, err.message);
  }
}

// Create upload item UI
function createUploadItem(uploadId, filename, totalSize) {
  const div = document.createElement('div');
  div.className = 'upload-item';
  div.id = `upload-${uploadId}`;
  div.innerHTML = `
    <div class="upload-header">
      <div class="upload-filename">${filename}</div>
      <span class="upload-status status-uploading">Uploading</span>
    </div>
    <div class="progress-bar">
      <div class="progress-fill" style="width: 0%"></div>
    </div>
    <div class="upload-info">
      <span class="upload-progress">0%</span>
      <span class="upload-size">0 / ${formatSize(totalSize)}</span>
    </div>
  `;
  return div;
}

// Update upload progress
function updateUploadProgress(uploadId, progress, uploaded, total) {
  const item = document.getElementById(`upload-${uploadId}`);
  if (!item) return;
  
  item.querySelector('.progress-fill').style.width = progress + '%';
  item.querySelector('.upload-progress').textContent = progress + '%';
  item.querySelector('.upload-size').textContent = `${formatSize(uploaded)} / ${formatSize(total)}`;
}

// Complete upload
function completeUpload(uploadId) {
  const item = document.getElementById(`upload-${uploadId}`);
  if (!item) return;
  
  const status = item.querySelector('.upload-status');
  status.textContent = 'Complete';
  status.className = 'upload-status status-complete';
  
  setTimeout(() => item.remove(), 3000);
}

// Fail upload
function failUpload(uploadId, error) {
  const item = document.getElementById(`upload-${uploadId}`);
  if (!item) return;
  
  const status = item.querySelector('.upload-status');
  status.textContent = 'Failed: ' + error;
  status.className = 'upload-status status-failed';
}

// Download file
function downloadFile(path) {
  window.location.href = `/api/download?path=${encodeURIComponent(path)}`;
}

// Start app
init();
