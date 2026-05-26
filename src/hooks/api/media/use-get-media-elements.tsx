import { useQuery } from '@tanstack/react-query';
import { Video as VideoIcon } from 'lucide-react';

import agent from '@/api/agent';
import type { DataElement } from '@/const';
import { DEFAULT_MEDIA_BIN_ZUID } from '@/lib/instance-config';
import type { MediaFile } from '@/types/media';

export const MEDIA_BIN_ZUID = DEFAULT_MEDIA_BIN_ZUID;

const imageExtensions = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif']);
const videoExtensions = new Set(['mp4', 'mov', 'webm', 'ogg', 'm4v']);

const readString = (value?: string | null) => (value ?? '').toString().trim();

const getFileLabel = (file: MediaFile) =>
  readString(file.title) ||
  readString(file.name) ||
  readString(file.fileName) ||
  readString(file.filename) ||
  'Media File';

const getFileExtension = (file: MediaFile) => {
  const explicit =
    readString(file.extension) ||
    readString(file.file_type) ||
    readString(file.mimetype) ||
    readString(file.mimeType) ||
    readString(file.type);

  if (explicit.includes('/')) {
    return explicit.split('/').pop() ?? '';
  }

  const url = getFileUrl(file);
  const match = url.match(/\.([a-z0-9]+)(?:\?|#|$)/i);
  return match?.[1] ?? explicit;
};

const getFileUrl = (file: MediaFile) =>
  readString(file.url) ||
  readString(file.src) ||
  readString(file.file_url) ||
  readString(file.public_url) ||
  readString(file.path) ||
  readString(file.fileName) ||
  readString(file.filename);

const getPreviewUrl = (file: MediaFile) =>
  readString(file.thumbnail_url) ||
  readString(file.thumbnail) ||
  readString(file.poster_url) ||
  readString(file.poster);

const isVideoFile = (file: MediaFile) => {
  const type = getFileExtension(file).toLowerCase();
  if (type.includes('video')) return true;
  return videoExtensions.has(type);
};

const isImageFile = (file: MediaFile) => {
  const type = getFileExtension(file).toLowerCase();
  if (type.includes('image')) return true;
  return imageExtensions.has(type);
};

const buildImageElement = (file: MediaFile): DataElement | null => {
  const url = getFileUrl(file);
  if (!url) return null;

  const label = getFileLabel(file);
  const iconUrl = getPreviewUrl(file) || url;
  const id = file.ZUID ?? file.id ?? url;

  return {
    id,
    name: label,
    type: 'image',
    primarytype: 'content',
    icon: (
      <img
        src={iconUrl}
        alt={label}
        className="h-16 w-16 rounded-md border border-border/70 object-cover"
        loading="lazy"
      />
    ),
    obj: {
      description: file.description ?? '',
      draggable: true,
      html: (
        <div className="flex items-center justify-center">
          <img
            src={url}
            alt={label}
            className="max-w-full h-auto"
            loading="lazy"
          />
        </div>
      ),
      name: label,
      type: 'image',
      content: url,
      previewImage: iconUrl || undefined
    }
  };
};

const buildVideoElement = (file: MediaFile): DataElement | null => {
  const url = getFileUrl(file);
  if (!url) return null;

  const label = getFileLabel(file);
  const iconUrl = getPreviewUrl(file);
  const id = file.ZUID ?? file.id ?? url;

  return {
    id,
    name: label,
    type: 'video',
    primarytype: 'content',
    icon: iconUrl ? (
      <img
        src={iconUrl}
        alt={label}
        className="h-16 w-16 rounded-md border border-border/70 object-cover"
        loading="lazy"
      />
    ) : (
      <VideoIcon />
    ),
    obj: {
      description: file.description ?? '',
      draggable: true,
      html: (
        <video
          src={url}
          controls
          className="w-full rounded-md"
          preload="metadata"
        />
      ),
      name: label,
      type: 'video',
      content: url,
      previewImage: iconUrl || undefined
    }
  };
};

export function useGetMediaElements() {
  const query = useQuery({
    queryKey: ['media-files', MEDIA_BIN_ZUID],
    queryFn: fetchMediaElements,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
  });

  return query;
}

export async function fetchMediaElements() {
  const response = await agent.media.getFiles(MEDIA_BIN_ZUID);
  const files = response.data ?? [];

  const images: DataElement[] = [];
  const videos: DataElement[] = [];

  for (const file of files) {
    if (isImageFile(file)) {
      const element = buildImageElement(file);
      if (element) images.push(element);
      continue;
    }

    if (isVideoFile(file)) {
      const element = buildVideoElement(file);
      if (element) videos.push(element);
    }
  }

  return { images, videos };
}
