const express = require('express');
const multer = require('multer');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');
const { PDFDocument } = require('pdf-lib');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

const app = express();
const port = 3000;

// --- Setup ---
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve the frontend files
const frontendPath = path.join(__dirname, '../frontend');
app.use(express.static(frontendPath));

// Ensure directories exist
const uploadsDir = path.join(__dirname, 'uploads');
const outputDir = path.join(__dirname, 'output');
fs.mkdirSync(uploadsDir, { recursive: true });
fs.mkdirSync(outputDir, { recursive: true });

// Multer setup for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  },
});
const upload = multer({ storage: storage });

// --- API Endpoints ---

/**
 * Endpoint to read names from an uploaded Excel file.
 * This is used by the frontend to power the "Preview All" feature.
 */
app.post('/upload-names', upload.single('guestList'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).send('No guest list file uploaded.');
    }

    const workbook = xlsx.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    // Convert sheet to JSON, assuming names are in the first column (header: 1)
    const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });

    // Extract names from the first column, filtering out empty cells
    const names = data
      .map((row) => row[0])
      .filter((name) => name && name.toString().trim() !== '');

    // Clean up the uploaded file
    fs.unlinkSync(req.file.path);

    res.json({ names });
  } catch (error) {
    console.error('Error processing name list:', error);
    res.status(500).send('Error processing Excel file.');
  }
});

/**
 * Main endpoint to generate all PDF invites.
 */
app.post(
  '/generate',
  upload.fields([
    { name: 'frontImage', maxCount: 1 },
    { name: 'backPDF', maxCount: 1 },
    { name: 'guestList', maxCount: 1 },
    { name: 'fontFile', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      // 1. Get Files
      if (!req.files.frontImage || !req.files.backPDF || !req.files.guestList) {
        return res.status(400).send('Missing required files.');
      }
      const frontImagePath = req.files.frontImage[0].path;
      const backPDFPath = req.files.backPDF[0].path;
      const guestListPath = req.files.guestList[0].path;
      const fontFilePath = req.files.fontFile
        ? req.files.fontFile[0].path
        : null;

      // 2. Get Settings from request body
      const settings = JSON.parse(req.body.settings);
      const { box, font, color, effects, outputName } = settings;

      // 3. Read Guest List
      const workbook = xlsx.readFile(guestListPath);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
      const names = data
        .map((row) => row[0])
        .filter((name) => name && name.toString().trim() !== '');

      if (names.length === 0) {
        return res.status(400).send('No names found in the Excel file.');
      }

      // 4. Load Back PDF (once)
      const backPDFBytes = fs.readFileSync(backPDFPath);
      
      // 5. Register Custom Font (if provided) - FIXED SCOPE
      let fontFamily = font.family; // Default to selected font
      if (fontFilePath) {
        try {
          // Use the original filename as the font family name
          const customFontFamily = path.basename(
            req.files.fontFile[0].originalname,
            path.extname(req.files.fontFile[0].originalname)
          );
          GlobalFonts.registerFromPath(fontFilePath, customFontFamily);
          fontFamily = customFontFamily; // Override with custom font
          console.log(`Custom font registered: ${customFontFamily}`);
        } catch (fontError) {
          console.error('Error loading font, falling back to default:', fontError);
          // Fallback to the selected font if custom font fails
        }
      }

      // 6. Process each name
      console.log(`Starting generation for ${names.length} invites...`);
      for (const name of names) {
        const processedName = name.toString().trim();
        
        // --- a. Create Front Image with Name ---
        const image = await loadImage(frontImagePath);
        const canvas = createCanvas(image.width, image.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);

        // Font styles - FIXED: Use the fontFamily variable
        const fontWeight = effects.isBold ? 'bold' : 'normal';
        const fontStyle = effects.isItalic ? 'italic' : 'normal';
        ctx.font = `${fontStyle} ${fontWeight} ${font.size}px "${fontFamily}"`;
        ctx.fillStyle = color.hex;

        // NON-NEGOTIABLE CENTERING - FIXED
        ctx.textAlign = 'center';   // Horizontally center
        ctx.textBaseline = 'middle'; // Vertically center

        // Calculate the center of the box
        // Box coordinates are relative (0-1), so convert to pixels
        const centerX = box.x * image.width + (box.width * image.width) / 2;
        const centerY = box.y * image.height + (box.height * image.height) / 2;

        // Draw the text at the exact center
        ctx.fillText(processedName, centerX, centerY);

        // Get the new image as a buffer
        const frontImageWithTextBuffer = canvas.toBuffer('image/png');

        // --- b. Stitch with Back PDF ---
        const finalPDFDoc = await PDFDocument.create();

        // Add page 1 (Front Image)
        const pngImage = await finalPDFDoc.embedPng(frontImageWithTextBuffer);
        
        // Use original image dimensions for the page
        const pageOne = finalPDFDoc.addPage([image.width, image.height]);
        pageOne.drawImage(pngImage, {
          x: 0,
          y: 0,
          width: image.width,
          height: image.height,
        });

        // Add page 2+ (Back PDF)
        const loadedBackPDF = await PDFDocument.load(backPDFBytes);
        const copiedPages = await finalPDFDoc.copyPages(
          loadedBackPDF,
          loadedBackPDF.getPageIndices()
        );
        copiedPages.forEach((page) => finalPDFDoc.addPage(page));

        // --- c. Save Final PDF ---
        const finalPDFBytes = await finalPDFDoc.save();
        const outputFilename = `${processedName}-Wedding Invite-${outputName}.pdf`;
        const outputFilePath = path.join(outputDir, outputFilename);
        
        fs.writeFileSync(outputFilePath, finalPDFBytes);
        console.log(`Generated: ${outputFilename}`);
      }

      // 7. Cleanup temp files
      fs.unlinkSync(frontImagePath);
      fs.unlinkSync(backPDFPath);
      fs.unlinkSync(guestListPath);
      if (fontFilePath) fs.unlinkSync(fontFilePath);

      console.log('Generation complete!');
      res.json({
        message: `Successfully generated ${names.length} invites!`,
        outputFolder: outputDir,
      });
    } catch (error) {
      console.error('Error during PDF generation:', error);
      res.status(500).send(`An error occurred during PDF generation: ${error.message}`);
    }
  }
);

// --- Start Server ---
app.listen(port, () => {
  console.log(`Backend server running at http://localhost:${port}`);
  console.log(`Frontend accessible at http://localhost:${port}/index.html`);
});