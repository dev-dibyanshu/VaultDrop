const bcrypt = require('bcrypt');
const { config } = require('./config');

// Middleware to check if user is authenticated
function requireAuth(req, res, next) {
  if (req.session && req.session.authenticated) {
    return next();
  }
  res.status(401).json({ error: 'Authentication required' });
}

// Login handler
async function login(req, res) {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  try {
    // Check username
    if (username !== config.username) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const match = await bcrypt.compare(password, config.passwordHash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Set session
    req.session.authenticated = true;
    req.session.username = username;

    console.log(`✓ User logged in: ${username}`);
    res.json({ success: true });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
}

// Logout handler
function logout(req, res) {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      return res.status(500).json({ error: 'Logout failed' });
    }
    res.json({ success: true });
  });
}

// Check auth status
function checkAuth(req, res) {
  if (req.session && req.session.authenticated) {
    res.json({ authenticated: true, username: req.session.username });
  } else {
    res.json({ authenticated: false });
  }
}

module.exports = { requireAuth, login, logout, checkAuth };
