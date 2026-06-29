import { spawn } from 'child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { httpError } from '../utils/httpError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Process ID card image using Python OCR script
 * @param {string} imagePath - Path to the uploaded image
 * @returns {Promise<object>} Extracted data
 */
export function extractIdCardData(imagePath) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(__dirname, '../utils/ocr_extractor.py');

    // Use python3 or python depending on system
    const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';

    const pythonProcess = spawn(pythonCmd, [scriptPath, imagePath]);

    let stdout = '';
    let stderr = '';

    pythonProcess.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    pythonProcess.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    pythonProcess.on('close', (code, signal) => {
      if (code !== 0) {
        console.error('OCR exit code:', code, '| signal:', signal);
        console.error('OCR stderr:', stderr);
        console.error('OCR stdout:', stdout);

        // Python may have printed a JSON error to stdout even on non-zero exit
        try {
          const result = JSON.parse(stdout);
          if (result.error) {
            reject(httpError(400, 'OCR_FAILED', result.error));
            return;
          }
        } catch (_) {}

        reject(httpError(500, 'OCR_ERROR', stderr || 'Failed to process ID card image.'));
        return;
      }

      try {
        const result = JSON.parse(stdout);

        if (result.error) {
          reject(httpError(400, 'OCR_FAILED', result.error));
          return;
        }

        resolve(result);
      } catch (err) {
        console.error('Failed to parse OCR output:', stdout, err);
        reject(httpError(500, 'OCR_PARSE_ERROR', 'Failed to parse OCR results.'));
      }
    });

    pythonProcess.on('error', (err) => {
      console.error('Failed to start Python process:', err);
      reject(httpError(500, 'OCR_PROCESS_ERROR', 'Failed to start OCR service. Ensure Python and pytesseract are installed.'));
    });
  });
}
