const ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'tif', 'tiff', 'webp'];

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateImageFile(file: File): ValidationResult {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (!ext || !ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      error: `Unsupported format ".${ext}". Please import PNG, JPG, TIFF, or WEBP satellite images.`,
    };
  }

  // Check 100MB limit for web upload
  const MAX_SIZE = 100 * 1024 * 1024;
  if (file.size > MAX_SIZE) {
    return {
      valid: false,
      error: `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds 100MB limit.`,
    };
  }

  return { valid: true };
}
