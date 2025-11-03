document.addEventListener('DOMContentLoaded', () => {
  // --- Globals ---
  const API_URL = 'http://localhost:3000';
  let guestNames = [];
  let box = { x: 0.1, y: 0.1, width: 0.5, height: 0.15 };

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
  const SNAP_THRESHOLD = 5;

  // --- Event Listeners ---

  frontImageInput.addEventListener('change', () => {
    const file = frontImageInput.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        previewImage.src = e.target.result;
        previewImage.onload = () => {
          // Reset box when new image loads
          nameBox.style.display = 'none';
          box = { x: 0, y: 0, width: 0, height: 0 };
        };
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

  // Font Controls
  loadGoogleFontBtn.addEventListener('click', loadGoogleFont);
  fontFamilySelect.addEventListener('change', updatePreviewStyles);
  fontSizeInput.addEventListener('input', updatePreviewStyles);
  fontColorInput.addEventListener('input', () => {
    fontColorHexInput.value = fontColorInput.value;
    updatePreviewStyles();
  });
  fontColorHexInput.addEventListener('input', () => {
    const hex = fontColorHexInput.value;
    if (/^#[0-9A-F]{6}$/i.test(hex)) {
      fontColorInput.value = hex;
      updatePreviewStyles();
    }
  });
  colorPresets.addEventListener('click', (e) => {
    if (e.target.tagName === 'BUTTON' && e.target.dataset.color) {
      const color = e.target.dataset.color;
      fontColorInput.value = color;
      fontColorHexInput.value = color;
      updatePreviewStyles();
    }
  });
  fontBoldCheck.addEventListener('change', updatePreviewStyles);
  fontItalicCheck.addEventListener('change', updatePreviewStyles);

  // Main Buttons
  previewAllBtn.addEventListener('click', showPreviewModal);
  generateBtn.addEventListener('click', generatePdfs);

  // Modal
  closeModalBtn.addEventListener('click', () => (modalBackdrop.style.display = 'none'));
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) modalBackdrop.style.display = 'none';
  });

  // --- Box Draw/Drag/Resize Logic --- FIXED

  let isDrawing = false;
  let isDragging = false;
  let isResizing = false;
  let resizeHandle = null;
  let startX, startY, startLeft, startTop, startWidth, startHeight;
  
  imageContainer.addEventListener('mousedown', (e) => {
    // FIXED: Only draw if clicking on container or image, not on existing box
    if ((e.target === imageContainer || e.target === previewImage) && previewImage.src) {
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

  nameBox.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    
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

  document.addEventListener('mousemove', (e) => {
    if (!isDrawing && !isDragging && !isResizing) return;

    const rect = imageContainer.getBoundingClientRect();
    const containerWidth = imageContainer.offsetWidth;
    const containerHeight = imageContainer.offsetHeight;

    let currentX = e.clientX - rect.left;
    let currentY = e.clientY - rect.top;

    if (isDrawing) {
      let newLeft = Math.min(startX, currentX);
      let newTop = Math.min(startY, currentY);
      let newWidth = Math.abs(currentX - startX);
      let newHeight = Math.abs(currentY - startY);

      // FIXED: Better boundary checks
      newLeft = Math.max(0, Math.min(newLeft, containerWidth - 10));
      newTop = Math.max(0, Math.min(newTop, containerHeight - 10));
      newWidth = Math.min(newWidth, containerWidth - newLeft);
      newHeight = Math.min(newHeight, containerHeight - newTop);

      nameBox.style.left = `${newLeft}px`;
      nameBox.style.top = `${newTop}px`;
      nameBox.style.width = `${newWidth}px`;
      nameBox.style.height = `${newHeight}px`;
      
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
        // FIXED: Better resize logic
        if (resizeHandle.includes('e')) {
          newWidth = startWidth + dx;
        }
        if (resizeHandle.includes('w')) {
          newWidth = startWidth - dx;
          newLeft = startLeft + dx;
        }
        if (resizeHandle.includes('s')) {
          newHeight = startHeight + dy;
        }
        if (resizeHandle.includes('n')) {
          newHeight = startHeight - dy;
          newTop = startTop + dy;
        }
      }

      // --- FIXED: Snapping Logic ---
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

      // FIXED: Comprehensive boundary checks
      if (newWidth < 50) newWidth = 50; // Min width
      if (newHeight < 30) newHeight = 30; // Min height
      
      if (newLeft < 0) newLeft = 0;
      if (newTop < 0) newTop = 0;
      
      if (newLeft + newWidth > containerWidth) {
        if (isResizing) {
          newWidth = containerWidth - newLeft;
        } else {
          newLeft = containerWidth - newWidth;
        }
      }
      
      if (newTop + newHeight > containerHeight) {
        if (isResizing) {
          newHeight = containerHeight - newTop;
        } else {
          newTop = containerHeight - newHeight;
        }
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

  document.addEventListener('mouseup', () => {
    isDrawing = false;
    isDragging = false;
    isResizing = false;
    resizeHandle = null;
    snapV.style.display = 'none';
    snapH.style.display = 'none';
  });

  // FIXED: Update box position on window resize
  window.addEventListener('resize', updateNameBoxPosition);

  // --- Core Functions ---

  function updateNameBoxPosition() {
    if (nameBox.style.display === 'none' || !previewImage.src) return;
    const containerWidth = imageContainer.offsetWidth;
    const containerHeight = imageContainer.offsetHeight;
    nameBox.style.left = `${box.x * containerWidth}px`;
    nameBox.style.top = `${box.y * containerHeight}px`;
    nameBox.style.width = `${box.width * containerWidth}px`;
    nameBox.style.height = `${box.height * containerHeight}px`;
  }

  function updatePreviewStyles() {
    const settings = getFontSettings();
    nameBoxText.style.fontFamily = settings.family;
    nameBoxText.style.fontSize = `${settings.size}px`;
    nameBoxText.style.color = settings.color.hex;
    nameBoxText.style.fontWeight = settings.effects.isBold ? 'bold' : 'normal';
    nameBoxText.style.fontStyle = settings.effects.isItalic ? 'italic' : 'normal';
  }

  function loadGoogleFont() {
    const url = googleFontInput.value.trim();
    if (!url.startsWith('@import')) {
      alert('Please paste the full "@import" rule from Google Fonts.');
      return;
    }

    // FIXED: Better font name extraction
    try {
      const match = url.match(/family=([^:&'"]+)/);
      if (match) {
        const family = match[1].replace(/\+/g, ' ');
        
        // Add new option if it doesn't exist
        const existingOption = [...fontFamilySelect.options].find(o => o.value === family);
        if (!existingOption) {
          const newOption = new Option(family, family);
          fontFamilySelect.add(newOption);
        }
        fontFamilySelect.value = family;
        
        // Add to head
        const styleTag = document.createElement('style');
        styleTag.textContent = url;
        document.head.appendChild(styleTag);
        
        updatePreviewStyles();
        statusMessage.textContent = `Google Font "${family}" loaded successfully!`;
      } else {
        throw new Error('Could not parse font family name');
      }
    } catch (e) {
      alert('Could not parse font family name from URL. Please check the format.');
      console.error(e);
    }
  }

  function getFontSettings() {
    return {
      family: fontFamilySelect.value,
      size: parseInt(fontSizeInput.value, 10),
      color: {
        hex: fontColorHexInput.value,
      },
      effects: {
        isBold: fontBoldCheck.checked,
        isItalic: fontItalicCheck.checked,
      },
    };
  }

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

      // FIXED: Apply box position as percentages
      textBox.style.left = `${box.x * 100}%`;
      textBox.style.top = `${box.y * 100}%`;
      textBox.style.width = `${box.width * 100}%`;
      textBox.style.height = `${box.height * 100}%`;

      // FIXED: Apply font styles with scaling
      textBox.style.fontFamily = fontSettings.family;
      textBox.style.color = fontSettings.color.hex;
      textBox.style.fontWeight = fontSettings.effects.isBold ? 'bold' : 'normal';
      textBox.style.fontStyle = fontSettings.effects.isItalic ? 'italic' : 'normal';
      
      // FIXED: Calculate relative font size based on box height
      // This makes the preview more accurate to the final PDF
      const relativeSize = (fontSettings.size / previewImage.height) * 100;
      textBox.style.fontSize = `${relativeSize}vh`;

      item.appendChild(textBox);
      previewGrid.appendChild(item);
    }

    modalBackdrop.style.display = 'block';
  }

  async function generatePdfs() {
    // Validate files
    if (!frontImageInput.files[0] || !backPDFInput.files[0] || !guestListInput.files[0]) {
      alert('Please ensure Front Image, Back PDF, and Guest List are all selected.');
      return;
    }
    if (box.width === 0 || box.height === 0) {
      alert('Please draw a name box on the image first.');
      return;
    }

    statusMessage.textContent = 'Generating... Please wait. This may take a moment.';
    generateBtn.disabled = true;
    previewAllBtn.disabled = true;

    // FIXED: Collect all settings
    const settings = {
      box: box,
      font: {
        family: fontFamilySelect.value,
        size: parseInt(fontSizeInput.value, 10),
      },
      color: { hex: fontColorHexInput.value },
      effects: {
        isBold: fontBoldCheck.checked,
        isItalic: fontItalicCheck.checked,
      },
      outputName: outputNameInput.value.trim() || 'Wedding Invite',
    };

    // Create FormData
    const formData = new FormData();
    formData.append('frontImage', frontImageInput.files[0]);
    formData.append('backPDF', backPDFInput.files[0]);
    formData.append('guestList', guestListInput.files[0]);
    if (fontFileInput.files[0]) {
      formData.append('fontFile', fontFileInput.files[0]);
    }
    formData.append('settings', JSON.stringify(settings));

    try {
      const response = await fetch(`${API_URL}/generate`, {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Generation failed');
      }

      statusMessage.textContent = `✅ ${result.message} Check the 'backend/output' folder!`;
    } catch (error) {
      console.error(error);
      statusMessage.textContent = `❌ Error: ${error.message}`;
    } finally {
      generateBtn.disabled = false;
      previewAllBtn.disabled = false;
    }
  }

  // --- Initial State ---
  previewAllBtn.disabled = true;
  updatePreviewStyles();
});