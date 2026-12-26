import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { createTranscriptUploadUrl } from '@/lib/storage';
import { checkPublicRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Generate a signed upload URL for a transcript file.
 *
 * Client → POST /api/upload/transcript { fileName, fileType, size }
 * Returns: { uploadUrl, storagePath }
 *
 * The client then uploads the file directly to uploadUrl (Supabase Storage).
 * After upload succeeds, the client includes storagePath in the form submission.
 * The server generates a one-time folder id so no assessment record has to be
 * created before the upload, avoiding duplicate/incomplete assessment rows.
 */
export async function POST(request: NextRequest) {
  // Track 1.1: rate limit — anonymous callers can mint signed upload
  // URLs, so unthrottled this is a storage-spam vector.
  const rl = checkPublicRateLimit({
    action: 'public-transcript-upload',
    request,
    maxPerIp: 20,
    maxGlobal: 300,
    windowMs: ONE_HOUR_MS,
  });
  if (rl.blocked) {
    return NextResponse.json(
      { error: 'Too many upload requests. Please try again later.', retryAfterSec: rl.retryAfterSec },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json({ error: 'JSON body must be an object' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
  const fileType = typeof body.fileType === 'string' ? body.fileType.trim() : '';

  if (!fileName || !fileType || fileName.length > 255 || fileType.length > 100) {
    return NextResponse.json(
      { error: 'fileName and fileType are required' },
      { status: 400 },
    );
  }

  // Validate file type
  const allowedTypes = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  if (!allowedTypes.includes(fileType)) {
    return NextResponse.json(
      { error: 'File type not allowed. Use PDF, PNG, JPG, or DOC/DOCX.' },
      { status: 400 },
    );
  }

  // Validate file size (10MB max). The previous version used
  // `Number(body.size) || 0` — that silently coerced undefined /
  // null / NaN to 0 and let missing-size requests mint an upload
  // URL. Now we refuse anything that isn't a positive finite
  // integer in [1, maxSize].
  const maxSize = 10 * 1024 * 1024;
  const rawSize = body.size;
  if (rawSize === undefined || rawSize === null) {
    return NextResponse.json(
      { error: 'size is required (positive integer bytes)' },
      { status: 400 },
    );
  }
  if (
    typeof rawSize !== 'number' ||
    !Number.isFinite(rawSize) ||
    !Number.isInteger(rawSize) ||
    rawSize <= 0
  ) {
    return NextResponse.json(
      { error: 'size must be a positive integer (bytes)' },
      { status: 400 },
    );
  }
  if (rawSize > maxSize) {
    return NextResponse.json(
      { error: 'File too large. Maximum size is 10MB.' },
      { status: 400 },
    );
  }

  const folderId = randomUUID();
  // fileType is already validated against the allowlist above — pass it
  // through so the storage path extension is derived from the MIME type,
  // not the client-controlled fileName (Phase 91: stored-XSS fix).
  const result = await createTranscriptUploadUrl(folderId, fileName, fileType);
  if (!result) {
    return NextResponse.json(
      { error: 'Failed to generate upload URL. Storage may not be configured.' },
      { status: 503 },
    );
  }

  return NextResponse.json(result);
}
