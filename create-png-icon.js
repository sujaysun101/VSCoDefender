const fs = require('fs');
const path = require('path');

// Create a minimal 128x128 PNG with a blue security shield pattern
function createSimplePNG() {
    // This is a minimal 1x1 PNG in base64, we'll create a simple pattern from it
    const width = 128;
    const height = 128;
    
    // PNG signature
    const pngSignature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
    
    // IHDR chunk (image header)
    const ihdrData = Buffer.alloc(13);
    ihdrData.writeUInt32BE(width, 0);      // width
    ihdrData.writeUInt32BE(height, 4);     // height
    ihdrData.writeUInt8(8, 8);             // bit depth
    ihdrData.writeUInt8(2, 9);             // color type (RGB)
    ihdrData.writeUInt8(0, 10);            // compression method
    ihdrData.writeUInt8(0, 11);            // filter method
    ihdrData.writeUInt8(0, 12);            // interlace method
    
    const ihdrChunk = createChunk('IHDR', ihdrData);
    
    // Create simple image data (blue background)
    const rowSize = width * 3; // 3 bytes per pixel (RGB)
    const imageData = Buffer.alloc(height * (rowSize + 1)); // +1 for filter byte per row
    
    for (let y = 0; y < height; y++) {
        const rowStart = y * (rowSize + 1);
        imageData[rowStart] = 0; // no filter
        
        for (let x = 0; x < width; x++) {
            const pixelStart = rowStart + 1 + x * 3;
            
            // Create a simple pattern - blue background with white shield shape
            const centerX = width / 2;
            const centerY = height / 2;
            const distFromCenter = Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2);
            
            if (distFromCenter < 50) {
                // White shield area
                imageData[pixelStart] = 255;     // R
                imageData[pixelStart + 1] = 255; // G
                imageData[pixelStart + 2] = 255; // B
            } else {
                // Blue background
                imageData[pixelStart] = 0;       // R
                imageData[pixelStart + 1] = 122; // G
                imageData[pixelStart + 2] = 204; // B (VS Code blue)
            }
        }
    }
    
    // Compress the image data (simplified deflate)
    const zlib = require('zlib');
    const compressedData = zlib.deflateSync(imageData);
    
    const idatChunk = createChunk('IDAT', compressedData);
    
    // IEND chunk (end)
    const iendChunk = createChunk('IEND', Buffer.alloc(0));
    
    // Combine all chunks
    return Buffer.concat([pngSignature, ihdrChunk, idatChunk, iendChunk]);
}

function createChunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    
    const typeBuffer = Buffer.from(type, 'ascii');
    const crcData = Buffer.concat([typeBuffer, data]);
    const crc = require('zlib').crc32(crcData);
    const crcBuffer = Buffer.alloc(4);
    crcBuffer.writeUInt32BE(crc, 0);
    
    return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

// Create the PNG file
const pngData = createSimplePNG();
const iconPath = path.join(__dirname, 'resources', 'icon.png');

fs.writeFileSync(iconPath, pngData);
console.log('✅ Created PNG icon at:', iconPath);
console.log('📏 Size:', pngData.length, 'bytes');
