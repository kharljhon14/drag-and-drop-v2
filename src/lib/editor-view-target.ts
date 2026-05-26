import { buildTemplateBasePath, buildTemplateFilePath } from '@/lib/pvl-templates';

export type EditorViewTarget = {
  zuid: string;
  kind?: 'item' | 'template';
};

export const buildEditorViewPath = (
  target: EditorViewTarget,
  extension: 'json' | 'zhtml'
) => {
  if (target.kind === 'template') {
    return buildTemplateFilePath(buildTemplateBasePath(target.zuid), extension);
  }
  return `/z/pvl/${target.zuid}.${extension}`;
};

export const matchesEditorViewPath = (target: EditorViewTarget, fileName: string) =>
  fileName === buildEditorViewPath(target, 'json') || fileName === buildEditorViewPath(target, 'zhtml');
