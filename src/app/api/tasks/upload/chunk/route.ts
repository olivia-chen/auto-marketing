import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import {
  isDriveUploadSessionUrl,
  uploadResumableChunk,
} from '@/lib/google-drive';
import { MAX_UPLOAD_BYTES, UPLOAD_CHUNK_BYTES } from '../limits';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

/**
 * PUT /api/tasks/upload/chunk
 * Headers: x-upload-url (from /start), x-chunk-start, x-total-size
 * Body: raw bytes of one chunk (at most UPLOAD_CHUNK_BYTES).
 * Returns { done: false } until the last chunk, then { done: true, attachment }.
 */
export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const uploadUrl = req.headers.get('x-upload-url') || '';
  const start = Number(req.headers.get('x-chunk-start'));
  const total = Number(req.headers.get('x-total-size'));
  const mimeType = req.headers.get('x-mime-type') || 'application/octet-stream';

  if (!isDriveUploadSessionUrl(uploadUrl)) {
    return NextResponse.json({ error: 'Invalid upload session' }, { status: 400 });
  }
  if (!Number.isInteger(start) || start < 0 || !Number.isInteger(total) || total <= 0 || total > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'Invalid chunk range' }, { status: 400 });
  }

  const chunk = Buffer.from(await req.arrayBuffer());
  if (chunk.length === 0 || chunk.length > UPLOAD_CHUNK_BYTES || start + chunk.length > total) {
    return NextResponse.json({ error: 'Invalid chunk size' }, { status: 400 });
  }

  try {
    const file = await uploadResumableChunk(uploadUrl, chunk, start, total);
    if (!file) return NextResponse.json({ done: false });
    return NextResponse.json({
      done: true,
      attachment: {
        name: file.name,
        url: file.viewUrl,
        thumbnailUrl: file.thumbnailUrl,
        mimeType,
      },
    });
  } catch (err) {
    console.error('PUT /api/tasks/upload/chunk failed:', err);
    return NextResponse.json(
      { error: (err as Error).message || 'Upload failed' },
      { status: 500 }
    );
  }
}
