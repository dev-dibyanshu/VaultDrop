#!/usr/bin/env node

const bcrypt = require('bcrypt');
const crypto = require('crypto');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('\n🔐 Generate Credentials for File Upload Server\n');

rl.question('Enter password: ', (password) => {
  if (!password || password.length < 8) {
    console.log('\n❌ Password must be at least 8 characters\n');
    rl.close();
    return;
  }

  console.log('\nGenerating...\n');

  const passwordHash = bcrypt.hashSync(password, 10);
  const sessionSecret = crypto.randomBytes(32).toString('hex');

  console.log('✓ Credentials generated!\n');
  console.log('Add these to your .env file:\n');
  console.log('PASSWORD_HASH=' + passwordHash);
  console.log('SESSION_SECRET=' + sessionSecret);
  console.log('\n');

  rl.close();
});
