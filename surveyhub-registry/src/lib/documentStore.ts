// Central Document Store - Single source of truth for all documents
// Uses Supabase Storage for file storage, Supabase DB for metadata index

import { 
  DocRef, 
  DocumentMeta, 
  DocumentsIndex, 
  DocumentType, 
  createDocumentId,
  isDocRef,
  stringToDocRef
} from '@/types/document';
import { supabase } from '@/lib/supabase';

const STORAGE_BUCKET = 'documents';

// ============================================
// METADATA (Supabase DB: documents table)
// ============================================

// Get the documents index as a map of all documents in DB
export async function getDocumentsIndex(): Promise<DocumentsIndex> {
  try {
    const { data, error } = await supabase
      .from('documents')
      .select('*');

    if (error || !data) return {};

    const index: DocumentsIndex = {};
    for (const row of data) {
      index[row.doc_id] = {
        id: row.doc_id,
        name: row.name,
        type: row.type as DocumentType,
        mime: row.mime || 'application/octet-stream',
        size: row.size_bytes || undefined,
        storage: {
          provider: row.storage_provider as any,
          ref: row.storage_ref,
        },
        hash: row.hash || '',
        created_at: row.created_at,
        created_by: row.created_by || 'system',
      };
    }
    return index;
  } catch {
    return {};
  }
}

// Synchronous version (from localStorage cache for backwards compat)
export function getDocumentsIndexSync(): DocumentsIndex {
  try {
    const data = localStorage.getItem('surveyor_documents_index');
    return data ? JSON.parse(data) : {};
  } catch {
    return {};
  }
}

// ============================================
// STORE DOCUMENT (file + metadata)
// ============================================
export async function storeDocument(
  file: File,
  options: { name: string; type: DocumentType },
  createdBy: string
): Promise<{ docRef: DocRef; docMeta: DocumentMeta }> {
  const docId = createDocumentId();
  
  // Get current user ID
  const { data: { user } } = await supabase.auth.getUser();
  const userId = user?.id;

  // Upload file to Supabase Storage
  const filePath = `${userId || 'anonymous'}/${docId}_${file.name}`;
  const { data: uploadData, error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    console.error('Upload error:', uploadError);
    throw new Error(`Failed to upload document: ${uploadError.message}`);
  }

  // Create metadata in DB
  const { error: metaError } = await supabase
    .from('documents')
    .insert({
      doc_id: docId,
      name: options.name || file.name,
      type: options.type,
      mime: file.type,
      size_bytes: file.size,
      storage_provider: 'SUPABASE',
      storage_ref: uploadData.path,
      hash: '', // could compute hash if needed
      created_by: userId || null,
    });

  if (metaError) {
    console.error('Metadata save error:', metaError);
    // Try to clean up uploaded file
    await supabase.storage.from(STORAGE_BUCKET).remove([filePath]);
    throw new Error(`Failed to save document metadata: ${metaError.message}`);
  }

  const docMeta: DocumentMeta = {
    id: docId,
    name: options.name || file.name,
    type: options.type,
    mime: file.type,
    size: file.size,
    storage: {
      provider: 'SUPABASE',
      ref: uploadData.path,
    },
    hash: '',
    created_at: new Date().toISOString(),
    created_by: createdBy,
  };

  const docRef: DocRef = {
    id: docId,
    name: options.name || file.name,
    type: options.type,
  };

  // Also cache in localStorage for synchronous access
  const localIndex = getDocumentsIndexSync();
  localIndex[docId] = docMeta;
  localStorage.setItem('surveyor_documents_index', JSON.stringify(localIndex));

  return { docRef, docMeta };
}

// ============================================
// GET DOCUMENT BLOB
// ============================================
export async function getDocumentBlob(docId: string): Promise<Blob | null> {
  try {
    // Get storage ref from DB
    const { data: doc, error } = await supabase
      .from('documents')
      .select('storage_ref, storage_provider, mime')
      .eq('doc_id', docId)
      .single();

    if (error || !doc) return null;

    if (doc.storage_provider === 'SUPABASE') {
      const { data, error: downloadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .download(doc.storage_ref);

      if (downloadError || !data) {
        console.error('Download error:', downloadError);
        return null;
      }
      return data;
    }

    // Fallback: try IndexedDB for legacy documents
    return getDocumentBlobFromIndexedDB(docId);
  } catch {
    return null;
  }
}

// Legacy IndexedDB fallback for pre-migration documents
async function getDocumentBlobFromIndexedDB(docId: string): Promise<Blob | null> {
  try {
    const DB_NAME = 'surveyor_documents';
    const DB_VERSION = 1;
    const STORE_NAME = 'files';

    return new Promise((resolve) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = () => resolve(null);
      request.onsuccess = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            resolve(null);
            return;
          }
          const transaction = db.transaction(STORE_NAME, 'readonly');
          const store = transaction.objectStore(STORE_NAME);
          const getRequest = store.get(docId);
          getRequest.onerror = () => resolve(null);
          getRequest.onsuccess = () => {
            const result = getRequest.result;
            if (result?.data) {
              resolve(new Blob([result.data], { type: result.mime }));
            } else {
              resolve(null);
            }
          };
        } catch {
          resolve(null);
        }
      };
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
    });
  } catch {
    return null;
  }
}

// ============================================
// CHECK / LIST / DELETE
// ============================================

export async function hasDocumentBlob(docId: string): Promise<boolean> {
  const blob = await getDocumentBlob(docId);
  return blob !== null;
}

export function getDocumentMeta(docId: string): DocumentMeta | null {
  // Synchronous from cache
  const index = getDocumentsIndexSync();
  return index[docId] || null;
}

export async function getDocumentMetaAsync(docId: string): Promise<DocumentMeta | null> {
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('doc_id', docId)
    .single();

  if (error || !data) return null;

  return {
    id: data.doc_id,
    name: data.name,
    type: data.type as DocumentType,
    mime: data.mime || 'application/octet-stream',
    size: data.size_bytes || undefined,
    storage: {
      provider: data.storage_provider as any,
      ref: data.storage_ref,
    },
    hash: data.hash || '',
    created_at: data.created_at,
    created_by: data.created_by || 'system',
  };
}

export async function listDocuments(): Promise<DocumentMeta[]> {
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  return data.map(row => ({
    id: row.doc_id,
    name: row.name,
    type: row.type as DocumentType,
    mime: row.mime || 'application/octet-stream',
    size: row.size_bytes || undefined,
    storage: {
      provider: row.storage_provider as any,
      ref: row.storage_ref,
    },
    hash: row.hash || '',
    created_at: row.created_at,
    created_by: row.created_by || 'system',
  }));
}

export async function deleteDocument(docId: string): Promise<void> {
  try {
    // Get storage ref first
    const { data: doc } = await supabase
      .from('documents')
      .select('storage_ref, storage_provider')
      .eq('doc_id', docId)
      .single();

    // Delete file from storage
    if (doc?.storage_provider === 'SUPABASE' && doc.storage_ref) {
      await supabase.storage.from(STORAGE_BUCKET).remove([doc.storage_ref]);
    }

    // Delete metadata
    await supabase.from('documents').delete().eq('doc_id', docId);

    // Also remove from local cache
    const localIndex = getDocumentsIndexSync();
    delete localIndex[docId];
    localStorage.setItem('surveyor_documents_index', JSON.stringify(localIndex));
  } catch (error) {
    console.error('Failed to delete document:', error);
  }
}

// ============================================
// MIGRATION / COMPAT HELPERS
// ============================================

export function migrateLegacyDocs(docs: (string | DocRef)[]): DocRef[] {
  return docs.map(doc => {
    if (isDocRef(doc)) {
      return doc;
    }
    return stringToDocRef(doc);
  });
}

export async function ensureDocumentsIndexEntries(
  docRefs: DocRef[],
  existingDocuments: Array<{ doc_id: string; type: string; title: string; hash?: string }>
): Promise<void> {
  for (const ref of docRefs) {
    // Check if document exists in DB
    const { data: existing } = await supabase
      .from('documents')
      .select('doc_id')
      .eq('doc_id', ref.id)
      .single();

    if (!existing) {
      const legacyDoc = existingDocuments.find(d => d.doc_id === ref.id);

      await supabase.from('documents').insert({
        doc_id: ref.id,
        name: legacyDoc?.title || ref.name,
        type: legacyDoc?.type || ref.type || 'other',
        mime: 'application/octet-stream',
        storage_provider: 'LOCALHOST',
        storage_ref: `local://docs/${ref.id}`,
        hash: legacyDoc?.hash || '',
      });
    }
  }
}

export async function previewDocument(docId: string): Promise<void> {
  const blob = await getDocumentBlob(docId);
  
  if (blob) {
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } else {
    const meta = await getDocumentMetaAsync(docId);
    if (meta) {
      console.warn(`Document ${docId} has no downloadable file. Storage ref: ${meta.storage.ref}`);
    }
  }
}

export async function getStorageStatus(docId: string): Promise<'LOCAL' | 'SUPABASE' | 'MISSING'> {
  const { data: doc } = await supabase
    .from('documents')
    .select('storage_provider')
    .eq('doc_id', docId)
    .single();

  if (!doc) return 'MISSING';

  if (doc.storage_provider === 'SUPABASE') {
    return 'SUPABASE';
  }

  const hasBlob = await hasDocumentBlob(docId);
  return hasBlob ? 'LOCAL' : 'MISSING';
}
