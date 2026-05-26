import { logWarn } from './logger';

export const DEFAULT_INSTANCE_ID = '8-da979ebeab-d59gnx';
export const DEFAULT_MEDIA_BIN_ZUID = '1-122953a7-6ldqm4';

export const warnOnInstanceMismatch = (instanceZuid?: string) => {
  if (!instanceZuid) return;
  if (instanceZuid !== DEFAULT_INSTANCE_ID) {
    logWarn(
      `[instance] Ignoring non-default instance ${instanceZuid}. Using ${DEFAULT_INSTANCE_ID}.`
    );
  }
};
