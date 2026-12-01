import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isConfigured } from '@/lib/tasks-store';
import {
  getWorkflowAttachmentsFolderId,
  startResumableUpload,
} from '@/lib/google-drive';
import { MAX_UPLOAD_BYTES, UPLOAD_CHUNK_BYTES } from '../limits';

export const dynamic = 'force-dynamic';

/**
 * POST /api/tasks/upload/start
 * Body: { fileName, mimeType, size }
 * Opens a Drive resumable upload in the "Workflow Attachments" folder.
 * The browser then sends the file in chunks to /api/tasks/upload/chunk.
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }
  if (!isConfigured()) {
    return NextResponse.json(
      { error: 'File storage is not configured (GOOGLE_SERVICE_ACCOUNT_KEY).' },
      { status: 503 }
    );
  }

  let body: { fileName?: string; mimeType?: string; size?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const size = Number(body.size);
  if (!Number.isFinite(size) || size <= 0) {
    return NextResponse.json({ error: 'Empty file' }, { status: 400 });
  }
  if (size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: `File too large (max ${MAX_UPLOAD_BYTES / 1024 / 1024} MB).` },
      { status: 413 }
    );
  }

  const name = (body.fileName || `upload-${Date.now()}`).slice(0, 200);
  const mimeType = body.mimeType || 'application/octet-stream';

  try {
    const folderId = await getWorkflowAttachmentsFolderId();
    const uploadUrl = await startResumableUpload(folderId, name, mimeType, size);
    return NextResponse.json({ uploadUrl, chunkSize: UPLOAD_CHUNK_BYTES });
  } catch (err) {
    console.error('POST /api/tasks/upload/start failed:', err);
    return NextResponse.json(
      { error: (err as Error).message || 'Upload failed' },
      { status: 500 }
    );
  }
}
