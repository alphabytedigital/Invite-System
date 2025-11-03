document.addEventListener('DOMContentLoaded', () => {
  // --- Globals ---
  const API_URL = 'http://localhost:3000';
  let guestNames = [];
  let box = { x: 0.1, y: 0.1, width: 0.5, height: 0.15 }; // Relative coords

  // --- Element Refs ---
  const frontImageInput = document.getElementById('frontImage');
  const backPDFInput = document.getElementById('backPDF');
  const guestListInput = document.getElementById('guestList');
  const fontFileInput = document.getElementById('fontFile');
  const outputNameInput = document.getElementById('outputName');
  const previewImage = document.getElementById('preview-image');
  const imageContainer = document.getElementById('image-container');
  const nameBox = document.getElementById('name-box');
  const nameBoxText = document.getElementById('name-box-text');

  // Font Controls
  const fontFamilySelect = document.getElementById('fontFamily');
  const googleFontInput = document.getElementById('googleFont');
  const loadGoogleFontBtn = document.getElementById('loadGoogleFont');
  const fontSizeInput = document.getElementById('fontSize');
  const fontColorInput = document.getElementById('fontColor');
  const fontColorHexInput = document.getElementById('fontColorHex');
  const colorPresets = document.getElementById('color-presets');
  const fontBoldCheck = document.getElementById('fontBold');
  const fontItalicCheck = document.getElementById('fontItalic');

  // Buttons & Status
  const previewAllBtn = document.getElementById('preview-all-btn');
  const generateBtn = document.getElementById('generate-btn');
  const statusMessage = document.getElementById('status-message');

  // Modal
  const modalBackdrop = document.getElementById('preview-modal-backdrop');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const previewGrid = document.getElementById('preview-grid');

  // Snapping Lines
  const snapV = document.getElementById('snap-v');
  const snapH = document.getElementById('snap-h');
  const SNAP_THRESHOLD = 5; // pixels

  // --- Event Listeners ---

  // 1. File Inputs
  frontImageInput.addEventListener('change', () => {
    const file = frontImageInput.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        previewImage.src = e.target.result;
        // Don't set opacity, use CSS
        // Reset box, as it's a new image
        nameBox.style.display = 'none';
        box = { x: 0, y: 0, width: 0, height: 0 };
      };
      reader.readAsDataURL(file);
    }
  });

  guestListInput.addEventListener('change', async () => {
    const file = guestListInput.files[0];
    if (!file) return;
    
    statusMessage.textContent = 'Uploading and reading guest list...';
    const formData = new FormData();
    formData.append('guestList', file);

    try {
      const response = await fetch(`${API_URL}/upload-names`, {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) throw new Error('Server error');
      
      const data = await response.json();
      guestNames = data.names || [];
      statusMessage.textContent = `Successfully loaded ${guestNames.length} names.`;
      previewAllBtn.disabled = false;
    } catch (error) {
      console.error(error);
      statusMessage.textContent = 'Error loading guest list.';
    }
  });

  // 2. Font Controls
  loadGoogleFontBtn.addEventListener('click', loadGoogleFont);
  fontFamilySelect.addEventListener('change', updatePreviewStyles);
  fontSizeInput.addEventListener('input', updatePreviewStyles);
  fontColorInput.addEventListener('input', () => {
    fontColorHexInput.value = fontColorInput.value;
    updatePreviewStyles();
  });
  fontColorHexInput.addEventListener('input', () => {
    fontColorInput.value = fontColorHexInput.value;
    updatePreviewStyles();
  });
  colorPresets.addEventListener('click', (e) => {
    if (e.target.tagName === 'BUTTON') {
      const color = e.target.dataset.color;
      fontColorInput.value = color;
      fontColorHexInput.value = color;
      updatePreviewStyles();
    }
  });
  fontBoldCheck.addEventListener('change', updatePreviewStyles);
  fontItalicCheck.addEventListener('change', updatePreviewStyles);

  // 3. Main Buttons
  previewAllBtn.addEventListener('click', showPreviewModal);
  generateBtn.addEventListener('click', generatePdfs);

  // 4. Modal
  closeModalBtn.addEventListener('click', () => (modalBackdrop.style.display = 'none'));
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) modalBackdrop.style.display = 'none';
  });

  // --- FIX 1: New Box Draw/Drag/Resize Logic ---

  let isDrawing = false;
  let isDragging = false;
  let isResizing = false;
  let resizeHandle = null;
  let startX, startY, startLeft, startTop, startWidth, startHeight;
  
  // Start DRAWING on the container
  imageContainer.addEventListener('mousedown', (e) => {
    // Only start drawing if the click is directly on the container or image
    if (e.target === imageContainer || e.target === previewImage) {
      if (!frontImageInput.files[0]) {
        alert("Please upload a front image first.");
        return;
      }
      
      isDrawing = true;
      const rect = imageContainer.getBoundingClientRect();
      startX = e.clientX - rect.left;
      startY = e.clientY - rect.top;

      nameBox.style.left = `${startX}px`;
      nameBox.style.top = `${startY}px`;
      nameBox.style.width = '0px';
      nameBox.style.height = '0px';
      nameBox.style.display = 'block';
    }
  });

  // Start DRAGGING or RESIZING on the box itself
  nameBox.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation(); // Stop it from triggering the container's draw
    
    startX = e.clientX;
    startY = e.clientY;
    startLeft = nameBox.offsetLeft;
    startTop = nameBox.offsetTop;
    startWidth = nameBox.offsetWidth;
    startHeight = nameBox.offsetHeight;

    if (e.target.classList.contains('resize-handle')) {
      isResizing = true;
      resizeHandle = e.target.classList[1];
    } else {
      isDragging = true;
    }
  });

  // Handle all mouse movement
  document.addEventListener('mousemove', (e) => {
    if (!isDrawing && !isDragging && !isResizing) return;

    const rect = imageContainer.getBoundingClientRect();
    const containerWidth = imageContainer.offsetWidth;
    const containerHeight = imageContainer.offsetHeight;

    // Get current mouse position relative to container
    let currentX = e.clientX - rect.left;
    let currentY = e.clientY - rect.top;

    if (isDrawing) {
      // Calculate new position and size
      let newLeft = Math.min(startX, currentX);
      let newTop = Math.min(startY, currentY);
      let newWidth = Math.abs(currentX - startX);
      let newHeight = Math.abs(currentY - startY);

      // Boundary checks
      if (newLeft < 0) newLeft = 0;
      if (newTop < 0) newTop = 0;
      if (newLeft + newWidth > containerWidth) newWidth = containerWidth - newLeft;
      if (newTop + newHeight > containerHeight) newHeight = containerHeight - newTop;

      nameBox.style.left = `${newLeft}px`;
      nameBox.style.top = `${newTop}px`;
      nameBox.style.width = `${newWidth}px`;
      nameBox.style.height = `${newHeight}px`;
      
      // Update relative box object
      box.x = newLeft / containerWidth;
      box.y = newTop / containerHeight;
      box.width = newWidth / containerWidth;
      box.height = newHeight / containerHeight;

    } else if (isDragging || isResizing) {
      let newLeft = startLeft;
      let newTop = startTop;
      let newWidth = startWidth;
      let newHeight = startHeight;

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (isDragging) {
        newLeft = startLeft + dx;
        newTop = startTop + dy;
      } else if (isResizing) {
        // Resize logic based on handle
        if (resizeHandle.includes('e')) newWidth = startWidth + dx;
        if (resizeHandle.includes('w')) {
          newWidth = startWidth - dx;
          newLeft = startLeft + dx;
        }
        if (resizeHandle.includes('s')) newHeight = startHeight + dy;
        if (resizeHandle.includes('n')) {
          newHeight = startHeight - dy;
          newTop = startTop + dy;
        }
      }

      // --- Snapping Logic ---
      const boxCenterX = newLeft + newWidth / 2;
      const boxCenterY = newTop + newHeight / 2;
      const imageCenterX = containerWidth / 2;
      const imageCenterY = containerHeight / 2;

      // Vertical Snap
      if (Math.abs(boxCenterX - imageCenterX) < SNAP_THRESHOLD) {
        newLeft = imageCenterX - newWidth / 2;
        snapV.style.left = `${imageCenterX}px`;
        snapV.style.display = 'block';
      } else {
        snapV.style.display = 'none';
      }
      // Horizontal Snap
      if (Math.abs(boxCenterY - imageCenterY) < SNAP_THRESHOLD) {
        newTop = imageCenterY - newHeight / 2;
        snapH.style.top = `${imageCenterY}px`;
        snapH.style.display = 'block';
      } else {
        snapH.style.display = 'none';
      }

      // Boundary checks
      if (newLeft < 0) newLeft = 0;
      if (newTop < 0) newTop = 0;
      if (newWidth < 20) newWidth = 20; // Min size
      if (newHeight < 20) newHeight = 20; // Min size
      
      if (newLeft + newWidth > containerWidth) {
        if (isResizing && resizeHandle.includes('e')) newWidth = containerWidth - newLeft;
        else if (isDragging) newLeft = containerWidth - newWidth;
      }
      if (newTop + newHeight > containerHeight) {
        if (isResizing && resizeHandle.includes('s')) newHeight = containerHeight - newTop;
        else if (isDragging) newTop = containerHeight - newHeight;
      }
      
      // Apply new dimensions
      nameBox.style.left = `${newLeft}px`;
      nameBox.style.top = `${newTop}px`;
      nameBox.style.width = `${newWidth}px`;
      nameBox.style.height = `${newHeight}px`;

      // Store relative coordinates
      box.x = newLeft / containerWidth;
      box.y = newTop / containerHeight;
      box.width = newWidth / containerWidth;
      box.height = newHeight / containerHeight;
    }
  });

  // Stop all actions on mouse up
  document.addEventListener('mouseup', () => {
    isDrawing = false;
    isDragging = false;
    isResizing = false;
    snapV.style.display = 'none';
    snapH.style.display = 'none';
  });

  // Ensure box scales with window resize
  window.addEventListener('resize', updateNameBoxPosition);

  // --- Core Functions ---

  /**
   * Updates the pixel-based position of the name box
   * based on its relative (percentage) coordinates.
   */
  function updateNameBoxPosition() {
    if (nameBox.style.display === 'none') return; // Don't update if hidden
    const containerWidth = imageContainer.offsetWidth;
    const containerHeight = imageContainer.offsetHeight;
    nameBox.style.left = `${box.x * containerWidth}px`;
    nameBox.style.top = `${box.y * containerHeight}px`;
    nameBox.style.width = `${box.width * containerWidth}px`;
    nameBox.style.height = `${box.height * containerHeight}px`;
  }

  /**
   * Applies all font styles to the preview text box.
   */
  function updatePreviewStyles() {
    const settings = getFontSettings();
    nameBoxText.style.fontFamily = settings.family;
    nameBoxText.style.fontSize = `${settings.size}px`;
    nameBoxText.style.color = settings.color.hex;
    nameBoxText.style.fontWeight = settings.effects.isBold ? 'bold' : 'normal';
    nameBoxText.style.fontStyle = settings.effects.isItalic ? 'italic' : 'normal';
  }

  /**
   * Injects a Google Font URL into the document head.
   */
  function loadGoogleFont() {
    const url = googleFontInput.value;
    if (!url.startsWith('@import')) {
      alert('Please paste the full "@import" rule from Google Fonts.');
      return;
    }

    // Extract family name (simple parser)
    try {
      const family = url.match(/family=([^:&']+)/)[1].replace(/\+/g, ' ');
      if (family) {
        // Add new option if it doesn't exist
        if (![...fontFamilySelect.options].find(o => o.value === family)) {
            const newOption = new Option(family, family);
            fontFamilySelect.add(newOption);
        }
        fontFamilySelect.value = family;
      }
    } catch (e) {
      console.warn('Could not parse font family name from URL.');
    }
    
    // Add to head
    const styleTag = document.createElement('style');
    styleTag.textContent = url;
    document.head.appendChild(styleTag);

    updatePreviewStyles();
  }

  /**
   * Collects all current font settings into an object.
   */
  function getFontSettings() {
    return {
      family: fontFamilySelect.value,
      size: fontSizeInput.value,
      color: {
        hex: fontColorHexInput.value,
      },
      effects: {
        isBold: fontBoldCheck.checked,
        isItalic: fontItalicCheck.checked,
      },
    };
  }

  /**
   * Generates and displays the "Preview All" modal.
   */
  function showPreviewModal() {
    if (guestNames.length === 0) {
      alert('Please upload a guest list first.');
      return;
    }
    if (!frontImageInput.files[0]) {
      alert('Please upload a front image first.');
      return;
    }
    if (box.width === 0 || box.height === 0) {
        alert('Please draw a name box on the image first.');
        return;
    }

    // Clear previous previews
    previewGrid.innerHTML = '';

    const fontSettings = getFontSettings();
    const imageUrl = previewImage.src;

    for (const name of guestNames) {
      // Create preview item
      const item = document.createElement('div');
      item.className = 'preview-item';
      item.style.backgroundImage = `url(${imageUrl})`;

      // Create text box
      const textBox = document.createElement('div');
      textBox.className = 'preview-text-box';
      textBox.textContent = name;

      // Apply box position
      textBox.style.left = `${box.x * 100}%`;
      textBox.style.top = `${box.y * 100}%`;
      textBox.style.width = `${box.width * 100}%`;
      textBox.style.height = `${box.height * 100}%`;

      // Apply font styles
      // Estimate font size relative to preview box. This is tricky.
      // A simple approximation:
      const approxFontSize = (box.height * 100) * 0.5; // 50% of box height
      textBox.style.fontSize = `${approxFontSize}px`;
      
      // Let's use a more scalable unit: viewport width (vw) based on box height
      // 100vh = full height. box.height is relative (0-1).
      // Let's try setting font-size relative to the box width.
      // This is hard to get 1:1 with the canvas, so we'll just style it.
      
      textBox.style.fontFamily = fontSettings.family;
      textBox.style.color = fontSettings.color.hex;
      textBox.style.fontWeight = fontSettings.effects.isBold ? 'bold' : 'normal';
      textBox.style.fontStyle = fontSettings.effects.isItalic ? 'italic' : 'normal';

      // Re-apply a pixel font size just for the preview, based on the main input
      // This won't scale perfectly but is better than nothing.
      textBox.style.fontSize = `${fontSettings.size}px`;


      item.appendChild(textBox);
      previewGrid.appendChild(item);
    }

    modalBackdrop.style.display = 'block';
  }

  /**
   * Gathers all data and sends it to the backend for PDF generation.
   */
  async function generatePdfs() {
    // 1. Validate files
    if (
      !frontImageInput.files[0] ||
      !backPDFInput.files[0] ||
      !guestListInput.files[0]
    ) {
      alert('Please ensure Front Image, Back PDF, and Guest List are all selected.');
      return;
    }
    if (box.width === 0 || box.height === 0) {
        alert('Please draw a name box on the image first.');
        return;
    }

    statusMessage.textContent = 'Generating... Please wait. This may take a moment.';
    generateBtn.disabled = true;

    // 2. Collect settings
    const settings = {
      box: box,
      font: getFontSettings(),
      color: { hex: fontColorHexInput.value }, // Send color separately
      effects: {
        isBold: fontBoldCheck.checked,
        isItalic: fontItalicCheck.checked,
      },
      outputName: outputNameInput.value || 'Wedding Invite',
    };

    // 3. Create FormData
    const formData = new FormData();
    formData.append('frontImage', frontImageInput.files[0]);
    formData.append('backPDF', backPDFInput.files[0]);
    formData.append('guestList', guestListInput.files[0]);
    if (fontFileInput.files[0]) {
      formData.append('fontFile', fontFileInput.files[0]);
    }
    formData.append('settings', JSON.stringify(settings));

    // 4. Send to backend
    try {
      const response = await fetch(`${API_URL}/generate`, {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Generation failed');
      }

      statusMessage.textContent = `${result.message} Check the 'backend/output' folder!`;
    } catch (error) {
      console.error(error);
      statusMessage.textContent = `Error: ${error.message}`;
    } finally {
      generateBtn.disabled = false;
    }
  }

  // --- Initial State ---
  previewAllBtn.disabled = true;
  updatePreviewStyles();
});