import { useMutation, useQueryClient } from '@tanstack/react-query';

import agent from '@/api/agent';
import type { MediaBin, MediaFile, MediaGroup } from '@/types/media';

import { useVerify } from '../auth/use-verify';
import { MEDIA_BIN_ZUID } from './use-get-media-elements';

interface UploadMediaFileInput {
  file: File;
  binZuid?: string;
  groupId?: string;
}

const readString = (value?: string | null) => String(value ?? '').trim();

const resolveBin = (bins: MediaBin[] | undefined) => {
  const bin = bins?.[0];
  if (!bin) {
    throw new Error('Unable to resolve media bin details.');
  }

  const provider = readString(bin.storage_driver);
  const bucketName = readString(bin.storage_name);
  if (!provider || !bucketName) {
    throw new Error('Media bin storage settings are missing.');
  }

  return { provider, bucketName };
};

const resolveGroupId = (groups: MediaGroup[] | undefined) =>
  readString(groups?.[0]?.id) || readString(groups?.[0]?.group_id);

export const resolveUploadedMediaUrl = (file?: MediaFile | null) =>
  readString(file?.url)
  || readString(file?.src)
  || readString(file?.file_url)
  || readString(file?.public_url)
  || readString(file?.path)
  || readString(file?.fileName)
  || readString(file?.filename);

export const resolveUploadedMediaLabel = (file?: MediaFile | null) =>
  readString(file?.title)
  || readString(file?.name)
  || readString(file?.fileName)
  || readString(file?.filename)
  || 'Uploaded media';

export function useUploadMediaFile() {
  const queryClient = useQueryClient();
  const sessionQuery = useVerify({ enabled: false });

  return useMutation({
    mutationFn: async ({ file, binZuid = MEDIA_BIN_ZUID, groupId }: UploadMediaFileInput) => {
      if (!(file instanceof File)) {
        throw new Error('Please choose a valid file to upload.');
      }

      const session = sessionQuery.data ?? (await agent.auth.verify().catch(() => null));
      const userZuid = readString(session?.meta?.userZuid);
      if (!userZuid) {
        throw new Error('Unable to resolve user session for media upload.');
      }

      const binResponse = await agent.media.getBin(binZuid);
      const { provider, bucketName } = resolveBin(binResponse.data);

      const nextGroupId = readString(groupId);
      let resolvedGroupId = nextGroupId;
      if (!resolvedGroupId) {
        const groupsResponse = await agent.media.getGroups(binZuid).catch(() => null);
        resolvedGroupId = resolveGroupId(groupsResponse?.data);
      }

      if (!resolvedGroupId) {
        const filesResponse = await agent.media.getFiles(binZuid).catch(() => null);
        resolvedGroupId = readString(filesResponse?.data?.[0]?.group_id);
      }

      if (!resolvedGroupId) {
        throw new Error('Unable to resolve media group for upload.');
      }

      const formData = new FormData();
      formData.append('bin_id', binZuid);
      formData.append('group_id', resolvedGroupId);
      formData.append('user_id', userZuid);
      formData.append('file', file);

      const uploadResponse = await agent.media.uploadFileAsset(provider, bucketName, formData);
      return uploadResponse.data?.[0];
    },
    onSuccess: (_data, variables) => {
      const binZuid = variables.binZuid ?? MEDIA_BIN_ZUID;
      queryClient.invalidateQueries({ queryKey: ['media-files', binZuid] });
    }
  });
}
