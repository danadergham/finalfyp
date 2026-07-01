import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extractIdCardData } from '../services/ocr.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { httpError } from '../utils/httpError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ocrRouter = Router();

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'id-card-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max
  },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|bmp|webp|tiff/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    }

    cb(new Error('Only image files are allowed'));
  }
});

// POST /api/ocr/extract-id - Extract data from ID card image
ocrRouter.post('/extract-id', upload.single('idCard'), asyncHandler(async (req, res) => {
  if (!req.file) {
    throw httpError(400, 'NO_FILE', 'No image file uploaded.');
  }

  try {
    const extractedData = await extractIdCardData(req.file.path);

    // Clean up uploaded file after processing
    fs.unlink(req.file.path, (err) => {
      if (err) console.error('Failed to delete uploaded file:', err);
    });

    res.json({
      success: true,
      data: extractedData
    });
  } catch (error) {
    // Clean up uploaded file on error
    if (req.file?.path) {
      fs.unlink(req.file.path, (err) => {
        if (err) console.error('Failed to delete uploaded file:', err);
      });
    }

    throw error;
  }
}));

// POST /api/ocr/verify-name - Verify English name matches Arabic OCR name
ocrRouter.post('/verify-name', asyncHandler(async (req, res) => {
  const { nameAr, nameEn } = req.body;

  if (!nameAr || !nameEn) {
    throw httpError(400, 'MISSING_FIELDS', 'Both Arabic and English names are required.');
  }

  const scriptPath = path.join(__dirname, '../utils/name_verifier.py');
  const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';

  const inputJson = JSON.stringify({ nameAr, nameEn });

  const result = await new Promise((resolve, reject) => {
    const proc = spawn(pythonCmd, [scriptPath], { env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => { stdout += data.toString('utf-8'); });
    proc.stderr.on('data', (data) => { stderr += data.toString('utf-8'); });

    proc.stdin.write(inputJson, 'utf-8');
    proc.stdin.end();

    proc.on('close', (code) => {
      if (code !== 0) {
        console.error('Name verifier stderr:', stderr);
        reject(httpError(500, 'VERIFY_ERROR', 'Name verification failed.'));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        reject(httpError(500, 'VERIFY_PARSE_ERROR', 'Failed to parse verification result.'));
      }
    });

    proc.on('error', (err) => {
      console.error('Failed to start name verifier:', err);
      reject(httpError(500, 'VERIFY_PROCESS_ERROR', 'Name verification service unavailable.'));
    });
  });

  res.json(result);
}));
