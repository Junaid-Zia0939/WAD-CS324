const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const readline = require('node:readline/promises');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Company = require('../models/Company');
const Admin = require('../models/Admin');

async function readHidden(terminal, prompt) {
  if (!process.stdin.isTTY) {
    throw new Error('Run this command in an interactive terminal to enter the admin password securely.');
  }

  const writeOutput = terminal._writeToOutput;
  let promptShown = false;
  let characterCount = 0;
  terminal._writeToOutput = (text) => {
    if (!promptShown) {
      process.stdout.write(text);
      promptShown = true;
      return;
    }
    const backspaces = (text.match(/[\b\u007f]/g) || []).length;
    if (backspaces) {
      const removeCount = Math.min(backspaces, characterCount);
      if (removeCount) process.stdout.write('\b \b'.repeat(removeCount));
      characterCount -= removeCount;
    }
    const typedText = text.replace(/[\r\n\b\u007f]/g, '');
    if (typedText) {
      const addedCount = [...typedText].length;
      process.stdout.write('*'.repeat(addedCount));
      characterCount += addedCount;
    }
  };
  try {
    const password = await terminal.question(prompt);
    process.stdout.write('\n');
    return password;
  } finally {
    terminal._writeToOutput = writeOutput;
  }
}

async function main() {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const email = (await terminal.question('Admin email: ')).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');

    const firstName = (await terminal.question('First name: ')).trim();
    const lastName = (await terminal.question('Last name: ')).trim();
    if (!firstName || firstName.length > 40 || !lastName || lastName.length > 40) {
      throw new Error('First and last name are required (maximum 40 characters each).');
    }

    const password = await readHidden(terminal, 'Password (8–128 characters; * shown while typing): ');
    if (password.length < 8 || password.length > 128) throw new Error('Password must be 8–128 characters.');

    await connectDB();
    if (await Admin.exists({ email }) || await Company.exists({ email })) {
      throw new Error('An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await Admin.create({
      fullName: `${firstName} ${lastName}`,
      email,
      passwordHash,
    });
    console.log(`Independent admin account created for ${email}. Sign in at /pages/html/admin-login.html.`);
  } finally {
    terminal.close();
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(error.message || 'Could not create the admin account.');
  process.exitCode = 1;
});
