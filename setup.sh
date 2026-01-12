#!/bin/bash

echo "🚀 File Upload Server Setup"
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js not found. Please install Node.js 16+ first."
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
    echo "❌ Node.js version must be 16 or higher. Current: $(node -v)"
    exit 1
fi

echo "✓ Node.js $(node -v) found"

# Install dependencies
echo ""
echo "Installing dependencies..."
npm install

if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies"
    exit 1
fi

echo "✓ Dependencies installed"

# Check for .env
if [ ! -f .env ]; then
    echo ""
    echo "⚠️  No .env file found"
    echo ""
    read -p "Create .env file now? (y/n) " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        cp .env.example .env
        echo "✓ Created .env file"
        echo ""
        echo "📝 Please edit .env file with your settings:"
        echo "   1. Set STORAGE_PATH to your external SSD mount"
        echo "   2. Generate password hash:"
        echo "      node -e \"console.log(require('bcrypt').hashSync('your-password', 10))\""
        echo "   3. Generate SESSION_SECRET:"
        echo "      node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
        echo ""
        echo "Then run: npm start"
    fi
else
    echo "✓ .env file exists"
    echo ""
    echo "Ready to start! Run: npm start"
fi

echo ""
echo "📖 See README.md for detailed instructions"
