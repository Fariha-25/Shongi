import { cpSync, rmSync } from 'node:fs';

rmSync('public', { recursive: true, force: true });
cpSync('frontend', 'public/app', { recursive: true });
